-- Curriculum documents (20261015000002): staff may read, parents and pupils may not,
-- and nobody can change them from the app. Rolled back; no real rows change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '12s';
CREATE TEMP TABLE doc_fixture AS SELECT gen_random_uuid() school_id, gen_random_uuid() teacher_uid, gen_random_uuid() parent_uid,
  (SELECT id FROM public.curriculum_subjects LIMIT 1) subject_id;
GRANT SELECT ON doc_fixture TO authenticated;
DO $f$ DECLARE f RECORD; BEGIN
  SELECT * INTO f FROM doc_fixture;
  INSERT INTO public.schools(id,name,code) VALUES(f.school_id,'Doc regression school','QA-'||f.school_id);
  INSERT INTO public.user_roles(user_id,school_id,role_id) VALUES(f.teacher_uid,f.school_id,'teacher'),(f.parent_uid,f.school_id,'parent');
  UPDATE public.curriculum_documents SET is_active=false WHERE curriculum_subject_id=f.subject_id;
  INSERT INTO public.curriculum_documents(curriculum_subject_id,title,storage_path) VALUES(f.subject_id,'Fixture framework','fixture/doc.pdf');
  INSERT INTO storage.objects(bucket_id,name) VALUES('curriculum-documents','fixture/doc.pdf');
END $f$;
SET LOCAL ROLE authenticated;
DO $t$ DECLARE f RECORD; n INT; BEGIN
  SELECT * INTO f FROM doc_fixture;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.teacher_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.curriculum_documents WHERE storage_path='fixture/doc.pdf')<>1
     OR (SELECT count(*) FROM storage.objects WHERE bucket_id='curriculum-documents' AND name='fixture/doc.pdf')<>1 THEN
    RAISE EXCEPTION 'TEST_FAILURE: a teacher cannot read the official document';
  END IF;
  BEGIN
    INSERT INTO public.curriculum_documents(curriculum_subject_id,title,storage_path) VALUES(f.subject_id,'Fake','fake.pdf');
    RAISE EXCEPTION 'TEST_FAILURE: a teacher added a curriculum document';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE storage.objects SET name='moved.pdf' WHERE bucket_id='curriculum-documents' AND name='fixture/doc.pdf';
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>0 THEN RAISE EXCEPTION 'TEST_FAILURE: a teacher changed a stored document'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',f.parent_uid,'role','authenticated')::text,true);
  IF (SELECT count(*) FROM public.curriculum_documents)<>0
     OR (SELECT count(*) FROM storage.objects WHERE bucket_id='curriculum-documents')<>0 THEN
    RAISE EXCEPTION 'TEST_FAILURE: a parent can see curriculum documents';
  END IF;
  RAISE NOTICE 'PASS: teacher reads the document and its file; cannot add or change; parent sees nothing';
END $t$;
RESET ROLE;
ROLLBACK;
