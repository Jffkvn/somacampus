-- Reads for teacher forms (plan step 4): what I teach now, and which pupils of an exam sitting I may mark.
-- Both follow the same rule as the write checks in 20261021000003 (i_teach / i_may_mark).

-- What the signed-in member of staff teaches now: class, stream (NULL = whole class without streams), subject.
CREATE OR REPLACE FUNCTION public.my_teaching(p_school_id UUID)
RETURNS TABLE (class_id UUID, stream_id UUID, subject_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ta.class_id, ta.stream_id, ta.subject_id
  FROM public.teaching_allocations ta
  WHERE ta.school_id = p_school_id
    AND ta.teacher_id = public.current_employee_id_for_school(p_school_id)
    AND ta.status = 'approved'
    AND ta.effective_from <= CURRENT_DATE AND (ta.effective_to IS NULL OR ta.effective_to >= CURRENT_DATE);
$$;
REVOKE ALL ON FUNCTION public.my_teaching(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_teaching(UUID) TO authenticated;

-- Pupils of a sitting the signed-in member of staff may mark (all of them for the principal or office).
CREATE OR REPLACE FUNCTION public.my_markable_pupils(p_sitting_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT en.student_id
  FROM public.exam_sittings es
  JOIN public.student_enrolments en ON en.class_id = es.class_id AND en.status = 'active'
  WHERE es.id = p_sitting_id
    AND public.is_school_staff_role(es.school_id, 'admin', 'principal', 'teacher')
    AND public.i_may_mark(es.id, en.student_id);
$$;
REVOKE ALL ON FUNCTION public.my_markable_pupils(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_markable_pupils(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
