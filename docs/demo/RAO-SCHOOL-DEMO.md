# RAO School demo

A 12–15 minute walkthrough of SomaCampus using RAO School, a demo school with 50 pupils (KG 1 to Year 6), 10 teachers, an admin, a director and a principal. Everything shows RAO School's own logo and colours, with "Powered by SomaCampus" at the foot of the menu.

The story to tell is simple: **a teacher records and plans with little effort, the head sees the whole school, and the family stays involved.**

---

## The day before

1. **Wake the database.** Sign in to the Supabase dashboard and open the project. Free projects pause after a week of no use.
2. **Check AI.** Sign in as the principal, open the School Cockpit and scroll to **AI for teachers**. It should say *Working: AI writing and Voice notes*.
3. **Rehearse with the backup quiz untouched.** Ethan can take each quiz once. Leave *Fractions check* alone, and make a new quiz during rehearsal (step 3 below).

## The morning of the demo

Bring the school up to date (registers, lessons and staff clock-ins up to now). It is safe to run more than once, so run it again around midday if the demo is in the afternoon:

```bash
python3 .local-archive/2026-10-13-teacher-first-pilot/db_run.py -f scripts/rao-demo-top-up.sql
```

The script leaves Mr Brian Mugisha's Year 4 Mathematics lessons from the last school day and today unrecorded, so he can record one live.

---

## Sign-ins

Passwords are in `.local-archive/rao-demo/logins.json` on this computer only. Do not put them in slides or chat.

| Who | Role in the demo | Types this to sign in |
|---|---|---|
| Mr Brian Mugisha | Year 4 class teacher, Maths Years 3–5 | brian.mugisha@raoschool.test |
| Mr Joseph Ssemakula | Principal | joseph.ssemakula@raoschool.test |
| Mrs Ruth Namakula | Director | ruth.namakula@raoschool.test |
| Ms Prossy Nalwoga | Admin | prossy.nalwoga@raoschool.test |
| Mrs Janet Kintu | Parent of Ethan (Year 4) and Mia (Year 1) | 0393 100 001 |
| Ethan Kintu | Year 4 pupil | RAO-2026-031 |

Ms Christine Akello (Science, Years 3–6) has no sign-in on purpose, so the admin can create one live.

The phone numbers in this school are made up. **Do not press "Send on WhatsApp"** to any of them.

---

## The walkthrough

### 1. The teacher's day (Brian, 3 minutes)

- Open **Today**. Show the timetable for the day and **Lessons not recorded yet**.
- Record Friday's Year 4 Maths lesson: say what was taught as a voice note, or take a photo of the board. Point out that it took under a minute.
- Say: *"Nothing to type at the end of the day. The head sees this straight away."*

### 2. The term plan (Brian, 2 minutes)

- Open **Term Planning → Schemes of Work → Year 4 Mathematics**. It is approved and linked to Cambridge learning goals.
- Show the units week by week, and the progress note on the first unit.
- Mention that plans can be uploaded as a file, and that **Check my plan** shows any Cambridge goals that are missing.

### 3. A quiz made with AI (Brian, 3 minutes)

- Open **Homework → New homework**, choose **Online quiz** for Year 4 Mathematics.
- Give the topic, for example *"Equivalent fractions, simple ones"*, and let AI draft the questions.
- Read through them, fix anything, tick that you checked them, then set a hand-in date and publish.
- Say: *"The teacher stays in charge: AI drafts, the teacher checks, then pupils get it."*

### 4. The head's view (Joseph, 2 minutes)

- **School Cockpit**: pupils, staff clocked in, attendance, lessons recorded today, and money in versus fees still owed.
- **Lessons**: what each class was taught today, in the teachers' own words.
- **School set-up**: every class and subject has a term plan. One teacher cannot sign in yet, which leads to the next step.

### 5. Adding a teacher (Prossy, 1 minute)

- Open Ms Christine Akello's staff record and click **Create sign-in**. She gets a first password and chooses her own when she signs in.
- Show **Family sign-ins**: printed slips that parents photograph or copy down.

### 6. The parent (Janet, 2 minutes)

- Sign in with the phone number. Ethan and Mia both appear.
- Ethan: the new quiz with **Start it with Ethan**, notes from his teachers (with **Explain simply**), attendance, and the fee statement showing what is paid and what is left.
- Say: *"Parents see their own children only, in the school's colours."*

### 7. The pupil (Ethan, 2 minutes)

- Sign in with the admission number. Ethan sees **Hello, Ethan! You have 2 quizzes to do.**
- Take the quiz made in step 3: one question per page, fractions written one number over the other, big answer buttons.
- At the end he sees his score and each answer with a short, simple reason.

### Close

- Everything shown is the school's own: its name, logo and colours.
- The school starts with teachers and timetables, then adds families when ready.
- Questions about cost, phones and WhatsApp: see `docs/plans/future-pupils-parents-and-notifications.md`.

---

## If something goes wrong

- **A page is slow the first time:** the free database was asleep. Reload once.
- **AI does not answer:** use *Fractions check* (already published) for the parent and pupil steps.
- **Ethan has already taken every quiz:** create another quiz as Brian (step 3); it appears for Ethan at once.
- **Today's numbers on the head's page are 0:** run the morning script again.
