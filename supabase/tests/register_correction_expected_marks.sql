-- 20261024000001 (Codex review, finding 2); rolled back. A register correction sent with the marks
-- the sender last saw is refused if the register changed since; without them, saving is unchanged.
BEGIN;
CREATE TEMP TABLE proof (check_name TEXT, ok BOOLEAN) ON COMMIT DROP;
GRANT ALL ON proof TO authenticated;
DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  s RECORD; v_ct UUID; v_auth UUID; v_saw JSONB; v_records JSONB; v_flip UUID; v_msg TEXT; v_now TEXT;
BEGIN
  -- A saved morning register and its class teacher, with a sign-in.
  SELECT sas.* INTO s FROM public.student_attendance_sessions sas
  WHERE sas.school_id = g AND sas.timetable_entry_id IS NULL
    AND EXISTS (SELECT 1 FROM public.class_teachers ct JOIN public.employees e ON e.id = ct.teacher_id JOIN public.people p ON p.id = e.person_id
                WHERE ct.class_id = sas.class_id AND ct.stream_id IS NOT DISTINCT FROM sas.stream_id AND p.auth_user_id IS NOT NULL
                  AND ct.effective_from <= sas.date AND (ct.effective_to IS NULL OR ct.effective_to > sas.date))
  ORDER BY sas.date DESC LIMIT 1;
  SELECT ct.teacher_id, p.auth_user_id INTO v_ct, v_auth FROM public.class_teachers ct JOIN public.employees e ON e.id = ct.teacher_id JOIN public.people p ON p.id = e.person_id
  WHERE ct.class_id = s.class_id AND ct.stream_id IS NOT DISTINCT FROM s.stream_id AND ct.effective_from <= s.date AND (ct.effective_to IS NULL OR ct.effective_to > s.date) LIMIT 1;

  SELECT jsonb_object_agg(student_id::text, status) INTO v_saw FROM public.student_attendance_records WHERE session_id = s.id;
  SELECT student_id INTO v_flip FROM public.student_attendance_records WHERE session_id = s.id ORDER BY student_id LIMIT 1;
  -- The teacher's version: one pupil changed, with a reason.
  SELECT jsonb_agg(jsonb_build_object('student_id', student_id, 'status',
           CASE WHEN student_id = v_flip THEN CASE WHEN status = 'absent' THEN 'present' ELSE 'absent' END ELSE status END,
           'correction_reason', 'Proof: corrected on the phone'))
  INTO v_records FROM public.student_attendance_records WHERE session_id = s.id;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  -- 1. The marks seen are still the saved ones: accepted.
  BEGIN
    PERFORM public.record_daily_class_attendance_atomic(g, s.class_id, s.stream_id, s.date, v_ct, v_ct, v_records, v_saw);
    v_msg := 'accepted';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES ('a correction against the current marks is accepted', v_msg = 'accepted');

  -- 2. The old marks are sent again after the register changed (step 1): refused, nothing written.
  SELECT status INTO v_now FROM public.student_attendance_records WHERE session_id = s.id AND student_id = v_flip;
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.record_daily_class_attendance_atomic(g, s.class_id, s.stream_id, s.date, v_ct, v_ct,
      (SELECT jsonb_agg(jsonb_build_object('student_id', key, 'status', value #>> '{}', 'correction_reason', 'Proof: stale')) FROM jsonb_each(v_saw)), v_saw);
    v_msg := 'accepted';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES
    ('a correction against marks that changed since is refused', v_msg LIKE 'This register was changed after you last saw it.%'),
    ('the refused correction wrote nothing', (SELECT status FROM public.student_attendance_records WHERE session_id = s.id AND student_id = v_flip) = v_now);

  -- 3. Without the marks seen, saving behaves as before (a changed mark still needs a reason).
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.record_daily_class_attendance_atomic(g, s.class_id, s.stream_id, s.date, v_ct, v_ct,
      (SELECT jsonb_agg(jsonb_build_object('student_id', key, 'status', value #>> '{}')) FROM jsonb_each(v_saw)));
    v_msg := 'accepted';
  EXCEPTION WHEN OTHERS THEN v_msg := SQLERRM; END;
  RESET ROLE;
  INSERT INTO proof VALUES ('without the marks seen, a change still needs a reason (unchanged)', v_msg = 'An attendance correction needs a reason.');

  INSERT INTO proof VALUES ('anonymous visitors cannot call it', NOT has_function_privilege('anon', 'public.record_daily_class_attendance_atomic(uuid,uuid,uuid,date,uuid,uuid,jsonb,jsonb)', 'execute'));
END $$;
SELECT * FROM proof;
ROLLBACK;
