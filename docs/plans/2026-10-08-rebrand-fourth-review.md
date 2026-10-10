# SomaCampus rebrand — fourth review

> Historical review. Worktree paths and executor instructions below describe that review session. Current development uses the [canonical Documents checkout](../PROJECT-SOURCE-OF-TRUTH.md). Refer to the final closure and release record before treating an earlier finding as still open.

Reviewed 2026-10-08 against the active `feat/digital-learning-spine-p0` worktree at `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`. Read-only review; no application/database edits, commit, or push.

## Confirmed closed

- **Payslip print confidentiality/layout:** Both runtime consumers hide their surrounding content when the document is selected and reset modal positioning for print. The regenerated `docs/verification/rebrand/screenshots/14_employee_payslip_print_bg_disabled.pdf` is one A4 page. Visual inspection and extracted text confirm the selected employee only, no dashboard/colleagues' salary data, and dark readable take-home figures.
- **Fee response race:** The fee-load effect now cancels stale state writes, including the later club request and errors. Printing requires the displayed pupil route and school context to match. The delayed-success and delayed-failure regressions pass.
- **Employee recipient mapping:** `getMyPayslips` now joins the employee/person relation and uses the exported real database-row mapper. Name/designation and period/status mapping tests pass, including the mapper result rendered through MyHRPage.
- **Correct fee target:** The regenerated `13_fee_statement_print_bg_disabled.pdf` contains Amari's individual charges/balance and the real school letterhead, with no other pupils' ledger. Capture now checks the route and enabled print action and rejects missing payslips. The admin capture is correctly disclosed; live populated employee self-service remains unproven because the account used has no payslip rows.

## Remaining P2 — capture can still pass on HTTP failure

`scripts/capture-print-artifacts.mjs:28–31` only logs HTTP >=400 responses with `console.warn`. Those responses are not appended to `errors`. The final failure condition at lines 160–164 checks only uncaught page errors, so failed API reads can coexist with “All print artifacts captured successfully”. This is the remaining part of the previously requested capture hardening, not a new product feature.

Independent finite proof: ran the actual script body against stubbed browser/filesystem objects, injected a 500 response from a data endpoint, and supplied otherwise ready target DOM. Result: an HTTP warning, capture success reported, and no failure exit. No real browser, network, file output, or database mutation occurred in this probe.

**Exact continuation:** Collect relevant HTTP 4xx/5xx responses as verification failures and make the run exit nonzero without a success claim when any are observed. Treat failed data requests similarly. Keep any intentional non-data exclusion explicit and narrow. Add one fault-injection check showing a failed data response fails the capture, then run one valid capture. Preserve the existing functional changes, PDFs and accurate journey disclosures. Do not reopen the application fixes or start another broad audit.

## Non-blocking paper usability polish

The fee statement is two pages, but the second page contains only its footer. The pupil's name appears only in that footer; page one identifies the pupil through admission number. For office/parent usability, put the pupil name alongside the admission number in the letterhead and tighten print spacing so this short sample's footer does not require a separate sheet. This is presentation polish, not another security/data blocker.

## Independent checks

- `npm run verify:all`: exit 0; **1,029 passed, 26 skipped**; 126 passing test files, five skipped. Typecheck/trust/contracts/columns/migrations pass, with existing migration warnings.
- `git diff --check`: exit 0.
- Regenerated PDFs: rendered all three pages and extracted text; payslip one page, fee statement two pages.
- Additional capture-failure probe exposes the remaining P2 above; it is not part of the repository test count.
- Production build: reported passing by Gemini, not independently rerun here.

The application defects from the prior review are resolved. Full capture-verification closure needs the narrow HTTP failure fix. A live populated employee self-service smoke remains a disclosed evidence limitation, not a reason to invent or seed payroll records.
