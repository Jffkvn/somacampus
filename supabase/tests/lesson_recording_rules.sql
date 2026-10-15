-- Lesson recording rules (20261015000004). Rolled back; no real rows change.
-- Lessons are built around the school's current time: one already started,
-- one starting later today, one on another weekday.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';

CREATE TEMP TABLE lr AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() colleague_uid, gen_random_uuid() principal_uid, gen_random_uuid() outsider_uid,
  gen_random_uuid() parent_uid, gen_random_uuid() other_parent_uid,
  gen_random_uuid() teacher_id, gen_random_uuid() colleague_id,
  gen_random_uuid() year_id, gen_random_uuid() term_id, gen_random_uuid() timetable_id,
  gen_random_uuid() class_id, gen_random_uuid() other_class_id, gen_random_uuid() subject_id,
  gen_random_uuid() started_entry, gen_random_uuid() later_entry, gen_random_uuid() other_day_entry,
  gen_random_uuid() pupil_id, gen_random_uuid() other_pupil_id, gen_random_uuid() old_timetable_id, gen_random_uuid() old_entry,
  gen_random_uuid() scheme_id, gen_random_uuid() unit_id, gen_random_uuid() other_scheme_id, gen_random_uuid() other_unit_id;
GRANT SELECT ON lr TO authenticated;

DO $f$
DECLARE f RECORD; pid UUID; adoption UUID; local_now TIMESTAMP := now() AT TIME ZONE 'Africa/Kampala'; dow INT;
BEGIN
  SELECT * INTO f FROM lr;
  IF local_now::time < '00:30' OR local_now::time > '22:30' THEN RAISE EXCEPTION 'TEST_SETUP: run between 00:30 and 22:30 Kampala time'; END IF;
  dow := extract(isodow FROM local_now)::int;
  INSERT INTO public.schools(id,name,code,timezone) VALUES (f.school_id,'Lesson school','QA-'||f.school_id,'Africa/Kampala'),
    (f.other_school_id,'Other lesson school','QA-'||f.other_school_id,'Africa/Kampala');
  INSERT INTO public.academic_years(id,school_id,name,start_date,end_date) VALUES (f.year_id,f.school_id,'Year','2026-01-01','2026-12-31');
  INSERT INTO public.terms(id,academic_year_id,name,term_number,start_date,end_date) VALUES (f.term_id,f.year_id,'Term',1,'2026-01-01','2026-12-31');
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.teacher_uid,f.school_id,'teacher'),(f.colleague_uid,f.school_id,'teacher'),
    (f.outsider_uid,f.other_school_id,'principal'),(f.principal_uid,f.school_id,'principal'),(f.parent_uid,f.school_id,'parent'),(f.other_parent_uid,f.school_id,'parent');
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.teacher_uid,'T','One') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.teacher_id,pid,f.school_id,'QA-L1',true);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.colleague_uid,'T','Two') RETURNING id INTO pid;
  INSERT INTO public.employees(id,person_id,school_id,employee_number,is_teacher) VALUES (f.colleague_id,pid,f.school_id,'QA-L2',true);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.outsider_uid,'P','Out');
  INSERT INTO public.classes(id,school_id,name,stage_level) VALUES (f.class_id,f.school_id,'Year 2','Year 2'),(f.other_class_id,f.school_id,'Year 3','Year 3');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES (f.subject_id,f.school_id,'Mathematics','MAT');
  INSERT INTO public.teacher_official_subjects(school_id,teacher_id,subject_id,appointed_at) VALUES (f.school_id,f.teacher_id,f.subject_id,CURRENT_DATE);
  INSERT INTO public.timetables(id,school_id,term_id,name) VALUES (f.timetable_id,f.school_id,f.term_id,'Timetable');
  INSERT INTO public.timetable_entries(id,timetable_id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time) VALUES
    (f.started_entry,f.timetable_id,f.class_id,f.subject_id,f.teacher_id,dow,(local_now - interval '20 minutes')::time,(local_now + interval '20 minutes')::time),
    (f.later_entry,f.timetable_id,f.class_id,f.subject_id,f.teacher_id,dow,(local_now + interval '60 minutes')::time,(local_now + interval '100 minutes')::time),
    (f.other_day_entry,f.timetable_id,f.class_id,f.subject_id,f.teacher_id,(dow % 7) + 1,'08:00','09:00');
  UPDATE public.timetable_entries SET created_at = now() - interval '30 days' WHERE timetable_id = f.timetable_id AND id <> f.later_entry;
  INSERT INTO public.timetables(id,school_id,term_id,name,is_active,status) VALUES (f.old_timetable_id,f.school_id,f.term_id,'Old timetable',false,'archived');
  INSERT INTO public.timetable_entries(id,timetable_id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time) VALUES
    (f.old_entry,f.old_timetable_id,f.class_id,f.subject_id,f.teacher_id,dow,(local_now - interval '20 minutes')::time,(local_now + interval '20 minutes')::time);
  -- A term plan with a unit for this class and subject, and one for another class.
  INSERT INTO public.schemes_of_work(id,school_id,academic_year_id,term_id,class_id,subject_id,stage_id,created_by_employee_id,title,status) VALUES
    (f.scheme_id,f.school_id,f.year_id,f.term_id,f.class_id,f.subject_id,(SELECT id FROM public.curriculum_stages ORDER BY stage_number LIMIT 1),f.teacher_id,'Plan','draft'),
    (f.other_scheme_id,f.school_id,f.year_id,f.term_id,f.other_class_id,f.subject_id,(SELECT id FROM public.curriculum_stages ORDER BY stage_number LIMIT 1),f.teacher_id,'Other plan','draft');
  INSERT INTO public.medium_term_plans(id,scheme_id,unit_number,title,week_start,week_end) VALUES
    (f.unit_id,f.scheme_id,1,'Numbers',1,3),(f.other_unit_id,f.other_scheme_id,1,'Other',1,3);
  -- Parent of a pupil in the class, and a parent of a pupil in another class.
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.parent_uid,'Par','Ent') RETURNING id INTO pid;
  INSERT INTO public.people(first_name,last_name) VALUES ('Pu','Pil') RETURNING id INTO adoption;
  INSERT INTO public.students(id,person_id,admission_number) VALUES (f.pupil_id,adoption,'QA-'||f.pupil_id);
  INSERT INTO public.student_guardians(student_id,guardian_person_id,relationship) VALUES (f.pupil_id,pid,'parent');
  INSERT INTO public.student_enrolments(student_id,school_id,class_id,academic_year_id) VALUES (f.pupil_id,f.school_id,f.class_id,f.year_id);
  INSERT INTO public.people(auth_user_id,first_name,last_name) VALUES (f.other_parent_uid,'Oth','Er') RETURNING id INTO pid;
  INSERT INTO public.people(first_name,last_name) VALUES ('Pu','Two') RETURNING id INTO adoption;
  INSERT INTO public.students(id,person_id,admission_number) VALUES (f.other_pupil_id,adoption,'QA-'||f.other_pupil_id);
  INSERT INTO public.student_guardians(student_id,guardian_person_id,relationship) VALUES (f.other_pupil_id,pid,'parent');
  INSERT INTO public.student_enrolments(student_id,school_id,class_id,academic_year_id) VALUES (f.other_pupil_id,f.school_id,f.other_class_id,f.year_id);
  -- The school's Maths subject is linked to the official Maths framework.
  INSERT INTO public.school_curriculum_adoptions(school_id,framework_id,version_id)
    SELECT f.school_id,v.framework_id,v.id FROM public.curriculum_versions v JOIN public.curriculum_subjects cs ON cs.version_id=v.id AND cs.code='MATH' WHERE v.is_current LIMIT 1
    RETURNING id INTO adoption;
  INSERT INTO public.school_curriculum_subject_maps(school_id,adoption_id,subject_id,curriculum_subject_id)
    SELECT f.school_id,adoption,f.subject_id,cs.id FROM public.curriculum_subjects cs JOIN public.school_curriculum_adoptions a ON a.id=adoption AND a.version_id=cs.version_id WHERE cs.code='MATH';
END $f$;

SET LOCAL ROLE authenticated;
DO $t$
DECLARE f RECORD; lesson UUID; late UUID; covered UUID; maths_goal UUID; english_goal UUID; n INT;
BEGIN
  SELECT * INTO f FROM lr;
  SELECT lo.id INTO maths_goal FROM public.learning_objectives lo JOIN public.curriculum_subjects cs ON cs.id=lo.subject_id WHERE cs.code='MATH' AND lo.code='2Nc.01';
  SELECT lo.id INTO english_goal FROM public.learning_objectives lo JOIN public.curriculum_subjects cs ON cs.id=lo.subject_id WHERE cs.code='ENG' AND lo.code='2Rw.01';

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.record_lesson(f.later_entry,'completed','Not yet','');
    RAISE EXCEPTION 'TEST_FAILURE: a lesson that has not started was recorded';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM NOT LIKE 'This lesson starts at %' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.record_lesson(f.old_entry,'completed','Old timetable','');
    RAISE EXCEPTION 'TEST_FAILURE: a lesson from an archived timetable was recorded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_lesson(f.other_day_entry,'completed','Wrong day','');
    RAISE EXCEPTION 'TEST_FAILURE: another day''s lesson was recorded today';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_lesson(f.started_entry,'completed','Counting','', NULL, NULL, NULL, ARRAY[english_goal]);
    RAISE EXCEPTION 'TEST_FAILURE: an English goal was ticked on a Maths lesson';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_lesson(f.started_entry,'completed','x','', NULL, NULL, NULL, '{}', NULL, f.other_unit_id);
    RAISE EXCEPTION 'TEST_FAILURE: another class''s unit was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  lesson := public.record_lesson(f.started_entry,'completed','Counting to 100','We counted in tens.', NULL, NULL, NULL, ARRAY[maths_goal], NULL, f.unit_id);
  IF (SELECT plan_unit_id<>f.unit_id OR recorded_late FROM public.lessons WHERE id=lesson) THEN
    RAISE EXCEPTION 'TEST_FAILURE: today''s lesson did not keep its unit or was marked late';
  END IF;
  -- Late: the same weekday last week is accepted and marked late; two weeks ago and next week are refused.
  late := public.record_lesson(f.started_entry,'partial','Forgot to record','', NULL, NULL, NULL, '{}', ((now() AT TIME ZONE 'Africa/Kampala')::date - 7));
  IF NOT (SELECT recorded_late FROM public.lessons WHERE id=late) THEN RAISE EXCEPTION 'TEST_FAILURE: a late lesson was not marked late'; END IF;
  BEGIN
    PERFORM public.record_lesson(f.later_entry,'partial','Before timetabled','', NULL, NULL, NULL, '{}', ((now() AT TIME ZONE 'Africa/Kampala')::date - 7));
    RAISE EXCEPTION 'TEST_FAILURE: a lesson was recorded for a day before it was on the timetable';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_lesson(f.started_entry,'partial','Too late','', NULL, NULL, NULL, '{}', ((now() AT TIME ZONE 'Africa/Kampala')::date - 14));
    RAISE EXCEPTION 'TEST_FAILURE: a lesson 14 days late was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.record_lesson(f.started_entry,'completed','Future','', NULL, NULL, NULL, '{}', ((now() AT TIME ZONE 'Africa/Kampala')::date + 7));
    RAISE EXCEPTION 'TEST_FAILURE: a future lesson was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  IF (SELECT count(*) FROM public.lesson_learning_objectives WHERE lesson_id=lesson AND learning_objective_id=maths_goal)<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: the ticked goal was not recorded';
  END IF;
  IF (SELECT class_id<>f.class_id OR teacher_id<>f.teacher_id OR completed_at IS NULL OR lesson_date IS NULL FROM public.lessons WHERE id=lesson) THEN
    RAISE EXCEPTION 'TEST_FAILURE: the lesson did not take its details from the timetable and the server';
  END IF;
  IF (SELECT count(*) FROM public.lessons WHERE id=lesson)<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: the teacher cannot read their own lesson record'; END IF;
  BEGIN
    PERFORM public.record_lesson(f.started_entry,'completed','Again','');
    RAISE EXCEPTION 'TEST_FAILURE: the same lesson was recorded twice in a day';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.lessons(school_id,teacher_id,class_id,subject_id,lesson_status,visible_lesson_note,started_at)
      VALUES (f.school_id,f.teacher_id,f.class_id,f.subject_id,'completed','',now());
    RAISE EXCEPTION 'TEST_FAILURE: a lesson was inserted directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.lessons SET lesson_status='advanced' WHERE id=lesson;
    RAISE EXCEPTION 'TEST_FAILURE: a recorded lesson was changed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.colleague_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.record_lesson(f.later_entry,'completed','Not mine','');
    RAISE EXCEPTION 'TEST_FAILURE: a colleague recorded another teacher''s lesson';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT count(*) FROM public.lessons WHERE id=lesson)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher of other classes can read this class''s lesson record'; END IF;

  -- Once assigned to the class and subject (for example as cover), the colleague reads it.
  RESET ROLE;
  INSERT INTO public.teacher_official_subjects(school_id,teacher_id,subject_id,appointed_at) VALUES (f.school_id,f.colleague_id,f.subject_id,CURRENT_DATE);
  INSERT INTO public.teaching_allocations(school_id,academic_year_id,class_id,subject_id,teacher_id,status,allocation_source,effective_from)
    VALUES (f.school_id,f.year_id,f.class_id,f.subject_id,f.colleague_id,'approved','human',CURRENT_DATE);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.lessons WHERE id=lesson)<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher assigned to the class cannot read its lesson record'; END IF;

  -- The principal may record for an absent teacher; the record says so (20261015000010).
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  covered := public.record_lesson(f.other_day_entry,'completed','On behalf','Teacher absent', NULL, NULL, NULL, '{}', ((now() AT TIME ZONE 'Africa/Kampala')::date - 6));
  IF (SELECT recorded_by_role <> 'principal' OR recorded_by <> f.principal_uid OR teacher_id <> f.teacher_id FROM public.lessons WHERE id=covered) THEN
    RAISE EXCEPTION 'TEST_FAILURE: a lesson recorded by the principal was not marked as theirs';
  END IF;
  IF (SELECT recorded_by_role FROM public.lessons WHERE id=lesson) <> 'teacher' THEN RAISE EXCEPTION 'TEST_FAILURE: the teacher''s own record was not marked as the teacher''s'; END IF;
  IF (SELECT count(*) FROM public.lessons WHERE id=lesson)<>1 THEN RAISE EXCEPTION 'TEST_FAILURE: the principal cannot read the lesson record'; END IF;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.outsider_uid,'role','authenticated')::text,true);
  BEGIN
    PERFORM public.record_lesson(f.later_entry,'completed','Other school','');
    RAISE EXCEPTION 'TEST_FAILURE: another school''s principal recorded a lesson';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT count(*) FROM public.lessons WHERE school_id=f.school_id)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: another school can read the lessons'; END IF;

  -- Lesson records are for leadership and the class's teachers, not parents (20261015000006).
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.lessons WHERE id=lesson)<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a parent can read the class lesson record'; END IF;

  RAISE NOTICE 'PASS: the lesson''s teacher records, or the principal for them (marked as the principal); other teachers cannot; units of the class''s own plan only; up to 7 days late and marked late, not before the lesson was timetabled, not 14 days or future; not from an archived timetable, not before it starts, not on another day, once a day; details from the timetable; only official goals of the subject; no direct insert or edit; colleague and other school cannot record; only the lesson''s teacher, teachers assigned to the class and leadership read; not other teachers or parents';
END $t$;
RESET ROLE;
ROLLBACK;
