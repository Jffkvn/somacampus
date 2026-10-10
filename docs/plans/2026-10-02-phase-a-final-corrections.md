# Phase A final corrections

Goal: close the three reviewed defects without changing other workflows.

Approved scope: shared complete PostgreSQL publication validation, numeric pass marks, and reliable quiz navigation cancellation. Preserve existing security, copy-on-write, scoring and routes.

1. Add focused actual-component navigation regressions and a rolled-back live SQL contract test; confirm the current defects fail.
2. Add a forward migration that preserves the existing save/publish functions except their shared validation calls and numeric pass-mark conversion.
3. Use React Router's supported data-router blocker in one shared hook for both quiz pages; retain existing routes and remove duplicate manual warnings.
4. Run the focused tests, apply/record the migration, and execute the SQL regression in one rollback transaction (short lock/statement limits).
5. Run verify:all, build and diff check once; record concise evidence. No commit, push or unrelated phases.
