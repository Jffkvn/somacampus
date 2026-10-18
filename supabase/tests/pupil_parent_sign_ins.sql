-- Pupil and parent sign-ins, quizzes from a parent's phone, quiz notifications (20261019000001).
-- Rolled back; no real rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

CREATE TEMP TABLE pp AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() year_id, gen_random_uuid() class_id, gen_random_uuid() subject_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() teacher_emp,
  gen_random_uuid() pupil_id, gen_random_uuid() pupil_person, gen_random_uuid() pupil_uid,
  gen_random_uuid() other_pupil_id, gen_random_uuid() other_pupil_person,
  gen_random_uuid() parent_person, gen_random_uuid() parent_uid,
  gen_random_uuid() other_parent_person, gen_random_uuid() other_parent_uid,
  gen_random_uuid() stranger_person,
  gen_random_uuid() quiz_id, gen_random_uuid() q1, gen_random_uuid() q2;
GRANT SELECT ON pp TO authenticated, service_role;

DO $f$
DECLARE f RECORD; pid UUID;
BEGIN
  SELECT * INTO f FROM pp;
  INSERT INTO public.schools(id,name,code,timezone) VALUES (f.school_id,'Family school','QA-'||f.school_id,'Africa/Kampala');
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date) VALUES (f.year_id,f.school_id,'Year','2026-01-01','2026-12-31');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES (f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES (f.class_id,f.school_id,'Year 4','Year 4');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.teacher_uid,f.school_id,'teacher');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.teacher_uid,'Class','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.teacher_emp,pid,f.school_id,'QA-F1',true);
  INSERT INTO public.people(id,first_name,last_name) VALUES (f.pupil_person,'Amari','Kyo'),(f.other_pupil_person,'Brian','Kig'),
    (f.parent_person,'Florence','Kyo'),(f.other_parent_person,'Other','Parent'),(f.stranger_person,'Not','Related');
  INSERT INTO public.students(id,person_id,admission_number) VALUES (f.pupil_id,f.pupil_person,'QA-'||f.pupil_id),(f.other_pupil_id,f.other_pupil_person,'QA-'||f.other_pupil_id);
  INSERT INTO public.student_enrolments(student_id,school_id,class_id,academic_year_id,status,start_date)
    VALUES (f.pupil_id,f.school_id,f.class_id,f.year_id,'active','2026-01-10'),(f.other_pupil_id,f.school_id,f.class_id,f.year_id,'active','2026-01-10');
  INSERT INTO public.student_guardians(student_id,guardian_person_id,relationship,is_primary)
    VALUES (f.pupil_id,f.parent_person,'mother',true),(f.other_pupil_id,f.other_parent_person,'father',true);
  INSERT INTO public.learning_quizzes(id,school_id,title,class_id,subject_id,status,max_attempts,allow_retakes,due_date)
    VALUES (f.quiz_id,f.school_id,'Fractions quiz',f.class_id,f.subject_id,'draft',1,true,
      (now() AT TIME ZONE 'Africa/Kampala')::date + 1);
  INSERT INTO public.learning_quiz_questions(id,school_id,question_type,prompt,options,answer_key) VALUES
    (f.q1,f.school_id,'mcq','What is 1/2 + 1/4?','[{"id":"a","text":"3/4"},{"id":"b","text":"2/6"}]','{"correct_option_id":"a","explanation":"Make the bottom numbers the same."}'),
    (f.q2,f.school_id,'true_false','1/2 is bigger than 1/4.','[]','{"correct":true,"explanation":"Halves are bigger."}');
  INSERT INTO public.learning_quiz_items(quiz_id,question_id,marks,sort_order,is_active) VALUES (f.quiz_id,f.q1,1,1,true),(f.quiz_id,f.q2,1,2,true);
END $f$;

-- 1. Sign-ins are linked by the server only.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT teacher_uid FROM pp), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  PERFORM public.attach_family_sign_in((SELECT pupil_person FROM pp), gen_random_uuid(), 'student', (SELECT school_id FROM pp), NULL, (SELECT teacher_uid FROM pp));
  RAISE EXCEPTION 'FAIL: the app linked a pupil sign-in';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: only the server links pupil and parent sign-ins';
END $t$;
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT public.attach_family_sign_in((SELECT pupil_person FROM pp), (SELECT pupil_uid FROM pp), 'student', (SELECT school_id FROM pp), NULL, (SELECT teacher_uid FROM pp));
SELECT public.attach_family_sign_in((SELECT parent_person FROM pp), (SELECT parent_uid FROM pp), 'parent', (SELECT school_id FROM pp), 'florence@example.test', (SELECT teacher_uid FROM pp));
SELECT public.attach_family_sign_in((SELECT other_parent_person FROM pp), (SELECT other_parent_uid FROM pp), 'parent', (SELECT school_id FROM pp), NULL, (SELECT teacher_uid FROM pp));
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM pp;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = f.pupil_uid AND role_id = 'student' AND school_id = f.school_id)
     OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = f.parent_uid AND role_id = 'parent')
     OR (SELECT email FROM public.people WHERE id = f.parent_person) <> 'florence@example.test'
     OR (SELECT count(*) FROM public.family_sign_in_events WHERE school_id = f.school_id AND action = 'created') <> 3 THEN
    RAISE EXCEPTION 'FAIL: sign-ins were not linked, given their role and logged';
  END IF;
  RAISE NOTICE 'PASS: a pupil and parents get their sign-in, role and a log entry';
END $t$;
DO $t$ BEGIN
  PERFORM public.attach_family_sign_in((SELECT stranger_person FROM pp), gen_random_uuid(), 'parent', (SELECT school_id FROM pp), NULL, (SELECT teacher_uid FROM pp));
  RAISE EXCEPTION 'FAIL: someone who is not a parent got a parent sign-in';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'PASS: only parents of pupils in the school get a parent sign-in';
END $t$;
DO $t$ BEGIN
  PERFORM public.attach_family_sign_in((SELECT pupil_person FROM pp), gen_random_uuid(), 'student', (SELECT school_id FROM pp), NULL, (SELECT teacher_uid FROM pp));
  RAISE EXCEPTION 'FAIL: a pupil got a second sign-in';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS: one sign-in per person';
END $t$;
RESET ROLE;

-- 2. Publishing tells the pupils and their parents.
UPDATE public.learning_quizzes SET is_published = true, status = 'published' WHERE id = (SELECT quiz_id FROM pp);
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM pp;
  IF (SELECT count(*) FROM public.notification_events WHERE event_type = 'quiz_set' AND source_entity_id = f.quiz_id) <> 2
     OR NOT EXISTS (SELECT 1 FROM public.notification_deliveries d JOIN public.notification_events e ON e.id = d.event_id
       WHERE e.event_type = 'quiz_set' AND e.payload->>'studentId' = f.pupil_id::text AND e.payload->>'childName' = 'Amari' AND d.recipient_person_id = f.pupil_person)
     OR NOT EXISTS (SELECT 1 FROM public.notification_deliveries d JOIN public.notification_events e ON e.id = d.event_id
       WHERE e.event_type = 'quiz_set' AND e.payload->>'studentId' = f.pupil_id::text AND d.recipient_person_id = f.parent_person) THEN
    RAISE EXCEPTION 'FAIL: the new quiz was not announced to pupils and parents';
  END IF;
  UPDATE public.learning_quizzes SET status = 'published' WHERE id = f.quiz_id;
  IF (SELECT count(*) FROM public.notification_events WHERE event_type = 'quiz_set' AND source_entity_id = f.quiz_id) <> 2 THEN
    RAISE EXCEPTION 'FAIL: the quiz was announced twice';
  END IF;
  RAISE NOTICE 'PASS: a published quiz is announced once to each pupil and their parents, naming the child';
END $t$;

-- The pupil reads their notification's details.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT pupil_uid FROM pp), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.notification_events WHERE event_type = 'quiz_set' AND payload->>'quizTitle' = 'Fractions quiz') THEN
    RAISE EXCEPTION 'FAIL: the pupil cannot read their notification';
  END IF;
  IF EXISTS (SELECT 1 FROM public.notification_events WHERE payload->>'studentId' = (SELECT other_pupil_id FROM pp)::text) THEN
    RAISE EXCEPTION 'FAIL: the pupil reads another pupil''s notification';
  END IF;
  RAISE NOTICE 'PASS: pupils read their own notifications only';
END $t$;
RESET ROLE;

-- 3. The day before it is due: a reminder for pupils who have not finished.
DO $t$ DECLARE n INT; BEGIN
  n := public.send_quiz_due_reminders();
  IF (SELECT count(*) FROM public.notification_events WHERE event_type = 'quiz_due' AND source_entity_id = (SELECT quiz_id FROM pp)) <> 2 THEN
    RAISE EXCEPTION 'FAIL: due-tomorrow reminders were not sent (%)', n;
  END IF;
  PERFORM public.send_quiz_due_reminders();
  IF (SELECT count(*) FROM public.notification_events WHERE event_type = 'quiz_due' AND source_entity_id = (SELECT quiz_id FROM pp)) <> 2 THEN
    RAISE EXCEPTION 'FAIL: reminders were sent twice';
  END IF;
  RAISE NOTICE 'PASS: pupils who have not finished are reminded once the day before';
END $t$;

-- 4. "Start it with Amari": the parent does the quiz as their child.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT parent_uid FROM pp), 'role', 'authenticated')::text, true);
DO $t$ DECLARE f RECORD; a UUID; j JSONB; BEGIN
  SELECT * INTO f FROM pp;
  IF (SELECT count(*) FROM public.learning_quiz_questions WHERE id IN (f.q1, f.q2)) <> 2 THEN RAISE EXCEPTION 'FAIL: the parent cannot see the questions'; END IF;
  BEGIN
    PERFORM answer_key FROM public.learning_quiz_questions WHERE id = f.q1;
    RAISE EXCEPTION 'FAIL: the parent can read the answers';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  a := public.start_learning_quiz_attempt(f.quiz_id, f.pupil_id);
  UPDATE public.learning_quiz_attempts SET answers = jsonb_build_object(f.q1::text, '{"option_id":"a"}'::jsonb, f.q2::text, '{"value":false}'::jsonb) WHERE id = a;
  j := public.get_child_quiz_attempt(f.quiz_id, f.pupil_id, a);
  IF j->>'state' <> 'draft' OR j->'answers'->(f.q1::text)->>'option_id' <> 'a' THEN RAISE EXCEPTION 'FAIL: the parent could not save the child''s answers: %', j; END IF;
  PERFORM public.submit_learning_quiz_attempt(a, NULL);
  j := public.get_child_quiz_attempt(f.quiz_id, f.pupil_id, a);
  IF j->>'student_id' <> f.pupil_id::text OR j->>'state' <> 'scored' OR (j->>'score')::numeric <> 1 THEN
    RAISE EXCEPTION 'FAIL: the attempt was not recorded as the child''s, marked 1/2';
  END IF;
  j := public.get_my_quiz_review(a);
  IF NOT (j->>'available')::boolean OR j->'items'->0->>'explanation' IS NULL THEN RAISE EXCEPTION 'FAIL: the parent cannot see the answers afterwards: %', j; END IF;
  RAISE NOTICE 'PASS: a parent starts, answers and hands in the quiz as their child, and sees the answers after';
  BEGIN
    PERFORM public.start_learning_quiz_attempt(f.quiz_id, f.other_pupil_id);
    RAISE EXCEPTION 'FAIL: a parent started a quiz for someone else''s child';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'FAIL:%' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS: a parent cannot do a quiz for another family''s child';
END $t$;

-- 5. Marked: the parents are told the mark (not the other family).
RESET ROLE;
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM pp;
  IF NOT EXISTS (SELECT 1 FROM public.notification_deliveries d JOIN public.notification_events e ON e.id = d.event_id
      WHERE e.event_type = 'quiz_marked' AND e.payload->>'studentId' = f.pupil_id::text AND (e.payload->>'score')::numeric = 1 AND d.recipient_person_id = f.parent_person)
     OR EXISTS (SELECT 1 FROM public.notification_deliveries d JOIN public.notification_events e ON e.id = d.event_id
      WHERE e.event_type = 'quiz_marked' AND d.recipient_person_id IN (f.pupil_person, f.other_parent_person)) THEN
    RAISE EXCEPTION 'FAIL: the mark was not sent to the right parent only';
  END IF;
  RAISE NOTICE 'PASS: the parent is told the mark; nobody else is';
END $t$;

-- 6. Another parent cannot see this family's attempt or answers.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_parent_uid FROM pp), 'role', 'authenticated')::text, true);
DO $t$ DECLARE f RECORD; a UUID; BEGIN
  SELECT * INTO f FROM pp;
  SELECT id INTO a FROM public.learning_quiz_attempts WHERE student_id = f.pupil_id;
  IF a IS NOT NULL THEN RAISE EXCEPTION 'FAIL: another parent sees the attempt'; END IF;
  BEGIN
    PERFORM public.get_my_quiz_review((SELECT id FROM public.learning_quiz_attempts x WHERE false));
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS: another parent cannot see this family''s attempt';
END $t$;
RESET ROLE;

ROLLBACK;
