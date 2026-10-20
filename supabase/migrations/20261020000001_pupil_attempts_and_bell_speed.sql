-- Faster quiz attempts and bell notices for pupils and parents (phone app testing, 20 October 2026).
-- Measured as a demo pupil: reading their quiz attempts took 153 ms and their bell notices 342 ms
-- inside the database (other pupil reads take 5–27 ms). Both rules asked "is this yours?" with a
-- lookup through people's records that re-checked the access rules for every person, and the bell's
-- staff rule ran a lookup for every notice. The rules below give the same access, using lookups
-- that are worked out once per query (SECURITY DEFINER helpers, like 20261019000009).

-- Every pupil record of the signed-in user (themselves, not their children; my_student_ids() also
-- includes a parent's children).
CREATE OR REPLACE FUNCTION public.my_own_student_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT s.id FROM public.students s JOIN public.people p ON p.id = s.person_id WHERE p.auth_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_own_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_own_student_ids() TO authenticated;

-- Notification events at the schools where the signed-in user is admin, principal, teacher or bursar.
CREATE OR REPLACE FUNCTION public.my_staff_notification_event_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.id FROM public.notification_events e
  JOIN public.user_roles ur ON ur.school_id = e.school_id
  WHERE ur.user_id = auth.uid() AND ur.role_id = ANY (ARRAY['admin', 'principal', 'teacher', 'bursar'])
$$;
REVOKE ALL ON FUNCTION public.my_staff_notification_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_staff_notification_event_ids() TO authenticated;

-- Quiz attempts: a pupil reads and edits only their own (same rules as 20261001000001).
DROP POLICY IF EXISTS learning_quiz_attempts_student_read ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_student_read ON public.learning_quiz_attempts FOR SELECT TO authenticated
  USING (student_id IN (SELECT public.my_own_student_ids()));

DROP POLICY IF EXISTS learning_quiz_attempts_student_update ON public.learning_quiz_attempts;
CREATE POLICY learning_quiz_attempts_student_update ON public.learning_quiz_attempts FOR UPDATE TO authenticated
  USING (
    state = 'draft'
    AND student_id IN (SELECT public.my_own_student_ids())
    AND (expires_at IS NULL OR now() <= expires_at + INTERVAL '5 minutes')
  )
  WITH CHECK (state = 'draft' AND student_id IN (SELECT public.my_own_student_ids()));

-- Bell notices: everyone reads their own; staff read their school's (same rules as 20260913000004).
DROP POLICY IF EXISTS notification_deliveries_own_read ON public.notification_deliveries;
CREATE POLICY notification_deliveries_own_read ON public.notification_deliveries FOR SELECT TO authenticated
  USING (recipient_person_id IN (SELECT public.my_person_ids()));

DROP POLICY IF EXISTS notification_deliveries_staff_read ON public.notification_deliveries;
CREATE POLICY notification_deliveries_staff_read ON public.notification_deliveries FOR SELECT TO authenticated
  USING (event_id IN (SELECT public.my_staff_notification_event_ids()));

-- Marking notices as read: your own, or the school's admin or principal (unchanged).
DROP POLICY IF EXISTS notification_deliveries_update ON public.notification_deliveries;
CREATE POLICY notification_deliveries_update ON public.notification_deliveries FOR UPDATE TO authenticated
  USING (
    recipient_person_id IN (SELECT public.my_person_ids())
    OR EXISTS (
      SELECT 1 FROM public.notification_events e JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = notification_deliveries.event_id AND ur.user_id = auth.uid() AND ur.role_id = ANY (ARRAY['admin', 'principal'])
    )
  )
  WITH CHECK (
    recipient_person_id IN (SELECT public.my_person_ids())
    OR EXISTS (
      SELECT 1 FROM public.notification_events e JOIN public.user_roles ur ON ur.school_id = e.school_id
      WHERE e.id = notification_deliveries.event_id AND ur.user_id = auth.uid() AND ur.role_id = ANY (ARRAY['admin', 'principal'])
    )
  );
