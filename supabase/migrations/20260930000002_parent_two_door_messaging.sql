-- Parent two-door messaging: Class Teacher + School Office.
-- Server-side routing; admin/principal oversight stays in RLS.

ALTER TABLE public.communication_threads
  ADD COLUMN IF NOT EXISTS door TEXT
    CHECK (door IS NULL OR door IN ('class_teacher', 'school_office', 'peer')),
  ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES public.students(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.communication_threads.door IS
  'Parent entry door: class_teacher (everyday learning) | school_office (fees/docs/admin) | peer (legacy) | NULL (legacy).';
COMMENT ON COLUMN public.communication_threads.student_id IS
  'Learner the class-teacher door is about; drives class-teacher participant sync.';

CREATE INDEX IF NOT EXISTS idx_communication_threads_door_student
  ON public.communication_threads (school_id, door, student_id);

-- ── Helpers ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.parent_door_office_person_ids(p_school_id UUID)
RETURNS UUID[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::uuid[])
  FROM public.people p
  JOIN public.employees e ON e.person_id = p.id AND e.school_id = p_school_id AND e.status = 'active'
  WHERE EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = p.auth_user_id
      AND ur.school_id = p_school_id
      AND ur.role_id IN ('admin', 'principal')
  );
$$;

CREATE OR REPLACE FUNCTION public.parent_door_class_teacher_person_ids(
  p_school_id UUID,
  p_student_id UUID
)
RETURNS UUID[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::uuid[])
  FROM public.class_teachers ct
  JOIN public.employees e ON e.id = ct.teacher_id AND e.status = 'active'
  JOIN public.people p ON p.id = e.person_id
  JOIN public.student_enrolments se
    ON se.school_id = ct.school_id
   AND se.student_id = p_student_id
   AND se.status = 'active'
   AND se.class_id = ct.class_id
   AND (ct.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = ct.stream_id)
  WHERE ct.school_id = p_school_id
    AND ct.effective_from <= CURRENT_DATE
    AND (ct.effective_to IS NULL OR ct.effective_to >= CURRENT_DATE);
$$;

REVOKE ALL ON FUNCTION public.parent_door_office_person_ids(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.parent_door_class_teacher_person_ids(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_door_office_person_ids(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.parent_door_class_teacher_person_ids(UUID, UUID) TO authenticated;

-- ── Sync class-teacher thread participants (reassignment safe) ─────────────
CREATE OR REPLACE FUNCTION public.sync_class_teacher_thread_participants(p_thread_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_thread public.communication_threads%ROWTYPE;
  v_keep UUID[];
  v_parent UUID;
  r RECORD;
BEGIN
  SELECT * INTO v_thread FROM public.communication_threads WHERE id = p_thread_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sync_class_teacher_thread_participants: thread not found';
  END IF;
  IF v_thread.door IS DISTINCT FROM 'class_teacher' OR v_thread.student_id IS NULL THEN
    RAISE EXCEPTION 'sync_class_teacher_thread_participants: not a class-teacher door thread';
  END IF;

  -- Creator parent stays; current class teachers are the teacher set.
  SELECT cp.person_id INTO v_parent
  FROM public.communication_participants cp
  WHERE cp.thread_id = p_thread_id
    AND cp.person_id = ANY (
      SELECT sg.guardian_person_id FROM public.student_guardians sg
      WHERE sg.student_id = v_thread.student_id
    )
  LIMIT 1;
  IF v_parent IS NULL THEN
    RAISE EXCEPTION 'sync_class_teacher_thread_participants: parent participant missing';
  END IF;

  v_keep := ARRAY[v_parent] || public.parent_door_class_teacher_person_ids(v_thread.school_id, v_thread.student_id);

  -- Drop teachers who no longer hold class responsibility (keep parent).
  DELETE FROM public.communication_participants
  WHERE thread_id = p_thread_id
    AND NOT (person_id = ANY (v_keep))
    AND person_id <> v_parent;

  -- Add current class teachers as recipients (history remains in messages).
  FOR r IN
    SELECT unnest(public.parent_door_class_teacher_person_ids(v_thread.school_id, v_thread.student_id)) AS person_id
  LOOP
    INSERT INTO public.communication_participants (thread_id, person_id, role)
    VALUES (p_thread_id, r.person_id, 'recipient')
    ON CONFLICT (thread_id, person_id) DO NOTHING;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_class_teacher_thread_participants(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_class_teacher_thread_participants(UUID) TO authenticated;

-- ── Open (or reuse) a parent door thread ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.open_parent_door_thread(
  p_school_id UUID,
  p_parent_person_id UUID,
  p_student_id UUID,
  p_door TEXT,
  p_subject TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_existing UUID;
  v_thread UUID;
  v_targets UUID[];
  r RECORD;
  v_is_guardian BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_door NOT IN ('class_teacher', 'school_office') THEN
    RAISE EXCEPTION 'open_parent_door_thread: door must be class_teacher or school_office';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.student_guardians sg
    WHERE sg.student_id = p_student_id AND sg.guardian_person_id = p_parent_person_id
  ) INTO v_is_guardian;
  IF NOT v_is_guardian THEN
    RAISE EXCEPTION 'open_parent_door_thread: caller is not a guardian of this learner';
  END IF;

  IF p_door = 'class_teacher' THEN
    v_targets := public.parent_door_class_teacher_person_ids(p_school_id, p_student_id);
    IF cardinality(v_targets) = 0 THEN
      RAISE EXCEPTION 'NO_CLASS_TEACHER';
    END IF;
  ELSE
    v_targets := public.parent_door_office_person_ids(p_school_id);
    IF cardinality(v_targets) = 0 THEN
      RAISE EXCEPTION 'NO_OFFICE_STAFF';
    END IF;
  END IF;

  -- Reuse one thread per school/door/student for continuity.
  SELECT t.id INTO v_existing
  FROM public.communication_threads t
  WHERE t.school_id = p_school_id
    AND t.door = p_door
    AND t.student_id IS NOT DISTINCT FROM p_student_id
    AND t.archived = false
  ORDER BY t.created_at
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    IF p_door = 'class_teacher' THEN
      PERFORM public.sync_class_teacher_thread_participants(v_existing);
    END IF;
    RETURN v_existing;
  END IF;

  INSERT INTO public.communication_threads (
    school_id, subject, context_type, door, student_id, created_by
  ) VALUES (
    p_school_id,
    COALESCE(p_subject, CASE p_door
      WHEN 'class_teacher' THEN 'Class teacher — everyday learning'
      ELSE 'School Office — administration'
    END),
    CASE p_door WHEN 'school_office' THEN 'finance' ELSE 'general' END,
    p_door,
    p_student_id,
    p_parent_person_id
  )
  RETURNING id INTO v_thread;

  INSERT INTO public.communication_participants (thread_id, person_id, role)
  VALUES (v_thread, p_parent_person_id, 'sender')
  ON CONFLICT (thread_id, person_id) DO NOTHING;

  FOR r IN SELECT unnest(v_targets) AS person_id
  LOOP
    INSERT INTO public.communication_participants (thread_id, person_id, role)
    VALUES (v_thread, r.person_id, 'recipient')
    ON CONFLICT (thread_id, person_id) DO NOTHING;
  END LOOP;

  RETURN v_thread;
END;
$$;
REVOKE ALL ON FUNCTION public.open_parent_door_thread(UUID, UUID, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_parent_door_thread(UUID, UUID, UUID, TEXT, TEXT) TO authenticated;
