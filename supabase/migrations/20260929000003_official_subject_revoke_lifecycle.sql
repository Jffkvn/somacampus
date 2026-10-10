-- Revoke → deny → reappoint lifecycle for teacher_official_subjects.
-- (GPT follow-up: revoked_at was UI-only; authz and reappoint ignored it.)

CREATE OR REPLACE FUNCTION public.is_active_official_subject(
  p_school_id UUID,
  p_teacher_id UUID,
  p_subject_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_official_subjects tos
    WHERE tos.school_id = p_school_id
      AND tos.teacher_id = p_teacher_id
      AND tos.subject_id = p_subject_id
      AND tos.revoked_at IS NULL
  );
$$;
REVOKE ALL ON FUNCTION public.is_active_official_subject(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_official_subject(UUID, UUID, UUID) TO authenticated;

-- Reappoint must revive the row (clear revoked_at).
CREATE OR REPLACE FUNCTION public.appoint_teacher_subject(
  p_school_id UUID,
  p_teacher_id UUID,
  p_subject_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_uid UUID;
  v_id UUID;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_leadership_in_school(p_school_id) THEN
    RAISE EXCEPTION 'Only school leadership can appoint official teaching subjects' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.employees WHERE id = p_teacher_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'Teacher % does not belong to school %', p_teacher_id, p_school_id USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id = p_subject_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'Subject % does not belong to school %', p_subject_id, p_school_id USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.teacher_official_subjects (
    school_id, teacher_id, subject_id, appointed_at, notes, revoked_at
  ) VALUES (
    p_school_id, p_teacher_id, p_subject_id, CURRENT_DATE, nullif(trim(p_notes), ''), NULL
  )
  ON CONFLICT (school_id, teacher_id, subject_id)
  DO UPDATE SET
    notes = EXCLUDED.notes,
    appointed_at = CURRENT_DATE,
    revoked_at = NULL
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.appoint_teacher_subject(UUID, UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.appoint_teacher_subject(UUID, UUID, UUID, TEXT) TO authenticated;

-- Allocation eligibility trigger must ignore revoked appointments.
CREATE OR REPLACE FUNCTION public.check_teaching_allocation_subject_eligibility()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT public.is_active_official_subject(NEW.school_id, NEW.teacher_id, NEW.subject_id) THEN
    RAISE EXCEPTION 'Teacher % is not officially appointed to teach subject % in school %',
      NEW.teacher_id, NEW.subject_id, NEW.school_id
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Assignment creator authz must ignore revoked appointments.
CREATE OR REPLACE FUNCTION public.is_authorised_assignment_creator(
  p_school_id UUID,
  p_class_id UUID,
  p_stream_id UUID,
  p_subject_id UUID,
  p_assigned_date DATE,
  p_online_session_id UUID DEFAULT NULL,
  p_online_offering_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_employee_id UUID;
  v_is_admin_or_principal BOOLEAN := false;
  v_is_session_teacher BOOLEAN := false;
  v_is_offering_teacher BOOLEAN := false;
  v_is_subject_teacher BOOLEAN := false;
  v_is_scheduled_teacher BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user_id
      AND ur.school_id = p_school_id
      AND (r.id IN ('admin', 'principal') OR r.name IN ('admin', 'principal'))
  ) INTO v_is_admin_or_principal;
  IF v_is_admin_or_principal THEN
    RETURN true;
  END IF;

  SELECT e.id INTO v_employee_id
  FROM public.employees e
  JOIN public.people p ON p.id = e.person_id
  WHERE p.auth_user_id = v_user_id
    AND e.school_id = p_school_id
  ORDER BY e.hire_date DESC NULLS LAST
  LIMIT 1;
  IF v_employee_id IS NULL THEN
    RETURN false;
  END IF;

  IF p_online_session_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.online_sessions s
      WHERE s.id = p_online_session_id
        AND s.school_id = p_school_id
        AND s.teacher_id = v_employee_id
    ) INTO v_is_session_teacher;
    IF v_is_session_teacher THEN
      RETURN true;
    END IF;
  END IF;

  IF p_online_offering_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.online_teaching_assignments ta
      JOIN public.online_teacher_engagements te ON te.id = ta.engagement_id
      WHERE ta.offering_id = p_online_offering_id
        AND te.school_id = p_school_id
        AND te.employee_id = v_employee_id
        AND te.status = 'active'
        AND ta.status = 'active'
    ) INTO v_is_offering_teacher;
    IF v_is_offering_teacher THEN
      RETURN true;
    END IF;
  END IF;

  IF p_subject_id IS NOT NULL THEN
    v_is_subject_teacher := public.is_active_official_subject(p_school_id, v_employee_id, p_subject_id);
    IF v_is_subject_teacher THEN
      RETURN true;
    END IF;
  END IF;

  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL AND p_assigned_date IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.timetable_entries te
      JOIN public.timetables t ON t.id = te.timetable_id
      WHERE t.school_id = p_school_id
        AND te.class_id = p_class_id
        AND te.subject_id = p_subject_id
        AND te.teacher_id = v_employee_id
        AND (p_stream_id IS NULL OR te.stream_id = p_stream_id OR te.stream_id IS NULL)
    ) INTO v_is_scheduled_teacher;
  END IF;

  RETURN COALESCE(v_is_scheduled_teacher, false);
END;
$$;
REVOKE ALL ON FUNCTION public.is_authorised_assignment_creator(UUID, UUID, UUID, UUID, DATE, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorised_assignment_creator(UUID, UUID, UUID, UUID, DATE, UUID, UUID) TO authenticated;

-- Allocation approval must reject revoked appointments.
CREATE OR REPLACE FUNCTION public.approve_teaching_allocations_atomic(
  p_allocation_ids UUID[],
  p_approved_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alloc RECORD;
  v_school_id UUID;
  v_approved_count INT := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'approve_teaching_allocations_atomic: caller is not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT school_id INTO v_school_id FROM public.employees WHERE id = p_approved_by;
  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'Approver employee % not found', p_approved_by USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.is_leadership_in_school(v_school_id) THEN
    RAISE EXCEPTION 'approve_teaching_allocations_atomic: caller is not authorized leadership for school %', v_school_id
      USING ERRCODE = '42501';
  END IF;

  FOR v_alloc IN
    SELECT * FROM public.teaching_allocations
    WHERE id = ANY(p_allocation_ids)
    FOR UPDATE
  LOOP
    IF v_alloc.school_id <> v_school_id THEN
      RAISE EXCEPTION 'Allocation % does not belong to school %', v_alloc.id, v_school_id USING ERRCODE = 'P0001';
    END IF;

    IF NOT public.is_active_official_subject(v_alloc.school_id, v_alloc.teacher_id, v_alloc.subject_id) THEN
      RAISE EXCEPTION 'Allocation % teacher % is not appointed to official subject %',
        v_alloc.id, v_alloc.teacher_id, v_alloc.subject_id USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.classes c WHERE c.id = v_alloc.class_id AND c.school_id = v_alloc.school_id
    ) THEN
      RAISE EXCEPTION 'Allocation % class % does not belong to school %', v_alloc.id, v_alloc.class_id, v_alloc.school_id
        USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.teaching_allocations
    SET status = 'approved', approved_by = p_approved_by, approved_at = now(), updated_at = now()
    WHERE id = v_alloc.id;
    v_approved_count := v_approved_count + 1;
  END LOOP;

  RETURN jsonb_build_object('approved_count', v_approved_count);
END;
$$;
REVOKE ALL ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) TO authenticated;
