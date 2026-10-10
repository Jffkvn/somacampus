-- Bounded live contract regression. All quiz/attempt/result fixtures roll back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';
DO $test$
DECLARE
  school UUID := '22222222-2222-2222-2222-222222222222';
  admin_uid UUID;
  learner_uid UUID;
  class UUID := '55555555-5555-5555-5555-555555555551';
  subject UUID := '77777777-7777-7777-7777-777777777773';
  offering UUID;
  payload JSONB;
  bad_payload JSONB;
  items JSONB := '[
    {"question_type":"mcq","prompt":"Closure MCQ","marks":1.5,"options":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"answer_key":{"correct_option_id":"a"}},
    {"question_type":"true_false","prompt":"Closure boolean","marks":1,"answer_key":{"correct":true}},
    {"question_type":"short_answer","prompt":"Closure capital","marks":1.5,"answer_key":{"accepted":["Kampala"],"case_sensitive":true}},
    {"question_type":"matching","prompt":"Closure matching","marks":2,"options":{"left":["Uganda","Kenya"],"right":["Kampala","Nairobi"]},"answer_key":{"correct_pairs":[{"left":"Uganda","right":"Kampala"},{"left":"Kenya","right":"Nairobi"}]}}
  ]'::jsonb;
  quiz UUID;
  fractional_quiz UUID;
  attempt UUID;
  result UUID;
  answers JSONB;
  cases JSONB;
  test_case JSONB;
  previous_row JSONB;
  observed NUMERIC;
BEGIN
  SELECT auth_user_id INTO admin_uid FROM public.people WHERE email='admin@somacampus.ug';
  SELECT auth_user_id INTO learner_uid FROM public.people WHERE email='student@somacampus.ug';
  SELECT id INTO offering FROM public.online_offerings WHERE school_id=school LIMIT 1;
  IF admin_uid IS NULL OR learner_uid IS NULL OR offering IS NULL THEN
    RAISE EXCEPTION 'TEST_SETUP: expected pilot actors/offering are missing';
  END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_uid,'role','authenticated')::text,true);
  payload := jsonb_build_object('school_id',school,'title','Scoped final closure test','class_id',class,'subject_id',subject,'pass_mark',1,'max_attempts',1,'allow_retakes',false);
  quiz := public.save_and_publish_learning_quiz(payload,items);
  payload := payload || jsonb_build_object('id',quiz);
  SELECT to_jsonb(q) INTO previous_row FROM public.learning_quizzes q WHERE q.id=quiz;
  cases := jsonb_build_array(
    jsonb_build_object('patch',jsonb_build_object('title',''),'error','quiz title must be at least 2 characters'),
    jsonb_build_object('patch',jsonb_build_object('title','X'),'error','quiz title must be at least 2 characters'),
    jsonb_build_object('patch',jsonb_build_object('pass_mark',0),'error','pass mark must be greater than 0'),
    jsonb_build_object('patch',jsonb_build_object('pass_mark',7),'error','pass mark must be greater than 0'),
    jsonb_build_object('patch',jsonb_build_object('subject_id',NULL),'error','subject is required'),
    jsonb_build_object('patch',jsonb_build_object('online_offering_id',offering),'error','invalid or unauthorised academic context')
  );
  FOR test_case IN SELECT value FROM jsonb_array_elements(cases) LOOP
    bad_payload := payload || (test_case->'patch');
    BEGIN
      PERFORM public.save_learning_quiz_draft(bad_payload,items);
      RAISE EXCEPTION 'TEST_FAILURE: published save accepted invalid metadata %',test_case->'patch';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE 'TEST_FAILURE:%' THEN RAISE; END IF;
      IF position(test_case->>'error' IN SQLERRM)=0 THEN
        RAISE EXCEPTION 'TEST_FAILURE: wrong denial for %: %',test_case->'patch',SQLERRM;
      END IF;
    END;
    IF (SELECT to_jsonb(q) FROM public.learning_quizzes q WHERE q.id=quiz) IS DISTINCT FROM previous_row THEN
      RAISE EXCEPTION 'TEST_FAILURE: denied save changed the published quiz';
    END IF;
    IF (SELECT sum(marks) FROM public.learning_quiz_items WHERE quiz_id=quiz AND is_active) <> 6 THEN
      RAISE EXCEPTION 'TEST_FAILURE: denied save changed active marks';
    END IF;
  END LOOP;
  -- The initial draft, publisher and published update must all retain decimal cutoffs.
  fractional_quiz := public.save_learning_quiz_draft((payload - 'id') || jsonb_build_object('pass_mark',1.5),items);
  SELECT pass_mark INTO observed FROM public.learning_quizzes WHERE id=fractional_quiz;
  IF observed <> 1.5 THEN RAISE EXCEPTION 'TEST_FAILURE: decimal draft cutoff %',observed; END IF;
  PERFORM public.publish_learning_quiz(fractional_quiz);
  PERFORM public.save_learning_quiz_draft(payload || jsonb_build_object('id',fractional_quiz,'pass_mark',4.5),items);
  SELECT pass_mark INTO observed FROM public.learning_quizzes WHERE id=fractional_quiz;
  IF observed <> 4.5 THEN RAISE EXCEPTION 'TEST_FAILURE: decimal published cutoff %',observed; END IF;
  SELECT jsonb_object_agg(q.id::text,CASE q.question_type
    WHEN 'mcq' THEN '{"optionId":"a"}'::jsonb
    WHEN 'true_false' THEN '{"value":true}'::jsonb
    WHEN 'short_answer' THEN '{"text":"Kampala"}'::jsonb
    ELSE '{"pairs":[{"left":"Kenya","right":"Nairobi"},{"left":"Uganda","right":"Kampala"}]}'::jsonb END)
    INTO answers FROM public.learning_quiz_items i JOIN public.learning_quiz_questions q ON q.id=i.question_id
    WHERE i.quiz_id=fractional_quiz AND i.is_active;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',learner_uid,'role','authenticated')::text,true);
  attempt := public.start_learning_quiz_attempt(fractional_quiz);
  result := public.submit_learning_quiz_attempt(attempt,answers);
  IF (SELECT score FROM public.learning_results WHERE id=result) <> 6 OR
     (SELECT max_score FROM public.learning_results WHERE id=result) <> 6 THEN
    RAISE EXCEPTION 'TEST_FAILURE: four-type persisted score does not equal 6/6';
  END IF;
  IF public.submit_learning_quiz_attempt(attempt,answers) <> result THEN
    RAISE EXCEPTION 'TEST_FAILURE: submission retry changed result identity';
  END IF;
  RAISE NOTICE 'PASS: 6 metadata denials preserve published state; decimal draft/publish/update; four-type persisted score 6/6; idempotent retry. Fixture quiz=%, attempt=%, result=%; ALL ROLLED BACK',fractional_quiz,attempt,result;
END;
$test$;
ROLLBACK;
