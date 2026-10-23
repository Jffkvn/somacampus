# Reports: decisions so far

Status: **built and in `main`**, 23 October 2026 ([PR #63](https://github.com/Jffkvn/somacampus/pull/63)). Agreed with the owner the same day from the mockups: https://claude.ai/artifact/PHyvXnRGqPt976nDN1B3hQ (seven screens). Reports is now closed; what was left out is listed under [Left for later](#left-for-later) and kept in [future plans](../future-plans/reports-later.md).

## What was built
The **Reports** menu (Overview, Money, Results, Attendance, Staff, Supplies, Class report). Each report has big numbers with a comparison, a table or bar list, "Print or save as PDF" and "Download for Excel".

| Report | Who opens it | Database read (proof in `supabase/tests/`) |
|---|---|---|
| Overview: today at school | principal, admin | `report_today` |
| Money by class, who owes, spending this term | principal, admin, bursar | `report_money` |
| Results: averages by subject and class, change since last term | principal, admin | `report_results` |
| Attendance: by class, often absent (10%+), late, registers on time | principal, admin | `report_attendance` |
| Staff: presence, late clock-ins, each teacher's lessons and registers, payroll cost, leave, advances | principal, admin, bursar | `report_staff` |
| Supplies: running low and how long it lasts, requests, given out, deliveries cost | principal, admin | `report_supplies` |
| Class report: each pupil's attendance, homework, average and change, with On track / Watch / Needs help | the class teacher (own class only, from their Today page); principal and admin pick any class | `report_my_class` |

Access is decided in the database: money and pay figures are refused to everyone but the principal, admin and bursar, and a teacher can open only the class they are class teacher of. The School Cockpit's money card now uses the same figures as the Money report (it used to split fees with made-up percentages).

Definitions shown on the pages: a clock-in is late after the day's first lesson on the published timetable (the school does not record a start time); school days are Monday to Friday without public holidays; marks are the report-card marks; attendance counts towards a pupil's status once they have 5 recorded days.

## Left for later
Kept in [future plans: reports, later additions](../future-plans/reports-later.md). Not to be built now (owner, 23 October 2026):
- Payment promises and fee reminders on the Money report (see [fee payment promises](../future-plans/fee-payment-promises.md)).
- Weakest topics on the Results report.
- An AI suggestion on the Class report, for the teacher to check.
- Contracts ending soon on the Staff report (staff records have no contract end date yet).
- Admissions report and letters to parents.
- Phone layouts of the reports (phone app step 5).


## Owner's decisions
- **Reports on almost everything.** Teachers: attendance and anything else they need for their classes. Principal and director: everything (money, attendance, performance, supplies, staff).
- **Money by class (director and principal only):** each year and stream side by side: fees expected, collected, still owed, and the share collected, so it is clear which classes bring in the most and which carry the most debt. Tap a class to see who owes.
- **Change since last time:** results show how each subject, class or pupil changed since the last exam or term, with clear up/down arrows. Our own design, inspired by Zeraki's "change since last exam".
- **Download as PDF and Excel**, and print cleanly.
- **Incidents** (behaviour and safety events: fights, playground injuries, bullying, a pupil sent home sick) are not recorded in SomaCampus yet. A possible module later, with its own count on the principal's daily view. Nothing to build now.

## From the research (other systems, 23 October 2026)
- **Arbor (UK):** a few big percentage tiles (attendance, persistent absence), compared with a target or the previous term, green or amber only when it needs attention; a home screen per role.
- **Zeraki (Kenya, Uganda):** simple subject tables with a bar, the mean, change since the last exam and a trend arrow; strong finance reports (balances, cashflow, pledges, expenses); phone-first.
- **PowerSchool (US):** a useful at-risk view (pupils in tiers by attendance and results; chronic absence = missing 10% or more), but cluttered dashboards and hard-to-find basic reports. Copy the tiers, avoid the clutter.

## Design rules for SomaCampus reports
1. Each report opens with 3–4 big numbers, each with a comparison ("94%, up 2 on last term").
2. Then one clear table or bar list: name, value, change, arrow.
3. Colour only for attention: amber to watch, red to act.
4. An "at risk" view in three tiers (on track, watch, needs help) from attendance, results and missed homework, with an AI summary the teacher checks.
5. Tap any number to see the pupils or records behind it.
6. The same reports on the phone.
7. Teachers see only their own classes; money reports only for the director, principal and bursar.

## Reports to design (original list)
| For | Reports |
|---|---|
| Teacher | Class attendance (each pupil's %, often absent), homework and quiz hand-in, marks by subject and question, lessons recorded vs timetabled |
| Principal: daily view | Today's attendance %, fees collected this week vs expected, registers not taken, lessons not recorded, pupils at risk |
| Attendance | School, year and stream; weekly trend; often absent (10%+); staff clock-in |
| Results | By year, stream, subject and teacher; change since last term; weakest topics |
| Money | Collected vs expected, balances, who owes, payment promises, expenses, payroll summary, **by class** |
| Supplies | Stock, low stock, requests by teacher and status |
| Staff (HR) | Staff in today, clock-in on time, each teacher's month (days present, late clock-ins, lessons recorded, registers on time, leave left), payroll cost by group and as a share of fees received, leave requests, salary advances owed, contracts ending. Pay figures only for the director, principal and bursar (added 23 October) |
| Other | Admissions, staff leave, letters to parents (fees, attendance) |
