-- Bounded permission regression using isolated, rolled-back fixtures.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';
CREATE TEMP TABLE files_fixture AS SELECT gen_random_uuid() school_id, gen_random_uuid() other_school_id,
  gen_random_uuid() teacher_uid, gen_random_uuid() parent_uid, gen_random_uuid() outsider_uid;
GRANT SELECT ON files_fixture TO authenticated;
DO $fixtures$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM files_fixture;
  INSERT INTO public.schools(id,name,code) VALUES (f.school_id,'Files school','QA-'||f.school_id), (f.other_school_id,'Other files school','QA-'||f.other_school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES (f.teacher_uid,f.school_id,'teacher'), (f.parent_uid,f.school_id,'parent'), (f.outsider_uid,f.other_school_id,'teacher');
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='teaching-files' AND public IS FALSE) THEN
    RAISE EXCEPTION 'TEST_FAILURE: teaching-files bucket is missing or public';
  END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'teaching-files%' AND cmd IN ('UPDATE','DELETE'))<>0 THEN
    RAISE EXCEPTION 'TEST_FAILURE: teaching files can be changed or deleted';
  END IF;
END;
$fixtures$;
SET LOCAL ROLE authenticated;
DO $test$
DECLARE f RECORD;
BEGIN
  SELECT * INTO f FROM files_fixture;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF NOT public.is_school_teaching_staff_folder(f.school_id::text) THEN RAISE EXCEPTION 'TEST_FAILURE: teacher cannot use own school folder'; END IF;
  IF public.is_school_teaching_staff_folder(f.other_school_id::text) THEN RAISE EXCEPTION 'TEST_FAILURE: teacher can use another school folder'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF public.is_school_teaching_staff_folder(f.school_id::text) THEN RAISE EXCEPTION 'TEST_FAILURE: parent can use teaching files'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.outsider_uid,'role','authenticated')::text,true);
  IF public.is_school_teaching_staff_folder(f.school_id::text) THEN RAISE EXCEPTION 'TEST_FAILURE: other school teacher can use this school folder'; END IF;
  RAISE NOTICE 'PASS: private bucket, no update/delete policy; own-school teaching staff only; parent and other-school staff denied';
END;
$test$;
RESET ROLE;
ROLLBACK;
