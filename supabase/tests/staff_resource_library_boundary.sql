-- Isolated rolled-back teaching resources; never uses real pupil/resource data.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '10s';
CREATE TEMP TABLE resource_boundary_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() parent_uid, gen_random_uuid() student_uid,
  gen_random_uuid() principal_uid, gen_random_uuid() resource_id, gen_random_uuid() other_resource_id;
GRANT SELECT ON resource_boundary_fixture TO authenticated;
DO $fixtures$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM resource_boundary_fixture;
  INSERT INTO public.schools(id,name,code) VALUES
    (f.school_id,'Resource regression school','QA-'||f.school_id),
    (f.other_school_id,'Other resource regression school','QA-'||f.other_school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.parent_uid,f.school_id,'parent'),
    (f.student_uid,f.school_id,'student'), (f.principal_uid,f.school_id,'principal');
  INSERT INTO public.school_resources(id,school_id,title,type,subject,stage_level,topic,curriculum_objective_code,curriculum_objective_text,approval_state,author_name,preview_text,content_text,tags) VALUES
    (f.resource_id,f.school_id,'Worksheet with teacher answers','worksheet','Science','Year 2','Plants','TEACHER_TOPIC','Teacher topic','teacher_approved','Fixture Teacher','Pupil instructions','Private teacher answer guide',ARRAY['topic-worksheet']),
    (f.other_resource_id,f.other_school_id,'Other school teacher guide','worksheet','Science','Year 2','Plants','TEACHER_TOPIC','Teacher topic','teacher_approved','Other Teacher','Other pupil instructions','Other private answer guide',ARRAY['topic-worksheet']);
END;
$fixtures$;
SET LOCAL ROLE authenticated;
DO $tests$
DECLARE f RECORD; uid UUID; affected INT; created_id UUID;
BEGIN
  SELECT * INTO f FROM resource_boundary_fixture;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.school_resources WHERE id IN(f.resource_id,f.other_resource_id))<>1 THEN
    RAISE EXCEPTION 'FAIL: teacher must read own-school resources only';
  END IF;
  IF (SELECT content_text FROM public.school_resources WHERE id=f.resource_id)<>'Private teacher answer guide' THEN
    RAISE EXCEPTION 'FAIL: teacher cannot reuse the full reviewed resource';
  END IF;
  INSERT INTO public.school_resources(school_id,title,type,subject,stage_level,topic,curriculum_objective_code,curriculum_objective_text,approval_state,author_name,preview_text,content_text)
    VALUES(f.school_id,'Teacher saved worksheet','worksheet','Science','Year 2','Plants','TEACHER_TOPIC','Teacher topic','teacher_approved','Fixture Teacher','Preview','Edited questions and teacher answers') RETURNING id INTO created_id;
  UPDATE public.school_resources SET title='Teacher revised worksheet' WHERE id=created_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'FAIL: teacher cannot save/revise their school worksheet'; END IF;
  FOREACH uid IN ARRAY ARRAY[f.parent_uid,f.student_uid] LOOP
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
    IF EXISTS(SELECT 1 FROM public.school_resources WHERE id IN(f.resource_id,f.other_resource_id,created_id)) THEN
      RAISE EXCEPTION 'FAIL: learner/parent read teacher answers';
    END IF;
    UPDATE public.school_resources SET content_text='Must not overwrite answers' WHERE id=f.resource_id;
    GET DIAGNOSTICS affected=ROW_COUNT;
    IF affected<>0 THEN RAISE EXCEPTION 'FAIL: learner/parent overwrote a teaching resource'; END IF;
    BEGIN
      INSERT INTO public.school_resources(school_id,title,type,subject,stage_level,topic,curriculum_objective_code,curriculum_objective_text,author_name,preview_text)
        VALUES(f.school_id,'Forbidden learner resource','worksheet','Science','Year 2','Plants','TEACHER_TOPIC','Teacher topic','Untrusted','Must not persist');
      RAISE EXCEPTION 'FAIL: learner/parent created a resource';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.school_resources WHERE id=f.resource_id) THEN
    RAISE EXCEPTION 'FAIL: principal lost teaching resource access';
  END IF;
  BEGIN
    DELETE FROM public.school_resources WHERE id=f.resource_id;
    RAISE EXCEPTION 'FAIL: resource hard-delete was permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF has_table_privilege('authenticated','public.school_resources','TRUNCATE') OR has_table_privilege('anon','public.school_resources','SELECT') THEN
    RAISE EXCEPTION 'FAIL: unsafe resource table grants';
  END IF;
  RAISE NOTICE 'PASS: staff resource save/reuse, school scope, parent/student read/write denial, principal access and no hard-delete';
END;
$tests$;
RESET ROLE;
ROLLBACK;
