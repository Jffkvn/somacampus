-- Teacher-first pilot: teachers can read their school's active curriculum
-- selection and subject mappings. Existing principal/admin write policies stay.
-- Curriculum reference metadata contains no pupil/personnel/financial records.
DROP POLICY IF EXISTS school_adoptions_teacher_select ON public.school_curriculum_adoptions;
CREATE POLICY school_adoptions_teacher_select ON public.school_curriculum_adoptions
FOR SELECT TO authenticated USING (
  status = 'active' AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = school_curriculum_adoptions.school_id
      AND ur.role_id = 'teacher'
  )
);
DROP POLICY IF EXISTS school_subject_maps_teacher_select ON public.school_curriculum_subject_maps;
CREATE POLICY school_subject_maps_teacher_select ON public.school_curriculum_subject_maps
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.school_id = school_curriculum_subject_maps.school_id
      AND ur.role_id = 'teacher')
  AND EXISTS (SELECT 1 FROM public.school_curriculum_adoptions a
    WHERE a.id = school_curriculum_subject_maps.adoption_id
      AND a.school_id = school_curriculum_subject_maps.school_id AND a.status = 'active')
);
