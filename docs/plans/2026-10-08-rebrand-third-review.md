# SomaCampus rebrand — third review and final correction handoff

> Historical review. Worktree paths and executor instructions below describe that review session. Current development uses the [canonical Documents checkout](../PROJECT-SOURCE-OF-TRUTH.md). Refer to the final closure and release record before treating an earlier finding as still open.

Date: 2026-10-08. Review only. No application source, database, commit, or push changes by this review. A temporary test and PDF renders were created outside the active worktree.

## Verdict

The employee caller now supplies school identity, the plain-name print bypass is removed, actual period labels are wired, and the pending Tailwind utilities now compile. Fee printing blocks loading/unavailable school identity. Those improvements are confirmed.

Closure is still blocked by the concrete defects below. These concern the same employee payslip, pupil statement, and printable-document scope; this is not a request to redesign the application or add features.

Reviewed code: `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`, branch `feat/digital-learning-spine-p0`.

This document is saved in the main Documents checkout for the owner. Fix code in the active worktree and preserve inherited changes.

## 1. P1 — Payslip PDFs include other employees' payroll data

The supplied `docs/verification/rebrand/screenshots/14_employee_payslip_print_bg_disabled.pdf` has three A4 pages. Grace's slip repeats on each page, with the payroll dashboard behind it. Rendered pages show dashboard fragments; PDF text extraction exposes other named employees' gross salaries, deductions, and payroll totals. This is not just visual untidiness: a PDF handed to one employee contains information about colleagues.

Source: `src/modules/payroll/PayrollDashboardPage.tsx:556–580` and `src/modules/hr/MyHRPage.tsx:764–789` render the document inside a fixed, scrollable modal without isolating it for print. `src/styles/index.css:41–70` hides app navigation but does not remove the underlying payroll/HR content. A fixed modal repeats across paper pages while the underlying page remains in the PDF.

Correction:

- Isolate the selected payslip as the sole print document in BOTH employee and bursar journeys. Hide underlying dashboard/HR content from print rendering and PDF text, not just cover it with a white overlay.
- Make the print document participate in ordinary paper layout; reset fixed positioning, viewport-height constraints, modal scroll clipping, and backdrop treatment for print. Avoid repeating the whole slip on every page.
- Give net-pay text a readable paper color when background graphics are disabled. The current PDF renders the key take-home figure faintly.
- Generate a new A4 PDF through the actual app print flow. Render every page, then extract PDF text. Require the selected employee and period, readable amounts, no repeated fixed overlay, no payroll controls, and no other employees' names or amounts. Do not treat a full-page browser screenshot as a pagination check.

## 2. P1 — Delayed fee requests restore the wrong pupil's statement

`src/modules/fees/FeeProfilePage.tsx:37–61` clears state when the route/context changes, but its asynchronous requests have no cancellation or sequence guard. An old request can still write statement, context, class, clubs, errors, and loading state after a newer request completes. The print condition at lines 65–69 checks school only; two pupils in the same school both pass it.

Confirmed with an isolated temporary regression test against the unchanged component:

1. Start pupil A's fee request and keep it pending.
2. Navigate to pupil B within the same school.
3. Resolve B and confirm the page heading is B.
4. Resolve A afterward.
5. The page heading becomes A: the assertion rejecting the old pupil fails. The school identity still matches, so the school-only print condition cannot catch this substitution.

Actual test execution: 101 ms; entire Vitest invocation 861 ms. Test source and result are in `/private/tmp/somacampus-third-review-probe/fee-race.test.tsx` and `result.log`. They are review artifacts, not repository regressions or changes to the 1,025-test suite. Initial standalone harness setup attempts failed before running a test; the final execution reached the component and failed on the stale-pupil assertion.

Correction:

- Add cancellation/request sequencing across ALL writes made by the fee-load effect, including catch/finally and the later club read. A stale request must not clear a new request's loading/error state or attach another pupil's clubs.
- Record both pupil and school for the displayed statement and require both to match the active route/auth context before official printing.
- Add a real deferred-response regression for A → B with A resolving last. Include an old-request failure while B is pending/loaded. Assert the displayed pupil, related data, loading/error state, and print permission.
- Keep the existing verified-school loading/failure tests; they cover a separate valid behavior.

## 3. P2 — Live employee payslips map nonexistent name/job columns

The newly introduced mapping at `src/modules/payroll/payrollService.ts:849–850` reads `item.employee_name` and `item.job_title`. The `school_payroll_items` migration contract has neither column, and the select at lines 835–838 joins only the run/period. For real schema-shaped rows this produces `employeeName = 'Staff Member'` and no job title; the document then falls back to “Academic Staff”. The employee's official payslip therefore loses its actual named recipient/designation.

The bursar path already handles this correctly in `getPayrollRun`: it joins `employees(role, person:people(first_name, last_name))` and maps the employee relation (`payrollService.ts:305–348`). The new MyHR integration test mocks `getMyPayslips` with a fully formed camelCase item, so it bypasses and cannot detect the faulty live mapping.

Correction:

- Use the existing authorized employee/person relation or an already available authoritative employee record to populate the selected slip's real name and designation. Do not invent new columns or widen data permissions.
- Add a service regression with actual snake_case payroll-item shape and nested employee/run data, then pass the result into the employee journey. Ensure this test exercises the real mapper rather than the fixture branch or a mocked final return value.
- Preserve amounts, immutable calculation snapshot, and dynamic period/run metadata. Do not expand into statutory calculation changes.

## 4. P2 — The claimed fee-statement print evidence is a different page

`docs/verification/rebrand/screenshots/13_fee_statement_print_bg_disabled.pdf` is three pages of “Fee Accounts & Clearance” and the school-wide Student Accounts Ledger, including multiple pupils' balances. It is not Amari's individual statement. It contains none of the claimed official school statement letterhead.

The capture script at `scripts/capture-print-artifacts.mjs:32–33` asserts only that “Amari Kyomugisha” exists somewhere. That name appears in the ledger as well, so the assertion cannot prove it reached the pupil profile. The payslip capture at lines 67–77 is the admin payroll journey, not a live employee My HR journey. Lines 96–101 report successful completion even when there are no payslip rows.

Correction:

- Check the actual route after authentication/navigation and assert a profile-specific heading, pupil/admission identity, verified school letterhead, and enabled print action before capture.
- Monitor page errors and HTTP failures; fail if the target page redirects, cannot load, or has no selected document. Do not merely wait for a person's name anywhere on the page.
- Capture the corrected pupil statement, and label the payslip's actual entry point accurately. If no employee self-service sample is available, record that live journey as NOT_RUN and retain its automated integration coverage; an admin capture must not stand in for it.
- Update `verification.json` and `rebrand-closure.md`: VIS-13 currently claims the wrong contents; VIS-14 currently claims clean output despite the repeated slip and embedded payroll data. Do not leave these as passing closure evidence until regenerated and inspected.

## Independent verification

- `npm run verify:all`: exit 0; 126 test files passed, five skipped; **1,025 tests passed, 26 skipped**. Trust/contracts/columns/migrations/typecheck passed. Existing migration warnings remain.
- `git diff --check`: exit 0.
- Tailwind compiler: exit 0. Generated `text-pending-text`, `text-pending-text/80`, `bg-pending-tint/60`, and `border-pending-border` selectors confirmed.
- Both supplied PDFs rendered and all six pages inspected. Text extracted to check content hidden behind overlays.
- One isolated additional race test fails as described above; it is outside the repository suite.
- Gemini reports a passing production build; this review did not rerun that build.
- No new live browser walkthrough or database mutation was required for these findings.

## Bounded Gemini continuation prompt

Continue the existing rebrand correction pass in the active worktree. Preserve all prior work. Fix the four findings above as one document-accuracy correction, without redesigning features, changing RLS, adding migrations, seeding live data, committing, or pushing.

1. Fix payslip print isolation for both runtime consumers and remove confidential background content from generated PDF text.
2. Guard pupil fee requests against stale responses and bind official printing to the displayed pupil plus school.
3. Correct the employee-name/designation mapping using the existing schema and test the real service result.
4. Harden the finite print capture so wrong pages, missing documents, and API/page errors fail. Regenerate the actual pupil statement and selected payslip PDFs and inspect every page and extracted text.
5. Run focused regressions, then `npm run verify:all`, `npm run build`, and `git diff --check` once after the final changes. Repeat only for a real failure or later code change. No long sleeps, blanket walkthroughs, duplicate full test runs, or automatic retry loops.
6. Refresh closure evidence with exact facts and accurately labeled journeys. A green unit gate does not establish paper layout or confidentiality.

Return exact files changed, regression results, final gate/build results, actual PDF contents/page counts, and any live sample limitation. The target is usable, correctly identified paper/PDF documents for parents and employees, with no unrelated people or office dashboards included.
