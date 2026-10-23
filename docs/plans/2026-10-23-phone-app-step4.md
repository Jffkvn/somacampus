# Phone app step 4: teacher and head screens

Status: **built, 23 October 2026** (branch `feat/phone-app-step4`, not yet merged). Checked in the local app at phone size as the test teacher and principal: a register and a lesson record saved with no signal were kept on the phone and sent by themselves when the signal returned; a correction made with no signal reached the attendance audit log with its reason. Still to check: on the two real test phones (Android and iPhone) in aeroplane mode, and swiping a real waiting request (the test school had none). Design: [phone app plan](../future-plans/phone-app/README.md) and its [prototype](../future-plans/phone-app/prototype.html).

## Who gets the phone frame
On a phone-sized screen, **teachers and the principal** now get the phone frame that parents and pupils already have: back top left, the bell top right, tabs at the bottom, Home first and Me last. The admin and bursar keep the computer layout until step 5. On a computer nothing changes.

| Who | Tabs |
|---|---|
| Teacher | Today · Homework · Me |
| Principal | Today · Waiting · Me |

Every other page a teacher or the principal can open still opens inside the phone frame. **Me** lists all their menus (the same list as the computer's side menu), with a note that planning, making quizzes, payroll and timetables are easier on a computer. Step 5 gives those pages proper phone layouts.

## Screens
- **Teacher Today:** greeting; slide to clock in; the lesson happening now (or next) with Record lesson; quick buttons for Register, Record lesson, Homework and Alerts; the morning register card (Take now, or the totals with "Sent" or "On this phone"); the day's lessons as a timeline with "Note needed" where a record is missing.
- **Morning register:** one pupil per row, everyone starts present, one tap for P, A or L; totals at the top; Save at the bottom.
- **Record lesson:** how it went (As planned / Partly / Not taught), what was taught, a note for parents, and the voice-note and photo helpers that already exist. The term-plan goals stay on the computer page for now.
- **Homework (teacher):** the teacher's homework as cards with a ring for how many have handed in.
- **Head Today:** rings for pupils in, lessons recorded this week and fees received this week; the week's attendance bars; what needs attention (from the Overview report).
- **Waiting:** leave, salary advances and supply requests as cards. Swipe right to approve, left to decline, or use the buttons; every decline asks for a reason. Payroll sign-off and report cards open their own pages.

## Saving without signal (register and lesson notes only)
- With no signal, **Save** keeps the register or lesson record on the phone, labelled "Saved on this phone, will send when online". Nothing says "Sent" until the server accepts it.
- The phone sends waiting items when the signal returns and whenever the app opens. A count ("2 waiting to send") shows in the frame, and signing out warns first.
- **The server still decides.** A lesson already recorded, a lesson more than 7 days old, or a register the office already took with different marks is refused. The phone shows why, and nothing is lost silently.
- If the office already took the register, the phone shows both versions. The teacher can keep the office's version or send theirs as a correction, with a reason.
- Each item keeps the time the teacher tapped Save. Lessons are sent with their own day, so a lesson recorded offline on Monday is still Monday's lesson.
- The class list for the register is kept on the phone each time Today loads, so the register can be taken with no signal.
- Voice notes and photos need a connection to be written down. With no signal, the teacher types instead.
- Quizzes, approvals and declines need a connection and say so.

## Database
None. The rules above use the server's existing checks (`record_lesson`, `record_daily_class_attendance_atomic`).

## Done when
Teacher and principal screens match the prototype at phone width. Saving without signal is tested in aeroplane mode on Android and iPhone. Unit tests cover the outbox and conflicts. `npm run verify:all` passes.
