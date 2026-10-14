-- Isolated synthetic curriculum configuration; every change is rolled back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '10s';
CREATE TEMP TABLE teacher_curriculum_fixture AS SELECT
  gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() parent_uid, gen_random_uuid() principal_uid,
  gen_random_uuid() framework_id, gen_random_uuid() version_id, gen_random_uuid() archived_version_id,
  gen_random_uuid() curriculum_subject_id, gen_random_uuid() archived_subject_id,
  gen_random_uuid() subject_id, gen_random_uuid() other_subject_id,
  gen_random_uuid() adoption_id, gen_random_uuid() archived_adoption_id, gen_random_uuid() other_adoption_id,
  gen_random_uuid() map_id, gen_random_uuid() archived_map_id, gen_random_uuid() other_map_id;
GRANT SELECT ON teacher_curriculum_fixture TO authenticated;
DO $fixtures$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM teacher_curriculum_fixture;
  INSERT INTO public.schools(id,name,code) VALUES
    (f.school_id,'Curriculum regression school','QA-'||f.school_id),
    (f.other_school_id,'Other curriculum regression school','QA-'||f.other_school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES
    (f.teacher_uid,f.school_id,'teacher'), (f.parent_uid,f.school_id,'parent'), (f.principal_uid,f.school_id,'principal');
  INSERT INTO public.curriculum_frameworks(id,code,name) VALUES(f.framework_id,'QA-'||f.framework_id,'Isolated test curriculum');
  INSERT INTO public.curriculum_versions(id,framework_id,version_code,release_year,valid_from) VALUES
    (f.version_id,f.framework_id,'current',2026,CURRENT_DATE),
    (f.archived_version_id,f.framework_id,'historical',2025,CURRENT_DATE-365);
  INSERT INTO public.curriculum_subjects(id,version_id,code,name) VALUES
    (f.curriculum_subject_id,f.version_id,'SCI','Science'), (f.archived_subject_id,f.archived_version_id,'SCI','Science');
  INSERT INTO public.subjects(id,school_id,name,code) VALUES
    (f.subject_id,f.school_id,'Science','SCI'), (f.other_subject_id,f.other_school_id,'Science','SCI');
  INSERT INTO public.school_curriculum_adoptions(id,school_id,framework_id,version_id,status) VALUES
    (f.adoption_id,f.school_id,f.framework_id,f.version_id,'active'),
    (f.archived_adoption_id,f.school_id,f.framework_id,f.archived_version_id,'archived'),
    (f.other_adoption_id,f.other_school_id,f.framework_id,f.version_id,'active');
  INSERT INTO public.school_curriculum_subject_maps(id,school_id,adoption_id,subject_id,curriculum_subject_id) VALUES
    (f.map_id,f.school_id,f.adoption_id,f.subject_id,f.curriculum_subject_id),
    (f.archived_map_id,f.school_id,f.archived_adoption_id,f.subject_id,f.archived_subject_id),
    (f.other_map_id,f.other_school_id,f.other_adoption_id,f.other_subject_id,f.curriculum_subject_id);
END;
$fixtures$;
SET LOCAL ROLE authenticated;
DO $tests$
DECLARE f RECORD; affected INT;
BEGIN
  SELECT * INTO f FROM teacher_curriculum_fixture;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.school_curriculum_adoptions WHERE id IN (f.adoption_id,f.archived_adoption_id,f.other_adoption_id)) <> 1 THEN
    RAISE EXCEPTION 'FAIL: teacher must read exactly their own active adoption';
  END IF;
  IF (SELECT count(*) FROM public.school_curriculum_subject_maps WHERE id IN (f.map_id,f.archived_map_id,f.other_map_id)) <> 1 THEN
    RAISE EXCEPTION 'FAIL: teacher must read exactly their own active subject map';
  END IF;
  UPDATE public.school_curriculum_adoptions SET status='archived' WHERE id=f.adoption_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'FAIL: teacher changed the school curriculum'; END IF;
  UPDATE public.school_curriculum_subject_maps SET curriculum_subject_id=f.archived_subject_id WHERE id=f.map_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'FAIL: teacher changed the subject mapping'; END IF;
  BEGIN
    INSERT INTO public.school_curriculum_adoptions(school_id,framework_id,version_id) VALUES(f.school_id,f.framework_id,f.archived_version_id);
    RAISE EXCEPTION 'FAIL: teacher created a school adoption';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF EXISTS(SELECT 1 FROM public.school_curriculum_adoptions WHERE id=f.adoption_id)
    OR EXISTS(SELECT 1 FROM public.school_curriculum_subject_maps WHERE id=f.map_id) THEN
    RAISE EXCEPTION 'FAIL: parent read internal school curriculum configuration';
  END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.principal_uid,'role','authenticated')::text,true);
  UPDATE public.school_curriculum_adoptions SET status='archived' WHERE id=f.adoption_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'FAIL: principal management access was lost'; END IF;
  RAISE NOTICE 'PASS: teacher active-school curriculum read, cross-school/archive exclusion, teacher write denial, parent exclusion and principal management preserved';
END;
$tests$;
RESET ROLE;
ROLLBACK;
