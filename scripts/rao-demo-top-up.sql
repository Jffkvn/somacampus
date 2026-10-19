-- RAO School demo: bring the school up to date before a demo. Safe to run again.
-- Fills, for each school day from Monday 19 October 2026 up to now (Kampala time), skipping
-- public holidays and holidays on the school calendar (such as half-term):
--   * staff clock-ins (from 07:30 on the day),
--   * morning registers for every class (from 08:05),
--   * recorded lessons for lessons that have finished (about 9 in 10, as in a real school).
-- Left for the demo: Mr Brian Mugisha's Year 4 Mathematics lessons on the last school day before
-- today and today (shown as "Lessons not recorded yet", to record late or live).
-- Apply with psql against the project's database.
\set ON_ERROR_STOP on
BEGIN;
DO $topup$
DECLARE
  v_school UUID := (SELECT id FROM public.schools WHERE code = 'RAO');
  v_now TIMESTAMP := now() AT TIME ZONE 'Africa/Kampala';
  v_today DATE := (now() AT TIME ZONE 'Africa/Kampala')::date;
  v_last_day DATE;
  v_brian UUID;
  v_y4 UUID;
  v_maths UUID;
  d DATE;
  c RECORD;
  e RECORD;
  v_session UUID;
  v_status TEXT;
  v_unit UUID;
  v_note TEXT;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'RAO School is not set up. Run scripts/seed-rao-demo.py first.'; END IF;
  SELECT e2.id INTO v_brian FROM public.employees e2 JOIN public.people p ON p.id = e2.person_id
    WHERE e2.school_id = v_school AND p.first_name = 'Brian' AND p.last_name = 'Mugisha';
  SELECT id INTO v_y4 FROM public.classes WHERE school_id = v_school AND name = 'Year 4';
  SELECT id INTO v_maths FROM public.subjects WHERE school_id = v_school AND code = 'MAT';
  SELECT max(g)::date INTO v_last_day FROM generate_series('2026-10-16'::date, v_today - 1, '1 day') g WHERE extract(isodow FROM g) < 6
      AND NOT EXISTS (SELECT 1 FROM public.public_holidays ph WHERE ph.holiday_date = g::date AND ph.is_active AND (ph.school_id IS NULL OR ph.school_id = v_school))
      AND NOT EXISTS (SELECT 1 FROM public.calendar_events ce JOIN public.school_calendars sc ON sc.id = ce.school_calendar_id
        WHERE sc.school_id = v_school AND ce.event_type = 'holiday' AND ce.cancelled_at IS NULL
          AND g::date BETWEEN (ce.start_datetime AT TIME ZONE 'Africa/Kampala')::date AND (ce.end_datetime AT TIME ZONE 'Africa/Kampala')::date);

  FOR d IN SELECT g::date FROM generate_series('2026-10-19'::date, v_today, '1 day') g WHERE extract(isodow FROM g) < 6
      AND NOT EXISTS (SELECT 1 FROM public.public_holidays ph WHERE ph.holiday_date = g::date AND ph.is_active AND (ph.school_id IS NULL OR ph.school_id = v_school))
      AND NOT EXISTS (SELECT 1 FROM public.calendar_events ce JOIN public.school_calendars sc ON sc.id = ce.school_calendar_id
        WHERE sc.school_id = v_school AND ce.event_type = 'holiday' AND ce.cancelled_at IS NULL
          AND g::date BETWEEN (ce.start_datetime AT TIME ZONE 'Africa/Kampala')::date AND (ce.end_datetime AT TIME ZONE 'Africa/Kampala')::date) LOOP
    -- Staff clock in from 07:30.
    IF d < v_today OR v_now::time >= '07:30' THEN
      INSERT INTO public.teacher_attendance(employee_id, school_id, date, clock_in, clock_out, verification_status, site_location, hours_worked)
      SELECT em.id, v_school, d, time '07:25' + (abs(hashtext(em.id::text || d)) % 40) * interval '1 minute',
             CASE WHEN d < v_today THEN time '16:30' + (abs(hashtext(d || em.id::text)) % 60) * interval '1 minute' END,
             'verified_manual', 'Mutungo Hill campus', CASE WHEN d < v_today THEN 8.5 END
      FROM public.employees em WHERE em.school_id = v_school AND em.status = 'active'
      ON CONFLICT (employee_id, date) DO UPDATE SET clock_out = EXCLUDED.clock_out, hours_worked = EXCLUDED.hours_worked
        WHERE public.teacher_attendance.clock_out IS NULL AND EXCLUDED.clock_out IS NOT NULL;
    END IF;

    -- Morning registers from 08:05.
    IF d < v_today OR v_now::time >= '08:05' THEN
      FOR c IN SELECT cl.id AS class_id, ct.teacher_id FROM public.classes cl
          JOIN public.class_teachers ct ON ct.class_id = cl.id AND ct.effective_to IS NULL WHERE cl.school_id = v_school LOOP
        IF NOT EXISTS (SELECT 1 FROM public.student_attendance_sessions s WHERE s.class_id = c.class_id AND s.date = d) THEN
          v_session := gen_random_uuid();
          INSERT INTO public.student_attendance_sessions(id, school_id, class_id, date, total_students, present_count, absent_count, late_count, excused_count, class_teacher_id, recorded_by_teacher_id, recorded_at)
          VALUES (v_session, v_school, c.class_id, d, 0, 0, 0, 0, 0, c.teacher_id, c.teacher_id, (d + time '08:05') AT TIME ZONE 'Africa/Kampala');
          INSERT INTO public.student_attendance_records(session_id, student_id, school_id, class_id, date, status, recorded_by, recorded_at)
          SELECT v_session, se.student_id, v_school, c.class_id, d,
                 CASE WHEN abs(hashtext(se.student_id::text || d)) % 20 = 0 THEN 'absent'
                      WHEN abs(hashtext(se.student_id::text || d)) % 20 = 1 THEN 'late' ELSE 'present' END,
                 c.teacher_id, (d + time '08:05') AT TIME ZONE 'Africa/Kampala'
          FROM public.student_enrolments se WHERE se.class_id = c.class_id AND se.status = 'active';
          UPDATE public.student_attendance_sessions s SET
            total_students = (SELECT count(*) FROM public.student_attendance_records r WHERE r.session_id = v_session),
            present_count = (SELECT count(*) FROM public.student_attendance_records r WHERE r.session_id = v_session AND r.status = 'present'),
            absent_count = (SELECT count(*) FROM public.student_attendance_records r WHERE r.session_id = v_session AND r.status = 'absent'),
            late_count = (SELECT count(*) FROM public.student_attendance_records r WHERE r.session_id = v_session AND r.status = 'late')
          WHERE s.id = v_session;
        END IF;
      END LOOP;
    END IF;

    -- Lessons that have finished, recorded by their teacher (about 9 in 10).
    FOR e IN SELECT te.*, s.code AS subject_code, p.auth_user_id AS teacher_auth
        FROM public.timetable_entries te
        JOIN public.timetables t ON t.id = te.timetable_id AND t.school_id = v_school AND t.status = 'published' AND t.is_active
        JOIN public.subjects s ON s.id = te.subject_id
        JOIN public.employees em ON em.id = te.teacher_id JOIN public.people p ON p.id = em.person_id
        WHERE te.day_of_week = extract(isodow FROM d) LOOP
      CONTINUE WHEN d = v_today AND v_now::time < e.end_time;
      CONTINUE WHEN e.teacher_id = v_brian AND e.class_id = v_y4 AND e.subject_id = v_maths AND d >= v_last_day;
      CONTINUE WHEN abs(hashtext(e.id::text || d)) % 10 = 0;
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.lessons l WHERE l.timetable_entry_id = e.id AND l.lesson_date = d);
      SELECT m.id INTO v_unit FROM public.medium_term_plans m JOIN public.schemes_of_work w ON w.id = m.scheme_id
        WHERE w.school_id = v_school AND w.class_id = e.class_id AND w.subject_id = e.subject_id AND w.status <> 'archived'
          AND ((d - date '2026-09-01') / 7 + 1) BETWEEN m.week_start AND m.week_end LIMIT 1;
      v_note := CASE e.subject_code
        WHEN 'MAT' THEN 'Worked through examples together, then pupils practised in pairs.'
        WHEN 'ENG' THEN 'Shared reading, then pupils wrote sentences of their own.'
        WHEN 'SCI' THEN 'Observed, discussed and recorded findings in a table.'
        WHEN 'LIT' THEN 'Letter sounds and a picture story.'
        WHEN 'NUM' THEN 'Counting objects with songs.'
        ELSE 'Lesson taught as planned.' END;
      v_status := (ARRAY['completed','completed','completed','completed','completed','completed','partial','struggled','advanced'])[1 + abs(hashtext(d || e.id::text)) % 9];
      INSERT INTO public.lessons(school_id, teacher_id, class_id, subject_id, timetable_entry_id, lesson_status, what_was_taught, visible_lesson_note,
        started_at, completed_at, submitted_at, lesson_date, plan_unit_id, recorded_late, recorded_by, recorded_by_role)
      VALUES (v_school, e.teacher_id, e.class_id, e.subject_id, e.id, v_status, v_note, v_note,
        (d + e.start_time) AT TIME ZONE 'Africa/Kampala', (d + e.end_time) AT TIME ZONE 'Africa/Kampala',
        (d + e.end_time + interval '20 minutes') AT TIME ZONE 'Africa/Kampala', d, v_unit, false, e.teacher_auth,
        CASE WHEN e.teacher_auth IS NOT NULL THEN 'teacher' END);
    END LOOP;
  END LOOP;
  RAISE NOTICE 'RAO School is up to date for %', v_today;
END
$topup$;
COMMIT;
