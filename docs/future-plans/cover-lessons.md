# Future: when the teacher is absent (cover lessons)

Status: to brainstorm with the owner. Nothing here is built except the first rule below.

## What exists today (15 October 2026)

- A lesson is recorded by its own teacher (the teacher on the timetable).
- The principal or admin can also record it, for example when the teacher is absent. The record stores who recorded it and in what role (`lessons.recorded_by`, `lessons.recorded_by_role`) and shows "Recorded by the principal" or "Recorded by the admin" to leadership and the teacher.
- Another teacher who takes the class cannot record the lesson.
- A lesson can be recorded up to 7 days late and is then marked "Recorded late".

## Agreed direction (19 October 2026)

The owner agreed to follow the approach of aSc TimeTables, used by many schools worldwide.

1. **Suggest the best cover teacher; the head chooses.** When a teacher is absent, SomaCampus lists the lessons that need cover and suggests a teacher for each. The suggestion is someone who:
   - is free that period;
   - is not on leave;
   - is not already doing more cover than others this week;
   - ideally knows the class or subject.

   The head or admin can pick anyone else.
2. **The cover teacher sees it on their own Today page** and records the lesson. The record keeps both names ("Covered by Paul Ocen for Agnes Nabirye").
3. **Planned absence first.** Approved leave in HR lists the lessons that will need cover, a day or more ahead.
4. **The school calendar cancels lessons.** Holidays, half-term and exam days on the calendar automatically mark that day's lessons as "No lesson". They are never listed as "not recorded", and term progress doesn't count them as missed. A whole-school event (Sports Day) can cancel the afternoon's lessons.
5. **Everyone affected is told** on the bell: the cover teacher, and the class teacher if it's their class.

## Scenarios to work through

1. **Teacher absent, another teacher covers the lesson.** Who records it: the cover teacher, or leadership on their behalf? Should the record show both names ("Taught by David, cover for Sarah")?
2. **Teacher absent, class supervised but not taught** (prep, reading, an activity). Is that a lesson record at all, or a "Not taught: teacher absent" entry so the term progress does not count it as missed?
3. **Planned absence** (leave approved in HR). Can leadership assign a cover teacher in advance, so the cover teacher sees the lesson on their own Today page and can record it?
4. **Sudden absence** (illness on the day). Leadership picks a cover teacher in the morning; the cover teacher gets the lesson for that day only.
5. **Long absence** (maternity, long illness). A temporary teacher takes over the class and subject for weeks: a temporary teaching assignment rather than day-by-day cover.
6. **Lesson cancelled** (school event, exams, closure, holiday). Mark the day or the lesson as "no lesson" so it is not listed as unrecorded and term progress does not treat it as missed.
7. **Merged classes** (one teacher takes two classes together). One record for both classes, or one each?
8. **Whose plan does the cover lesson follow?** The absent teacher's term plan and unit, so goals taught still count for that class.

## Questions for the owner

- Should a cover teacher record the lesson themselves, or always leadership?
- Should "Teacher absent" be tied to HR leave records, so leadership sees absences and cover in one place?
- Should parents ever see that a lesson was covered? (Today they do not see class lesson records at all.)
- How should cover lessons appear in a teacher's records and in term progress?

## Likely building blocks (when decided)

- A "cover" entry: date, timetable lesson, absent teacher, cover teacher, set by leadership.
- `record_lesson` allows the cover teacher for that date only; the record stores the cover teacher and the absent teacher.
- A "No lesson" mark for cancelled lessons, which removes them from "Lessons not recorded yet" and from progress.
- Link to HR leave, so approved leave suggests which lessons need cover.
