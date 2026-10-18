-- RAO School demo, part 2: the school-running side for the director and principal.
-- Run once, after scripts/seed-rao-demo.py:
--   python3 .local-archive/2026-10-13-teacher-first-pilot/db_run.py -f scripts/rao-demo-leadership.sql
-- Adds staff records, payroll set-up, leave and advances, expenses, admissions, mid-term exams,
-- clubs, the school calendar and public holidays, the store, and October fee payments.
-- Steps that change money or marks go through the app's own database functions, acting as the
-- staff member who would do them. The September payroll run is made in the app (see the demo guide).
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '600s';

DO $lead$
DECLARE
  v_school UUID := (SELECT id FROM public.schools WHERE code = 'RAO');
  v_year UUID; v_term UUID;
  v_ruth UUID; v_joseph UUID; v_prossy UUID;          -- people ids
  v_ruth_auth UUID; v_joseph_auth UUID; v_prossy_auth UUID;
  v_cal UUID; v_store UUID; v_cat UUID; v_req UUID; v_app UUID;
  r RECORD; t RECORD;
  v_id UUID; v_days NUMERIC; v_score NUMERIC; v_ability INT; v_paid NUMERIC;
  k TEXT;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'RAO School is not set up. Run scripts/seed-rao-demo.py first.'; END IF;
  IF EXISTS (SELECT 1 FROM public.leave_types WHERE school_id = v_school) THEN
    RAISE EXCEPTION 'The leadership demo data is already there.';
  END IF;
  SELECT ay.id, t2.id INTO v_year, v_term FROM public.academic_years ay JOIN public.terms t2 ON t2.academic_year_id = ay.id
    WHERE ay.school_id = v_school AND t2.name = 'Term 1';
  SELECT p.id, p.auth_user_id INTO v_ruth, v_ruth_auth FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-001';
  SELECT p.id, p.auth_user_id INTO v_joseph, v_joseph_auth FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-002';
  SELECT p.id, p.auth_user_id INTO v_prossy, v_prossy_auth FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-003';

  ---------------------------------------------------------------------------------------------
  -- 1. Staff records: real start dates, contracts and qualifications.
  ---------------------------------------------------------------------------------------------
  FOR r IN SELECT * FROM (VALUES
    ('RAO-ST-001', '2015-01-12'::date, 'permanent',  'MBA, Makerere University. Founder and director.'),
    ('RAO-ST-002', '2019-01-07'::date, 'permanent',  'BEd Primary, Kyambogo University'),
    ('RAO-ST-003', '2020-02-03'::date, 'permanent',  'Diploma in Business Administration'),
    ('RAO-ST-004', '2021-09-01'::date, 'permanent',  'Diploma in Early Childhood Education'),
    ('RAO-ST-005', '2023-01-09'::date, 'permanent',  'Certificate in Early Childhood Development'),
    ('RAO-ST-006', '2019-09-02'::date, 'permanent',  'Diploma in Primary Education'),
    ('RAO-ST-007', '2022-01-10'::date, 'permanent',  'BEd Primary, Kyambogo University'),
    ('RAO-ST-008', '2018-09-03'::date, 'permanent',  'BA with Education (English), Makerere University'),
    ('RAO-ST-009', '2020-09-01'::date, 'permanent',  'BSc with Education (Mathematics), Makerere University'),
    ('RAO-ST-010', '2021-01-11'::date, 'permanent',  'BEd Primary; Cambridge Primary English training'),
    ('RAO-ST-011', '2024-01-08'::date, 'fixed_term', 'BSc Computer Science; PGDE'),
    ('RAO-ST-012', '2026-09-01'::date, 'probation',  'BSc with Education (Biology and Chemistry)'),
    ('RAO-ST-013', '2022-05-02'::date, 'casual',     'Diploma in Music, Dance and Drama; FUFA coaching licence')
  ) AS x(num, hired, contract, qual) LOOP
    UPDATE public.employees SET hire_date = r.hired, contract_type = r.contract, qualification = r.qual
    WHERE school_id = v_school AND employee_number = r.num;
  END LOOP;

  ---------------------------------------------------------------------------------------------
  -- 2. Admission numbers in the app's own format (RAO-2026-0001), so pupils admitted in the
  --    app continue the same series.
  ---------------------------------------------------------------------------------------------
  UPDATE public.students s SET admission_number = regexp_replace(s.admission_number, '^RAO-2026-(\d{3})$', 'RAO-2026-0\1')
  FROM public.student_enrolments se WHERE se.student_id = s.id AND se.school_id = v_school AND s.admission_number ~ '^RAO-2026-\d{3}$';
  UPDATE auth.users u SET email = 'rao-2026-0' || substring(u.email from 'rao-2026-(\d{3})@') || '@pupils.somacampus.invalid', updated_at = now()
  WHERE u.email ~ '^rao-2026-\d{3}@pupils\.somacampus\.invalid$';
  UPDATE auth.identities i SET identity_data = i.identity_data || jsonb_build_object('email', u.email), updated_at = now()
  FROM auth.users u WHERE u.id = i.user_id AND i.provider = 'email' AND u.email ~ '^rao-2026-\d{4}@pupils\.somacampus\.invalid$';
  INSERT INTO public.admission_counters(school_id, prefix, last_number)
  VALUES (v_school, 'RAO', (SELECT count(*) FROM public.student_enrolments WHERE school_id = v_school))
  ON CONFLICT (school_id) DO UPDATE SET prefix = 'RAO', last_number = EXCLUDED.last_number, updated_at = now();

  ---------------------------------------------------------------------------------------------
  -- 3. Public holidays (Uganda) and the school calendar. No school on Independence Day:
  --    remove the registers, lessons and clock-ins the first seed put on Friday 9 October.
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.public_holidays(school_id, holiday_date, name) VALUES
    (v_school, '2026-01-01', 'New Year''s Day'), (v_school, '2026-01-26', 'Liberation Day'),
    (v_school, '2026-02-16', 'Archbishop Janani Luwum Day'), (v_school, '2026-03-08', 'International Women''s Day'),
    (v_school, '2026-04-03', 'Good Friday'), (v_school, '2026-04-06', 'Easter Monday'),
    (v_school, '2026-05-01', 'Labour Day'), (v_school, '2026-06-03', 'Uganda Martyrs'' Day'),
    (v_school, '2026-06-09', 'National Heroes'' Day'), (v_school, '2026-10-09', 'Independence Day'),
    (v_school, '2026-12-25', 'Christmas Day'), (v_school, '2026-12-26', 'Boxing Day');
  DELETE FROM public.lessons WHERE school_id = v_school AND lesson_date = '2026-10-09';
  DELETE FROM public.student_attendance_sessions WHERE school_id = v_school AND date = '2026-10-09';
  DELETE FROM public.teacher_attendance WHERE school_id = v_school AND date = '2026-10-09';

  v_cal := md5('rao-lead:calendar')::uuid;
  INSERT INTO public.school_calendars(id, school_id, academic_year_id, name) VALUES (v_cal, v_school, v_year, 'RAO School calendar 2026-2027');
  INSERT INTO public.calendar_events(school_calendar_id, title, description, event_type, start_datetime, end_datetime, all_day, location, target_audience) VALUES
    (v_cal, 'Term 1 begins', 'Pupils report by 7:45 am.', 'custom', '2026-09-01 07:45+03', '2026-09-01 16:30+03', true, 'Mutungo Hill campus', 'school'),
    (v_cal, 'Parents'' welcome meeting', 'Meet the class teachers and hear the term''s plans.', 'meeting', '2026-09-12 09:00+03', '2026-09-12 12:00+03', false, 'School hall', 'parents'),
    (v_cal, 'Independence Day', 'Public holiday. No school.', 'holiday', '2026-10-09 00:00+03', '2026-10-09 23:59+03', true, NULL, 'school'),
    (v_cal, 'Mid-term exams (Years 1 to 6)', 'English, Mathematics and Science.', 'exam', '2026-10-12 08:00+03', '2026-10-16 13:00+03', false, 'Classrooms', 'school'),
    (v_cal, 'Half-term break', 'School closes on Friday 23 October and opens again on Monday 2 November.', 'holiday', '2026-10-26 00:00+03', '2026-10-30 23:59+03', true, NULL, 'school'),
    (v_cal, 'Mid-term reports to parents', 'Class teachers share reports and meet parents.', 'meeting', '2026-11-07 09:00+03', '2026-11-07 13:00+03', false, 'Classrooms', 'parents'),
    (v_cal, 'Sports Day', 'Houses compete. Parents welcome.', 'sports', '2026-11-20 08:30+03', '2026-11-20 16:00+03', false, 'Kyambogo grounds', 'school'),
    (v_cal, 'End-of-term exams', 'Years 1 to 6.', 'exam', '2026-12-07 08:00+03', '2026-12-11 13:00+03', false, 'Classrooms', 'school'),
    (v_cal, 'Carol service and prize-giving', 'Term 1 ends after the service.', 'ceremony', '2026-12-17 10:00+03', '2026-12-17 13:00+03', false, 'School hall', 'school'),
    (v_cal, 'Staff meeting', 'Mid-term review of schemes of work.', 'meeting', '2026-10-21 16:30+03', '2026-10-21 18:00+03', false, 'Staff room', 'teachers');

  ---------------------------------------------------------------------------------------------
  -- 4. Pay: each staff member's salary and how they are paid. (The September payroll is run in
  --    the app, so the tax is worked out by the app itself.)
  ---------------------------------------------------------------------------------------------
  FOR r IN SELECT * FROM (VALUES
    ('RAO-ST-001', 4500000, 'local',      'bank_transfer', 'Stanbic Bank',    NULL),
    ('RAO-ST-002', 3200000, 'local',      'bank_transfer', 'Stanbic Bank',    NULL),
    ('RAO-ST-003', 1400000, 'local',      'bank_transfer', 'Centenary Bank',  NULL),
    ('RAO-ST-004',  900000, 'local',      'bank_transfer', 'Centenary Bank',  NULL),
    ('RAO-ST-005',  850000, 'local',      'mobile_money',  NULL,              'mtn'),
    ('RAO-ST-006', 1000000, 'local',      'bank_transfer', 'dfcu Bank',       NULL),
    ('RAO-ST-007', 1000000, 'local',      'bank_transfer', 'Centenary Bank',  NULL),
    ('RAO-ST-008', 1200000, 'local',      'bank_transfer', 'Absa Bank',       NULL),
    ('RAO-ST-009', 1300000, 'local',      'bank_transfer', 'Stanbic Bank',    NULL),
    ('RAO-ST-010', 1150000, 'local',      'bank_transfer', 'dfcu Bank',       NULL),
    ('RAO-ST-011', 1250000, 'local',      'bank_transfer', 'Equity Bank',     NULL),
    ('RAO-ST-012', 1100000, 'local',      'bank_transfer', 'Centenary Bank',  NULL),
    ('RAO-ST-013',  800000, 'contractor', 'mobile_money',  NULL,              'airtel')
  ) AS x(num, salary, tax, method, bank, mm) LOOP
    SELECT e.id, p.first_name || ' ' || p.last_name AS name INTO t
      FROM public.employees e JOIN public.people p ON p.id = e.person_id WHERE e.school_id = v_school AND e.employee_number = r.num;
    INSERT INTO public.employee_payroll_profiles(school_id, employee_id, effective_from, pay_basis, tax_treatment, base_salary,
        nssf_applicable, payment_method, bank_name, bank_account_number, bank_account_name, mobile_money_number, mobile_money_provider)
    VALUES (v_school, t.id, '2026-01-01', 'salaried', r.tax, r.salary, r.tax = 'local', r.method, r.bank,
      CASE WHEN r.bank IS NOT NULL THEN '9030' || lpad((abs(hashtext(r.num)) % 100000000)::text, 8, '0') END,
      CASE WHEN r.bank IS NOT NULL THEN t.name END,
      CASE WHEN r.mm IS NOT NULL THEN '0700' || lpad((abs(hashtext(r.num)) % 1000000)::text, 6, '0') END, r.mm);
  END LOOP;

  ---------------------------------------------------------------------------------------------
  -- 5. Leave: types, this year's days for everyone, and requests (two waiting for a decision).
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.leave_types(school_id, code, name, is_paid, default_entitlement_days, requires_evidence, color, display_order) VALUES
    (v_school, 'annual', 'Annual leave', true, 21, false, '#1e40af', 1),
    (v_school, 'sick', 'Sick leave', true, 10, true, '#b45309', 2),
    (v_school, 'compassionate', 'Compassionate leave', true, 3, false, '#6d28d9', 3),
    (v_school, 'maternity', 'Maternity leave', true, 60, true, '#be185d', 4),
    (v_school, 'paternity', 'Paternity leave', true, 4, false, '#0f766e', 5),
    (v_school, 'study', 'Study leave', false, 5, true, '#475569', 6);
  INSERT INTO public.leave_entitlements(school_id, employee_id, leave_type_id, leave_year, entitled_days)
  SELECT v_school, e.id, lt.id, 2026, lt.default_entitlement_days
  FROM public.employees e CROSS JOIN public.leave_types lt
  WHERE e.school_id = v_school AND e.status = 'active' AND lt.school_id = v_school AND lt.code IN ('annual', 'sick', 'compassionate', 'study');

  FOR r IN SELECT * FROM (VALUES
    ('RAO-ST-006', 'annual', '2026-08-24'::date, '2026-08-25'::date, 'Family visit in Masaka before term starts.', 'approved', 'RAO-ST-002', '2026-08-17 10:00+03'::timestamptz),
    ('RAO-ST-005', 'sick', '2026-09-10'::date, '2026-09-11'::date, 'Malaria. Doctor''s note handed to the office.', 'approved', 'RAO-ST-002', '2026-09-10 08:10+03'::timestamptz),
    ('RAO-ST-008', 'annual', '2026-10-02'::date, '2026-10-02'::date, 'Graduation of my younger sister.', 'rejected', 'RAO-ST-002', '2026-09-28 15:00+03'::timestamptz),
    ('RAO-ST-007', 'compassionate', '2026-10-22'::date, '2026-10-23'::date, 'Burial of my aunt in Mbale.', 'pending', NULL, '2026-10-16 17:40+03'::timestamptz),
    ('RAO-ST-011', 'study', '2026-12-08'::date, '2026-12-09'::date, 'Final exams for my Cambridge ICT teaching certificate.', 'pending', NULL, '2026-10-14 16:05+03'::timestamptz)
  ) AS x(num, code, d1, d2, why, status, decider, asked) LOOP
    v_days := public.rpc_calculate_leave_working_days(r.d1, r.d2, v_school);
    INSERT INTO public.leave_requests(school_id, employee_id, leave_type_id, start_date, end_date, working_days, reason, status,
        decided_by, decided_at, decision_reason, created_at, updated_at)
    SELECT v_school, e.id, lt.id, r.d1, r.d2, v_days, r.why, r.status,
      (SELECT p.id FROM public.employees e2 JOIN public.people p ON p.id = e2.person_id WHERE e2.school_id = v_school AND e2.employee_number = r.decider),
      CASE WHEN r.status <> 'pending' THEN r.asked + interval '1 day' END,
      CASE WHEN r.status = 'rejected' THEN 'Mid-term exam week. Please ask again for a day after the exams.' END,
      r.asked, r.asked
    FROM public.employees e, public.leave_types lt
    WHERE e.school_id = v_school AND e.employee_number = r.num AND lt.school_id = v_school AND lt.code = r.code;
  END LOOP;

  -- Salary advances: one being repaid, one waiting for the director.
  INSERT INTO public.staff_advances(school_id, employee_id, amount, balance_remaining, monthly_deduction, num_instalments, reason, status, decided_by, decided_at, created_at, updated_at)
  SELECT v_school, e.id, 600000, 600000, 200000, 3, 'Rent deposit for a new house nearer school.', 'active', v_ruth, '2026-09-03 11:00+03', '2026-09-02 16:20+03', '2026-09-03 11:00+03'
  FROM public.employees e WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-006';
  INSERT INTO public.staff_advances(school_id, employee_id, amount, balance_remaining, monthly_deduction, num_instalments, reason, status, created_at, updated_at)
  SELECT v_school, e.id, 450000, 450000, 150000, 3, 'Secondary school fees for my son (Term 3).', 'pending', '2026-10-15 13:10+03', '2026-10-15 13:10+03'
  FROM public.employees e WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-010';

  ---------------------------------------------------------------------------------------------
  -- 6. Running costs, September to mid-October.
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.school_expense_categories(school_id, name, code) VALUES
    (v_school, 'Food and kitchen', 'FOOD'), (v_school, 'Utilities', 'UTIL'), (v_school, 'Transport and fuel', 'TRANS'),
    (v_school, 'Teaching materials', 'MAT'), (v_school, 'Repairs and maintenance', 'REPAIR'),
    (v_school, 'Security and cleaning', 'SERV'), (v_school, 'Exams and printing', 'EXAM'), (v_school, 'Internet and phones', 'ICT');
  INSERT INTO public.school_expenses(school_id, category_id, amount, spent_on, payment_channel, recipient_payee, description, reference_number, academic_year_id, term_id, recorded_by, status, created_at)
  SELECT v_school, c.id, x.amount, x.spent, x.channel, x.payee, x.what, x.ref, v_year, v_term, v_prossy,
         CASE WHEN x.spent < '2026-10-01' THEN 'approved' ELSE 'recorded' END, x.spent + time '15:00'
  FROM (VALUES
    ('FOOD', 1850000, '2026-09-01'::date, 'bank_transfer', 'Nakasero Market Wholesalers', 'Maize flour, beans and rice for September', 'INV-2207'),
    ('FOOD',  420000, '2026-09-04'::date, 'cash',          'Kakira Sugar Depot, Luzira', 'Sugar, 6 bags', 'RCT-118'),
    ('FOOD',  360000, '2026-09-15'::date, 'mobile_money',  'Mama Grace Vegetables', 'Vegetables and fruit, two weeks', 'MM-7731'),
    ('FOOD',  690000, '2026-09-21'::date, 'cash',          'Mukwano cooking oil dealer', 'Cooking oil and salt', 'RCT-131'),
    ('FOOD', 1920000, '2026-10-01'::date, 'bank_transfer', 'Nakasero Market Wholesalers', 'Maize flour, beans and rice for October', 'INV-2264'),
    ('FOOD',  380000, '2026-10-12'::date, 'mobile_money',  'Mama Grace Vegetables', 'Vegetables and fruit, two weeks', 'MM-8015'),
    ('UTIL',  640000, '2026-09-08'::date, 'mobile_money',  'UEDCL (Yaka)', 'Electricity tokens, September', 'YAKA-9921'),
    ('UTIL',  285000, '2026-09-10'::date, 'bank_transfer', 'National Water and Sewerage Corporation', 'Water bill, August', 'NWSC-08'),
    ('UTIL',  710000, '2026-10-06'::date, 'mobile_money',  'UEDCL (Yaka)', 'Electricity tokens, October', 'YAKA-1043'),
    ('UTIL',  301000, '2026-10-09'::date, 'bank_transfer', 'National Water and Sewerage Corporation', 'Water bill, September', 'NWSC-09'),
    ('TRANS', 480000, '2026-09-05'::date, 'cash',          'Total Energies, Mutungo', 'Diesel for the school van', 'FUEL-301'),
    ('TRANS', 520000, '2026-09-19'::date, 'cash',          'Total Energies, Mutungo', 'Diesel for the school van', 'FUEL-322'),
    ('TRANS', 350000, '2026-09-26'::date, 'cash',          'Kisekka Motors', 'Van service and brake pads', 'JOB-5590'),
    ('TRANS', 505000, '2026-10-03'::date, 'cash',          'Total Energies, Mutungo', 'Diesel for the school van', 'FUEL-346'),
    ('MAT',   960000, '2026-09-02'::date, 'bank_transfer', 'Aristoc Booklex', 'Cambridge Primary workbooks, Years 3 to 6 (top-up)', 'INV-AB-4410'),
    ('MAT',   245000, '2026-09-18'::date, 'cash',          'Kampala Stationers', 'Chart paper, markers and glue', 'RCT-2203'),
    ('MAT',   180000, '2026-10-07'::date, 'cash',          'Kampala Stationers', 'Science kit: magnets, bulbs, wires', 'RCT-2240'),
    ('REPAIR', 430000, '2026-09-24'::date, 'cash',         'Okello Fundi Works', 'Fixed two classroom doors and window panes (Year 2)', 'RCT-77'),
    ('REPAIR', 260000, '2026-10-14'::date, 'mobile_money', 'Ssali Plumbing', 'Repaired leaking taps in the girls'' toilets', 'MM-8102'),
    ('SERV',  900000, '2026-09-30'::date, 'bank_transfer', 'Ultimate Security Ltd', 'Night guards, September', 'INV-US-0930'),
    ('SERV',  250000, '2026-09-30'::date, 'mobile_money',  'Clean Touch Services', 'Compound and toilet cleaning, September', 'MM-7990'),
    ('EXAM',  315000, '2026-10-08'::date, 'cash',          'Quick Print, Bugolobi', 'Printing mid-term exam papers, Years 1 to 6', 'RCT-QP-561'),
    ('ICT',   280000, '2026-09-03'::date, 'mobile_money',  'MTN Uganda', 'Office internet bundle, September', 'MTN-0903'),
    ('ICT',   280000, '2026-10-02'::date, 'mobile_money',  'MTN Uganda', 'Office internet bundle, October', 'MTN-1002')
  ) AS x(code, amount, spent, channel, payee, what, ref)
  JOIN public.school_expense_categories c ON c.school_id = v_school AND c.code = x.code;

  ---------------------------------------------------------------------------------------------
  -- 7. Admissions: three families waiting for a decision, one turned away (class full).
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.admission_applications(school_id, student_first_name, student_last_name, dob, gender, class_id, status, created_by, reviewed_by, reviewed_at, created_at)
  SELECT v_school, x.f, x.l, x.dob, x.g, c.id, x.status, v_prossy,
         CASE WHEN x.status <> 'pending' THEN v_joseph END, CASE WHEN x.status <> 'pending' THEN x.asked + interval '2 days' END, x.asked
  FROM (VALUES
    ('Amara', 'Byaruhanga', '2019-03-14'::date, 'female', 'Year 2', 'pending', '2026-10-05 10:30+03'::timestamptz),
    ('Daniel', 'Ouma', '2022-07-02'::date, 'male', 'KG 1', 'pending', '2026-10-13 09:15+03'::timestamptz),
    ('Hope', 'Atuhaire', '2017-11-21'::date, 'female', 'Year 4', 'pending', '2026-10-16 11:45+03'::timestamptz),
    ('Joel', 'Kiggundu', '2016-05-30'::date, 'male', 'Year 5', 'rejected', '2026-09-08 14:00+03'::timestamptz)
  ) AS x(f, l, dob, g, cls, status, asked)
  JOIN public.classes c ON c.school_id = v_school AND c.name = x.cls;
  INSERT INTO public.admission_application_guardians(application_id, name, relationship, phone, is_primary, is_emergency)
  SELECT a.id, x.parent, x.rel, x.phone, true, true
  FROM (VALUES ('Amara', 'Grace Byaruhanga', 'Mother', '0393 100 051'), ('Daniel', 'Samuel Ouma', 'Father', '0393 100 052'),
               ('Hope', 'Juliet Atuhaire', 'Mother', '0393 100 053'), ('Joel', 'Ronald Kiggundu', 'Father', '0393 100 054')) AS x(child, parent, rel, phone)
  JOIN public.admission_applications a ON a.school_id = v_school AND a.student_first_name = x.child;

  ---------------------------------------------------------------------------------------------
  -- 8. Mid-term exams (12-16 October): Years 1 to 6, English, Mathematics and Science, marked by
  --    the subject teacher through the app's own marking function. Grading: Cambridge bands.
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.grading_scales(school_id, name, formula, bands, rounding, is_default) VALUES
    (v_school, 'Cambridge-style percentages', 'mean',
     '[{"minPct":90,"maxPct":100,"grade":"A*","points":1},{"minPct":80,"maxPct":89,"grade":"A","points":2},{"minPct":70,"maxPct":79,"grade":"B","points":3},{"minPct":60,"maxPct":69,"grade":"C","points":4},{"minPct":50,"maxPct":59,"grade":"D","points":5},{"minPct":40,"maxPct":49,"grade":"E","points":6},{"minPct":0,"maxPct":39,"grade":"U","points":9}]'::jsonb,
     'whole', true);
  FOR t IN
    SELECT c.id AS class_id, c.name AS class_name, s.id AS subject_id, s.code, s.name AS subject_name,
           COALESCE(p.auth_user_id, ct_p.auth_user_id) AS marker,
           (date '2026-10-12' + (CASE s.code WHEN 'ENG' THEN 0 WHEN 'MAT' THEN 1 ELSE 2 END)) AS exam_day
    FROM public.classes c JOIN public.subjects s ON s.school_id = c.school_id AND s.code IN ('ENG', 'MAT', 'SCI')
    LEFT JOIN public.teaching_allocations ta ON ta.class_id = c.id AND ta.subject_id = s.id AND ta.effective_to IS NULL
    LEFT JOIN public.employees e ON e.id = ta.teacher_id LEFT JOIN public.people p ON p.id = e.person_id
    JOIN public.class_teachers ct ON ct.class_id = c.id AND ct.effective_to IS NULL
    JOIN public.employees ct_e ON ct_e.id = ct.teacher_id JOIN public.people ct_p ON ct_p.id = ct_e.person_id
    WHERE c.school_id = v_school AND c.name LIKE 'Year %'
  LOOP
    v_id := md5('rao-lead:exam:' || t.class_name || ':' || t.code)::uuid;
    INSERT INTO public.exam_sittings(id, school_id, subject_id, class_id, term_label, title, exam_date, max_marks, venue_note, status, created_by, created_at)
    VALUES (v_id, v_school, t.subject_id, t.class_id, 'Term 1, 2026', 'Mid-term exam: ' || t.subject_name, t.exam_day, 100,
            'Own classroom', 'draft', v_joseph, '2026-10-05 09:00+03');
    PERFORM set_config('request.jwt.claims', json_build_object('sub', t.marker, 'role', 'authenticated')::text, true);
    FOR r IN SELECT se.student_id FROM public.student_enrolments se WHERE se.class_id = t.class_id AND se.status = 'active' LOOP
      v_ability := 52 + abs(hashtext(r.student_id::text)) % 40;                                  -- each pupil's usual level
      v_score := LEAST(100, GREATEST(18, v_ability + (abs(hashtext(r.student_id::text || t.code)) % 21) - 10));
      -- Ethan (the demo pupil): marks that match his teachers' notes.
      IF EXISTS (SELECT 1 FROM public.students st WHERE st.id = r.student_id AND st.admission_number = 'RAO-2026-0031') THEN
        v_score := CASE t.code WHEN 'ENG' THEN 74 WHEN 'MAT' THEN 86 ELSE 71 END;
      END IF;
      PERFORM public.record_exam_mark(v_id, r.student_id, v_score, NULL);
    END LOOP;
    UPDATE public.exam_sittings SET status = 'marks_entered', updated_at = t.exam_day + time '17:00' WHERE id = v_id;
  END LOOP;
  -- Marks come in a few days after each paper.
  UPDATE public.learning_results lr SET created_at = es.exam_date + time '17:00' + (abs(hashtext(lr.student_id::text)) % 2 + 1) * interval '1 day',
    marked_at = es.exam_date + time '17:00' + (abs(hashtext(lr.student_id::text)) % 2 + 1) * interval '1 day'
  FROM public.exam_sittings es WHERE es.school_id = v_school AND lr.school_id = v_school
    AND EXISTS (SELECT 1 FROM public.exam_marks em WHERE em.sitting_id = es.id AND em.learning_result_id = lr.id);

  ---------------------------------------------------------------------------------------------
  -- 9. Clubs, with pupils enrolled through the app's own function (paid clubs add a fee charge).
  ---------------------------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_prossy_auth, 'role', 'authenticated')::text, true);
  FOR r IN SELECT * FROM (VALUES
    ('Football', 'sports', false, 0, 'RAO-ST-013', 30, 'Year 3,Year 4,Year 5,Year 6', 4),
    ('Music and drumming', 'arts', true, 60000, 'RAO-ST-013', 25, 'Year 1,Year 2,Year 3,Year 4', 3),
    ('Chess club', 'academic_club', false, 0, 'RAO-ST-011', 20, 'Year 4,Year 5,Year 6', 3),
    ('Swimming', 'sports', true, 150000, 'RAO-ST-013', 16, 'Year 2,Year 3,Year 4,Year 5,Year 6', 2)
  ) AS x(name, cat, paid, fee, lead_num, cap, classes, every) LOOP
    v_id := md5('rao-lead:club:' || r.name)::uuid;
    INSERT INTO public.school_activities(id, school_id, academic_year_id, term_id, name, category, is_paid, fee_amount, lead_teacher_id, capacity, status)
    SELECT v_id, v_school, v_year, v_term, r.name, r.cat, r.paid, r.fee, e.id, r.cap, 'active'
    FROM public.employees e WHERE e.school_id = v_school AND e.employee_number = r.lead_num;
    PERFORM public.enroll_students_in_activity(v_school, v_id, ARRAY(
      SELECT se.student_id FROM public.student_enrolments se JOIN public.classes c ON c.id = se.class_id
      WHERE se.school_id = v_school AND se.status = 'active' AND c.name = ANY (string_to_array(r.classes, ','))
        AND abs(hashtext(se.student_id::text || r.name)) % r.every = 0
      ORDER BY se.student_id LIMIT r.cap));
  END LOOP;

  ---------------------------------------------------------------------------------------------
  -- 10. The store: stock received, one teacher's request handed out, one waiting.
  ---------------------------------------------------------------------------------------------
  v_store := md5('rao-lead:store')::uuid;
  INSERT INTO public.stores(id, school_id, name, location) VALUES (v_store, v_school, 'Main store', 'Next to the school office');
  INSERT INTO public.item_categories(school_id, name, code, description) VALUES
    (v_school, 'Stationery', 'STAT', 'Books, pens, chalk and markers'),
    (v_school, 'Cleaning', 'CLEAN', 'Soap, detergent and toilet paper'),
    (v_school, 'Sports and music', 'SPORT', 'Balls, sports kit and instruments'),
    (v_school, 'ICT equipment', 'ICT', 'Computers, projectors and printers');
  INSERT INTO public.consumables(school_id, store_id, category_id, name, sku, unit, reorder_level)
  SELECT v_school, v_store, c.id, x.name, x.sku, x.unit, x.reorder
  FROM (VALUES
    ('STAT', 'Exercise books (96 pages)', 'STAT-EX96', 'book', 100),
    ('STAT', 'Whiteboard markers', 'STAT-WBM', 'piece', 40),
    ('STAT', 'Manila paper', 'STAT-MAN', 'sheet', 50),
    ('STAT', 'Pencils (HB)', 'STAT-PEN', 'piece', 100),
    ('CLEAN', 'Liquid soap (5 litres)', 'CLN-SOAP', 'jerrycan', 4),
    ('CLEAN', 'Toilet paper', 'CLN-TP', 'roll', 60),
    ('SPORT', 'Footballs (size 4)', 'SPT-FB4', 'piece', 4)
  ) AS x(cat, name, sku, unit, reorder)
  JOIN public.item_categories c ON c.school_id = v_school AND c.code = x.cat;
  INSERT INTO public.equipment_assets(school_id, store_id, category_id, name, asset_tag, serial_number, status, condition, purchase_date, purchase_cost)
  SELECT v_school, v_store, c.id, x.name, x.tag, x.serial, x.status, x.cond, x.bought, x.cost
  FROM (VALUES
    ('Epson projector', 'RAO-ICT-001', 'EB-X51-7731', 'assigned', 'good', '2024-02-10'::date, 2350000),
    ('HP laptop (ICT room)', 'RAO-ICT-002', '5CD2338K1Q', 'available', 'good', '2024-02-10'::date, 2600000),
    ('HP laptop (ICT room)', 'RAO-ICT-003', '5CD2338K2W', 'available', 'good', '2024-02-10'::date, 2600000),
    ('HP laptop (ICT room)', 'RAO-ICT-004', '5CD2338K7Z', 'under_maintenance', 'fair', '2024-02-10'::date, 2600000),
    ('Canon printer and copier', 'RAO-ICT-005', 'IR2425-0091', 'available', 'good', '2025-01-20'::date, 3900000),
    ('Keyboard (music room)', 'RAO-MUS-001', 'YPT-260-551', 'assigned', 'good', '2023-08-14'::date, 1450000)
  ) AS x(name, tag, serial, status, cond, bought, cost)
  JOIN public.item_categories c ON c.school_id = v_school AND c.code = CASE WHEN x.tag LIKE 'RAO-ICT%' THEN 'ICT' ELSE 'SPORT' END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_joseph_auth, 'role', 'authenticated')::text, true);
  PERFORM public.record_stock_receipt(v_school, v_store, 'Kampala Stationers', 'KS-DN-4471', v_joseph, 'Term 1 delivery',
    (SELECT jsonb_agg(jsonb_build_object('consumable_id', c.id, 'quantity', x.qty, 'unit_cost', x.cost))
     FROM (VALUES ('STAT-EX96', 600, 1200), ('STAT-WBM', 120, 2500), ('STAT-MAN', 200, 500), ('STAT-PEN', 500, 300),
                  ('CLN-SOAP', 10, 28000), ('CLN-TP', 240, 1500), ('SPT-FB4', 6, 45000)) AS x(sku, qty, cost)
     JOIN public.consumables c ON c.school_id = v_school AND c.sku = x.sku));
  UPDATE public.stock_receipts SET received_date = '2026-08-28', created_at = '2026-08-28 11:00+03' WHERE school_id = v_school AND reference_number = 'KS-DN-4471';

  -- Ms Atim's request for Year 3 (handed out), and Mr Mugisha's for Year 4 (waiting).
  v_req := md5('rao-lead:req:atim')::uuid;
  INSERT INTO public.stock_requests(id, school_id, requester_id, department, purpose, status, requested_date, created_at)
  SELECT v_req, v_school, e.person_id, 'Primary', 'Year 3 exercise books and markers for the term', 'pending', '2026-09-02', '2026-09-02 08:30+03'
  FROM public.employees e WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-008';
  INSERT INTO public.stock_request_lines(request_id, consumable_id, requested_qty)
  SELECT v_req, c.id, x.qty FROM (VALUES ('STAT-EX96', 60), ('STAT-WBM', 10)) AS x(sku, qty) JOIN public.consumables c ON c.school_id = v_school AND c.sku = x.sku;
  PERFORM public.issue_stock_for_request(v_school, v_req, v_joseph,
    (SELECT jsonb_agg(jsonb_build_object('consumable_id', l.consumable_id, 'quantity', l.requested_qty)) FROM public.stock_request_lines l WHERE l.request_id = v_req));
  UPDATE public.stock_requests SET decided_at = '2026-09-02 10:00+03', updated_at = '2026-09-02 10:00+03' WHERE id = v_req;
  v_req := md5('rao-lead:req:mugisha')::uuid;
  INSERT INTO public.stock_requests(id, school_id, requester_id, department, purpose, status, requested_date, created_at)
  SELECT v_req, v_school, e.person_id, 'Primary', 'Manila paper and markers for the Year 4 fractions display', 'pending', '2026-10-15', '2026-10-15 16:10+03'
  FROM public.employees e WHERE e.school_id = v_school AND e.employee_number = 'RAO-ST-009';
  INSERT INTO public.stock_request_lines(request_id, consumable_id, requested_qty)
  SELECT v_req, c.id, x.qty FROM (VALUES ('STAT-MAN', 12), ('STAT-WBM', 6)) AS x(sku, qty) JOIN public.consumables c ON c.school_id = v_school AND c.sku = x.sku;

  ---------------------------------------------------------------------------------------------
  -- 11. October fee payments: some families paying their second half, recorded by the admin.
  ---------------------------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_prossy_auth, 'role', 'authenticated')::text, true);
  FOR r IN
    SELECT a.student_id, a.balance, p.first_name, p.last_name,
           row_number() OVER (ORDER BY abs(hashtext(a.student_id::text))) AS n
    FROM public.student_fee_accounts a JOIN public.students s ON s.id = a.student_id JOIN public.people p ON p.id = s.person_id
    WHERE a.school_id = v_school AND a.term_id = v_term AND a.balance > 0
      AND s.admission_number <> 'RAO-2026-0031'                     -- Ethan's family still owes (parent demo)
  LOOP
    CONTINUE WHEN r.n > 9;
    v_paid := CASE WHEN r.n <= 5 THEN r.balance ELSE round(r.balance / 2, -3) END;
    PERFORM public.record_fee_payment(v_school, r.student_id, v_paid, ('2026-10-01'::date + (r.n * 2)::int),
      CASE WHEN r.n % 2 = 0 THEN 'mobile_money' ELSE 'bank' END, 'RAO-OCT-' || r.n, 'Parent of ' || r.first_name || ' ' || r.last_name, NULL, NULL);
    DROP TABLE IF EXISTS pg_temp.tmp_fee_alloc;   -- record_fee_payment's staging table, one per payment
  END LOOP;

  ---------------------------------------------------------------------------------------------
  -- 12. Two more notices from the head.
  ---------------------------------------------------------------------------------------------
  INSERT INTO public.school_announcements(school_id, title, body, priority, target_audience, published_by, published_at)
  VALUES
    (v_school, 'Mid-term exams next week', 'Mid-term exams for Years 1 to 6 run from Monday 12 to Friday 16 October. Please make sure your child sleeps early and brings a pencil, ruler and eraser.', 'important', 'parents', v_joseph, '2026-10-07 15:00+03'),
    (v_school, 'Staff meeting on Wednesday 21 October', 'We will review schemes of work and mid-term results at 4:30 pm in the staff room.', 'normal', 'staff', v_joseph, '2026-10-16 12:00+03');

  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'RAO School leadership demo data added.';
END
$lead$;
COMMIT;
