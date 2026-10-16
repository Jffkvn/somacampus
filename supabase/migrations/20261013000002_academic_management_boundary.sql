-- Teacher-first pilot: academic administration is principal/admin only.
-- A director is provisioned in user_roles with the principal permission bundle;
-- employee job title may say Director. No grant derives from editable metadata.
-- Keep is_leadership_in_school unchanged: bursar access to finance is independent.

CREATE OR REPLACE FUNCTION public.is_school_academic_manager(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = p_school_id
      AND ur.role_id IN ('admin', 'principal')
  );
$$;
REVOKE ALL ON FUNCTION public.is_school_academic_manager(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_school_academic_manager(UUID) TO authenticated;

-- SECURITY DEFINER avoids policy recursion between timetable headers and entries.
-- A teacher can read only their own active published timetable; managers can read
-- their school's drafts/history. The optional teacher id scopes an entry itself.
CREATE OR REPLACE FUNCTION public.can_read_school_timetable(p_timetable_id UUID, p_teacher_id UUID DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.timetables tt
    WHERE tt.id = p_timetable_id AND (
      public.is_school_academic_manager(tt.school_id)
      OR (tt.is_active AND tt.status = 'published' AND EXISTS (
        SELECT 1 FROM public.timetable_entries te
        JOIN public.employees e ON e.id = te.teacher_id AND e.school_id = tt.school_id
        JOIN public.people p ON p.id = e.person_id
        JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = tt.school_id
        WHERE te.timetable_id = tt.id AND p.auth_user_id = auth.uid()
          AND ur.role_id = 'teacher'
          AND (p_teacher_id IS NULL OR e.id = p_teacher_id)
      ))
    )
  );
$$;
REVOKE ALL ON FUNCTION public.can_read_school_timetable(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_school_timetable(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS timetables_auth_read ON public.timetables;
CREATE POLICY timetables_auth_read ON public.timetables FOR SELECT TO authenticated
  USING (public.can_read_school_timetable(id));
DROP POLICY IF EXISTS timetable_entries_auth_read ON public.timetable_entries;
CREATE POLICY timetable_entries_auth_read ON public.timetable_entries FOR SELECT TO authenticated
  USING (public.can_read_school_timetable(timetable_id, teacher_id));

-- Existing reads remain in place. Calendar cancellation is UPDATE, never DELETE.
DROP POLICY IF EXISTS school_calendars_leadership_write ON public.school_calendars;
DROP POLICY IF EXISTS school_calendars_academic_insert ON public.school_calendars;
CREATE POLICY school_calendars_academic_insert ON public.school_calendars FOR INSERT TO authenticated
  WITH CHECK (public.is_school_academic_manager(school_id));
DROP POLICY IF EXISTS school_calendars_academic_update ON public.school_calendars;
CREATE POLICY school_calendars_academic_update ON public.school_calendars FOR UPDATE TO authenticated
  USING (public.is_school_academic_manager(school_id))
  WITH CHECK (public.is_school_academic_manager(school_id));

DROP POLICY IF EXISTS calendar_events_leadership_write ON public.calendar_events;
DROP POLICY IF EXISTS calendar_events_academic_insert ON public.calendar_events;
CREATE POLICY calendar_events_academic_insert ON public.calendar_events FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.school_calendars c
    WHERE c.id = school_calendar_id AND public.is_school_academic_manager(c.school_id)));
DROP POLICY IF EXISTS calendar_events_academic_update ON public.calendar_events;
CREATE POLICY calendar_events_academic_update ON public.calendar_events FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.school_calendars c
    WHERE c.id = school_calendar_id AND public.is_school_academic_manager(c.school_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.school_calendars c
    WHERE c.id = school_calendar_id AND public.is_school_academic_manager(c.school_id)));

ALTER POLICY timetable_policies_write ON public.school_timetable_policies
  USING (public.is_school_academic_manager(school_id))
  WITH CHECK (public.is_school_academic_manager(school_id));
ALTER POLICY subject_preferences_write ON public.timetable_subject_preferences
  USING (public.is_school_academic_manager(school_id))
  WITH CHECK (public.is_school_academic_manager(school_id));
ALTER POLICY teacher_official_subjects_write ON public.teacher_official_subjects
  USING (public.is_school_academic_manager(school_id))
  WITH CHECK (public.is_school_academic_manager(school_id));
ALTER POLICY teaching_allocations_write ON public.teaching_allocations
  USING (public.is_school_academic_manager(school_id))
  WITH CHECK (public.is_school_academic_manager(school_id));

-- Preserve the latest allocation lifecycle and publish invariants. Timetable
-- creation also validates each reference within the authorised school.

-- Existing implementation from 20260929000003_official_subject_revoke_lifecycle.sql.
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
  IF NOT public.is_school_academic_manager(p_school_id) THEN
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

REVOKE ALL ON FUNCTION public.appoint_teacher_subject(UUID, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.appoint_teacher_subject(UUID, UUID, UUID, TEXT) TO authenticated;

-- Existing implementation from 20260922000010_create_timetable_reviewed_inactive.sql.
CREATE OR REPLACE FUNCTION public.create_timetable_with_entries(
  p_school_id UUID,
  p_term_id UUID,
  p_name TEXT,
  p_entries JSONB,
  p_scorecard JSONB DEFAULT NULL,
  p_base_timetable_id UUID DEFAULT NULL,
  p_is_ai_generated BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_timetable_id UUID;
  v_entry JSONB;
BEGIN
  -- 1. Authentication check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'create_timetable_with_entries: caller is not authenticated'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Leadership check (same gate as approve/publish RPCs)
  IF NOT public.is_school_academic_manager(p_school_id) THEN
    RAISE EXCEPTION 'create_timetable_with_entries: caller is not authorized leadership for school %',
      p_school_id USING ERRCODE = '42501';
  END IF;

  -- 3. School must exist
  IF NOT EXISTS (SELECT 1 FROM public.schools s WHERE s.id = p_school_id) THEN
    RAISE EXCEPTION 'create_timetable_with_entries: school % not found', p_school_id
      USING ERRCODE = 'P0002';
  END IF;

  -- A foreign term or base timetable must never be attached to this school.
  IF NOT EXISTS (
    SELECT 1 FROM public.terms t
    JOIN public.academic_years ay ON ay.id = t.academic_year_id
    WHERE t.id = p_term_id AND ay.school_id = p_school_id
  ) THEN
    RAISE EXCEPTION 'create_timetable_with_entries: term does not belong to this school'
      USING ERRCODE = '22023';
  END IF;
  IF p_base_timetable_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.timetables tt
    WHERE tt.id = p_base_timetable_id AND tt.school_id = p_school_id
  ) THEN
    RAISE EXCEPTION 'create_timetable_with_entries: base timetable does not belong to this school'
      USING ERRCODE = '22023';
  END IF;

  -- 4. Validate entries payload shape before inserting anything
  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'create_timetable_with_entries: p_entries must be a JSON array'
      USING ERRCODE = '22023';
  END IF;
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries) LOOP
    IF (v_entry->>'class_id') IS NULL OR (v_entry->>'subject_id') IS NULL
       OR (v_entry->>'teacher_id') IS NULL OR (v_entry->>'day_of_week') IS NULL
       OR (v_entry->>'start_time') IS NULL OR (v_entry->>'end_time') IS NULL THEN
      RAISE EXCEPTION 'create_timetable_with_entries: entry missing required field: %', v_entry
        USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = (v_entry->>'class_id')::uuid AND c.school_id = p_school_id)
       OR NOT EXISTS (SELECT 1 FROM public.subjects sub WHERE sub.id = (v_entry->>'subject_id')::uuid AND sub.school_id = p_school_id)
       OR NOT EXISTS (
         SELECT 1 FROM public.employees e
         WHERE e.id = (v_entry->>'teacher_id')::uuid AND e.school_id = p_school_id
       ) THEN
      RAISE EXCEPTION 'create_timetable_with_entries: class, subject and teacher must belong to this school: %',
        v_entry USING ERRCODE = '22023';
    END IF;
    IF (v_entry->>'stream_id') IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.streams st
      WHERE st.id = (v_entry->>'stream_id')::uuid
        AND st.class_id = (v_entry->>'class_id')::uuid
    ) THEN
      RAISE EXCEPTION 'create_timetable_with_entries: stream does not belong to the selected class'
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- 5. Create the timetable ('reviewed', NOT active) + entries atomically.
  --    publish_timetable_atomic owns activation and archives its predecessors.
  INSERT INTO public.timetables (
    school_id, term_id, name, status, is_active,
    constraint_scorecard, base_timetable_id, is_ai_generated
  )
  VALUES (
    p_school_id, p_term_id, p_name, 'reviewed', false,
    p_scorecard, p_base_timetable_id, p_is_ai_generated
  )
  RETURNING id INTO v_timetable_id;

  INSERT INTO public.timetable_entries (
    timetable_id, class_id, stream_id, subject_id, teacher_id, room_name,
    day_of_week, start_time, end_time
  )
  SELECT
    v_timetable_id,
    (e->>'class_id')::uuid,
    (e->>'stream_id')::uuid,
    (e->>'subject_id')::uuid,
    (e->>'teacher_id')::uuid,
    e->>'room_name',
    (e->>'day_of_week')::int,
    (e->>'start_time')::time,
    (e->>'end_time')::time
  FROM jsonb_array_elements(p_entries) AS e;

  RETURN v_timetable_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_timetable_with_entries(UUID, UUID, TEXT, JSONB, JSONB, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_timetable_with_entries(UUID, UUID, TEXT, JSONB, JSONB, UUID, BOOLEAN) TO authenticated;

-- Existing implementation from 20260929000006_subject_teachers_supersede_intervals.sql.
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
  IF NOT public.is_school_academic_manager(v_school_id) THEN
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

REVOKE ALL ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_teaching_allocations_atomic(UUID[], UUID) TO authenticated;

-- Existing implementation from 20260922000015_timetable_scorecard_attestation.sql.
CREATE OR REPLACE FUNCTION public.approve_timetable_atomic(
  p_timetable_id UUID,
  p_approved_by UUID,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tt public.timetables%ROWTYPE;
  v_hard_violations INT;
  v_approver_person UUID;
BEGIN
  -- 1. Authentication check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'approve_timetable_atomic: caller is not authenticated'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Fetch and lock timetable
  SELECT * INTO v_tt FROM public.timetables WHERE id = p_timetable_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Timetable % not found', p_timetable_id
      USING ERRCODE = 'P0002';
  END IF;

  -- 3. Leadership check
  IF NOT public.is_school_academic_manager(v_tt.school_id) THEN
    RAISE EXCEPTION 'approve_timetable_atomic: caller is not authorized leadership for school %', v_tt.school_id
      USING ERRCODE = '42501';
  END IF;

  -- 4. Invariant check: zero hard constraint violations (hard block - the
  --    bypass below covers a MISSING scorecard, never recorded violations).
  v_hard_violations := COALESCE((v_tt.constraint_scorecard->>'hardViolationsCount')::int, 0);
  IF v_hard_violations > 0 THEN
    RAISE EXCEPTION 'Timetable % has % hard constraint violations; cannot approve', p_timetable_id, v_hard_violations
      USING ERRCODE = 'P0001';
  END IF;

  -- 5. Approver employee verification
  IF NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = p_approved_by AND e.school_id = v_tt.school_id
  ) THEN
    RAISE EXCEPTION 'Approver employee % does not belong to school %', p_approved_by, v_tt.school_id
      USING ERRCODE = 'P0001';
  END IF;

  -- 6. Attestation rule: a timetable with NO scorecard may only be approved
  --    with an explicit leadership bypass note (stored for audit). Recorded
  --    hard violations are never bypassable (checked above).
  IF v_tt.constraint_scorecard IS NULL THEN
    IF p_note IS NULL OR btrim(p_note) = '' THEN
      RAISE EXCEPTION 'approve_timetable_atomic: timetable % has no solver scorecard - a leadership bypass note is required to approve it', p_timetable_id
        USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT p.id INTO v_approver_person
  FROM public.people p
  WHERE p.auth_user_id = auth.uid()
  LIMIT 1;

  -- 7. Transition status
  UPDATE public.timetables
  SET status = 'approved',
      approved_by = p_approved_by,
      approved_at = now(),
      updated_at = now(),
      approval_note = CASE
        WHEN v_tt.constraint_scorecard IS NULL
        THEN 'Scorecard bypass approved: ' || btrim(p_note)
        ELSE v_tt.approval_note
      END
  WHERE id = p_timetable_id;

  RETURN jsonb_build_object(
    'success', true,
    'timetable_id', p_timetable_id,
    'status', 'approved',
    'approved_by', p_approved_by
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_timetable_atomic(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_timetable_atomic(UUID, UUID, TEXT) TO authenticated;

-- Existing implementation from 20260916000001_phase9_fixbatch.sql.
CREATE OR REPLACE FUNCTION public.publish_timetable_atomic(
  p_timetable_id UUID,
  p_published_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id UUID;
  v_term_id UUID;
  v_status TEXT;
  v_scorecard JSONB;
  v_hard_violations INT;
  v_archived_count INT;
BEGIN
  -- 1. In-function authentication check
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'publish_timetable_atomic: caller is not authenticated'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Fetch target timetable
  SELECT school_id, term_id, status, constraint_scorecard
  INTO v_school_id, v_term_id, v_status, v_scorecard
  FROM public.timetables
  WHERE id = p_timetable_id;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'Timetable % not found', p_timetable_id
      USING ERRCODE = 'P0002';
  END IF;

  -- 3. Authorization check: caller must be school leadership
  IF NOT public.is_school_academic_manager(v_school_id) THEN
    RAISE EXCEPTION 'publish_timetable_atomic: caller is not authorized leadership for school %', v_school_id
      USING ERRCODE = '42501';
  END IF;

  -- 4. State machine prerequisite: target timetable must be in 'approved' status
  IF v_status <> 'approved' THEN
    RAISE EXCEPTION 'Timetable % is in status %, must be approved before publication', p_timetable_id, v_status
      USING ERRCODE = 'P0001';
  END IF;

  -- 5. Invariant check: zero hard constraint violations
  v_hard_violations := COALESCE((v_scorecard->>'hardViolationsCount')::int, 0);
  IF v_hard_violations > 0 THEN
    RAISE EXCEPTION 'Timetable % has % hard constraint violations; cannot publish', p_timetable_id, v_hard_violations
      USING ERRCODE = 'P0001';
  END IF;

  -- 6. Verify publisher employee belongs to this school
  IF NOT EXISTS (
    SELECT 1 FROM public.employees e
    WHERE e.id = p_published_by
      AND e.school_id = v_school_id
  ) THEN
    RAISE EXCEPTION 'Publisher employee % does not belong to school %', p_published_by, v_school_id
      USING ERRCODE = 'P0001';
  END IF;

  -- 7. Archive previously active published timetable for this school and term
  UPDATE public.timetables
  SET is_active = false,
      status = 'archived',
      updated_at = now()
  WHERE school_id = v_school_id
    AND term_id = v_term_id
    AND is_active = true
    AND id <> p_timetable_id;

  GET DIAGNOSTICS v_archived_count = ROW_COUNT;

  -- 8. Transactionally publish the target timetable
  UPDATE public.timetables
  SET is_active = true,
      status = 'published',
      published_at = now(),
      approved_by = p_published_by,
      updated_at = now()
  WHERE id = p_timetable_id;

  RETURN jsonb_build_object(
    'success', true,
    'timetable_id', p_timetable_id,
    'archived_count', v_archived_count,
    'status', 'published'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.publish_timetable_atomic(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_timetable_atomic(UUID, UUID) TO authenticated;
