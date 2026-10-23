# Brief for Codex: make the teacher account fast

Written by Claude on 21 October 2026, for Codex to implement and Claude to review.
Branch: work on `feat/phone-app-step1` (it holds the phone app and the teacher set-up). Make a new branch from it, `perf/teacher-speed`.

## The problem (owner's test, 21 October)

- A teacher's sign-in is slow on the phone and on the computer.
- The teacher account is "just generally slow": Today, Homework and the quiz pages.
- Amari (pupil) took 6–7 seconds to open a quiz; we had this near 1.5 s before.

Every request travels from Uganda to the database in Ireland: about **0.43 s per round trip**. Requests made one after another add up fast. Read the speed guide first: [docs/architecture/database-speed.md](../architecture/database-speed.md). It records how the pupil account went from 6.6 s to about 1.5 s.

## What Claude measured in the test database (as teacher Sarah, 21 October)

Time for the database to read each table under Sarah's access rules (RLS):

| Table | Rows | Time | Note |
|---|---|---|---|
| `people` (names) | 196 | **335 ms** | About 1.7 ms per row; grows with school size (a 600-pupil school is roughly 1–2 s for every query that shows names). |
| `timetable_entries` | 428 | 71 ms | `can_read_school_timetable(timetable_id, teacher_id)` runs per row. |
| `teaching_allocations` | 305 | 66 ms | `is_staff_in_school(school_id) OR is_leadership_in_school(school_id)` runs per row. |
| everything else teachers read | — | under 12 ms | Fine. |

The `people` read rules are `people_self_or_family` (`id = ANY (my_family_person_ids())`) and `people_staff_read` (EXISTS subqueries over `employees` and `student_enrolments`/`students` that call `is_school_staff_role(...)` per row). This is the same problem the speed guide describes: a per-row function, or a subquery on a table with its own RLS, re-runs for every row.

## What to do

### Part A. Measure in the app first (read only)

1. Write `scripts/measure-teacher-speed.mjs`. It signs in to the **test** database with the test accounts from `scripts/seed-auth-users.ts` (teacher `teacher@somacampus.ug`; pupil `student@somacampus.ug`), using the keys in `.env.local`. It then times, as the real app does them:
   - sign-in to the first screen (the role lookup and Today's reads);
   - the Homework → Online quizzes list;
   - opening one quiz as the pupil.

   It must only read; it must not insert or change anything.
2. For each screen, list every request in order, with its time, and mark which ones wait for another (one after another) and which could run together.
3. Put the numbers in the brief's results section (below) before changing code, so we can compare.

### Part B. Database rules (write the migration file only; Claude applies it)

1. Make `people` reads cheap for staff and families. Follow the speed guide: a `SECURITY DEFINER` helper that returns the person ids the caller may read, evaluated once per query (for example, `id IN (SELECT public.my_readable_person_ids())`), instead of per-row subqueries. Who can read whom must stay **exactly** the same.
2. Same idea for `teaching_allocations` and `timetable_entries`: decide the caller's schools or timetables once per query, not per row.
3. Add a proof file `supabase/tests/teacher_reads_speed.sql`, in the style of `supabase/tests/pupil_attempts_and_bell_speed.sql`:
   - **access is identical before and after:** compare row counts per role (principal, teacher, parent, pupil, bursar);
   - **timings** with `explain analyze`.
4. Name the migration `supabase/migrations/20261021000005_teacher_reads_speed.sql`. **Do not apply it** to any database. Claude rehearses it rolled back, applies it, and runs the proof on the test database.

### Part C. App: fewer round trips

1. Teacher sign-in: the role and identity lookups must not wait on each other where they can run together. Reuse the pupil fixes in `src/lib/authContext.tsx` (`resolveIdentity`, the events in `src/lib/authEvents.ts`); never await Supabase calls inside `onAuthStateChange`.
2. Teacher Today (`src/modules/teacher/teacherService.ts`, `getTeacherToday`): run independent reads together (`Promise.all`); look up the staff record once and pass it on.
3. Homework → Online quizzes (`quizService.listTeacherQuizzes`): one round of reads, not several in a row.
4. Pupil opening a quiz (`useQuizAttempt`, `get_learner_quiz_attempt`, `start_learning_quiz_attempt`): find what makes it 6–7 s now (Part A tells you) and fix it.
5. Start loading the teacher's Today data as soon as the role is known (the pupil does this with `ROLE_KNOWN_EVENT`), so the screen is ready when it opens.

## Rules (from AGENTS.md; reviews check these)

- No mock or fallback data in services; fail closed on errors.
- Access stays server-side; speed must never widen who can read what.
- Archive, never delete.
- Plain words in anything a user sees.
- `npm run verify:all` must pass. Two tests can fail on `main` when no `.env.local` is present (report-card-exams, teacher-category-menu); say so if you see them.
- Do not push, do not apply migrations, do not change the live database. Commit on `perf/teacher-speed` and tell Claude.

## Done means

- Teacher: sign-in to a usable Today in **under 2 s** on the test database from Uganda (measured with the script, not guessed).
- Homework → Online quizzes opens in **under 1.5 s**.
- Pupil: a quiz opens in **under 2 s**.
- The proof file shows access unchanged for every role, and the slow tables above are each under 10 ms.
- Results (before and after) written below.

## Results

Measured **before runtime changes** on 21 October, from this Mac using a production bundle, desktop teacher and phone-sized pupil browser, three fresh browser contexts per account. `.env` is the test database, explicitly confirmed by the owner; only URL + anon key are used, with real test-account sign-ins. No service-role access, data writes, migration application, or artificial latency. These are local network measurements, not a claim about the network route/location of an actual school phone.

| Journey | Before samples (ms) | Before median | After median |
|---|---|---:|---:|
| Teacher sign-in → usable Today | 3361, 3369, 3351 | 3,361 ms | 2,357 ms |
| Homework → Online quizzes | 3209, 2707, 3159 | 3,159 ms | 1,684 ms |
| Pupil opening an existing quiz attempt | 1876, 1361, 1350 | 1,361 ms | 888 ms |

**Baseline is diagnostic, not a clean pass:** all three teacher quiz-list visits returned HTTP 400 for `online_offerings.instructor_employee_id` (absent from the schema), which the service silently ignored. All three requested journeys were timed. Pupil measurements open an **existing attempt**: starting a new attempt would write data and is blocked. Today is usable when the real greeting and clock-in control appear; secondary homework summaries may still be loading.

Request chains confirmed by source and browser trace:

- Today: password sign-in → role RPC → email/person lookup → employment lookup → four independent day reads → enrolment counts → register-session read. Teaching-level menu resolution separately repeats auth/user → person → employment → teaching level. Identity and role resolution can overlap; the day reads already overlap, but counts and register sessions can overlap too.
- Online quizzes: auth/user → person → employment → allocations + offerings → quizzes with nested summaries. The quiz list is independent of the allocation/offering reads and can start alongside them once the employee is known. The paper-homework read also starts when opening Homework.
- Pupil quiz: pupil identity (usually home-cached on the phone) → attempt RPC + quiz header in parallel → quiz items after the header. Items can start alongside the header. No 6–7 s existing-attempt regression reproduced in these samples (1.35–1.88 s); first-attempt creation is outside read-only measurement.

Part B is **file-only and unverified on PostgreSQL** until the owner rehearses/applies it; all before/after browser measurements here use the same existing database policies. Full per-request traces are saved under `docs/verification/teacher-speed/` (filters/tokens/bodies omitted); ignored raw captures stay in `.local-archive/teacher-speed/`.


### After Part C (database unchanged)

Three fresh-context samples, using the same test database and production-build method:

| Journey | After samples (ms) | Target | Result |
|---|---|---|---|
| Teacher sign-in → usable Today | 5945, 2337, 2357 | <2,000 ms | Still above target |
| Homework → Online quizzes | 1214, 1684, 1692 | <1,500 ms | Still above target |
| Pupil opening an existing quiz attempt | 888, 1373, 853 | <2,000 ms | Median meets target |

The teacher Today median improved about **30%**, quizzes **47%**, and pupil opening **35%**. These do **not** close the two teacher timing targets. The first after sample took 5.945 s to Today; cold sign-in/role/network latency remains variable. Do not omit that sample or describe the medians as a guarantee for school phones.

The completed after run reports **zero observed API errors, console errors or page errors**, including background reads settled outside the timed interval (bounded 5 s). These are **read-only usability/performance measurements (SMOKE_ONLY for persistence)**, not proof of writes, full-school readiness or first-attempt creation. Baseline traces include the known HTTP 400. The initial diagnostic after run (2.848 s / 1.647 s / 0.846 s medians) was replaced by the final run after adding the background-error check; the app code did not change between those runs.

Implemented:

- Own staff identity starts alongside the server role RPC, from an authenticated joined read, and is reused by Today, the teaching-level menu and quiz listing. School selection still comes only from `resolve_my_app_roles`. The auth callback stays synchronous; actual Supabase work runs afterwards.
- `ROLE_KNOWN_EVENT` now includes the server school. Teachers preload Today at that point; prefetch and the page share the same in-flight read. Account changes, logout and existing attendance/clock-in mutations clear it. Late results cannot repopulate the cache after clearing.
- Today's four independent reads remain parallel. Enrolment counts and the batched register read now overlap, retaining exact class/stream/date/school filters and historical enrolment windows. Duplicate register rows still fail closed.
- Teacher quizzes, allocations and the **real** online assignment/session relationships load together. The obsolete instructor column request is removed; context errors now throw. Class/subject pair filtering remains, and the server's existing RLS remains authoritative.
- The learner quiz header and safe question fields load together with the already-parallel attempt RPC. Answer keys are still excluded. The hook's start/resume, hand-in, retake, saved-answer and release rules are unchanged.

### Owner rehearsal / remaining proof

`supabase/tests/teacher_reads_speed.sql` must be run with psql against a **pre-05** test database by the owner; it includes migration 05 inside BEGIN/ROLLBACK. It requires all six seed roles, compares exact visible IDs on people, allocations, timetable entries and timetable headers, compares allocation-write school sets, denies anonymous execution of the new helpers, and prints before/after EXPLAIN ANALYZE plans. Missing actors/data or changed IDs raise an exception. It neither creates school data nor commits the migration.

The implementing agent **has not run that proof, applied any migration, or used a database password/service-role key**. Unchanged role access and the <10 ms database-table targets remain **unproven until that rehearsal succeeds**. After the owner applies the migration, rerun the browser script to assess the <2 s Today and <1.5 s Homework targets. SQL plans will show whether there is further DB cost to address; do not assume a network/authentication delay disappears with this migration.

Validation and commit details will be recorded in the accompanying verification record.

## Part 2 (added 21 October 2026, from an outside review of the request traces)

Migrations `05` and `06` are already applied and proven; do not push or apply migrations. Branch from `feat/phone-app-step1`: `perf/teacher-speed-2`. Same limits as above (`.env` VITE_ keys only, read-only measuring, `verify:all` must pass, commit but do not push).

1. **Teacher Today waits twice, then loads five more.** In `teacherService.getTeacherToday`, batch 2 (`student_enrolments`, `student_attendance_sessions`) waits for batch 1 (`class_teachers`, `timetable_entries`, `teacher_attendance`, `lessons`). Fetch the registers by school and date in batch 1, or use one read-only "teacher today" database call (migration file only; Claude applies it). The five reads fired after Today shows (`assignments`, a second `timetable_entries`, `student_submissions`, `learning_submissions`, a second `lessons` for unrecorded lessons) should share data already loaded or run in one batch.
2. **School details fetched twice at sign-in.** `GET /schools?select=id,name,code,settings,logo_url` comes from both `useVerifiedSchool` and the branding loader; share one request (one in-flight promise, cleared at sign-out).
3. **Quiz fetched twice when a pupil opens it.** Pass the quiz row already loaded into `getQuizWithQuestions` instead of reading `learning_quizzes` again.
4. Leave the early staff-record lookup at sign-in as it is (it now costs about 2 ms for pupils and parents).

Done means: teacher sign-in to a usable Today under 2 s (median of three runs with `scripts/measure-teacher-speed.mjs`); no duplicate requests in the traces for sign-in and opening a quiz. Write before/after numbers here.


### Part 2 Results

Baseline recorded before app changes on `perf/teacher-speed-2`, based on `27121cb`. Three fresh-context production-build samples, same test database, `.env` URL/anon key and real teacher/pupil sessions only. The owner reports 05/06 already applied; no database changes were made by this task. Background Today reads and pupil-home reads settle outside timed intervals, so traces attribute sign-in/background work correctly. Part 1 evidence is retained separately.

| Journey | Before samples (ms) | Before median | After median |
|---|---|---:|---:|
| Teacher sign-in → usable Today | 4913, 5899, 2354 | 4,913 ms | 3,355 ms |
| Homework → Online quizzes | 1274, 2675, 1681 | 1,681 ms | 1,673 ms |
| Pupil opening an existing attempt | 864, 868, 871 | 868 ms | 853 ms |

Baseline is **diagnostic**: sample 1 had an HTTP 401 on the existing early staff-record preload; the subsequent page lookup succeeded and Today rendered. Samples 2 and 3 had no observed API errors. All errors are retained, not treated as passes. The early staff-record lookup remains outside Part 2's changes, as requested.

Per-request trace: `docs/verification/teacher-speed/part2/before.md`. Raw diagnostic capture is ignored in `.local-archive/teacher-speed/part2/before.json`. The pupil benchmark opens an existing attempt; first-attempt creation remains blocked as a write.


#### Part 2 after measurements and remaining limit

| Journey | After samples (ms) | Median | Target |
|---|---|---:|---|
| Teacher sign-in → usable Today | 3888, 3355, 3351 | 3,355 ms | **Still above 2,000 ms** |
| Homework → Online quizzes | 1677, 1669, 1673 | 1,673 ms | Still above the original 1,500 ms target |
| Pupil opening an existing attempt | 853, 858, 847 | 853 ms | Below 2,000 ms |

The final fixed three-sample run completed with **zero observed HTTP/API, console or page errors**. Today has 13 requests in every after sample, versus 19 in normal baseline samples (20 in the baseline sample with a failed staff preload and retry). School identity, timetable entries and lesson records each load once; the homework summary embeds roster/uploads/names in its assignment read. Pupil opening has 3 requests instead of 4: attempt RPC + safe questions in parallel, then the scored review RPC; no second quiz-header read. A fresh/expired/deep link still reads its header when needed.

Today median is lower in this comparison, but **Part 2's under-two-second completion criterion is not met**. Quizzes and pupil timings are close to baseline; these small differences are not evidence of a substantial speed improvement. Do not describe the whole task as performance-closed. Remaining Today work includes password login → staff/role resolution → the day batch → dependent enrolment counts; individual HTTP durations vary, and these traces cannot separate database execution time from transport delay. The early staff lookup was intentionally left unchanged.

Three earlier after attempts did not complete: pupil authentication stalled, Today exceeded its 15-second wait, and safe quiz questions stalled. Their traces are retained in `docs/verification/teacher-speed/part2/after-incomplete-*.md`, not erased or included as successful samples. The harness now retains individual journey failures and continues the fixed sample set without retries; its page wait is bounded at 30 seconds. The start/end definitions are unchanged and all baseline completed journeys fit the earlier 15-second bound. This is a diagnostic comparison, not a school-network guarantee.

No database changes or migration files were needed. `npm run verify:all` passed: **1,423 passed, 26 existing skips**; typecheck and all static trust checks passed. The production benchmark built successfully; existing phone-chunk/large-chunk warnings remain. The final measurement run and both trace sets are read-only (**SMOKE_ONLY for persistence**).

See [Part 2 handoff](../verification/teacher-speed/part2/2026-10-21-handoff.md), [before requests](../verification/teacher-speed/part2/before.md), and [after requests](../verification/teacher-speed/part2/after.md). Work is committed locally on `perf/teacher-speed-2`; no push.
