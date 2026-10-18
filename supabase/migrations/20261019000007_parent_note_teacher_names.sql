-- Parents see who wrote a note about their child (owner demo check, 18 October 2026). Parents may
-- not read staff records, so notes showed "Teacher". This returns the child's parent-visible notes
-- with the teacher's name only, and only to that child's parent while the child is at the school.

CREATE OR REPLACE FUNCTION public.get_child_teacher_notes(p_school_id UUID, p_student_id UUID)
RETURNS TABLE (id UUID, observation_text TEXT, observed_at TIMESTAMPTZ, subject_name TEXT, teacher_name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT o.id, o.observation_text, o.observed_at, s.name,
         NULLIF(trim(concat_ws(' ', p.first_name, p.last_name)), '')
  FROM public.teacher_observations o
  LEFT JOIN public.subjects s ON s.id = o.subject_id
  LEFT JOIN public.employees e ON e.id = o.teacher_id
  LEFT JOIN public.people p ON p.id = e.person_id
  WHERE o.school_id = p_school_id
    AND o.student_id = p_student_id
    AND o.visibility = 'parent_visible'
    AND p_student_id IN (SELECT public.current_guardian_student_ids_for_school(p_school_id))
  ORDER BY o.observed_at DESC
$$;
REVOKE ALL ON FUNCTION public.get_child_teacher_notes(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_child_teacher_notes(UUID, UUID) TO authenticated;
