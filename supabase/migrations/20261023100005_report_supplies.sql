-- Reports, batch 5a (plan: docs/plans/2026-10-23-reports-plan.md; mockups: Reports: proposal, "Supplies").
-- report_supplies: stock running low with how long it will last, supply requests, what was given out,
-- and what deliveries cost, for a term (default: the term running today). Principal and office only
-- (admin, principal: the people who run the store), through private.require_report_access.

CREATE OR REPLACE FUNCTION public.report_supplies(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_today DATE;
  v_tz TEXT;
  v_from DATE := p_from;
  v_to DATE;
BEGIN
  PERFORM private.require_report_access(p_school_id);
  v_today := private.school_today(p_school_id);
  SELECT COALESCE(NULLIF(timezone, ''), 'Africa/Kampala') INTO v_tz FROM public.schools WHERE id = p_school_id;
  v_to := LEAST(COALESCE(p_to, v_today), v_today);
  IF v_from IS NULL THEN
    SELECT tm.start_date INTO v_from FROM public.terms tm JOIN public.academic_years ay ON ay.id = tm.academic_year_id
    WHERE ay.school_id = p_school_id AND v_to BETWEEN tm.start_date AND tm.end_date ORDER BY tm.start_date DESC LIMIT 1;
    v_from := COALESCE(v_from, v_to - 90);
  END IF;

  RETURN (
    WITH issued AS (
      SELECT m.consumable_id, -m.quantity AS qty, (m.created_at AT TIME ZONE v_tz)::date AS day, m.reference_id
      FROM public.stock_movements m
      WHERE m.school_id = p_school_id AND m.movement_type = 'issuance'
    ),
    -- Use per week over the last four weeks, for "lasts about".
    weekly_use AS (
      SELECT consumable_id, sum(qty) / 4.0 AS per_week FROM issued WHERE day > v_today - 28 GROUP BY 1
    ),
    requests AS (
      SELECT r.id, r.status, r.requested_date, r.created_at, p.first_name || ' ' || p.last_name AS requester,
             r.requester_id,
             (SELECT string_agg(c.name || ', ' || l.requested_qty, '; ' ORDER BY c.name)
              FROM public.stock_request_lines l JOIN public.consumables c ON c.id = l.consumable_id
              WHERE l.request_id = r.id) AS items
      FROM public.stock_requests r JOIN public.people p ON p.id = r.requester_id
      WHERE r.school_id = p_school_id AND r.status <> 'draft'
    )
    SELECT jsonb_build_object(
      'from', v_from, 'to', v_to,
      'lowStock', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('consumableId', c.id, 'name', c.name, 'unit', c.unit, 'left', c.current_quantity,
                                            'reorderLevel', c.reorder_level, 'perWeek', round(w.per_week, 1),
                                            'weeksLeft', CASE WHEN w.per_week > 0 THEN round(c.current_quantity / w.per_week, 1) END)
                         ORDER BY CASE WHEN w.per_week > 0 THEN c.current_quantity / w.per_week END ASC NULLS LAST, c.current_quantity, c.name)
        FROM public.consumables c LEFT JOIN weekly_use w ON w.consumable_id = c.id
        WHERE c.school_id = p_school_id AND c.current_quantity <= c.reorder_level), '[]'::jsonb),
      'itemsTracked', (SELECT count(*) FROM public.consumables WHERE school_id = p_school_id),
      'requestsWaiting', (SELECT count(*) FROM requests WHERE status = 'pending'),
      'oldestWaitingDays', (SELECT v_today - min(requested_date) FROM requests WHERE status = 'pending'),
      'givenOut', (SELECT COALESCE(sum(qty), 0) FROM issued WHERE day BETWEEN v_from AND v_to),
      'givenOutTo', (SELECT count(DISTINCT r.requester_id) FROM issued i JOIN requests r ON r.id = i.reference_id WHERE i.day BETWEEN v_from AND v_to),
      'deliveriesCost', (SELECT COALESCE(sum(l.quantity * COALESCE(l.unit_cost, 0)), 0)
                         FROM public.stock_receipt_lines l JOIN public.stock_receipts sr ON sr.id = l.receipt_id
                         WHERE sr.school_id = p_school_id AND sr.received_date BETWEEN v_from AND v_to),
      'mostUsed', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('name', x.name, 'unit', x.unit, 'qty', x.qty) ORDER BY x.qty DESC, x.name)
        FROM (SELECT c.name, c.unit, sum(i.qty) AS qty FROM issued i JOIN public.consumables c ON c.id = i.consumable_id
              WHERE i.day BETWEEN v_from AND v_to GROUP BY c.name, c.unit ORDER BY 3 DESC LIMIT 5) x), '[]'::jsonb),
      'requests', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', x.id, 'requester', x.requester, 'items', x.items, 'status', x.status,
                                            'requestedDate', x.requested_date, 'daysWaiting', CASE WHEN x.status = 'pending' THEN v_today - x.requested_date END)
                         ORDER BY (x.status = 'pending') DESC, x.requested_date, x.created_at)
        FROM (SELECT * FROM requests WHERE status = 'pending' OR requested_date BETWEEN v_from AND v_to
              ORDER BY (status = 'pending') DESC, requested_date DESC LIMIT 12) x), '[]'::jsonb)
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.report_supplies(UUID, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_supplies(UUID, DATE, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
