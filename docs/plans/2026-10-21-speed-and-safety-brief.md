# Brief for Codex: speed and safety across the whole app

Written by Claude on 21 October 2026. Owner approved: "apply what worked across, and document it".
Branch: from `feat/phone-app-step1`, make `perf/rls-everywhere`. Same limits as the teacher speed brief: no database changes, no pushing, migration and proof files only (Claude rehearses and applies), `npm run verify:all` must pass, use only the anon key and test accounts from `.env`.

## What worked (the teacher speed work, `perf/teacher-speed`)
1. Access rules decided once per query, not once per row: a `SECURITY DEFINER` helper returning the caller's ids, used as `col IN (SELECT helper())`.
2. Independent requests sent together (`Promise.all`), not one after another (0.43 s per Uganda–Ireland round trip).
3. Identity looked up once and shared; the next screen preloaded as soon as the role is known; caches tied to the user and cleared on sign-out.

Results: people 612 → 8 ms, allocations 82 → 0.9 ms, timetable entries 69 → 1.4 ms; teacher sign-in 3.4 → 2.4 s; access proven identical for all six roles.

## Tasks
1. **Document.** Update `docs/architecture/database-speed.md` with the three rules above, the results, and a short checklist for every new page and every new access rule. Add a two-line rule to `AGENTS.md` (no per-row checks in new access rules; no sequential requests that could run together).
2. **Private schema for helpers (industry standard).** Move the access helpers (`my_*`, `i_teach*`, `i_may_mark`, and the other `SECURITY DEFINER` helpers used only inside policies) into a schema the API does not expose (for example `private`), update the policies to call them there, and keep `REVOKE ... FROM PUBLIC, anon`. Helpers the app calls as RPCs (`my_teaching`, `my_markable_pupils`, `set_*`, `assign_*`) stay in `public`.
3. **Per-row rules.** Work through `docs/verification/rls-audit/2026-10-21-per-row-rules.csv` (132 read rules that call a function or run a subquery per row; largest tables first). For each table, use the once-per-query helper pattern. Start with: `student_attendance_records`, `lessons`, `teacher_attendance`, `medium_term_plans`, `learning_results`, `student_charges`, `exam_marks`, `student_attendance_sessions`, `lesson_learning_objectives`, `notification_events`, `payment_allocations`, `student_fee_accounts`, `schemes_of_work`, `student_guardians`, `employees`. Batch them into a few migrations (`20261021000006_...` onward).
4. **Indexes.** For every column an access rule filters on (`school_id`, `student_id`, `teacher_id`, `class_id`, `stream_id`, `person_id`, `auth_user_id`, `guardian_person_id`), make sure an index exists; add any missing ones in the same migrations.
5. **Proof for every migration.** In the style of `supabase/tests/teacher_reads_speed.sql`: exact id sets per role (principal, admin, teacher, parent, pupil, bursar) before and after, failing on any difference; `EXPLAIN ANALYZE` timings. Note: Claude runs proofs through the Supabase CLI, which cannot run psql commands (`\gexec`, `\ir`, `\set`); write proofs as plain SQL with `DO` blocks and leave a clear marker where the migration text is inserted.
6. **Automatic gate.** Extend `npm run verify:migrations` (`.agents/skills/somacampus-verify/scripts/check-migration-sync.mjs`) to fail when a new `SECURITY DEFINER` function lacks `SET search_path`, or lacks `REVOKE ... FROM PUBLIC, anon`, or when a migration that changes a policy has no matching proof file in `supabase/tests/`.
7. **Other roles' screens.** Extend `scripts/measure-teacher-speed.mjs` (or a copy) to principal, admin, bursar and parent home screens; fix sequential requests the same way as for the teacher. Targets: first screen under 2 s, other screens under 1.5 s.

## Report back
Before/after timings per role and per table, the list of migrations and proofs, and anything unsure. Who can see what must not change; if a proof shows a difference, stop and report it.
