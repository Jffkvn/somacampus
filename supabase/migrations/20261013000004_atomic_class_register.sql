-- Save a daily register as one PostgreSQL transaction: session, pupil records,
-- correction audit and totals succeed together. No deleted history or fake IDs.
BEGIN;

-- The old helper admitted another school's leadership, timetable-only teachers
-- and superseded allocations. Retain legitimate single-record corrections but
-- narrow their existing RLS boundary to the same dated school responsibility.
CREATE OR REPLACE FUNCTION public.is_authorised_daily_attendance_recorder(
  p_school_id UUID, p_class_id UUID, p_stream_id UUID, p_date DATE
)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND p_date IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class_id AND c.school_id = p_school_id)
    AND (p_stream_id IS NULL OR EXISTS (
      SELECT 1 FROM public.streams s WHERE s.id = p_stream_id AND s.class_id = p_class_id
    ))
    AND (
      EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = auth.uid() AND ur.school_id = p_school_id
          AND ur.role_id IN ('admin', 'principal')
      )
      OR EXISTS (
        SELECT 1 FROM public.employees e
        JOIN public.people p ON p.id = e.person_id AND p.auth_user_id = auth.uid()
        JOIN public.user_roles ur ON ur.user_id = p.auth_user_id
          AND ur.school_id = e.school_id AND ur.role_id = 'teacher'
        WHERE e.school_id = p_school_id AND e.status = 'active'
          AND (
            EXISTS (
              SELECT 1 FROM public.class_teachers ct
              WHERE ct.school_id = p_school_id AND ct.teacher_id = e.id AND ct.class_id = p_class_id
                AND (ct.stream_id IS NULL OR ct.stream_id = p_stream_id)
                AND ct.effective_from <= p_date
                -- Class appointments use half-open validity intervals.
                AND (ct.effective_to IS NULL OR ct.effective_to > p_date)
            )
            OR EXISTS (
              SELECT 1 FROM public.subject_teachers st
              WHERE st.school_id = p_school_id AND st.teacher_id = e.id AND st.class_id = p_class_id
                AND (st.stream_id IS NULL OR st.stream_id = p_stream_id)
                AND st.superseded_at IS NULL AND st.effective_from <= p_date
                -- Subject allocations use inclusive end dates (20260929000006).
                AND (st.effective_to IS NULL OR st.effective_to >= p_date)
                AND public.is_active_official_subject(p_school_id, e.id, st.subject_id)
            )
          )
      )
    );
$$;
REVOKE ALL ON FUNCTION public.is_authorised_daily_attendance_recorder(UUID, UUID, UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_authorised_daily_attendance_recorder(UUID, UUID, UUID, DATE) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_daily_class_attendance_atomic(
  p_school_id UUID,
  p_class_id UUID,
  p_stream_id UUID,
  p_date DATE,
  p_class_teacher_id UUID,
  p_recorded_by_teacher_id UUID,
  p_records JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_caller_employee UUID;
  v_eligible_ids UUID[];
  v_supplied_ids UUID[];
  v_session public.student_attendance_sessions%ROWTYPE;
  v_row RECORD;
  v_existing_status TEXT;
  v_reason TEXT;
  v_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before recording a register.' USING ERRCODE = '42501';
  END IF;
  IF p_school_id IS NULL OR p_class_id IS NULL OR p_date IS NULL THEN
    RAISE EXCEPTION 'School, class and attendance date are required.' USING ERRCODE = '22023';
  END IF;

  -- Never replace malformed/unlinked actor IDs with a demo UUID. The provided
  -- actual-recorder employee must belong to this caller and this school.
  SELECT e.id INTO v_caller_employee
  FROM public.employees e
  JOIN public.people p ON p.id = e.person_id
  WHERE e.id = p_recorded_by_teacher_id AND e.school_id = p_school_id
    AND e.status = 'active' AND p.auth_user_id = auth.uid();
  IF v_caller_employee IS NULL THEN
    RAISE EXCEPTION 'The recorder must be your linked active staff record in this school.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_authorised_daily_attendance_recorder(p_school_id, p_class_id, p_stream_id, p_date) THEN
    RAISE EXCEPTION 'You are not assigned to record this class register on this date.' USING ERRCODE = '42501';
  END IF;
  IF p_class_teacher_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.class_teachers ct
    JOIN public.employees e ON e.id = ct.teacher_id AND e.school_id = ct.school_id
    WHERE ct.school_id = p_school_id AND ct.class_id = p_class_id
      AND (ct.stream_id IS NULL OR ct.stream_id = p_stream_id)
      AND ct.teacher_id = p_class_teacher_id AND ct.effective_from <= p_date
      AND (ct.effective_to IS NULL OR ct.effective_to > p_date)
  ) THEN
    RAISE EXCEPTION 'The responsible class teacher does not match the appointment on this date.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_records) IS DISTINCT FROM 'array' OR jsonb_array_length(p_records) = 0 THEN
    RAISE EXCEPTION 'A complete non-empty pupil register is required.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_records) AS r(value)
    WHERE jsonb_typeof(r.value) IS DISTINCT FROM 'object'
      OR NULLIF(btrim(r.value->>'student_id'), '') IS NULL
      OR r.value->>'status' IS NULL
      OR r.value->>'status' NOT IN ('present', 'absent', 'late', 'excused')
  ) THEN
    RAISE EXCEPTION 'Every pupil needs a valid student ID and attendance status.' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg((r.value->>'student_id')::uuid ORDER BY (r.value->>'student_id')::uuid)
  INTO v_supplied_ids FROM jsonb_array_elements(p_records) AS r(value);
  IF cardinality(v_supplied_ids) <> (SELECT count(DISTINCT id) FROM unnest(v_supplied_ids) AS ids(id)) THEN
    RAISE EXCEPTION 'A pupil occurs more than once in the register.' USING ERRCODE = '22023';
  END IF;

  -- The lock serialises the class/date, including whole-class vs stream saves.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_school_id::text || ':' || p_class_id::text || ':' || p_date::text, 0
  ));
  SELECT COALESCE(array_agg(DISTINCT se.student_id ORDER BY se.student_id), '{}'::uuid[])
  INTO v_eligible_ids
  FROM public.student_enrolments se
  WHERE se.school_id = p_school_id AND se.class_id = p_class_id
    AND (p_stream_id IS NULL OR se.stream_id = p_stream_id)
    AND se.start_date <= p_date AND (se.end_date IS NULL OR se.end_date >= p_date);
  IF cardinality(v_eligible_ids) = 0 OR v_supplied_ids IS DISTINCT FROM v_eligible_ids THEN
    RAISE EXCEPTION 'The register must contain exactly the pupils enrolled in this class on the selected date. Reload the register.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_session FROM public.student_attendance_sessions sas
  WHERE sas.school_id = p_school_id AND sas.class_id = p_class_id
    AND sas.stream_id IS NOT DISTINCT FROM p_stream_id AND sas.date = p_date
  FOR UPDATE;
  IF v_session.id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.student_attendance_records sar
    WHERE sar.session_id = v_session.id
      AND (sar.school_id <> p_school_id OR sar.class_id <> p_class_id
        OR sar.stream_id IS DISTINCT FROM p_stream_id OR sar.date <> p_date
        OR NOT (sar.student_id = ANY(v_eligible_ids)))
  ) THEN
    RAISE EXCEPTION 'This saved register conflicts with enrolment history. Ask the school office to review it.' USING ERRCODE = '22023';
  END IF;

  -- Validate correction reasons before any session/record mutation. A second
  -- validation at each write remains unnecessary because the advisory/session
  -- locks serialise register saves and existing records are row locked here.
  FOR v_row IN
    SELECT (r.value->>'student_id')::uuid AS student_id, r.value->>'status' AS status,
      r.value->>'remarks' AS remarks, r.value->>'correction_reason' AS correction_reason
    FROM jsonb_array_elements(p_records) AS r(value)
  LOOP
    SELECT sar.status INTO v_existing_status FROM public.student_attendance_records sar
    WHERE sar.session_id = v_session.id AND sar.student_id = v_row.student_id FOR UPDATE;
    IF FOUND AND v_existing_status IS DISTINCT FROM v_row.status
      AND COALESCE(NULLIF(btrim(v_row.correction_reason), ''), NULLIF(btrim(v_row.remarks), '')) IS NULL THEN
      RAISE EXCEPTION 'An attendance correction needs a reason.' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF v_session.id IS NULL THEN
    INSERT INTO public.student_attendance_sessions (
      school_id, class_id, stream_id, date, teacher_id,
      class_teacher_id, recorded_by_teacher_id, recorded_at
    ) VALUES (
      p_school_id, p_class_id, p_stream_id, p_date, v_caller_employee,
      p_class_teacher_id, v_caller_employee, clock_timestamp()
    ) RETURNING * INTO v_session;
  ELSE
    UPDATE public.student_attendance_sessions SET
      class_teacher_id = p_class_teacher_id, recorded_by_teacher_id = v_caller_employee,
      recorded_at = clock_timestamp()
    WHERE id = v_session.id RETURNING * INTO v_session;
  END IF;

  FOR v_row IN
    SELECT (r.value->>'student_id')::uuid AS student_id, r.value->>'status' AS status,
      r.value->>'remarks' AS remarks, r.value->>'correction_reason' AS correction_reason,
      r.value ? 'remarks' AS has_remarks
    FROM jsonb_array_elements(p_records) WITH ORDINALITY AS r(value, ordinal)
    ORDER BY r.ordinal
  LOOP
    v_reason := COALESCE(NULLIF(btrim(v_row.correction_reason), ''), NULLIF(btrim(v_row.remarks), ''));
    INSERT INTO public.student_attendance_records AS saved (
      session_id, student_id, school_id, class_id, stream_id, date,
      status, remarks, recorded_by, recorded_at
    ) VALUES (
      v_session.id, v_row.student_id, p_school_id, p_class_id, p_stream_id, p_date,
      v_row.status, v_row.remarks, v_caller_employee, clock_timestamp()
    )
    ON CONFLICT (session_id, student_id) DO UPDATE SET
      status = EXCLUDED.status,
      remarks = CASE WHEN v_row.has_remarks THEN EXCLUDED.remarks ELSE saved.remarks END,
      corrected_by = CASE WHEN saved.status IS DISTINCT FROM EXCLUDED.status THEN v_caller_employee ELSE saved.corrected_by END,
      corrected_at = CASE WHEN saved.status IS DISTINCT FROM EXCLUDED.status THEN clock_timestamp() ELSE saved.corrected_at END,
      correction_reason = CASE WHEN saved.status IS DISTINCT FROM EXCLUDED.status THEN v_reason ELSE saved.correction_reason END;
    -- Existing log_attendance_record_correction() emits one history row only
    -- when the status actually changes. Any record/trigger error propagates.
  END LOOP;

  SELECT count(*) INTO v_count FROM public.student_attendance_records WHERE session_id = v_session.id;
  IF v_count <> cardinality(v_eligible_ids) THEN
    RAISE EXCEPTION 'The saved pupil count does not match the register.' USING ERRCODE = '23514';
  END IF;
  UPDATE public.student_attendance_sessions sas SET
    total_students = counts.total_students, present_count = counts.present_count,
    absent_count = counts.absent_count, late_count = counts.late_count,
    excused_count = counts.excused_count
  FROM (
    SELECT count(*)::int AS total_students,
      count(*) FILTER (WHERE status = 'present')::int AS present_count,
      count(*) FILTER (WHERE status = 'absent')::int AS absent_count,
      count(*) FILTER (WHERE status = 'late')::int AS late_count,
      count(*) FILTER (WHERE status = 'excused')::int AS excused_count
    FROM public.student_attendance_records WHERE session_id = v_session.id
  ) counts
  WHERE sas.id = v_session.id RETURNING sas.* INTO v_session;
  RETURN to_jsonb(v_session);
END;
$$;
REVOKE ALL ON FUNCTION public.record_daily_class_attendance_atomic(UUID, UUID, UUID, DATE, UUID, UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_daily_class_attendance_atomic(UUID, UUID, UUID, DATE, UUID, UUID, JSONB) TO authenticated;

COMMIT;
