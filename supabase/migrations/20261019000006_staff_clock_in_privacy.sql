-- Staff clock-ins are private to the school (owner request, 18 October 2026). Before this, any
-- signed-in person (parents, pupils, other schools) could read every school's clock-ins, and an
-- admin or principal of any school could add or change another school's.
--
-- Now: a staff member sees and records their own; the school's admin, principal and bursar (for
-- pay) see their own school's; the admin and principal may correct their own school's.

DROP POLICY IF EXISTS teacher_attendance_auth_read ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_read ON public.teacher_attendance FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id_for_school(school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal', 'bursar'));

DROP POLICY IF EXISTS teacher_attendance_auth_insert ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_insert ON public.teacher_attendance FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id_for_school(school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'));

DROP POLICY IF EXISTS teacher_attendance_auth_update ON public.teacher_attendance;
CREATE POLICY teacher_attendance_auth_update ON public.teacher_attendance FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id_for_school(school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'))
  WITH CHECK (employee_id = public.current_employee_id_for_school(school_id)
    OR public.is_school_staff_role(school_id, 'admin', 'principal'));
