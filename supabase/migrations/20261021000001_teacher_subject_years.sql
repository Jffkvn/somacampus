-- What a teacher can teach, year by year (plan: docs/plans/2026-10-20-teacher-setup-journey.md, step 2).
-- A teacher's profile ticks each subject for each year (class), e.g. Mathematics: Year 1, Year 2, Year 3.
-- Ticks are kept as history: removing one closes it (removed_at), never deletes it.
-- A subject with at least one ticked year is an official subject for the teacher; a subject with none
-- is not. The profile cannot drop a year the teacher is still assigned to teach.

CREATE TABLE IF NOT EXISTS public.teacher_subject_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  ticked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ticked_by UUID,
  removed_at TIMESTAMPTZ,
  removed_by UUID
);

COMMENT ON TABLE public.teacher_subject_years IS
  'Teacher profile: each subject ticked for each year (class) the teacher can teach. History kept via removed_at.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_subject_year_live
  ON public.teacher_subject_years (teacher_id, subject_id, class_id) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_teacher_subject_years_school
  ON public.teacher_subject_years (school_id, subject_id, class_id) WHERE removed_at IS NULL;

ALTER TABLE public.teacher_subject_years ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS teacher_subject_years_read ON public.teacher_subject_years;
CREATE POLICY teacher_subject_years_read ON public.teacher_subject_years
  FOR SELECT TO authenticated
  USING (public.is_staff_in_school(school_id) OR public.is_leadership_in_school(school_id));

REVOKE ALL ON public.teacher_subject_years FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.teacher_subject_years FROM authenticated;
GRANT SELECT ON public.teacher_subject_years TO authenticated;

-- Replace a teacher's whole year-by-year profile. Internal: called by the two RPCs below.
-- p_ticks: [{"subject_id": "...", "class_id": "..."}, ...]
CREATE OR REPLACE FUNCTION public.replace_teacher_subject_years(
  p_school_id UUID,
  p_teacher_id UUID,
  p_ticks JSONB,
  p_on DATE DEFAULT CURRENT_DATE
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_blocked RECORD;
  v_count INT;
BEGIN
  IF p_ticks IS NULL OR jsonb_typeof(p_ticks) <> 'array' THEN
    RAISE EXCEPTION 'The subjects and years were not sent correctly.' USING ERRCODE = 'P0001';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS pg_temp.wanted_years (subject_id UUID, class_id UUID) ON COMMIT DROP;
  TRUNCATE pg_temp.wanted_years;
  INSERT INTO pg_temp.wanted_years
  SELECT DISTINCT (t->>'subject_id')::uuid, (t->>'class_id')::uuid FROM jsonb_array_elements(p_ticks) t;

  IF EXISTS (
    SELECT 1 FROM pg_temp.wanted_years w
    WHERE NOT EXISTS (SELECT 1 FROM public.subjects s WHERE s.id = w.subject_id AND s.school_id = p_school_id)
       OR NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = w.class_id AND c.school_id = p_school_id AND c.archived_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'A subject or year in the list is not in use at this school. Refresh the page and try again.' USING ERRCODE = 'P0001';
  END IF;

  -- A year the teacher is still assigned to teach cannot be dropped from the profile.
  SELECT p.first_name || ' ' || p.last_name AS teacher, s.name AS subject,
         c.name || COALESCE(' ' || st.name, '') AS class_name
  INTO v_blocked
  FROM public.teaching_allocations ta
  JOIN public.employees e ON e.id = ta.teacher_id
  JOIN public.people p ON p.id = e.person_id
  JOIN public.subjects s ON s.id = ta.subject_id
  JOIN public.classes c ON c.id = ta.class_id
  LEFT JOIN public.streams st ON st.id = ta.stream_id
  WHERE ta.teacher_id = p_teacher_id AND ta.school_id = p_school_id
    AND ta.status = 'approved'
    AND (ta.effective_to IS NULL OR ta.effective_to >= p_on)
    AND NOT EXISTS (SELECT 1 FROM pg_temp.wanted_years w WHERE w.subject_id = ta.subject_id AND w.class_id = ta.class_id)
  ORDER BY c.name, st.name, s.name
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '% still teaches % in %. Give that class another teacher first, then remove it here.',
      v_blocked.teacher, v_blocked.subject, v_blocked.class_name USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.teacher_subject_years y
  SET removed_at = now(), removed_by = auth.uid()
  WHERE y.teacher_id = p_teacher_id AND y.school_id = p_school_id AND y.removed_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM pg_temp.wanted_years w WHERE w.subject_id = y.subject_id AND w.class_id = y.class_id);

  INSERT INTO public.teacher_subject_years (school_id, teacher_id, subject_id, class_id, ticked_by)
  SELECT p_school_id, p_teacher_id, w.subject_id, w.class_id, auth.uid()
  FROM pg_temp.wanted_years w
  WHERE NOT EXISTS (
    SELECT 1 FROM public.teacher_subject_years y
    WHERE y.teacher_id = p_teacher_id AND y.subject_id = w.subject_id AND y.class_id = w.class_id AND y.removed_at IS NULL);

  -- Official subjects follow the ticks.
  INSERT INTO public.teacher_official_subjects (school_id, teacher_id, subject_id, appointed_at)
  SELECT DISTINCT p_school_id, p_teacher_id, w.subject_id, p_on FROM pg_temp.wanted_years w
  ON CONFLICT (school_id, teacher_id, subject_id) DO UPDATE
    SET revoked_at = NULL,
        appointed_at = CASE WHEN teacher_official_subjects.revoked_at IS NULL THEN teacher_official_subjects.appointed_at ELSE EXCLUDED.appointed_at END;
  UPDATE public.teacher_official_subjects os
  SET revoked_at = now()
  WHERE os.teacher_id = p_teacher_id AND os.school_id = p_school_id AND os.revoked_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM pg_temp.wanted_years w WHERE w.subject_id = os.subject_id);

  SELECT count(*) INTO v_count FROM pg_temp.wanted_years;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_teacher_subject_years(UUID, UUID, JSONB, DATE) FROM PUBLIC, anon, authenticated;

-- The profile's Save: the office (academic managers) changes what a teacher can teach.
CREATE OR REPLACE FUNCTION public.set_teacher_subject_years(p_teacher_id UUID, p_ticks JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school UUID;
  v_is_teacher BOOLEAN;
  v_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.' USING ERRCODE = '42501';
  END IF;
  SELECT school_id, is_teacher, status INTO v_school, v_is_teacher, v_status FROM public.employees WHERE id = p_teacher_id;
  IF v_school IS NULL THEN
    RAISE EXCEPTION 'This member of staff was not found.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.is_school_academic_manager(v_school) THEN
    RAISE EXCEPTION 'Only the principal or the school office can change what a teacher teaches.' USING ERRCODE = '42501';
  END IF;
  IF NOT COALESCE(v_is_teacher, false) THEN
    RAISE EXCEPTION 'Subjects and years are only for teaching staff.' USING ERRCODE = 'P0001';
  END IF;
  IF v_status = 'terminated' THEN
    RAISE EXCEPTION 'This teacher has left the school.' USING ERRCODE = 'P0001';
  END IF;
  RETURN public.replace_teacher_subject_years(v_school, p_teacher_id, p_ticks);
END;
$$;

REVOKE ALL ON FUNCTION public.set_teacher_subject_years(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_teacher_subject_years(UUID, JSONB) TO authenticated;

-- Hiring saves the year-by-year profile in the same step (p_subject_years), so a new teacher is
-- never half set up. p_subject_ids stays for staff hired without years.
DROP FUNCTION IF EXISTS public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[], TEXT);

CREATE OR REPLACE FUNCTION public.hire_staff_member(p_school_id uuid, p_first_name text, p_last_name text, p_email text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_date_of_birth date DEFAULT NULL::date, p_gender text DEFAULT NULL::text, p_national_id text DEFAULT NULL::text, p_nationality text DEFAULT NULL::text, p_address text DEFAULT NULL::text, p_role text DEFAULT 'teacher'::text, p_department text DEFAULT 'Academics'::text, p_is_teacher boolean DEFAULT true, p_hire_date date DEFAULT CURRENT_DATE, p_contract_type text DEFAULT 'permanent'::text, p_qualification text DEFAULT NULL::text, p_employee_number text DEFAULT NULL::text, p_subject_ids uuid[] DEFAULT NULL::uuid[], p_teaching_level text DEFAULT NULL::text, p_subject_years jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_uid UUID;
  v_person_id UUID;
  v_employee_id UUID;
  v_emp_number TEXT;
  v_count INT;
  v_subject_id UUID;
  v_teaching_level TEXT;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'P0001';
  END IF;

  -- Verify caller is school leadership (admin or principal)
  IF NOT public.is_leadership_in_school(p_school_id) THEN
    RAISE EXCEPTION 'Only school leadership can hire staff'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_first_name IS NULL OR trim(p_first_name) = '' OR p_last_name IS NULL OR trim(p_last_name) = '' THEN
    RAISE EXCEPTION 'First name and last name are required'
      USING ERRCODE = 'P0001';
  END IF;

  -- Teaching level applies to teachers only: kindergarten or primary.
  v_teaching_level := nullif(lower(trim(p_teaching_level)), '');
  IF v_teaching_level IS NOT NULL AND v_teaching_level NOT IN ('kindergarten', 'primary') THEN
    RAISE EXCEPTION 'Teaching level must be kindergarten or primary'
      USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE(p_is_teacher, true) THEN
    v_teaching_level := NULL;
  ELSIF v_teaching_level IS NULL THEN
    v_teaching_level := 'primary';
  END IF;

  -- Determine or generate unique employee number
  IF p_employee_number IS NOT NULL AND trim(p_employee_number) <> '' THEN
    v_emp_number := trim(p_employee_number);
    IF EXISTS (
      SELECT 1 FROM public.employees
      WHERE school_id = p_school_id AND employee_number = v_emp_number
    ) THEN
      RAISE EXCEPTION 'Employee number % already exists in this school', v_emp_number
        USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT count(*) + 1 INTO v_count
    FROM public.employees
    WHERE school_id = p_school_id;
    v_emp_number := 'EMP-' || to_char(COALESCE(p_hire_date, CURRENT_DATE), 'YYYY') || '-' || lpad(v_count::text, 4, '0');
    -- Ensure unique in case of existing collisions
    WHILE EXISTS (SELECT 1 FROM public.employees WHERE school_id = p_school_id AND employee_number = v_emp_number) LOOP
      v_count := v_count + 1;
      v_emp_number := 'EMP-' || to_char(COALESCE(p_hire_date, CURRENT_DATE), 'YYYY') || '-' || lpad(v_count::text, 4, '0');
    END LOOP;
  END IF;

  -- 1. Create person record
  INSERT INTO public.people (
    first_name,
    last_name,
    email,
    phone,
    date_of_birth,
    gender,
    national_id,
    nationality,
    address
  ) VALUES (
    trim(p_first_name),
    trim(p_last_name),
    nullif(trim(p_email), ''),
    nullif(trim(p_phone), ''),
    p_date_of_birth,
    nullif(trim(p_gender), ''),
    nullif(trim(p_national_id), ''),
    nullif(trim(p_nationality), ''),
    nullif(trim(p_address), '')
  ) RETURNING id INTO v_person_id;

  -- 2. Create employee record
  INSERT INTO public.employees (
    person_id,
    school_id,
    employee_number,
    role,
    department,
    is_teacher,
    status,
    hire_date,
    contract_type,
    qualification,
    teaching_level
  ) VALUES (
    v_person_id,
    p_school_id,
    v_emp_number,
    COALESCE(nullif(trim(p_role), ''), 'teacher'),
    COALESCE(nullif(trim(p_department), ''), 'Academics'),
    COALESCE(p_is_teacher, true),
    'active',
    COALESCE(p_hire_date, CURRENT_DATE),
    COALESCE(nullif(trim(p_contract_type), ''), 'permanent'),
    nullif(trim(p_qualification), ''),
    v_teaching_level
  ) RETURNING id INTO v_employee_id;

  -- 3. What the teacher can teach: subjects ticked year by year, or (older callers) subjects only.
  IF COALESCE(p_is_teacher, true) AND p_subject_years IS NOT NULL AND jsonb_array_length(p_subject_years) > 0 THEN
    PERFORM public.replace_teacher_subject_years(p_school_id, v_employee_id, p_subject_years, COALESCE(p_hire_date, CURRENT_DATE));
  ELSIF p_is_teacher AND p_subject_ids IS NOT NULL AND array_length(p_subject_ids, 1) > 0 THEN
    FOREACH v_subject_id IN ARRAY p_subject_ids LOOP
      IF EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND school_id = p_school_id) THEN
        INSERT INTO public.teacher_official_subjects (
          school_id,
          teacher_id,
          subject_id,
          appointed_at
        ) VALUES (
          p_school_id,
          v_employee_id,
          v_subject_id,
          COALESCE(p_hire_date, CURRENT_DATE)
        ) ON CONFLICT (school_id, teacher_id, subject_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN v_employee_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[], TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[], TEXT, JSONB) TO authenticated;

-- Existing schools: what teachers are already assigned to teach becomes their first ticks.
INSERT INTO public.teacher_subject_years (school_id, teacher_id, subject_id, class_id, ticked_at)
SELECT DISTINCT ta.school_id, ta.teacher_id, ta.subject_id, ta.class_id, now()
FROM public.teaching_allocations ta
JOIN public.classes c ON c.id = ta.class_id AND c.archived_at IS NULL
WHERE ta.status = 'approved'
  AND (ta.effective_to IS NULL OR ta.effective_to >= CURRENT_DATE)
  AND public.is_active_official_subject(ta.school_id, ta.teacher_id, ta.subject_id)
  AND NOT EXISTS (
    SELECT 1 FROM public.teacher_subject_years y
    WHERE y.teacher_id = ta.teacher_id AND y.subject_id = ta.subject_id AND y.class_id = ta.class_id AND y.removed_at IS NULL);

NOTIFY pgrst, 'reload schema';
