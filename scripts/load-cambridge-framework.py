#!/usr/bin/env python3
"""
Builds the SQL that loads an official Cambridge Primary curriculum framework into
a school's own database, from the school's own copy of the framework PDF.

Supported: English 0058 and Mathematics 0096 (version 2.0) and Science 0097
(version 1), all published September 2020.

Cambridge allows registered centres to copy a framework for their own internal
use, so its text is never stored in this repository: it is read from the PDF on
the machine that runs the load.

    python3 scripts/load-cambridge-framework.py <framework.pdf> > load.sql

The SQL runs in one transaction. It removes the subject's demonstration goals
(moving any lesson links to the official goal named below), sets the official
sub-strands, inserts every learning goal as authoritative, and links each
school's subject of the same name to it. It stops if the PDF does not give
exactly the expected goals.
"""
import collections
import re
import sys

import pypdf

FRAMEWORKS = {
    '0058': dict(
        name='English', subject_code='ENG', expected=581, version='2.0', first_code='1Rw.01',
        provenance='Cambridge Primary English 0058 Curriculum Framework, version 2.0 (September 2020)',
        strands={'R': 'Reading', 'W': 'Writing', 'SL': 'Speaking and Listening'},
        code_pattern=r'(\d)(R|W|SL)([a-z])\.(\d\d)',
        sub_strands=[
            ('R', 'Rw', 'Word structure (phonics)'), ('R', 'Rv', 'Vocabulary and language'), ('R', 'Rg', 'Grammar and punctuation'),
            ('R', 'Rs', 'Structure of texts'), ('R', 'Ri', 'Interpretation of texts'), ('R', 'Ra', 'Appreciation and reflection'),
            ('W', 'Ww', 'Word structure (spelling)'), ('W', 'Wv', 'Vocabulary and language'), ('W', 'Wg', 'Grammar and punctuation'),
            ('W', 'Ws', 'Structure of texts'), ('W', 'Wc', 'Creation of texts'), ('W', 'Wp', 'Presentation and reflection'),
            ('SL', 'SLm', 'Making yourself understood'), ('SL', 'SLs', 'Showing understanding'), ('SL', 'SLg', 'Group work and discussion'),
            ('SL', 'SLp', 'Performance'), ('SL', 'SLr', 'Reflection and evaluation'),
        ],
        extra_headings=['Speaking and Listening', 'Speaking and listening'],
        furniture=('Cambridge Primary English 0058 Curriculum Framework', 'Back to contents page'),
        column_labels=('Reading Writing', 'Reading', 'Writing'),
        demo_links={},
    ),
    '0096': dict(
        name='Mathematics', subject_code='MATH', expected=None, version='2.0', first_code='1Nc.01',
        provenance='Cambridge Primary Mathematics 0096 Curriculum Framework, version 2.0 (September 2020)',
        strands={'N': 'Number', 'G': 'Geometry and Measure', 'S': 'Statistics and Probability'},
        code_pattern=r'(\d)(N|G|S)([a-z])\.(\d\d)',
        sub_strands=[
            ('N', 'Nc', 'Counting and sequences'), ('N', 'Ni', 'Integers and powers'), ('N', 'Nm', 'Money'),
            ('N', 'Np', 'Place value, ordering and rounding'), ('N', 'Nf', 'Fractions, decimals, percentages, ratio and proportion'),
            ('G', 'Gt', 'Time'), ('G', 'Gg', 'Geometrical reasoning, shapes and measurements'), ('G', 'Gp', 'Position and transformation'),
            ('S', 'Ss', 'Statistics'), ('S', 'Sp', 'Probability'),
        ],
        extra_headings=['Number', 'Geometry and Measure', 'Statistics and Probability', 'Thinking and Working Mathematically'],
        furniture=('Cambridge Primary Mathematics 0096 Curriculum Framework', 'Back to contents page'),
        column_labels=(),
        demo_links={'5Nn.01': '5Nf.04'},
    ),
    '0097': dict(
        name='Science', subject_code='SCI', expected=None, version='1', first_code='1TWSp.01',
        provenance='Cambridge Primary Science 0097 Curriculum Framework, version 1 (September 2020)',
        strands={'TWS': 'Thinking and Working Scientifically', 'B': 'Biology', 'C': 'Chemistry', 'P': 'Physics',
                 'ES': 'Earth and Space', 'SIC': 'Science in Context'},
        code_pattern=r'(\d)(TWS|SIC|ES|B|C|P)([a-z]?)\.(\d\d)',
        sub_strands=[
            ('TWS', 'TWSm', 'Models and representations'), ('TWS', 'TWSp', 'Scientific enquiry: purpose and planning'),
            ('TWS', 'TWSc', 'Carrying out scientific enquiry'), ('TWS', 'TWSa', 'Scientific enquiry: analysis, evaluation and conclusions'),
            ('B', 'Bs', 'Structure and function'), ('B', 'Bp', 'Life processes'), ('B', 'Be', 'Ecosystems'),
            ('C', 'Cm', 'Materials and their structure'), ('C', 'Cp', 'Properties of materials'), ('C', 'Cc', 'Changes to materials'),
            ('P', 'Pf', 'Forces and energy'), ('P', 'Ps', 'Light and sound'), ('P', 'Pe', 'Electricity and magnetism'),
            ('ES', 'ESp', 'Planet Earth'), ('ES', 'ESc', 'Cycles on Earth'), ('ES', 'ESs', 'Earth in space'),
        ],
        extra_headings=['Thinking and Working Scientifically', 'Biology', 'Chemistry', 'Physics', 'Earth and Space', 'Science in Context'],
        furniture=('Cambridge Primary Science 0097 Curriculum Framework', 'Back to contents page'),
        column_labels=(),
        demo_links={},
    ),
}


def detect(reader):
    first = reader.pages[0].extract_text() or ''
    for code, cfg in FRAMEWORKS.items():
        if f"{cfg['name']} {code}" in first and re.search(rf"Version {re.escape(cfg['version'])}\s*$", first, re.M):
            return code, cfg
    sys.exit('This is not a supported Cambridge Primary framework (English 0058 v2.0, Mathematics 0096 v2.0 or Science 0097 v1).')


def read_goals(pdf_path):
    reader = pypdf.PdfReader(pdf_path)
    framework, cfg = detect(reader)
    headings = sorted({n for _, _, n in cfg['sub_strands']} | set(cfg['extra_headings']), key=len, reverse=True)
    lines = []
    for page in reader.pages:
        lines.append('\x00')
        for raw in (page.extract_text() or '').split('\n'):
            s = raw.strip()
            if s.startswith(cfg['furniture']) or s in cfg['column_labels']:
                lines.append('\x00')
            elif re.match(r'^o\s+\S', s):
                lines.append('\x01' + s[1:].strip())  # A sub-point of the goal above.
            else:
                lines.append(s)
    text = '\n'.join(lines)
    # Stacked fractions come out as a number on one line over a number on the next;
    # a blank line can then split the sentence that continues after them.
    text = re.sub(r'\n(\d{1,2})\n(\d{1,2})(?=\s*[\n,])', r' \1/\2', text)
    text = re.sub(r'(\d/\d{1,2})\n\s*\n(?=[a-z])', r'\1 ', text)
    body = text[re.search(r'•\s*\*?\s*' + re.escape(cfg['first_code']), text).start():]
    pattern = re.compile(r'•\s*(\*?)\s*' + cfg['code_pattern'] + r'\s+(.*?)(?=•|\x00|\n\s*\n|$)', re.S)
    goals = collections.OrderedDict()
    for star, stage, strand, sub, num, desc in pattern.findall(body):
        code = f'{stage}{strand}{sub}.{num}'
        parts = [re.sub(r'\s+', ' ', p).strip().replace(' ,', ',') for p in desc.split('\x01')]
        d = parts[0] + (' ' + '; '.join(parts[1:]) if len(parts) > 1 else '')
        trimmed = True
        while trimmed:  # A heading can follow the last goal in a column.
            trimmed = False
            for h in headings:
                if d.endswith(' ' + h):
                    d, trimmed = d[:-len(h) - 1].rstrip(), True
        if code in goals:
            sys.exit(f'Duplicate code {code}.')
        goals[code] = dict(code=code, stage=int(stage), strand=strand, sub=strand + sub if sub else None, recurring=bool(star), description=d)
    by_group = collections.defaultdict(list)
    for g in goals.values():
        by_group[(g['stage'], g['sub'] or g['strand'])].append(int(g['code'].split('.')[1]))
    gaps = [k for k, v in by_group.items() if sorted(v) != list(range(1, len(v) + 1))]
    in_pdf = {c for c in re.findall(cfg['code_pattern'].replace('(', '(?:'), text)}
    expected = cfg['expected'] or len(in_pdf)
    if len(goals) != expected or gaps:
        sys.exit(f'Expected {expected} goals with no gaps; read {len(goals)}, gaps {gaps}.')
    if any(not re.search(r'[.?…)]$', g['description']) for g in goals.values()):
        bad = [g['code'] for g in goals.values() if not re.search(r'[.?…)]$', g['description'])]
        sys.exit(f'A goal was not read completely: {bad[:5]}.')
    return framework, cfg, list(goals.values())


def short_title(description, limit=110):
    if len(description) <= limit:
        return description.rstrip('.')
    cut = description[:limit].rsplit(' ', 1)[0].rstrip(',;:')
    return cut + ' …'


def q(value):
    return "'" + value.replace("'", "''") + "'"


def build_sql(framework, cfg, goals):
    subject, name = cfg['subject_code'], cfg['name']
    out = ["\\set ON_ERROR_STOP on", 'BEGIN;', "SET LOCAL lock_timeout = '5s';", f'''
CREATE TEMP TABLE fw_ctx ON COMMIT DROP AS
SELECT cs.id subject_id, cs.version_id FROM public.curriculum_subjects cs
JOIN public.curriculum_versions v ON v.id = cs.version_id
JOIN public.curriculum_frameworks f ON f.id = v.framework_id
WHERE f.code = 'CAMBRIDGE_PRIMARY' AND cs.code = {q(subject)} AND v.is_current;
DO $$ BEGIN IF (SELECT count(*) FROM fw_ctx) <> 1 THEN RAISE EXCEPTION 'Expected one current Cambridge Primary {name} subject'; END IF; END $$;

-- Demonstration goals may use the same codes; set them aside until their links move.
UPDATE public.learning_objectives lo SET code = lo.code || ':demo' FROM fw_ctx c
WHERE lo.subject_id = c.subject_id AND lo.is_authoritative = false AND lo.code NOT LIKE '%:demo';
''']
    for order, (strand, strand_name) in enumerate(cfg['strands'].items(), 1):
        out.append(f'''INSERT INTO public.curriculum_strands(version_id, subject_id, stage_id, code, name, description, display_order)
SELECT c.version_id, c.subject_id, NULL, {q(strand)}, {q(strand_name)}, {q(strand_name)}, {order} FROM fw_ctx c
WHERE NOT EXISTS (SELECT 1 FROM public.curriculum_strands s WHERE s.subject_id = c.subject_id AND s.code = {q(strand)});
UPDATE public.curriculum_strands s SET name = {q(strand_name)}, description = {q(strand_name)}, display_order = {order}
FROM fw_ctx c WHERE s.subject_id = c.subject_id AND s.code = {q(strand)};''')
    for order, (strand, code, sub_name) in enumerate(cfg['sub_strands'], 1):
        out.append(f'''INSERT INTO public.curriculum_sub_strands(version_id, strand_id, code, name, description, display_order)
SELECT c.version_id, s.id, {q(code)}, {q(sub_name)}, {q(sub_name)}, {order} FROM fw_ctx c
JOIN public.curriculum_strands s ON s.subject_id = c.subject_id AND s.code = {q(strand)}
ON CONFLICT (strand_id, code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, display_order = EXCLUDED.display_order;''')
    rows = []
    order = collections.Counter()
    for g in goals:
        order[g['stage']] += 1
        meta = '{"framework_code":"' + framework + '","framework_version":"' + cfg['version'] + '","recurring":' + ('true' if g['recurring'] else 'false') + '}'
        rows.append(f"({q(g['code'])}, {g['stage']}, {q(g['strand'])}, {q(g['sub']) if g['sub'] else 'NULL'}, {q(short_title(g['description']))}, {q(g['description'])}, {order[g['stage']]}, {q(meta)}::jsonb)")
    out.append(f'''INSERT INTO public.learning_objectives(version_id, subject_id, stage_id, strand_id, sub_strand_id, code, title, description,
  progression_order, is_authoritative, provenance_source, metadata)
SELECT c.version_id, c.subject_id, st.id, s.id, ss.id, g.code, g.title, g.description, g.progression_order, true, {q(cfg['provenance'])}, g.meta
FROM (VALUES
{(',' + chr(10)).join(rows)}
) AS g(code, stage_number, strand_code, sub_code, title, description, progression_order, meta)
CROSS JOIN fw_ctx c
JOIN public.curriculum_stages st ON st.version_id = c.version_id AND st.stage_number = g.stage_number
JOIN public.curriculum_strands s ON s.subject_id = c.subject_id AND s.code = g.strand_code
LEFT JOIN public.curriculum_sub_strands ss ON ss.strand_id = s.id AND ss.code = g.sub_code;''')
    for demo, official in cfg['demo_links'].items():
        out.append(f'''-- Lessons linked to demonstration goal {demo} now point to the official {official}.
UPDATE public.teaching_sequence_objectives t SET learning_objective_id = off.id
FROM public.learning_objectives dem, public.learning_objectives off, fw_ctx c
WHERE t.learning_objective_id = dem.id AND dem.subject_id = c.subject_id AND dem.code = {q(demo + ':demo')}
  AND off.subject_id = c.subject_id AND off.code = {q(official)} AND off.is_authoritative;''')
    strand_codes = ', '.join(q(code) for code in cfg['strands'])
    sub_codes = ', '.join(q(code) for _, code, _ in cfg['sub_strands'])
    out.append(f'''
-- The demonstration goals and their made-up groupings are removed.
DELETE FROM public.learning_objectives lo USING fw_ctx c WHERE lo.subject_id = c.subject_id AND lo.is_authoritative = false;
DELETE FROM public.curriculum_sub_strands ss USING public.curriculum_strands s, fw_ctx c
WHERE ss.strand_id = s.id AND s.subject_id = c.subject_id AND (ss.code NOT IN ({sub_codes}) OR s.code NOT IN ({strand_codes}));
DELETE FROM public.curriculum_strands s USING fw_ctx c WHERE s.subject_id = c.subject_id AND s.code NOT IN ({strand_codes});

-- Link each adopting school's own {name} subject to the framework.
INSERT INTO public.school_curriculum_subject_maps(school_id, adoption_id, subject_id, curriculum_subject_id)
SELECT a.school_id, a.id, sub.id, c.subject_id FROM fw_ctx c
JOIN public.school_curriculum_adoptions a ON a.version_id = c.version_id AND a.status = 'active'
JOIN public.subjects sub ON sub.school_id = a.school_id AND lower(sub.name) = {q(name.lower())}
WHERE NOT EXISTS (SELECT 1 FROM public.school_curriculum_subject_maps m
  WHERE m.school_id = a.school_id AND m.subject_id = sub.id AND m.curriculum_subject_id = c.subject_id);

DO $$ DECLARE n INT; demo INT; BEGIN
  SELECT count(*) FILTER (WHERE is_authoritative), count(*) FILTER (WHERE NOT is_authoritative) INTO n, demo
  FROM public.learning_objectives lo JOIN fw_ctx c ON lo.subject_id = c.subject_id;
  IF n <> {len(goals)} OR demo <> 0 THEN RAISE EXCEPTION 'Expected {len(goals)} official {name} goals and no demonstration goals; found % and %', n, demo; END IF;
  RAISE NOTICE 'Loaded % official {name} goals', n;
END $$;
COMMIT;
NOTIFY pgrst, 'reload schema';''')
    return '\n'.join(out)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    print(build_sql(*read_goals(sys.argv[1])))
