# Cross-Audit P0/P1 Fixes — 2026-09-23

Source: `docs/verification/qa-e2e/CROSS-AUDIT-RECONCILIATION.md` (MiMo × Gemini).

## Scope (this PR)

- [x] **G-P0-1** Migration: allow `result_source = 'exam'` on `learning_results`
- [x] **G-P0-2** `payrollVarianceService.ts`: `start_date` → `period_start`
- [x] **M-P0-1..4** `teacherPrivacy.ts`: deny `/students*`, `/teaching/*`, `/teacher/*` for non-staff
- [x] **G-P1-1** `App.tsx`: issued report + results slip — staff + parent (not parent-home gate)
- [x] **G-P1-2** `authContext.tsx`: `clearDevRoleOverride()` inside `signIn()`
- [x] **M-P1-2** `LoginPage.tsx`: DEV-gate 1-click personas / hide demo passwords in prod
- [x] **M-P1-1** `navigation.ts`: Assessment & Reporting + Quizzes/Worksheets/Analytics nav
- [x] Trust Gate: `npm run verify:all`
- [x] STATUS doc updated in same change

## Out of scope (tracked)

Empty states, grading-scale seed UI, sitting create UI, photo mark-sheet UI, term date data, parent fee surface, fee touch targets.

## Locks

- AI never writes grades/marks.
- Money routes stay teacher-blind.
- Fail closed on DB errors.

## Verification (2026-09-23)

- `npm run typecheck` clean
- `npm test` **954 passed / 26 skipped**
- `npm run verify:all` PASS (trust, contracts, columns, migrations)
- Browser P0 probes (`scripts/qa-e2e-p0-verify.mjs`): **16/16 PASS**
  - student/parent/bursar `/students`, `/teaching/assignments`, `/teacher/today` → own landing, no directory leak
  - teacher still reaches `/students`, assignments, paper builder, report card
  - teacher still blocked from `/fees`
- Root-cause fix beyond allowlist: **AppShell global `canAccessPath` gate** (many routes had no `RequireAccess` at all)

## Ops note

Migration `20260923000001_exam_result_source_and_contracts.sql` **applied live** to `vhivioulpbdyaynkqpja` via `supabase db push` (2026-09-23). Remote catalog lists `20260923000001`. Exam mark entry can now write `result_source='exam'`.

## Live Supabase apply (2026-09-23)

```
supabase db push   # 20260923000001_exam_result_source_and_contracts.sql
supabase db push   # 20260923000002_exam_results_target_present.sql
```

Remote catalog includes both versions. Follow-on contract bug found while verifying:
`learning_results_target_present` required `assignment_id`/`learning_activity_id`,
but `record_exam_mark` inserts both NULL — fixed in 048/049 (`OR result_source = 'exam'`).

Live probe `scripts/verify-exam-source-probe.mjs` inserts then deletes a
`result_source='exam'` row to prove the CHECKs accept exam marks.
