# Teacher-first school pilot implementation plan

**PAUSED — 13 October 2026:** See [the safe-stop checkpoint](2026-10-13-teacher-first-pilot-CHECKPOINT.md) for saved work, deployed migrations/function, incomplete integration patches, verification limits and exact continuation steps. The current branch is uncommitted; do not treat this plan as a completion record. The owner has selected manual worksheets for the first pilot.

> **For the executor:** Use the approved design in this document, follow the existing engineering rules, and verify each bounded change before integration. Work in the canonical checkout; no additional worktrees. The owner has authorised implementation.

**Goal:** Make the existing school day usable for a Cambridge physical school (Years 1–6), with a parent portal and optional digital homework. Kindergarten teachers need simple printable worksheets and the existing staff HR functions.

**Architecture:** Reuse the timetable, lesson, class-register, assignment, curriculum, resources and HR domains. Teacher home centres current/next lesson and own class register. Separate safe participation payloads from financial clearance. Leadership manages timetables/calendar; director uses the principal permission bundle. Preserve online capabilities with one coherent teacher entry, not duplicate menus. No invented curriculum or synthetic pupil data.

**Tech stack:** Existing React/TypeScript/Tailwind, Supabase/PostgreSQL, Vitest and bounded Playwright checks.

## Locked owner decisions

- Improve the existing system; do not rebuild it or create a separate kindergarten subsystem.
- Principal, admin and director manage timetable and calendar. Teachers view their published teaching schedule and relevant calendar events.
- Class teachers see their own pupils' activity memberships only. Neither their payload nor their screen contains payment/promise/waiver basis or financial notes. Parents see membership in the activity view; their own financial records remain in fees.
- Kindergarten uses the same simple worksheet tool and My HR & Payslips.
- Years 1–6 use school-adopted Cambridge content. A public overview page is not the detailed objective library; retain honest provenance for existing demonstration content.
- Optional digital homework must not imply a pupil has missed classroom learning. Paper receipt and digital submission status need distinct, actionable handling.
- Work here: `/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus`.

## Task 1 — Teacher home and reliable class register

**Modify:** `src/modules/teacher/TeacherTodayPage.tsx`, `src/modules/teacher/teacherService.ts`, `src/modules/learning/TeacherMarkingCockpit.tsx`, `src/modules/learning/learningCockpitService.ts`, `src/modules/learning/learningCockpitDomain.ts`.

1. Add focused regressions for roster read failure/empty state, class switching, actual school ID on save and current/next lesson priority.
2. Run the tests and confirm they fail for the existing defect.
3. Remove UI fixture pupils and demo school/name assumptions. Reset roster before a load, discard stale responses, block save on failed/unresolved school or roster, and display an actionable retry/error.
4. Place next/current lesson, the class teacher's register and today's lessons above learning follow-ups. Use verified school identity, time-appropriate greeting, meaningful empty states and visible errors. Keep staff clock-in distinct from pupil attendance.
5. Group work to mark using real class/subject/assignment context. Replace risk labels with specific work follow-ups; remove engineering terminology. Do not infer academic risk or absence from absent digital uploads.
6. Test the actual component/service path and relevant existing suites.

## Task 2 — Role-safe timetable/calendar and concise navigation

**Modify:** `src/modules/planning/TimetableDraftPage.tsx`, `src/modules/calendar/SchoolCalendarPage.tsx`, `src/config/navigation.ts`, `src/config/permissions.ts`, applicable privacy/role guards and sidebar. Root integrates `src/App.tsx` changes.

1. Add regressions showing teacher read-only schedule, absence of allocation/solver/publish controls, and no calendar creation/edit/seed controls.
2. Use management capability checks in the shared component so direct routes cannot re-enable management UI. Preserve leadership authoring and the existing DB leadership gates.
3. Support director as the principal permission bundle with server-derived identity; never infer privilege from user metadata. Inspect all existing role-resolution and DB helpers before selecting the smallest safe implementation.
4. Move school-wide teaching monitoring to leadership. Teacher has own daily lessons. Consolidate duplicate online navigation without deleting online functionality. Keep staff HR accessible for kindergarten teachers.
5. Validate teacher direct routes, principal management and director mapping. Prepare any required SQL for root review and live catalog verification; do not deploy independently.

## Task 3 — Participation-only clubs with server-enforced class scope

**Modify:** `src/modules/activities/ActivitiesPage.tsx`, `src/modules/activities/activityService.ts`; add a dedicated safe participation type and forward migration.

1. Test a teacher with assigned and unassigned class pupils, no class allocation, another school's pupil, expired class responsibility and finance fields.
2. Implement a PostgreSQL safe roster projection scoped to authenticated class responsibility. Remove direct teacher access to payment/promise basis and private notes; preserve finance-role workflows and historical rows.
3. Show pupil, class, activity and membership status. Keep creation/enrolment/payment decisions in authorised office workflows. Parent projection contains their own children's membership only.
4. Review the complete grants/RLS chain, including direct API reads. Root applies only reviewed schema changes and performs bounded read/rolled-back permission probes; no real pupil/fee mutations.

## Task 4 — Teacher curriculum context and minimal shared worksheet tool

**Modify:** `src/modules/curriculum/CurriculumExplorerPage.tsx`, curriculum services, `src/modules/teaching/AssignmentCreatePage.tsx`, AI teaching services as required; add a shared worksheet page/domain and focused tests. Root integrates the route.

1. Default class/subject from actual allocations and school adoption. Use the school's year labels; expose curriculum codes as reference detail. Keep provenance honest and distinguish no topics from failed loads.
2. Remove hardcoded Stage 5 Mathematics from generation. Derive year/subject from selected class; reset dependent selections on change and reject mismatched objective context.
3. Build one small worksheet flow: select class or kindergarten level, topic, difficulty/length, draft, review/edit, print/save using existing resources. AI generation uses the existing server boundary and human review. On provider failure show an error, not synthetic success. Teacher-entered topics must not be labelled verified official objectives.
4. Do not build image generation, a separate early-years curriculum or new assessment rules. Keep exact future additions documented if the existing provider/file contract cannot support them.
5. Test context changes, generation failure, editing and printable isolation. Prepare any schema/function changes for root review before deployment.

## Task 5 — Integrate, verify and update release scope

1. Review all patches together; resolve shared route/type changes sequentially.
2. Apply reviewed migrations using the already-authorised database credentials without logging secrets. Verify applied versions, function definitions, grants and class-scope permissions live. A migration file alone is not completion.
3. Run focused tests as tasks change; run `npm run verify:all` and `npm run build` once after integration. Repeat only for material changes or failures. Check the release diff and staged files for secrets/private captures.
4. Perform bounded signed-in desktop/mobile checks on changed screens, including teacher management-control denial, correct home priority and club payloads. Track API errors. This is targeted verification, not a new whole-product browser audit.
5. Save safe evidence and update current status/release docs. Commit and push the reviewed release through GitHub, preserving the canonical directory.

## Follow-on school launch work

Payment statement imports and the operational audit browser remain separate unfinished workflows. Full approved curriculum content, actual school data/account onboarding, production hosting/email setup, monitored backups with tested restoration and agreed AI usage limits require their own concrete setup and evidence. Do not claim school production readiness from this teacher-workflow slice alone. Continue independently executable launch preparation, and ask for missing school-specific facts or hosting access when genuinely needed.
