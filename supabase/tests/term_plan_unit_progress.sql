-- Term plan unit progress (20261015000005). Bounded permission regression using isolated, rolled-back school fixtures.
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


DO $links$
DECLARE f RECORD; adoption UUID; unit UUID;
BEGIN
  SELECT * INTO f FROM plan_file_fixture;
  INSERT INTO public.school_curriculum_adoptions(school_id, framework_id, version_id)
    SELECT f.school_id, v.framework_id, v.id FROM public.curriculum_versions v
    JOIN public.curriculum_subjects cs ON cs.version_id = v.id AND cs.code = 'MATH' WHERE v.is_current LIMIT 1
    RETURNING id INTO adoption;
  INSERT INTO public.school_curriculum_subject_maps(school_id, adoption_id, subject_id, curriculum_subject_id)
    SELECT f.school_id, adoption, f.subject_id, cs.id FROM public.curriculum_subjects cs
    JOIN public.school_curriculum_adoptions a ON a.id = adoption AND a.version_id = cs.version_id WHERE cs.code = 'MATH';
  INSERT INTO public.medium_term_plans(scheme_id, unit_number, title, week_start, week_end) VALUES (f.scheme_id, 1, 'Numbers to 100', 1, 3) RETURNING id INTO unit;
  CREATE TEMP TABLE goal_fixture AS SELECT unit unit_id,
    (SELECT lo.id FROM public.learning_objectives lo JOIN public.curriculum_subjects cs ON cs.id = lo.subject_id WHERE cs.code = 'MATH' AND lo.code = '2Nc.01') maths_goal,
    (SELECT lo.id FROM public.learning_objectives lo JOIN public.curriculum_subjects cs ON cs.id = lo.subject_id WHERE cs.code = 'ENG' AND lo.code = '2Rw.01') english_goal;
  GRANT SELECT ON goal_fixture TO authenticated;
END;
$links$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; g RECORD; n INT;
BEGIN
  SELECT * INTO f FROM plan_file_fixture;
  SELECT * INTO g FROM goal_fixture;
  -- Teaching happens after approval: the author records progress on an approved plan.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.decide_scheme_of_work(f.scheme_id,'approve',NULL);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  PERFORM public.set_term_plan_unit_progress(g.unit_id,'done');
  BEGIN
    PERFORM public.set_term_plan_unit_progress(g.unit_id,'moved','  ');
    RAISE EXCEPTION 'TEST_FAILURE: a unit was moved without a reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.set_term_plan_unit_progress(g.unit_id,'moved','Sports week took two weeks');
  SELECT count(*) INTO n FROM public.term_plan_unit_progress WHERE unit_id=g.unit_id;
  IF n<>2 OR (SELECT status FROM public.term_plan_unit_progress WHERE unit_id=g.unit_id AND is_active)<>'moved' THEN
    RAISE EXCEPTION 'TEST_FAILURE: the earlier mark was not kept as history';
  END IF;
  BEGIN
    DELETE FROM public.term_plan_unit_progress WHERE unit_id=g.unit_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher deleted progress';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- A colleague reads it but cannot record; a parent sees nothing.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.colleague_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.term_plan_unit_progress WHERE unit_id=g.unit_id AND is_active)<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: a colleague cannot read progress'; END IF;
  BEGIN
    PERFORM public.set_term_plan_unit_progress(g.unit_id,'open');
    RAISE EXCEPTION 'TEST_FAILURE: a colleague changed another teacher''s progress';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.term_plan_unit_progress)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a parent can see progress'; END IF;
  -- Leadership can clear it.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.set_term_plan_unit_progress(g.unit_id,'open');
  IF (SELECT count(*) FROM public.term_plan_unit_progress WHERE unit_id=g.unit_id AND is_active)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: clearing did not archive the mark'; END IF;
  RAISE NOTICE 'PASS: author records done/moved on an approved plan; moving needs a reason; history kept, no deletes; colleague reads but cannot change; parent sees nothing; leadership can clear';
END;
$test$;
RESET ROLE;
ROLLBACK;
