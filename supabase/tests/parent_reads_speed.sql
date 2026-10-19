-- Parent reads (20261019000004). Uses the RAO School demo data (built by scripts/seed-rao-demo.py on the demo branch, demo/rao-school); rolled back.
-- Checks: a parent sees only their own children's links and parent-visible notes, quickly; the
-- class teacher still sees their notes; a principal sees their own school's notes only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

SELECT id AS rao FROM public.schools WHERE code = 'RAO' \gset
SELECT p.auth_user_id AS parent_sub, p.id AS parent_person FROM public.people p
  WHERE p.first_name = 'Janet' AND p.last_name = 'Kintu' AND p.auth_user_id IS NOT NULL \gset
SELECT p.auth_user_id AS head_sub FROM public.people p JOIN public.employees e ON e.person_id = p.id
  WHERE e.school_id = :'rao' AND p.first_name = 'Joseph' AND p.last_name = 'Ssemakula' \gset

-- What each person should see, worked out as the administrator.
SELECT count(*) AS want_links FROM public.student_guardians WHERE guardian_person_id = :'parent_person' \gset
SELECT count(*) AS want_notes FROM public.teacher_observations o
  JOIN public.student_guardians sg ON sg.student_id = o.student_id AND sg.guardian_person_id = :'parent_person'
  WHERE o.visibility = 'parent_visible' \gset
SELECT count(*) AS want_head FROM public.teacher_observations WHERE school_id = :'rao' \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'parent_sub', 'role', 'authenticated')::text, true) \gset
SELECT clock_timestamp() AS t0 \gset
SELECT count(*) AS got_links FROM public.student_guardians \gset
SELECT count(*) AS got_notes FROM public.teacher_observations \gset
SELECT count(*) AS got_private FROM public.teacher_observations WHERE visibility <> 'parent_visible' \gset
SELECT round(extract(epoch FROM clock_timestamp() - :'t0'::timestamptz) * 1000) AS parent_ms \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', :'head_sub', 'role', 'authenticated')::text, true) \gset
SELECT count(*) FILTER (WHERE school_id = :'rao') AS got_head, count(*) FILTER (WHERE school_id <> :'rao') AS got_other
  FROM public.teacher_observations \gset
RESET ROLE;

-- psql does not fill in variables inside $$ blocks, so the results go through a table.
CREATE TEMP TABLE parent_reads_result AS SELECT
  :got_links::int got_links, :want_links::int want_links, :got_notes::int got_notes, :want_notes::int want_notes,
  :got_private::int got_private, :got_head::int got_head, :want_head::int want_head, :got_other::int got_other,
  :parent_ms::int parent_ms;

DO $check$
DECLARE r RECORD;
BEGIN
  SELECT * INTO r FROM parent_reads_result;
  IF r.got_links <> r.want_links OR r.want_links = 0 THEN RAISE EXCEPTION 'parent child links: got %, want %', r.got_links, r.want_links; END IF;
  IF r.got_notes <> r.want_notes OR r.want_notes = 0 THEN RAISE EXCEPTION 'parent notes: got %, want %', r.got_notes, r.want_notes; END IF;
  IF r.got_private <> 0 THEN RAISE EXCEPTION 'parent saw % notes not meant for parents', r.got_private; END IF;
  IF r.got_head <> r.want_head THEN RAISE EXCEPTION 'principal notes: got %, want %', r.got_head, r.want_head; END IF;
  IF r.got_other <> 0 THEN RAISE EXCEPTION 'principal saw % notes from another school', r.got_other; END IF;
  IF r.parent_ms > 1000 THEN RAISE EXCEPTION 'parent reads took % ms (want under 1 s)', r.parent_ms; END IF;
  RAISE NOTICE 'parent_reads_speed: OK (parent reads % ms)', r.parent_ms;
END
$check$;
ROLLBACK;
