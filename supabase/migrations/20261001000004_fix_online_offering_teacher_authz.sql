-- 20261001000004_fix_online_offering_teacher_authz.sql
-- Fix online offering teacher authorization in is_teacher_authorized_for_quiz_context.
-- Connects online_offerings to instructors via online_teaching_assignments and online_sessions,
-- matching the real online centre data model (online_offerings does not have instructor_employee_id).

CREATE OR REPLACE FUNCTION public.is_teacher_authorized_for_quiz_context(
  p_school_id UUID,
  p_class_id UUID,
  p_subject_id UUID,
  p_stream_id UUID,
  p_online_offering_id UUID,
  p_teaching_sequence_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_employee_id UUID;
  v_seq_class_id UUID;
  v_seq_subject_id UUID;
  v_seq_stream_id UUID;
  v_now_date DATE := CURRENT_DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 1. Leadership retains school-wide authoring & governance rights
  IF public.is_school_staff_role(p_school_id, 'admin', 'principal') THEN
    RETURN TRUE;
  END IF;

  -- 2. Non-leadership must have teacher staff role in this school
  IF NOT public.is_school_staff_role(p_school_id, 'teacher') THEN
    RETURN FALSE;
  END IF;

  SELECT e.id INTO v_employee_id
  FROM public.employees e
  JOIN public.people p ON p.id = e.person_id
  WHERE p.auth_user_id = auth.uid() AND e.school_id = p_school_id
  LIMIT 1;

  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 3. Check Physical Class Context
  IF p_class_id IS NOT NULL AND p_subject_id IS NOT NULL THEN
    -- Must have an active official appointment (not revoked)
    IF NOT public.is_active_official_subject(p_school_id, v_employee_id, p_subject_id) THEN
      RETURN FALSE;
    END IF;

    -- Must have an active or approved teaching allocation
    IF NOT EXISTS (
      SELECT 1 FROM public.teaching_allocations ta
      WHERE ta.school_id = p_school_id
        AND ta.teacher_id = v_employee_id
        AND ta.class_id = p_class_id
        AND ta.subject_id = p_subject_id
        AND ta.status IN ('active', 'approved')
        AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
        AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
        AND (p_stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = p_stream_id)
    ) THEN
      RETURN FALSE;
    END IF;

    RETURN TRUE;
  END IF;

  -- 4. Check Online Offering Context
  IF p_online_offering_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.online_offerings oo
      WHERE oo.id = p_online_offering_id
        AND oo.school_id = p_school_id
        AND (
          EXISTS (
            SELECT 1 FROM public.online_teaching_assignments ota
            JOIN public.online_teacher_engagements ote ON ote.id = ota.engagement_id
            WHERE ota.offering_id = oo.id
              AND ote.employee_id = v_employee_id
              AND ota.status = 'active'
              AND ote.status = 'active'
          )
          OR
          EXISTS (
            SELECT 1 FROM public.online_sessions os
            WHERE os.offering_id = oo.id
              AND os.teacher_id = v_employee_id
          )
        )
    ) THEN
      RETURN TRUE;
    END IF;
    RETURN FALSE;
  END IF;

  -- 5. Check Teaching Sequence Context
  IF p_teaching_sequence_id IS NOT NULL THEN
    SELECT sow.class_id, sow.subject_id, sow.stream_id
    INTO v_seq_class_id, v_seq_subject_id, v_seq_stream_id
    FROM public.teaching_sequences ts
    JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
    JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
    WHERE ts.id = p_teaching_sequence_id AND sow.school_id = p_school_id;

    IF v_seq_class_id IS NOT NULL AND v_seq_subject_id IS NOT NULL THEN
      IF NOT public.is_active_official_subject(p_school_id, v_employee_id, v_seq_subject_id) THEN
        RETURN FALSE;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.teaching_allocations ta
        WHERE ta.school_id = p_school_id
          AND ta.teacher_id = v_employee_id
          AND ta.class_id = v_seq_class_id
          AND ta.subject_id = v_seq_subject_id
          AND ta.status IN ('active', 'approved')
          AND (ta.effective_from IS NULL OR ta.effective_from <= v_now_date)
          AND (ta.effective_to IS NULL OR ta.effective_to >= v_now_date)
          AND (v_seq_stream_id IS NULL OR ta.stream_id IS NULL OR ta.stream_id = v_seq_stream_id)
      ) THEN
        RETURN FALSE;
      END IF;

      RETURN TRUE;
    END IF;

    RETURN FALSE;
  END IF;

  RETURN FALSE;
END;
$$;
