-- Lesson records (what was taught, the lesson note) are for school leadership and
-- the teachers of that class, not for parents. Parents see only notes written
-- about their own child (teacher_observations shared with parents).
-- Readers: the school's principal or admin, the teacher who recorded the lesson,
-- and teachers assigned to that class and subject (so a cover teacher sees the
-- previous lesson).

DROP POLICY IF EXISTS lessons_select_policy ON public.lessons;
CREATE POLICY lessons_select_policy ON public.lessons
  FOR SELECT TO authenticated
  USING (
    public.is_school_academic_manager(school_id)
    OR EXISTS (
      SELECT 1 FROM public.employees e JOIN public.people p ON p.id = e.person_id
      WHERE p.auth_user_id = auth.uid() AND e.school_id = lessons.school_id
        AND (e.id = lessons.teacher_id OR EXISTS (
          SELECT 1 FROM public.teaching_allocations ta
          WHERE ta.teacher_id = e.id AND ta.school_id = lessons.school_id AND ta.class_id = lessons.class_id
            AND ta.subject_id = lessons.subject_id AND ta.status IN ('approved', 'active')))
    )
  );

NOTIFY pgrst, 'reload schema';
