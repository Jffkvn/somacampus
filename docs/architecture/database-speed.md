# Database speed: what we learned, and how to check a school

Written 20 October 2026, after the owner tested the phone app on an iPhone in Uganda and found the pupil account slow. Read this before setting up a new school, and whenever a page feels slow.

## Where the time goes

A page waits for three things:

1. **The trip to the database.** From Uganda to the development project in Ireland (Supabase `eu-west-1`), every request takes about **0.43 s** before any work starts. The phone reaches Cloudflare in Entebbe in about 12 ms; the rest is the distance to Ireland. Europe is the closest region Supabase offers, so this floor stays. The app's job is to make **few requests one after another**.
2. **The work inside the database.** Normally 1–30 ms per read. If one read takes 100 ms or more, an access rule is usually doing too much (see below).
3. **The database's size.** The development project is on the free plan's **Nano** size (shared, small memory; memory was at 64% on 20 October). It is fine for testing but answers more slowly under load.

## The lesson from 20 October: access rules that look up people's records

Every table has access rules (row-level security) that decide who may see each row. Some rules asked "is this yours?" like this:

```sql
student_id IN (SELECT s.id FROM students s JOIN people p ON p.id = s.person_id
               WHERE p.auth_user_id = auth.uid())
```

That inner lookup reads `people`, which has its **own** access rules, so the database re-checks those rules **for every person in the school**. With 63 pupils that cost about 2.6 ms each:

| Read (as a demo pupil) | Before | After |
|---|---|---|
| Their quiz attempts | 153 ms | 1.8 ms |
| Their bell notices | 342 ms | 2.5 ms |

The cost grows with the school: a school of 500 pupils would wait seconds. The fix keeps exactly the same access, but asks the question through a **SECURITY DEFINER helper** that reads the records directly, once per query:

```sql
student_id IN (SELECT public.my_own_student_ids())
```

**Rule for new access rules:** never look up `people`, `students`, `employees` or another protected table directly inside a rule. Use a helper:

| Helper | Gives |
|---|---|
| `my_person_ids()` | every person record of the signed-in user |
| `my_employee_ids()` | every staff record of the signed-in user |
| `my_own_student_ids()` | the signed-in user's own pupil records |
| `my_child_student_ids()` | a parent's children |
| `my_student_ids()` | own pupil records **and** a parent's children (array) |
| `my_staff_notification_event_ids()` | notices at schools where the user is staff |

A rule that calls a function **for each row** (for example `some_check(school_id)`) can also be slow. Prefer `column IN (SELECT helper())`, which is worked out once.

Speed migrations so far: `20261019000002` (parent quiz reads), `20261019000004` (parent reads), `20261019000005` (quiz reads), `20261019000009` (every identity, still fast), `20261020000001` (pupil attempts and bell).

## The three rules (21 October 2026)

What made the teacher account fast (sign-in 3.4 s → 2.4 s, quizzes list 3.2 s → 1.7 s; names 612 ms → 8 ms), now applied across:

1. **Decide access once per query, not once per row.** A check like `is_school_staff_role(school_id, roles)` in a rule runs for every row. Write `school_id IN (SELECT private.my_role_school_ids(roles))` instead: a `SECURITY DEFINER` helper that answers only about the signed-in person, evaluated once. Migration `20261021000006` did this for 71 rules on 52 tables. Helpers that only rules use live in the `private` schema, which the API does not expose.
2. **Send requests together.** Each trip Uganda–Ireland costs about 0.43 s. Independent reads go in one `Promise.all`, never one after another.
3. **Look up once, start early.** Identity (role, staff record) is looked up once and shared; the next screen starts loading when the role is known; every such cache is tied to the user and cleared at sign-out.

**Safety rule for every speed change:** a proof file that fingerprints every row each test role (principal, admin, teacher, parent, pupil, bursar) can see, before and after, and fails on any difference. Examples: `supabase/tests/teacher_reads_speed.sql`, `supabase/tests/role_school_checks_once.sql`. Helpers must be `SECURITY DEFINER`, `SET search_path`, and revoked from `PUBLIC, anon`.

**Still to do:** rules that check a row by its own id (`can_read_pupil_attendance_record(id)`, `can_read_class_register_session(...)`, `is_my_notification_event(id)`) and family rules with per-row subqueries. The full list is `docs/verification/rls-audit/2026-10-21-per-row-rules.csv`.

### Checklist for every new page or access rule
- No function call or subquery on another protected table per row in a new rule; use a once-per-query helper.
- Index every column a rule filters on.
- No two requests in a row that could run together.
- A before/after proof file for any rule change.

## How to measure, as a real user, without changing anything

From the project folder, with the Supabase command-line tool linked to the school's project:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<the user''s auth id>","role":"authenticated"}', true);
explain (analyze, costs off, summary on)
  select id, state from learning_quiz_attempts where student_id = '<their pupil id>';
rollback;
```

Save it as a file and run `supabase db query --linked -f that-file.sql`. Look at **Execution Time**. Anything over about 50 ms for a pupil's or parent's own data needs a look. A plan that shows `SubPlan … loops=63` (one loop per pupil) is the pattern above.

To time the whole page as the user sees it, open the app in a browser signed in as that user and read each request's time with `performance.getEntriesByType('resource')`. That is how the 5.2 s pupil sign-in was broken down on 20 October.

Before changing a rule, **rehearse**: run the migration inside `begin; … rollback;`, compare exactly which rows each role sees before and after (a pupil, a classmate, a parent, a teacher, the head), then apply it with `supabase db push` and check the same counts live.

The rolled-back proofs live in `supabase/tests/`: `parent_reads_speed.sql`, `quiz_reads_speed.sql` and `pupil_attempts_and_bell_speed.sql`. Run them against each school's project after its migrations.

## What the app already does to save trips

- Requests that do not depend on each other go together (a pupil's quizzes, attempts and marks; a quiz's attempt and questions).
- At sign-in, a pupil's record and quizzes start loading while the role is being checked.
- "Who is signed in" is read from the phone, not asked of the server again.
- Lists do not download what only one screen needs (saved quiz answers).
- Phone screens are downloaded quietly in advance; results are kept for a minute when moving between tabs.

## For each new school

See the database section of the [onboarding checklist](../SCHOOL-ONBOARDING-CHECKLIST.md): **Europe** region, **Micro** size or larger, backups on, all migrations, then the speed proofs above.
