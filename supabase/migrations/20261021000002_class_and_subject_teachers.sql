-- Who teaches what, set on the stream page (plan: docs/plans/2026-10-20-teacher-setup-journey.md, step 3).
-- * Class teacher: one per stream (or per class when it has no streams); a teacher is class teacher of
--   one stream at a time. Plain-word refusals.
-- * Subject teacher: per stream and subject; only a teacher whose profile ticks that subject for that
--   year. Saved as approved by the principal or office who chose them, and kept in step with
--   subject_teachers. The old assignment is archived, finishing the day before (history kept).
-- * Every approved teaching assignment (from here or the timetable builder) must match the profile.

-- 1. Approved teaching must match the teacher's profile.
CREATE OR REPLACE FUNCTION public.check_teaching_matches_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teacher TEXT; v_subject TEXT; v_class TEXT;
BEGIN
  IF NEW.status <> 'approved' THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM public.teacher_subject_years y
    WHERE y.teacher_id = NEW.teacher_id AND y.subject_id = NEW.subject_id AND y.class_id = NEW.class_id AND y.removed_at IS NULL
  ) THEN
    RETURN NEW;
  END IF;
  SELECT p.first_name || ' ' || p.last_name INTO v_teacher FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE e.id = NEW.teacher_id;
  SELECT name INTO v_subject FROM public.subjects WHERE id = NEW.subject_id;
  SELECT name INTO v_class FROM public.classes WHERE id = NEW.class_id;
  RAISE EXCEPTION '%''s profile does not include % for %. Tick it on the teacher''s profile first.',
    COALESCE(v_teacher, 'This teacher'), COALESCE(v_subject, 'this subject'), COALESCE(v_class, 'this year')
    USING ERRCODE = 'P0001';
END;
$$;

-- Named to run before trg_teaching_allocation_subject_eligibility (triggers fire in name order),
-- so people see this plain message rather than the older technical one.
DROP TRIGGER IF EXISTS trg_teaching_allocation_profile ON public.teaching_allocations;
CREATE TRIGGER trg_teaching_allocation_profile
  BEFORE INSERT OR UPDATE OF status, teacher_id, subject_id, class_id ON public.teaching_allocations
  FOR EACH ROW EXECUTE FUNCTION public.check_teaching_matches_profile();

-- 2. Class teacher, with the same signature the app already calls.
CREATE OR REPLACE FUNCTION public.assign_class_teacher(
  p_school_id UUID,
  p_class_id UUID,
  p_stream_id UUID,
  p_teacher_id UUID,
  p_effective_date DATE DEFAULT CURRENT_DATE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_on DATE := COALESCE(p_effective_date, CURRENT_DATE);
  v_class TEXT;
  v_where TEXT;
  v_teacher TEXT;
  v_is_teacher BOOLEAN;
  v_status TEXT;
  v_other TEXT;
  v_existing UUID;
  v_new_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_leadership_in_school(p_school_id) THEN
    RAISE EXCEPTION 'Only the principal or the school office can choose class teachers.' USING ERRCODE = '42501';
  END IF;

  SELECT name INTO v_class FROM public.classes WHERE id = p_class_id AND school_id = p_school_id AND archived_at IS NULL;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'This class is not in use at this school.' USING ERRCODE = 'P0001';
  END IF;
  IF p_stream_id IS NULL AND EXISTS (SELECT 1 FROM public.streams WHERE class_id = p_class_id) THEN
    RAISE EXCEPTION '% has streams. Choose the class teacher on the stream''s page.', v_class USING ERRCODE = 'P0001';
  END IF;
  IF p_stream_id IS NOT NULL THEN
    SELECT v_class || ' ' || name INTO v_where FROM public.streams WHERE id = p_stream_id AND class_id = p_class_id;
    IF v_where IS NULL THEN
      RAISE EXCEPTION 'This stream is not part of %.', v_class USING ERRCODE = 'P0001';
    END IF;
  ELSE
    v_where := v_class;
  END IF;

  SELECT p.first_name || ' ' || p.last_name, e.is_teacher, e.status INTO v_teacher, v_is_teacher, v_status
  FROM public.employees e JOIN public.people p ON p.id = e.person_id
  WHERE e.id = p_teacher_id AND e.school_id = p_school_id;
  IF v_teacher IS NULL THEN
    RAISE EXCEPTION 'This teacher was not found at this school.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE(v_is_teacher, false) OR v_status <> 'active' THEN
    RAISE EXCEPTION '% is not an active teacher.', v_teacher USING ERRCODE = 'P0001';
  END IF;

  -- Already this stream's class teacher: nothing to change.
  SELECT ct.id INTO v_existing FROM public.class_teachers ct
  WHERE ct.class_id = p_class_id AND ct.stream_id IS NOT DISTINCT FROM p_stream_id AND ct.teacher_id = p_teacher_id
    AND ct.effective_from <= v_on AND (ct.effective_to IS NULL OR ct.effective_to > v_on);
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- One class at a time.
  SELECT c.name || COALESCE(' ' || s.name, '') INTO v_other
  FROM public.class_teachers ct
  JOIN public.classes c ON c.id = ct.class_id
  LEFT JOIN public.streams s ON s.id = ct.stream_id
  WHERE ct.teacher_id = p_teacher_id AND ct.school_id = p_school_id
    AND ct.effective_from <= v_on AND (ct.effective_to IS NULL OR ct.effective_to > v_on)
  LIMIT 1;
  IF v_other IS NOT NULL THEN
    RAISE EXCEPTION '% is already class teacher of %. Give % a new class teacher first, or choose another teacher.',
      v_teacher, v_other, v_other USING ERRCODE = 'P0001';
  END IF;

  -- Close the current class teacher (half-open: they finish the day before v_on).
  UPDATE public.class_teachers ct
  SET effective_to = GREATEST(ct.effective_from, v_on)
  WHERE ct.class_id = p_class_id AND ct.stream_id IS NOT DISTINCT FROM p_stream_id
    AND (ct.effective_to IS NULL OR ct.effective_to > v_on);

  INSERT INTO public.class_teachers (school_id, class_id, stream_id, teacher_id, effective_from)
  VALUES (p_school_id, p_class_id, p_stream_id, p_teacher_id, v_on)
  RETURNING id INTO v_new_id;
  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_class_teacher(UUID, UUID, UUID, UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_class_teacher(UUID, UUID, UUID, UUID, DATE) TO authenticated;

-- 3. Subject teacher for one stream (or a class without streams). p_teacher_id NULL = no teacher.
CREATE OR REPLACE FUNCTION public.assign_subject_teacher(
  p_class_id UUID,
  p_stream_id UUID,
  p_subject_id UUID,
  p_teacher_id UUID,
  p_periods_per_week INT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_class TEXT;
  v_subject TEXT;
  v_teacher TEXT;
  v_is_teacher BOOLEAN;
  v_status TEXT;
  v_year UUID;
  v_today DATE := CURRENT_DATE;
  v_periods INT;
  v_new_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  SELECT school_id, name INTO v_school, v_class FROM public.classes WHERE id = p_class_id AND archived_at IS NULL;
  IF v_school IS NULL THEN
    RAISE EXCEPTION 'This class is not in use.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_leadership_in_school(v_school) THEN
    RAISE EXCEPTION 'Only the principal or the school office can choose who teaches a subject.' USING ERRCODE = '42501';
  END IF;
  IF p_stream_id IS NULL AND EXISTS (SELECT 1 FROM public.streams WHERE class_id = p_class_id) THEN
    RAISE EXCEPTION '% has streams. Choose the teacher on the stream''s page.', v_class USING ERRCODE = 'P0001';
  END IF;
  IF p_stream_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.streams WHERE id = p_stream_id AND class_id = p_class_id) THEN
    RAISE EXCEPTION 'This stream is not part of %.', v_class USING ERRCODE = 'P0001';
  END IF;
  SELECT name INTO v_subject FROM public.subjects WHERE id = p_subject_id AND school_id = v_school;
  IF v_subject IS NULL THEN
    RAISE EXCEPTION 'This subject is not taught at this school.' USING ERRCODE = 'P0001';
  END IF;

  IF p_teacher_id IS NOT NULL THEN
    SELECT p.first_name || ' ' || p.last_name, e.is_teacher, e.status INTO v_teacher, v_is_teacher, v_status
    FROM public.employees e JOIN public.people p ON p.id = e.person_id
    WHERE e.id = p_teacher_id AND e.school_id = v_school;
    IF v_teacher IS NULL THEN
      RAISE EXCEPTION 'This teacher was not found at this school.' USING ERRCODE = 'P0001';
    END IF;
    IF NOT COALESCE(v_is_teacher, false) OR v_status <> 'active' THEN
      RAISE EXCEPTION '% is not an active teacher.', v_teacher USING ERRCODE = 'P0001';
    END IF;
    -- Already teaching it: nothing to change.
    SELECT ta.id INTO v_new_id FROM public.teaching_allocations ta
    WHERE ta.class_id = p_class_id AND ta.stream_id IS NOT DISTINCT FROM p_stream_id AND ta.subject_id = p_subject_id
      AND ta.teacher_id = p_teacher_id AND ta.status = 'approved'
      AND ta.effective_from <= v_today AND (ta.effective_to IS NULL OR ta.effective_to >= v_today);
    IF v_new_id IS NOT NULL THEN
      RETURN v_new_id;
    END IF;
  END IF;

  SELECT ta.periods_per_week INTO v_periods FROM public.teaching_allocations ta
  WHERE ta.class_id = p_class_id AND ta.stream_id IS NOT DISTINCT FROM p_stream_id AND ta.subject_id = p_subject_id
  ORDER BY ta.effective_from DESC, ta.created_at DESC LIMIT 1;
  v_periods := COALESCE(p_periods_per_week, v_periods, 1);

  -- Close the current teacher of this subject here: archived, finishing yesterday (dates kept as history).
  -- A school year holds one live assignment per stream and subject (teaching_allocations_pair_unique).
  UPDATE public.teaching_allocations ta
  SET effective_to = GREATEST(ta.effective_from, v_today - 1),
      status = 'archived',
      updated_at = now()
  WHERE ta.class_id = p_class_id AND ta.stream_id IS NOT DISTINCT FROM p_stream_id AND ta.subject_id = p_subject_id
    AND ta.status IN ('draft', 'reviewed', 'approved')
    AND (ta.effective_to IS NULL OR ta.effective_to >= v_today);
  UPDATE public.subject_teachers st
  SET superseded_at = now(), effective_to = GREATEST(st.effective_from, v_today - 1)
  WHERE st.class_id = p_class_id AND st.stream_id IS NOT DISTINCT FROM p_stream_id AND st.subject_id = p_subject_id
    AND st.superseded_at IS NULL AND (st.effective_to IS NULL OR st.effective_to >= v_today);

  IF p_teacher_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_year FROM public.academic_years WHERE school_id = v_school AND is_current LIMIT 1;
  IF v_year IS NULL THEN
    RAISE EXCEPTION 'Set the current school year first (School set-up).' USING ERRCODE = 'P0001';
  END IF;

  -- The profile check runs in trg_teaching_allocation_profile.
  INSERT INTO public.teaching_allocations
    (school_id, academic_year_id, class_id, stream_id, subject_id, teacher_id, periods_per_week,
     status, allocation_source, approved_by, approved_at, effective_from)
  VALUES
    (v_school, v_year, p_class_id, p_stream_id, p_subject_id, p_teacher_id, v_periods,
     'approved', 'human', public.current_employee_id_for_school(v_school), now(), v_today)
  RETURNING id INTO v_new_id;

  INSERT INTO public.subject_teachers (school_id, class_id, stream_id, subject_id, teacher_id, effective_from)
  VALUES (v_school, p_class_id, p_stream_id, p_subject_id, p_teacher_id, v_today);

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_subject_teacher(UUID, UUID, UUID, UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_subject_teacher(UUID, UUID, UUID, UUID, INT) TO authenticated;

NOTIFY pgrst, 'reload schema';
