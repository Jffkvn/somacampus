-- Teacher category chosen at hire: kindergarten or primary. It decides which
-- menus a teacher is shown. It is not an access rule: what a teacher can read
-- or change is still decided by their role and class/subject assignments.

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS teaching_level TEXT
  CHECK (teaching_level IS NULL OR teaching_level IN ('kindergarten', 'primary'));

-- Existing teachers keep the full teaching menu until the office says otherwise.
UPDATE public.employees SET teaching_level = 'primary'
WHERE is_teacher IS TRUE AND teaching_level IS NULL;

-- Same hire transaction as before, plus the teaching level. The previous
-- signature is retired so only one hire function exists.
DROP FUNCTION IF EXISTS public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[]);

CREATE OR REPLACE FUNCTION public.hire_staff_member(p_school_id uuid, p_first_name text, p_last_name text, p_email text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_date_of_birth date DEFAULT NULL::date, p_gender text DEFAULT NULL::text, p_national_id text DEFAULT NULL::text, p_nationality text DEFAULT NULL::text, p_address text DEFAULT NULL::text, p_role text DEFAULT 'teacher'::text, p_department text DEFAULT 'Academics'::text, p_is_teacher boolean DEFAULT true, p_hire_date date DEFAULT CURRENT_DATE, p_contract_type text DEFAULT 'permanent'::text, p_qualification text DEFAULT NULL::text, p_employee_number text DEFAULT NULL::text, p_subject_ids uuid[] DEFAULT NULL::uuid[], p_teaching_level text DEFAULT NULL::text)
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

  -- 3. Appoint initial official teaching subjects if provided
  IF p_is_teacher AND p_subject_ids IS NOT NULL AND array_length(p_subject_ids, 1) > 0 THEN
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

REVOKE ALL ON FUNCTION public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hire_staff_member(UUID, TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, DATE, TEXT, TEXT, TEXT, UUID[], TEXT) TO authenticated;

-- Office corrections after hire use the existing leadership-only employee update
-- policy; a member of staff cannot update their own employee record.

NOTIFY pgrst, 'reload schema';
