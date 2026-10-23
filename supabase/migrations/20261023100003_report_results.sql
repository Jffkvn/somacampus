-- Reports, batch 3 (plan: docs/plans/2026-10-23-reports-plan.md; mockups: Reports: proposal, "Results").
-- report_results: average marks for the whole school or one class, by subject and by stream, with the
-- change since the period before. Uses the same marks as report cards: current (not superseded)
-- exam, quiz and homework results with a maximum mark. A pupil's subject average is the mean of their
-- percentages; class and school averages are the mean of pupils' subject averages.
-- Principal and office (admin, principal) only, through private.require_report_access.

CREATE OR REPLACE FUNCTION public.report_results(p_school_id UUID, p_class_id UUID DEFAULT NULL, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_tz TEXT;
  v_from DATE := p_from;
  v_to DATE;
  v_prev_from DATE;
  v_prev_to DATE;
BEGIN
  PERFORM private.require_report_access(p_school_id);
  IF p_class_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.classes WHERE id = p_class_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'That class is not part of this school.' USING ERRCODE = '42501';
  END IF;
  v_today := private.school_today(p_school_id);
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = p_school_id;
  v_to := LEAST(COALESCE(p_to, v_today), v_today);

  IF v_from IS NULL THEN
    -- This term so far, compared with the whole term before.
    SELECT tm.start_date INTO v_from FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
    WHERE ay.school_id = p_school_id AND v_to BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;
    v_from := COALESCE(v_from, v_to - 90);
    SELECT tm.start_date, tm.end_date INTO v_prev_from, v_prev_to FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
    WHERE ay.school_id = p_school_id AND tm.end_date < v_from ORDER BY tm.end_date DESC LIMIT 1;
  END IF;
  IF v_prev_from IS NULL THEN
    -- The same number of days just before.
    v_prev_to := v_from - 1;
    v_prev_from := v_prev_to - (v_to - v_from);
  END IF;

  RETURN (
    WITH pupils AS (
      SELECT DISTINCT ON (en.student_id) en.student_id, en.class_id, en.stream_id, c.name || COALESCE(' ' || st.name, '') AS label
      FROM public.student_enrolments en
      JOIN public.classes c ON c.id = en.class_id AND c.archived_at IS NULL
      LEFT JOIN public.streams st ON st.id = en.stream_id
      WHERE en.school_id = p_school_id AND en.status = 'active' AND (p_class_id IS NULL OR en.class_id = p_class_id)
      ORDER BY en.student_id, en.created_at DESC
    ),
    marks AS (
      SELECT lr.student_id, COALESCE(q.subject_id, a.subject_id, es.subject_id) AS subject_id,
             CASE WHEN d.day BETWEEN v_from AND v_to THEN 'now' ELSE 'before' END AS period,
             100.0 * lr.score / lr.max_score AS pct
      FROM public.learning_results lr
      JOIN pupils p ON p.student_id = lr.student_id
      CROSS JOIN LATERAL (SELECT (COALESCE(lr.marked_at, lr.created_at) AT TIME ZONE v_tz)::date AS day) d
      LEFT JOIN public.learning_quizzes q ON q.id = lr.quiz_id
      LEFT JOIN public.assignments a ON a.id = lr.assignment_id
      LEFT JOIN public.exam_marks em ON em.learning_result_id = lr.id
      LEFT JOIN public.exam_sittings es ON es.id = em.sitting_id
      WHERE lr.school_id = p_school_id AND lr.superseded_by IS NULL
        AND lr.score IS NOT NULL AND lr.max_score > 0
        AND (d.day BETWEEN v_from AND v_to OR d.day BETWEEN v_prev_from AND v_prev_to)
    ),
    pupil_subject AS (
      SELECT student_id, subject_id, period, avg(pct) AS pct, count(*) AS n
      FROM marks WHERE subject_id IS NOT NULL GROUP BY 1, 2, 3
    ),
    pupil_overall AS (
      SELECT student_id,
             avg(pct) FILTER (WHERE period = 'now') AS now_pct,
             avg(pct) FILTER (WHERE period = 'before') AS before_pct
      FROM pupil_subject GROUP BY 1
    ),
    subject_rows AS (
      SELECT ps.subject_id, s.name,
             round(avg(ps.pct) FILTER (WHERE ps.period = 'now'), 1) AS average,
             round(avg(ps.pct) FILTER (WHERE ps.period = 'before'), 1) AS previous,
             count(DISTINCT ps.student_id) FILTER (WHERE ps.period = 'now') AS pupils,
             COALESCE(sum(ps.n) FILTER (WHERE ps.period = 'now'), 0) AS marks
      FROM pupil_subject ps JOIN public.subjects s ON s.id = ps.subject_id
      GROUP BY ps.subject_id, s.name
    ),
    group_rows AS (
      SELECT p.class_id, p.stream_id, p.label,
             round(avg(ps.pct) FILTER (WHERE ps.period = 'now'), 1) AS average,
             round(avg(ps.pct) FILTER (WHERE ps.period = 'before'), 1) AS previous
      FROM pupil_subject ps JOIN pupils p ON p.student_id = ps.student_id
      GROUP BY p.class_id, p.stream_id, p.label
    )
    SELECT jsonb_build_object(
      'from', v_from, 'to', v_to, 'previousFrom', v_prev_from, 'previousTo', v_prev_to,
      'classId', p_class_id,
      'classes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                           FROM public.classes c WHERE c.school_id = p_school_id AND c.archived_at IS NULL), '[]'::jsonb),
      'marks', (SELECT count(*) FROM marks WHERE period = 'now' AND subject_id IS NOT NULL),
      'average', (SELECT round(avg(pct), 1) FROM pupil_subject WHERE period = 'now'),
      'previousAverage', (SELECT round(avg(pct), 1) FROM pupil_subject WHERE period = 'before'),
      'pupilsCompared', (SELECT count(*) FROM pupil_overall WHERE now_pct IS NOT NULL AND before_pct IS NOT NULL),
      'pupilsImproved', (SELECT count(*) FROM pupil_overall WHERE now_pct > before_pct),
      'pupilsWentDown', (SELECT count(*) FROM pupil_overall WHERE now_pct < before_pct),
      'bySubject', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('subjectId', sr.subject_id, 'name', sr.name, 'average', sr.average, 'previous', sr.previous,
                                            'pupils', sr.pupils, 'marks', sr.marks,
                                            'teachers', COALESCE((
                                              SELECT jsonb_agg(DISTINCT pe.first_name || ' ' || pe.last_name)
                                              FROM public.teaching_allocations ta
                                              JOIN public.employees e ON e.id = ta.teacher_id
                                              JOIN public.people pe ON pe.id = e.person_id
                                              WHERE ta.school_id = p_school_id AND ta.subject_id = sr.subject_id AND ta.status = 'approved'
                                                AND ta.effective_from <= v_today AND (ta.effective_to IS NULL OR ta.effective_to >= v_today)
                                                AND (p_class_id IS NULL OR ta.class_id = p_class_id)), '[]'::jsonb))
                         ORDER BY sr.average DESC NULLS LAST, sr.name)
        FROM subject_rows sr), '[]'::jsonb),
      'byGroup', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('classId', g.class_id, 'streamId', g.stream_id, 'label', g.label, 'average', g.average, 'previous', g.previous)
                         ORDER BY g.average DESC NULLS LAST, g.label)
        FROM group_rows g), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_results(UUID, UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_results(UUID, UUID, DATE, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
