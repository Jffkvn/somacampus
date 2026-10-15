-- Recording a lesson (the lesson card).
-- A lesson can be recorded only on its own day and once it has started, by the
-- school's clock, and only once. The class, subject, teacher and times come from
-- the timetable and the server, never from the browser. Lessons are recorded only
-- through record_lesson, and are never edited or deleted from the app.
-- Also fixes: lesson records were readable by any signed-in user of any school,
-- and any school's principal or admin could add or change another school's lessons.

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS lesson_date DATE;
UPDATE public.lessons l SET lesson_date = (COALESCE(l.started_at, l.submitted_at) AT TIME ZONE COALESCE(s.timezone, 'Africa/Kampala'))::date
FROM public.schools s WHERE s.id = l.school_id AND l.lesson_date IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS lessons_one_record_per_lesson_day
  ON public.lessons(timetable_entry_id, lesson_date) WHERE timetable_entry_id IS NOT NULL;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.lessons FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.lesson_learning_objectives FROM authenticated, anon;

DROP POLICY IF EXISTS lessons_select_policy ON public.lessons;
CREATE POLICY lessons_select_policy ON public.lessons
  FOR SELECT TO authenticated
  USING (
    public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher', 'bursar')
    OR EXISTS (
      SELECT 1 FROM public.student_guardians sg
      JOIN public.people p ON p.id = sg.guardian_person_id AND p.auth_user_id = auth.uid()
      JOIN public.student_enrolments se ON se.student_id = sg.student_id
        AND se.school_id = lessons.school_id AND se.class_id = lessons.class_id AND se.status = 'active')
  );

CREATE OR REPLACE FUNCTION public.record_lesson(
  p_timetable_entry_id UUID,
  p_status TEXT,
  p_what_was_taught TEXT,
  p_visible_note TEXT,
  p_curriculum_topic TEXT DEFAULT NULL,
  p_curriculum_objective TEXT DEFAULT NULL,
  p_attendance_session_id UUID DEFAULT NULL,
  p_objective_ids UUID[] DEFAULT '{}'
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  e RECORD;
  v_tz TEXT;
  v_local TIMESTAMP;
  v_is_teacher BOOLEAN;
  v_lesson UUID;
  v_obj UUID;
  v_days TEXT[] := ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
BEGIN
  SELECT te.*, t.school_id INTO e
  FROM public.timetable_entries te JOIN public.timetables t ON t.id = te.timetable_id
  WHERE te.id = p_timetable_entry_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This lesson is not on the timetable.' USING ERRCODE = '22023';
  END IF;

  v_is_teacher := EXISTS (SELECT 1 FROM public.employees em JOIN public.people p ON p.id = em.person_id
    WHERE em.id = e.teacher_id AND em.school_id = e.school_id AND p.auth_user_id = auth.uid());
  IF NOT v_is_teacher AND NOT public.is_school_academic_manager(e.school_id) THEN
    RAISE EXCEPTION 'Only the teacher of this lesson, or school leadership, can record it.' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('completed', 'partial', 'not_completed', 'struggled', 'advanced') THEN
    RAISE EXCEPTION 'Choose how the lesson went.' USING ERRCODE = '22023';
  END IF;
  IF length(COALESCE(p_what_was_taught, '')) > 4000 OR length(COALESCE(p_visible_note, '')) > 4000 THEN
    RAISE EXCEPTION 'Keep each note under 4,000 characters.' USING ERRCODE = '22023';
  END IF;

  -- The school's own clock decides whether the lesson has started.
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = e.school_id;
  v_local := now() AT TIME ZONE v_tz;
  IF extract(isodow FROM v_local)::int <> e.day_of_week THEN
    RAISE EXCEPTION 'This lesson is on %. It can be recorded on that day once it has started.', v_days[e.day_of_week]
      USING ERRCODE = '22023';
  END IF;
  IF v_local::time < e.start_time THEN
    RAISE EXCEPTION 'This lesson starts at %. It can be recorded once it has started.', to_char(e.start_time, 'HH24:MI')
      USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lessons WHERE timetable_entry_id = e.id AND lesson_date = v_local::date) THEN
    RAISE EXCEPTION 'This lesson has already been recorded today.' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.lessons(school_id, teacher_id, class_id, stream_id, subject_id, timetable_entry_id,
    lesson_status, what_was_taught, visible_lesson_note, curriculum_topic, curriculum_objective,
    started_at, completed_at, submitted_at, attendance_session_id, lesson_date)
  VALUES (e.school_id, e.teacher_id, e.class_id, e.stream_id, e.subject_id, e.id,
    p_status, NULLIF(btrim(COALESCE(p_what_was_taught, '')), ''), COALESCE(p_visible_note, ''),
    NULLIF(btrim(COALESCE(p_curriculum_topic, '')), ''), NULLIF(btrim(COALESCE(p_curriculum_objective, '')), ''),
    now(), CASE WHEN p_status = 'completed' THEN now() END, now(), p_attendance_session_id, v_local::date)
  RETURNING id INTO v_lesson;

  -- Goals ticked as taught: official goals of the curriculum linked to this subject only.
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
REVOKE ALL ON FUNCTION public.record_lesson(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_lesson(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
