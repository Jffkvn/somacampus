-- OWNER RUNS, with psql as the database owner, BEFORE applying migration 05:
--   psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/teacher_reads_speed.sql
-- This rehearses DDL INSIDE a transaction and rolls back everything. Never run
-- via a tool that strips psql commands. No operational records are inserted.
-- Requires the six existing seed sign-ins. Missing actors/data fail loudly.
-- Compare exact ID sets, not just counts: equal counts can hide a scope change.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename = 'people' AND policyname = 'people_readable_ids') THEN
    RAISE EXCEPTION 'Migration 05 is already present: use a pre-05 test database for a true before/after rehearsal';
  END IF;
END $$;

CREATE TEMP TABLE speed_actors AS
SELECT u.id AS sub, r.role_id AS role
FROM auth.users u JOIN public.user_roles r ON r.user_id = u.id
WHERE (u.email, r.role_id) IN (
  ('principal@somacampus.ug', 'principal'), ('admin@somacampus.ug', 'admin'),
  ('teacher@somacampus.ug', 'teacher'), ('parent@somacampus.ug', 'parent'),
  ('student@somacampus.ug', 'student'), ('bursar@somacampus.ug', 'bursar')
)
GROUP BY u.id, r.role_id;
DO $$ BEGIN
  IF (SELECT count(*) FROM speed_actors) <> 6 THEN
    RAISE EXCEPTION 'All six test-role sign-ins are required; no skipped role is a pass';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.teaching_allocations)
    OR NOT EXISTS (SELECT 1 FROM public.timetable_entries) THEN
    RAISE EXCEPTION 'Populated allocation/timetable fixtures are required';
  END IF;
END $$;

CREATE TEMP TABLE speed_sets (
  phase TEXT NOT NULL, actor_role TEXT NOT NULL, table_name TEXT NOT NULL,
  ids UUID[] NOT NULL, PRIMARY KEY (phase, actor_role, table_name)
);
GRANT SELECT, INSERT ON speed_sets TO authenticated;

-- Generate statements as owner; execute each SELECT with real authenticated RLS.
-- Academic-manager decisions are also captured: the FOR ALL allocation policy's
-- write predicates must remain identical even though this proof performs no writes.
SELECT format($run$
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claims', %L, true);
  INSERT INTO pg_temp.speed_sets VALUES
    ('before', %L, 'people', ARRAY(SELECT id FROM public.people ORDER BY id)),
    ('before', %L, 'teaching_allocations', ARRAY(SELECT id FROM public.teaching_allocations ORDER BY id)),
    ('before', %L, 'timetable_entries', ARRAY(SELECT id FROM public.timetable_entries ORDER BY id)),
    ('before', %L, 'timetables', ARRAY(SELECT id FROM public.timetables ORDER BY id)),
    ('before', %L, 'academic_write_schools', ARRAY(SELECT id FROM public.schools WHERE public.is_school_academic_manager(id) ORDER BY id));
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.people;
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.teaching_allocations;
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.timetable_entries;
  RESET ROLE;
$run$, json_build_object('sub', sub, 'role', 'authenticated')::text,
  role, role, role, role, role) FROM speed_actors ORDER BY role \gexec

\ir ../migrations/20261021000005_teacher_reads_speed.sql

SELECT format($run$
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claims', %L, true);
  INSERT INTO pg_temp.speed_sets VALUES
    ('after', %L, 'people', ARRAY(SELECT id FROM public.people ORDER BY id)),
    ('after', %L, 'teaching_allocations', ARRAY(SELECT id FROM public.teaching_allocations ORDER BY id)),
    ('after', %L, 'timetable_entries', ARRAY(SELECT id FROM public.timetable_entries ORDER BY id)),
    ('after', %L, 'timetables', ARRAY(SELECT id FROM public.timetables ORDER BY id)),
    ('after', %L, 'academic_write_schools', ARRAY(SELECT public.my_academic_school_ids() ORDER BY 1));
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.people;
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.teaching_allocations;
  EXPLAIN (ANALYZE, COSTS OFF, SUMMARY ON) SELECT id FROM public.timetable_entries;
  RESET ROLE;
$run$, json_build_object('sub', sub, 'role', 'authenticated')::text,
  role, role, role, role, role) FROM speed_actors ORDER BY role \gexec

DO $$ BEGIN
  IF (SELECT count(*) FROM speed_sets) <> 60 THEN
    RAISE EXCEPTION 'Incomplete role/table coverage';
  END IF;
  IF EXISTS (SELECT 1 FROM speed_sets b JOIN speed_sets a
    ON a.phase = 'after' AND a.actor_role = b.actor_role AND a.table_name = b.table_name
    WHERE b.phase = 'before' AND b.ids IS DISTINCT FROM a.ids) THEN
    RAISE EXCEPTION 'ACCESS CHANGED: before/after IDs differ (transaction will not commit)';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(ARRAY[
    'my_readable_person_ids()', 'my_allocation_read_school_ids()',
    'my_academic_school_ids()', 'my_managed_timetable_ids()', 'my_teacher_timetable_pairs()'
  ]) f WHERE has_function_privilege('anon', 'public.' || f, 'EXECUTE')) THEN
    RAISE EXCEPTION 'Anonymous helper execution must be denied';
  END IF;
END $$;

SELECT b.actor_role, b.table_name, cardinality(b.ids) AS before_count,
  cardinality(a.ids) AS after_count, b.ids = a.ids AS identical_ids
FROM speed_sets b JOIN speed_sets a ON a.phase = 'after'
  AND a.actor_role = b.actor_role AND a.table_name = b.table_name
WHERE b.phase = 'before' ORDER BY b.actor_role, b.table_name;

-- EXPLAIN's Execution Time is the DB-only timing (not Uganda network latency).
-- Owner checks each target <10 ms; printed plans reveal repeated SubPlan loops.
-- This file is proof machinery, NOT a claim that the rehearsal has been run.
ROLLBACK;
