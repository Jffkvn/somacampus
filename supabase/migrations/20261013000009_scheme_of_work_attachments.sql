-- Handwritten term plans: a teacher attaches photos or a PDF of the plan they
-- wrote by hand. The file is the plan of record; nothing reads or rewrites it.
-- Files and rows are never deleted: a row is archived, the file stays.

CREATE TABLE IF NOT EXISTS public.scheme_of_work_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  scheme_id UUID NOT NULL REFERENCES public.schemes_of_work(id) ON DELETE RESTRICT,
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_by_person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scheme_attachments_scheme
  ON public.scheme_of_work_attachments (scheme_id) WHERE is_active;

-- Teaching staff of the plan's school may read it.
CREATE OR REPLACE FUNCTION public.can_read_scheme_of_work_file(p_school_id TEXT, p_scheme_id TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.schemes_of_work s
    JOIN public.user_roles ur ON ur.school_id = s.school_id
    WHERE s.id::text = p_scheme_id AND s.school_id::text = p_school_id
      AND ur.user_id = auth.uid() AND ur.role_id IN ('admin', 'principal', 'teacher')
  );
$$;

-- The author may add to their own draft; the principal or admin may add at any time.
CREATE OR REPLACE FUNCTION public.can_write_scheme_of_work_file(p_school_id TEXT, p_scheme_id TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.schemes_of_work s
    WHERE s.id::text = p_scheme_id AND s.school_id::text = p_school_id
      AND (
        public.is_school_academic_manager(s.school_id)
        OR (s.status = 'draft' AND EXISTS (
          SELECT 1 FROM public.employees e
          JOIN public.people p ON p.id = e.person_id
          JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = s.school_id
          WHERE e.id = s.created_by_employee_id AND e.school_id = s.school_id
            AND p.auth_user_id = auth.uid() AND ur.role_id = 'teacher'
        ))
      )
  );
$$;
REVOKE ALL ON FUNCTION public.can_read_scheme_of_work_file(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_write_scheme_of_work_file(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_scheme_of_work_file(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_scheme_of_work_file(TEXT, TEXT) TO authenticated;

ALTER TABLE public.scheme_of_work_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scheme_of_work_attachments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.scheme_of_work_attachments TO authenticated;
DROP POLICY IF EXISTS scheme_attachments_staff_read ON public.scheme_of_work_attachments;
CREATE POLICY scheme_attachments_staff_read ON public.scheme_of_work_attachments
  FOR SELECT TO authenticated
  USING (public.can_read_scheme_of_work_file(school_id::text, scheme_id::text));

-- Writes go through these functions so the school, uploader and path are the
-- server's, not the browser's.
CREATE OR REPLACE FUNCTION public.add_scheme_of_work_attachment(
  p_scheme_id UUID, p_storage_path TEXT, p_file_name TEXT, p_mime_type TEXT, p_size_bytes BIGINT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_person UUID;
  v_id UUID;
BEGIN
  SELECT school_id INTO v_school FROM public.schemes_of_work WHERE id = p_scheme_id;
  IF v_school IS NULL OR NOT public.can_write_scheme_of_work_file(v_school::text, p_scheme_id::text) THEN
    RAISE EXCEPTION 'You cannot add files to this term plan' USING ERRCODE = '42501';
  END IF;
  IF p_storage_path IS NULL OR p_storage_path NOT LIKE v_school::text || '/' || p_scheme_id::text || '/%'
     OR p_storage_path LIKE '%..%' THEN
    RAISE EXCEPTION 'The file location does not match this term plan' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(btrim(p_file_name), '') = '' THEN
    RAISE EXCEPTION 'A file name is required' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_person FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_person IS NULL THEN
    RAISE EXCEPTION 'Your staff identity could not be verified' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.scheme_of_work_attachments
    (school_id, scheme_id, storage_path, file_name, mime_type, size_bytes, uploaded_by_person_id)
  VALUES (v_school, p_scheme_id, p_storage_path, btrim(p_file_name), p_mime_type, p_size_bytes, v_person)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_scheme_of_work_attachment(p_attachment_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_row public.scheme_of_work_attachments%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.scheme_of_work_attachments WHERE id = p_attachment_id FOR UPDATE;
  IF NOT FOUND OR NOT public.can_write_scheme_of_work_file(v_row.school_id::text, v_row.scheme_id::text) THEN
    RAISE EXCEPTION 'You cannot remove files from this term plan' USING ERRCODE = '42501';
  END IF;
  UPDATE public.scheme_of_work_attachments
    SET is_active = false, archived_at = now() WHERE id = p_attachment_id AND is_active;
  RETURN p_attachment_id;
END;
$$;
REVOKE ALL ON FUNCTION public.add_scheme_of_work_attachment(UUID, TEXT, TEXT, TEXT, BIGINT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.archive_scheme_of_work_attachment(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_scheme_of_work_attachment(UUID, TEXT, TEXT, TEXT, BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_scheme_of_work_attachment(UUID) TO authenticated;

-- Private bucket. Path: {school_id}/{scheme_id}/{file}. No update or delete policy.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('term-plans', 'term-plans', false, 10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "term-plans staff read" ON storage.objects;
CREATE POLICY "term-plans staff read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'term-plans'
    AND public.can_read_scheme_of_work_file((storage.foldername(name))[1], (storage.foldername(name))[2]));

DROP POLICY IF EXISTS "term-plans author write" ON storage.objects;
CREATE POLICY "term-plans author write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'term-plans'
    AND public.can_write_scheme_of_work_file((storage.foldername(name))[1], (storage.foldername(name))[2]));

NOTIFY pgrst, 'reload schema';
