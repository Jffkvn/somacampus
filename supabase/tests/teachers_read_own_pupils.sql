-- Before/after proof for 20261024000003_teachers_read_own_pupils.sql, for each of the six roles.
-- Run as one script: it records what each role can read with the rules in place now, applies the
-- migration (pasted in by the runner between the two markers, or already applied: then "before" is
-- the applied state and the comparisons still hold), records again, and compares. Rolled back.
--   principal, admin, bursar: keep every row of their own school's pupils;
--   teacher: exactly the rows of their own pupils (worked out here separately);
--   parent, pupil: keep every row of their own children / themselves;
--   nobody gains a row.
BEGIN;
CREATE TEMP TABLE seen (stage TEXT, who TEXT, tbl TEXT, student_id UUID, row_md5 TEXT) ON COMMIT DROP;
GRANT ALL ON seen TO authenticated;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;

CREATE FUNCTION pg_temp.snapshot(p_stage TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE who TEXT; t TEXT; v_uid UUID;
  tables TEXT[] := ARRAY['students', 'student_enrolments', 'student_submissions', 'interventions', 'academic_assessment_audit_logs',
    'student_guardians', 'student_documents', 'student_emergency_contacts', 'learning_results', 'learning_submissions',
    'learning_quiz_attempts', 'learning_suggestions', 'exam_marks', 'issued_reports', 'promotion_records',
    'learning_coach_assignments', 'learning_coach_confirmations'];
BEGIN
  FOREACH who IN ARRAY ARRAY['principal', 'admin', 'bursar', 'teacher', 'parent', 'student'] LOOP
    SELECT auth_user_id INTO v_uid FROM public.people WHERE lower(email) = who || '@somacampus.ug';
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
    FOREACH t IN ARRAY tables LOOP
      SET LOCAL ROLE authenticated;
      BEGIN
        EXECUTE format('INSERT INTO seen SELECT %L, %L, %L, %s, md5(x::text) FROM public.%I x',
          p_stage, who, t, CASE WHEN t = 'students' THEN 'x.id' ELSE 'x.student_id' END, t);
      EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- the table is closed to signed-in users (read only through database functions)
      END;
      RESET ROLE;
    END LOOP;
    -- Pupils' names.
    SET LOCAL ROLE authenticated;
    INSERT INTO seen SELECT p_stage, who, 'people (pupils)', s.id, md5(pe::text)
      FROM public.people pe JOIN public.students s ON s.person_id = pe.id;
    RESET ROLE;
  END LOOP;
END $$;

-- Already applied (re-run on a live database): "before" is then the new state.
CREATE TEMP TABLE run_mode ON COMMIT DROP AS SELECT to_regprocedure('private.my_staff_student_ids()') IS NOT NULL AS already_applied;
SELECT pg_temp.snapshot('before');

-- >>> migration
-- <<< migration

SELECT pg_temp.snapshot('after');

DO $$
DECLARE g CONSTANT UUID := '22222222-2222-2222-2222-222222222222'; v_who TEXT; v_teacher_uid UUID; v_bad INT;
BEGIN
  -- The school's pupils (any enrolment), the teacher's own pupils, the parent's children, the pupil.
  CREATE TEMP TABLE school_pupils ON COMMIT DROP AS SELECT DISTINCT student_id FROM public.student_enrolments WHERE school_id = g;
  SELECT auth_user_id INTO v_teacher_uid FROM public.people WHERE lower(email) = 'teacher@somacampus.ug';
  CREATE TEMP TABLE teacher_pupils ON COMMIT DROP AS
    SELECT DISTINCT se.student_id FROM public.student_enrolments se
    WHERE se.status = 'active' AND se.school_id = g AND EXISTS (
      SELECT 1 FROM public.employees e JOIN public.people p ON p.id = e.person_id
      WHERE p.auth_user_id = v_teacher_uid AND (
        EXISTS (SELECT 1 FROM public.class_teachers ct WHERE ct.teacher_id = e.id AND ct.class_id = se.class_id
                  AND (ct.stream_id IS NULL OR ct.stream_id = se.stream_id)
                  AND ct.effective_from <= CURRENT_DATE AND (ct.effective_to IS NULL OR ct.effective_to > CURRENT_DATE))
        OR EXISTS (SELECT 1 FROM public.teaching_allocations ta WHERE ta.teacher_id = e.id AND ta.class_id = se.class_id
                  AND (ta.stream_id IS NULL OR ta.stream_id = se.stream_id) AND ta.status = 'approved'
                  AND ta.effective_from <= CURRENT_DATE AND (ta.effective_to IS NULL OR ta.effective_to >= CURRENT_DATE))))
    UNION
    SELECT oe.student_id FROM public.online_enrolments oe
    JOIN public.online_teaching_assignments ota ON ota.offering_id = oe.offering_id AND ota.school_id = oe.school_id
    JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
    JOIN public.employees e ON e.id = ote.employee_id JOIN public.people p ON p.id = e.person_id
    WHERE p.auth_user_id = v_teacher_uid;
  CREATE TEMP TABLE family_pupils ON COMMIT DROP AS
    SELECT 'parent'::text AS who, sg.student_id FROM public.student_guardians sg JOIN public.people p ON p.id = sg.guardian_person_id
      WHERE lower(p.email) = 'parent@somacampus.ug'
    UNION SELECT 'student', s.id FROM public.students s JOIN public.people p ON p.id = s.person_id WHERE lower(p.email) = 'student@somacampus.ug';

  -- Nobody gains a row.
  SELECT count(*) INTO v_bad FROM (SELECT who, tbl, row_md5 FROM seen WHERE stage = 'after' EXCEPT SELECT who, tbl, row_md5 FROM seen WHERE stage = 'before') x;
  INSERT INTO proof VALUES ('nobody can read a row they could not read before', v_bad = 0);

  -- Leadership and bursar keep every row of their own school's pupils.
  FOREACH v_who IN ARRAY ARRAY['principal', 'admin', 'bursar'] LOOP
    SELECT count(*) INTO v_bad FROM (
      SELECT tbl, row_md5 FROM seen WHERE stage = 'before' AND seen.who = v_who AND student_id IN (SELECT sp.student_id FROM school_pupils sp)
      EXCEPT SELECT tbl, row_md5 FROM seen WHERE stage = 'after' AND seen.who = v_who) x;
    INSERT INTO proof VALUES (v_who || ' keeps every row of the school''s pupils', v_bad = 0);
  END LOOP;

  -- The teacher sees exactly their own pupils' rows: nothing of other pupils, nothing of their own lost.
  SELECT count(*) INTO v_bad FROM seen WHERE stage = 'after' AND who = 'teacher' AND student_id NOT IN (SELECT student_id FROM teacher_pupils);
  INSERT INTO proof VALUES ('the teacher reads no other pupil''s records', v_bad = 0);
  SELECT count(*) INTO v_bad FROM (
    SELECT tbl, row_md5 FROM seen WHERE stage = 'before' AND who = 'teacher' AND student_id IN (SELECT student_id FROM teacher_pupils)
    EXCEPT SELECT tbl, row_md5 FROM seen WHERE stage = 'after' AND who = 'teacher') x;
  INSERT INTO proof VALUES ('the teacher keeps every record of their own pupils', v_bad = 0);
  INSERT INTO proof VALUES ('the teacher has own pupils to test with', (SELECT count(*) FROM teacher_pupils) > 0);
  INSERT INTO proof VALUES ('before the change the teacher could read other pupils (the gap being closed; skipped once applied)',
    (SELECT already_applied FROM run_mode)
    OR EXISTS (SELECT 1 FROM seen WHERE stage = 'before' AND who = 'teacher' AND student_id NOT IN (SELECT student_id FROM teacher_pupils)));

  -- Parents and pupils keep their own children's / their own rows.
  FOREACH v_who IN ARRAY ARRAY['parent', 'student'] LOOP
    SELECT count(*) INTO v_bad FROM (
      SELECT tbl, row_md5 FROM seen s WHERE stage = 'before' AND s.who = v_who AND student_id IN (SELECT f.student_id FROM family_pupils f WHERE f.who = v_who)
      EXCEPT SELECT tbl, row_md5 FROM seen WHERE stage = 'after' AND seen.who = v_who) x;
    INSERT INTO proof VALUES (v_who || ' keeps every row of their own ' || CASE v_who WHEN 'parent' THEN 'children' ELSE 'record' END, v_bad = 0);
    SELECT count(*) INTO v_bad FROM seen s WHERE stage = 'after' AND s.who = v_who AND student_id NOT IN (SELECT f.student_id FROM family_pupils f WHERE f.who = v_who);
    INSERT INTO proof VALUES (v_who || ' reads no other pupil''s records', v_bad = 0);
  END LOOP;
END $$;

SELECT * FROM proof;
ROLLBACK;
