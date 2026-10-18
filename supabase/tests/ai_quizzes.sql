-- AI-made online quizzes (20261018000003). Rolled back; no real rows change.
-- Proves: an AI quiz cannot be published unchecked; pupils see answers and explanations only for
-- their own finished attempt, and only when allowed; checked quizzes are offered for reuse to
-- teachers of the same subject and year only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE aq AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() year_id, gen_random_uuid() subject_id,
  gen_random_uuid() blue_id, gen_random_uuid() red_id, gen_random_uuid() y5_id,
  gen_random_uuid() blue_uid, gen_random_uuid() red_uid, gen_random_uuid() y5_uid,
  gen_random_uuid() blue_emp, gen_random_uuid() red_emp, gen_random_uuid() y5_emp,
  gen_random_uuid() pupil_uid, gen_random_uuid() other_pupil_uid, gen_random_uuid() pupil_id, gen_random_uuid() other_pupil_id,
  gen_random_uuid() quiz_id, gen_random_uuid() unchecked_quiz_id, gen_random_uuid() q1, gen_random_uuid() q2, gen_random_uuid() attempt_id;
GRANT SELECT ON aq TO authenticated;

DO $f$
DECLARE f RECORD; pid UUID;
BEGIN
  SELECT * INTO f FROM aq;
  INSERT INTO public.schools(id,name,code,timezone) VALUES (f.school_id,'AI quiz school','QA-'||f.school_id,'Africa/Kampala');
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date) VALUES (f.year_id,f.school_id,'Year','2026-01-01','2026-12-31');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES (f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES (f.blue_id,f.school_id,'Year 4 Blue','Year 4'),
    (f.red_id,f.school_id,'Year 4 Red','Year 4'),(f.y5_id,f.school_id,'Year 5','Year 5');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.blue_uid,f.school_id,'teacher'),(f.red_uid,f.school_id,'teacher'),
    (f.y5_uid,f.school_id,'teacher'),(f.pupil_uid,f.school_id,'student'),(f.other_pupil_uid,f.school_id,'student');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.blue_uid,'Blue','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.blue_emp,pid,f.school_id,'QA-A1',true);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.red_uid,'Red','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.red_emp,pid,f.school_id,'QA-A2',true);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.y5_uid,'Five','Teacher') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.y5_emp,pid,f.school_id,'QA-A3',true);
  INSERT INTO public.teacher_official_subjects(school_id,teacher_id,subject_id,appointed_at)
    SELECT f.school_id, e, f.subject_id, CURRENT_DATE - 60 FROM unnest(ARRAY[f.blue_emp,f.red_emp,f.y5_emp]) e;
  INSERT INTO public.teaching_allocations(school_id,academic_year_id,class_id,subject_id,teacher_id,status,allocation_source,effective_from)
    VALUES (f.school_id,f.year_id,f.blue_id,f.subject_id,f.blue_emp,'approved','human',CURRENT_DATE - 30),
           (f.school_id,f.year_id,f.red_id,f.subject_id,f.red_emp,'approved','human',CURRENT_DATE - 30),
           (f.school_id,f.year_id,f.y5_id,f.subject_id,f.y5_emp,'approved','human',CURRENT_DATE - 30);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.pupil_uid,'Pupil','One') RETURNING id INTO pid;
  INSERT INTO public.students(id,person_id,admission_number) VALUES (f.pupil_id,pid,'QA-P1-'||f.pupil_id);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.other_pupil_uid,'Pupil','Two') RETURNING id INTO pid;
  INSERT INTO public.students(id,person_id,admission_number) VALUES (f.other_pupil_id,pid,'QA-P2-'||f.other_pupil_id);
  INSERT INTO public.learning_quizzes(id,school_id,title,class_id,subject_id,status,max_attempts,allow_retakes)
    VALUES (f.quiz_id,f.school_id,'Fractions quiz',f.blue_id,f.subject_id,'draft',1,true),
           (f.unchecked_quiz_id,f.school_id,'Unchecked quiz',f.blue_id,f.subject_id,'draft',1,true);
  INSERT INTO public.learning_quiz_questions(id,school_id,question_type,prompt,options,answer_key) VALUES
    (f.q1,f.school_id,'mcq','What is 1/2 + 1/4?','[{"id":"a","text":"3/4"},{"id":"b","text":"2/6"}]','{"correct_option_id":"a","explanation":"Change 1/2 to 2/4 first."}'),
    (f.q2,f.school_id,'true_false','1/2 is bigger than 1/4.','[]','{"correct":true,"explanation":"Halves are bigger pieces than quarters."}');
  INSERT INTO public.learning_quiz_items(quiz_id,question_id,marks,sort_order,is_active) VALUES (f.quiz_id,f.q1,1,1,true),(f.quiz_id,f.q2,1,2,true);
END $f$;

-- 1. AI-drafted quizzes need the teacher's check before publishing.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT blue_uid FROM aq), 'role', 'authenticated')::text, true);
SELECT public.set_learning_quiz_homework_settings((SELECT quiz_id FROM aq), DATE '2026-10-23', 'after_finish', true, NULL);
SELECT public.set_learning_quiz_homework_settings((SELECT unchecked_quiz_id FROM aq), NULL, NULL, true, NULL);
RESET ROLE;
DO $t$ BEGIN
  UPDATE public.learning_quizzes SET is_published = true, status = 'published' WHERE id = (SELECT quiz_id FROM aq);
  RAISE EXCEPTION 'FAIL: an unchecked AI quiz was published';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: an AI quiz cannot be published before the teacher checks it';
END $t$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT blue_uid FROM aq), 'role', 'authenticated')::text, true);
SELECT public.set_learning_quiz_homework_settings((SELECT quiz_id FROM aq), DATE '2026-10-23', 'after_finish', NULL, true);
RESET ROLE;
UPDATE public.learning_quizzes SET is_published = true, status = 'published' WHERE id = (SELECT quiz_id FROM aq);
UPDATE public.learning_quizzes SET is_published = true, status = 'published', ai_drafted = false WHERE id = (SELECT unchecked_quiz_id FROM aq);
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM aq;
  IF NOT EXISTS (SELECT 1 FROM public.learning_quizzes WHERE id = f.quiz_id AND is_published AND ai_drafted AND ai_checked_by = f.blue_uid AND ai_checked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL: the checked AI quiz was not published with who checked it';
  END IF;
  RAISE NOTICE 'PASS: once checked, it publishes and records who checked it';
END $t$;
-- Make the second quiz an AI quiz that was never checked, unpublished again, for the reuse test.
UPDATE public.learning_quizzes SET is_published = false, status = 'draft' WHERE id = (SELECT unchecked_quiz_id FROM aq);
UPDATE public.learning_quizzes SET ai_drafted = true, ai_checked_at = NULL WHERE id = (SELECT unchecked_quiz_id FROM aq);

-- 2. Reuse: Year 4 Red's teacher is offered the checked Year 4 Blue quiz; Year 5's teacher is not.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT red_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ DECLARE f RECORD; n INT; j JSONB; BEGIN
  SELECT * INTO f FROM aq;
  SELECT count(*) INTO n FROM public.list_reusable_quizzes(f.red_id, f.subject_id) r WHERE r.quiz_id = f.quiz_id AND r.class_name = 'Year 4 Blue' AND r.question_count = 2;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL: Year 4 Red was not offered the Year 4 Blue quiz'; END IF;
  IF EXISTS (SELECT 1 FROM public.list_reusable_quizzes(f.red_id, f.subject_id) r WHERE r.quiz_id = f.unchecked_quiz_id) THEN
    RAISE EXCEPTION 'FAIL: an unchecked quiz was offered for reuse';
  END IF;
  j := public.get_reusable_quiz_questions(f.quiz_id, f.red_id, f.subject_id);
  IF jsonb_array_length(j->'items') <> 2 OR j->'items'->0->'answer_key'->>'explanation' IS NULL THEN
    RAISE EXCEPTION 'FAIL: the questions to copy are incomplete: %', j;
  END IF;
  RAISE NOTICE 'PASS: same subject and year are offered the checked quiz, with explanations to copy';
END $t$;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT y5_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM aq;
  IF EXISTS (SELECT 1 FROM public.list_reusable_quizzes(f.y5_id, f.subject_id)) THEN RAISE EXCEPTION 'FAIL: Year 5 was offered a Year 4 quiz'; END IF;
  BEGIN
    PERFORM public.get_reusable_quiz_questions(f.quiz_id, f.y5_id, f.subject_id);
    RAISE EXCEPTION 'FAIL: Year 5 copied a Year 4 quiz';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.list_reusable_quizzes(f.red_id, f.subject_id);
    RAISE EXCEPTION 'FAIL: a teacher listed quizzes for a class they do not teach';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS: other years and other teachers cannot see or copy it';
END $t$;
RESET ROLE;

-- 3. Pupil review: only their own finished attempt, with right answers and explanations.
SELECT set_config('soma.submitting_attempt', 'true', true);
INSERT INTO public.learning_quiz_attempts(id,school_id,quiz_id,student_id,attempt_no,state,answers,auto_score_breakdown,score,max_score,submitted_at)
  SELECT attempt_id, school_id, quiz_id, pupil_id, 1, 'scored', jsonb_build_object(q1::text, '{"option_id":"b"}'::jsonb, q2::text, '{"value":true}'::jsonb),
    jsonb_build_object(q1::text, '{"max":1,"awarded":0,"correct":false}'::jsonb, q2::text, '{"max":1,"awarded":1,"correct":true}'::jsonb), 1, 2, now() FROM aq;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT pupil_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ DECLARE j JSONB; BEGIN
  j := public.get_my_quiz_review((SELECT attempt_id FROM aq));
  IF NOT (j->>'available')::boolean OR jsonb_array_length(j->'items') <> 2
     OR j->'items'->0->>'correct_option_id' <> 'a' OR (j->'items'->0->>'is_correct')::boolean
     OR j->'items'->0->>'explanation' <> 'Change 1/2 to 2/4 first.' OR NOT (j->'items'->1->>'is_correct')::boolean THEN
    RAISE EXCEPTION 'FAIL: the review is wrong: %', j;
  END IF;
  RAISE NOTICE 'PASS: the pupil sees their answers, the right answers and the explanations';
END $t$;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT other_pupil_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ BEGIN
  PERFORM public.get_my_quiz_review((SELECT attempt_id FROM aq));
  RAISE EXCEPTION 'FAIL: another pupil saw this review';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: another pupil cannot see it';
END $t$;
RESET ROLE;

-- 4. "After the hand-in date" and "tries left" keep the answers hidden.
UPDATE public.learning_quizzes SET reveal_answers = 'after_due', due_date = CURRENT_DATE + 3 WHERE id = (SELECT quiz_id FROM aq);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT pupil_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ DECLARE j JSONB; BEGIN
  j := public.get_my_quiz_review((SELECT attempt_id FROM aq));
  IF (j->>'available')::boolean OR j->>'reason' <> 'after_due' OR j ? 'items' THEN RAISE EXCEPTION 'FAIL: answers shown before the hand-in date: %', j; END IF;
  RAISE NOTICE 'PASS: with "after the hand-in date", answers stay hidden until then';
END $t$;
RESET ROLE;
UPDATE public.learning_quizzes SET reveal_answers = 'after_finish', max_attempts = 2 WHERE id = (SELECT quiz_id FROM aq);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT pupil_uid FROM aq), 'role', 'authenticated')::text, true);
DO $t$ DECLARE j JSONB; BEGIN
  j := public.get_my_quiz_review((SELECT attempt_id FROM aq));
  IF (j->>'available')::boolean OR j->>'reason' <> 'tries_left' THEN RAISE EXCEPTION 'FAIL: answers shown while a try is left: %', j; END IF;
  RAISE NOTICE 'PASS: answers stay hidden while the pupil may try again';
END $t$;
RESET ROLE;

-- 5. Class years.
DO $t$ BEGIN
  IF public.class_year_number('Year 4', 'Year 4 Blue') <> 4 OR public.class_year_number(NULL, 'Stage 5') <> 5
     OR public.class_year_number('KG 2', 'KG 2') IS NOT NULL OR public.class_year_number(NULL, 'P.3') <> 3 THEN
    RAISE EXCEPTION 'FAIL: class years are read wrongly';
  END IF;
  RAISE NOTICE 'PASS: class years are read from Year, Stage and P names; KG has none';
END $t$;

ROLLBACK;
