-- Teacher resources include draft worksheets and teacher answer guides.
-- Pupils/parents receive their assigned work through assignments/submissions,
-- never the full teaching library. All existing broad OR policies must go.
DROP POLICY IF EXISTS school_resources_auth_read ON public.school_resources;
DROP POLICY IF EXISTS school_resources_staff_write ON public.school_resources;
DROP POLICY IF EXISTS school_resources_teaching_read ON public.school_resources;
DROP POLICY IF EXISTS school_resources_teaching_insert ON public.school_resources;
DROP POLICY IF EXISTS school_resources_teaching_update ON public.school_resources;

CREATE POLICY school_resources_teaching_read ON public.school_resources
FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.school_id = school_resources.school_id
    AND ur.role_id IN ('teacher', 'admin', 'principal')
));
CREATE POLICY school_resources_teaching_insert ON public.school_resources
FOR INSERT TO authenticated WITH CHECK (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.school_id = school_resources.school_id
    AND ur.role_id IN ('teacher', 'admin', 'principal')
));
CREATE POLICY school_resources_teaching_update ON public.school_resources
FOR UPDATE TO authenticated USING (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.school_id = school_resources.school_id
    AND ur.role_id IN ('teacher', 'admin', 'principal')
)) WITH CHECK (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.school_id = school_resources.school_id
    AND ur.role_id IN ('teacher', 'admin', 'principal')
));

-- No hard-delete policy; prevent destructive grants that bypass row policies.
REVOKE ALL ON TABLE public.school_resources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.school_resources TO authenticated;
