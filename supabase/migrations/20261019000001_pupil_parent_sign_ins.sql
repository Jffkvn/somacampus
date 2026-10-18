-- Pupil and parent sign-ins, quizzes done from a parent's phone, and quiz notifications
-- (owner decisions, 18 October 2026; see docs/plans/future-pupils-parents-and-notifications.md).
--
-- 1. Sign-ins for pupils (Year 3 and up) and parents are created by the class teacher or the
--    office through the `family-accounts` edge function. attach_family_sign_in links a new login
--    to the pupil's or parent's record, gives the role and logs it. Server only.
-- 2. "Start it with Amari": a parent signed in on their phone can do a quiz as their child. The
--    quiz steps accept the child, checked against the parent's link to that child. Answer keys
--    stay hidden (no column access), exactly as for the pupil.
-- 3. The bell: a quiz set, a quiz due tomorrow (sent each afternoon), and a quiz marked, to the
--    pupil and their parents. Notifications never block saving a quiz or handing it in.

-- 1. Sign-ins ---------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.family_sign_in_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id),
  person_id UUID NOT NULL REFERENCES public.people(id),
  role_id TEXT NOT NULL CHECK (role_id IN ('student', 'parent')),
  auth_user_id UUID,
  action TEXT NOT NULL CHECK (action IN ('created', 'password_reset')),
  done_by UUID NOT NULL,
  done_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS family_sign_in_events_person_idx ON public.family_sign_in_events(person_id, done_at DESC);
ALTER TABLE public.family_sign_in_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.family_sign_in_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.family_sign_in_events TO authenticated;
GRANT SELECT, INSERT ON public.family_sign_in_events TO service_role;
DROP POLICY IF EXISTS family_sign_in_events_leadership_read ON public.family_sign_in_events;
CREATE POLICY family_sign_in_events_leadership_read ON public.family_sign_in_events
  FOR SELECT TO authenticated USING (public.is_school_staff_role(school_id, 'admin', 'principal'));

CREATE OR REPLACE FUNCTION public.attach_family_sign_in(
  p_person_id UUID, p_auth_user_id UUID, p_role_id TEXT, p_school_id UUID, p_email TEXT, p_done_by UUID
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_existing UUID;
BEGIN
  IF p_role_id NOT IN ('student', 'parent') THEN
    RAISE EXCEPTION 'A family sign-in is for a pupil or a parent.' USING ERRCODE = '22023';
  END IF;
  SELECT auth_user_id INTO v_existing FROM public.people WHERE id = p_person_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Person not found.' USING ERRCODE = '22023';
  END IF;
  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'This person already has a sign-in.' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (SELECT 1 FROM public.people WHERE auth_user_id = p_auth_user_id) THEN
    RAISE EXCEPTION 'This sign-in already belongs to someone else.' USING ERRCODE = '23505';
  END IF;
  IF p_role_id = 'student' AND NOT EXISTS (
    SELECT 1 FROM public.students s JOIN public.student_enrolments se ON se.student_id = s.id
    WHERE s.person_id = p_person_id AND se.school_id = p_school_id AND se.status = 'active') THEN
    RAISE EXCEPTION 'This pupil is not enrolled in the school.' USING ERRCODE = '22023';
  END IF;
  IF p_role_id = 'parent' AND NOT EXISTS (
    SELECT 1 FROM public.student_guardians sg JOIN public.student_enrolments se ON se.student_id = sg.student_id
    WHERE sg.guardian_person_id = p_person_id AND se.school_id = p_school_id AND se.status = 'active') THEN
    RAISE EXCEPTION 'This person is not the parent of a pupil in the school.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.people SET auth_user_id = p_auth_user_id,
    email = CASE WHEN p_role_id = 'parent' THEN COALESCE(NULLIF(email, ''), p_email) ELSE email END
  WHERE id = p_person_id;
  INSERT INTO public.user_roles(user_id, school_id, role_id) VALUES (p_auth_user_id, p_school_id, p_role_id)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.family_sign_in_events(school_id, person_id, role_id, auth_user_id, action, done_by)
  VALUES (p_school_id, p_person_id, p_role_id, p_auth_user_id, 'created', p_done_by);
END;
$$;
REVOKE ALL ON FUNCTION public.attach_family_sign_in(UUID, UUID, TEXT, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_family_sign_in(UUID, UUID, TEXT, UUID, TEXT, UUID) TO service_role;

-- 2. A parent doing a quiz as their child -------------------------------------------------------

-- The signed-in parent's children (any school).
CREATE OR REPLACE FUNCTION public.my_child_student_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT sg.student_id FROM public.student_guardians sg JOIN public.people p ON p.id = sg.guardian_person_id
  WHERE p.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_child_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_child_student_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_my_child(p_student_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT p_student_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.my_child_student_ids() c WHERE c = p_student_id) $$;
REVOKE ALL ON FUNCTION public.is_my_child(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_my_child(UUID) TO authenticated;

-- The pupil a quiz step acts for: the signed-in pupil, or a child of the signed-in parent. NULL otherwise.
CREATE OR REPLACE FUNCTION public.quiz_learner_for(p_student_id UUID)
RETURNS UUID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_own UUID;
BEGIN
  SELECT s.id INTO v_own FROM public.students s JOIN public.people p ON p.id = s.person_id
  WHERE p.auth_user_id = auth.uid() LIMIT 1;
  IF p_student_id IS NULL OR p_student_id = v_own THEN
    RETURN v_own;
  END IF;
  IF public.is_my_child(p_student_id) THEN
    RETURN p_student_id;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.quiz_learner_for(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_learner_for(UUID) TO authenticated;

-- Parents read their children's quiz questions (never answer keys: no column access) and attempts,
-- and save answers while the attempt is a draft, as the pupil can.
DROP POLICY IF EXISTS learning_quiz_items_guardian_read ON public.learning_quiz_items;
CREATE POLICY learning_quiz_items_guardian_read ON public.learning_quiz_items FOR SELECT TO authenticated
USING (is_active AND quiz_id IN (
  SELECT q.id FROM public.learning_quizzes q JOIN public.student_enrolments se
    ON se.class_id = q.class_id AND se.school_id = q.school_id AND se.status = 'active'
    AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
  WHERE q.is_published AND q.status = 'published' AND se.student_id IN (SELECT public.my_child_student_ids())));

DROP POLICY IF EXISTS learning_quiz_questions_guardian_read ON public.learning_quiz_questions;
CREATE POLICY learning_quiz_questions_guardian_read ON public.learning_quiz_questions FOR SELECT TO authenticated
USING (id IN (
  SELECT qi.question_id FROM public.learning_quiz_items qi
  JOIN public.learning_quizzes q ON q.id = qi.quiz_id
  JOIN public.student_enrolments se ON se.class_id = q.class_id AND se.school_id = q.school_id AND se.status = 'active'
    AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
  WHERE qi.is_active AND q.is_published AND q.status = 'published' AND se.student_id IN (SELECT public.my_child_student_ids())));

DROP POLICY IF EXISTS learning_quiz_attempts_guardian_read ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_guardian_read ON public.learning_quiz_attempts FOR SELECT TO authenticated
USING (student_id IN (SELECT public.my_child_student_ids()));

DROP POLICY IF EXISTS learning_quiz_attempts_guardian_update ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_guardian_update ON public.learning_quiz_attempts FOR UPDATE TO authenticated
USING (state = 'draft' AND student_id IN (SELECT public.my_child_student_ids())
  AND (expires_at IS NULL OR now() <= expires_at + interval '5 minutes'))
WITH CHECK (state = 'draft' AND student_id IN (SELECT public.my_child_student_ids()));

-- Starting a quiz may now name the child (parent's phone). Signature changes, so drop and re-create.
DROP FUNCTION IF EXISTS public.start_learning_quiz_attempt(UUID);

CREATE FUNCTION public.start_learning_quiz_attempt(p_quiz_id uuid, p_student_id uuid DEFAULT NULL)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quiz public.learning_quizzes%ROWTYPE;
  v_student UUID;
  v_id UUID;
  v_n INT;
  v_time_secs INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: authentication required';
  END IF;

  v_student := public.quiz_learner_for(p_student_id);

  IF v_student IS NULL THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: learner account required';
  END IF;

  -- Common quiz lock coordinates authoring, publishing and attempt starting
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || p_quiz_id::text));
  PERFORM pg_advisory_xact_lock(hashtext('quiz_attempt_' || p_quiz_id::text || '_' || v_student::text));

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = p_quiz_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz not found';
  END IF;

  -- 1. Enforce publication status
  IF NOT (v_quiz.is_published AND v_quiz.status = 'published') THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: quiz is not published';
  END IF;

  -- 2. Enforce learner eligibility
  IF NOT (
    (v_quiz.class_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.student_enrolments se
      WHERE se.student_id = v_student
        AND se.class_id = v_quiz.class_id
        AND se.status = 'active'
        AND se.school_id = v_quiz.school_id
        AND (v_quiz.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = v_quiz.stream_id)
    ))
    OR
    (v_quiz.online_offering_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.online_enrolments oe
      WHERE oe.student_id = v_student
        AND oe.offering_id = v_quiz.online_offering_id
        AND oe.status = 'active'
    ))
    OR
    (v_quiz.teaching_sequence_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.teaching_sequences ts
      JOIN public.medium_term_plans mtp ON mtp.id = ts.medium_term_plan_id
      JOIN public.schemes_of_work sow ON sow.id = mtp.scheme_id
      JOIN public.student_enrolments se ON se.class_id = sow.class_id
      WHERE ts.id = v_quiz.teaching_sequence_id
        AND se.student_id = v_student
        AND se.status = 'active'
    ))
  ) THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: learner is not eligible for this quiz';
  END IF;

  -- 3. Weak-network resume: if a draft attempt is already active, resume it without extending timer
  SELECT id INTO v_id FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student AND state = 'draft'
  ORDER BY attempt_no DESC LIMIT 1;
  IF FOUND THEN
    RETURN v_id;
  END IF;

  SELECT COUNT(*) INTO v_n FROM public.learning_quiz_attempts
  WHERE quiz_id = p_quiz_id AND student_id = v_student;

  IF v_quiz.allow_retakes IS FALSE AND v_n >= 1 THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: retakes are not allowed for this quiz';
  END IF;
  IF v_quiz.max_attempts IS NOT NULL AND v_n >= v_quiz.max_attempts THEN
    RAISE EXCEPTION 'start_learning_quiz_attempt: maximum attempts reached (%)', v_quiz.max_attempts;
  END IF;

  v_time_secs := v_quiz.time_limit_seconds;

  INSERT INTO public.learning_quiz_attempts (
    quiz_id, student_id, attempt_no, state, answers,
    started_at, expires_at, school_id
  ) VALUES (
    p_quiz_id,
    v_student,
    v_n + 1,
    'draft',
    '{}'::jsonb,
    now(),
    CASE WHEN v_time_secs IS NOT NULL AND v_time_secs > 0
      THEN now() + (v_time_secs || ' seconds')::interval
      ELSE NULL END,
    v_quiz.school_id
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

-- A parent loading their child's attempt (the pupil keeps using get_learner_quiz_attempt).
CREATE OR REPLACE FUNCTION public.get_child_quiz_attempt(p_quiz_id uuid, p_student_id uuid, p_attempt_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_student_id UUID;
  v_attempt public.learning_quiz_attempts%ROWTYPE;
  v_quiz public.learning_quizzes%ROWTYPE;
  v_results_released BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'get_child_quiz_attempt: authentication required';
  END IF;

  v_student_id := public.quiz_learner_for(p_student_id);

  IF v_student_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Load either the exact requested attempt or the latest attempt for this quiz
  IF p_attempt_id IS NOT NULL THEN
    SELECT * INTO v_attempt
    FROM public.learning_quiz_attempts
    WHERE id = p_attempt_id AND student_id = v_student_id;
  ELSE
    SELECT * INTO v_attempt
    FROM public.learning_quiz_attempts
    WHERE quiz_id = p_quiz_id AND student_id = v_student_id
    ORDER BY attempt_no DESC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  v_results_released := public.is_quiz_result_released(v_quiz.id);

  RETURN jsonb_build_object(
    'id', v_attempt.id,
    'quiz_id', v_attempt.quiz_id,
    'student_id', v_attempt.student_id,
    'attempt_no', v_attempt.attempt_no,
    'state', v_attempt.state,
    'answers', v_attempt.answers,
    'started_at', v_attempt.started_at,
    'submitted_at', v_attempt.submitted_at,
    'expires_at', v_attempt.expires_at,
    'max_score', CASE WHEN v_results_released THEN v_attempt.max_score ELSE NULL END,
    'score', CASE WHEN v_results_released THEN v_attempt.score ELSE NULL END,
    'auto_score_breakdown', CASE WHEN v_results_released THEN v_attempt.auto_score_breakdown ELSE NULL END,
    'results_released', v_results_released,
    'created_at', v_attempt.created_at,
    'updated_at', v_attempt.updated_at
  );
END;
$function$;

-- Handing in: the pupil, their parent, or staff.
CREATE OR REPLACE FUNCTION public.submit_learning_quiz_attempt(p_attempt_id uuid, p_answers jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_attempt public.learning_quiz_attempts%ROWTYPE;
  v_quiz public.learning_quizzes%ROWTYPE;
  v_items JSONB;
  v_result JSONB;
  v_result_id UUID;
  v_is_owner BOOLEAN;
  v_is_staff BOOLEAN;
  v_score NUMERIC;
  v_max NUMERIC;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: authentication required';
  END IF;

  SELECT * INTO v_attempt
  FROM public.learning_quiz_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: attempt not found';
  END IF;

  -- 1. AUTHORIZE CALLER FIRST BEFORE RETURNING ANY IDEMPOTENT DATA
  v_is_owner := EXISTS (
    SELECT 1 FROM public.students s
    JOIN public.people p ON p.id = s.person_id
    WHERE s.id = v_attempt.student_id AND p.auth_user_id = auth.uid()
  ) OR public.is_my_child(v_attempt.student_id);
  SELECT * INTO v_quiz FROM public.learning_quizzes WHERE id = v_attempt.quiz_id;
  v_is_staff := public.is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher');
  IF NOT (v_is_owner OR v_is_staff) THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: only the pupil, their parent or staff may submit';
  END IF;

  -- Acquire common quiz lock
  PERFORM pg_advisory_xact_lock(hashtext('learning_quiz_lock_' || v_quiz.id::text));

  -- 2. Idempotent return: if already scored, return the EXACT result for this attempt
  IF v_attempt.state = 'scored' THEN
    SELECT id INTO v_result_id FROM public.learning_results
    WHERE attempt_id = p_attempt_id;

    IF v_result_id IS NULL THEN
      SELECT id INTO v_result_id FROM public.learning_results
      WHERE quiz_id = v_attempt.quiz_id
        AND student_id = v_attempt.student_id
        AND feedback LIKE '%attempt #' || v_attempt.attempt_no || '%'
      ORDER BY created_at DESC LIMIT 1;
    END IF;

    IF v_result_id IS NULL THEN
      RAISE EXCEPTION 'INTEGRITY_ERROR: Scored attempt has no associated learning result';
    END IF;

    RETURN v_result_id;
  END IF;

  IF v_quiz.allow_retakes IS FALSE AND v_attempt.attempt_no > 1 THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: retakes are not allowed';
  END IF;
  IF v_attempt.expires_at IS NOT NULL AND now() > v_attempt.expires_at + interval '5 minutes' THEN
    RAISE EXCEPTION 'submit_learning_quiz_attempt: time limit exceeded';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'question_id', qi.question_id::text,
    'question_type', q.question_type,
    'answer_key', q.answer_key,
    'marks', qi.marks
  )), '[]'::jsonb) INTO v_items
  FROM public.learning_quiz_items qi
  JOIN public.learning_quiz_questions q ON q.id = qi.question_id
  WHERE qi.quiz_id = v_attempt.quiz_id AND qi.is_active;

  v_result := public.score_quiz_answers(v_items, COALESCE(p_answers, v_attempt.answers));
  v_score := (v_result->>'score')::numeric;
  v_max := (v_result->>'max_score')::numeric;

  -- Set session flag so trigger allows transitioning to scored with scores
  PERFORM set_config('soma.submitting_attempt', 'true', true);

  UPDATE public.learning_quiz_attempts
  SET answers = COALESCE(p_answers, answers),
      state = 'scored',
      auto_score_breakdown = v_result->'breakdown',
      score = v_score,
      max_score = v_max,
      submitted_at = now(),
      updated_at = now()
  WHERE id = p_attempt_id;

  INSERT INTO public.learning_results (
    school_id, student_id, learning_activity_id, quiz_id, attempt_id, result_source,
    score, max_score, feedback, rubric_marks, marked_by, marked_at
  ) VALUES (
    v_quiz.school_id,
    v_attempt.student_id,
    v_quiz.learning_activity_id,
    v_quiz.id,
    p_attempt_id,
    'quiz',
    v_score,
    v_max,
    CASE
      WHEN v_quiz.release_results_at IS NOT NULL AND now() < v_quiz.release_results_at
        THEN 'Submitted — results release at ' || v_quiz.release_results_at
      ELSE v_quiz.title || ' — Quiz score (attempt #' || v_attempt.attempt_no || ')'
    END,
    CASE
      WHEN v_quiz.release_results_at IS NOT NULL AND now() < v_quiz.release_results_at THEN NULL
      ELSE v_result->'breakdown'
    END,
    COALESCE(
      (SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1),
      (SELECT person_id FROM public.students WHERE id = v_attempt.student_id)
    ),
    now()
  )
  RETURNING id INTO v_result_id;

  RETURN v_result_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.start_learning_quiz_attempt(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_learning_quiz_attempt(UUID, UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.get_child_quiz_attempt(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_child_quiz_attempt(UUID, UUID, UUID) TO authenticated;

-- The answers review: the pupil, or their parent.
CREATE OR REPLACE FUNCTION public.get_my_quiz_review(p_attempt_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  a public.learning_quiz_attempts%ROWTYPE;
  q public.learning_quizzes%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.learning_quiz_attempts WHERE id = p_attempt_id;
  IF NOT FOUND OR public.quiz_learner_for(a.student_id) IS DISTINCT FROM a.student_id THEN
    RAISE EXCEPTION 'This quiz attempt is not yours.' USING ERRCODE = '42501';
  END IF;
  IF a.state <> 'scored' THEN
    RETURN jsonb_build_object('available', false, 'reason', 'not_finished');
  END IF;
  SELECT * INTO q FROM public.learning_quizzes WHERE id = a.quiz_id;
  IF q.release_results_at IS NOT NULL AND now() < q.release_results_at THEN
    RETURN jsonb_build_object('available', false, 'reason', 'results_later', 'from', q.release_results_at);
  END IF;
  -- While the pupil may still try again, the answers stay hidden.
  IF q.allow_retakes AND (SELECT count(*) FROM public.learning_quiz_attempts x
      WHERE x.quiz_id = a.quiz_id AND x.student_id = a.student_id) < COALESCE(q.max_attempts, 1) THEN
    RETURN jsonb_build_object('available', false, 'reason', 'tries_left');
  END IF;
  IF q.reveal_answers = 'after_due' AND q.due_date IS NOT NULL
     AND (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.schools WHERE id = q.school_id), 'Africa/Kampala'))::date <= q.due_date THEN
    RETURN jsonb_build_object('available', false, 'reason', 'after_due', 'from', q.due_date);
  END IF;
  RETURN jsonb_build_object('available', true, 'items', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'question_id', qi.question_id,
      'question_type', qq.question_type,
      'prompt', qq.prompt,
      'options', qq.options,
      'correct_option_id', qq.answer_key->'correct_option_id',
      'correct', qq.answer_key->'correct',
      'explanation', qq.answer_key->>'explanation',
      'my_answer', a.answers->(qi.question_id::text),
      'is_correct', COALESCE((a.auto_score_breakdown->(qi.question_id::text)->>'correct')::BOOLEAN, FALSE),
      'awarded', a.auto_score_breakdown->(qi.question_id::text)->'awarded',
      'marks', qi.marks
    ) ORDER BY qi.sort_order)
    FROM public.learning_quiz_items qi JOIN public.learning_quiz_questions qq ON qq.id = qi.question_id
    WHERE qi.quiz_id = a.quiz_id AND qi.is_active), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_quiz_review(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_quiz_review(UUID) TO authenticated;

-- 3. Notifications ------------------------------------------------------------------------------

ALTER TABLE public.notification_events DROP CONSTRAINT IF EXISTS notification_events_event_type_check;
ALTER TABLE public.notification_events ADD CONSTRAINT notification_events_event_type_check CHECK (event_type = ANY (ARRAY[
  'attendance_absent', 'attendance_late', 'assignment_posted', 'assignment_due', 'observation_shared',
  'announcement_published', 'fee_assessed', 'fee_payment_received', 'fee_overdue', 'calendar_reminder',
  'message_received', 'acknowledgement_required', 'activity_clearance_updated', 'intervention_update',
  'quiz_set', 'quiz_due', 'quiz_marked']));

-- A notification's details are readable by the people it was sent to (pupils had no way to read them).
CREATE OR REPLACE FUNCTION public.is_my_notification_event(p_event_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.notification_deliveries d JOIN public.people p ON p.id = d.recipient_person_id
    WHERE d.event_id = p_event_id AND p.auth_user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.is_my_notification_event(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_my_notification_event(UUID) TO authenticated;
DROP POLICY IF EXISTS notification_events_recipient_read ON public.notification_events;
CREATE POLICY notification_events_recipient_read ON public.notification_events FOR SELECT TO authenticated
  USING (public.is_my_notification_event(id));

-- One quiz notification about one pupil, to the pupil and/or their parents. Once per quiz, pupil and kind.
CREATE OR REPLACE FUNCTION public.notify_quiz_event(
  p_type TEXT, p_quiz public.learning_quizzes, p_student_id UUID, p_to_pupil BOOLEAN, p_to_parents BOOLEAN, p_extra JSONB DEFAULT '{}'::jsonb
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_event UUID;
  v_pupil_person UUID;
  v_first TEXT;
  r RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM public.notification_events e WHERE e.event_type = p_type AND e.source_entity_type = 'learning_quiz'
      AND e.source_entity_id = p_quiz.id AND e.payload->>'studentId' = p_student_id::text) THEN
    RETURN;
  END IF;
  SELECT s.person_id, p.first_name INTO v_pupil_person, v_first
  FROM public.students s JOIN public.people p ON p.id = s.person_id WHERE s.id = p_student_id;
  IF v_pupil_person IS NULL THEN RETURN; END IF;

  INSERT INTO public.notification_events(school_id, event_type, source_entity_type, source_entity_id, payload)
  VALUES (p_quiz.school_id, p_type, 'learning_quiz', p_quiz.id, jsonb_build_object(
    'studentId', p_student_id, 'childName', v_first, 'quizId', p_quiz.id, 'quizTitle', p_quiz.title,
    'dueDate', p_quiz.due_date) || COALESCE(p_extra, '{}'::jsonb))
  RETURNING id INTO v_event;

  FOR r IN
    SELECT v_pupil_person AS person_id WHERE p_to_pupil
    UNION
    SELECT sg.guardian_person_id FROM public.student_guardians sg WHERE p_to_parents AND sg.student_id = p_student_id
  LOOP
    -- Respect "assignments" switched off in the person's notification settings.
    IF NOT EXISTS (SELECT 1 FROM public.notification_preferences np WHERE np.person_id = r.person_id
        AND np.school_id = p_quiz.school_id AND np.category = 'assignments' AND NOT np.in_app AND NOT np.is_mandatory) THEN
      INSERT INTO public.notification_deliveries(event_id, recipient_person_id, channel, status, sent_at)
      VALUES (v_event, r.person_id, 'in_app', 'sent', now());
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_quiz_event(TEXT, public.learning_quizzes, UUID, BOOLEAN, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;

-- A quiz is published: tell each pupil in the class and their parents.
CREATE OR REPLACE FUNCTION public.notify_quiz_published() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  s RECORD;
BEGIN
  IF NEW.is_published AND NEW.status = 'published' AND NEW.class_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NOT (OLD.is_published AND OLD.status = 'published')) THEN
    BEGIN
      FOR s IN SELECT DISTINCT se.student_id FROM public.student_enrolments se
        WHERE se.class_id = NEW.class_id AND se.school_id = NEW.school_id AND se.status = 'active'
          AND (NEW.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = NEW.stream_id)
      LOOP
        PERFORM public.notify_quiz_event('quiz_set', NEW, s.student_id, true, true);
      END LOOP;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'quiz notifications not sent: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_quiz_published ON public.learning_quizzes;
CREATE TRIGGER notify_quiz_published AFTER INSERT OR UPDATE OF is_published, status ON public.learning_quizzes
  FOR EACH ROW EXECUTE FUNCTION public.notify_quiz_published();

-- A quiz is marked: tell the parents (the pupil sees the mark on screen straight away).
CREATE OR REPLACE FUNCTION public.notify_quiz_marked() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q public.learning_quizzes%ROWTYPE;
  v_released BOOLEAN;
BEGIN
  IF NEW.state = 'scored' AND OLD.state IS DISTINCT FROM 'scored' THEN
    BEGIN
      SELECT * INTO q FROM public.learning_quizzes WHERE id = NEW.quiz_id;
      v_released := q.release_results_at IS NULL OR now() >= q.release_results_at;
      PERFORM public.notify_quiz_event('quiz_marked', q, NEW.student_id, false, true,
        CASE WHEN v_released THEN jsonb_build_object('score', NEW.score, 'maxScore', NEW.max_score, 'attemptNo', NEW.attempt_no)
             ELSE jsonb_build_object('attemptNo', NEW.attempt_no) END);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'quiz notifications not sent: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_quiz_marked ON public.learning_quiz_attempts;
CREATE TRIGGER notify_quiz_marked AFTER UPDATE OF state ON public.learning_quiz_attempts
  FOR EACH ROW EXECUTE FUNCTION public.notify_quiz_marked();

-- Each afternoon: quizzes due tomorrow that a pupil has not finished. Returns how many pupils were reminded.
CREATE OR REPLACE FUNCTION public.send_quiz_due_reminders() RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q public.learning_quizzes%ROWTYPE;
  s RECORD;
  n INT := 0;
BEGIN
  FOR q IN SELECT lq.* FROM public.learning_quizzes lq JOIN public.schools sc ON sc.id = lq.school_id
    WHERE lq.is_published AND lq.status = 'published' AND lq.class_id IS NOT NULL
      AND lq.due_date = (now() AT TIME ZONE COALESCE(sc.timezone, 'Africa/Kampala'))::date + 1
  LOOP
    FOR s IN SELECT DISTINCT se.student_id FROM public.student_enrolments se
      WHERE se.class_id = q.class_id AND se.school_id = q.school_id AND se.status = 'active'
        AND (q.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = q.stream_id)
        AND NOT EXISTS (SELECT 1 FROM public.learning_quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = se.student_id AND a.state = 'scored')
    LOOP
      PERFORM public.notify_quiz_event('quiz_due', q, s.student_id, true, true);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.send_quiz_due_reminders() FROM PUBLIC, anon, authenticated;

-- 16:00 in Kampala (13:00 UTC), every day.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('soma-quiz-due-reminders', '0 13 * * *', 'SELECT public.send_quiz_due_reminders()');
