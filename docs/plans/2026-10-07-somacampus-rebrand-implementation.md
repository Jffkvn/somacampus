# SomaCampus Complete Rebrand Implementation Plan

> **Consolidation update, 10 October 2026:** This rebrand was reviewed and released in PR #53. Continue work in the canonical Documents checkout on `main`. The implementation steps below preserve the original brief; they are not instructions to rerun the completed rebrand. Current location instructions here supersede the earlier worktree handoff.

> **For Gemini / Antigravity:** Implement this approved direction task by task. If available, use `superpowers:executing-plans`. You already know this project; this is a continuation of the existing work, not a fresh build. Read the current files before editing them. Complete the full rebrand described below, not just Login and Sidebar.

**Goal:** Apply the revised SomaCampus brand consistently across the existing application and its document surfaces, while preserving familiar workflows, accessibility, school identity and all previously completed security and reliability fixes.

**Architecture:** One semantic colour system supplies Tailwind utilities, shared components and page styling. Official SVG assets replace the hand-drawn logo. School identity remains distinct from platform identity. Existing routing, services, permissions, calculations and persisted report snapshots keep their behaviour.

**Tech stack:** React 19, TypeScript, Tailwind 3.4, Vite 6, Vitest, existing browser QA tools. Retain Plus Jakarta Sans for application text and the existing JetBrains Mono where already useful. Nunito is outlined inside the supplied logos; no global font replacement is required.

## 1. Read this as the execution instruction

The owner places exceptional importance on usability for teachers, headteachers and parents who are not technically confident. The rebrand must make the application coherent and readable without moving familiar controls or adding visual noise.

Proceed autonomously with the approved brand direction. Do not repeatedly request confirmation for routine styling decisions. If an actual requirement cannot be fulfilled using existing data or capabilities, finish independent work and report that precise limitation. Do not fabricate data to make a screenshot look finished.

This handoff authorizes implementation locally. It does not authorize publishing, deploying, committing, pushing, opening a PR, changing school records or applying database migrations. Preserve the existing uncommitted work. The owner will decide release integration separately.

### Authoritative locations

- Canonical application repository: `/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus`
- Current branch: `main`; verify branch and working state before editing.
- **Revised** kit ZIP: [`docs/brand/somacampus_brand_kit.zip`](../brand/somacampus_brand_kit.zip)
- **Revised** guide: [`docs/brand/SomaCampus_brand_guide.pdf`](../brand/SomaCampus_brand_guide.pdf)

The repository brand sources are copies of the revised `(1)` Downloads files. Older source versions are retained in the ignored local archive. The revised guide has three pages and includes Deep coral and semantic UI tokens. The PDF inside the ZIP matches the separate revised PDF.

All repository paths below are relative to the canonical repository. The reviewed fixes are on `main`; use this checkout for future work.

### Read before editing

- `AGENTS.md`
- `.agents/rules/production-trust-gate.md`
- `.agents/skills/somacampus-verify/SKILL.md`
- `docs/plans/2026-09-22-digital-learning-spine-STATUS.md`
- `docs/verification/preview-workflows/phase-a/phase-a-final-corrections.md`
- `docs/verification/qa-e2e/GPT6-SECURITY-REMEDIATION.md`
- This plan and all three pages of the revised brand guide.

Run `git branch --show-current` and `git status --short`. Save an initial status/diff inventory in `docs/verification/rebrand/` so inherited changes are distinguishable from this task. Never reset, clean, stash away, overwrite or commit the existing work. Do not copy old files over current files to apply a replacement-file patch.

## 2. Scope and product rules

### Included

- Semantic design tokens, Tailwind mapping and shared UI components.
- Logo, browser favicon/touch assets, login and shared navigation.
- All existing role surfaces: teacher, leadership, administration, bursar/finance, parent, pupil, HR/payroll and online learning.
- Existing forms, tables, cards, notices, calendars and chart styling where they carry old brand colours.
- Existing printable reports, results slips, payslips, statements and receipt surfaces where present.
- A finite styling inventory and completion report, necessary automated checks and focused visual review.

### Excluded

- New product workflows, school-theme settings, school-logo uploads, a theme editor or white-label subscription features.
- New database columns, migrations or changes to RLS/RPC permissions.
- Changes to attendance, fees, leave, payroll, quiz scoring, report issuance or messaging business rules.
- Router migration, authentication redesign, notification changes or replacing placeholder workflows with fake functionality.
- Restyling every neutral grey utility simply because it exists.

### User-facing rules

1. Keep navigation destinations, familiar labels, form field order and interaction behaviour intact.
2. Predominantly white working screens; use Mint selectively for summaries and selection, with a second visible cue for selected rows.
3. Teal for the main action. Deep coral is optional for one genuinely useful standout action; no requirement to add it to every screen.
4. Coral and Sunshine do not represent error, success or pending status. Status uses semantic colours plus meaningful text and an icon where useful.
5. Retain all six existing status variants. Pending becomes a neutral waiting state; warning remains distinct amber.
6. Preserve Preview, Issued, immutable-report wording, unknown financial values, load errors and unavailable states. Rebranding must not remove truthfulness.
7. School name and existing school logo come first in parent-facing identity and school documents. The owl identifies the platform; never present it as a school's crest.
8. Preserve keyboard focus, accessible labels, reduced-motion rules and practical touch targets. Aim for 44px primary mobile controls; avoid shrinking current controls to fit the logo.
9. Keep financial and marks columns aligned using tabular numerals. Do not change number formatting or calculations.

## Task 1 — Inventory and prepare the asset source

**Files:** create `docs/verification/rebrand/inventory.md`; create asset directories under `public/brand/somacampus/` and existing/root-public icon locations as appropriate.

1. Inspect the ZIP entry list, then extract it into a temporary directory without overwriting the original Downloads kit. Verify only expected paths are extracted.
2. Read `README.txt`, `colors/somacampus_colors.css`, `colors/somacampus_colors.json`, `colors/tailwind_snippet.js`, and `colors/theme_helpers.js`.
3. Copy the required official SVG logo variants, badge variants and icon files into the repository. Use stable descriptive filenames. Copy only needed PNG exports; do not import all large exports into the application bundle.
4. Inventory runtime brand text, old logo usages, arbitrary colours, palette-based actions/statuses and document styles. Use `rg`, grouped by intent; approximate counts are not acceptance criteria.
5. Classify each match as brand/action, navigation, status, neutral, chart/category, document, or fixture/test. Record coverage by module, not only a total number of replacements.

Useful searches:

```bash
rg -n 'SomaCampusLogo|BY JANTAHR|School OS|SCHOOL OS|favicon|manifest' src index.html
rg -n 'brand-teal|#[0-9a-fA-F]{3,8}|(?:bg|text|border|ring)-(?:teal|cyan|emerald|amber|orange|red|sky)-' src tailwind.config.js
rg -n 'window.print|@media print|print:|schoolName|school_name|logo_url|logoUrl' src
```

Keep fixture and test colours out of production migration claims. Do not globally replace status colours with brand colours or erase intentionally different chart series.

**Done:** revised assets are available locally and an inventory names every module family and print surface needing work.

## Task 2 — Create the semantic token foundation

**Modify:** `src/styles/tokens.css`, `src/styles/index.css`, `tailwind.config.js`.

Preserve unrelated geometry, elevation, motion, print and reduced-motion definitions. Do not replace the entire stylesheet with the kit file.

Use the revised kit's primary semantic defaults:

| Role | Value | Label |
|---|---|---|
| Primary | `#0F6B6B` | White |
| Primary hover/pressed | `#0B5656` | White |
| Accent | `#C94A1A` | White |
| Accent hover/pressed | `#B04015` | White |
| Highlight | `#FFC83D` | Ink |
| Surface | `#FFFFFF` | Ink |
| Surface tint | `#DDF3EC` | Ink |
| Text | `#14323B` | — |
| Muted text | `#3F5A5A` | — |
| Decorative border | `#CFE8DF` | — |
| Field border | `#6F8787` | — |

Import the kit's full status text/fill/tint tokens. Preserve a border token for each status where existing pills require it. Add documented Info and Neutral defaults; do not drop their component variants. Reasonable starting pairs are Info text `#075985` on `#F0F9FF` and Neutral text `#475569` on `#F1F5F9`; verify the final rendered pairs. `critical` maps to the kit's error tokens without changing the public StatusPill API.

Navigation needs its own complete token set. Starting values consistent with the new palette:

- Rail/background: Ink `#14323B`.
- Deep background: `#102930`.
- Raised surface: `#20444D`.
- Active background: `#0B5656` with white text and an additional active marker.
- Main text: white; muted text: `#BDD7D3`.
- Hover: a restrained white overlay; dark-background focus: Sunshine with a visible gap.

Check contrast on actual backgrounds, including hover/active states. Do not assume every foreground works merely because it is in the brand palette.

### Tailwind integration

The project uses `export default` in `tailwind.config.js`; do not paste the ZIP's CommonJS `module.exports` configuration wholesale.

Support Tailwind opacity utilities where currently used. Store RGB channel tokens and map colours with the alpha placeholder, for example:

```css
--color-primary: #0F6B6B;
--color-primary-rgb: 15 107 107;
--color-on-primary-rgb: 255 255 255;
```

```js
primary: {
  DEFAULT: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
  hover: 'rgb(var(--color-primary-hover-rgb) / <alpha-value>)',
  on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
}
```

Use one consistent source/conversion convention to keep hex and RGB definitions aligned. Do not maintain unrelated hardcoded copies in CSS and Tailwind. Temporary legacy `brand.teal`, `brand.tealLight`, `brand.tealDark` aliases may reference semantic variables to preserve existing consumers during the sweep; the primary button must use the explicit darker hover role. Replace old gradient/decorative uses of the aliases according to their intent, rather than making every light colour a hover colour.

Retain Plus Jakarta Sans and existing fallback fonts. Keep existing typography scale except where unreadably small controls require correction. Do not introduce remote Nunito loading.

**Done:** production utilities resolve to semantic tokens; opacity modifiers still work; navigation has complete states; six status roles remain available.

## Task 3 — Update shared components without changing their contracts

**Modify:** `src/components/ui/Button.tsx`, `StatusPill.tsx`, `Card.tsx`, `StatCard.tsx`, `PageHeader.tsx`, `Toast.tsx`, `Modal.tsx`, `Sheet.tsx`, `EmptyState.tsx`, `LoadingState.tsx`, `CommandPalette.tsx`, `SlideToConfirm.tsx`, `ModulePlaceholder.tsx` where the inventory identifies relevant styling.

1. Primary Button uses primary background, on-primary label, darker hover and a visible focus ring. Preserve loading, disabled, button type, icons and forwarded props. Add an optional accent variant only if an existing screen needs it. Danger remains an error action, not Deep coral.
2. StatusPill consumes semantic fill/text/tint/border values. Preserve `success | pending | warning | critical | info | neutral`, sizes, labels, children and existing `showDot` consumers. If adding status icons, mark decorative icons `aria-hidden`; retain meaningful readable labels. Do not rely on a tiny dot alone to communicate status.
3. Ensure pale success tint uses dark success text, not white or Grass text. Grass on white has low contrast; use dark semantic text for informative icons or labels.
4. Apply semantic text, fields, surfaces and focus roles to shared UI while preserving modal focus, Escape handling, close behaviour and reduced motion.
5. Preserve per-status notification meaning. Do not recolour every toast teal.

**Tests:** update relevant assertions in `src/test/design-system.test.tsx`; preserve the existing loading, modal, sheet and status contract tests. Do not retain a test expecting the old class solely to avoid editing it.

**Done:** all shared states work and the original component interfaces remain compatible.

## Task 4 — Replace platform identity across shell, login and browser assets

**Modify:** `src/components/brand/SomaCampusLogo.tsx`, `src/components/layout/Sidebar.tsx`, `TopHeader.tsx`, `AppShell.tsx`, `src/modules/auth/LoginPage.tsx`, `index.html`. Add `public/` if required by Vite's current configuration.

1. Keep the reusable logo component API where practical. Replace the handmade cap/book SVG and reconstructed wordmark with official assets. Use the reversed horizontal lockup on dark surfaces and badge-only in collapsed navigation. Do not recolour the official full-colour SVG via filters or CSS.
2. Use the no-tagline horizontal logo in tight sidebar/header spaces; the full tagline version needs at least 220px width plus clear space and cannot be squeezed alongside collapse controls in a 256px sidebar. Badge-only must remain at least 24px. Maintain aspect ratio and accessible brand naming.
3. Login may use the larger tagline lockup. Remove the superseded `BY JANTAHR / SCHOOL OS` visual lockup. Keep any actual legal attribution elsewhere intact; do not rewrite legal ownership text without a requirement.
4. Apply navigation tokens to Sidebar and TopHeader. Preserve role filtering, group expansion, collapsed behaviour, active links, mobile drawer and logout behaviour. Keep existing router and auth guards unchanged.
5. Use `SomaCampus — Teach. Manage. Grow.` as the base page title, preserving any working route-specific title mechanism.
6. Wire the supplied favicon and apple-touch icon to real public paths; remove the dead/old icon reference. Copy PWA icon assets. Update an existing manifest if one exists, but do not invent a service worker/offline feature or claim installability just because icons exist.
7. Change `index.html` selection colours to readable semantic values.

**Done:** no old cap logo or superseded product lockup remains in runtime shell/login; icons return valid files; expanded/collapsed/mobile navigation stays usable.

## Task 5 — Apply the brand across every existing module

**Targets include:** `src/modules/teacher/TeacherTodayPage.tsx`, `TeacherWeekPage.tsx`; `src/modules/leadership/SchoolDashboardPage.tsx`; `src/modules/parent/ParentHomePage.tsx`; `src/modules/fees/FeesPage.tsx`, `FeeProfilePage.tsx`, `FeeSetupPage.tsx`; `src/modules/payroll/PayrollDashboardPage.tsx`; plus existing administration, staff, HR, attendance, classes, calendar, planning, teaching, learning, online, communication and inventory surfaces found in Task 1.

Work by module family. Replace page-specific old brand/actions/navigation with semantic utilities. Keep neutral greys where they serve useful hierarchy and still meet readability requirements. Convert meaningful statuses to the same semantic roles used by shared components; preserve the exact status values and business logic.

Review form inputs, selects, checkboxes, inline buttons, tabs, selected table rows, validation notices, empty/error/loading states, badges and chart legends. A page can look updated while its modal still uses the old palette; include nested UI.

For charts/calendars, distinguish brand styling from category colours. Preserve distinguishable series and labels. Do not turn every series teal or replace event meaning with random accents. Keep date handling and event lifecycle untouched.

Keep finance `Unknown` states, empty payment defaults, required references/dates, historical attendance, leave calculations, assignment pickers, parent two-door messaging and quiz navigation safeguards intact. The rebrand does not authorize weakening them.

**Done:** the module inventory has a result for every family. A fresh colour search has documented intentional exceptions, not unexplained missed screens. The result is consistent even where pages use native buttons rather than the shared Button.

## Task 6 — School identity and printable documents

**Modify where appropriate:** `src/modules/learning/ResultsSlipDocument.tsx`, `ReportPackDocument.tsx`, `IssuedReportPage.tsx`, `ReportCardPage.tsx`; `src/modules/payroll/PayslipDocument.tsx` and its call site in `PayrollDashboardPage.tsx`; existing fee statement/receipt surfaces in `src/modules/fees/FeesPage.tsx` and `FeeProfilePage.tsx`; any additional actual print renderers identified in inventory.

1. Continue displaying the school identity already present in report/result snapshots. Never replace a historical snapshot's school name with the current school's live name or modify issued report records.
2. Use an existing real school logo when the verified current data contract supplies one. If no logo is available, use the name or verified school code; do not invent a crest and do not display the SomaCampus owl as the school's logo.
3. The inspected PayslipDocument currently contains a fixed `SOMACAMPUS INTERNATIONAL SCHOOL` name and sample address/TIN. Remove that fabricated letterhead. Supply the real school identity through verified existing school data/call-site props. If a required identity read fails, show an explicit unavailable state and block official printing rather than silently issuing a payslip under a fake school. Optional address/TIN fields without real data are omitted. Do not add schema fields to satisfy a decorative header.
4. Keep document typography appropriate for official school records. Existing formal serif report names may remain; a product rebrand does not require converting the entire report to the app font.
5. Use school-specific colours only if existing valid configuration already supports them. Otherwise use a restrained default. No new per-school theme editor, persistence or upload workflow.
6. Add a small platform attribution where appropriate. Use the ink/teal mono badge on white, not the invisible white knockout; reserve the white version for dark backgrounds.
7. Preserve PREVIEW versus issued/immutable language, grades, amounts, references, report IDs, signatures and audit identity. Do not strengthen claims such as 'Finalized' or 'Verified' based only on decorative branding.
8. Check browser print layout with background graphics disabled: text, table rules, preview labels and totals must remain legible. Preserve print hiding of navigation and actions. Avoid new full-page tinted backgrounds.

**Done:** existing documents retain factual content and school identity; the platform attribution is secondary; no fake school name/address/TIN is introduced or retained as a real letterhead.

## Task 7 — Theme helper decision and necessary tests

Do not blindly copy `theme_helpers.js` into runtime. This is a brand rollout, not a new school-customisation feature. Prefer static semantic defaults unless existing verified school configuration already requires theme overrides.

If using the helper for an existing override path, convert it to typed project code and enforce:

- Accept only a validated six-digit hex colour, or explicitly normalize supported short hex. Reject invalid input without producing `NaN` or malformed CSS.
- Verify button normal/hover label contrast at 4.5:1 using the same label; handle a failed adjustment with a verified default.
- Use a separately checked link-text token. A white label passing on a school button colour does not prove that school colour passes as text on white.
- Scope overrides to the appropriate root and reset all variables on school changes/logout. A missing next-school accent must restore the default instead of inheriting the previous school.
- Keep status meaning independent from tenant brand overrides, and ensure ports/popovers receive the intended theme if overrides are scoped.

Do not implement these helper paths if nothing currently consumes tenant branding; document that future integration remains outside this task.

### Minimal meaningful regression coverage

- Existing six StatusPill variants still render their intended labels.
- Button loading/disabled behaviour and modal/sheet accessibility stay intact.
- Calculate default normal/hover foreground/background contrast from actual token definitions, including accent, status text/tint and muted text. Do not merely assert a CSS class or duplicate unrelated constants in a test.
- Verify primary/background utilities still support a used opacity suffix in compiled CSS/browser output; jsdom alone cannot validate Tailwind generation or real contrast.
- Verify official logo variant selection/accessibility and document school identity if those interfaces change.
- Add tenant reset/invalid-input/link-colour tests only if a runtime theme helper is actually integrated.

Run the focused design-system/rebrand tests during development. Do not add snapshot tests for every page or a new broad attendance/payroll suite for styling.

## Task 8 — Finite visual review, final gate and closure evidence

Use the existing running app and existing approved QA credentials without copying credentials into artifacts. Prefer the browser tools supported in the execution environment; do not create a new browser automation architecture.

### Required representative visuals

| Surface | Check |
|---|---|
| Login | Correct logo, clear form, usable mobile layout |
| Teacher `/teacher/today` | Expanded/collapsed navigation, readable schedule, primary action and focus |
| Parent `/parent/home` at about 390px wide | Real school identity, mobile drawer, readable cards, no page-wide overflow |
| Finance `/fees` | Money alignment, clear statuses, payment modal, visible required fields and focus |
| Leadership `/dashboard/school` | Useful hierarchy and distinguishable chart/category colours |
| One report and one payslip | School identity, truthful preview/issued labels, grayscale print layout |

Use at least one desktop viewport around 1440px wide and one mobile viewport around 390px. Review Button normal/hover/focus, warning/pending/error states and a long real label. Check focus by keyboard, not only by screenshots. Preserve useful horizontal scrolling inside a dense table rather than allowing the whole mobile page to overflow.

Keep the route list finite. Use bounded navigation/element timeouts around 10–15 seconds and at most one retry for a demonstrable transient failure. Never use long sleeps or a loop that keeps rerunning until a screenshot looks green. Capture console/page errors and failed application requests. If an existing unrelated API issue blocks a route, label it explicitly and separate the rebrand validation from the pre-existing failure. Do not claim that a shell screenshot verifies a workflow or persisted mutation.

These are visual/interaction smoke checks; do not issue reports, record payments, submit attendance, change payroll or seed operational records to obtain screenshots. Use existing authorized data and safe read-only/preview states.

### Final commands

From the active worktree:

```bash
npx vitest run src/test/design-system.test.tsx
# Include any new targeted rebrand test files in the same focused run.
npm run verify:all
npm run build
git diff --check
git status --short
```

Run the full gate and build once after the final edits. Repeat only a failed affected check or a check invalidated by a subsequent change. Do not repeatedly rerun all 994 historical tests because the old report mentions that number. Report current counts, skips and exit codes accurately; do not add skips to hide regressions. `verify:all` currently does not include browser visual QA, so document that separately.

### Required evidence files

Under `docs/verification/rebrand/`:

- `inventory.md`: initial status, module coverage and intentional old-colour exceptions.
- `rebrand-closure.md`: concise change summary, actual commands/outcomes, visual findings and unresolved limitations.
- `screenshots/`: representative before/after views where available, with role/viewport captions. Avoid unnecessary sensitive financial or pupil detail.
- `verification.json`: branch, source-kit filenames, changed surfaces, test/build results and a status for each required visual check (`VISUAL_SMOKE_PASS`, `FAIL` or `NOT_RUN` with reason).

Append a bounded rebrand status entry to `docs/plans/2026-09-22-digital-learning-spine-STATUS.md`; preserve existing phase history. Document the typography decision to retain Plus Jakarta Sans for application screens, since the supplied guide's typography paragraph still does not reflect that decision. Do not edit the owner's Downloads PDF to resolve it.

### Completion criteria — all must be addressed

- Revised kit used; no older asset set silently substituted.
- Shared semantic colour system is consumed by actual production components.
- Old primary-button hover contrast problem is fixed; normal/hover/focus states remain readable.
- Six status variants preserved; pending is distinguishable from warning by label/icon and colour.
- Official logo and browser assets used with correct aspect ratio, contrast and space.
- All module families accounted for, including nested modals and inline native controls.
- Actual document surfaces covered; school identity first; issued snapshots untouched.
- No route, permissions, business rule, calculation, persistence or preview-honesty regression.
- Current verification results and finite visual checks are documented honestly.
- Existing uncommitted work preserved; no commit/push/deploy/migration performed.

If a criterion is blocked, mark it explicitly and do not call the entire rebrand complete. A missing optional school-logo upload feature is not a blocker: real school names with honest omission of unavailable logos meet this scope. A missing usable school identity on an official document is a real limitation.

## Final response to the owner

Lead with what was actually completed. List the changed surface groups, final test/build results, link to the closure evidence, and state any precise remaining limitations. Keep the response concise. Do not describe the full product as production-ready based on a styling pass. Do not offer a partial Login/Sidebar patch as if it satisfies the complete rebrand.
