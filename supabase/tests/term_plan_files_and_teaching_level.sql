-- Bounded permission regression using isolated, rolled-back school fixtures.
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
DECLARE f RECORD; base TEXT; file_id UUID; hired UUID; rows_affected INT;
BEGIN
  SELECT * INTO f FROM plan_file_fixture;
  base := f.school_id::text || '/' || f.scheme_id::text || '/';

  -- Author: may attach to their own draft, only under the plan's own folder.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF NOT public.can_write_scheme_of_work_file(f.school_id::text,f.scheme_id::text) THEN
    RAISE EXCEPTION 'TEST_FAILURE: author cannot write to their own draft plan folder';
  END IF;
  BEGIN
    PERFORM public.add_scheme_of_work_attachment(f.scheme_id,gen_random_uuid()::text||'/'||f.scheme_id::text||'/page.jpg','page.jpg','image/jpeg',1000);
    RAISE EXCEPTION 'TEST_FAILURE: a file outside the plan folder was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  file_id := public.add_scheme_of_work_attachment(f.scheme_id,base||'page-1.jpg','page-1.jpg','image/jpeg',1000);
  BEGIN
    UPDATE public.scheme_of_work_attachments SET file_name='changed' WHERE id=file_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher changed an attachment row directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.scheme_of_work_attachments WHERE id=file_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher deleted an attachment row';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- A teacher cannot set their own teaching level.
  UPDATE public.employees SET teaching_level='kindergarten' WHERE id=f.teacher_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher changed their own teaching level'; END IF;

  -- Colleague: reads the plan file, cannot add to another teacher's plan.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.colleague_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.scheme_of_work_attachments WHERE scheme_id=f.scheme_id)<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: a colleague cannot read the plan file';
  END IF;
  IF public.can_write_scheme_of_work_file(f.school_id::text,f.scheme_id::text) THEN
    RAISE EXCEPTION 'TEST_FAILURE: a colleague can write to another teacher''s plan folder';
  END IF;
  BEGIN
    PERFORM public.add_scheme_of_work_attachment(f.scheme_id,base||'colleague.jpg','colleague.jpg','image/jpeg',1000);
    RAISE EXCEPTION 'TEST_FAILURE: a colleague attached to another teacher''s plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Parent: nothing.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF public.can_read_scheme_of_work_file(f.school_id::text,f.scheme_id::text)
     OR (SELECT count(*) FROM public.scheme_of_work_attachments WHERE scheme_id=f.scheme_id)<>0 THEN
    RAISE EXCEPTION 'TEST_FAILURE: a parent can read a term plan file';
  END IF;

  -- Principal approves; the plan is then closed to the author, open to leadership.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.decide_scheme_of_work(f.scheme_id,'approve',NULL);
  hired := public.hire_staff_member(p_school_id => f.school_id, p_first_name => 'Fixture', p_last_name => 'Kindergarten hire',
    p_is_teacher => true, p_teaching_level => 'kindergarten');
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.add_scheme_of_work_attachment(f.scheme_id,base||'late.jpg','late.jpg','image/jpeg',1000);
    RAISE EXCEPTION 'TEST_FAILURE: the author attached to an approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.archive_scheme_of_work_attachment(file_id);
    RAISE EXCEPTION 'TEST_FAILURE: the author removed a file from an approved plan';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  PERFORM public.archive_scheme_of_work_attachment(file_id);
  IF (SELECT is_active FROM public.scheme_of_work_attachments WHERE id=file_id) THEN
    RAISE EXCEPTION 'TEST_FAILURE: archiving did not mark the file inactive';
  END IF;
  IF (SELECT teaching_level FROM public.employees WHERE id=hired)<>'kindergarten' THEN
    RAISE EXCEPTION 'TEST_FAILURE: the hire did not store the teaching level';
  END IF;

  RAISE NOTICE 'PASS: author attaches to own draft only, inside the plan folder; rows cannot be edited or deleted; colleague reads but cannot add; parent sees nothing; approved plan closed to author; leadership archives; teaching level stored at hire, validated, and not self-editable';
END;
$test$;
RESET ROLE;
ROLLBACK;
