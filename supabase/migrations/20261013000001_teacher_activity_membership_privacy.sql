-- Owner-approved privacy contract: teachers and parents see membership only.
-- Office clearance/payment basis remains available to finance roles.
BEGIN;

CREATE OR REPLACE FUNCTION public.can_view_activity_membership(p_school_id UUID, p_student_id UUID, p_scope TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND p_scope IN ('class', 'family') AND (
    public.has_school_finance_access(p_school_id)
    OR EXISTS (
      SELECT 1
      FROM public.student_enrolments se
      JOIN public.classes c ON c.id = se.class_id AND c.school_id = se.school_id
      WHERE se.school_id = p_school_id AND se.student_id = p_student_id
        AND se.status = 'active'
        AND se.start_date <= CURRENT_DATE
        AND (se.end_date IS NULL OR se.end_date >= CURRENT_DATE)
        AND (
          (p_scope = 'class' AND EXISTS (
            SELECT 1 FROM public.class_teachers ct
            JOIN public.employees e ON e.id = ct.teacher_id AND e.school_id = ct.school_id AND e.status = 'active'
            JOIN public.people p ON p.id = e.person_id AND p.auth_user_id = auth.uid()
            JOIN public.user_roles ur ON ur.user_id = p.auth_user_id AND ur.school_id = ct.school_id AND ur.role_id = 'teacher'
            WHERE ct.school_id = p_school_id AND ct.class_id = se.class_id
              -- Stream responsibility never expands to unknown/other streams.
              AND (ct.stream_id IS NULL OR ct.stream_id = se.stream_id)
              AND ct.effective_from <= CURRENT_DATE
              -- class_teachers uses half-open intervals since 20260922000020.
              AND (ct.effective_to IS NULL OR ct.effective_to > CURRENT_DATE)
          ))
          OR (p_scope = 'family' AND EXISTS (
            SELECT 1 FROM public.student_guardians sg
            JOIN public.people p ON p.id = sg.guardian_person_id AND p.auth_user_id = auth.uid()
            WHERE sg.student_id = se.student_id
          ))
        )
    )
  );
$$;
REVOKE ALL ON FUNCTION public.can_view_activity_membership(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_activity_membership(UUID, UUID, TEXT) TO authenticated;

-- RLS is row based: a membership-only SELECT list is not enough while these
-- tables are directly readable. Close both the original and guardian policies.
DROP POLICY IF EXISTS activity_clearances_read ON public.activity_clearances;
DROP POLICY IF EXISTS activity_clearances_guardian_read ON public.activity_clearances;
DROP POLICY IF EXISTS activity_clearances_finance_read ON public.activity_clearances;
CREATE POLICY activity_clearances_finance_read ON public.activity_clearances
  FOR SELECT TO authenticated USING (public.has_school_finance_access(school_id));

DROP POLICY IF EXISTS activity_enrolments_read_all ON public.activity_enrolments;
DROP POLICY IF EXISTS activity_enrolments_guardian_read ON public.activity_enrolments;
DROP POLICY IF EXISTS activity_enrolments_finance_read ON public.activity_enrolments;
CREATE POLICY activity_enrolments_finance_read ON public.activity_enrolments
  FOR SELECT TO authenticated USING (public.has_school_finance_access(school_id));

-- Restrictive policies close any accidentally inherited permissive SELECT
-- policy too. Finance writes/procedures and archive history stay intact.
DROP POLICY IF EXISTS activity_clearances_finance_only ON public.activity_clearances;
CREATE POLICY activity_clearances_finance_only ON public.activity_clearances
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.has_school_finance_access(school_id))
  WITH CHECK (public.has_school_finance_access(school_id));
DROP POLICY IF EXISTS activity_enrolments_finance_only ON public.activity_enrolments;
CREATE POLICY activity_enrolments_finance_only ON public.activity_enrolments
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.has_school_finance_access(school_id))
  WITH CHECK (public.has_school_finance_access(school_id));

CREATE OR REPLACE FUNCTION public.get_activity_memberships(
  p_school_id UUID, p_activity_id UUID DEFAULT NULL,
  p_student_id UUID DEFAULT NULL, p_term_id UUID DEFAULT NULL, p_scope TEXT DEFAULT 'family'
)
RETURNS TABLE (
  student_id UUID, student_name TEXT, class_name TEXT, stream_name TEXT,
  activity_id UUID, activity_name TEXT, membership_status TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT ae.student_id, concat_ws(' ', p.first_name, p.last_name),
         se.class_name, se.stream_name, a.id, a.name, ae.status
  FROM public.activity_enrolments ae
  JOIN public.school_activities a ON a.id = ae.activity_id AND a.school_id = ae.school_id
  JOIN public.students s ON s.id = ae.student_id
  JOIN public.people p ON p.id = s.person_id
  LEFT JOIN LATERAL (
    SELECT c.name AS class_name, st.name AS stream_name
    FROM public.student_enrolments e
    JOIN public.classes c ON c.id = e.class_id AND c.school_id = e.school_id
    LEFT JOIN public.streams st ON st.id = e.stream_id AND st.class_id = e.class_id
    WHERE e.school_id = ae.school_id AND e.student_id = ae.student_id
      AND e.status = 'active' AND e.start_date <= CURRENT_DATE
      AND (e.end_date IS NULL OR e.end_date >= CURRENT_DATE)
    ORDER BY e.start_date DESC LIMIT 1
  ) se ON true
  WHERE ae.school_id = p_school_id
    AND (p_activity_id IS NULL OR ae.activity_id = p_activity_id)
    AND (p_student_id IS NULL OR ae.student_id = p_student_id)
    AND (p_term_id IS NULL OR a.term_id = p_term_id)
    AND a.status <> 'cancelled'
    AND public.can_view_activity_membership(ae.school_id, ae.student_id, p_scope)
  ORDER BY a.name, p.first_name, p.last_name, ae.student_id;
$$;
REVOKE ALL ON FUNCTION public.get_activity_memberships(UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_activity_memberships(UUID, UUID, UUID, UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_activity_membership_activities(p_school_id UUID, p_term_id UUID DEFAULT NULL, p_scope TEXT DEFAULT 'class')
RETURNS TABLE (
  id UUID, school_id UUID, academic_year_id UUID, term_id UUID,
  name TEXT, category TEXT, capacity INTEGER, status TEXT, enrolled_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT a.id, a.school_id, a.academic_year_id, a.term_id, a.name,
         a.category, a.capacity, a.status,
         count(*) FILTER (WHERE ae.status = 'enrolled')
  FROM public.school_activities a
  JOIN public.activity_enrolments ae ON ae.activity_id = a.id AND ae.school_id = a.school_id
  WHERE a.school_id = p_school_id AND (p_term_id IS NULL OR a.term_id = p_term_id)
    AND a.status <> 'cancelled'
    AND public.can_view_activity_membership(ae.school_id, ae.student_id, p_scope)
  GROUP BY a.id ORDER BY a.name;
$$;
REVOKE ALL ON FUNCTION public.get_activity_membership_activities(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_activity_membership_activities(UUID, UUID, TEXT) TO authenticated;

-- Raw activity rows contain fee_amount. Non-finance roles read only the safe
-- summary RPC above; parent charges and receipts retain their existing RLS.
DROP POLICY IF EXISTS school_activities_read_all ON public.school_activities;
DROP POLICY IF EXISTS school_activities_guardian_read ON public.school_activities;
DROP POLICY IF EXISTS school_activities_finance_read ON public.school_activities;
CREATE POLICY school_activities_finance_read ON public.school_activities
  FOR SELECT TO authenticated USING (public.has_school_finance_access(school_id));
DROP POLICY IF EXISTS school_activities_finance_only ON public.school_activities;
CREATE POLICY school_activities_finance_only ON public.school_activities
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.has_school_finance_access(school_id))
  WITH CHECK (public.has_school_finance_access(school_id));

COMMIT;
