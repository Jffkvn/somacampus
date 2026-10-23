# Phone app step 5: every other module on the phone

Status: **built, 24 October 2026** (branch `feat/phone-app-step5`, on top of step 4; not merged). After the work, every page in the principal's menu (44) and the admin's menu (48) fits a phone screen with nothing spilling sideways, checked at 375 px. Every role now gets the phone frame on a phone. The computer layout is unchanged.

**Done:** a wide table slides inside its own box with its first column kept in view; drop-downs and inputs never exceed the screen; card headings wrap under their titles; step markers on Admit Student and the timetable builder wrap; the store's tabs slide; the "easier on a computer" note on level-3 pages; phone cards for My HR (leave, advances, payslips) and the bursar's Fee Accounts; the admin's Today (the head's day) and Waiting; the bursar's Fees and Money tabs.

**Left as sliding tables (readable, first column kept in view):** the reports' tables, Clubs and Activities' office roster, Fee Setup, Expenses, Payroll and Teaching Policies. They can get cards later if the owner finds them awkward on the test phones. Design: [Every module on the phone](../future-plans/phone-app/README.md#every-module-on-the-phone).

## What the check found (24 October, phone width, as the principal)
Each of the 44 pages in the principal's menu was opened at phone size (375 px wide) and measured.
- **Already fit:** 26 pages.
- **Spilled off the screen sideways:** 5. The School Timetable, Payroll and the store page had a wide table with no sliding box around it; Admit Student and the timetable builder had a row of step markers that did not wrap.
- **Wide tables to slide:** 13, including the Money, Results and Staff reports, Fee Setup, Fee Accounts, Expenses, All Staff, Clubs and Activities, Teaching Policies and My HR (leave, advances, payslips).

## The three levels (agreed 19 October)
1. **Designed for the phone first:** built in steps 2 to 4 (parents, pupils, the teacher's day, the head's day and approvals).
2. **Tidied for the phone:** cards instead of wide tables. Pupil and staff lists and records, announcements, the calendar, the timetable view, clubs and activities, My HR (leave, advances, payslips), stock requests, the bursar's fee look-up, and the reports.
3. **Open on a phone, easier on a computer:** fully usable, with a short note. Payroll runs, fee set-up and imports, the timetable builder and policies, schemes of work and learning goals, making quizzes and exam papers, admissions, expenses and school set-up.

## Work
1. **For every page at once:** no page spills sideways; a wide table slides inside its own box, with its first column kept in view; page titles and buttons sized for a phone; the level-3 note on those pages.
2. **Level 2 pages** get card layouts on phones (the computer layout is unchanged).
3. **The admin and the bursar** get the phone frame: admin tabs Today · Waiting · Me (the same head's day and approvals); bursar tabs Fees · Money · Me, with a fee look-up for "what does this family owe".

## Database
None.

## Done when
Every menu page fits a phone screen with nothing cut off; level-2 pages read as cards; the admin and bursar have their tabs; `npm run verify:all` passes; checked at phone size for each role.
