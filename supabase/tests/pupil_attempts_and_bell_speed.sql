-- Pupil quiz attempts and bell notices (20261020000001); rolled back.
-- Uses any pupil who has a sign-in and at least one quiz attempt, and that pupil's school.
-- Checks: the pupil sees only their own attempts and notices, a classmate sees none of theirs,
-- staff still see their school's notices, and the pupil's reads are quick.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT s.id AS pupil, p.id AS pupil_person, p.auth_user_id AS pupil_sub, e.school_id AS school
FROM public.students s
JOIN public.people p ON p.id = s.person_id AND p.auth_user_id IS NOT NULL
JOIN public.student_enrolments e ON e.student_id = s.id AND e.status = 'active'
WHERE EXISTS (SELECT 1 FROM public.learning_quiz_attempts a WHERE a.student_id = s.id)
ORDER BY s.id LIMIT 1 \gset
SELECT count(*) AS want_attempts FROM public.learning_quiz_attempts WHERE student_id = :'pupil' \gset
SELECT count(*) AS want_notices FROM public.notification_deliveries WHERE recipient_person_id = :'pupil_person' \gset
SELECT p.auth_user_id AS other_sub FROM public.students s JOIN public.people p ON p.id = s.person_id
  JOIN public.student_enrolments e ON e.student_id = s.id AND e.status = 'active' AND e.school_id = :'school'
  WHERE p.auth_user_id IS NOT NULL AND s.id <> :'pupil' ORDER BY s.id LIMIT 1 \gset
SELECT ur.user_id AS staff_sub FROM public.user_roles ur
  WHERE ur.school_id = :'school' AND ur.role_id IN ('teacher', 'principal', 'admin') ORDER BY ur.role_id LIMIT 1 \gset
SELECT count(*) AS want_staff_notices FROM public.notification_deliveries d
  JOIN public.notification_events ev ON ev.id = d.event_id WHERE ev.school_id = :'school' \gset

SET LOCAL ROLE authenticated;

-- The pupil: exactly their own attempts and notices, quickly.
SELECT set_config('request.jwt.claims', json_build_object('sub', :'pupil_sub', 'role', 'authenticated')::text, true) \gset
SELECT clock_timestamp() AS t0 \gset
SELECT count(*) AS pupil_attempts FROM public.learning_quiz_attempts \gset
SELECT count(*) AS pupil_notices FROM public.notification_deliveries \gset
SELECT round(extract(epoch FROM clock_timestamp() - :'t0'::timestamptz) * 1000) AS pupil_ms \gset
SELECT count(*) AS foreign_attempts FROM public.learning_quiz_attempts WHERE student_id <> :'pupil' \gset

-- A classmate: none of the first pupil's attempts or notices.
SELECT set_config('request.jwt.claims', json_build_object('sub', :'other_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS other_sees_attempts FROM public.learning_quiz_attempts WHERE student_id = :'pupil' \gset
SELECT count(*) AS other_sees_notices FROM public.notification_deliveries WHERE recipient_person_id = :'pupil_person' \gset

-- Staff: still every notice of their school.
SELECT set_config('request.jwt.claims', json_build_object('sub', :'staff_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS staff_notices FROM public.notification_deliveries d
  JOIN public.notification_events ev ON ev.id = d.event_id WHERE ev.school_id = :'school' \gset

RESET ROLE;
SELECT
  (:pupil_attempts = :want_attempts AND :foreign_attempts = 0) AS pupil_sees_only_own_attempts,
  (:pupil_notices = :want_notices) AS pupil_sees_own_notices,
  (:other_sees_attempts = 0 AND :other_sees_notices = 0) AS classmate_sees_nothing_of_theirs,
  (:staff_notices = :want_staff_notices) AS staff_see_school_notices,
  (:pupil_ms < 100) AS pupil_reads_quick,
  :pupil_ms AS pupil_ms;
ROLLBACK;
