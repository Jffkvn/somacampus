# Teacher-first pilot — safe stop and continuation checkpoint

## Update — 14 October 2026 (owner-reviewed, committed on this branch)

Completed after the safe stop, with the owner reviewing each step in the running app:

- The two interrupted patches were finished (parent child-switch bug fixed; uploaded-work review kept). Gate: `npm run verify:all` 1,204 passed / 26 skipped; build passes.
- Teacher menu reorganised (Today, Teaching, Term Planning, School Life, Students, Marks & Reports, Communication, My HR). Online lessons and Online Centre are hidden from the menu by one switch (`SHOW_ONLINE_IN_MENU` in `src/config/navigation.ts`); routes are unchanged. Replace it with a per-school setting before onboarding an online school.
- Teacher category at hire (`employees.teaching_level`: kindergarten | primary). Kindergarten teachers get a short menu (Today, Worksheets, Calendar, Announcements, Messages, My HR). Menu only, not an access rule.
- Term plans (Schemes of Work): teacher drafts for own class/subject and real term; no invented starter unit; leadership approves or returns with a note (server-enforced); handwritten plan photos/PDF attach (`term-plans` bucket).
- Resource library clean-up: teacher asks to remove with a reason; leadership removes (archived, never deleted).
- Worksheets: guided form for Years 1–6 (class, topic, optional learning goal, number of questions and of pictures, kinds of question, note, title, answer guide). Built-in maths diagrams drawn by the system (number line, clock, shapes, fraction bar, bar chart, ten-frame, ruler), simple counting pictures, and teacher-uploaded pictures (`teaching-files` bucket). Edit on the sheet per question (edit, redo with AI, move, remove, add) and for the whole sheet (answer lines ±1, spacing, text size). Print, and Download PDF (A4, breaks between questions). Kindergarten: no AI; upload or write own.
- AI provider: OpenAI `gpt-6-luna` (reasoning low, `max_completion_tokens`), configured by the owner in Supabase secrets. Twelve real runs on the test class: all answer guides correct; about 1 in 11 drafts rejected for format and retried successfully.
- Demo data added with owner approval: class "Year 2 Test" with Sarah Namukasa as Mathematics teacher (and Mathematics as her official subject). One test picture (pencils) in the demo school's `teaching-files` store.

Migrations applied live with `supabase db push` and verified with rolled-back proofs in `supabase/tests/`: `20261013000007`–`20261013000009`, `20261014000001`, `20261014000002` (live catalog: 148 versions).

## Update — 15 October 2026

- Per-school switches replace `SHOW_ONLINE_IN_MENU`: `schools.settings.teachesOnline` and `homeworkUploads`, both off by default. Changed only by the school's principal or admin (`set_school_feature`), from the "School features" card on the School Cockpit and on School Setup.
- Homework photo hand-in is switched off for the pilot: the button is hidden and the database refuses new hand-ins (`trg_homework_upload_enabled`). Quizzes do not use this table and are unaffected.
- Quick pupil note: "Add a note" on a pupil's page (subject or general, plain kind of note, share with parents or staff only).
- Fixed a pre-existing gap: pupil notes could be written or edited by a teacher of any school. Now only the signed-in teacher, at their own school, for pupils enrolled there; notes cannot be deleted.

Migrations `20261014000003`, `20261014000004` applied live and proven by `supabase/tests/school_features_and_pupil_notes.sql`. Gate: 1,212 passed / 26 skipped.

- "Read my plan": on a draft term plan, the author (or leadership) presses Read my plan; up to 4 photo pages are reduced in the browser and read by the AI (`read_term_plan` in `ai-teaching-assistant`), which copies units only as written and marks unreadable words [?]. The teacher checks and edits every row; nothing is saved until Save. "Type the units" uses the same form without AI. PDFs are not read yet.
- Fixed a pre-existing gap: any teacher of the school could add or change units on any term plan, including approved ones. Units now follow the plan's author while draft, or leadership; units are added through `add_term_plan_units` and cannot be deleted.
- Twinkl licence check (terms read 15 October 2026): Twinkl's standard terms forbid sharing its materials on any digital platform (14.2), hosting downloads on any networked system (19.1.18) and giving them to AI services (14.4) without written permission. Uploading a worksheet now needs the teacher to confirm they made it or have written permission; paid-site sheets are printed from the website instead. Recorded as the `sharing-rights-confirmed` tag.

Migration `20261015000001` applied live and proven by `supabase/tests/term_plan_units.sql`. AI function redeployed. Gate: 1,226 passed / 26 skipped.

- Read my plan, owner review: up to 8 photo pages (read 4 at a time), copied word for word; the AI lists questions about anything unclear; the teacher must tick that they checked every unit line by line before saving.

- Official Cambridge Primary English 0058 (framework version 2.0, September 2020) loaded live: 581 authoritative goals, Stages 1–6, with the official sub-strands; the school's English subject is linked to it. The owner asked to remove the demonstration English goals, so they were removed from the database and the demo pack. Loaded with `scripts/load-cambridge-english-0058.py` from the school's own PDF; Cambridge text is not stored in the repository (registered centres may copy it for internal use only). Each school will have its own Supabase project.

Still open: push/merge to GitHub `main`; owner decision on "Check my plan" (Cambridge-grounded suggestions; English 0058 loaded; Mathematics 0096 and Science 0097 still needed); a real "Read my plan" run on a teacher's handwritten plan photo.
