-- Bounded permission regression using isolated, rolled-back school fixtures.
-- Covers per-school switches (20261014000003) and pupil-note school scope
-- (20261014000004). Run as the migration administrator with psql; no real rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE note_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() principal_uid, gen_random_uuid() pupil_uid,
  gen_random_uuid() outsider_uid,
  gen_random_uuid() teacher_id, gen_random_uuid() outsider_id,
  gen_random_uuid() year_id, gen_random_uuid() class_id, gen_random_uuid() other_class_id,
  gen_random_uuid() subject_id, gen_random_uuid() pupil_id, gen_random_uuid() other_pupil_id,
  gen_random_uuid() assignment_id;
GRANT SELECT ON note_fixture TO authenticated;

DO $fixtures$
DECLARE f RECORD; person_id UUID;
BEGIN
  SELECT * INTO f FROM note_fixture;
  INSERT INTO public.schools(id,name,code) VALUES
    (f.school_id,'Note regression school','QA-'||f.school_id),
    (f.other_school_id,'Other regression school','QA-'||f.other_school_id);
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date)
    VALUES(f.year_id,f.school_id,'Regression year','2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.principal_uid,f.school_id,'principal'),
    (f.pupil_uid,f.school_id,'student'), (f.outsider_uid,f.other_school_id,'teacher');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.teacher_uid,'Fixture','Teacher') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher,teaching_level)
    VALUES(f.teacher_id,person_id,f.school_id,'QA-note-teacher',true,'primary');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.outsider_uid,'Fixture','Outsider') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher,teaching_level)
    VALUES(f.outsider_id,person_id,f.other_school_id,'QA-note-outsider',true,'primary');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES(f.principal_uid,'Fixture','Principal');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.pupil_uid,'Fixture','Pupil') RETURNING id INTO person_id;
  INSERT INTO public.students(id,person_id,admission_number) VALUES(f.pupil_id,person_id,'QA-'||f.pupil_id);
  INSERT INTO public.people(first_name,last_name) VALUES('Fixture','Other pupil') RETURNING id INTO person_id;
  INSERT INTO public.students(id,person_id,admission_number) VALUES(f.other_pupil_id,person_id,'QA-'||f.other_pupil_id);
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES
    (f.class_id,f.school_id,'Year 2','2'), (f.other_class_id,f.other_school_id,'Year 2','2');
  INSERT INTO public.student_enrolments(student_id,school_id,class_id,academic_year_id)
    VALUES(f.pupil_id,f.school_id,f.class_id,f.year_id);
  INSERT INTO public.subjects(id,school_id,name,code) VALUES(f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.assignments(id,school_id,teacher_id,subject_id,class_id,title,instructions,due_date,submission_type,evidence_track,status)
    VALUES(f.assignment_id,f.school_id,f.teacher_id,f.subject_id,f.class_id,'Fixture homework','Do it',CURRENT_DATE+7,'homework','diagnostic_evidence','published');
END;
$fixtures$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; note_id UUID; rows_affected INT;
BEGIN
  SELECT * INTO f FROM note_fixture;

  -- Switches start off. A teacher cannot turn them on.
  IF public.school_feature_enabled(f.school_id,'teachesOnline') OR public.school_feature_enabled(f.school_id,'homeworkUploads') THEN
    RAISE EXCEPTION 'TEST_FAILURE: a new school starts with a switch on';
  END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.set_school_feature(f.school_id,'homeworkUploads',true);
    RAISE EXCEPTION 'TEST_FAILURE: a teacher changed a school switch';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Pupil hand-in is refused while uploads are off.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.pupil_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.submit_learning_work(f.school_id,f.assignment_id,f.pupil_id,'my work','[]'::jsonb);
    RAISE EXCEPTION 'TEST_FAILURE: homework was handed in while uploads are off';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Principal: unknown switch refused; another school's switch refused; own switch works.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.set_school_feature(f.school_id,'somethingElse',true);
    RAISE EXCEPTION 'TEST_FAILURE: an unknown switch was stored';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.set_school_feature(f.other_school_id,'teachesOnline',true);
    RAISE EXCEPTION 'TEST_FAILURE: a principal changed another school''s switch';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.set_school_feature(f.school_id,'homeworkUploads',true);
  IF NOT public.school_feature_enabled(f.school_id,'homeworkUploads') OR public.school_feature_enabled(f.school_id,'teachesOnline') THEN
    RAISE EXCEPTION 'TEST_FAILURE: switching one setting did not store exactly that setting';
  END IF;

  -- With uploads on, the pupil can hand in.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.pupil_uid,'role','authenticated')::text,true);
  PERFORM public.submit_learning_work(f.school_id,f.assignment_id,f.pupil_id,'my work','[]'::jsonb);

  -- Teacher writes a note on their own pupil.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  INSERT INTO public.teacher_observations(school_id,student_id,teacher_id,class_id,subject_id,observation_type,observation_text,visibility)
    VALUES(f.school_id,f.pupil_id,f.teacher_id,f.class_id,f.subject_id,'strength','Counts on in tens confidently','parent_visible')
    RETURNING id INTO note_id;
  -- ... but not under another teacher's name, nor for a pupil not enrolled here, nor another school's class.
  BEGIN
    INSERT INTO public.teacher_observations(school_id,student_id,teacher_id,class_id,observation_type,observation_text)
      VALUES(f.school_id,f.pupil_id,f.outsider_id,f.class_id,'strength','x');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher wrote a note under another staff record';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.teacher_observations(school_id,student_id,teacher_id,class_id,observation_type,observation_text)
      VALUES(f.school_id,f.other_pupil_id,f.teacher_id,f.class_id,'strength','x');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher wrote a note on a pupil not enrolled at the school';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.teacher_observations(school_id,student_id,teacher_id,class_id,observation_type,observation_text)
      VALUES(f.school_id,f.pupil_id,f.teacher_id,f.other_class_id,'strength','x');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher wrote a note against another school''s class';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.teacher_observations WHERE id=note_id;
    RAISE EXCEPTION 'TEST_FAILURE: a teacher deleted a note';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Teacher at another school: cannot write or change notes here.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.outsider_uid,'role','authenticated')::text,true);
  BEGIN
    INSERT INTO public.teacher_observations(school_id,student_id,teacher_id,class_id,observation_type,observation_text)
      VALUES(f.school_id,f.pupil_id,f.outsider_id,f.class_id,'behaviour','x');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher from another school wrote a note';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.teacher_observations SET observation_text='changed' WHERE id=note_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher from another school changed a note'; END IF;

  -- Principal of the school may correct the note.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  UPDATE public.teacher_observations SET observation_text='Counts on in tens' WHERE id=note_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: the principal could not correct a note'; END IF;

  RAISE NOTICE 'PASS: switches start off, only own-school leadership changes them, unknown switches refused; hand-in refused while uploads off and allowed when on; notes only by the signed-in teacher for enrolled pupils and own-school classes; other schools cannot write or change them; notes cannot be deleted; principal can correct';
END;
$test$;
RESET ROLE;
ROLLBACK;
