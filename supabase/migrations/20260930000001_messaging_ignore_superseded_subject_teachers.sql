-- GPT P1: superseded subject_teachers rows still granted family messaging.
-- Same-date replacement collapses the old row onto that date; inclusive date
-- checks then still match. Require live projection (superseded_at IS NULL).

CREATE OR REPLACE FUNCTION public.is_authorised_parent_teacher_contact(
  p_teacher_person_id UUID,
  p_parent_person_id UUID,
  p_school_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    -- Leg 1: class-teacher -> class students -> guardians
    SELECT 1
    FROM public.employees e
    JOIN public.class_teachers ct
      ON ct.teacher_id = e.id
     AND ct.school_id = p_school_id
     AND ct.effective_from <= CURRENT_DATE
     AND (ct.effective_to IS NULL OR ct.effective_to >= CURRENT_DATE)
    JOIN public.student_enrolments se
      ON se.school_id = p_school_id
     AND se.class_id = ct.class_id
     AND (ct.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = ct.stream_id)
     AND se.status = 'active'
    JOIN public.student_guardians sg
      ON sg.student_id = se.student_id
     AND sg.guardian_person_id = p_parent_person_id
    WHERE e.person_id = p_teacher_person_id
      AND e.school_id = p_school_id
      AND e.status = 'active'
    UNION
    -- Leg 2: subject-teacher -> sections -> guardians (live projections only)
    SELECT 1
    FROM public.employees e
    JOIN public.subject_teachers st
      ON st.teacher_id = e.id
     AND st.school_id = p_school_id
     AND st.superseded_at IS NULL
     AND st.effective_from <= CURRENT_DATE
     AND (st.effective_to IS NULL OR st.effective_to >= CURRENT_DATE)
    JOIN public.student_enrolments se
      ON se.school_id = p_school_id
     AND se.class_id = st.class_id
     AND (st.stream_id IS NULL OR se.stream_id IS NULL OR se.stream_id = st.stream_id)
     AND se.status = 'active'
    JOIN public.student_guardians sg
      ON sg.student_id = se.student_id
     AND sg.guardian_person_id = p_parent_person_id
    WHERE e.person_id = p_teacher_person_id
      AND e.school_id = p_school_id
      AND e.status = 'active'
    UNION
    -- Leg 3: activity lead -> enrolled students -> guardians
    SELECT 1
    FROM public.employees e
    JOIN public.school_activities a
      ON a.lead_teacher_id = e.id
     AND a.school_id = p_school_id
     AND a.status = 'active'
    JOIN public.activity_enrolments ae
      ON ae.activity_id = a.id
     AND ae.school_id = p_school_id
     AND ae.status = 'enrolled'
    JOIN public.student_guardians sg
      ON sg.student_id = ae.student_id
     AND sg.guardian_person_id = p_parent_person_id
    WHERE e.person_id = p_teacher_person_id
      AND e.school_id = p_school_id
      AND e.status = 'active'
  );
END;
$$;
REVOKE ALL ON FUNCTION public.is_authorised_parent_teacher_contact(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorised_parent_teacher_contact(UUID, UUID, UUID) TO authenticated;
