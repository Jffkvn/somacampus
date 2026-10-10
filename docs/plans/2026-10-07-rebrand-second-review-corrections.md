# SomaCampus rebrand — second correction review

> Historical review. Worktree paths and executor instructions below describe that review session. Current development uses the [canonical Documents checkout](../PROJECT-SOURCE-OF-TRUTH.md). Refer to the final closure and release record before treating an earlier finding as still open.

Reviewed 2026-10-07. Review only; application code and database unchanged.

## Verdict

The correction pass improves school identity loading, mobile school visibility, field boundaries, focus rings, and contrast verification. It does not close all five original findings. Three concrete integration defects remain within that same scope. This is not a request for another redesign or a broader payroll/finance audit.

Code reviewed in the active worktree:
`/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`

Branch: `feat/digital-learning-spine-p0`.

This handoff is saved in the main Documents checkout for the product owner. Implement against the active worktree, preserving all existing changes.

## Findings

### 1. P1 — Employee My Payslips never supplies the identity required to print

Evidence: `src/modules/hr/MyHRPage.tsx:761–765` supplies only `item`, a hardcoded period, and `onClose` to `PayslipDocument`. It supplies neither verified school identity nor school name. `src/modules/payroll/PayslipDocument.tsx:47–54` consequently computes `isVerifiedForDocument = false` for every payslip opened through this caller. Its print button is disabled at line 79. The document displays an unavailable school heading, a misleading school-context-mismatch warning, and PREVIEW because this caller also omits run status.

Practical effect: a teacher using the normal My HR → My Payslips journey cannot print an otherwise valid payslip, even though the bursar journey has been updated. The shared component's second consumer was missed. This is source-confirmed; the signed-in teacher checked during review had no payslip rows, so no populated live HR modal is claimed.

The compatibility branch at `PayslipDocument.tsx:54` also accepts any nonblank `schoolName` when identity status is omitted. Thus the claim that every print requires verified identity is not yet true.

Required correction:

- Update both runtime callers, MyHRPage and PayrollDashboardPage, to use the verified identity contract.
- Clear/close selected documents when the school context changes; do not reuse an old school's letterhead.
- Remove the plain-name verification fallback once both callers are migrated. Missing identity must remain unavailable, with an accurate reason rather than always alleging a mismatch.
- Pass the selected payslip's actual run status and pay-period label. `getMyPayslips` already selects related run status and period data; use that existing data with appropriate typing/mapping. Do not invent periods or introduce new database access solely for branding. The existing HR table and modal hardcode September 2026; correct these labels as part of wiring this caller.
- Add a regression through MyHRPage itself using a realistic returned payslip: matching verified school permits its normal print action; loading, lookup failure, and school mismatch block it. Assert the real selected period/status. A test mounting only PayslipDocument would miss this integration again.

### 2. P2 — The new pending utility classes generate no CSS

Evidence:

- `src/modules/planning/TimetableDraftPage.tsx:1142–1145`
- `src/modules/online/CentreOpsPage.tsx:272`
- `src/modules/admin/AdminOverviewPage.tsx:320–322`

These use `text-status-pending-text`, `bg-status-pending-tint/60`, and `border-status-pending-border`. Tailwind defines `status.pending` as a flat color, while the text/tint/border object is under `pending` (`tailwind.config.js:103–108`). The claimed classes therefore do not exist.

Independent Tailwind compilation to `/tmp/somacampus-rebrand-review.css` confirmed that none of those selectors is generated. Existing `text-pending-text` and `bg-pending-tint` selectors do exist. Consequently the draft panel loses its intended pending background/border and the text/icons inherit other styles.

Required correction:

- Use the existing namespace: `text-pending-text`, `text-pending-text/80`, `bg-pending-tint/60`, `border-pending-border` as applicable.
- Search the changed rebrand files for any other nonexistent utility names from this substitution.
- Prove the corrected utilities actually generate CSS, or inspect their computed styles in a rendered affected panel. Token-value contrast tests alone cannot catch invalid utility names.
- Update inventory and closure descriptions to the correct class names.

### 3. P2 — Fee statements can print an official letterhead before school identity is available

Evidence: `src/modules/fees/FeeProfilePage.tsx:138` calls `window.print()` unconditionally. The independent school lookup at line 29 can still be loading or unavailable after the fee statement has loaded. Lines 89–96 then print `SCH` and generic “Official School Fee Statement” / “Official Pupil Fee Statement & Ledger” instead of verified school identity.

Practical effect: the office can hand a parent an allegedly official statement without the issuing school's identity. This misses the school-first document requirement already applied to payslips.

Required correction:

- Enable the app's official print action only when the loaded school identity is verified and matches the current school context for the displayed statement. Guard the handler as well as disabling the button.
- Show a short, understandable loading/unavailable explanation. Do not manufacture a school name or code to make printing appear successful.
- On context changes, do not print a previously loaded statement under a newly loaded school's letterhead; track which context produced the displayed data if necessary.
- Test the actual FeeProfilePage with a loaded fee statement and loading/failed school lookup, then a matching verified lookup. Assert blocked/allowed print calls and the correct school name.
- Ensure print-media fallback remains plainly unverified if the user invokes browser printing directly. This is document accuracy, not a claim that JavaScript can prohibit OS/browser printing.

## Verification already performed by this review

- `npm run verify:all`: exit 0. Trust/contracts/columns/migrations/typecheck passed; 1,016 tests passed, 26 skipped. Existing migration warnings remain warnings, not fresh failures.
- `git diff --check`: exit 0.
- Tailwind compiled successfully into a temporary file and exposed the missing pending selectors described above.
- Signed-in teacher route `/people/hr/payslips` rendered with the correct real school identity. It contained no payslip rows; the populated employee modal is not live-proven.
- Gemini reports a successful production build. This review did not rerun that build.

The 1,016 passing tests are valid evidence, but they do not exercise the missing HR caller or the invalid generated utility names.

## One bounded Gemini completion pass

Continue your existing rebrand work. Do not restart the plan, reset the worktree, change permissions/RLS, apply migrations, seed payroll data, commit, or push. Fix only the three integrations above and their directly related tests/evidence.

1. Inspect all PayslipDocument callers, wire the employee journey, and enforce one verified-identity contract.
2. Correct the pending class namespace in the three affected pages and prove generated/rendered CSS.
3. Bind fee statement printing and displayed statement data to verified current school context, with useful unavailable messaging.
4. Run focused tests for those integrations. Once they pass, run `npm run verify:all`, `npm run build`, and `git diff --check` once. Repeat only if an actual failure or subsequent code change requires it. Do not run `npm test` separately when verify:all already runs it.
5. Capture one populated employee payslip and one populated fee statement in print layout, including a backgrounds-disabled PDF or equivalent print rendering. The original request is printable document layout; it does not require capturing the OS print-spooler dialog. If tooling/data prevents this, state precisely what remains NOT_RUN. Do not relabel CSS inspection as proof of pagination/readable paper output.
6. Refresh `docs/verification/rebrand/rebrand-closure.md`, `verification.json`, and inventory with actual outcomes. Correct the example browser routes from the router: `/parent/home`, `/payroll`, `/fees`, `/assessments/exams`, `/timetable` rather than the nonexistent paths in the latest response.

Return changed files, exact command results, integration proof, and any remaining evidence limitation. Claim closure only for what was implemented and verified. These corrections complete the known rebrand review list; additional features are outside this pass.
