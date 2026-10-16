-- Per-school switches, kept in schools.settings:
--   teachesOnline   : show online lessons and the Online Centre (default off)
--   homeworkUploads : let pupils and parents upload photos of homework (default off)
-- Only the school's principal or admin can change them. Upload is refused by the
-- database when switched off, not just hidden in the app.

CREATE OR REPLACE FUNCTION public.school_feature_enabled(p_school_id UUID, p_feature TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE((SELECT (s.settings ->> p_feature)::boolean FROM public.schools s WHERE s.id = p_school_id), false);
$$;
REVOKE ALL ON FUNCTION public.school_feature_enabled(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.school_feature_enabled(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_school_feature(p_school_id UUID, p_feature TEXT, p_enabled BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_settings JSONB;
BEGIN
  IF NOT public.is_school_academic_manager(p_school_id) THEN
    RAISE EXCEPTION 'Only the principal or admin can change school settings' USING ERRCODE = '42501';
  END IF;
  IF p_feature IS NULL OR p_feature NOT IN ('teachesOnline', 'homeworkUploads') OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Unknown school setting' USING ERRCODE = '22023';
  END IF;
  UPDATE public.schools
    SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object(p_feature, p_enabled)
    WHERE id = p_school_id
    RETURNING settings INTO v_settings;
  RETURN v_settings;
END;
$$;
REVOKE ALL ON FUNCTION public.set_school_feature(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_school_feature(UUID, TEXT, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_homework_upload_enabled()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.school_feature_enabled(NEW.school_id, 'homeworkUploads') THEN
    RAISE EXCEPTION 'Uploading homework is switched off at this school. Hand the work in on paper.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_homework_upload_enabled() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_homework_upload_enabled ON public.learning_submissions;
CREATE TRIGGER trg_homework_upload_enabled
  BEFORE INSERT ON public.learning_submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_homework_upload_enabled();

NOTIFY pgrst, 'reload schema';
