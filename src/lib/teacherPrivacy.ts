/**
 * Teacher financial-blindness contract — SomaCampus Phase 7 (D10+D11).
 *
 * Single choke point for "may a teacher reach money?" decisions:
 * - canViewStudentFees: student fee balances / payment history / amounts.
 * - shouldShowStudentFeeRow: fee-row visibility gate (hidden when no
 *   readable clearance is present).
 * - canAccessPath: route-level money guard mirroring NAVIGATION_CONFIG
 *   group roles. Defense-in-depth behind the sidebar role filters in
 *   config/navigation.ts + Sidebar.tsx, because direct-URL navigation
 *   bypasses the sidebar entirely (App.tsx has no other role check).
 *
 * CANONICAL PERMISSION MODEL (Issue 2 — routes vs codes vs RLS):
 * - ROUTES (the allowlist below, enforced by RequireAccess in App.tsx) are
 *   authoritative for NAVIGATION: which role may VISIT a money/leadership
 *   path. Direct-URL navigation bypasses the sidebar, so this allowlist is
 *   the navigation arbiter.
 * - ROLE_PERMISSIONS (config/permissions.ts) is authoritative for
 *   FEATURE-LEVEL checks via hasPermission(): which role may USE a
 *   capability (fees.view_accounts, expenses.view, hr.payroll.view, ...).
 * - RLS (Supabase policies + current_employee_id_for_school) is the FINAL
 *   arbiter for DATA: even an allowed route with an allowed code sees only
 *   rows its school-scoped identity may read; denials throw, never leak.
 *
 * Route <-> code alignment (pinned by teacher-privacy.test.tsx):
 *   /fees                     <-> fees.view_accounts      (bursar, admin, principal)
 *   /fees/import              <-> fees.import_reconcile   (bursar, admin; principal denied)
 *   /expenses                 <-> expenses.view           (bursar, admin, principal)
 *   /payroll + /admin payroll <-> hr.payroll.view         (bursar, admin, principal)
  *   /dashboard/school         <-> school.dashboard.view   (principal, admin)
  *   /timetable                <-> timetable.view_all / timetable.view_assigned
  *     (teacher, admin, principal; builder stays leadership-only)
  *   /admin/overview           <-> school.settings.manage  (admin)
  *   /administration/inventory <-> inventory.manage        (admin, principal)
  *   /inventory/request        <-> request-only surface    (teacher, admin,
  *     principal — teachers file requisitions and read ONLY their own rows;
  *     the manager console above stays leadership-only; RLS + the service
  *     requester_id filter arbitrate the rows)
 *   /administration/audit     <-> admin-only allowlist entry (no dedicated
 *     code — navigation allowlist is the gate, RLS the data arbiter).
 *
 * KNOWN LIMITATION (Issue 5 — documented, not fixed): StudentDetail fee
 * helpers are currently UNWIRED — StudentDetailPage renders no fee UI at
 * all, so teacher blindness there holds BY ABSENCE (pinned by the D10(c)
 * render test asserting zero money content), not by an explicit gate. If
 * fee UI is ever added to that page, it MUST be wrapped in
 * shouldShowStudentFeeRow / canViewStudentFees before render.
 *
 * FAIL-CLOSED NOTE (Issue 4, tightened 2026-09-23): canAccessPath still
 * default-ALLOWs unlisted paths (flipping wholesale to deny-by-default
 * could lock legitimate academic pages), but staff workspaces, the student
 * directory, assessments and report builders are now explicitly listed
 * (cross-audit P0). Fail-closed coverage for money + staff routes lives in
 * the TEST suite: teacher-privacy.test.tsx extracts every route path declared
 * in App.tsx and asserts each /fees|payroll|expenses|finance|admin|
 * dashboard|payslip path is either allowlisted here (teacher-denied) or
 * explicitly declared open (self-service HR, own-data only). A future
 * money route that is not allowlisted fails the suite.
 *
 * Pure functions only — no UI, no academic logic.
 */
import { hasPermission, type PermissionCode, type UserRole } from '../config/permissions';

/** Permission codes that expose institutional or student money. */
export const FINANCE_PERMISSION_CODES: PermissionCode[] = [
  'fees.view_accounts',
  'fees.import_reconcile',
  'expenses.view',
  'hr.staff.view',
  'hr.payroll.view',
  'hr.payroll.manage',
];

/** Teacher may see only their OWN payslip/HR — never student or staff money. */
export function canViewStudentFees(role: UserRole): boolean {
  return hasPermission(role, 'fees.view_accounts');
}

/**
 * Fee-row visibility gate for student-facing surfaces.
 * Hidden whenever no readable fee clearance is present (undefined/null):
 * the row must never render an unreadable or inherited money state.
 */
export function shouldShowStudentFeeRow(
  clearanceStatus: string | null | undefined,
): boolean {
  return clearanceStatus !== undefined && clearanceStatus !== null;
}

/**
 * Route-level allowlist for money/leadership surfaces.
 * Mirrors the NAVIGATION_CONFIG group `roles` exactly; every other path
 * (academics, teacher workspace, self-service HR) stays open.
 * Exported so the test suite can pin fail-closed money-path coverage
 * against the route list declared in App.tsx (see header note).
 */
export const ROUTE_ROLE_ALLOWLIST: Array<{ prefix: string; roles: UserRole[] }> = [
  { prefix: '/fees/import', roles: ['bursar', 'admin'] },
  { prefix: '/fees', roles: ['bursar', 'admin', 'principal'] },
  { prefix: '/expenses', roles: ['bursar', 'admin', 'principal'] },
  { prefix: '/finance', roles: ['bursar', 'admin', 'principal'] },
  { prefix: '/payroll', roles: ['bursar', 'admin', 'principal'] },
  { prefix: '/dashboard/school', roles: ['principal', 'admin'] },
  { prefix: '/school-reports', roles: ['principal', 'admin'] },
  { prefix: '/school-reports/money', roles: ['principal', 'admin', 'bursar'] },
  { prefix: '/school-reports/staff', roles: ['principal', 'admin', 'bursar'] },
  { prefix: '/school-reports/my-class', roles: ['teacher', 'principal', 'admin'] },
  { prefix: '/admin/overview', roles: ['admin'] },
  { prefix: '/administration/inventory', roles: ['admin', 'principal'] },
  // Teacher supply-request surface: request-only (form + own-requests list).
  // Explicitly pinned so the fail-closed suite documents the intent: teacher
  // may reach ONLY this path, never the manager console above.
  { prefix: '/inventory/request', roles: ['teacher', 'admin', 'principal'] },
  { prefix: '/administration/audit', roles: ['admin'] },
  { prefix: '/administration/payroll', roles: ['bursar', 'admin', 'principal'] },
  // Phase 9G Task 1 centre operations: money-role page (director/admin,
  // principal, bursar). Teachers keep their operational day view at
  // /teaching/online and are redirected by RequireAccess; the service
  // additionally redacts money keys for teachers (defence in depth).
  { prefix: '/online/centre', roles: ['admin', 'principal', 'bursar'] },
  // NOTE: /administration/hr intentionally open — MyHRPage renders ONLY the
  // viewer's own leave/advances/payslips (service layer is employee_id +
  // school_id scoped with RLS deny->throw). Teachers reach the same data
  // via /people/hr/*.
  // Phase 8A parent portal: parent-only, matching the family_portal nav
  // group. Admin support access (view-as-family troubleshooting) is
  // deferred — admins use /admin/overview until that flow is specified.
  { prefix: '/parent', roles: ['parent'] },
  // Phase 9D student online home: student-only, mirroring the /parent
  // precedent. Teachers/admins keep their own dashboards (RequireAccess
  // redirects them to their role landing route); the service layer scopes
  // all data to the learner's own participant/submission rows.
  { prefix: '/student', roles: ['student'] },
  // Phase 9I Timetable Policy & Builder: leadership-only routes (admin, principal).
  // Teachers reach their own operational schedules via /teacher/today and /timetable.
  { prefix: '/planning/policies', roles: ['admin', 'principal'] },
  { prefix: '/planning/timetable/builder', roles: ['admin', 'principal'] },
  // F3: canonical /timetable mount — teacher/admin/principal only (same page
  // component as the builder; builder stays leadership-only). Teachers keep
  // their operational schedule; parent/student/bursar fall back to landing.
  { prefix: '/timetable', roles: ['teacher', 'admin', 'principal'] },
  // Slice 1 Task 2 reception admissions pipeline: admin/principal only.
  // Bursar is excluded by design (finance role — no admissions decisions);
  // teachers/parents/students fall back to landing. RLS + the approve RPC
  // arbitrate the rows; the service additionally gates submit/approve/reject.
  { prefix: '/admissions', roles: ['admin', 'principal'] },
  { prefix: '/students/new', roles: ['admin', 'principal'] },
  // Slice 1 Task 4 staff directory & personnel dossiers: admin/principal only.
  { prefix: '/staff', roles: ['admin', 'principal'] },
  // Slice 2 Task 2A classes & streams management: admin/principal only.
  { prefix: '/classes', roles: ['admin', 'principal'] },
  { prefix: '/academics/classes', roles: ['admin', 'principal'] },
  // Slice 2 Task 2C HR approvals & operator console: admin/principal only.
  { prefix: '/administration/hr/approvals', roles: ['admin', 'principal'] },
  { prefix: '/people/hr/approvals', roles: ['admin', 'principal'] },
  // Cross-audit P0 (MiMo×Gemini 2026-09-23): default-allow leaked staff
  // workspaces and the full student directory to student/parent/bursar.
  // Staff academic surfaces are locked here; families use /parent/* and
  // /student/* only. Longest-prefix keeps /students/new admin/principal.
  { prefix: '/students', roles: ['teacher', 'admin', 'principal'] },
  { prefix: '/teacher', roles: ['teacher', 'admin', 'principal'] },
  // School-wide lesson monitoring is a leadership workspace, not the
  // teacher's own daily lesson list.
  { prefix: '/teaching/lessons', roles: ['admin', 'principal'] },
  { prefix: '/teaching', roles: ['teacher', 'admin', 'principal'] },
  { prefix: '/assessments', roles: ['teacher', 'admin', 'principal'] },
  { prefix: '/intelligence', roles: ['teacher', 'admin', 'principal'] },
  // Report builder is staff; issued/slip stay readable by the family too.
  { prefix: '/reports/issued', roles: ['parent', 'teacher', 'admin', 'principal', 'bursar'] },
  { prefix: '/reports/slip', roles: ['parent', 'teacher', 'admin', 'principal', 'bursar'] },
  { prefix: '/reports', roles: ['teacher', 'admin', 'principal'] },
];

/** Longest-prefix match so /fees/import wins over /fees. */
export function canAccessPath(role: UserRole, path: string): boolean {
  const normalized = path.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  let best: { prefix: string; roles: UserRole[] } | null = null;
  for (const entry of ROUTE_ROLE_ALLOWLIST) {
    const isMatch =
      normalized === entry.prefix || normalized.startsWith(`${entry.prefix}/`);
    if (isMatch && (!best || entry.prefix.length > best.prefix.length)) {
      best = entry;
    }
  }
  if (!best) return true;
  return best.roles.includes(role);
}
