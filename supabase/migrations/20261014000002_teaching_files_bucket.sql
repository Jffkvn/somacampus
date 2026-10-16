-- Teachers' own pictures for worksheets and ready-made worksheets they upload
-- (for example a PDF the school already uses). Private to the school's teaching
-- staff. Paths: {school_id}/images/{file} and {school_id}/worksheets/{file}.
-- No update or delete policy: files are kept; library rows are archived instead.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('teaching-files', 'teaching-files', false, 15728640,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_school_teaching_staff_folder(p_school_folder TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id::text = p_school_folder
      AND ur.role_id IN ('admin', 'principal', 'teacher')
  );
$$;
REVOKE ALL ON FUNCTION public.is_school_teaching_staff_folder(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_school_teaching_staff_folder(TEXT) TO authenticated;

DROP POLICY IF EXISTS "teaching-files staff read" ON storage.objects;
CREATE POLICY "teaching-files staff read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'teaching-files' AND public.is_school_teaching_staff_folder((storage.foldername(name))[1]));

DROP POLICY IF EXISTS "teaching-files staff write" ON storage.objects;
CREATE POLICY "teaching-files staff write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'teaching-files'
    AND (storage.foldername(name))[2] IN ('images', 'worksheets')
    AND public.is_school_teaching_staff_folder((storage.foldername(name))[1]));

NOTIFY pgrst, 'reload schema';
