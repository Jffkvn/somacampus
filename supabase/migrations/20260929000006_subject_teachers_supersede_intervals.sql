-- Fix invalid intervals on same-date replacement (GPT P1).
-- History stays; only live (superseded_at IS NULL) rows participate in the
-- overlap exclusion. Close earlier/later starts without effective_to < effective_from.

ALTER TABLE public.subject_teachers
  ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ;

COMMENT ON COLUMN public.subject_teachers.superseded_at IS
  'Set when a newer allocation supersedes this projection; row kept as history.';

-- Exclusion applies only to live projections.
ALTER TABLE public.subject_teachers
  DROP CONSTRAINT IF EXISTS no_overlapping_stream_subject_teachers;

ALTER TABLE public.subject_teachers
  ADD CONSTRAINT no_overlapping_stream_subject_teachers
  EXCLUDE USING gist (
    stream_id WITH =,
    subject_id WITH =,
    daterange(effective_from, COALESCE(effective_to, 'infinity'::date), '[]') WITH &&
  ) WHERE (stream_id IS NOT NULL AND superseded_at IS NULL);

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
  v_already_live INT;
  v_new_to DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'approve_teaching_allocations_atomic: caller is not authenticated'
      USING ERRCODE = '42501';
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

    UPDATE public.teaching_allocations
    SET status = 'approved', approved_by = p_approved_by, approved_at = now(), updated_at = now()
    WHERE id = v_alloc.id;

    SELECT COUNT(*) INTO v_already_live
    FROM public.subject_teachers st
    WHERE st.school_id = v_alloc.school_id
      AND st.class_id = v_alloc.class_id
      AND st.subject_id = v_alloc.subject_id
      AND st.teacher_id = v_alloc.teacher_id
      AND st.effective_from IS NOT DISTINCT FROM v_alloc.effective_from
      AND st.effective_to IS NOT DISTINCT FROM v_alloc.effective_to
      AND st.stream_id IS NOT DISTINCT FROM v_alloc.stream_id
      AND st.superseded_at IS NULL;

    IF v_already_live = 0 THEN
      v_new_to := v_alloc.effective_to;

      -- Close earlier-start overlaps: end at day before new start (valid interval).
      UPDATE public.subject_teachers st
      SET effective_to = (v_alloc.effective_from - INTERVAL '1 day')::date,
          superseded_at = COALESCE(st.superseded_at, now())
      WHERE st.school_id = v_alloc.school_id
        AND st.class_id = v_alloc.class_id
        AND st.subject_id = v_alloc.subject_id
        AND st.stream_id IS NOT DISTINCT FROM v_alloc.stream_id
        AND st.superseded_at IS NULL
        AND st.effective_from < v_alloc.effective_from
        AND (st.effective_to IS NULL OR st.effective_to >= v_alloc.effective_from)
        AND (v_alloc.effective_from - INTERVAL '1 day')::date >= st.effective_from;

      -- Same-start or later-start overlaps: supersede without creating
      -- effective_to < effective_from (CHECK). History dates stay valid.
      UPDATE public.subject_teachers st
      SET superseded_at = now(),
          effective_to = CASE
            WHEN st.effective_to IS NULL OR st.effective_to > st.effective_from
              THEN st.effective_from -- collapse to a valid 1-day historical end
            ELSE st.effective_to
          END
      WHERE st.school_id = v_alloc.school_id
        AND st.class_id = v_alloc.class_id
        AND st.subject_id = v_alloc.subject_id
        AND st.stream_id IS NOT DISTINCT FROM v_alloc.stream_id
        AND st.superseded_at IS NULL
        AND st.effective_from >= v_alloc.effective_from
        AND (
          v_new_to IS NULL
          OR st.effective_from <= v_new_to
        );

      INSERT INTO public.subject_teachers (
        school_id, class_id, stream_id, subject_id, teacher_id, effective_from, effective_to, superseded_at
      ) VALUES (
        v_alloc.school_id, v_alloc.class_id, v_alloc.stream_id, v_alloc.subject_id,
        v_alloc.teacher_id, v_alloc.effective_from, v_alloc.effective_to, NULL
      );
    END IF;

    v_approved_count := v_approved_count + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'approved_count', v_approved_count, 'school_id', v_school_id);
END;
$$;
REVOKE ALL ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) TO authenticated;
