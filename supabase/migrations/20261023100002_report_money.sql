-- Reports, batch 2 (plan: docs/plans/2026-10-23-reports-plan.md; mockups: Reports: proposal, "Money by class").
-- report_money: fees expected, received and still owed for one term, by class and stream, who owes,
-- and the term's spending. Finance access only (admin, principal, bursar). SomaCampus records what the
-- school received; it never holds money.

CREATE OR REPLACE FUNCTION public.report_money(p_school_id UUID, p_term_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_term RECORD;
  v_prev RECORD;
  v_prev_rate NUMERIC;
  v_received NUMERIC;
  v_payroll NUMERIC;
  v_expenses NUMERIC;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  IF p_school_id NOT IN (SELECT private.my_role_school_ids(ARRAY['admin', 'principal', 'bursar'])) THEN
    RAISE EXCEPTION 'Only the principal, the school office or the bursar can see the money report.' USING ERRCODE = '42501';
  END IF;
  v_today := private.school_today(p_school_id);

  -- The chosen term, else the term running today, else the term marked current, else the latest.
  SELECT tm.id, tm.name, tm.start_date, tm.end_date, tm.academic_year_id INTO v_term
  FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND (p_term_id IS NULL OR tm.id = p_term_id)
  ORDER BY (tm.id = p_term_id) DESC NULLS LAST, (v_today BETWEEN tm.start_date AND tm.end_date) DESC, tm.is_current DESC, tm.start_date DESC
  LIMIT 1;
  IF v_term.id IS NULL THEN
    IF p_term_id IS NOT NULL THEN
      RAISE EXCEPTION 'That term is not part of this school.' USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object('term', NULL, 'terms', '[]'::jsonb);
  END IF;

  -- The term before, for comparison: its share collected.
  SELECT tm.id INTO v_prev FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
  WHERE ay.school_id = p_school_id AND tm.end_date < v_term.start_date ORDER BY tm.end_date DESC LIMIT 1;
  IF v_prev.id IS NOT NULL THEN
    SELECT CASE WHEN sum(assessed_amount) > 0 THEN round(100.0 * sum(paid_amount) / sum(assessed_amount), 1) END INTO v_prev_rate
    FROM public.student_fee_accounts WHERE school_id = p_school_id AND term_id = v_prev.id;
  END IF;

  SELECT COALESCE(sum(paid_amount), 0) INTO v_received FROM public.student_fee_accounts WHERE school_id = p_school_id AND term_id = v_term.id;
  -- Staff pay counts the school's NSSF share, as on the school cockpit; only approved or finalised runs.
  SELECT COALESCE(sum(r.total_gross + r.total_nssf_employer), 0) INTO v_payroll
  FROM public.school_payroll_runs r JOIN public.payroll_periods pp ON pp.id = r.period_id
  WHERE r.school_id = p_school_id AND r.status IN ('approved', 'finalized')
    AND pp.period_start <= v_term.end_date AND pp.period_end >= v_term.start_date;
  SELECT COALESCE(sum(amount), 0) INTO v_expenses FROM public.school_expenses
  WHERE school_id = p_school_id AND status <> 'voided'
    AND (term_id = v_term.id OR (term_id IS NULL AND spent_on BETWEEN v_term.start_date AND v_term.end_date));

  RETURN (
    WITH acct AS (
      SELECT a.student_id, a.assessed_amount, a.paid_amount, GREATEST(a.balance, 0) AS owed,
             en.class_id, en.stream_id,
             COALESCE(c.name || COALESCE(' ' || st.name, ''), 'No class') AS label,
             p.first_name || ' ' || p.last_name AS name
      FROM public.student_fee_accounts a
      JOIN public.students s ON s.id = a.student_id
      JOIN public.people p ON p.id = s.person_id
      LEFT JOIN LATERAL (
        SELECT e.class_id, e.stream_id FROM public.student_enrolments e
        WHERE e.student_id = a.student_id AND e.school_id = p_school_id AND e.academic_year_id = v_term.academic_year_id
        ORDER BY (e.status = 'active') DESC, e.created_at DESC LIMIT 1
      ) en ON true
      LEFT JOIN public.classes c ON c.id = en.class_id
      LEFT JOIN public.streams st ON st.id = en.stream_id
      WHERE a.school_id = p_school_id AND a.term_id = v_term.id
    ),
    by_class AS (
      SELECT class_id, stream_id, label, count(*) AS pupils, sum(assessed_amount) AS expected, sum(paid_amount) AS received, sum(owed) AS owed,
             CASE WHEN sum(assessed_amount) > 0 THEN round(100.0 * sum(paid_amount) / sum(assessed_amount), 1) END AS rate
      FROM acct GROUP BY class_id, stream_id, label
    )
    SELECT jsonb_build_object(
      'term', jsonb_build_object('id', v_term.id, 'name', v_term.name, 'start', v_term.start_date, 'end', v_term.end_date),
      'terms', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', tm.id, 'name', ay.name || ' · ' || tm.name) ORDER BY tm.start_date DESC)
        FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id WHERE ay.school_id = p_school_id), '[]'::jsonb),
      'pupils', (SELECT count(*) FROM acct),
      'expected', (SELECT COALESCE(sum(assessed_amount), 0) FROM acct),
      'received', v_received,
      'owed', (SELECT COALESCE(sum(owed), 0) FROM acct),
      'pupilsOwing', (SELECT count(*) FROM acct WHERE owed > 0),
      'rate', (SELECT CASE WHEN sum(assessed_amount) > 0 THEN round(100.0 * sum(paid_amount) / sum(assessed_amount), 1) END FROM acct),
      'previousRate', v_prev_rate,
      -- Money received in the term's dates not yet used on a fee (shown on the Fees page as paid in advance).
      'notMatched', (SELECT COALESCE(sum(unallocated_amount), 0) FROM public.fee_payments
                     WHERE school_id = p_school_id AND status <> 'reversed' AND payment_date BETWEEN v_term.start_date AND v_term.end_date),
      'byClass', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('classId', class_id, 'streamId', stream_id, 'label', label, 'pupils', pupils,
                                            'expected', expected, 'received', received, 'owed', owed, 'rate', rate)
                         ORDER BY received DESC, label)
        FROM by_class), '[]'::jsonb),
      'owing', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('studentId', student_id, 'name', name, 'classId', class_id, 'streamId', stream_id, 'class', label, 'owed', owed)
                         ORDER BY owed DESC, name)
        FROM acct WHERE owed > 0), '[]'::jsonb),
      'spending', jsonb_build_object('payroll', v_payroll, 'expenses', v_expenses, 'receivedMinusSpent', v_received - v_payroll - v_expenses)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_money(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_money(UUID, UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
