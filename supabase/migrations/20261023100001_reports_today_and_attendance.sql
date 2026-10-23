-- Reports, batch 1 (plan: docs/plans/2026-10-23-reports-plan.md; mockups: Reports: proposal).
-- report_today: the principal's daily view in one read. report_attendance: the attendance report.
-- Only the principal and office (admin, principal) of the school; fee figures only with finance
-- access (admin, principal, bursar). All dates are the school's own day (its timezone).

CREATE OR REPLACE FUNCTION private.school_today(p_school_id UUID)
RETURNS DATE LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT (now() AT TIME ZONE COALESCE(NULLIF((SELECT timezone FROM public.schools WHERE id = p_school_id), ''), 'Africa/Kampala'))::date;
$$;
REVOKE ALL ON FUNCTION private.school_today(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.school_today(UUID) TO authenticated;

-- Share of recorded pupils who were in (present or late) between two days; NULL when nothing was recorded.
CREATE OR REPLACE FUNCTION private.attendance_rate(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN count(*) = 0 THEN NULL
              ELSE round(100.0 * count(*) FILTER (WHERE r.status IN ('present', 'late')) / count(*), 1) END
  FROM public.student_attendance_records r
  WHERE r.school_id = p_school_id AND r.date BETWEEN p_from AND p_to;
$$;
REVOKE ALL ON FUNCTION private.attendance_rate(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.attendance_rate(UUID, DATE, DATE) TO authenticated;

-- Timetabled lessons and recorded lessons between two days (published, active timetable).
CREATE OR REPLACE FUNCTION private.lessons_recorded(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (scheduled BIGINT, recorded BIGINT) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    (SELECT count(*) FROM generate_series(p_from, p_to, interval '1 day') d
       JOIN public.timetable_entries te ON te.day_of_week = extract(isodow FROM d)::int
       JOIN public.timetables t ON t.id = te.timetable_id AND t.school_id = p_school_id AND t.is_active AND t.status = 'published'),
    (SELECT count(*) FROM public.lessons l WHERE l.school_id = p_school_id AND l.lesson_date BETWEEN p_from AND p_to);
$$;
REVOKE ALL ON FUNCTION private.lessons_recorded(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.lessons_recorded(UUID, DATE, DATE) TO authenticated;

-- Pupils absent on 10% or more of their recorded days between two days.
CREATE OR REPLACE FUNCTION private.often_absent(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (student_id UUID, name TEXT, class_label TEXT, absent_days BIGINT, recorded_days BIGINT, absent_pct NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT r.student_id, p.first_name || ' ' || p.last_name,
         c.name || COALESCE(' ' || st.name, ''),
         count(*) FILTER (WHERE r.status = 'absent'), count(*),
         round(100.0 * count(*) FILTER (WHERE r.status = 'absent') / count(*), 0)
  FROM public.student_attendance_records r
  JOIN public.students s ON s.id = r.student_id
  JOIN public.people p ON p.id = s.person_id
  JOIN public.student_enrolments en ON en.student_id = r.student_id AND en.school_id = p_school_id AND en.status = 'active'
  JOIN public.classes c ON c.id = en.class_id
  LEFT JOIN public.streams st ON st.id = en.stream_id
  WHERE r.school_id = p_school_id AND r.date BETWEEN p_from AND p_to
  GROUP BY r.student_id, p.first_name, p.last_name, c.name, st.name
  HAVING count(*) > 0 AND count(*) FILTER (WHERE r.status = 'absent') * 10 >= count(*)
  ORDER BY 6 DESC, 2;
$$;
REVOKE ALL ON FUNCTION private.often_absent(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.often_absent(UUID, DATE, DATE) TO authenticated;

CREATE OR REPLACE FUNCTION private.require_report_access(p_school_id UUID)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  IF p_school_id NOT IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal'])) THEN
    RAISE EXCEPTION 'Only the principal or the school office can see school reports.' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.require_report_access(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.require_report_access(UUID) TO authenticated;

-- The principal's daily view.
CREATE OR REPLACE FUNCTION public.report_today(p_school_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_monday DATE;
  v_term_start DATE;
  v_finance BOOLEAN;
  v_this RECORD;
  v_last RECORD;
BEGIN
  PERFORM private.require_report_access(p_school_id);
  v_today := private.school_today(p_school_id);
  v_monday := v_today - (extract(isodow FROM v_today)::int - 1);
  SELECT tm.start_date INTO v_term_start FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND v_today BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;
  v_finance := p_school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar']));
  SELECT * INTO v_this FROM private.lessons_recorded(p_school_id, v_monday, v_today);
  SELECT * INTO v_last FROM private.lessons_recorded(p_school_id, v_monday - 7, v_today - 7);

  RETURN jsonb_build_object(
    'today', v_today,
    'attendanceToday', private.attendance_rate(p_school_id, v_today, v_today),
    'attendanceSameDayLastWeek', private.attendance_rate(p_school_id, v_today - 7, v_today - 7),
    'feesThisWeek', CASE WHEN v_finance THEN (SELECT COALESCE(sum(amount), 0) FROM public.fee_payments WHERE school_id = p_school_id AND payment_date BETWEEN v_monday AND v_today) END,
    'feesLastWeek', CASE WHEN v_finance THEN (SELECT COALESCE(sum(amount), 0) FROM public.fee_payments WHERE school_id = p_school_id AND payment_date BETWEEN v_monday - 7 AND v_today - 7) END,
    'lessonsThisWeek', jsonb_build_object('scheduled', v_this.scheduled, 'recorded', v_this.recorded),
    'lessonsLastWeek', jsonb_build_object('scheduled', v_last.scheduled, 'recorded', v_last.recorded),
    'oftenAbsent', CASE WHEN v_term_start IS NULL THEN NULL ELSE (SELECT count(*) FROM private.often_absent(p_school_id, v_term_start, v_today)) END,
    'registersNotTaken', COALESCE((
      SELECT jsonb_agg(g.label ORDER BY g.label) FROM (
        SELECT DISTINCT c.name || COALESCE(' ' || st.name, '') AS label, en.class_id, en.stream_id
        FROM public.student_enrolments en
        JOIN public.classes c ON c.id = en.class_id AND c.archived_at IS NULL
        LEFT JOIN public.streams st ON st.id = en.stream_id
        WHERE en.school_id = p_school_id AND en.status = 'active'
      ) g
      WHERE extract(isodow FROM v_today) <= 5
        AND NOT EXISTS (SELECT 1 FROM public.student_attendance_sessions s
                        WHERE s.school_id = p_school_id AND s.class_id = g.class_id AND s.date = v_today
                          AND s.stream_id IS NOT DISTINCT FROM g.stream_id AND s.timetable_entry_id IS NULL)), '[]'::jsonb),
    'lowStock', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', name, 'left', current_quantity, 'unit', unit) ORDER BY current_quantity)
                          FROM public.consumables WHERE school_id = p_school_id AND current_quantity <= reorder_level), '[]'::jsonb),
    'waitingApproval', jsonb_build_object(
      'leave', (SELECT count(*) FROM public.leave_requests WHERE school_id = p_school_id AND status = 'pending'),
      'supplies', (SELECT count(*) FROM public.stock_requests WHERE school_id = p_school_id AND status = 'pending')),
    'week', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('day', d::date, 'rate', private.attendance_rate(p_school_id, d::date, d::date)) ORDER BY d)
      FROM generate_series(v_monday, LEAST(v_today, v_monday + 4), interval '1 day') d), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_today(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_today(UUID) TO authenticated;

-- The attendance report for a period (default: the current term so far).
CREATE OR REPLACE FUNCTION public.report_attendance(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_from DATE := p_from;
  v_to DATE := p_to;
  v_prev RECORD;
  v_tz TEXT;
BEGIN
  PERFORM private.require_report_access(p_school_id);
  v_today := private.school_today(p_school_id);
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = p_school_id;
  IF v_from IS NULL THEN
    SELECT tm.start_date INTO v_from FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
    WHERE ay.school_id = p_school_id AND v_today BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;
    v_from := COALESCE(v_from, v_today - 30);
  END IF;
  v_to := LEAST(COALESCE(v_to, v_today), v_today);
  -- The term before, for comparison.
  SELECT tm.start_date, tm.end_date INTO v_prev FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND tm.end_date < v_from ORDER BY tm.end_date DESC LIMIT 1;

  RETURN jsonb_build_object(
    'from', v_from, 'to', v_to,
    'rate', private.attendance_rate(p_school_id, v_from, v_to),
    'previousRate', CASE WHEN v_prev.start_date IS NULL THEN NULL ELSE private.attendance_rate(p_school_id, v_prev.start_date, v_prev.end_date) END,
    'lateCount', (SELECT count(*) FROM public.student_attendance_records WHERE school_id = p_school_id AND date BETWEEN v_from AND v_to AND status = 'late'),
    'registersOnTime', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE round(100.0 * count(*) FILTER (WHERE (s.created_at AT TIME ZONE v_tz)::time <= TIME '08:30') / count(*), 0) END
                        FROM public.student_attendance_sessions s
                        WHERE s.school_id = p_school_id AND s.date BETWEEN v_from AND v_to AND s.timetable_entry_id IS NULL),
    'byClass', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('classId', x.class_id, 'streamId', x.stream_id, 'label', x.label, 'rate', x.rate, 'recorded', x.n) ORDER BY x.rate DESC NULLS LAST, x.label)
      FROM (
        SELECT en.class_id, en.stream_id, c.name || COALESCE(' ' || st.name, '') AS label, count(r.*) AS n,
               CASE WHEN count(r.*) = 0 THEN NULL ELSE round(100.0 * count(r.*) FILTER (WHERE r.status IN ('present', 'late')) / count(r.*), 1) END AS rate
        FROM public.student_enrolments en
        JOIN public.classes c ON c.id = en.class_id AND c.archived_at IS NULL
        LEFT JOIN public.streams st ON st.id = en.stream_id
        LEFT JOIN public.student_attendance_records r ON r.student_id = en.student_id AND r.school_id = p_school_id AND r.date BETWEEN v_from AND v_to
        WHERE en.school_id = p_school_id AND en.status = 'active'
        GROUP BY en.class_id, en.stream_id, c.name, st.name
      ) x), '[]'::jsonb),
    'oftenAbsent', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('studentId', o.student_id, 'name', o.name, 'class', o.class_label, 'absentDays', o.absent_days, 'recordedDays', o.recorded_days, 'absentPct', o.absent_pct))
      FROM private.often_absent(p_school_id, v_from, v_to) o), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_attendance(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_attendance(UUID, DATE, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
