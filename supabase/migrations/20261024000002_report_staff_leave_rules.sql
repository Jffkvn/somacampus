-- Codex review, 24 October 2026 (finding 4): the Staff report's "leave left" did not follow the HR
-- leave balance rules (src/modules/hr/effectiveLeaveBalances.ts). private.leave_balances now applies
-- them in the database, and report_staff shows the annual leave left from it:
--   entitled  = the staff member's entitlement for the year, else the leave type's default;
--   used      = approved working days inside the year (a request crossing New Year counts only this
--               year's Monday-Friday days, without public holidays; one wholly inside the year counts
--               its recorded working days);
--   pending   = the same for pending requests;
--   available = entitled - used - pending, never below 0.
-- (The HR code also reads an entitlement used_days; that column does not exist in the database, so it is
-- always treated as 0 there too.)

CREATE OR REPLACE FUNCTION private.leave_balances(p_school_id UUID, p_employee_id UUID, p_year INT)
RETURNS TABLE (leave_type_id UUID, code TEXT, name TEXT, entitled NUMERIC, used NUMERIC, pending NUMERIC, available NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH bounds AS (SELECT make_date(p_year, 1, 1) AS y0, make_date(p_year, 12, 31) AS y1),
  req AS (
    SELECT lr.leave_type_id, lr.status,
           CASE WHEN lr.start_date >= b.y0 AND lr.end_date <= b.y1 THEN lr.working_days
                ELSE LEAST(lr.working_days, (SELECT count(*) FROM private.school_days(p_school_id, GREATEST(lr.start_date, b.y0), LEAST(lr.end_date, b.y1)))) END AS days
    FROM public.leave_requests lr CROSS JOIN bounds b
    WHERE lr.school_id = p_school_id AND lr.employee_id = p_employee_id
      AND lr.status IN ('approved', 'pending') AND lr.start_date <= b.y1 AND lr.end_date >= b.y0
  )
  SELECT t.id, t.code, t.name,
         COALESCE(e.entitled_days, t.default_entitlement_days, 0) AS entitled,
         COALESCE((SELECT sum(days) FROM req WHERE req.leave_type_id = t.id AND req.status = 'approved'), 0) AS used,
         COALESCE((SELECT sum(days) FROM req WHERE req.leave_type_id = t.id AND req.status = 'pending'), 0) AS pending,
         GREATEST(0, COALESCE(e.entitled_days, t.default_entitlement_days, 0)
           - COALESCE((SELECT sum(days) FROM req WHERE req.leave_type_id = t.id AND req.status = 'approved'), 0)
           - COALESCE((SELECT sum(days) FROM req WHERE req.leave_type_id = t.id AND req.status = 'pending'), 0)) AS available
  FROM public.leave_types t
  LEFT JOIN public.leave_entitlements e ON e.leave_type_id = t.id AND e.employee_id = p_employee_id AND e.school_id = p_school_id AND e.leave_year = p_year
  WHERE t.school_id = p_school_id AND t.archived_at IS NULL;
$$;
REVOKE ALL ON FUNCTION private.leave_balances(UUID, UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.leave_balances(UUID, UUID, INT) TO authenticated;

CREATE OR REPLACE FUNCTION public.report_staff(p_school_id UUID, p_month DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_from DATE;
  v_to DATE;
  v_prev_from DATE;
  v_prev_to DATE;
  v_monday DATE;
  v_term RECORD;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  IF p_school_id NOT IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar'])) THEN
    RAISE EXCEPTION 'Only the principal, the school office or the bursar can see the staff report.' USING ERRCODE = '42501';
  END IF;
  v_today := private.school_today(p_school_id);
  v_from := date_trunc('month', COALESCE(p_month, v_today))::date;
  v_to := LEAST((v_from + interval '1 month - 1 day')::date, v_today);
  v_prev_from := (v_from - interval '1 month')::date;
  v_prev_to := LEAST((v_from - 1), (v_prev_from + (v_to - v_from)));
  v_monday := v_today - (extract(isodow FROM v_today)::int - 1);
  SELECT tm.start_date, tm.end_date INTO v_term FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND v_today BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;

  RETURN (
    WITH days AS (SELECT d FROM private.school_days(p_school_id, v_from, v_to) d),
    prev_days AS (SELECT d FROM private.school_days(p_school_id, v_prev_from, v_prev_to) d),
    week_days AS (SELECT d FROM private.school_days(p_school_id, v_monday, v_today) d),
    entries AS (
      -- A timetable's lessons count only from the day it was published.
      SELECT te.id, te.teacher_id, te.day_of_week, te.start_time, COALESCE(t.published_at::date, DATE '-infinity') AS live_from
      FROM public.timetable_entries te JOIN public.timetables t ON t.id = te.timetable_id
      WHERE t.school_id = p_school_id AND t.is_active AND t.status = 'published'
    ),
    first_lesson AS (SELECT day_of_week, min(start_time) AS starts FROM entries GROUP BY 1),
    staff AS (
      SELECT e.id, e.is_teacher, COALESCE(NULLIF(e.department, ''), 'Other') AS department,
             p.first_name || ' ' || p.last_name AS name
      FROM public.employees e JOIN public.people p ON p.id = e.person_id
      WHERE e.school_id = p_school_id AND e.status = 'active'
    ),
    clock AS (
      SELECT ta.employee_id, ta.date, min(ta.clock_in) AS clock_in
      FROM public.teacher_attendance ta
      WHERE ta.school_id = p_school_id AND ta.date BETWEEN v_prev_from AND v_today AND ta.clock_in IS NOT NULL
      GROUP BY 1, 2
    ),
    clock_late AS (
      SELECT c.*, (c.clock_in > fl.starts) AS late, fl.starts IS NOT NULL AS judged
      FROM clock c LEFT JOIN first_lesson fl ON fl.day_of_week = extract(isodow FROM c.date)::int
    ),
    leave_days AS (
      SELECT lr.employee_id, d.d
      FROM public.leave_requests lr JOIN days d ON d.d BETWEEN lr.start_date AND lr.end_date
      WHERE lr.school_id = p_school_id AND lr.status = 'approved'
      GROUP BY 1, 2
    ),
    teacher_rows AS (
      SELECT s.id, s.name,
        (SELECT count(*) FROM clock c JOIN days d ON d.d = c.date WHERE c.employee_id = s.id) AS present,
        (SELECT count(*) FROM leave_days ld WHERE ld.employee_id = s.id) AS on_leave,
        (SELECT count(*) FROM clock_late c JOIN days d ON d.d = c.date WHERE c.employee_id = s.id AND c.late) AS late,
        (SELECT count(*) FROM days d JOIN entries en ON en.teacher_id = s.id AND en.day_of_week = extract(isodow FROM d.d)::int AND d.d >= en.live_from
           WHERE NOT EXISTS (SELECT 1 FROM leave_days ld WHERE ld.employee_id = s.id AND ld.d = d.d)) AS scheduled,
        (SELECT count(*) FROM public.lessons l WHERE l.school_id = p_school_id AND l.teacher_id = s.id AND l.lesson_date BETWEEN v_from AND v_to) AS recorded,
        (SELECT CASE WHEN count(*) = 0 THEN NULL
                     ELSE round(100.0 * count(*) FILTER (WHERE (ss.created_at AT TIME ZONE COALESCE(NULLIF(sc.timezone, ''), 'Africa/Kampala'))::time <= TIME '08:30') / count(*), 0) END
           FROM public.student_attendance_sessions ss JOIN public.schools sc ON sc.id = ss.school_id
           WHERE ss.school_id = p_school_id AND ss.recorded_by_teacher_id = s.id AND ss.timetable_entry_id IS NULL AND ss.date BETWEEN v_from AND v_to) AS registers_on_time,
        (SELECT lb.available FROM private.leave_balances(p_school_id, s.id, extract(year FROM v_today)::int) lb
           WHERE lb.code = 'annual') AS leave_left,
        (SELECT count(*) FROM week_days d JOIN entries en ON en.teacher_id = s.id AND en.day_of_week = extract(isodow FROM d.d)::int AND d.d >= en.live_from) AS week_scheduled,
        (SELECT count(*) FROM public.lessons l WHERE l.school_id = p_school_id AND l.teacher_id = s.id AND l.lesson_date BETWEEN v_monday AND v_today) AS week_recorded
      FROM staff s WHERE s.is_teacher
    ),
    -- Approved or finalised payroll whose pay period overlaps the dates; staff pay counts the school's NSSF share.
    pay AS (
      SELECT pi.employee_id, pp.period_start, pp.period_end, pi.gross_salary + pi.nssf_employer AS cost
      FROM public.school_payroll_items pi
      JOIN public.school_payroll_runs r ON r.id = pi.payroll_run_id
      JOIN public.payroll_periods pp ON pp.id = r.period_id
      WHERE r.school_id = p_school_id AND r.status IN ('approved', 'finalized')
    )
    SELECT jsonb_build_object(
      'from', v_from, 'to', v_to, 'previousFrom', v_prev_from, 'previousTo', v_prev_to,
      'schoolDays', (SELECT count(*) FROM days),
      'staffActive', (SELECT count(*) FROM staff),
      'staffInToday', (SELECT count(DISTINCT c.employee_id) FROM clock c JOIN staff s ON s.id = c.employee_id WHERE c.date = v_today),
      'onLeaveToday', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('name', s.name, 'until', lr.end_date) ORDER BY lr.end_date, s.name)
        FROM public.leave_requests lr JOIN staff s ON s.id = lr.employee_id
        WHERE lr.school_id = p_school_id AND lr.status = 'approved' AND v_today BETWEEN lr.start_date AND lr.end_date), '[]'::jsonb),
      'onTimeRate', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE round(100.0 * count(*) FILTER (WHERE NOT c.late) / count(*), 0) END
                     FROM clock_late c JOIN days d ON d.d = c.date WHERE c.judged),
      'previousOnTimeRate', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE round(100.0 * count(*) FILTER (WHERE NOT c.late) / count(*), 0) END
                             FROM clock_late c JOIN prev_days d ON d.d = c.date WHERE c.judged),
      'payrollMonth', (SELECT COALESCE(sum(cost), 0) FROM pay WHERE period_start <= v_to AND period_end >= v_from),
      'payrollPreviousMonth', (SELECT COALESCE(sum(cost), 0) FROM pay WHERE period_start <= (v_from - 1) AND period_end >= v_prev_from),
      'payrollTerm', CASE WHEN v_term.start_date IS NULL THEN NULL
                          ELSE (SELECT COALESCE(sum(cost), 0) FROM pay WHERE period_start <= v_term.end_date AND period_end >= v_term.start_date) END,
      'payrollByDepartment', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('department', x.department, 'cost', x.cost, 'staff', x.n) ORDER BY x.cost DESC)
        FROM (SELECT COALESCE(NULLIF(e.department, ''), 'Other') AS department, sum(pay.cost) AS cost, count(DISTINCT pay.employee_id) AS n
              FROM pay JOIN public.employees e ON e.id = pay.employee_id
              WHERE pay.period_start <= v_to AND pay.period_end >= v_from GROUP BY 1) x), '[]'::jsonb),
      'feesReceivedMonth', (SELECT COALESCE(sum(amount), 0) FROM public.fee_payments
                            WHERE school_id = p_school_id AND status <> 'reversed' AND payment_date BETWEEN v_from AND v_to),
      'lessonsNotRecordedWeek', (SELECT COALESCE(sum(GREATEST(week_scheduled - week_recorded, 0)), 0) FROM teacher_rows),
      'teachersBehindWeek', (SELECT count(*) FROM teacher_rows WHERE week_recorded < week_scheduled),
      'leaveWaiting', (SELECT count(*) FROM public.leave_requests lr JOIN staff s ON s.id = lr.employee_id
                       WHERE lr.school_id = p_school_id AND lr.status = 'pending'),
      'advancesOwed', (SELECT jsonb_build_object('staff', count(DISTINCT a.employee_id), 'amount', COALESCE(sum(a.balance_remaining), 0))
                       FROM public.staff_advances a WHERE a.school_id = p_school_id AND a.status = 'active' AND a.balance_remaining > 0),
      'teachers', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('employeeId', t.id, 'name', t.name, 'present', t.present, 'onLeave', t.on_leave,
                                            'late', t.late, 'scheduled', t.scheduled, 'recorded', t.recorded,
                                            'lessonRate', CASE WHEN t.scheduled > 0 THEN LEAST(100, round(100.0 * t.recorded / t.scheduled, 0)) END,
                                            'registersOnTime', t.registers_on_time, 'leaveLeft', t.leave_left)
                         ORDER BY CASE WHEN t.scheduled > 0 THEN LEAST(100, round(100.0 * t.recorded / t.scheduled, 0)) END ASC NULLS LAST, t.late DESC, t.name)
        FROM teacher_rows t), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_staff(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_staff(UUID, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
