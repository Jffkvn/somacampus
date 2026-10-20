-- Clean test school: Grace's Cambridge Centre, shaped like a real Cambridge primary school.
-- Test database only (never a school's live database). Run once, after migration 20261020000003.
-- Plan: docs/plans/2026-10-20-teacher-setup-journey.md, step 1.
--
-- Keeps every existing record and its history: classes are renamed, not replaced (so Amari,
-- quizzes and marks stay attached); old teaching set-up is closed or archived, never deleted.
-- Sign-ins are not created or changed; existing ones (principal, admin, bursar, Sarah, David,
-- Mary, James, Paul, Amari, Florence) keep working.
--
-- Classes: KG 1, KG 2 (Cambridge Early Years 1 and 2), Year 1 to Year 6 (Cambridge Primary
-- Stages 1 to 6). Year 3 and Year 5 have two streams (Blue, Green); the rest have Blue.
-- Teachers: class teachers for every stream; lower years' class teachers teach their own
-- class's core subjects; upper years have Maths/English, Science and Global Perspectives
-- specialists; Computing, Music with Art & Design, and PE specialists teach every primary stream.

DO $$
DECLARE
  g CONSTANT UUID := '22222222-2222-2222-2222-222222222222';
  v_year UUID;
  v_today DATE := CURRENT_DATE;
  v_principal_user UUID;
  v_principal_emp UUID;
  v_ids UUID[];
BEGIN
  SELECT id INTO v_year FROM public.academic_years WHERE school_id = g AND is_current;
  IF v_year IS NULL THEN RAISE EXCEPTION 'No current academic year for the test school'; END IF;
  IF EXISTS (SELECT 1 FROM public.classes WHERE school_id = g AND name = 'KG 1') THEN
    RAISE EXCEPTION 'The test school has already been cleaned (KG 1 exists). Nothing changed.';
  END IF;

  ---------------------------------------------------------------- classes and streams
  UPDATE public.classes SET name = 'Year 1', stage_level = 'Stage 1' WHERE school_id = g AND name = 'Primary 1';
  UPDATE public.classes SET name = 'Year 2', stage_level = 'Stage 2' WHERE school_id = g AND name = 'Primary 2';
  UPDATE public.classes SET name = 'Year 3', stage_level = 'Stage 3' WHERE school_id = g AND name = 'Primary 3';
  UPDATE public.classes SET stage_level = 'Stage 4' WHERE school_id = g AND name = 'Year 4';
  UPDATE public.classes SET name = 'Year 5', stage_level = 'Stage 5' WHERE school_id = g AND name = 'Stage 5';
  UPDATE public.classes SET name = 'Year 6', stage_level = 'Stage 6' WHERE school_id = g AND name = 'Stage 6';
  UPDATE public.classes SET archived_at = now() WHERE school_id = g AND name = 'Year 2 Test';

  INSERT INTO public.classes (school_id, name, stage_level, capacity) VALUES
    (g, 'KG 1', 'KG 1', 25),
    (g, 'KG 2', 'KG 2', 25);

  UPDATE public.streams s SET name = 'Blue', default_room = 'Room 6B'
    FROM public.classes c WHERE c.id = s.class_id AND c.school_id = g AND c.name = 'Year 6' AND s.name = 'Red';

  INSERT INTO public.streams (class_id, name, default_room, capacity)
  SELECT c.id, t.stream, t.room, t.cap
  FROM (VALUES
    ('KG 1', 'Blue', 'KG Room 1', 25), ('KG 2', 'Blue', 'KG Room 2', 25),
    ('Year 4', 'Blue', 'Room 4B', 40), ('Year 5', 'Green', 'Room 5G', 40)
  ) AS t(class_name, stream, room, cap)
  JOIN public.classes c ON c.school_id = g AND c.name = t.class_name
  WHERE NOT EXISTS (SELECT 1 FROM public.streams s WHERE s.class_id = c.id AND s.name = t.stream);

  UPDATE public.streams s SET default_room = t.room
  FROM (VALUES ('Year 1', 'Blue', 'Room 1B'), ('Year 2', 'Blue', 'Room 2B'), ('Year 3', 'Blue', 'Room 3B'),
               ('Year 3', 'Green', 'Room 3G'), ('Year 5', 'Blue', 'Room 5B')) AS t(class_name, stream, room),
       public.classes c
  WHERE c.school_id = g AND c.name = t.class_name AND s.class_id = c.id AND s.name = t.stream;

  ---------------------------------------------------------------- subjects (Cambridge Primary)
  UPDATE public.subjects SET code = 'GP' WHERE school_id = g AND name = 'Global Perspectives';
  INSERT INTO public.subjects (school_id, name, code)
  SELECT g, t.name, t.code FROM (VALUES
    ('Computing', 'ICT'), ('Art & Design', 'ART'), ('Music', 'MUS'), ('Physical Education', 'PE')
  ) AS t(name, code)
  WHERE NOT EXISTS (SELECT 1 FROM public.subjects s WHERE s.school_id = g AND s.code = t.code);

  ---------------------------------------------------------------- staff
  -- The principal, the office admin and the bursar are staff too.
  INSERT INTO public.employees (person_id, school_id, employee_number, role, department, is_teacher, status, hire_date, contract_type)
  SELECT p.id, g, t.num, t.role, t.dept, false, 'active', DATE '2024-01-08', 'permanent'
  FROM (VALUES
    ('principal@somacampus.ug', 'GCC-L-001', 'Principal', 'Leadership'),
    ('admin@somacampus.ug', 'GCC-L-002', 'School Administrator', 'Administration'),
    ('bursar@somacampus.ug', 'GCC-L-003', 'Bursar', 'Finance')
  ) AS t(email, num, role, dept)
  JOIN public.people p ON lower(p.email) = t.email AND p.auth_user_id IS NOT NULL
  WHERE NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.person_id = p.id AND e.school_id = g);

  -- New teachers (no sign-ins).
  INSERT INTO public.people (first_name, last_name, email, gender) VALUES
    ('Esther', 'Nansubuga', 'esther.n@graceschool.ac.ug', 'female'),
    ('Ruth', 'Akello', 'ruth.a@graceschool.ac.ug', 'female'),
    ('Peter', 'Ochieng', 'peter.o@graceschool.ac.ug', 'male'),
    ('Joan', 'Atim', 'joan.a@graceschool.ac.ug', 'female'),
    ('Robert', 'Ssali', 'robert.s@graceschool.ac.ug', 'male');
  INSERT INTO public.employees (person_id, school_id, employee_number, role, department, is_teacher, status, hire_date, contract_type, teaching_level)
  SELECT p.id, g, t.num, t.role, 'Academics', true, 'active', DATE '2025-01-06', 'permanent', t.level
  FROM (VALUES
    ('esther.n@graceschool.ac.ug', 'TCH-007', 'KG Teacher', 'kindergarten'),
    ('ruth.a@graceschool.ac.ug', 'TCH-008', 'KG Teacher', 'kindergarten'),
    ('peter.o@graceschool.ac.ug', 'TCH-009', 'Computing Teacher', 'primary'),
    ('joan.a@graceschool.ac.ug', 'TCH-010', 'Music and Art Teacher', 'primary'),
    ('robert.s@graceschool.ac.ug', 'TCH-011', 'PE Teacher', 'primary')
  ) AS t(email, num, role, level)
  JOIN public.people p ON p.email = t.email;

  -- Test leftovers leave the staff list; their records stay.
  UPDATE public.employees
  SET status = 'terminated', exit_date = v_today, exit_reason = 'other',
      notes = concat_ws(E'\n', notes, 'Test record, closed on ' || v_today || ' when the test school was cleaned.')
  WHERE school_id = g AND employee_number IN ('QA-SIGNIN-1', 'EMP-2026-0007', 'EMP-2026-003') AND status <> 'terminated';

  ---------------------------------------------------------------- old teaching set-up closes
  UPDATE public.teaching_allocations
  SET status = 'archived', updated_at = now(),
      effective_to = GREATEST(effective_from, LEAST(COALESCE(effective_to, v_today - 1), v_today - 1))
  WHERE school_id = g AND status <> 'archived';

  UPDATE public.subject_teachers
  SET superseded_at = now(),
      effective_to = GREATEST(effective_from, LEAST(COALESCE(effective_to, v_today - 1), v_today - 1))
  WHERE school_id = g AND superseded_at IS NULL;

  ---------------------------------------------------------------- the school's teaching set-up
  CREATE TEMP TABLE want_class_teacher (class_name TEXT, stream TEXT, emp TEXT) ON COMMIT DROP;
  INSERT INTO want_class_teacher VALUES
    ('KG 1', 'Blue', 'TCH-007'), ('KG 2', 'Blue', 'TCH-008'),
    ('Year 1', 'Blue', 'TCH-003'), ('Year 2', 'Blue', 'TCH-004'),
    ('Year 3', 'Blue', 'TCH-005'), ('Year 3', 'Green', 'EMP-2026-0006'),
    ('Year 4', 'Blue', 'TCH-009'), ('Year 5', 'Blue', 'TCH-001'),
    ('Year 5', 'Green', 'TCH-010'), ('Year 6', 'Blue', 'TCH-002');

  -- Who teaches what: (class, stream, subject code, teacher, lessons a week).
  CREATE TEMP TABLE want_teaching (class_name TEXT, stream TEXT, code TEXT, emp TEXT, periods INT) ON COMMIT DROP;
  -- Lower years: the class teacher teaches the core subjects.
  INSERT INTO want_teaching
  SELECT ct.class_name, ct.stream, core.code, ct.emp, core.periods
  FROM want_class_teacher ct
  CROSS JOIN (VALUES ('MATH', 6), ('ENG', 6), ('SCI', 3), ('GP', 2)) AS core(code, periods)
  WHERE ct.class_name IN ('Year 1', 'Year 2', 'Year 3');
  -- Upper years: specialists.
  INSERT INTO want_teaching
  SELECT s.class_name, s.stream, t.code, t.emp, t.periods
  FROM (VALUES ('Year 4', 'Blue'), ('Year 5', 'Blue'), ('Year 5', 'Green'), ('Year 6', 'Blue')) AS s(class_name, stream)
  CROSS JOIN (VALUES ('MATH', 'TCH-001', 6), ('ENG', 'TCH-001', 6), ('SCI', 'TCH-002', 4), ('GP', 'TCH-004', 2)) AS t(code, emp, periods);
  -- Every primary stream: Computing, Music, Art & Design, PE.
  INSERT INTO want_teaching
  SELECT ct.class_name, ct.stream, t.code, t.emp, t.periods
  FROM want_class_teacher ct
  CROSS JOIN (VALUES ('ICT', 'TCH-009', 2), ('MUS', 'TCH-010', 1), ('ART', 'TCH-010', 1), ('PE', 'TCH-011', 2)) AS t(code, emp, periods)
  WHERE ct.class_name LIKE 'Year %';

  -- Profiles: each teacher's subjects are exactly the ones they teach.
  UPDATE public.teacher_official_subjects os SET revoked_at = now()
  WHERE os.school_id = g AND os.revoked_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM want_teaching w
      JOIN public.employees e ON e.school_id = g AND e.employee_number = w.emp
      JOIN public.subjects s ON s.school_id = g AND s.code = w.code
      WHERE e.id = os.teacher_id AND s.id = os.subject_id);
  INSERT INTO public.teacher_official_subjects (school_id, teacher_id, subject_id, appointed_at)
  SELECT DISTINCT g, e.id, s.id, v_today
  FROM want_teaching w
  JOIN public.employees e ON e.school_id = g AND e.employee_number = w.emp
  JOIN public.subjects s ON s.school_id = g AND s.code = w.code
  ON CONFLICT (school_id, teacher_id, subject_id) DO UPDATE SET revoked_at = NULL;

  -- Class teachers: close any that differ from the plan; keep the ones already right (Sarah, Year 5 Blue).
  UPDATE public.class_teachers ct
  SET effective_to = GREATEST(ct.effective_from, v_today)
  WHERE ct.school_id = g AND (ct.effective_to IS NULL OR ct.effective_to > v_today)
    AND NOT EXISTS (
      SELECT 1 FROM want_class_teacher w
      JOIN public.classes c ON c.school_id = g AND c.name = w.class_name
      JOIN public.streams s ON s.class_id = c.id AND s.name = w.stream
      JOIN public.employees e ON e.school_id = g AND e.employee_number = w.emp
      WHERE ct.stream_id = s.id AND ct.teacher_id = e.id AND ct.effective_to IS NULL);
  INSERT INTO public.class_teachers (school_id, class_id, stream_id, teacher_id, effective_from)
  SELECT g, c.id, s.id, e.id, v_today
  FROM want_class_teacher w
  JOIN public.classes c ON c.school_id = g AND c.name = w.class_name
  JOIN public.streams s ON s.class_id = c.id AND s.name = w.stream
  JOIN public.employees e ON e.school_id = g AND e.employee_number = w.emp
  WHERE NOT EXISTS (SELECT 1 FROM public.class_teachers ct
                    WHERE ct.stream_id = s.id AND ct.teacher_id = e.id AND ct.effective_to IS NULL);

  -- Teaching assignments go in as drafts, then the principal approves them the normal way.
  WITH ins AS (
    INSERT INTO public.teaching_allocations
      (school_id, academic_year_id, class_id, stream_id, subject_id, teacher_id, periods_per_week, status, allocation_source, effective_from)
    SELECT g, v_year, c.id, st.id, s.id, e.id, w.periods, 'draft', 'human', v_today
    FROM want_teaching w
    JOIN public.classes c ON c.school_id = g AND c.name = w.class_name
    JOIN public.streams st ON st.class_id = c.id AND st.name = w.stream
    JOIN public.subjects s ON s.school_id = g AND s.code = w.code
    JOIN public.employees e ON e.school_id = g AND e.employee_number = w.emp
    RETURNING id)
  SELECT array_agg(id) INTO v_ids FROM ins;

  SELECT p.auth_user_id, e.id INTO v_principal_user, v_principal_emp
  FROM public.people p JOIN public.employees e ON e.person_id = p.id AND e.school_id = g
  WHERE lower(p.email) = 'principal@somacampus.ug';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_principal_user, 'role', 'authenticated')::text, true);
  PERFORM public.approve_teaching_allocations_atomic(v_ids, v_principal_emp);
  PERFORM set_config('request.jwt.claims', '', true);

  ---------------------------------------------------------------- pupils and parents
  CREATE TEMP TABLE new_pupils (n INT, class_name TEXT, stream TEXT, first TEXT, last TEXT, gender TEXT, born DATE, parent_first TEXT, relation TEXT) ON COMMIT DROP;
  INSERT INTO new_pupils VALUES
    (101, 'KG 1', 'Blue', 'Ethan', 'Mugisha', 'male', '2022-11-03', 'Ronald', 'father'),
    (102, 'KG 1', 'Blue', 'Joy', 'Nakimuli', 'female', '2023-02-17', 'Annet', 'mother'),
    (103, 'KG 1', 'Blue', 'Isaac', 'Tumusiime', 'male', '2022-09-25', 'Brenda', 'mother'),
    (104, 'KG 2', 'Blue', 'Patience', 'Achan', 'female', '2021-10-08', 'Moses', 'father'),
    (105, 'KG 2', 'Blue', 'Daniel', 'Ssempala', 'male', '2022-01-14', 'Olivia', 'mother'),
    (106, 'KG 2', 'Blue', 'Hope', 'Namirembe', 'female', '2021-12-02', 'Joseph', 'father'),
    (107, 'Year 1', 'Blue', 'Liam', 'Kato', 'male', '2020-08-19', 'Prossy', 'mother'),
    (108, 'Year 1', 'Blue', 'Esther', 'Nabukenya', 'female', '2020-11-30', 'Henry', 'father'),
    (109, 'Year 1', 'Blue', 'Samuel', 'Opio', 'male', '2021-01-22', 'Grace', 'mother'),
    (110, 'Year 2', 'Blue', 'Mercy', 'Auma', 'female', '2019-09-12', 'Peter', 'father'),
    (111, 'Year 2', 'Blue', 'Joshua', 'Byaruhanga', 'male', '2019-12-05', 'Christine', 'mother'),
    (112, 'Year 2', 'Blue', 'Gift', 'Nalwoga', 'female', '2020-03-27', 'Andrew', 'father'),
    (113, 'Year 3', 'Blue', 'Noah', 'Wasswa', 'male', '2018-10-09', 'Juliet', 'mother'),
    (114, 'Year 3', 'Green', 'Precious', 'Nambi', 'female', '2018-09-21', 'Simon', 'father'),
    (115, 'Year 3', 'Green', 'Trevor', 'Okello', 'male', '2019-02-11', 'Harriet', 'mother'),
    (116, 'Year 3', 'Green', 'Blessing', 'Kemigisha', 'female', '2018-12-30', 'Paul', 'father'),
    (117, 'Year 4', 'Blue', 'Ivan', 'Lubega', 'male', '2017-10-15', 'Sylvia', 'mother'),
    (118, 'Year 4', 'Blue', 'Martha', 'Nakayiza', 'female', '2018-01-07', 'Charles', 'father'),
    (119, 'Year 4', 'Blue', 'Elijah', 'Odongo', 'male', '2017-11-26', 'Rebecca', 'mother'),
    (120, 'Year 5', 'Green', 'Shalom', 'Nanyonga', 'female', '2016-09-18', 'Robert', 'father'),
    (121, 'Year 5', 'Green', 'Calvin', 'Mutebi', 'male', '2017-02-03', 'Doreen', 'mother'),
    (122, 'Year 5', 'Green', 'Lydia', 'Apio', 'female', '2016-12-12', 'Francis', 'father'),
    (123, 'Year 6', 'Blue', 'Brian', 'Ssekandi', 'male', '2015-10-29', 'Agnes', 'mother'),
    (124, 'Year 6', 'Blue', 'Rose', 'Nankya', 'female', '2016-01-16', 'Edward', 'father'),
    (125, 'Year 6', 'Blue', 'Kevin', 'Tumwine', 'male', '2015-12-08', 'Florence', 'mother');

  CREATE TEMP TABLE made (n INT, pupil_person UUID, parent_person UUID, student UUID) ON COMMIT DROP;
  INSERT INTO made (n, pupil_person, parent_person, student)
  SELECT n, gen_random_uuid(), gen_random_uuid(), gen_random_uuid() FROM new_pupils;

  INSERT INTO public.people (id, first_name, last_name, gender, date_of_birth)
  SELECT m.pupil_person, p.first, p.last, p.gender, p.born FROM new_pupils p JOIN made m USING (n);
  INSERT INTO public.people (id, first_name, last_name, gender, phone)
  SELECT m.parent_person, p.parent_first, p.last, CASE p.relation WHEN 'father' THEN 'male' ELSE 'female' END,
         '+2567' || lpad((70000000 + p.n * 1371)::text, 8, '0')
  FROM new_pupils p JOIN made m USING (n);
  INSERT INTO public.students (id, person_id, admission_number, admission_date, status)
  SELECT m.student, m.pupil_person, 'GCC-2026-' || lpad(p.n::text, 4, '0'), DATE '2026-09-01', 'active'
  FROM new_pupils p JOIN made m USING (n);
  INSERT INTO public.student_guardians (student_id, guardian_person_id, relationship, is_primary)
  SELECT m.student, m.parent_person, p.relation, true FROM new_pupils p JOIN made m USING (n);
  INSERT INTO public.student_enrolments (student_id, school_id, class_id, stream_id, academic_year_id, status, start_date)
  SELECT m.student, g, c.id, s.id, v_year, 'active', DATE '2026-09-01'
  FROM new_pupils p JOIN made m USING (n)
  JOIN public.classes c ON c.school_id = g AND c.name = p.class_name
  JOIN public.streams s ON s.class_id = c.id AND s.name = p.stream;
END;
$$;
