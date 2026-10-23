# Reports: decisions so far

Status: agreed in discussion with the owner, 23 October 2026. Mockups next, then build.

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

## Reports to design
| For | Reports |
|---|---|
| Teacher | Class attendance (each pupil's %, often absent), homework and quiz hand-in, marks by subject and question, lessons recorded vs timetabled |
| Principal: daily view | Today's attendance %, fees collected this week vs expected, registers not taken, lessons not recorded, pupils at risk |
| Attendance | School, year and stream; weekly trend; often absent (10%+); staff clock-in |
| Results | By year, stream, subject and teacher; change since last term; weakest topics |
| Money | Collected vs expected, balances, who owes, payment promises, expenses, payroll summary, **by class** |
| Supplies | Stock, low stock, requests by teacher and status |
| Other | Admissions, staff leave, letters to parents (fees, attendance) |
