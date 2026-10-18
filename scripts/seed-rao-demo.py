#!/usr/bin/env python3
"""
RAO School demo: a believable Cambridge KG–Year 6 school for showing SomaCampus.

50 pupils in 8 classes (KG 1, KG 2, Year 1–6), 10 teachers, a director, a principal and an
admin; Term 1 of 2026–27 under way: a published timetable, approved and draft term plans linked
to the official Cambridge goals, recorded lessons, morning registers, fees and payments, homework
on paper, online quizzes with results, notes for parents and an announcement.

Two steps, both safe to repeat:
  1. Sign-ins: creates the staff, one parent and one pupil login through the Supabase admin API
     (SUPABASE_URL or VITE_SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY, from the environment).
     Usernames and passwords are written to --logins (keep that file out of git).
  2. Data: writes one SQL file (--sql) that adds the school in a single transaction. Apply it with
     psql against the project's database. It refuses to run twice.

  python3 scripts/seed-rao-demo.py --logins .local-archive/rao-demo/logins.json --sql /tmp/rao.sql
"""
import argparse, datetime as dt, json, os, random, secrets, sys, urllib.error, urllib.request, uuid

NS = uuid.UUID('6f2b1c1e-5a3d-4b8e-9c71-2d4f0a7e5b13')
def uid(*parts: str) -> str: return str(uuid.uuid5(NS, '/'.join(parts)))
def q(v) -> str:
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"

SCHOOL = uid('school')
YEAR, TERM1, TERM2, TERM3 = uid('year'), uid('term', '1'), uid('term', '2'), uid('term', '3')
TERM_START, TODAY = dt.date(2026, 9, 1), dt.date(2026, 10, 18)
CAMBRIDGE_FRAMEWORK, CAMBRIDGE_VERSION = '6b03be21-1602-4c2c-957b-0fd86f9bc647', '4c9247e3-4d1e-4d7b-91c7-9ffb88beebc1'
CURRICULUM_SUBJECT = {'MAT': '48f7cf7a-e44c-474e-9725-3559bf3f3e51', 'ENG': '6494a441-f5d8-4c2b-841c-51096c1396f6', 'SCI': 'a82d59b2-f6be-4181-89d3-b0ef438b9cc7'}
BRANDING = {'primary': '#A51C24', 'accent': '#C9A44C', 'nav': '#161414'}

CLASSES = ['KG 1', 'KG 2', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6']
CLASS_ID = {c: uid('class', c) for c in CLASSES}
SUBJECTS = [('English', 'ENG'), ('Mathematics', 'MAT'), ('Science', 'SCI'), ('Global Perspectives', 'GP'), ('Computing', 'ICT'),
            ('Art & Design', 'ART'), ('Music', 'MUS'), ('Physical Education', 'PE'), ('Literacy', 'LIT'), ('Numeracy', 'NUM')]
SUBJECT_ID = {code: uid('subject', code) for _, code in SUBJECTS}

# key, first, last, gender, role on the record, sign-in role, teaching level, class teacher of
STAFF = [
    ('director', 'Ruth', 'Namakula', 'female', 'Director', 'principal', None, None),
    ('principal', 'Joseph', 'Ssemakula', 'male', 'Principal (Headteacher)', 'principal', None, None),
    ('admin', 'Prossy', 'Nalwoga', 'female', 'School Administrator', 'admin', None, None),
    ('t_kg1', 'Esther', 'Nakimuli', 'female', 'Teacher', 'teacher', 'kindergarten', 'KG 1'),
    ('t_kg2', 'Harriet', 'Achan', 'female', 'Teacher', 'teacher', 'kindergarten', 'KG 2'),
    ('t_y1', 'Moses', 'Kato', 'male', 'Teacher', 'teacher', 'primary', 'Year 1'),
    ('t_y2', 'Agnes', 'Nabirye', 'female', 'Teacher', 'teacher', 'primary', 'Year 2'),
    ('t_y3', 'Florence', 'Atim', 'female', 'Teacher', 'teacher', 'primary', 'Year 3'),
    ('t_y4', 'Brian', 'Mugisha', 'male', 'Teacher', 'teacher', 'primary', 'Year 4'),
    ('t_y5', 'Rebecca', 'Namutebi', 'female', 'Teacher', 'teacher', 'primary', 'Year 5'),
    ('t_y6', 'Paul', 'Ocen', 'male', 'Teacher', 'teacher', 'primary', 'Year 6'),
    ('t_sci', 'Christine', 'Akello', 'female', 'Teacher', 'teacher', 'primary', None),
    ('t_arts', 'Isaac', 'Lubega', 'male', 'Teacher', 'teacher', 'primary', None),
]
# Left without a sign-in, to show "Create sign-in" in the demo.
NO_SIGN_IN = {'t_sci'}
EMP = {s[0]: uid('employee', s[0]) for s in STAFF}
STAFF_PERSON = {s[0]: uid('person', s[0]) for s in STAFF}

# teacher → (class, subject code, periods a week)
ALLOC = []
for c, t in (('KG 1', 't_kg1'), ('KG 2', 't_kg2')):
    ALLOC += [(t, c, 'LIT', 8), (t, c, 'NUM', 8), (t, c, 'ART', 4), (t, c, 'MUS', 3), (t, c, 'PE', 4)]
for c, t in (('Year 1', 't_y1'), ('Year 2', 't_y2')):
    ALLOC += [(t, c, 'ENG', 7), (t, c, 'MAT', 7), (t, c, 'SCI', 4), (t, c, 'GP', 3)]
ALLOC += [('t_y3', c, 'ENG', 7) for c in ('Year 3', 'Year 4')] + [('t_y3', c, 'GP', 3) for c in ('Year 3', 'Year 4')]
ALLOC += [('t_y4', c, 'MAT', 7) for c in ('Year 3', 'Year 4', 'Year 5')]
ALLOC += [('t_y5', c, 'ENG', 7) for c in ('Year 5', 'Year 6')] + [('t_y5', c, 'GP', 3) for c in ('Year 5', 'Year 6')]
ALLOC += [('t_y6', 'Year 6', 'MAT', 7)] + [('t_y6', c, 'ICT', 2) for c in ('Year 3', 'Year 4', 'Year 5', 'Year 6')]
ALLOC += [('t_sci', c, 'SCI', 5) for c in ('Year 3', 'Year 4', 'Year 5', 'Year 6')]
ALLOC += [('t_arts', c, s, 2) for c in ('Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6') for s in ('ART', 'MUS', 'PE')]

PERIODS = [('08:00', '08:40'), ('08:40', '09:20'), ('09:20', '10:00'), ('10:30', '11:10'), ('11:10', '11:50'), ('11:50', '12:30'), ('14:00', '14:40'), ('14:40', '15:20')]

PUPILS = {  # class → pupils (first, last, gender)
    'KG 1': [('Nathan', 'Ssekandi', 'male'), ('Hope', 'Nakato', 'female'), ('Joel', 'Mukiibi', 'male'), ('Sarah', 'Nalubega', 'female'), ('Liam', 'Opio', 'male')],
    'KG 2': [('Abigail', 'Nantongo', 'female'), ('Ryan', 'Kasozi', 'male'), ('Precious', 'Akello', 'female'), ('Elijah', 'Wasswa', 'male'), ('Joy', 'Namuli', 'female'), ('Daniel', 'Ochieng', 'male')],
    'Year 1': [('Mia', 'Kintu', 'female'), ('Samuel', 'Byaruhanga', 'male'), ('Esther', 'Nabukenya', 'female'), ('Aaron', 'Tumusiime', 'male'), ('Gift', 'Amoding', 'female'), ('Isaac', 'Kiggundu', 'male')],
    'Year 2': [('Ruth', 'Nambi', 'female'), ('Mark', 'Okello', 'male'), ('Faith', 'Nassimbwa', 'female'), ('Joshua', 'Ssali', 'male'), ('Angel', 'Atuhaire', 'female'), ('Brian', 'Kiwanuka', 'male')],
    'Year 3': [('Ivan', 'Mutebi', 'male'), ('Patience', 'Namugga', 'female'), ('Emmanuel', 'Ojok', 'male'), ('Martha', 'Nakiganda', 'female'), ('Timothy', 'Bwire', 'male'), ('Rachel', 'Achieng', 'female'), ('Allan', 'Ssemwogerere', 'male')],
    'Year 4': [('Ethan', 'Kintu', 'male'), ('Grace', 'Nabatanzi', 'female'), ('Peter', 'Lwanga', 'male'), ('Diana', 'Auma', 'female'), ('Collins', 'Mwesigwa', 'male'), ('Shamim', 'Nakawungu', 'female'), ('Jonathan', 'Odongo', 'male')],
    'Year 5': [('Victoria', 'Namirembe', 'female'), ('Kevin', 'Sserunjogi', 'male'), ('Mercy', 'Adong', 'female'), ('Andrew', 'Kabuye', 'male'), ('Lillian', 'Nansamba', 'female'), ('Edwin', 'Tusiime', 'male'), ('Sharon', 'Apio', 'female')],
    'Year 6': [('Moses', 'Ssebuliba', 'male'), ('Brenda', 'Nakalema', 'female'), ('Hillary', 'Okot', 'male'), ('Doreen', 'Namubiru', 'female'), ('Ronald', 'Kasirye', 'male'), ('Stella', 'Akurut', 'female')],
}
# The demo family: Mrs Janet Kintu, mother of Ethan (Year 4) and Mia (Year 1). Ethan signs in himself.
DEMO_PARENT = ('Janet', 'Kintu', 'female', '0393 100 001')
DEMO_PUPIL = ('Year 4', 'Ethan')

WORDS = ['lion', 'zebra', 'mango', 'river', 'kite', 'drum', 'eagle', 'cloud', 'honey', 'tiger', 'melon', 'storm']

def admission_number(cls: str, first: str) -> str:
    """Pupils are numbered in class order, as the seed adds them (RAO-2026-001 upwards)."""
    n = 0
    for c in CLASSES:
        for f, _, _ in PUPILS[c]:
            n += 1
            if (c, f) == (cls, first):
                return f'RAO-2026-{n:03d}'
    raise ValueError(f'No pupil {first} in {cls}')

def sign_ins():
    out = [(k, f'{f.lower()}.{l.lower()}@raoschool.test', f'{f} {l}', role) for k, f, l, _, _, role, _, _ in STAFF if k not in NO_SIGN_IN]
    out.append(('parent', '256393100001@parents.somacampus.invalid', f'{DEMO_PARENT[0]} {DEMO_PARENT[1]}', 'parent'))
    out.append(('pupil', f'{admission_number(*DEMO_PUPIL).lower()}@pupils.somacampus.invalid', 'Ethan Kintu', 'student'))
    return out

def password_for(role: str) -> str:
    if role == 'student': return f'{secrets.choice(WORDS)}-{secrets.randbelow(900) + 100}'
    if role == 'parent': return f'{secrets.choice(WORDS)}-{secrets.choice(WORDS)}-{secrets.randbelow(90) + 10}'
    return f'Rao-{secrets.choice(WORDS)}-{secrets.randbelow(9000) + 1000}'

def admin_api(base: str, key: str, method: str, path: str, body=None):
    req = urllib.request.Request(f'{base}/auth/v1/admin/{path}', method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')

def ensure_sign_ins(path: str) -> dict:
    base = (os.environ.get('SUPABASE_URL') or os.environ.get('VITE_SUPABASE_URL') or '').rstrip('/')
    key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or ''
    if not base or not key: sys.exit('Set SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.')
    logins = json.load(open(path)) if os.path.exists(path) else {}
    for k, email, name, role in sign_ins():
        if k in logins and logins[k].get('auth_id'): continue
        password = password_for(role)
        status, body = admin_api(base, key, 'POST', 'users', {'email': email, 'password': password, 'email_confirm': True, 'user_metadata': {'full_name': name}})
        if status >= 300: sys.exit(f'Could not create the sign-in for {name}: {body}')
        logins[k] = {'name': name, 'role': role, 'username': email, 'password': password, 'auth_id': body['id']}
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    with open(path, 'w') as f: json.dump(logins, f, indent=2)
    os.chmod(path, 0o600)
    return logins

def weekdays(start: dt.date, end: dt.date):
    d = start
    while d <= end:
        if d.weekday() < 5: yield d
        d += dt.timedelta(days=1)

def build_timetable(rng: random.Random):
    """Places every allocation on the week grid with no teacher in two classes at once."""
    for _ in range(200):
        busy, grid, ok = set(), {}, True
        for c in CLASSES:
            lessons = [(t, s) for t, cl, s, n in ALLOC if cl == c for _ in range(n)]
            rng.shuffle(lessons)
            slots = [(d, p) for d in range(1, 6) for p in range(len(PERIODS))]
            for t, s in lessons:
                # spread a subject over the week: prefer a day without it yet
                options = [x for x in slots if (t, x) not in busy]
                options.sort(key=lambda x: (sum(1 for (cc, dd, pp), v in grid.items() if cc == c and dd == x[0] and v[1] == s), rng.random()))
                if not options: ok = False; break
                d, p = options[0]
                grid[(c, d, p)] = (t, s); busy.add((t, (d, p))); slots.remove((d, p))
            if not ok: break
        if ok: return grid
    sys.exit('Could not build a timetable without clashes.')

GENERIC_UNITS = {
    'ENG': ['Reading and talking about stories', 'Writing sentences and short texts', 'Poems and performance'],
    'MAT': ['Numbers and place value', 'Adding and subtracting', 'Shapes and measures'],
    'SCI': ['Living things', 'Materials around us', 'Light and sound'],
    'GP': ['Our community', 'Keeping healthy', 'Water and the environment'],
    'ICT': ['Using a computer safely', 'Typing and saving work', 'Simple presentations'],
    'ART': ['Drawing what we see', 'Colour and pattern', 'Making a class display'],
    'MUS': ['Songs from Uganda', 'Rhythm and beat', 'Performing together'],
    'PE': ['Running and jumping', 'Ball skills', 'Team games'],
    'LIT': ['Letter sounds', 'Stories and pictures', 'Writing my name'],
    'NUM': ['Counting to 10', 'Shapes around us', 'Counting to 20'],
}
# Plans written in detail below; every other class and subject gets a simple approved plan.
DETAILED_PLANS = {('Year 4', 'MAT'), ('Year 3', 'MAT'), ('Year 3', 'ENG'), ('Year 5', 'ENG'), ('Year 4', 'SCI')}
# A few simple plans still waiting for approval, so the principal has something to approve.
DRAFT_PLANS = {('Year 6', 'MAT'), ('Year 2', 'ENG')}

def extras_sql() -> str:
    """Simple term plans for the remaining classes and subjects, and staff clock-ins. Safe to repeat."""
    rng = random.Random(77)
    out = []
    for t, c, s, _ in ALLOC:
        if (c, s) in DETAILED_PLANS: continue
        scheme = uid('scheme', c, s)
        year = int(c.split()[1]) if c.startswith('Year') else 1
        approved = (c, s) not in DRAFT_PLANS
        subject = next(n for n, code in SUBJECTS if code == s)
        units = GENERIC_UNITS[s]
        out.append(f"INSERT INTO public.schemes_of_work(id, school_id, academic_year_id, term_id, class_id, subject_id, stage_id, created_by_employee_id, title, overview_text, status, reviewed_by_person_id, reviewed_at) VALUES "
            f"({q(scheme)}, {q(SCHOOL)}, {q(YEAR)}, {q(TERM1)}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, (SELECT id FROM public.curriculum_stages WHERE version_id = {q(CAMBRIDGE_VERSION)} AND stage_number = {year}), "
            f"{q(EMP[t])}, {q(f'{c} {subject}, Term 1')}, {q('; '.join(units) + '.')}, {q('approved' if approved else 'draft')}, {q(STAFF_PERSON['principal'] if approved else None)}, {q('2026-08-29' if approved else None)}) ON CONFLICT (id) DO NOTHING;")
        for i, (title, w1, w2) in enumerate(zip(units, (1, 6, 11), (5, 10, 15)), 1):
            out.append(f"INSERT INTO public.medium_term_plans(id, scheme_id, unit_number, title, week_start, week_end, display_order) VALUES ({q(uid('unit', c, s, str(i)))}, {q(scheme)}, {i}, {q(title)}, {w1}, {w2}, {i}) ON CONFLICT (id) DO NOTHING;")
    for k, *_ in STAFF:
        for day in weekdays(dt.date(2026, 9, 28), dt.date(2026, 10, 16)):
            cin = dt.time(7, rng.randint(20, 59)) if rng.random() < 0.85 else dt.time(8, rng.randint(0, 15))
            cout = dt.time(rng.randint(16, 17), rng.randint(0, 59))
            hours = round(((cout.hour * 60 + cout.minute) - (cin.hour * 60 + cin.minute)) / 60, 2)
            out.append(f"INSERT INTO public.teacher_attendance(employee_id, school_id, date, clock_in, clock_out, verification_status, site_location, hours_worked) VALUES "
                f"({q(EMP[k])}, {q(SCHOOL)}, {q(day.isoformat())}, {q(cin.isoformat())}, {q(cout.isoformat())}, 'verified_manual', 'Mutungo Hill campus', {hours}) ON CONFLICT (employee_id, date) DO NOTHING;")
    return '\n'.join(out)

def build_sql(logins: dict) -> str:
    rng = random.Random(2026)
    auth = {k: v['auth_id'] for k, v in logins.items()}
    out = ["\\set ON_ERROR_STOP on", 'BEGIN;', "SET LOCAL statement_timeout = '600s';",
           f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.schools WHERE code = 'RAO') THEN RAISE EXCEPTION 'RAO School is already there'; END IF; END $$;"]
    add = out.append

    # School, year, terms, curriculum
    add(f"INSERT INTO public.schools(id, name, code, country, timezone, brand_color, settings) VALUES ({q(SCHOOL)}, 'RAO School', 'RAO', 'Uganda', 'Africa/Kampala', {q(BRANDING['primary'])}, {q(json.dumps({'branding': BRANDING, 'teachesOnline': False, 'homeworkUploads': False}))}::jsonb);")
    add(f"INSERT INTO public.academic_years(id, school_id, name, start_date, end_date, is_current) VALUES ({q(YEAR)}, {q(SCHOOL)}, 'Academic Year 2026-2027', '2026-09-01', '2027-07-15', true);")
    add(f"INSERT INTO public.terms(id, academic_year_id, name, term_number, start_date, end_date, is_current) VALUES "
        f"({q(TERM1)}, {q(YEAR)}, 'Term 1', 1, '2026-09-01', '2026-12-18', true), ({q(TERM2)}, {q(YEAR)}, 'Term 2', 2, '2027-01-05', '2027-04-02', false), ({q(TERM3)}, {q(YEAR)}, 'Term 3', 3, '2027-04-19', '2027-07-15', false);")
    for c in CLASSES:
        add(f"INSERT INTO public.classes(id, school_id, name, stage_level, capacity) VALUES ({q(CLASS_ID[c])}, {q(SCHOOL)}, {q(c)}, {q(c)}, 25);")
    for name, code in SUBJECTS:
        add(f"INSERT INTO public.subjects(id, school_id, name, code) VALUES ({q(SUBJECT_ID[code])}, {q(SCHOOL)}, {q(name)}, {q(code)});")
    adoption = uid('adoption')
    add(f"INSERT INTO public.school_curriculum_adoptions(id, school_id, framework_id, version_id, status, adopted_at) VALUES ({q(adoption)}, {q(SCHOOL)}, {q(CAMBRIDGE_FRAMEWORK)}, {q(CAMBRIDGE_VERSION)}, 'active', '2026-08-20');")
    for code, cs in CURRICULUM_SUBJECT.items():
        add(f"INSERT INTO public.school_curriculum_subject_maps(school_id, adoption_id, subject_id, curriculum_subject_id) VALUES ({q(SCHOOL)}, {q(adoption)}, {q(SUBJECT_ID[code])}, {q(cs)});")

    # Staff
    for i, (k, f, l, g, role_text, role, level, _) in enumerate(STAFF):
        email = logins[k]['username'] if k in logins else f'{f.lower()}.{l.lower()}@raoschool.test'
        add(f"INSERT INTO public.people(id, auth_user_id, first_name, last_name, gender, email, phone) VALUES ({q(STAFF_PERSON[k])}, {q(auth.get(k))}, {q(f)}, {q(l)}, {q(g)}, {q(email)}, {q(f'0393 2{i:02d} 1{i:02d}')});")
        add(f"INSERT INTO public.employees(id, person_id, school_id, employee_number, role, department, is_teacher, status, hire_date, contract_type, teaching_level) VALUES "
            f"({q(EMP[k])}, {q(STAFF_PERSON[k])}, {q(SCHOOL)}, {q(f'RAO-ST-{i + 1:03d}')}, {q(role_text)}, {q('Academics' if role == 'teacher' else 'Leadership' if role == 'principal' else 'Administration')}, {q(role == 'teacher')}, 'active', '2024-01-08', 'permanent', {q(level)});")
        if k in auth:
            add(f"INSERT INTO public.user_roles(user_id, school_id, role_id) VALUES ({q(auth[k])}, {q(SCHOOL)}, {q(role)});")
    for t, subj in sorted({(t, s) for t, _, s, _ in ALLOC}):
        add(f"INSERT INTO public.teacher_official_subjects(school_id, teacher_id, subject_id, appointed_at) VALUES ({q(SCHOOL)}, {q(EMP[t])}, {q(SUBJECT_ID[subj])}, '2024-01-08');")
    for t, c, s, n in ALLOC:
        add(f"INSERT INTO public.teaching_allocations(school_id, academic_year_id, class_id, subject_id, teacher_id, periods_per_week, status, allocation_source, approved_at, effective_from) VALUES "
            f"({q(SCHOOL)}, {q(YEAR)}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {q(EMP[t])}, {n}, 'approved', 'human', '2026-08-25', '2026-09-01');")
    for k, *_, ct in STAFF:
        if ct:
            add(f"INSERT INTO public.class_teachers(school_id, class_id, teacher_id, effective_from) VALUES ({q(SCHOOL)}, {q(CLASS_ID[ct])}, {q(EMP[k])}, '2026-09-01');")

    # Fees (before enrolment: enrolling a pupil bills the term's approved fees)
    cats = {'TUITION': uid('fee', 'tuition'), 'MEALS': uid('fee', 'meals')}
    add(f"INSERT INTO public.fee_categories(id, school_id, code, name, is_mandatory) VALUES ({q(cats['TUITION'])}, {q(SCHOOL)}, 'TUITION', 'Tuition', true), ({q(cats['MEALS'])}, {q(SCHOOL)}, 'MEALS', 'Meals', true);")
    tuition = {'KG 1': 850000, 'KG 2': 850000, 'Year 1': 1150000, 'Year 2': 1150000, 'Year 3': 1250000, 'Year 4': 1250000, 'Year 5': 1350000, 'Year 6': 1350000}
    for c in CLASSES:
        add(f"INSERT INTO public.fee_structures(school_id, academic_year_id, term_id, class_id, title, amount, fee_category_id, currency, approval_status, approved_at) VALUES "
            f"({q(SCHOOL)}, {q(YEAR)}, {q(TERM1)}, {q(CLASS_ID[c])}, {q(f'Tuition, Term 1 ({c})')}, {tuition[c]}, {q(cats['TUITION'])}, 'UGX', 'approved', '2026-08-20');")
    add(f"INSERT INTO public.fee_structures(school_id, academic_year_id, term_id, class_id, title, amount, fee_category_id, currency, approval_status, approved_at) VALUES "
        f"({q(SCHOOL)}, {q(YEAR)}, {q(TERM1)}, NULL, 'Meals, Term 1', 300000, {q(cats['MEALS'])}, 'UGX', 'approved', '2026-08-20');")

    # Pupils and parents
    pupil_ids, n = {}, 0
    birth_year = {'KG 1': 2022, 'KG 2': 2021, 'Year 1': 2020, 'Year 2': 2019, 'Year 3': 2018, 'Year 4': 2017, 'Year 5': 2016, 'Year 6': 2015}
    parents_made = {}
    for c in CLASSES:
        for f, l, g in PUPILS[c]:
            n += 1
            sid, pid = uid('student', c, f), uid('pperson', c, f)
            pupil_ids[(c, f)] = sid
            demo = (c, f) == DEMO_PUPIL
            add(f"INSERT INTO public.people(id, auth_user_id, first_name, last_name, gender, date_of_birth) VALUES ({q(pid)}, {q(auth.get('pupil') if demo else None)}, {q(f)}, {q(l)}, {q(g)}, {q(dt.date(birth_year[c], rng.randint(1, 12), rng.randint(1, 28)).isoformat())});")
            add(f"INSERT INTO public.students(id, person_id, admission_number, admission_date, status) VALUES ({q(sid)}, {q(pid)}, {q(admission_number(c, f))}, '2026-08-25', 'active');")
            if demo and 'pupil' in auth:
                add(f"INSERT INTO public.user_roles(user_id, school_id, role_id) VALUES ({q(auth['pupil'])}, {q(SCHOOL)}, 'student');")
            # The Kintu children share their mother; everyone else has one parent of their own.
            if l == 'Kintu':
                key = 'kintu'
                if key not in parents_made:
                    gp = uid('guardian', 'kintu')
                    parents_made[key] = gp
                    add(f"INSERT INTO public.people(id, auth_user_id, first_name, last_name, gender, phone) VALUES ({q(gp)}, {q(auth.get('parent'))}, {q(DEMO_PARENT[0])}, {q(DEMO_PARENT[1])}, 'female', {q(DEMO_PARENT[3])});")
                    if 'parent' in auth:
                        add(f"INSERT INTO public.user_roles(user_id, school_id, role_id) VALUES ({q(auth['parent'])}, {q(SCHOOL)}, 'parent');")
                gp, rel = parents_made[key], 'mother'
            else:
                gp = uid('guardian', c, f)
                pf = rng.choice(['Sarah', 'Grace', 'Robert', 'Josephine', 'Henry', 'Annet', 'Charles', 'Betty', 'Godfrey', 'Juliet', 'Ronald', 'Irene'])
                rel = 'mother' if pf in ('Sarah', 'Grace', 'Josephine', 'Annet', 'Betty', 'Juliet', 'Irene') else 'father'
                add(f"INSERT INTO public.people(id, first_name, last_name, gender, phone) VALUES ({q(gp)}, {q(pf)}, {q(l)}, {q('female' if rel == 'mother' else 'male')}, {q(f'0393 1{n:02d} {100 + n:03d}')});")
            add(f"INSERT INTO public.student_guardians(student_id, guardian_person_id, relationship, is_primary) VALUES ({q(sid)}, {q(gp)}, {q(rel)}, true);")
            add(f"INSERT INTO public.student_enrolments(student_id, school_id, class_id, academic_year_id, status, start_date) VALUES ({q(sid)}, {q(SCHOOL)}, {q(CLASS_ID[c])}, {q(YEAR)}, 'active', '2026-09-01');")

    # Timetable (made before term began, so lessons from the first week count)
    tt = uid('timetable')
    add(f"INSERT INTO public.timetables(id, school_id, term_id, name, is_active, status, published_at) VALUES ({q(tt)}, {q(SCHOOL)}, {q(TERM1)}, 'Term 1 2026', true, 'published', '2026-08-28');")
    grid = build_timetable(rng)
    entry = {}
    for (c, d, p), (t, s) in sorted(grid.items()):
        eid = uid('entry', c, str(d), str(p))
        entry[(c, d, p)] = (eid, t, s)
        add(f"INSERT INTO public.timetable_entries(id, timetable_id, class_id, subject_id, teacher_id, room_name, day_of_week, start_time, end_time, created_at) VALUES "
            f"({q(eid)}, {q(tt)}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {q(EMP[t])}, {q(c + ' room')}, {d}, {q(PERIODS[p][0])}, {q(PERIODS[p][1])}, '2026-08-28');")

    # Term plans with their units and Cambridge goals
    def objective(code: str) -> str:
        return f"(SELECT lo.id FROM public.learning_objectives lo JOIN public.curriculum_stages st ON st.id = lo.stage_id WHERE st.version_id = {q(CAMBRIDGE_VERSION)} AND lo.code = {q(code)} AND lo.is_authoritative LIMIT 1)"
    def stage(year: int) -> str:
        return f"(SELECT id FROM public.curriculum_stages WHERE version_id = {q(CAMBRIDGE_VERSION)} AND stage_number = {year})"
    plans = [
        # teacher, class, subject, title, status, review note, units: (title, w1, w2, focus, goal codes)
        ('t_y4', 'Year 4', 'MAT', 'Year 4 Mathematics, Term 1', 'approved', None, [
            ('Place value and big numbers', 1, 3, 'Read, write and round numbers to 10 000; place value.', ['4Np.01', '4Np.02', '4Np.03', '4Np.05']),
            ('Adding, subtracting and times tables', 4, 6, 'Add and subtract up to three digits; know times tables to 10.', ['4Ni.02', '4Ni.04', '4Ni.05']),
            ('Fractions', 7, 9, 'Equivalent fractions; add and subtract fractions with the same bottom number.', ['4Nf.01', '4Nf.04', '4Nf.05', '4Nf.07']),
            ('Time and timetables', 10, 12, 'Read 12- and 24-hour times; time intervals.', ['4Gt.01', '4Gt.02', '4Gt.03']),
            ('Shapes, perimeter and area', 13, 15, 'Measure perimeter and area of rectangles; 3D shapes.', ['4Gg.02', '4Gg.03', '4Gg.05']),
        ]),
        ('t_y4', 'Year 3', 'MAT', 'Year 3 Mathematics, Term 1', 'approved', None, [
            ('Counting and place value to 1000', 1, 4, 'Count, read and write numbers to 1000.', ['3Np.01', '3Np.02']),
            ('Addition and subtraction', 5, 9, 'Add and subtract 2- and 3-digit numbers.', ['3Ni.01', '3Ni.02']),
            ('Measures and time', 10, 15, 'Length, mass, capacity and time.', ['3Gt.01']),
        ]),
        ('t_y3', 'Year 3', 'ENG', 'Year 3 English, Term 1', 'draft', None, [
            ('Stories from Uganda and beyond', 1, 5, 'Read and retell stories; sentence punctuation.', []),
            ('Instructions and recounts', 6, 10, 'Write clear instructions and recounts.', []),
            ('Poems and performance', 11, 15, 'Read, learn and perform poems.', []),
        ]),
        ('t_y5', 'Year 5', 'ENG', 'Year 5 English, Term 1', 'draft', 'Please add the weeks for unit 3 and say which class readers you will use.', [
            ('Myths and legends', 1, 5, 'Features of myths; planning a myth.', []),
            ('Persuasive writing', 6, 10, 'Adverts and letters that persuade.', []),
            ('Poetry', 11, 15, 'Figurative language.', []),
        ]),
        ('t_sci', 'Year 4', 'SCI', 'Year 4 Science, Term 1', 'approved', None, [
            ('Living things and habitats', 1, 5, 'Classify living things; local habitats around Mutungo.', []),
            ('Solids, liquids and gases', 6, 10, 'Properties and changes of state.', []),
            ('Sound', 11, 15, 'How sounds are made and travel.', []),
        ]),
    ]
    plan_units = {}
    for t, c, s, title, status, note, units in plans:
        scheme = uid('scheme', c, s)
        year = int(c.split()[1])
        approved = status == 'approved'
        add(f"INSERT INTO public.schemes_of_work(id, school_id, academic_year_id, term_id, class_id, subject_id, stage_id, created_by_employee_id, title, overview_text, status, reviewed_by_person_id, reviewed_at, review_note) VALUES "
            f"({q(scheme)}, {q(SCHOOL)}, {q(YEAR)}, {q(TERM1)}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {stage(year)}, {q(EMP[t])}, {q(title)}, "
            f"{q('; '.join(u[0] for u in units) + '.')}, {q(status)}, {q(STAFF_PERSON['principal'] if approved or note else None)}, {q('2026-08-29' if approved or note else None)}, {q(note)});")
        for i, (ut, w1, w2, focus, goals) in enumerate(units, 1):
            unit = uid('unit', c, s, str(i))
            plan_units[(c, s, i)] = (unit, w1, w2, ut, goals)
            add(f"INSERT INTO public.medium_term_plans(id, scheme_id, unit_number, title, week_start, week_end, learning_focus, display_order) VALUES ({q(unit)}, {q(scheme)}, {i}, {q(ut)}, {w1}, {w2}, {q(focus)}, {i});")
            for g in goals:
                add(f"INSERT INTO public.term_plan_unit_goals(unit_id, objective_id, linked_by, is_active) SELECT {q(unit)}, {objective(g)}, {q(auth.get(t))}, true WHERE {objective(g)} IS NOT NULL;")

    # Recorded lessons: Mr Mugisha every school day since 21 September; other teachers the last two weeks.
    # The last Friday's Year 4 lesson is left for him to record late in the demo.
    notes = {
        'MAT': ['Worked through examples on the board, then pairs practised.', 'Quick recall warm-up, then problem solving in groups.', 'Pupils used counters and drawings before writing sums.'],
        'ENG': ['Shared reading, then pupils wrote three sentences of their own.', 'Phonics warm-up, then a short dictation.', 'Talked about the story, then pupils retold it in pairs.'],
        'SCI': ['Observed and recorded findings in a table.', 'Sorted pictures into groups and explained why.', 'Small practical in groups, then shared results.'],
        'GP': ['Discussed a local issue and listened to each other\'s views.'], 'ICT': ['Typed and saved a short document.'],
        'ART': ['Drew and coloured a local scene.'], 'MUS': ['Sang and clapped rhythms.'], 'PE': ['Running and ball games on the field.'],
        'LIT': ['Letter sounds and a picture story.'], 'NUM': ['Counting objects to 10 with songs.'],
    }
    statuses = ['completed'] * 8 + ['partial', 'struggled', 'advanced']
    recorded = 0
    for day in weekdays(dt.date(2026, 9, 21), dt.date(2026, 10, 16)):
        week = (day - TERM_START).days // 7 + 1
        for (c, d, p), (eid, t, s) in entry.items():
            if d != day.isoweekday(): continue
            hero = t == 't_y4'
            if not hero and (day < dt.date(2026, 10, 5) or c.startswith('KG') or rng.random() < 0.12): continue
            if hero and day == dt.date(2026, 10, 16) and c == 'Year 4': continue
            unit = next((u for (uc, us, _), u in plan_units.items() if uc == c and us == s and u[1] <= week <= u[2]), None)
            status = rng.choice(statuses)
            taught = f'{unit[3]}: ' + rng.choice(notes.get(s, ['Lesson taught as planned.'])) if unit else rng.choice(notes.get(s, ['Lesson taught as planned.']))
            lesson = uid('lesson', eid, day.isoformat())
            end = dt.datetime.combine(day, dt.time.fromisoformat(PERIODS[p][1]))
            add(f"INSERT INTO public.lessons(id, school_id, teacher_id, class_id, subject_id, timetable_entry_id, lesson_status, what_was_taught, visible_lesson_note, started_at, completed_at, submitted_at, lesson_date, plan_unit_id, recorded_late, recorded_by, recorded_by_role) VALUES "
                f"({q(lesson)}, {q(SCHOOL)}, {q(EMP[t])}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {q(eid)}, {q(status)}, {q(taught)}, {q(taught)}, "
                f"{q((end - dt.timedelta(minutes=40)).isoformat() + '+03')}, {q(end.isoformat() + '+03')}, {q((end + dt.timedelta(minutes=rng.randint(5, 90))).isoformat() + '+03')}, {q(day.isoformat())}, {q(unit[0] if unit else None)}, false, {q(auth.get(t))}, {q('teacher' if t in auth else None)});")
            if unit and unit[4]:
                for g in rng.sample(unit[4], k=min(2, len(unit[4]))):
                    add(f"INSERT INTO public.lesson_learning_objectives(lesson_id, learning_objective_id, is_primary) SELECT {q(lesson)}, {objective(g)}, true WHERE {objective(g)} IS NOT NULL ON CONFLICT DO NOTHING;")
            recorded += 1
    # Mr Mugisha's Year 4 Fractions unit: Place value and number work done; fractions under way.
    y4u1 = plan_units[('Year 4', 'MAT', 1)][0]
    add(f"INSERT INTO public.term_plan_unit_progress(unit_id, status, note, recorded_by) VALUES ({q(y4u1)}, 'done', 'All pupils can read and round numbers to 10 000. Two need more practice with zero as a place holder.', {q(auth.get('t_y4'))});")

    # Morning registers, 28 September to 16 October
    for c in CLASSES:
        ct = next(k for k, *_, cc in STAFF if cc == c)
        pupils = [pupil_ids[(c, f)] for f, _, _ in PUPILS[c]]
        for day in weekdays(dt.date(2026, 9, 28), dt.date(2026, 10, 16)):
            marks = [rng.choices(['present', 'late', 'absent'], [0.9, 0.05, 0.05])[0] for _ in pupils]
            sess = uid('register', c, day.isoformat())
            add(f"INSERT INTO public.student_attendance_sessions(id, school_id, class_id, date, total_students, present_count, absent_count, late_count, excused_count, class_teacher_id, recorded_by_teacher_id, recorded_at) VALUES "
                f"({q(sess)}, {q(SCHOOL)}, {q(CLASS_ID[c])}, {q(day.isoformat())}, {len(pupils)}, {marks.count('present')}, {marks.count('absent')}, {marks.count('late')}, 0, {q(EMP[ct])}, {q(EMP[ct])}, {q(day.isoformat() + 'T08:05:00+03')});")
            for sid, m in zip(pupils, marks):
                add(f"INSERT INTO public.student_attendance_records(session_id, student_id, school_id, class_id, date, status, recorded_by, recorded_at) VALUES ({q(sess)}, {q(sid)}, {q(SCHOOL)}, {q(CLASS_ID[c])}, {q(day.isoformat())}, {q(m)}, {q(EMP[ct])}, {q(day.isoformat() + 'T08:05:00+03')});")

    # Homework on paper
    hw = [('t_y4', 'Year 4', 'MAT', 'Times tables practice', 'Learn the 6, 7 and 8 times tables. Complete the sheet in your exercise book.', 'worksheet', '2026-10-14', '2026-10-21'),
          ('t_y3', 'Year 3', 'ENG', 'My reading log', 'Read for 15 minutes each evening and write the title and one sentence about it.', 'homework', '2026-10-12', '2026-10-23'),
          ('t_sci', 'Year 4', 'SCI', 'Habitats around my home', 'Draw two living things you find near your home and say where they live.', 'homework', '2026-10-13', '2026-10-20')]
    for t, c, s, title, text, kind, set_on, due in hw:
        add(f"INSERT INTO public.assignments(school_id, teacher_id, class_id, subject_id, title, instructions, assigned_date, due_date, submission_type, evidence_track, status) VALUES "
            f"({q(SCHOOL)}, {q(EMP[t])}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {q(title)}, {q(text)}, {q(set_on)}, {q(due)}, {q(kind)}, 'diagnostic_evidence', 'published');")

    # Online quizzes (after enrolment: publishing tells pupils and parents)
    quizzes = [
        ('Year 4', 'MAT', 'Fractions check', 'Answer every question.', '2026-10-23', [
            ('mcq', 'Which fraction is the same as 1/2?', ['2/4', '1/4', '2/3', '1/3'], 0, 'Cut a cake into 4. Two pieces are half of the cake, so 2/4 = 1/2.'),
            ('mcq', 'What is 2/5 + 1/5?', ['3/5', '3/10', '2/5', '1/5'], 0, 'The bottom numbers are the same, so add the top numbers: 2 + 1 = 3. The answer is 3/5.'),
            ('mcq', 'Which is bigger: 3/8 or 5/8?', ['5/8', '3/8', 'They are the same', 'You cannot tell'], 0, 'The bottom numbers are the same. 5 pieces is more than 3 pieces.'),
            ('true_false', '1/3 is bigger than 1/4.', None, True, 'Thirds are bigger pieces than quarters, so 1/3 is bigger.'),
            ('mcq', 'Amina ate 1/4 of a chapati and Joel ate 2/4. How much did they eat together?', ['3/4', '3/8', '2/4', '1/2'], 0, 'Add the top numbers: 1 + 2 = 3. They ate 3/4 of the chapati.'),
            ('mcq', 'What is 7/10 - 3/10?', ['4/10', '4/0', '10/10', '3/10'], 0, 'Take away the top numbers: 7 - 3 = 4. The answer is 4/10.'),
        ]),
        ('Year 3', 'ENG', 'Nouns and verbs', 'Read each sentence carefully.', '2026-10-22', [
            ('mcq', 'Which word is a noun? "The goat ate grass."', ['goat', 'ate', 'the', 'quickly'], 0, 'A noun names a thing, person or animal. "Goat" names an animal.'),
            ('mcq', 'Which word is a verb? "Sarah runs to school."', ['runs', 'Sarah', 'school', 'to'], 0, 'A verb is a doing word. "Runs" is what Sarah does.'),
            ('true_false', '"Kampala" is a proper noun.', None, True, 'Names of places start with a capital letter. They are proper nouns.'),
            ('mcq', 'Which sentence is written correctly?', ['We played football.', 'we played football', 'We played football', 'we Played football.'], 0, 'A sentence starts with a capital letter and ends with a full stop.'),
        ]),
    ]
    for c, s, title, instr, due, questions in quizzes:
        quiz = uid('quiz', c, s)
        teacher = 't_y4' if s == 'MAT' else 't_y3'
        add(f"INSERT INTO public.learning_quizzes(id, school_id, title, instructions, class_id, subject_id, pass_mark, max_attempts, is_published, status, shuffle_options, allow_retakes, due_date, reveal_answers, ai_drafted, ai_checked_by, ai_checked_at, created_by) VALUES "
            f"({q(quiz)}, {q(SCHOOL)}, {q(title)}, {q(instr)}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, NULL, 1, false, 'draft', true, true, {q(due)}, 'after_finish', true, {q(auth.get(teacher))}, '2026-10-15T19:00:00+03', {q(STAFF_PERSON[teacher])});")
        for i, (kind, prompt, choices, correct, why) in enumerate(questions, 1):
            qid = uid('question', c, s, str(i))
            if kind == 'mcq':
                opts = [{'id': 'abcd'[j], 'text': ch} for j, ch in enumerate(choices)]
                key = {'correct_option_id': 'abcd'[correct], 'explanation': why}
            else:
                opts, key = [], {'correct': correct, 'explanation': why}
            add(f"INSERT INTO public.learning_quiz_questions(id, school_id, question_type, prompt, options, answer_key) VALUES ({q(qid)}, {q(SCHOOL)}, {q(kind)}, {q(prompt)}, {q(json.dumps(opts))}::jsonb, {q(json.dumps(key))}::jsonb);")
            add(f"INSERT INTO public.learning_quiz_items(quiz_id, question_id, marks, sort_order, is_active) VALUES ({q(quiz)}, {q(qid)}, 1, {i}, true);")
        add(f"UPDATE public.learning_quizzes SET is_published = true, status = 'published' WHERE id = {q(quiz)};")
    # Four Year 4 pupils have done the fractions quiz (Ethan has not: he does it in the demo).
    fq = uid('quiz', 'Year 4', 'MAT')
    add("SELECT set_config('soma.submitting_attempt', 'true', true);")
    for f, score in (('Grace', 6), ('Peter', 4), ('Diana', 5), ('Collins', 3)):
        sid = pupil_ids[('Year 4', f)]
        answers, breakdown = {}, {}
        for i in range(1, 7):
            qid = uid('question', 'Year 4', 'MAT', str(i))
            right = i <= score
            answers[qid] = {'value': right} if i == 4 else {'option_id': 'a' if right else 'b'}
            breakdown[qid] = {'max': 1, 'awarded': 1 if right else 0, 'correct': right}
        att = uid('attempt', f)
        add(f"INSERT INTO public.learning_quiz_attempts(id, school_id, quiz_id, student_id, attempt_no, state, answers, auto_score_breakdown, score, max_score, started_at, submitted_at) VALUES "
            f"({q(att)}, {q(SCHOOL)}, {q(fq)}, {q(sid)}, 1, 'scored', {q(json.dumps(answers))}::jsonb, {q(json.dumps(breakdown))}::jsonb, {score}, 6, '2026-10-16T17:00:00+03', '2026-10-16T17:12:00+03');")
        add(f"INSERT INTO public.learning_results(school_id, student_id, quiz_id, attempt_id, result_source, score, max_score, feedback, rubric_marks, marked_by, marked_at) VALUES "
            f"({q(SCHOOL)}, {q(sid)}, {q(fq)}, {q(att)}, 'quiz', {score}, 6, 'Fractions check — Quiz score (attempt #1)', {q(json.dumps(breakdown))}::jsonb, (SELECT person_id FROM public.students WHERE id = {q(sid)}), '2026-10-16T17:12:00+03');")

    # Notes about pupils for their parents
    for c, f, t, s, kind, text in [
        ('Year 4', 'Ethan', 't_y4', 'MAT', 'strength', 'Ethan explained how he rounded 4 678 to the nearest hundred very clearly to the class.'),
        ('Year 4', 'Ethan', 't_y3', 'ENG', 'learning_progress', 'Ethan is reading more fluently. Please keep the 15 minutes of reading each evening.'),
        ('Year 1', 'Mia', 't_y1', 'MAT', 'participation', 'Mia counted to 20 with confidence and helped a friend with her counting.'),
    ]:
        add(f"INSERT INTO public.teacher_observations(school_id, student_id, teacher_id, class_id, subject_id, observation_type, observation_text, visibility, observed_at) VALUES "
            f"({q(SCHOOL)}, {q(pupil_ids[(c, f)])}, {q(EMP[t])}, {q(CLASS_ID[c])}, {q(SUBJECT_ID[s])}, {q(kind)}, {q(text)}, 'parent_visible', '2026-10-15T15:00:00+03');")

    add(f"INSERT INTO public.school_announcements(school_id, title, body, priority, target_audience, published_by, published_at) VALUES "
        f"({q(SCHOOL)}, 'Half-term break', 'School closes on Friday 23 October and opens again on Monday 2 November. Homework quizzes are on SomaCampus.', 'normal', 'parents', {q(STAFF_PERSON['principal'])}, '2026-10-16T16:00:00+03');")

    # Fee payments, recorded the way the bursar or admin does, so receipts and balances are right.
    if 'admin' in auth:
        add("SET LOCAL ROLE authenticated;")
        add(f"SELECT set_config('request.jwt.claims', json_build_object('sub', {q(auth['admin'])}, 'role', 'authenticated')::text, true);")
        for c in CLASSES:
            for f, l, _ in PUPILS[c]:
                total = tuition[c] + 300000
                r = rng.random()
                paid = total if r < 0.55 else (total // 2 if r < 0.85 else 0)
                if (c, f) in (('Year 4', 'Ethan'),): paid = total // 2
                if (c, f) in (('Year 1', 'Mia'),): paid = total
                if paid:
                    # record_fee_payment stages allocations in a temp table dropped at COMMIT; this
                    # seed runs as one transaction, so clear it or each payment re-uses the last ones.
                    add("RESET ROLE; DROP TABLE IF EXISTS pg_temp.tmp_fee_alloc; SET LOCAL ROLE authenticated;")
                    add(f"SELECT public.record_fee_payment({q(SCHOOL)}, {q(pupil_ids[(c, f)])}, {paid}, {q(dt.date(2026, 9, rng.randint(1, 20)).isoformat())}, {q(rng.choice(['mobile_money', 'bank']))}, {q(f'RAO-PAY-{c[:2]}{f[:3]}'.upper())}, {q(f'Parent of {f} {l}')}, NULL, NULL);")
        add("RESET ROLE;")

    add(extras_sql())
    add(f"-- {recorded} lessons recorded, {sum(len(v) for v in PUPILS.values())} pupils, {len(entry)} timetable lessons.")
    add('COMMIT;')
    return '\n'.join(out) + '\n'

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--logins', required=True, help='JSON file for the demo sign-ins (keep out of git)')
    ap.add_argument('--sql', required=True, help='SQL file to write')
    ap.add_argument('--extras-only', action='store_true', help='Only the simple plans and staff clock-ins (safe to apply to an existing RAO School)')
    args = ap.parse_args()
    if args.extras_only:
        open(args.sql, 'w').write('\\set ON_ERROR_STOP on\nBEGIN;\n' + extras_sql() + '\nCOMMIT;\n')
        print(f'Wrote {args.sql}.'); sys.exit(0)
    logins = ensure_sign_ins(args.logins)
    open(args.sql, 'w').write(build_sql(logins))
    print(f'Wrote {args.sql}. Sign-ins: {len(logins)} (in {args.logins}).')
