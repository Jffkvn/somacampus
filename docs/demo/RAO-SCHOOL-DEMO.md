# RAO School demo

A 20-minute walkthrough for a **school director and principal**. RAO School is a demo school with 50 pupils (KG 1 to Year 6), 10 teachers, an admin, a director and a principal. Every page shows RAO School's own logo and colours, with "Powered by SomaCampus" at the foot of the menu.

The story to tell: **you see the whole school in one place (money, staff, pupils and teaching), decisions come to you, and teachers and families take part without extra work.**

Lead with what the director cares about (money and staff), then show that teaching and families sit underneath it.

---

## The day before

1. **Wake the database.** Sign in to the Supabase dashboard and open the project. Free projects pause after a week of no use.
2. **Check AI.** As the principal, open the School Cockpit and scroll to **AI for teachers**. It should say *Working*.
3. **Rehearse carefully.** Approving something changes the demo for good. In rehearsal, use the spare items:
   - **Leave:** approve Mr Paul Ocen's study leave. Keep Ms Agnes Nabirye's for the demo.
   - **Admissions:** approve Amara Byaruhanga. Keep Hope Atuhaire for the demo.
   - **Payroll:** don't run October in rehearsal. Once it's locked as paid, it stays that way.
   - **Quiz:** Ethan can take each quiz once, so leave *Fractions check* alone.

## The morning of the demo

Bring registers, lessons and staff clock-ins up to now. It's safe to run more than once; run it again at midday for an afternoon demo:

```bash
python3 .local-archive/2026-10-13-teacher-first-pilot/db_run.py -f scripts/rao-demo-top-up.sql
```

It skips public holidays and half-term, and leaves Mr Brian Mugisha's latest Year 4 Mathematics lessons unrecorded so he can record one live.

---

## Sign-ins

Passwords are in `.local-archive/rao-demo/logins.json` on this computer only. Keep them out of slides and chat.

| Who | Role | Types this to sign in |
|---|---|---|
| Mrs Ruth Namakula | Director | ruth.namakula@raoschool.test |
| Mr Joseph Ssemakula | Principal | joseph.ssemakula@raoschool.test |
| Ms Prossy Nalwoga | Admin (fees, payroll, office) | prossy.nalwoga@raoschool.test |
| Mr Brian Mugisha | Year 4 class teacher, Maths | brian.mugisha@raoschool.test |
| Mrs Janet Kintu | Parent of Ethan (Year 4) and Mia (Year 1) | 0393 100 001 |
| Ethan Kintu | Year 4 pupil | RAO-2026-0031 |

Ms Christine Akello (Science) has no sign-in on purpose, so one can be created live. The phone numbers are made up. **Don't press "Send on WhatsApp".**

---

## The walkthrough

### 1. The director's morning (Ruth, 3 minutes)

Open **School Cockpit**.

- **Money this term:** fees in (about UGX 59 million, 78% collected), money out (staff pay and running costs), what's left over, and what families still owe.
- **Waiting for you:** 2 leave requests, 1 salary advance, 3 admission applications and 1 store request, each with an **Open** button.
- **Attendance this week:** pupils present and staff clocked in, day by day.
- **Today's lessons:** what each teacher taught, in their own words.

Say: *"This is the school on one page. Anything that needs you is listed here."*

### 2. Fees (Ruth or Prossy, 3 minutes)

Open **Finance → Fee Accounts**.

- Fees charged, received and still owed, and every pupil with their balance.
- Open a family's **Statement** to show each charge and payment.
- **Record a payment** live: a mobile money payment for a family that still owes. Show the receipt, and that the balance goes down.

Say: *"No more counting receipt books. Every shilling is matched to a pupil."*

### 3. Running costs and staff pay (Ruth, 4 minutes)

- **Operating Expenses:** spending by category (food, bills, transport, repairs), and what isn't yet approved.
- **Payroll Engine:** September is **paid and locked**, with *Prepared by Prossy Nalwoga · Approved by Ruth Namakula · Locked as paid*. Show PAYE, NSSF and take-home pay, a payslip, and the exports for URA, NSSF, the bank and MTN Mobile Money.
- Live: click **Add October 2026**, then **Work out this month's pay**. Every salary and every tax figure is calculated in seconds. Move it to **Being checked**, then slide to **approve**.

Say: *"PAYE and NSSF are worked out for you, and the school can always see who approved each payroll."*

### 4. Staff decisions (Joseph, 2 minutes)

Open **Administration → HR Approvals & Leave**.

- Approve **Agnes Nabirye's** compassionate leave (a burial in Mbale, 22–23 October). The days come off her leave for the year.
- Look at **Rebecca Namutebi's** salary advance request (half her salary at most, repaid over 3 months).
- **Staff Directory:** everyone's role, contract and subjects. Open Christine Akello and click **Create sign-in**.

### 5. Admissions (Joseph, 1 minute)

Open **Administration → Admissions Queue**.

- Open **Hope Atuhaire** (Year 4, mother Juliet Atuhaire) and **approve**. She joins Year 4 with admission number **RAO-2026-0051**, and her mother is linked as her parent. (Her term fees are added under Fee Setup.)

### 6. Exams and report cards (Joseph, 2 minutes)

- **Marks & Reports → Exam Marks:** mid-term exams for Years 1 to 6 in English, Mathematics and Science, with marks entered.
- **Report Cards:** open **Ethan Kintu**: English 74% (B), Mathematics 86% (A), Science 71% (B), and his attendance. Show **Print / PDF**, and that issuing a report gives the family a copy that won't change.

### 7. Teaching, briefly (Brian, 2 minutes)

- **Today:** his timetable and **Lessons not recorded yet**. Record the Year 4 Maths lesson with a voice note or a photo of the board.
- **Term Planning:** the Year 4 Maths plan, approved and linked to Cambridge goals.

Say: *"Teachers record a lesson in under a minute, and you see it on your page straight away."*

### 8. Families (Janet, then Ethan, 2 minutes)

- **Parent (phone number):** Ethan's teachers' notes with their names, attendance, quizzes, and the fee statement showing USh 775,000 still to pay.
- **Pupil (admission number):** "Hello, Ethan! You have 1 quiz to do." One question per page, fractions written the proper way, and the answers explained simply at the end.

### Close

- Everything carries the school's own name, logo and colours. SomaCampus is the service behind it.
- The school's information is private and secure.
- Start with staff, fees and timetables, then add families when ready.
- For cost, phones and WhatsApp, see `docs/plans/future-pupils-parents-and-notifications.md`.

---

## If something goes wrong

- **A page is slow the first time:** the free database was asleep. Reload once.
- **Today's numbers on the cockpit are 0:** run the morning script again.
- **AI doesn't answer:** skip the AI quiz and use *Fractions check*.
- **Something was already approved in rehearsal:** show it as done ("approved yesterday") and move on.

## Rebuilding RAO School from scratch

1. `python3 scripts/seed-rao-demo.py --logins .local-archive/rao-demo/logins.json --sql <file>`, then apply the SQL.
2. `scripts/rao-demo-leadership.sql`: staff records, pay, leave, expenses, admissions, exams, clubs, store, calendar.
3. As the admin in the app, add September 2026 in **Payroll**, work it out, approve it and lock it.
4. `scripts/rao-demo-top-up.sql` on the demo morning.
