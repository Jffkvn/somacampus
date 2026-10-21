# Teacher set-up: who can teach what, and who teaches what

Status: plan, agreed in discussion with the owner on 20 October 2026. No code yet.
Comes before phone-app step 4, because the teacher's phone screens (register, lesson notes, homework, quizzes) all depend on it.

## Why

The owner tried to test a quiz end to end (teacher Sarah sets a quiz, pupil Amari in Stage 5 Blue answers it) and could not:
- Making Sarah class teacher of Stage 5 failed with a programmer's error. She already was the class teacher of the Blue stream, but the class card said "No Class Teacher" because it only looks for a whole-class teacher.
- Adding a subject to her profile offered only Global Perspectives. The school has four subjects and she already had the other three; the dialog did not say so. A profile subject cannot say which years.
- Being class teacher does not let a teacher set work. A quiz needs a "teaching allocation" (teacher, class, stream, subject), and those can only be made inside the timetable builder. Sarah had none for Stage 5.
- A second, older "who teaches what" list (`subject_teachers`) said other teachers teach Stage 5 Blue.
- The test school's classes are a mix of names left from earlier tests (Stage 5, Primary 2, Year 2 Test, ...).

## How it should work (owner, 20 October 2026)

### 1. At hiring: what a teacher *can* teach (the profile)

Each subject is ticked **year by year**, not as a range:

| Sarah Namukasa | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 | Year 6 |
|---|---|---|---|---|---|---|
| Mathematics | ✓ | ✓ | ✓ | | | |
| English | ✓ | ✓ | ✓ | | | |
| Science | ✓ | ✓ | | | | |

- Filled in when the teacher is hired, changed later by the office. Changes are kept as history (archive, never delete).
- KG classes appear as their own columns (see Class names below).

### 2. The principal or admin assigns: what a teacher *does* teach this year

These are decided by the school before the timetable (often in a staff meeting), then entered first. The timetable builder comes after and only places the lessons.

Where it is entered, following the school's own structure:
- **Classes** lists the years (KG 1 … Year 6). Open **Year 5**: it shows its streams (for example Blue and Green), each with its class teacher and number of pupils.
- Open **Year 5 Blue**: the stream page shows
  - the class teacher;
  - the pupils (count and list);
  - every subject of that year, with the teacher teaching it in this stream, or "No teacher yet".
- The class teacher and the subject teachers are chosen and changed **on this stream page**. A class with no streams shows the same page straight away.

On the stream page:
- **Class teacher:** one per stream (or one for the class when it has no streams). The Year 5 card shows them; no more "No Class Teacher" when a stream has one.
- **Subject teachers:** each subject of that stream gets a teacher. The list only offers teachers whose profile has that subject ticked for that year.
- **Flexible for lower years:** one teacher can be ticked on every subject of Year 1 Blue. The system still records each subject separately, so reports, marks and quizzes stay per subject.
- Problems are caught before saving, in plain words: "Sarah is already class teacher of Year 5 Blue", "James's profile does not include Year 2 Mathematics".
- **Mid-year changes:** a teacher leaves or swaps; the principal picks the new teacher and the date it starts. The old assignment is closed on that date and kept as history.

**The teacher's profile** (Administration → Staff → click the name) shows:
- **Class teacher of:** for example "Year 5 Blue". Shown only when the teacher is one; nothing is said when they are not.
- In the staff list, class teachers have a small class-teacher badge next to their name (with the stream on hover or tap, for example "Class teacher, Year 5 Blue"), so they are easy to spot.
- **Teaches:** each subject with its classes and streams, for example "Mathematics: Year 2 Blue, Year 3 Blue, Year 3 Green".
- **Can teach:** the year-by-year ticks from hiring.
Each class and stream is a link to its stream page, where changes are made, so the same thing is never edited in two places.

This becomes the **one official list** of who teaches what (`teaching_allocations`, which already has class, stream, subject, teacher and dates). The timetable builder **reads** it instead of being the only place to make it: it only asks how many lessons a week each subject gets, and places them. If a subject in a stream has no teacher yet, the builder says so and links to the stream page. The older `subject_teachers` list keeps being filled from it automatically and is never edited by hand.

### 3. The teacher works only within that

- Homework, quizzes, marks, lesson notes and the register show only the teacher's assigned classes, streams and subjects.
- The database enforces the same rule (it already does for quizzes), so hiding things on screen is never the only guard.
- Class teacher alone gives the register, pupil records and reports for that stream. Setting work in a subject needs that subject assigned, which the "flexible" rule above makes one tick for a teacher who teaches everything.

## Class names (Cambridge)

Cambridge's own pathway: Early Years 1 (age 3–4), Early Years 2 (age 4–5), an optional Early Years 3 (age 5–6), then Cambridge Primary Stages 1–6. Schools choose either EY3 or Primary Stage 1 for age 5–6.
Sources: [Cambridge year groups and ages](https://help.cambridgeinternational.org/hc/en-gb/articles/15392009487889-What-are-the-year-groups-and-age-ranges-for-the-Cambridge-Early-Years-programme), [routes from Early Years to Primary](https://help.cambridgeinternational.org/hc/en-gb/articles/15392105863697-What-are-the-routes-from-Cambridge-Early-Years-to-Cambridge-Primary).

For the test school:

| Name shown | Cambridge level | Age |
|---|---|---|
| KG 1 | Early Years 1 | 3–4 |
| KG 2 | Early Years 2 | 4–5 |
| Year 1 | Primary Stage 1 | 5–6 |
| Year 2 – Year 6 | Primary Stages 2–6 | 6–11 |

Each class keeps its school name ("Year 5") and its Cambridge level ("Stage 5"), so curriculum objectives still match.

## A test school that looks like a real one

Rebuild Grace's Cambridge Centre test data so it behaves like a school in the market:
- Classes KG 1, KG 2, Year 1 to Year 6. Most have one stream; two years have two streams (Blue, Green) so both cases are tested.
- One of each Cambridge subject, no duplicates.
- Teachers with real profiles: a KG teacher; a lower-primary teacher who teaches everything in Year 1 Blue; Sarah, Maths and English for Years 1–3; an upper-primary Maths specialist; a Science specialist. A principal and an office admin.
- A few pupils per class with parent sign-ins. Amari moves to Year 5 Blue, keeping the same parent account.
- Old test classes and records are archived, not deleted.
- The RAO School demo's records are taken out of this test database, so this database holds SomaCampus only. The demo keeps its own branch and gets its own database if it is shown again.

## Database changes (small, added only)

- Profile years: a list of years ticked under each profile subject.
- Checks: an assignment must match the teacher's profile; one class teacher per stream at a time; plain-word error messages.
- Assignments made from the class page are saved straight away as approved by the principal or admin who made them (no draft step there; the timetable builder keeps its own drafts).
- Each change applied to the live test database and checked there before it counts as done.

## Order of work

1. Clean test school (classes, subjects, teachers, pupils), RAO records removed from the test database.
   **Done 20 October 2026** with [the clean-up script](../../scripts/test-school/clean-grace-cambridge-centre.sql) and migration `20261020000003_class_archive.sql` (classes can be archived; class lists skip them), both applied to the test database and checked there. Classes were renamed, not replaced, so pupils, quizzes and marks kept their history. Every stream now has a class teacher and every primary subject a teacher. The RAO records are still in the test database, waiting for the owner's go-ahead (they only show inside RAO School, never in Grace's).
2. Teacher profile: subjects ticked year by year.
   **Done 21 October 2026.** Migration `20261021000001_teacher_subject_years.sql`, applied to the test database and checked there (`supabase/tests/teacher_subject_years.sql`, 9 checks). The profile's "Subjects & years" tab shows a grid (subjects down the side, KG 1 … Year 6 across); the office taps Change, ticks, and saves. Hiring has the same grid and saves the ticks in the same step as the hire. A year the teacher teaches now shows a lock and cannot be removed until the class has another teacher. Ticked subjects are the teacher's official subjects; the old single-subject "Appoint Subject" dialog is gone. Existing teaching became each teacher's first ticks.
3. Classes → year → stream page: class teacher, pupils, subjects and their teachers; the teacher's profile shows what they are class teacher of and what they teach.
   **Done 21 October 2026.** Migration `20261021000002_class_and_subject_teachers.sql`, applied to the test database and checked there (`supabase/tests/class_and_subject_teachers.sql`, 9 checks). Classes lists the years in school order; a year shows its streams; a stream page shows the class teacher (Change), every subject with its teacher (chosen from a list of teachers whose profile ticks that year, saved at once), and the pupils with today's register and Move. A class without streams shows the same page straight away. The database refuses, in plain words: a second class-teacher job, a teacher whose profile lacks the year, and choices by anyone but the principal or office. Every approved teaching assignment, including the timetable builder's, must match the profile. The profile's "This year" card and header badge show what the teacher looks after and teaches, each class a link to its stream; the staff list marks class teachers with a small badge. A stream-subject pair has one live assignment per year, so a change archives the old one with its dates.
4. Teacher forms (quizzes, homework, marks, lesson notes, register) read the one list; the timetable builder reads it too and only places lessons.
   **Done 21 October 2026.** Migrations `20261021000003_teacher_work_follows_assignments.sql` and `20261021000004_my_teaching_and_markable_pupils.sql`, applied to the test database and checked there (`supabase/tests/teacher_work_follows_assignments.sql`, 11 checks; `supabase/tests/my_teaching_and_markable_pupils.sql`, 3 checks). One rule, "I teach this subject in this stream now" (or in every stream, for work set to the whole class), now decides quizzes, homework, lesson records and exam marks; the principal and office keep school-wide rights. The register already followed class and subject teachers. Fixed on the way: a quiz for one stream failed with a database error; homework was allowed for any class in a subject on the teacher's profile; any teacher could set exam sittings and marks for any class. The quiz and homework forms offer only the teacher's classes, subjects and streams ("Whole class" only when they teach every stream); exam sittings offer only the teacher's classes and subjects; pupils of another stream show read-only on the marks sheet. The timetable builder (guided and advanced) reads who teaches what and only sets lessons a week; its own manual and AI teacher-picking were removed. Timetables are built stream by stream, so a school can have years with no streams, one stream or several. Not yet: the advanced builder's slot editor can still swap a slot's teacher among teachers with the subject on their profile.
5. The owner's end-to-end test: Sarah sets a quiz for Year 5 Blue, Amari answers it on the phone, the parent gets the pop-up.
6. Speed check of the teacher's online quizzes page.

Then phone-app step 4.
