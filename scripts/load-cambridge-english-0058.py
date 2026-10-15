#!/usr/bin/env python3
"""
Builds the SQL that loads Cambridge Primary English 0058 (Curriculum Framework
version 2.0, September 2020) into a school's own database, from the school's own
copy of the framework PDF.

Cambridge allows registered centres to copy the framework for their own internal
use, so its text is never stored in this repository: it is read from the PDF on
the machine that runs the load.

    python3 scripts/load-cambridge-english-0058.py <framework.pdf> > load.sql

The SQL runs in one transaction. It removes the demonstration English goals,
sets the official English sub-strands, inserts every learning goal as
authoritative, and links each school's "English" subject to it. It stops if the
PDF does not give exactly the expected goals.
"""
import collections
import re
import sys

import pypdf

EXPECTED_TOTAL = 581
PROVENANCE = 'Cambridge Primary English 0058 Curriculum Framework, version 2.0 (September 2020)'
STRANDS = {'R': 'Reading', 'W': 'Writing', 'SL': 'Speaking and Listening'}
# Sub-strand titles from the framework's curriculum overview, in its order.
SUB_STRANDS = [
    ('R', 'Rw', 'Word structure (phonics)'), ('R', 'Rv', 'Vocabulary and language'), ('R', 'Rg', 'Grammar and punctuation'),
    ('R', 'Rs', 'Structure of texts'), ('R', 'Ri', 'Interpretation of texts'), ('R', 'Ra', 'Appreciation and reflection'),
    ('W', 'Ww', 'Word structure (spelling)'), ('W', 'Wv', 'Vocabulary and language'), ('W', 'Wg', 'Grammar and punctuation'),
    ('W', 'Ws', 'Structure of texts'), ('W', 'Wc', 'Creation of texts'), ('W', 'Wp', 'Presentation and reflection'),
    ('SL', 'SLm', 'Making yourself understood'), ('SL', 'SLs', 'Showing understanding'), ('SL', 'SLg', 'Group work and discussion'),
    ('SL', 'SLp', 'Performance'), ('SL', 'SLr', 'Reflection and evaluation'),
]
HEADINGS = sorted({name for _, _, name in SUB_STRANDS} | {'Speaking and Listening', 'Speaking and listening'}, key=len, reverse=True)
PAGE_FURNITURE = ('Cambridge Primary English 0058 Curriculum Framework', 'Back to contents page')


def read_goals(pdf_path):
    reader = pypdf.PdfReader(pdf_path)
    first = reader.pages[0].extract_text() or ''
    if 'English 0058' not in first or 'Version 2.0' not in first:
        sys.exit('This is not the Cambridge Primary English 0058 framework, version 2.0.')
    lines = []
    for page in reader.pages:
        lines.append('\x00')
        for raw in (page.extract_text() or '').split('\n'):
            s = raw.strip()
            lines.append('\x00' if s.startswith(PAGE_FURNITURE) or s in ('Reading Writing', 'Reading', 'Writing') else s)
    text = '\n'.join(lines)
    body = text[text.index('1Rw.01') - 10:]
    pattern = re.compile(r'•\s*(\*?)\s*(\d)(R|W|SL)([a-z])\.(\d\d)\s+(.*?)(?=•|\x00|\n\s*\n|$)', re.S)
    goals = collections.OrderedDict()
    for star, stage, strand, sub, num, desc in pattern.findall(body):
        code = f'{stage}{strand}{sub}.{num}'
        d = re.sub(r'\s+', ' ', desc).strip()
        trimmed = True
        while trimmed:  # A sub-strand heading can follow the last goal in a column.
            trimmed = False
            for h in HEADINGS:
                if d.endswith(' ' + h):
                    d, trimmed = d[:-len(h) - 1].rstrip(), True
        if code in goals:
            sys.exit(f'Duplicate code {code}.')
        goals[code] = dict(code=code, stage=int(stage), strand=strand, sub=strand + sub, recurring=bool(star), description=d)
    by_group = collections.defaultdict(list)
    for g in goals.values():
        by_group[(g['stage'], g['sub'])].append(int(g['code'].split('.')[1]))
    gaps = [k for k, v in by_group.items() if sorted(v) != list(range(1, len(v) + 1))]
    if len(goals) != EXPECTED_TOTAL or gaps:
        sys.exit(f'Expected {EXPECTED_TOTAL} goals with no gaps; read {len(goals)}, gaps {gaps}.')
    if any(not re.search(r'[.?…)]$', g['description']) for g in goals.values()):
        sys.exit('A goal was not read completely.')
    return list(goals.values())


def short_title(description, limit=110):
    if len(description) <= limit:
        return description.rstrip('.')
    cut = description[:limit].rsplit(' ', 1)[0].rstrip(',;:')
    return cut + ' …'


def q(value):
    return "'" + value.replace("'", "''") + "'"


def build_sql(goals):
    out = ["\\set ON_ERROR_STOP on", 'BEGIN;', "SET LOCAL lock_timeout = '5s';", '''
CREATE TEMP TABLE eng_ctx ON COMMIT DROP AS
SELECT cs.id subject_id, cs.version_id FROM public.curriculum_subjects cs
JOIN public.curriculum_versions v ON v.id = cs.version_id
JOIN public.curriculum_frameworks f ON f.id = v.framework_id
WHERE f.code = 'CAMBRIDGE_PRIMARY' AND cs.code = 'ENG' AND v.is_current;
DO $$ BEGIN IF (SELECT count(*) FROM eng_ctx) <> 1 THEN RAISE EXCEPTION 'Expected one current Cambridge Primary English subject'; END IF; END $$;

-- Demonstration English goals are replaced by the official framework.
DELETE FROM public.learning_objectives lo USING eng_ctx c
WHERE lo.subject_id = c.subject_id AND lo.is_authoritative = false;
''']
    for strand, name in STRANDS.items():
        out.append(f'''INSERT INTO public.curriculum_strands(version_id, subject_id, stage_id, code, name, description, display_order)
SELECT c.version_id, c.subject_id, NULL, {q(strand)}, {q(name)}, {q(name)}, {list(STRANDS).index(strand) + 1} FROM eng_ctx c
WHERE NOT EXISTS (SELECT 1 FROM public.curriculum_strands s WHERE s.subject_id = c.subject_id AND s.code = {q(strand)});''')
    codes = ', '.join(q(code) for _, code, _ in SUB_STRANDS)
    out.append(f'''DELETE FROM public.curriculum_sub_strands ss USING public.curriculum_strands s, eng_ctx c
WHERE ss.strand_id = s.id AND s.subject_id = c.subject_id AND ss.code NOT IN ({codes});''')
    for order, (strand, code, name) in enumerate(SUB_STRANDS, 1):
        out.append(f'''INSERT INTO public.curriculum_sub_strands(version_id, strand_id, code, name, description, display_order)
SELECT c.version_id, s.id, {q(code)}, {q(name)}, {q(name)}, {order} FROM eng_ctx c
JOIN public.curriculum_strands s ON s.subject_id = c.subject_id AND s.code = {q(strand)}
ON CONFLICT (strand_id, code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, display_order = EXCLUDED.display_order;''')
    rows = []
    order = collections.Counter()
    for g in goals:
        order[g['stage']] += 1
        meta = '{"framework_code":"0058","framework_version":"2.0","recurring":' + ('true' if g['recurring'] else 'false') + '}'
        rows.append(f"({q(g['code'])}, {g['stage']}, {q(g['strand'])}, {q(g['sub'])}, {q(short_title(g['description']))}, {q(g['description'])}, {order[g['stage']]}, {q(meta)}::jsonb)")
    out.append(f'''INSERT INTO public.learning_objectives(version_id, subject_id, stage_id, strand_id, sub_strand_id, code, title, description,
  progression_order, is_authoritative, provenance_source, metadata)
SELECT c.version_id, c.subject_id, st.id, s.id, ss.id, g.code, g.title, g.description, g.progression_order, true, {q(PROVENANCE)}, g.meta
FROM (VALUES
{(',' + chr(10)).join(rows)}
) AS g(code, stage_number, strand_code, sub_code, title, description, progression_order, meta)
CROSS JOIN eng_ctx c
JOIN public.curriculum_stages st ON st.version_id = c.version_id AND st.stage_number = g.stage_number
JOIN public.curriculum_strands s ON s.subject_id = c.subject_id AND s.code = g.strand_code
JOIN public.curriculum_sub_strands ss ON ss.strand_id = s.id AND ss.code = g.sub_code;''')
    out.append(f'''
-- Link each adopting school's own English subject to the framework.
INSERT INTO public.school_curriculum_subject_maps(school_id, adoption_id, subject_id, curriculum_subject_id)
SELECT a.school_id, a.id, sub.id, c.subject_id FROM eng_ctx c
JOIN public.school_curriculum_adoptions a ON a.version_id = c.version_id AND a.status = 'active'
JOIN public.subjects sub ON sub.school_id = a.school_id AND lower(sub.name) = 'english'
WHERE NOT EXISTS (SELECT 1 FROM public.school_curriculum_subject_maps m
  WHERE m.school_id = a.school_id AND m.subject_id = sub.id AND m.curriculum_subject_id = c.subject_id);

DO $$ DECLARE n INT; demo INT; BEGIN
  SELECT count(*) FILTER (WHERE is_authoritative), count(*) FILTER (WHERE NOT is_authoritative) INTO n, demo
  FROM public.learning_objectives lo JOIN eng_ctx c ON lo.subject_id = c.subject_id;
  IF n <> {len(goals)} OR demo <> 0 THEN RAISE EXCEPTION 'Expected {len(goals)} official English goals and no demonstration goals; found % and %', n, demo; END IF;
  RAISE NOTICE 'Loaded % official English goals', n;
END $$;
COMMIT;
NOTIFY pgrst, 'reload schema';''')
    return '\n'.join(out)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    print(build_sql(read_goals(sys.argv[1])))
