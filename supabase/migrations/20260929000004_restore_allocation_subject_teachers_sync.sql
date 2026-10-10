-- Restore subject_teachers projection dropped when approve_teaching_allocations_atomic
-- was rewritten in 20260929000003 (revocation checks only). Keep revoked_at gate.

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
    RAISE EXCEPTION 'approve_teaching_allocations_atomic: caller is not authenticated'
      USING ERRCODE = '42501';
  END IF;

  SELECT school_id INTO v_school_id
  FROM public.employees
  WHERE id = p_approved_by;
  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'Approver employee % not found', p_approved_by
      USING ERRCODE = 'P0002';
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
      RAISE EXCEPTION 'Allocation % does not belong to school %', v_alloc.id, v_school_id
        USING ERRCODE = 'P0001';
    END IF;

    -- Revoked appointments must not authorize allocation (GPT lifecycle).
    IF NOT public.is_active_official_subject(v_alloc.school_id, v_alloc.teacher_id, v_alloc.subject_id) THEN
      RAISE EXCEPTION 'Allocation % teacher % is not appointed to official subject %',
        v_alloc.id, v_alloc.teacher_id, v_alloc.subject_id
        USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.classes c WHERE c.id = v_alloc.class_id AND c.school_id = v_alloc.school_id
    ) THEN
      RAISE EXCEPTION 'Allocation % class % does not belong to school %',
        v_alloc.id, v_alloc.class_id, v_alloc.school_id
        USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.teaching_allocations
    SET status = 'approved',
        approved_by = p_approved_by,
        approved_at = now(),
        updated_at = now()
    WHERE id = v_alloc.id;

    -- Derived compatibility projection consumed by communication / authz paths.
    IF v_alloc.stream_id IS NOT NULL THEN
      DELETE FROM public.subject_teachers
      WHERE stream_id = v_alloc.stream_id
        AND subject_id = v_alloc.subject_id
        AND effective_from = v_alloc.effective_from;

      INSERT INTO public.subject_teachers (
        school_id, class_id, stream_id, subject_id, teacher_id, effective_from, effective_to
      ) VALUES (
        v_alloc.school_id, v_alloc.class_id, v_alloc.stream_id, v_alloc.subject_id,
        v_alloc.teacher_id, v_alloc.effective_from, v_alloc.effective_to
      );
    ELSE
      INSERT INTO public.subject_teachers (
        school_id, class_id, stream_id, subject_id, teacher_id, effective_from, effective_to
      ) VALUES (
        v_alloc.school_id, v_alloc.class_id, NULL, v_alloc.subject_id,
        v_alloc.teacher_id, v_alloc.effective_from, v_alloc.effective_to
      );
    END IF;

    v_approved_count := v_approved_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'approved_count', v_approved_count,
    'school_id', v_school_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) TO authenticated;
