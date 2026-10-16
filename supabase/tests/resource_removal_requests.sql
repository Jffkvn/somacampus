-- Bounded permission regression using isolated, rolled-back school fixtures.
-- Run as the migration administrator with psql; no real school rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE removal_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() principal_uid, gen_random_uuid() parent_uid,
  gen_random_uuid() outsider_uid, gen_random_uuid() first_id, gen_random_uuid() second_id;
GRANT SELECT ON removal_fixture TO authenticated;

DO $fixtures$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM removal_fixture;
  INSERT INTO public.schools(id,name,code) VALUES
    (f.school_id,'Removal regression school','QA-'||f.school_id),
    (f.other_school_id,'Other removal school','QA-'||f.other_school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.principal_uid,f.school_id,'principal'),
    (f.parent_uid,f.school_id,'parent'), (f.outsider_uid,f.other_school_id,'principal');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES
    (f.teacher_uid,'Fixture','Teacher'), (f.principal_uid,'Fixture','Principal'),
    (f.parent_uid,'Fixture','Parent'), (f.outsider_uid,'Fixture','Outsider');
  INSERT INTO public.school_resources(id,school_id,title,type,subject,stage_level,topic,curriculum_objective_code,curriculum_objective_text,approval_state,author_name,preview_text,content_text) VALUES
    (f.first_id,f.school_id,'Duplicate worksheet','worksheet','General learning','Kindergarten','Counting','TEACHER_TOPIC','Fixture topic','teacher_approved','Fixture Teacher','Fixture','Fixture'),
    (f.second_id,f.school_id,'Second worksheet','worksheet','General learning','Kindergarten','Counting','TEACHER_TOPIC','Fixture topic','teacher_approved','Fixture Teacher','Fixture','Fixture');
END;
$fixtures$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; request_id UUID; rows_affected INT;
BEGIN
  SELECT * INTO f FROM removal_fixture;

  -- Teacher: asks with a reason; cannot remove, decide, or hard-delete.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.request_school_resource_removal(f.first_id,'  ');
    RAISE EXCEPTION 'TEST_FAILURE: a removal was requested without a reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  request_id := public.request_school_resource_removal(f.first_id,'Saved twice by mistake');
  BEGIN
    PERFORM public.request_school_resource_removal(f.first_id,'Asking again');
    RAISE EXCEPTION 'TEST_FAILURE: a second pending request was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    UPDATE public.school_resources SET is_active=false WHERE id=f.first_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher removed a resource directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.decide_school_resource_removal(request_id,'remove');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher decided their own removal request';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.remove_school_resource(f.second_id,'Not needed');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher removed a resource through the leadership function';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.school_resources WHERE id=f.first_id;
    GET DIAGNOSTICS rows_affected=ROW_COUNT;
    IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher hard-deleted a resource'; END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- Ordinary editing by a teacher still works.
  UPDATE public.school_resources SET title='Duplicate worksheet (edited)' WHERE id=f.first_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: the removal guard blocked an ordinary teacher edit'; END IF;

  -- Parent and another school's principal: nothing.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.school_resource_removal_requests WHERE id=request_id)<>0 THEN
    RAISE EXCEPTION 'TEST_FAILURE: a parent can read removal requests';
  END IF;
  BEGIN
    PERFORM public.request_school_resource_removal(f.second_id,'Parent request');
    RAISE EXCEPTION 'TEST_FAILURE: a parent requested a removal';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.outsider_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.decide_school_resource_removal(request_id,'remove');
    RAISE EXCEPTION 'TEST_FAILURE: another school''s principal decided the request';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.remove_school_resource(f.second_id,'Cross-school');
    RAISE EXCEPTION 'TEST_FAILURE: another school''s principal removed the resource';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Principal: decides the request; removes another directly with a reason.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.decide_school_resource_removal(request_id,'remove');
  IF (SELECT is_active FROM public.school_resources WHERE id=f.first_id)
     OR (SELECT status FROM public.school_resource_removal_requests WHERE id=request_id)<>'removed' THEN
    RAISE EXCEPTION 'TEST_FAILURE: the approved removal did not archive the resource';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.school_resources WHERE id=f.first_id) THEN
    RAISE EXCEPTION 'TEST_FAILURE: the removed resource row no longer exists';
  END IF;
  BEGIN
    PERFORM public.remove_school_resource(f.second_id,'');
    RAISE EXCEPTION 'TEST_FAILURE: leadership removed a resource without a reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.remove_school_resource(f.second_id,'Out of date');
  IF (SELECT is_active FROM public.school_resources WHERE id=f.second_id)
     OR NOT EXISTS (SELECT 1 FROM public.school_resource_removal_requests WHERE resource_id=f.second_id AND status='removed' AND reason='Out of date') THEN
    RAISE EXCEPTION 'TEST_FAILURE: the direct removal was not archived with its reason';
  END IF;

  RAISE NOTICE 'PASS: teacher requests with a reason, once; no direct removal, decision or hard delete by a teacher; ordinary edits unaffected; parent and other-school leadership denied; leadership decision and direct removal archive the row and keep the reason';
END;
$test$;
RESET ROLE;
ROLLBACK;
