# Reviewed SomaCampus release — 10 October 2026

## Release scope

This release packages the reviewed changes accumulated after the learning-spine hardening already merged to GitHub. It preserves the existing physical, online and hybrid school architecture.

- Database authorization and privacy: staff-only marks, scoped people/results/staff/role reads, retired RPC overloads, active official-subject and teaching-allocation lifecycle, and superseded contact protection.
- Parent communication: two clear contacts, class teacher and School Office, with administrative oversight and office fallback.
- Daily operations: transaction dates and references, empty payment forms, honest unknown balances, historical attendance rosters, editable allocation-scoped assignment pickers, leave-year/weekday/holiday handling, and soft archive/cancel behavior.
- Academic records: pupil-bound report loading and issuance, verified school identity, immutable issued reports, and exam sitting/source/grading corrections.
- Quiz authoring: four question types, physical/online contexts, staff authorization, safe draft/publication, decimal cutoffs, answer-key protection, deterministic scoring, retake/retry handling and unsaved-navigation protection.
- Rebrand: official assets, semantic brand/navigation/status tokens, readable button states, consistent application surfaces and school-specific printed documents.
- Release hygiene: empty login credentials, DEV-only demo shortcuts using the entered password, environment-only maintained probe credentials, ignored local captures and the column-drift check in PR CI.

## Verification

The release is checked from a temporary copy of the staged source using a fresh `npm ci` from the committed lockfile, without the development worktree's node_modules symlink or its private environment file. The fresh gate passed with **1,033 tests passed / 26 skipped** and the production build succeeded. Gate and build results are recorded in `2026-10-10-release-verification.json`.

A read-only catalog check against the existing Supabase project confirmed all 137 local migration versions are recorded live, with no missing versions. The subject-teacher supersession column and quiz save/publish RPCs exist. No migrations were reapplied and no school records were changed during packaging. See `2026-10-10-live-catalog.json`.

Historical scoped evidence is retained: the Phase A final publication/navigation/SQL corrections and the previous security remediation ledger. The October 8 rebrand closure reported 1,029 passing tests, 26 skipped tests, a successful build, correctly identified one-page sample documents and failure-aware capture. Those are historical results, distinct from this release's fresh checks.

## Intentional limits

- Worksheets, payment statement imports and the operational audit browser remain visibly labelled previews; they are the next three product phases.
- Digital exam hall is customer-funded scope. SchoolPay and deferred agentic features are future plans.
- Unit verification is not a new whole-product browser walkthrough. Existing live-gated tests remain skipped in the ordinary unit run. Nightly live CI covers the AI teaching loop, not every school workflow.
- A populated live employee self-service payslip capture remains unproven; admin print output and employee integration tests are available. Native OS printing was not repeated.
- Recording webhook source already exists; provider deployment/configuration is not changed here.
- This task ends on GitHub. The owner confirmed the application is not currently hosted; no deployment or hosting account is created.

## Public packaging boundaries

Source, migrations, regression tests, brand assets, safe summaries and maintained verification helpers are included. Password files, environment files, service credentials, node_modules, exploratory probes and raw screenshots/PDFs/logs remain local. Raw captures may contain pupil, family or payroll information, so this public release does not publish them.

The active development worktree is retained for subsequent worksheet/import/audit work. Local review notes and unrelated local main-branch work are preserved.
