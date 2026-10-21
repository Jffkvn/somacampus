-- Teacher profile, year by year (20261021000001); rolled back.
-- Uses the test school: Sarah (TCH-001) teaches Mathematics and English in Years 4–6.
-- Checks: the office saves ticks; official subjects follow the ticks; a year Sarah still teaches
-- cannot be dropped; a teacher cannot change a profile; staff can read ticks; hiring saves ticks
-- in the same step; removed ticks are kept as history.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;

DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  v_admin UUID; v_sarah_user UUID; v_sarah UUID;
  v_math UUID; v_eng UUID; v_music UUID; v_y1 UUID; v_y4 UUID; v_y5 UUID; v_y6 UUID;
  v_ticks JSONB; v_msg TEXT; v_new UUID; v_n INT;
BEGIN
  SELECT auth_user_id INTO v_admin FROM public.people WHERE lower(email) = 'admin@somacampus.ug';
  SELECT p.auth_user_id, e.id INTO v_sarah_user, v_sarah FROM public.employees e JOIN public.people p ON p.id = e.person_id
  WHERE e.school_id = g AND e.employee_number = 'TCH-001';
  SELECT id INTO v_math FROM public.subjects WHERE school_id = g AND code = 'MATH';
  SELECT id INTO v_eng FROM public.subjects WHERE school_id = g AND code = 'ENG';
  SELECT id INTO v_music FROM public.subjects WHERE school_id = g AND code = 'MUS';
  SELECT id INTO v_y1 FROM public.classes WHERE school_id = g AND name = 'Year 1';
  SELECT id INTO v_y4 FROM public.classes WHERE school_id = g AND name = 'Year 4';
  SELECT id INTO v_y5 FROM public.classes WHERE school_id = g AND name = 'Year 5';
  SELECT id INTO v_y6 FROM public.classes WHERE school_id = g AND name = 'Year 6';

  INSERT INTO proof SELECT 'existing teaching became ticks',
    (SELECT count(*) FROM public.teacher_subject_years WHERE teacher_id = v_sarah AND removed_at IS NULL) = 6;

  -- The office adds Year 1 Mathematics and Music for Year 4.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  v_ticks := (SELECT jsonb_agg(jsonb_build_object('subject_id', s, 'class_id', c)) FROM (VALUES
    (v_math, v_y1), (v_math, v_y4), (v_math, v_y5), (v_math, v_y6), (v_eng, v_y4), (v_eng, v_y5), (v_eng, v_y6), (v_music, v_y4)) t(s, c));
  PERFORM public.set_teacher_subject_years(v_sarah, v_ticks);
  INSERT INTO proof SELECT 'office saves ticks',
    (SELECT count(*) FROM public.teacher_subject_years WHERE teacher_id = v_sarah AND removed_at IS NULL) = 8;
  INSERT INTO proof SELECT 'a ticked subject becomes official', public.is_active_official_subject(g, v_sarah, v_music);

  -- Dropping Year 5 Mathematics, which Sarah teaches in Year 5 Blue, is refused in plain words.
  BEGIN
    PERFORM public.set_teacher_subject_years(v_sarah, v_ticks - 2);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'cannot drop a year still taught', v_msg LIKE 'Sarah Namukasa still teaches Mathematics in Year 5 Blue%';

  -- Dropping Music (taught nowhere) works, and Music stops being official; the old tick stays as history.
  PERFORM public.set_teacher_subject_years(v_sarah, v_ticks - 7);
  INSERT INTO proof SELECT 'unticked subject is no longer official', NOT public.is_active_official_subject(g, v_sarah, v_music);
  RESET ROLE;
  INSERT INTO proof SELECT 'removed tick kept as history',
    EXISTS (SELECT 1 FROM public.teacher_subject_years WHERE teacher_id = v_sarah AND subject_id = v_music AND removed_at IS NOT NULL);

  -- Sarah can read her ticks but cannot change them.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sarah_user, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.teacher_subject_years WHERE teacher_id = v_sarah AND removed_at IS NULL;
  INSERT INTO proof SELECT 'staff can read the ticks', v_n = 7;
  BEGIN
    PERFORM public.set_teacher_subject_years(v_sarah, '[]'::jsonb);
    v_msg := 'not refused';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  INSERT INTO proof SELECT 'a teacher cannot change a profile', v_msg LIKE 'Only the principal or the school office%';
  RESET ROLE;

  -- Hiring saves the ticks in the same step.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  v_new := public.hire_staff_member(p_school_id := g, p_first_name := 'Proof', p_last_name := 'Teacher',
    p_subject_years := jsonb_build_array(jsonb_build_object('subject_id', v_math, 'class_id', v_y1)));
  RESET ROLE;
  INSERT INTO proof SELECT 'hiring saves the ticks',
    EXISTS (SELECT 1 FROM public.teacher_subject_years WHERE teacher_id = v_new AND subject_id = v_math AND class_id = v_y1 AND removed_at IS NULL)
    AND public.is_active_official_subject(g, v_new, v_math);
END $$;

SELECT * FROM proof;
ROLLBACK;
