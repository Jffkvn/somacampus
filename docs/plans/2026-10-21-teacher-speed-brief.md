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

_Codex: fill in before (Part A) and after._
