-- people RLS recursion fix: resolve identities in SECURITY DEFINER helpers
-- (bypass RLS) so policies never join public.people.

CREATE OR REPLACE FUNCTION public.my_person_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.people WHERE auth_user_id = auth.uid() LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.my_person_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_person_id() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_family_person_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT x.id), '{}'::uuid[])
  FROM (
    SELECT p.id AS id FROM public.people p WHERE p.auth_user_id = auth.uid()
    UNION
    SELECT sg.guardian_person_id AS id FROM public.student_guardians sg
    JOIN public.students s ON s.id = sg.student_id
    WHERE s.person_id = public.my_person_id()
    UNION
    SELECT s.person_id AS id FROM public.students s
    JOIN public.student_guardians sg ON sg.student_id = s.id
    WHERE sg.guardian_person_id = public.my_person_id()
  ) AS x(id);
$$;
REVOKE ALL ON FUNCTION public.my_family_person_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_family_person_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.my_student_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT s.id), '{}'::uuid[])
  FROM public.students s
  WHERE s.person_id = public.my_person_id()
     OR s.id IN (
       SELECT sg.student_id FROM public.student_guardians sg
       WHERE sg.guardian_person_id = public.my_person_id()
     );
$$;
REVOKE ALL ON FUNCTION public.my_student_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.my_student_ids() TO authenticated;

DROP POLICY IF EXISTS people_guardian_family_read ON public.people;
DROP POLICY IF EXISTS people_self_read ON public.people;
DROP POLICY IF EXISTS people_staff_read ON public.people;
DROP POLICY IF EXISTS people_student_staff_read ON public.people;

CREATE POLICY people_self_or_family ON public.people FOR SELECT TO authenticated
  USING (id = ANY (public.my_family_person_ids()));

CREATE POLICY people_staff_read ON public.people FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.employees e
      WHERE e.person_id = people.id
        AND public.is_school_staff_role(e.school_id, 'admin', 'principal', 'teacher', 'bursar')
    )
    OR EXISTS (
      SELECT 1 FROM public.student_enrolments se
      JOIN public.students s ON s.id = se.student_id
      WHERE s.person_id = people.id
        AND se.status = 'active'
        AND public.is_school_staff_role(se.school_id, 'admin', 'principal', 'teacher', 'bursar')
    )
  );

-- learning_results read without people recursion
DROP POLICY IF EXISTS learning_results_scoped_read ON public.learning_results;
CREATE POLICY learning_results_scoped_read ON public.learning_results FOR SELECT TO authenticated
  USING (
    public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher', 'bursar')
    OR student_id = ANY (public.my_student_ids())
  );
