# School onboarding checklist

What to collect from a school, and what we set up, before teachers start using SomaCampus.
Written 18 October 2026 for the first Cambridge KG–Y6 school. A spreadsheet per list works best (one row per person, class or lesson).

## 1. From the school: about the school

- [ ] School name, short code (e.g. GCC), logo file, address, phone, email
- [ ] Who will be the **principal / director** and who the **administrator** on SomaCampus (they create everyone else's sign-in)
- [ ] Curriculum: Cambridge, Uganda or both, and which subjects follow an official framework
- [ ] The school's own copies of the official framework PDFs (Cambridge English 0058, Maths 0096, Science 0097 so far). We load them from the school's copies; we do not supply them
- [ ] Does the school teach any classes online? Do pupils hand in homework as photos? (both are switches, off by default)
- [ ] Signed agreement on pupil and staff data (Uganda Data Protection and Privacy Act, 2019): what we hold, who can see it, how long we keep it

## 2. From the school: the year

- [ ] Academic year start and end dates
- [ ] Each term's start and end dates, and which term is current
- [ ] Known holidays, closures, exam weeks and school events

## 3. From the school: classes and subjects

- [ ] Every class, with its level (e.g. KG 1, Year 4 / Stage 4) and any streams (e.g. Stage 5 Blue)
- [ ] The **class teacher** of each class (they take the morning register)
- [ ] The subjects taught at each level

## 4. From the school: staff (one row each)

- [ ] Full name, phone
- [ ] **Email**: their username for signing in. No email is sent; it can be any address they recognise, but each person needs a different one
- [ ] Role on SomaCampus: Teacher, Principal / Director, Administrator, or Finance / Bursar
- [ ] For teachers: Kindergarten or Primary; the subjects they are appointed to teach; the classes and subjects they actually teach this term
- [ ] Optional: employee number, start date, contract type, qualification

## 5. From the school: timetable

- [ ] Bell times: the start and end of each lesson and break
- [ ] For each class, the week's lessons: day, time, subject, teacher, room
- [ ] Check every timetabled lesson's teacher is also assigned that class and subject in section 4 (if not, the lesson will not appear on the teacher's homework and planning lists)

## 6. From the school: pupils and parents (only if parents or pupils use SomaCampus in the pilot)

- [ ] Each pupil: full name, date of birth, gender, class and stream, admission number, admission date
- [ ] Each parent or guardian: name, phone, email, relationship, which children
- [ ] Parent permission for pupil data, if the school asks for it

## 7. Our side: set up the school's own system

- [ ] New Supabase project for the school (each school has its own), on a paid plan:
  - **Region: Europe** (for example West EU, Ireland), the closest Supabase offers to Uganda. It cannot be changed later.
  - **Size: Micro or larger**, not the free plan's Nano (slower under load; the development project's memory was at 64% on 20 October 2026). Micro is about US$10 a month; a larger school, or slow pages in Supabase Reports, means Small.
  - **Backups on.** The free plan has none. Paid plans keep daily backups for 7 days; also keep the school's own copy elsewhere (see the backups line below).
- [ ] Apply all database migrations; deploy the `ai-teaching-assistant` and `staff-accounts` server functions
- [ ] Run the speed proofs in `supabase/tests/` (`parent_reads_speed.sql`, `quiz_reads_speed.sql`, `pupil_attempts_and_bell_speed.sql`) against the school's project, and sign in once as a pupil and a parent on a phone to check pages open quickly. See [Database speed](architecture/database-speed.md).
- [ ] AI keys as Supabase secrets: a long-lived OpenAI key **with a monthly spending limit** (not a test key)
- [ ] Supabase Authentication: turn off "Allow new users to sign up"
- [ ] Vercel: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the school's project (Config, Production and Preview), then redeploy. Optional: the school's own web address
- [ ] Load the school, term, classes, subjects, staff and timetable from sections 1–5
- [ ] Load the official frameworks from the school's PDFs (`scripts/load-cambridge-framework.py`)
- [ ] Create the principal's and administrator's sign-ins
- [ ] Daily backups to a second place, and an alert if the site goes down
- [ ] Sign in as the principal: the **School set-up** card shows nothing missing; the **AI for teachers** card says it is working

## 8. Launch day at the school

- [ ] The administrator or principal creates each teacher's sign-in (staff record → Create sign-in) and prints the login slips
- [ ] Each teacher signs in on their own phone and chooses their own password
- [ ] A short session: Today page, recording a lesson (typed, voice, or a photo of notes), term plan and "Check my plan"
- [ ] Check the school's internet and that teachers' phones open the site
- [ ] Agree who teachers ask when something does not work, and how to reach us
