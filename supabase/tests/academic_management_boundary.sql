-- Bounded permission regression using isolated, rolled-back school fixtures.
-- Run as the migration administrator with psql; no real pupil/fee rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE academic_boundary_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() principal_uid,
  gen_random_uuid() bursar_uid, gen_random_uuid() parent_uid,
  gen_random_uuid() teacher_id, gen_random_uuid() other_teacher_id,
  gen_random_uuid() principal_id, gen_random_uuid() year_id,
  gen_random_uuid() term_id, gen_random_uuid() class_id,
  gen_random_uuid() subject_id, gen_random_uuid() calendar_id,
  gen_random_uuid() event_id, gen_random_uuid() published_id,
  gen_random_uuid() draft_id, gen_random_uuid() other_timetable_id,
  gen_random_uuid() other_year_id, gen_random_uuid() other_term_id,
  gen_random_uuid() other_class_id, gen_random_uuid() other_subject_id,
  gen_random_uuid() other_stream_id, gen_random_uuid() second_class_id,
  gen_random_uuid() wrong_class_stream_id;
GRANT SELECT ON academic_boundary_fixture TO authenticated;

DO $fixtures$
DECLARE f RECORD; person_id UUID;
BEGIN
  SELECT * INTO f FROM academic_boundary_fixture;
  INSERT INTO public.schools(id,name,code) VALUES
    (f.school_id,'Permission regression school','QA-'||f.school_id),
    (f.other_school_id,'Other regression school','QA-'||f.other_school_id);
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date)
    VALUES(f.year_id,f.school_id,'Regression year','2026-01-01','2026-12-31');
  INSERT INTO public.terms(id,academic_year_id,name,term_number,start_date,end_date)
    VALUES(f.term_id,f.year_id,'Regression term',1,'2026-01-01','2026-12-31');
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date)
    VALUES(f.other_year_id,f.other_school_id,'Other year','2026-01-01','2026-12-31');
  INSERT INTO public.terms(id,academic_year_id,name,term_number,start_date,end_date)
    VALUES(f.other_term_id,f.other_year_id,'Other term',1,'2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.principal_uid,f.school_id,'principal'),
    (f.bursar_uid,f.school_id,'bursar'), (f.parent_uid,f.school_id,'parent');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.teacher_uid,'Fixture','Teacher') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number)
    VALUES(f.teacher_id,person_id,f.school_id,'QA-teacher');
  INSERT INTO public.people(first_name,last_name) VALUES('Fixture','Other teacher') RETURNING id INTO person_id;
  INSERT INTO public.employees(id,person_id,school_id,employee_number)
    VALUES(f.other_teacher_id,person_id,f.school_id,'QA-other');
  INSERT INTO public.people(auth_user_id,first_name,last_name)
    VALUES(f.principal_uid,'Fixture','Director') RETURNING id INTO person_id;
  -- The director has the principal server bundle, not a user_metadata role.
  INSERT INTO public.employees(id,person_id,school_id,employee_number,role)
    VALUES(f.principal_id,person_id,f.school_id,'QA-director','Director');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES
    (f.class_id,f.school_id,'Year 3','3'),
    (f.second_class_id,f.school_id,'Another Year 3','3'),
    (f.other_class_id,f.other_school_id,'Other school Year 3','3');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES
    (f.subject_id,f.school_id,'Science','SCI'),
    (f.other_subject_id,f.other_school_id,'Other school Science','SCI');
  INSERT INTO public.streams(id,class_id,name) VALUES
    (f.other_stream_id,f.other_class_id,'Other school Blue'),
    (f.wrong_class_stream_id,f.second_class_id,'Another class Blue');
  INSERT INTO public.timetables(id,school_id,term_id,name,status,is_active) VALUES
    (f.published_id,f.school_id,f.term_id,'Published fixture','published',true),
    (f.draft_id,f.school_id,f.term_id,'Draft fixture','reviewed',false),
    (f.other_timetable_id,f.other_school_id,f.other_term_id,'Other school draft','draft',false);
  INSERT INTO public.timetable_entries(timetable_id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time) VALUES
    (f.published_id,f.class_id,f.subject_id,f.teacher_id,1,'08:30','09:10'),
    (f.published_id,f.class_id,f.subject_id,f.other_teacher_id,1,'09:10','09:50'),
    (f.draft_id,f.class_id,f.subject_id,f.teacher_id,2,'08:30','09:10');
  INSERT INTO public.school_calendars(id,school_id,name) VALUES(f.calendar_id,f.school_id,'Calendar fixture');
  INSERT INTO public.calendar_events(id,school_calendar_id,title,event_type,start_datetime,end_datetime)
    VALUES(f.event_id,f.calendar_id,'Calendar fixture event','meeting',now()+interval '1 day',now()+interval '2 days');
END;
$fixtures$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD; uid UUID; rows_affected INT; result_id UUID; entry JSONB; test_case JSONB;
BEGIN
  SELECT * INTO f FROM academic_boundary_fixture;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.timetables WHERE id IN(f.published_id,f.draft_id,f.other_timetable_id))<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: teacher timetable reads include drafts or another school';
  END IF;
  IF (SELECT count(*) FROM public.timetable_entries WHERE timetable_id IN(f.published_id,f.draft_id))<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: teacher reads another teacher or unpublished entries';
  END IF;

  FOREACH uid IN ARRAY ARRAY[f.teacher_uid,f.bursar_uid,f.parent_uid] LOOP
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
    IF public.is_school_academic_manager(f.school_id) THEN
      RAISE EXCEPTION 'TEST_FAILURE: non-academic role is a school academic manager';
    END IF;
    BEGIN
      INSERT INTO public.calendar_events(school_calendar_id,title,event_type,start_datetime,end_datetime)
        VALUES(f.calendar_id,'Must be denied','meeting',now(),now()+interval '1 hour');
      RAISE EXCEPTION 'TEST_FAILURE: non-manager created a calendar event';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    UPDATE public.calendar_events SET title='Must not change' WHERE id=f.event_id;
    GET DIAGNOSTICS rows_affected=ROW_COUNT;
    IF rows_affected<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: non-manager changed a calendar event'; END IF;
    BEGIN
      PERFORM public.create_timetable_with_entries(f.school_id,f.term_id,'Must be denied','[]');
      RAISE EXCEPTION 'TEST_FAILURE: non-manager created a timetable';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.approve_timetable_atomic(f.draft_id,f.principal_id);
      RAISE EXCEPTION 'TEST_FAILURE: non-manager approved a timetable';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.publish_timetable_atomic(f.published_id,f.principal_id);
      RAISE EXCEPTION 'TEST_FAILURE: non-manager published a timetable';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.approve_teaching_allocations_atomic(ARRAY[]::uuid[],f.principal_id);
      RAISE EXCEPTION 'TEST_FAILURE: non-manager approved allocations';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  IF NOT public.is_school_academic_manager(f.school_id) OR public.is_school_academic_manager(f.other_school_id) THEN
    RAISE EXCEPTION 'TEST_FAILURE: principal/director bundle has incorrect school scope';
  END IF;
  IF (SELECT count(*) FROM public.timetables WHERE id IN(f.published_id,f.draft_id,f.other_timetable_id))<>2 THEN
    RAISE EXCEPTION 'TEST_FAILURE: manager cannot read own drafts/history or can read another school';
  END IF;
  entry:=jsonb_build_object('class_id',f.class_id,'subject_id',f.subject_id,
    'teacher_id',f.teacher_id,'day_of_week',1,'start_time','08:30','end_time','09:10');
  FOR test_case IN SELECT value FROM jsonb_array_elements(jsonb_build_array(
    jsonb_build_object('name','foreign term','term_id',f.other_term_id),
    jsonb_build_object('name','foreign base timetable','base_id',f.other_timetable_id),
    jsonb_build_object('name','foreign class','entry',jsonb_build_object('class_id',f.other_class_id)),
    jsonb_build_object('name','foreign subject','entry',jsonb_build_object('subject_id',f.other_subject_id)),
    jsonb_build_object('name','foreign stream','entry',jsonb_build_object('stream_id',f.other_stream_id)),
    jsonb_build_object('name','same-school stream from another class','entry',jsonb_build_object('stream_id',f.wrong_class_stream_id))
  )) LOOP
    BEGIN
      PERFORM public.create_timetable_with_entries(f.school_id,
        COALESCE((test_case->>'term_id')::uuid,f.term_id),'Must reject foreign references',
        jsonb_build_array(entry || COALESCE(test_case->'entry','{}'::jsonb)),
        NULL,(test_case->>'base_id')::uuid,false);
      RAISE EXCEPTION 'TEST_FAILURE: manager timetable accepted %',test_case->>'name';
    EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  END LOOP;
  INSERT INTO public.calendar_events(school_calendar_id,title,event_type,start_datetime,end_datetime)
    VALUES(f.calendar_id,'Leadership event','meeting',now(),now()+interval '1 hour');
  UPDATE public.calendar_events SET cancelled_at=now() WHERE id=f.event_id;
  GET DIAGNOSTICS rows_affected=ROW_COUNT;
  IF rows_affected<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: manager cannot cancel the calendar event'; END IF;
  result_id:=public.create_timetable_with_entries(f.school_id,f.term_id,'Leadership draft',jsonb_build_array(entry));
  PERFORM public.approve_timetable_atomic(result_id,f.principal_id,'Isolated regression probe: one-entry timetable checked manually');
  PERFORM public.publish_timetable_atomic(result_id,f.principal_id);
  IF NOT EXISTS(SELECT 1 FROM public.timetables WHERE id=result_id AND status='published') THEN
    RAISE EXCEPTION 'TEST_FAILURE: leadership timetable lifecycle did not persist';
  END IF;
  RAISE NOTICE 'PASS: teacher own published schedule; no cross-school/draft reads; teacher/bursar/parent write denials; six foreign/mismatched reference denials; principal/director creation, cancellation and timetable publication. ALL FIXTURES ROLLED BACK.';
END;
$test$;
RESET ROLE;
ROLLBACK;
