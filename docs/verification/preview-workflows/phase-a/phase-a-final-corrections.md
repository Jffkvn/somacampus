# Phase A final corrections — closed, 2 October 2026

The three findings from the sixth review are fixed and verified in the active `digital-learning-spine` worktree. Prior branch work is preserved.

## Changes

1. **Complete publication validation:** initial Publish and every published save share title, context, subject, question and pass-mark validation. Invalid saves leave the live quiz unchanged. School ownership, existing-context authorization, locks, assessed-content freeze and question copy-on-write remain.
2. **Decimal pass marks:** both quiz insert and update preserve `NUMERIC(6,2)` cutoffs. Verified draft save, publication and published update with decimal values.
3. **Navigation cancellation:** pupil and editor pages use React Router's supported blocker. Cancel on Back, Forward or sidebar navigation retains the route and unsaved values; confirming departure works with one warning. Successful saves navigate without a discard prompt. The app keeps its route tree and uses the data-router provider needed by the blocker.

## Evidence

- **32 focused tests passed**, including actual pupil/editor components with the router.
- **Live SQL regression passed:** six invalid metadata cases denied with unchanged published state; decimal draft/publish/update; all four question types submitted and read back as **6/6**; retry returned the same result ID.
- **All SQL fixtures rolled back.** The baseline remains published with four active items.
- Migrations **20261002000002** and **20261002000003** are live and recorded. Supabase's default anonymous grant was explicitly removed from the new validator; authenticated execution remains allowed.
- `npm run verify:all`: **994 passed / 26 skipped**, 122 passed / 5 skipped files; typecheck and trust checks pass.
- `npm run build`: success. `git diff --check`: clean.

Database tests use a 3-second lock limit and 12-second statement limit. Component waits are bounded to 500ms; no broad UI walkthrough was repeated. Existing skipped suites and the existing large-bundle warning are unchanged. No commit or push was made.

This closes the reviewed quiz corrections. Worksheets and the other preview workflows remain outside this slice.

[Machine-readable evidence](phase-a-final-corrections.json) · [Focused tests](final-focused-tests.log) · [Live SQL](final-live-sql.log) · [Verification gate](final-verify.log) · [Build](final-build.log)
