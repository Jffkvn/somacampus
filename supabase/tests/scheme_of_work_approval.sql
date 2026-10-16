-- Bounded permission regression using isolated, rolled-back school fixtures.
-- Run as the migration administrator with psql; no real school rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE scheme_approval_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() teacher_uid, gen_random_uuid() other_teacher_uid,
  gen_random_uuid() principal_uid, gen_random_uuid() teacher_id, gen_random_uuid() other_teacher_id,
  gen_random_uuid() year_id, gen_random_uuid() term_id, gen_random_uuid() class_id,
  gen_random_uuid() subject_id, gen_random_uuid() draft_id,
  (SELECT id FROM public.curriculum_stages ORDER BY stage_number LIMIT 1) stage_id;
GRANT SELECT ON scheme_approval_fixture TO authenticated;

DO $fixtures$
DECLARE f RECORD; person_id UUID;
BEGIN
  SELECT * INTO f FROM scheme_approval_fixture;
  IF f.stage_id IS NULL THEN RAISE EXCEPTION 'TEST_SETUP: no curriculum stage exists'; END IF;
  INSERT INTO public.schools(id,name,code) VALUES(f.school_id,'Term plan regression school','QA-'||f.school_id);
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date)
    VALUES(f.year_id,f.school_id,'Regression year','2026-01-01','2026-12-31');
  INSERT INTO public.terms(id,academic_year_id,name,term_number,start_date,end_date)
    VALUES(f.term_id,f.year_id,'Regression term',1,'2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.other_teacher_uid,f.school_id,'teacher'),
    (f.principal_uid,f.school_id,'principal');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.teacher_uid,'Fixture','Teacher') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number)
    VALUES(f.teacher_id,person_id,f.school_id,'QA-plan-teacher');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.other_teacher_uid,'Fixture','Colleague') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number)
    VALUES(f.other_teacher_id,person_id,f.school_id,'QA-plan-colleague');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES(f.principal_uid,'Fixture','Principal');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES(f.class_id,f.school_id,'Year 3','3');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES(f.subject_id,f.school_id,'Science','SCI');
END;
$fixtures$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; v_status TEXT; v_note TEXT; v_reviewer UUID;
BEGIN
  SELECT * INTO f FROM scheme_approval_fixture;

  -- Teacher: may draft their own plan, nothing more.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    INSERT INTO public.schemes_of_work(school_id,academic_year_id,term_id,class_id,subject_id,stage_id,created_by_employee_id,title,status)
      VALUES(f.school_id,f.year_id,f.term_id,f.class_id,f.subject_id,f.stage_id,f.teacher_id,'Must be denied','active');
    RAISE EXCEPTION 'TEST_FAILURE: teacher created an already-approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.schemes_of_work(school_id,academic_year_id,term_id,class_id,subject_id,stage_id,created_by_employee_id,title,status)
      VALUES(f.school_id,f.year_id,f.term_id,f.class_id,f.subject_id,f.stage_id,f.other_teacher_id,'Must be denied','draft');
    RAISE EXCEPTION 'TEST_FAILURE: teacher created a plan under a colleague''s name';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.schemes_of_work(id,school_id,academic_year_id,term_id,class_id,subject_id,stage_id,created_by_employee_id,title,status)
    VALUES(f.draft_id,f.school_id,f.year_id,f.term_id,f.class_id,f.subject_id,f.stage_id,f.teacher_id,'Year 3 Science, Term 1','draft');
  UPDATE public.schemes_of_work SET overview_text='Plants and living things' WHERE id=f.draft_id;
  BEGIN
    UPDATE public.schemes_of_work SET status='active' WHERE id=f.draft_id;
    RAISE EXCEPTION 'TEST_FAILURE: teacher approved their own plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.decide_scheme_of_work(f.draft_id,'approve',NULL);
    RAISE EXCEPTION 'TEST_FAILURE: teacher approved through the decision function';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- A colleague cannot edit another teacher's draft.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.other_teacher_uid,'role','authenticated')::text,true);
  BEGIN
    UPDATE public.schemes_of_work SET title='Changed by colleague' WHERE id=f.draft_id;
    RAISE EXCEPTION 'TEST_FAILURE: colleague edited another teacher''s draft';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Principal: a return needs a note and keeps the draft; approve activates it.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.decide_scheme_of_work(f.draft_id,'return','  ');
    RAISE EXCEPTION 'TEST_FAILURE: plan returned without a note';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.decide_scheme_of_work(f.draft_id,'return','Add the assessment weeks');
  SELECT status, review_note INTO v_status, v_note FROM public.schemes_of_work WHERE id=f.draft_id;
  IF v_status<>'draft' OR v_note<>'Add the assessment weeks' THEN
    RAISE EXCEPTION 'TEST_FAILURE: returned plan did not stay a draft with its note';
  END IF;
  PERFORM public.decide_scheme_of_work(f.draft_id,'approve',NULL);
  SELECT status, review_note, reviewed_by_person_id INTO v_status, v_note, v_reviewer FROM public.schemes_of_work WHERE id=f.draft_id;
  IF v_status<>'active' OR v_note IS NOT NULL OR v_reviewer IS NULL THEN
    RAISE EXCEPTION 'TEST_FAILURE: approval did not activate the plan and record the reviewer';
  END IF;
  BEGIN
    PERFORM public.decide_scheme_of_work(f.draft_id,'approve',NULL);
    RAISE EXCEPTION 'TEST_FAILURE: an approved plan was decided twice';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  -- Once approved, the teacher cannot change it.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    UPDATE public.schemes_of_work SET title='Changed after approval' WHERE id=f.draft_id;
    RAISE EXCEPTION 'TEST_FAILURE: teacher changed an approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  RAISE NOTICE 'PASS: teacher drafts own plan only; no self-approval; colleague edit denied; return needs a note; approval activates and records the reviewer; approved plan locked for the teacher';
END;
$test$;
RESET ROLE;
ROLLBACK;
