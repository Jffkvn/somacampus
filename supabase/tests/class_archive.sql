-- Archived classes (20261020000003); rolled back.
-- Checks: an archived class keeps its pupils' past enrolments, takes no new pupil,
-- no new teaching assignment and no new class teacher.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TEMP TABLE proof (history_kept BOOLEAN, archived_class_takes_nothing_new BOOLEAN) ON COMMIT DROP;

DO $$
DECLARE
  v_class UUID; v_school UUID; v_pupil UUID; v_year UUID; v_teacher UUID; v_subject UUID;
  v_before INT; refused INT := 0;
BEGIN
  SELECT c.id, c.school_id, e.student_id, e.academic_year_id INTO v_class, v_school, v_pupil, v_year
  FROM public.classes c JOIN public.student_enrolments e ON e.class_id = c.id
  WHERE c.archived_at IS NULL ORDER BY c.id LIMIT 1;
  SELECT t.teacher_id, t.subject_id INTO v_teacher, v_subject
  FROM public.teaching_allocations t WHERE t.school_id = v_school ORDER BY t.id LIMIT 1;
  SELECT count(*) INTO v_before FROM public.student_enrolments WHERE class_id = v_class;

  UPDATE public.classes SET archived_at = now() WHERE id = v_class;

  BEGIN
    INSERT INTO public.student_enrolments (student_id, school_id, class_id, academic_year_id, status)
    VALUES (v_pupil, v_school, v_class, v_year, 'completed');
  EXCEPTION WHEN raise_exception THEN refused := refused + 1; END;
  BEGIN
    INSERT INTO public.teaching_allocations (school_id, academic_year_id, class_id, subject_id, teacher_id, effective_from)
    VALUES (v_school, v_year, v_class, v_subject, v_teacher, CURRENT_DATE);
  EXCEPTION WHEN raise_exception THEN refused := refused + 1; END;
  BEGIN
    INSERT INTO public.class_teachers (school_id, class_id, teacher_id, effective_from)
    VALUES (v_school, v_class, v_teacher, CURRENT_DATE + 400);
  EXCEPTION WHEN raise_exception THEN refused := refused + 1; END;

  INSERT INTO proof SELECT
    (SELECT count(*) FROM public.student_enrolments WHERE class_id = v_class) = v_before,
    refused = 3;
END $$;

SELECT * FROM proof;
ROLLBACK;
