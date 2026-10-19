-- A school's own logo and colours (owner decision, 18 October 2026: parents and staff see the
-- school, with SomaCampus as the service behind it). Colours live in schools.settings.branding
-- ({"primary": "#RRGGBB", "accent": "#RRGGBB", "nav": "#RRGGBB"}); the logo is a public image in the
-- `school-branding` bucket, at <school id>/..., and its address is kept in schools.logo_url.
-- Logos are public by nature (they appear on the sign-in slip and the school's own website).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('school-branding', 'school-branding', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- The school's admin or principal may add or replace their own school's logo.
DROP POLICY IF EXISTS school_branding_leadership_insert ON storage.objects;
CREATE POLICY school_branding_leadership_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'school-branding'
    AND public.is_school_staff_role(((storage.foldername(name))[1])::uuid, 'admin', 'principal'));
DROP POLICY IF EXISTS school_branding_leadership_update ON storage.objects;
CREATE POLICY school_branding_leadership_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'school-branding'
    AND public.is_school_staff_role(((storage.foldername(name))[1])::uuid, 'admin', 'principal'));
