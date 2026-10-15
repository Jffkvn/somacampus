-- Term plan unit goals (20261015000003). Bounded permission regression using isolated, rolled-back school fixtures.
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
  IF g.maths_goal IS NULL OR g.english_goal IS NULL THEN RAISE EXCEPTION 'TEST_SETUP: official goals are not loaded'; END IF;

  -- Author links an official goal of the plan's subject; linking twice keeps one link.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, true);
  PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, true);
  IF (SELECT count(*) FROM public.term_plan_unit_goals WHERE unit_id=g.unit_id AND is_active)<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: the goal link was not stored exactly once';
  END IF;
  BEGIN
    PERFORM public.set_term_plan_unit_goal(g.unit_id, g.english_goal, true);
    RAISE EXCEPTION 'TEST_FAILURE: an English goal was linked to a Maths plan';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    DELETE FROM public.term_plan_unit_goals WHERE unit_id=g.unit_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher deleted a goal link';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Colleague reads the link but cannot change it; parent sees nothing.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.colleague_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.term_plan_unit_goals WHERE unit_id=g.unit_id)<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: a colleague cannot read the goal link'; END IF;
  BEGIN
    PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, false);
    RAISE EXCEPTION 'TEST_FAILURE: a colleague unlinked a goal on another teacher''s plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.term_plan_unit_goals)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a parent can see goal links'; END IF;

  -- Author unlinks: the link is archived, not deleted.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, false);
  SELECT count(*) INTO n FROM public.term_plan_unit_goals WHERE unit_id=g.unit_id AND NOT is_active AND archived_at IS NOT NULL;
  IF n<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: unlinking did not archive the link'; END IF;

  -- After approval the author cannot change links; leadership can.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.decide_scheme_of_work(f.scheme_id,'approve',NULL);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, true);
    RAISE EXCEPTION 'TEST_FAILURE: the author changed goals on an approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.set_term_plan_unit_goal(g.unit_id, g.maths_goal, true);

  RAISE NOTICE 'PASS: author links official goals of the plan subject only, once; no deletes; colleague reads but cannot change; parent sees nothing; unlink archives; approved plan closed to author, open to leadership';
END;
$test$;
RESET ROLE;
ROLLBACK;
