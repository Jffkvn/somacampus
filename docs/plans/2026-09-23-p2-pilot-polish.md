# P2 Pilot Polish — 2026-09-23

Goal: get a real school from “demo” to “can run a term” without URL guessing.

- [x] **P2-01** Grading scale create UI + one-click Uganda/Cambridge preset + demo scale seeded
- [x] **P2-03** “Create sitting” from exam paper / exams list → mark entry grid
- [x] **P2-04** Student home empty/loading state
- [x] **P2-05** Parent home empty/loading state (no children / still loading)
- [x] **P2-06** Report card thin-record empty state
- [x] **P2-07** Paper builder “Create without AI” visible fallback
- [x] **P2-09** Term 2/3 dates ordered inside academic year
- [x] typecheck + tests + verify:all + STATUS same change

## Locks

- AI never writes grades/marks
- Manual mark entry is default; photo assist optional
- Issued reports immutable

## Landed 2026-09-23

- GradingScalePanel: Uganda/Cambridge presets, empty-scale CTA, Save visible (admin/principal per RLS)
- Migration 044: `grading_scales_rounding_check` accepts domain `'whole'|'one_decimal'`
- Demo scale seeded: "Uganda school bands (demo)" formula `aggregate_division`
- `ExamSittingCreatePage` + `/assessments/exams` + nav "Exam Sittings & Marks"
- Paper builder: **Create without AI** + "Create sitting & mark entry" after approve
- Loading/empty copy: student home, parent children, report card
- Migration 043: Term 2/3 dates ordered inside AY 2026-2027 (live)
- typecheck + **954 tests** pass

## Follow-on 2026-09-23 (P2-02/08 + P3 minors)

- [x] **P2-02** Mark-sheet photo + confirm: low-confidence rows require hand-typed mark; Confirm enables for edits (not only ticks)
- [x] **P2-08** Console scan on 12 admin routes — **0 errors** (earlier noise not reproducing on current bundle)
- [x] **P3-01** Parent fees already on Family Portal (statement + balances) — `/fees` stays bursar-only by design
- [x] **P3-02** Fee row actions min 32px hit area
- [x] **P3-03** Login brand generalized (no hard-coded school)
- [x] **P3-04** `TEST_*` non-published rows hidden from assignment list
- typecheck + **954 tests** pass

## Re-audit + data cleanup 2026-09-23

Signed-in re-audit (`scripts/qa-e2e-re-audit-sitting-grading.mjs`,
report `docs/verification/qa-e2e/re-audit-sitting-grading.json`):

**32 steps · 29 PASS · 2 PARTIAL · 1 FAIL (transient console during long run; clean on recheck)**

| Area | Result |
|---|---|
| Grading presets + Save (admin) | PASS — saved scale, Uganda/Cambridge toggles |
| Cambridge preview 82/76/88 | PASS — A / B / A |
| Create sitting → mark entry | PASS — 10 candidates on Stage 5 |
| Marks 88 / 0 / 100 | PASS |
| Mark 101 > max | **REJECTED** (PASS) |
| Mark-sheet text suggest | PASS — never auto-writes; confirm required |
| Paper “Create without AI” | PASS — draft + Approve available |
| Teacher grading write | PASS — “Only admin/principal” (RLS-aligned) |
| Teacher mark entry + photo assist | PASS |
| Report card | Loads; thin-record honesty PARTIAL |

### Data cleanup
- [x] Duplicate `P5 Maths 1-to-1` offering deactivated (`d242f052…` active=false)
- [x] `TEST_*` assignments remain archived; list filter hides non-published TEST_ rows
- [x] Nav label **School Setup (admin)** so principals are not confused
