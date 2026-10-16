-- Owner decision: the principal or admin may record a lesson for an absent teacher.
-- Every lesson now stores who recorded it and in what role, so a lesson recorded
-- by leadership is clearly marked. Teachers still record only their own lessons.
-- (Cover lessons by another teacher are a future topic: docs/plans/future-cover-lessons.md.)

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS recorded_by UUID;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS recorded_by_role TEXT
  CHECK (recorded_by_role IS NULL OR recorded_by_role IN ('teacher', 'principal', 'admin'));

CREATE OR REPLACE FUNCTION public.record_lesson(
  p_timetable_entry_id UUID,
  p_status TEXT,
  p_what_was_taught TEXT,
  p_visible_note TEXT,
  p_curriculum_topic TEXT DEFAULT NULL,
  p_curriculum_objective TEXT DEFAULT NULL,
  p_attendance_session_id UUID DEFAULT NULL,
  p_objective_ids UUID[] DEFAULT '{}',
  p_lesson_date DATE DEFAULT NULL,
  p_unit_id UUID DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  e RECORD;
  v_tz TEXT;
  v_local TIMESTAMP;
  v_today DATE;
  v_date DATE;
  v_is_teacher BOOLEAN;
  v_recorder_role TEXT;
  v_lesson UUID;
  v_obj UUID;
  v_days TEXT[] := ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
BEGIN
  SELECT te.*, t.school_id, t.term_id INTO e
  FROM public.timetable_entries te JOIN public.timetables t ON t.id = te.timetable_id
  WHERE te.id = p_timetable_entry_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This lesson is not on the timetable.' USING ERRCODE = '22023';
  END IF;

  v_is_teacher := EXISTS (SELECT 1 FROM public.employees em JOIN public.people p ON p.id = em.person_id
    WHERE em.id = e.teacher_id AND em.school_id = e.school_id AND p.auth_user_id = auth.uid());
  IF v_is_teacher THEN
    v_recorder_role := 'teacher';
  ELSE
    -- The principal or admin may record a lesson for an absent teacher; it is marked as theirs.
    SELECT ur.role_id INTO v_recorder_role FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = e.school_id AND ur.role_id IN ('principal', 'admin')
    ORDER BY CASE ur.role_id WHEN 'principal' THEN 0 ELSE 1 END LIMIT 1;
    IF v_recorder_role IS NULL THEN
      RAISE EXCEPTION 'Only the teacher of this lesson, or the principal or admin, can record it.' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('completed', 'partial', 'not_completed', 'struggled', 'advanced') THEN
    RAISE EXCEPTION 'Choose how the lesson went.' USING ERRCODE = '22023';
  END IF;
  IF length(COALESCE(p_what_was_taught, '')) > 4000 OR length(COALESCE(p_visible_note, '')) > 4000 THEN
    RAISE EXCEPTION 'Keep each note under 4,000 characters.' USING ERRCODE = '22023';
  END IF;

  -- The school's own clock decides the day and whether the lesson has started.
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = e.school_id;
  v_local := now() AT TIME ZONE v_tz;
  v_today := v_local::date;
  v_date := COALESCE(p_lesson_date, v_today);
  IF v_date > v_today THEN
    RAISE EXCEPTION 'A lesson cannot be recorded before its day.' USING ERRCODE = '22023';
  END IF;
  IF v_date < v_today - 7 THEN
    RAISE EXCEPTION 'Lessons can be recorded up to 7 days late. Ask school leadership about older lessons.' USING ERRCODE = '22023';
  END IF;
  IF extract(isodow FROM v_date)::int <> e.day_of_week THEN
    RAISE EXCEPTION 'This lesson is on %, not on that day.', v_days[e.day_of_week] USING ERRCODE = '22023';
  END IF;
  IF v_date = v_today AND v_local::time < e.start_time THEN
    RAISE EXCEPTION 'This lesson starts at %. It can be recorded once it has started.', to_char(e.start_time, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.terms tm WHERE tm.id = e.term_id AND v_date BETWEEN tm.start_date AND tm.end_date) THEN
    RAISE EXCEPTION 'That day is outside the term of this timetable.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lessons WHERE timetable_entry_id = e.id AND lesson_date = v_date) THEN
    RAISE EXCEPTION 'This lesson has already been recorded for that day.' USING ERRCODE = '23505';
  END IF;

  -- The unit must belong to a current term plan for this class and subject.
  IF p_unit_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.medium_term_plans m JOIN public.schemes_of_work s ON s.id = m.scheme_id
    WHERE m.id = p_unit_id AND s.school_id = e.school_id AND s.class_id = e.class_id
      AND s.subject_id = e.subject_id AND s.status <> 'archived'
  ) THEN
    RAISE EXCEPTION 'That unit is not in a term plan for this class and subject.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.lessons(school_id, teacher_id, class_id, stream_id, subject_id, timetable_entry_id,
    lesson_status, what_was_taught, visible_lesson_note, curriculum_topic, curriculum_objective,
    started_at, completed_at, submitted_at, attendance_session_id, lesson_date, plan_unit_id, recorded_late, recorded_by, recorded_by_role)
  VALUES (e.school_id, e.teacher_id, e.class_id, e.stream_id, e.subject_id, e.id,
    p_status, NULLIF(btrim(COALESCE(p_what_was_taught, '')), ''), COALESCE(p_visible_note, ''),
    NULLIF(btrim(COALESCE(p_curriculum_topic, '')), ''), NULLIF(btrim(COALESCE(p_curriculum_objective, '')), ''),
    now(), CASE WHEN p_status = 'completed' THEN now() END, now(),
    CASE WHEN v_date = v_today THEN p_attendance_session_id END, v_date, p_unit_id, v_date < v_today, auth.uid(), v_recorder_role)
  RETURNING id INTO v_lesson;

  FOREACH v_obj IN ARRAY COALESCE(p_objective_ids, '{}') LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.learning_objectives lo
      JOIN public.school_curriculum_subject_maps sm ON sm.curriculum_subject_id = lo.subject_id
      JOIN public.school_curriculum_adoptions a ON a.id = sm.adoption_id AND a.status = 'active' AND a.version_id = lo.version_id
      WHERE lo.id = v_obj AND lo.is_authoritative AND sm.school_id = e.school_id AND sm.subject_id = e.subject_id
    ) THEN
      RAISE EXCEPTION 'A ticked goal is not an official goal of this subject.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.lesson_learning_objectives(lesson_id, learning_objective_id, is_primary)
    VALUES (v_lesson, v_obj, false) ON CONFLICT DO NOTHING;
  END LOOP;

  RETURN v_lesson;
END;
$$;
REVOKE ALL ON FUNCTION public.record_lesson(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID[], DATE, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_lesson(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID[], DATE, UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
