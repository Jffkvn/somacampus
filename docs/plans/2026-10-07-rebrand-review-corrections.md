# SomaCampus rebrand review and consolidated corrections

> Historical review. Worktree paths and executor instructions below describe that review session. Current development uses the [canonical Documents checkout](../PROJECT-SOURCE-OF-TRUTH.md). Refer to the final closure and release record before treating an earlier finding as still open.

Date: 2026-10-07. Review only; no application source changes made.

Reviewed application: `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`, branch `feat/digital-learning-spine-p0`.

The Documents checkout remains on `main`; the rebrand implementation is in the worktree. This review document is deliberately saved in the Documents project folder for the owner to find easily. Gemini must edit the active worktree, not this older checkout.

## Verdict

The rebrand foundation is good and materially implemented. It is not yet justified to call the entire scope 100% complete. These are finite corrections to requirements already present in the approved implementation plan, not a request for a new redesign.

Confirmed strengths:

- Installed horizontal/stacked/wordmark SVG files match the revised ZIP exactly.
- Primary normal/hover white-label contrast is 6.30:1 / 8.47:1; accent normal/hover is 4.69:1 / 5.85:1, calculated from the current CSS tokens.
- Six shared StatusPill roles remain and semantic text/tint pairs are readable.
- Runtime rendered primary and opacity-enabled surface colours match the new tokens.
- Actual parent demo login shows linked children and a populated parent portal at 390px. After the navigation animation finishes, document width equals viewport width: no persistent horizontal overflow was found in this checked state.
- The fake payslip school name/address/TIN was removed.
- AppShell's hook-order correction preserves the route allowlist and is sensible.

## Independent checks

- Focused design-system/payroll/UI suites: 25 passed across 3 files, exit 0.
- `npm run verify:all`: exit 0, 994 passed / 26 existing skipped; 122 files passed / 5 existing files skipped. Migration audit reports 18 warnings, not zero warnings.
- The first gate attempt could not write TypeScript caches under the restricted worktree. The authorized rerun succeeded; that initial permission failure was not a source-code failure.
- `git diff --check`: **exit 2**, `docs/plans/2026-09-22-digital-learning-spine-STATUS.md:362: new blank line at EOF`.
- Build success is Gemini's reported result; not independently rerun in this review.
- Live read-only parent check on localhost:5174: actual parent demo account, two linked children, semantic pending chips, no console warnings/errors captured in that check. No operational records changed.
- Gemini's existing parent screenshot depicts an empty account, not the populated family state. A desktop document screenshot does not prove background-disabled print layout.

## Findings and precise required fixes

### R1 — P1: bind the new payslip letterhead to the school that actually loaded

`src/modules/payroll/PayrollDashboardPage.tsx:58–88` adds school identity loading, but retains previous `schoolName`/`schoolCode` until a later successful query changes them. It requests payroll periods first: if that read fails, the school read and its clearing paths never execute. There is no request sequence/identity check to discard older responses. The `isMock` runtime branch bypasses this path in tests, and an absent query capability can also leave prior state intact. The new letterhead props at lines 580–585 are not tied to a verified loaded school identity. The print gate in PayslipDocument checks only whether the supplied name is nonempty.

Consequently an earlier school name can remain usable during a subsequent school-context load or after failure, rather than meeting the plan's fail-closed document requirement. This is a code-path finding, not a claim that a cross-school printed document was observed live.

Required:

1. Clear/invalidate school identity as soon as its school context changes; do not use the pilot fallback to establish document authority when auth school identity is missing.
2. Track which school the loaded identity belongs to and reject stale responses. Bind printing to the current verified document/run school identity, not merely a nonempty name.
3. Handle returned Supabase errors explicitly; distinguish loading, unavailable and verified identity states. Keep failures honest and block official printing until identity is verified.
4. Remove runtime `isMock`/optional-Supabase capability workarounds introduced to accommodate test mocks. Mock the actual query contract in tests instead.
5. Ensure a selected payslip from a previous context is cleared or cannot be relabelled by a later school/period context. Keep calculations and payroll status transitions unchanged.

Focused regression: load school A, start school B, then reject B's read; printing must remain blocked and A's header must not authorize B. Also resolve an older A read after B; it must not replace B's identity. Test missing school and a returned query error. Use mocked component/query tests; do not create live payroll records.

### R2 — P2: school-first identity is still a pilot label, and is absent on parent mobile

`src/components/layout/Sidebar.tsx:211–212` still literally renders `Grace's Cambridge Centre` and `Kampala • Term 1, 2026`. This is inherited code, but the rebrand explicitly required school identity and its report describes this label as verified real context. A school other than the pilot will see the wrong name. `TopHeader.tsx:106–110` also hardcodes academic year/curriculum and hides that section on small screens. On the actual populated 390px parent page, the only school-name element was offscreen in the closed drawer; no school name is visible in the mobile page/header.

`src/modules/fees/FeeProfilePage.tsx` has an existing Print statement action but no school name/letterhead or platform attribution. It was listed as covered, but is unchanged in the current diff.

Required:

- Resolve current school identity from verified existing data, with an honest unavailable state. Reuse one suitable presentation source rather than adding disconnected per-page fake defaults.
- Pass real school context into Sidebar; remove literal school/location/term claims unless those facts are actually supplied.
- Put the real school name visibly in the parent page/header at mobile width; the closed drawer does not count.
- Cover the existing printable fee statement with the real school's identity first and restrained platform attribution. Do not implement a new receipt workflow.
- Preserve school names stored in issued report/result snapshots. Do not rewrite them from current live school data.
- No new theme editor, logo upload feature or migration is needed. An absent optional logo may be omitted.

### R3 — P2: defined accessible field/focus colours are not applied consistently

Examples:

- `src/modules/fees/FeesPage.tsx:415,439,449`: important payment inputs still use `border-slate-200`; its contrast against white is approximately 1.23:1. The new `line-field` token exists but is not used here.
- `src/modules/learning/ExamMarkEntryPage.tsx:325`: outline is removed and the focus ring is `primary/40`, with the focused field border `primary/50`.
- `src/components/ui/Button.tsx:41–43`: outline/ghost buttons remove the native outline and use translucent `primary/40` or `primary/30` focus rings.

Composited on white, primary at 30%, 40%, and 50% measures approximately 1.58:1, 1.88:1, and 2.26:1 respectively. These are visibly weak cues; the guide asked for a solid teal focus indicator and separate stronger field border.

Required: use the field-boundary token for actual form controls and a solid, visibly contrasting semantic focus indicator with appropriate offset. Check the important payment and mark-entry controls as well as the shared components. Do not darken decorative card borders unnecessarily. Review actual computed styles and keyboard focus; a class-name assertion is insufficient.

### R4 — P2: pending still means amber outside StatusPill

`src/modules/planning/TimetableDraftPage.tsx:1142–1145` renders `Pending / AI Draft` as amber; `src/modules/online/CentreOpsPage.tsx:272` gives `Pending` an amber icon. This directly contradicts the new neutral pending rule and the full semantic sweep claim. Other native notices/status controls still use hardcoded palette colours.

Required: finish the inventory by semantic intent, not just by searching for `teal`. Convert unresolved waiting states to pending tokens and warnings to warning tokens; keep existing meanings, labels and business values. Do not blindly replace every amber use: deadline warnings and actual risk remain warnings. Document deliberate chart/category and neutral exceptions. Maintain all six variants.

### R5 — P2 verification gap: the completion evidence is broader than the actual checks

The design-system test change at `src/test/design-system.test.tsx:27–37` asserts class names, not contrast from the token source. No new actual-token contrast test is present. The required keyboard-focus and background-disabled document-print evidence is absent from the closure packet; all supplied document images are desktop screen views. The original parent proof is only an empty state. Some described checks, including school-first parent identity, are incomplete. `git diff --check` is currently not clean.

Required:

- Add a small contrast test reading actual production token values/pairs; do not duplicate unrelated hardcoded constants in the test.
- Add the R1 identity regression tests and retain component behaviour tests.
- Check keyboard focus on shared secondary/outline/ghost controls plus payment/mark entry.
- Capture the real populated parent mobile state; no seed or data mutation needed.
- Check one report and one payslip in print preview with background graphics off. Label unavailable checks `NOT_RUN`, with a reason, instead of PASS.
- Correct the EOF whitespace issue, rerun `git diff --check`, and update the closure/verification report to reflect actual coverage.
- Remove the blanket `100%`/`without regressions` wording unless every approved criterion is accounted for. Do not claim tax/legal compliance from a screenshot; the rebrand check validates presentation, not statutory calculations.

## Copy-ready instruction for Gemini

Continue in `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine` on the existing branch. Preserve all current uncommitted work and the good rebrand foundation. Implement R1–R4 above and close R5's specific evidence gaps. These are the consolidated corrections to the original rebrand plan, not a fresh design pass.

Do not alter services/calculations/security beyond the minimum existing-data identity plumbing needed for truthful letterheads. No migrations, operational data writes, new white-label settings, commit, push or deployment. Do not suppress errors or introduce runtime test-only branches.

Run the new focused identity/token tests and existing design-system tests first. After final edits, run one `npm run verify:all`, one `npm run build`, and `git diff --check`. Repeat only affected failed checks or those invalidated by later edits. Use a finite list of visual checks, short bounded waits and no retry-until-green loops. Update `docs/verification/rebrand/rebrand-closure.md`, `verification.json`, and `inventory.md` with truthful outcomes and intentional exceptions.

Return the precise fixes, actual commands/exit codes/counts, screenshot/print evidence and any remaining limitation. Keep old screenshots as historical evidence if useful, but do not reuse an empty parent page as proof of a populated family view.
