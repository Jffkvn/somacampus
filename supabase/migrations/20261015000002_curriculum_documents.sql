-- The official curriculum documents (for example the Cambridge framework PDFs)
-- kept privately so teachers and leadership can check the loaded learning goals
-- against the original. Cambridge allows a registered school to copy these for
-- its own internal use; they are readable only by the school's teaching staff
-- and leadership, and are added by the school's administrator, not from the app.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('curriculum-documents', 'curriculum-documents', false, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.is_curriculum_reader()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()
    AND ur.role_id IN ('teacher', 'admin', 'principal', 'director'));
$$;
REVOKE ALL ON FUNCTION public.is_curriculum_reader() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_curriculum_reader() TO authenticated;

DROP POLICY IF EXISTS curriculum_documents_staff_read ON storage.objects;
CREATE POLICY curriculum_documents_staff_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'curriculum-documents' AND public.is_curriculum_reader());

CREATE TABLE IF NOT EXISTS public.curriculum_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_subject_id UUID NOT NULL REFERENCES public.curriculum_subjects(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  storage_path TEXT NOT NULL CHECK (length(storage_path) BETWEEN 1 AND 300),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS curriculum_documents_one_active
  ON public.curriculum_documents(curriculum_subject_id) WHERE is_active;

ALTER TABLE public.curriculum_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.curriculum_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.curriculum_documents TO authenticated;
DROP POLICY IF EXISTS curriculum_documents_read ON public.curriculum_documents;
CREATE POLICY curriculum_documents_read ON public.curriculum_documents
  FOR SELECT TO authenticated USING (public.is_curriculum_reader());

NOTIFY pgrst, 'reload schema';
