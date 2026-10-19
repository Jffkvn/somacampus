-- Quiz reads (20261019000005). Uses the RAO School demo data (built by scripts/seed-rao-demo.py on the demo branch, demo/rao-school); rolled back.
-- Checks: the Year 4 pupil and their parent see only Year 4's published quiz, quickly; the
-- principal sees all of the school's quizzes.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT id AS rao FROM public.schools WHERE code = 'RAO' \gset
SELECT p.auth_user_id AS parent_sub FROM public.people p
  WHERE p.first_name = 'Janet' AND p.last_name = 'Kintu' AND p.auth_user_id IS NOT NULL \gset
SELECT p.auth_user_id AS pupil_sub FROM public.people p JOIN public.students s ON s.person_id = p.id
  WHERE s.admission_number = 'RAO-2026-0031' \gset
SELECT p.auth_user_id AS head_sub FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND p.first_name = 'Joseph' AND p.last_name = 'Ssemakula' \gset
SELECT count(*) AS want_head FROM public.learning_quizzes WHERE school_id = :'rao' \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'pupil_sub', 'role', 'authenticated')::text, true) \gset
SELECT clock_timestamp() AS t0 \gset
SELECT string_agg(title, ', ' ORDER BY title) AS pupil_titles, count(*) AS pupil_n FROM public.learning_quizzes \gset
SELECT count(*) AS pupil_items FROM public.learning_quiz_items \gset
SELECT round(extract(epoch FROM clock_timestamp() - :'t0'::timestamptz) * 1000) AS pupil_ms \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'parent_sub', 'role', 'authenticated')::text, true) \gset
SELECT clock_timestamp() AS t1 \gset
SELECT string_agg(title, ', ' ORDER BY title) AS parent_titles, count(*) AS parent_n FROM public.learning_quizzes \gset
SELECT count(*) AS parent_items FROM public.learning_quiz_items \gset
SELECT count(*) AS parent_results FROM public.learning_results \gset
SELECT round(extract(epoch FROM clock_timestamp() - :'t1'::timestamptz) * 1000) AS parent_ms \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'head_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) AS head_n FROM public.learning_quizzes WHERE school_id = :'rao' \gset
RESET ROLE;

-- psql does not fill in variables inside $$ blocks, so the results go through a table.
CREATE TEMP TABLE quiz_reads_result AS SELECT
  :'pupil_titles'::text pupil_titles, :pupil_n::int pupil_n, :pupil_items::int pupil_items, :pupil_ms::int pupil_ms,
  :'parent_titles'::text parent_titles, :parent_n::int parent_n, :parent_items::int parent_items,
  :parent_results::int parent_results, :parent_ms::int parent_ms, :head_n::int head_n, :want_head::int want_head;

DO $check$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM quiz_reads_result;
  IF r.pupil_titles IS DISTINCT FROM 'Fractions check' THEN RAISE EXCEPTION 'pupil sees quizzes: %', r.pupil_titles; END IF;
  IF r.parent_titles IS DISTINCT FROM 'Fractions check' THEN RAISE EXCEPTION 'parent sees quizzes: %', r.parent_titles; END IF;
  IF r.pupil_items = 0 OR r.parent_items <> r.pupil_items THEN RAISE EXCEPTION 'questions: pupil %, parent %', r.pupil_items, r.parent_items; END IF;
  IF r.head_n <> r.want_head OR r.want_head < 2 THEN RAISE EXCEPTION 'principal sees % of % quizzes', r.head_n, r.want_head; END IF;
  IF r.pupil_ms > 1000 OR r.parent_ms > 1000 THEN RAISE EXCEPTION 'quiz reads took pupil % ms, parent % ms (want under 1 s)', r.pupil_ms, r.parent_ms; END IF;
  RAISE NOTICE 'quiz_reads_speed: OK (pupil % ms, parent % ms)', r.pupil_ms, r.parent_ms;
END
$check$;
ROLLBACK;
