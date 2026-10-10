-- Tighten leftover USING(true) contact/role reads (GPT 6 Sol).
-- employees: staff of same school, or self.
-- user_roles: self only (role resolution RPC is SECURITY DEFINER).

DROP POLICY IF EXISTS employees_auth_read ON public.employees;
CREATE POLICY employees_self_or_school_staff ON public.employees FOR SELECT TO authenticated
  USING (
    person_id = public.my_person_id()
    OR public.is_school_staff_role(school_id, 'admin', 'principal', 'teacher', 'bursar')
  );

DROP POLICY IF EXISTS user_roles_auth_read ON public.user_roles;
CREATE POLICY user_roles_self_read ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid());
