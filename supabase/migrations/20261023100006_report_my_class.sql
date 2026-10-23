-- Reports, batch 5b (plan: docs/plans/2026-10-23-reports-plan.md; mockups: Reports: proposal, "Teacher's class report").
-- report_my_class: each pupil in one class (or stream) this term so far: attendance, homework handed in,
-- average mark and its change since the term before, and a plain status.
-- A teacher sees only the class they are class teacher of today; the principal and office (admin,
-- principal) may open any class. Marks are the report-card marks, as in report_results.
-- Status: "Needs help" when the average is under 50%, attendance under 85% or the average fell 10 points
-- or more; "Watch" when the average is under 60%, attendance under 90%, the average fell 5 points or more,
-- or under 75% of homework was handed in; otherwise "On track". With no marks and no registers: "No data yet".
-- Attendance counts towards the status only once a pupil has 5 or more recorded days.

CREATE OR REPLACE FUNCTION public.report_my_class(p_school_id UUID, p_class_id UUID DEFAULT NULL, p_stream_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_tz TEXT;
  v_leader BOOLEAN;
  v_me UUID;
  v_class UUID := p_class_id;
  v_stream UUID := p_stream_id;
  v_from DATE;
  v_prev_from DATE;
  v_prev_to DATE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  v_leader := p_school_id IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal']));
  v_me := public.current_employee_id_for_school(p_school_id);
  v_today := private.school_today(p_school_id);
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = p_school_id;

  IF v_class IS NULL AND v_me IS NOT NULL THEN
    SELECT ct.class_id, ct.stream_id INTO v_class, v_stream FROM public.class_teachers ct
    WHERE ct.school_id = p_school_id AND ct.teacher_id = v_me
      AND ct.effective_from <= v_today AND (ct.effective_to IS NULL OR ct.effective_to > v_today)
    ORDER BY ct.effective_from DESC LIMIT 1;
  END IF;

  IF NOT v_leader THEN
    IF v_me IS NULL OR v_class IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.class_teachers ct
      WHERE ct.school_id = p_school_id AND ct.teacher_id = v_me AND ct.class_id = v_class
        AND ct.stream_id IS NOT DISTINCT FROM v_stream
        AND ct.effective_from <= v_today AND (ct.effective_to IS NULL OR ct.effective_to > v_today)) THEN
      RAISE EXCEPTION 'This report is for the class teacher of the class, the principal and the school office.' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF v_class IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.classes WHERE id = v_class AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'That class is not part of this school.' USING ERRCODE = '42501';
  END IF;
  IF v_stream IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.streams WHERE id = v_stream AND class_id = v_class) THEN
    RAISE EXCEPTION 'That stream is not part of this class.' USING ERRCODE = '42501';
  END IF;

  -- This term so far, compared with the term before (else the same number of days before).
  SELECT tm.start_date INTO v_from FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND v_today BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;
  v_from := COALESCE(v_from, v_today - 90);
  SELECT tm.start_date, tm.end_date INTO v_prev_from, v_prev_to FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND tm.end_date < v_from ORDER BY tm.end_date DESC LIMIT 1;
  IF v_prev_from IS NULL THEN
    v_prev_to := v_from - 1;
    v_prev_from := v_prev_to - (v_today - v_from);
  END IF;

  RETURN (
    WITH options AS (
      SELECT c.id AS class_id, st.id AS stream_id, c.name || COALESCE(' ' || st.name, '') AS label, c.name AS class_name
      FROM public.classes c LEFT JOIN public.streams st ON st.class_id = c.id
      WHERE c.school_id = p_school_id AND c.archived_at IS NULL AND v_leader
    ),
    pupils AS (
      SELECT DISTINCT ON (en.student_id) en.student_id, en.stream_id, p.first_name || ' ' || p.last_name AS name
      FROM public.student_enrolments en
      JOIN public.students s ON s.id = en.student_id
      JOIN public.people p ON p.id = s.person_id
      WHERE en.school_id = p_school_id AND en.status = 'active' AND en.class_id = v_class
        AND (v_stream IS NULL OR en.stream_id = v_stream)
      ORDER BY en.student_id, en.created_at DESC
    ),
    attendance AS (
      SELECT r.student_id, count(*) AS recorded, count(*) FILTER (WHERE r.status IN ('present', 'late')) AS present
      FROM public.student_attendance_records r JOIN pupils p ON p.student_id = r.student_id
      WHERE r.school_id = p_school_id AND r.date BETWEEN v_from AND v_today
      GROUP BY 1
    ),
    homework AS (
      SELECT p.student_id,
             count(*) FILTER (WHERE COALESCE(sb.participation_status, 'expected') = 'expected') AS set_count,
             count(*) FILTER (WHERE COALESCE(sb.participation_status, 'expected') = 'expected'
                              AND (sb.submission_status IN ('submitted', 'late')
                                   OR EXISTS (SELECT 1 FROM public.learning_results lr WHERE lr.assignment_id = a.id AND lr.student_id = p.student_id AND lr.superseded_by IS NULL))) AS done
      FROM pupils p
      JOIN public.assignments a ON a.school_id = p_school_id AND a.class_id = v_class
        AND (a.stream_id IS NULL OR a.stream_id = p.stream_id)
        AND a.status IN ('published', 'closed')
        AND COALESCE(a.due_date, a.assigned_date) BETWEEN v_from AND v_today
      LEFT JOIN public.student_submissions sb ON sb.assignment_id = a.id AND sb.student_id = p.student_id
      GROUP BY 1
    ),
    marks AS (
      SELECT lr.student_id, COALESCE(q.subject_id, a.subject_id, es.subject_id) AS subject_id,
             CASE WHEN d.day BETWEEN v_from AND v_today THEN 'now' ELSE 'before' END AS period,
             100.0 * lr.score / lr.max_score AS pct
      FROM public.learning_results lr
      JOIN pupils p ON p.student_id = lr.student_id
      CROSS JOIN LATERAL (SELECT (COALESCE(lr.marked_at, lr.created_at) AT TIME ZONE v_tz)::date AS day) d
      LEFT JOIN public.learning_quizzes q ON q.id = lr.quiz_id
      LEFT JOIN public.assignments a ON a.id = lr.assignment_id
      LEFT JOIN public.exam_marks em ON em.learning_result_id = lr.id
      LEFT JOIN public.exam_sittings es ON es.id = em.sitting_id
      WHERE lr.school_id = p_school_id AND lr.superseded_by IS NULL AND lr.score IS NOT NULL AND lr.max_score > 0
        AND (d.day BETWEEN v_from AND v_today OR d.day BETWEEN v_prev_from AND v_prev_to)
    ),
    averages AS (
      SELECT student_id,
             avg(pct) FILTER (WHERE period = 'now') AS now_pct,
             avg(pct) FILTER (WHERE period = 'before') AS before_pct
      FROM (SELECT student_id, subject_id, period, avg(pct) AS pct FROM marks WHERE subject_id IS NOT NULL GROUP BY 1, 2, 3) x
      GROUP BY 1
    ),
    pupil_rows AS (
      SELECT p.student_id, p.name,
             CASE WHEN at.recorded > 0 THEN round(100.0 * at.present / at.recorded, 0) END AS attendance,
             COALESCE(at.recorded, 0) AS recorded_days,
             COALESCE(h.set_count, 0) AS homework_set, COALESCE(h.done, 0) AS homework_done,
             round(av.now_pct, 0) AS average, round(av.before_pct, 0) AS previous
      FROM pupils p
      LEFT JOIN attendance at ON at.student_id = p.student_id
      LEFT JOIN homework h ON h.student_id = p.student_id
      LEFT JOIN averages av ON av.student_id = p.student_id
    ),
    rated AS (
      SELECT r.*,
        CASE
          WHEN r.average IS NULL AND r.attendance IS NULL THEN 'no_data'
          WHEN r.average < 50 OR (r.recorded_days >= 5 AND r.attendance < 85) OR (r.average - r.previous) <= -10 THEN 'needs_help'
          WHEN r.average < 60 OR (r.recorded_days >= 5 AND r.attendance < 90) OR (r.average - r.previous) <= -5
               OR (r.homework_set > 0 AND r.homework_done * 4 < r.homework_set * 3) THEN 'watch'
          ELSE 'on_track'
        END AS status
      FROM pupil_rows r
    )
    SELECT jsonb_build_object(
      'from', v_from, 'to', v_today, 'previousFrom', v_prev_from, 'previousTo', v_prev_to,
      'classId', v_class, 'streamId', v_stream,
      'label', (SELECT c.name || COALESCE(' ' || st.name, '') FROM public.classes c LEFT JOIN public.streams st ON st.id = v_stream WHERE c.id = v_class),
      'classTeacher', (SELECT pe.first_name || ' ' || pe.last_name FROM public.class_teachers ct
                       JOIN public.employees e ON e.id = ct.teacher_id JOIN public.people pe ON pe.id = e.person_id
                       WHERE ct.school_id = p_school_id AND ct.class_id = v_class AND ct.stream_id IS NOT DISTINCT FROM v_stream
                         AND ct.effective_from <= v_today AND (ct.effective_to IS NULL OR ct.effective_to > v_today)
                       ORDER BY ct.effective_from DESC LIMIT 1),
      'canChoose', v_leader,
      'options', COALESCE((SELECT jsonb_agg(jsonb_build_object('classId', o.class_id, 'streamId', o.stream_id, 'label', o.label, 'className', o.class_name) ORDER BY o.label) FROM options o), '[]'::jsonb),
      'counts', jsonb_build_object(
        'onTrack', (SELECT count(*) FROM rated WHERE status = 'on_track'),
        'watch', (SELECT count(*) FROM rated WHERE status = 'watch'),
        'needsHelp', (SELECT count(*) FROM rated WHERE status = 'needs_help'),
        'noData', (SELECT count(*) FROM rated WHERE status = 'no_data')),
      'pupils', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('studentId', r.student_id, 'name', r.name, 'attendance', r.attendance, 'recordedDays', r.recorded_days,
                                            'homeworkSet', r.homework_set, 'homeworkDone', r.homework_done,
                                            'average', r.average, 'previous', r.previous, 'status', r.status)
                         ORDER BY CASE r.status WHEN 'needs_help' THEN 0 WHEN 'watch' THEN 1 WHEN 'on_track' THEN 2 ELSE 3 END, r.average ASC NULLS LAST, r.name)
        FROM rated r), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_my_class(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_my_class(UUID, UUID, UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
