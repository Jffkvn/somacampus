-- Phone pop-ups (20261020000002); rolled back.
-- Uses any pupil with a sign-in and an active enrolment, and one of their parents with a sign-in.
-- Checks: a person saves their own phone and sees only their own; another person cannot see or
-- turn it off; a new bell notice queues one pop-up; the bell still lists each notice once;
-- signing out turns the phone off; the 5-minute safety net is scheduled.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT s.id AS pupil, p.id AS pupil_person, p.auth_user_id AS pupil_sub, e.school_id AS school
FROM public.students s
JOIN public.people p ON p.id = s.person_id AND p.auth_user_id IS NOT NULL
JOIN public.student_enrolments e ON e.student_id = s.id AND e.status = 'active'
JOIN public.student_guardians sg ON sg.student_id = s.id
JOIN public.people g ON g.id = sg.guardian_person_id AND g.auth_user_id IS NOT NULL
ORDER BY s.id LIMIT 1 \gset
SELECT g.auth_user_id AS parent_sub FROM public.student_guardians sg JOIN public.people g ON g.id = sg.guardian_person_id
  WHERE sg.student_id = :'pupil' AND g.auth_user_id IS NOT NULL ORDER BY g.id LIMIT 1 \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'pupil_sub', 'role', 'authenticated')::text, true) \gset
SELECT public.save_my_push_subscription('https://push.example.test/proof', 'p256dh-proof', 'auth-proof', 'Proof phone') IS NOT NULL AS saved \gset
SELECT count(*) AS pupil_sees FROM public.push_subscriptions WHERE endpoint = 'https://push.example.test/proof' \gset
SELECT count(*) AS bell_before FROM public.notification_deliveries WHERE channel = 'in_app' \gset

SELECT set_config('request.jwt.claims', json_build_object('sub', :'parent_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS parent_sees FROM public.push_subscriptions WHERE endpoint = 'https://push.example.test/proof' \gset
SELECT public.stop_my_push_subscription('https://push.example.test/proof', 'turned_off') \gset
RESET ROLE;
SELECT is_active AS on_after_parent FROM public.push_subscriptions WHERE endpoint = 'https://push.example.test/proof' \gset

INSERT INTO public.notification_events(school_id, event_type, source_entity_type, source_entity_id, payload)
VALUES (:'school', 'quiz_set', 'learning_quiz', gen_random_uuid(), '{"childName":"Proof","quizTitle":"Proof quiz"}')
RETURNING id AS proof_event \gset
INSERT INTO public.notification_deliveries(event_id, recipient_person_id, channel, status, sent_at)
VALUES (:'proof_event', :'pupil_person', 'in_app', 'sent', now());
SELECT count(*) AS queued FROM public.notification_deliveries
  WHERE event_id = :'proof_event' AND channel = 'push' AND status = 'pending' \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'pupil_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS bell_after FROM public.notification_deliveries WHERE channel = 'in_app' \gset
SELECT public.stop_my_push_subscription('https://push.example.test/proof', 'signed_out') \gset
RESET ROLE;
SELECT is_active AS on_after_sign_out, disabled_reason AS sign_out_reason FROM public.push_subscriptions
  WHERE endpoint = 'https://push.example.test/proof' \gset
SELECT count(*) AS retry_jobs FROM cron.job WHERE jobname = 'soma-push-retry' \gset

SELECT
  (:'saved' AND :pupil_sees = 1) AS pupil_saves_own_phone,
  (:parent_sees = 0 AND :'on_after_parent') AS others_cannot_see_or_stop_it,
  (:queued = 1) AS notice_queues_one_popup,
  (:bell_after = :bell_before + 1) AS bell_lists_notice_once,
  (NOT :'on_after_sign_out' AND :'sign_out_reason' = 'signed_out') AS sign_out_turns_phone_off,
  (:retry_jobs = 1) AS safety_net_scheduled;
ROLLBACK;
