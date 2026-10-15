-- Term plan units (20261015000001). Bounded permission regression using isolated, rolled-back school fixtures.
-- Run as the migration administrator with psql; no real school rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE plan_file_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() teacher_uid, gen_random_uuid() colleague_uid,
  gen_random_uuid() principal_uid, gen_random_uuid() parent_uid,
  gen_random_uuid() teacher_id, gen_random_uuid() colleague_id,
  gen_random_uuid() year_id, gen_random_uuid() term_id, gen_random_uuid() class_id,
  gen_random_uuid() subject_id, gen_random_uuid() scheme_id,
  (SELECT id FROM public.curriculum_stages ORDER BY stage_number LIMIT 1) stage_id;
GRANT SELECT ON plan_file_fixture TO authenticated;

DO $fixtures$
DECLARE f RECORD; person_id UUID;
BEGIN
  SELECT * INTO f FROM plan_file_fixture;
  IF f.stage_id IS NULL THEN RAISE EXCEPTION 'TEST_SETUP: no curriculum stage exists'; END IF;
  INSERT INTO public.schools(id,name,code) VALUES(f.school_id,'Plan file regression school','QA-'||f.school_id);
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date)
    VALUES(f.year_id,f.school_id,'Regression year','2026-01-01','2026-12-31');
  INSERT INTO public.terms(id,academic_year_id,name,term_number,start_date,end_date)
    VALUES(f.term_id,f.year_id,'Regression term',1,'2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.colleague_uid,f.school_id,'teacher'),
    (f.principal_uid,f.school_id,'principal'), (f.parent_uid,f.school_id,'parent');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.teacher_uid,'Fixture','Teacher') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher,teaching_level)
    VALUES(f.teacher_id,person_id,f.school_id,'QA-file-teacher',true,'primary');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.colleague_uid,'Fixture','Colleague') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher,teaching_level)
    VALUES(f.colleague_id,person_id,f.school_id,'QA-file-colleague',true,'kindergarten');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES(f.principal_uid,'Fixture','Principal');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES(f.parent_uid,'Fixture','Parent');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES(f.class_id,f.school_id,'Year 2','2');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES(f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.schemes_of_work(id,school_id,academic_year_id,term_id,class_id,subject_id,stage_id,created_by_employee_id,title,status)
    VALUES(f.scheme_id,f.school_id,f.year_id,f.term_id,f.class_id,f.subject_id,f.stage_id,f.teacher_id,'Year 2 Maths long-term plan','draft');
  BEGIN
    UPDATE public.employees SET teaching_level='secondary' WHERE id=f.teacher_id;
    RAISE EXCEPTION 'TEST_FAILURE: an unknown teaching level was stored';
  EXCEPTION WHEN check_violation THEN NULL; END;
END;
$fixtures$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; added INT; rows_affected INT;
BEGIN
  SELECT * INTO f FROM plan_file_fixture;

  -- Author adds units to their own draft; numbering continues after existing units.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  added := public.add_term_plan_units(f.scheme_id,'[{"title":"Place value","weekStart":1,"weekEnd":3,"learningFocus":"Count to 100"},{"title":"Addition","weekStart":4,"weekEnd":6}]'::jsonb);
  IF added<>2 THEN RAISE EXCEPTION 'TEST_FAILURE: two units were not added'; END IF;
  PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"Shapes","weekStart":7,"weekEnd":8}]'::jsonb);
  IF (SELECT array_agg(unit_number ORDER BY unit_number) FROM public.medium_term_plans WHERE scheme_id=f.scheme_id)<>ARRAY[1,2,3] THEN
    RAISE EXCEPTION 'TEST_FAILURE: unit numbers did not continue in order';
  END IF;
  BEGIN
    PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"Backwards","weekStart":5,"weekEnd":2}]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: a unit ending before it starts was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"  ","weekStart":1,"weekEnd":1}]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: a unit without a title was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.add_term_plan_units(f.scheme_id,'[]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: an empty list was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    DELETE FROM public.medium_term_plans WHERE scheme_id=f.scheme_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher deleted units';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Colleague: cannot add to, or change, another teacher's plan.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.colleague_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"Colleague unit","weekStart":9,"weekEnd":9}]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: a colleague added a unit to another teacher''s plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.medium_term_plans(scheme_id,unit_number,title,week_start,week_end) VALUES(f.scheme_id,50,'Direct',9,9);
    RAISE EXCEPTION 'TEST_FAILURE: a colleague inserted a unit directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.medium_term_plans SET title='changed' WHERE scheme_id=f.scheme_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a colleague changed another teacher''s units'; END IF;

  -- After approval the author can no longer add or change units; leadership can.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.decide_scheme_of_work(f.scheme_id,'approve',NULL);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"Late unit","weekStart":9,"weekEnd":9}]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: the author added a unit to an approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.medium_term_plans SET title='changed' WHERE scheme_id=f.scheme_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: the author changed units on an approved plan'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.add_term_plan_units(f.scheme_id,'[{"title":"Leadership unit","weekStart":9,"weekEnd":10}]'::jsonb);

  RAISE NOTICE 'PASS: author adds checked units to own draft in order; bad rows refused; no deletes; colleague cannot add or change; approved plan closed to author, open to leadership';
END;
$test$;
RESET ROLE;
ROLLBACK;
