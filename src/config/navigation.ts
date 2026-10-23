import {
  Calendar,
  BookOpen,
  Users,
  GraduationCap,
  DollarSign,
  MessageSquare,
  ShieldAlert,
  Clock,
  UserCheck,
  Video,
  Target,
  Flag,
  BarChart3,
} from 'lucide-react';
import type { UserRole } from './permissions';

export interface NavSubItem {
  label: string;
  href: string;
  roles?: UserRole[];
  /** Shown only at schools that teach online (School Setup). */
  online?: boolean;
  /** Active only on this exact page, not on pages below it. */
  exact?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  subItems?: NavSubItem[];
  roles?: UserRole[];
}

export const NAVIGATION_CONFIG: NavGroup[] = [
  {
    id: 'today',
    label: 'Today',
    icon: Clock,
    href: '/teacher/today',
    roles: ['teacher', 'admin', 'principal'],
  },
  {
    id: 'school_dashboard',
    label: 'School Cockpit',
    icon: GraduationCap,
    href: '/dashboard/school',
    roles: ['principal', 'admin'],
  },
  {
    id: 'school_reports',
    label: 'Reports',
    icon: BarChart3,
    roles: ['principal', 'admin', 'bursar'],
    subItems: [
      { label: 'Overview', href: '/school-reports', roles: ['principal', 'admin'], exact: true },
      { label: 'Money', href: '/school-reports/money', roles: ['principal', 'admin', 'bursar'] },
      { label: 'Results', href: '/school-reports/results', roles: ['principal', 'admin'] },
      { label: 'Attendance', href: '/school-reports/attendance', roles: ['principal', 'admin'] },
      { label: 'Staff', href: '/school-reports/staff', roles: ['principal', 'admin', 'bursar'] },
      { label: 'Supplies', href: '/school-reports/supplies', roles: ['principal', 'admin'] },
      { label: 'Class report', href: '/school-reports/my-class', roles: ['principal', 'admin'] },
    ],
  },
  {
    id: 'teaching',
    label: 'Teaching',
    icon: BookOpen,
    roles: ['teacher', 'admin', 'principal'],
    subItems: [
      { label: 'My Timetable', href: '/teacher/week', roles: ['teacher', 'admin', 'principal'] },
      { label: 'My Classes', href: '/teacher/classes', roles: ['teacher', 'admin'] },
      { label: 'Today’s teaching', href: '/teaching/lessons', roles: ['admin', 'principal'] },
      { label: 'My Online Lessons', href: '/teaching/online', roles: ['teacher', 'admin', 'principal'], online: true },
      { label: 'Homework', href: '/teaching/assignments', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Worksheets', href: '/teaching/worksheets', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Resource Library', href: '/teaching/resources', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Supply Requests', href: '/inventory/request', roles: ['teacher', 'admin', 'principal'] },
    ],
  },
  {
    // Agreed with leadership at the start of each term or year.
    id: 'term_planning',
    label: 'Term Planning',
    icon: Target,
    roles: ['teacher', 'admin', 'principal'],
    subItems: [
      { label: 'Schemes of Work', href: '/planning/schemes', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Learning Goals', href: '/curriculum', roles: ['teacher', 'admin', 'principal'] },
    ],
  },
  {
    id: 'academics',
    label: 'Academics',
    icon: Calendar,
    roles: ['admin', 'principal'],
    subItems: [
      { label: 'Timetable & Teaching Policies', href: '/planning/policies', roles: ['admin', 'principal'] },
      { label: 'Timetable Builder', href: '/planning/timetable/builder', roles: ['admin', 'principal'] },
      { label: 'School Timetable', href: '/timetable', roles: ['admin', 'principal'] },
      { label: 'Classes', href: '/classes', roles: ['admin', 'principal'] },
    ],
  },
  {
    id: 'school_life',
    label: 'School Life',
    icon: Flag,
    roles: ['teacher', 'admin', 'principal'],
    subItems: [
      { label: 'Clubs & Activities', href: '/activities', roles: ['teacher', 'admin', 'principal'] },
      { label: 'School Calendar', href: '/calendar' },
    ],
  },
  {
    id: 'students',
    label: 'Students',
    icon: Users,
    roles: ['teacher', 'admin', 'principal'],
    subItems: [
      { label: 'All Students', href: '/students' },
      { label: 'Admit Student', href: '/students/new', roles: ['admin', 'principal'] },
      { label: 'Attendance Roster', href: '/students/attendance' },
      { label: 'Pupil & Parent Sign-ins', href: '/students/sign-ins' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    icon: DollarSign,
    roles: ['bursar', 'admin', 'principal'],
    subItems: [
      { label: 'Fee Setup', href: '/fees/setup', roles: ['bursar', 'admin', 'principal'] },
      { label: 'Fee Accounts', href: '/fees', roles: ['bursar', 'admin', 'principal'] },
      { label: 'Operating Expenses', href: '/expenses', roles: ['bursar', 'admin', 'principal'] },
      { label: 'Payroll Engine', href: '/payroll', roles: ['bursar', 'admin', 'principal'] },
      { label: 'Payment Imports (preview)', href: '/fees/import', roles: ['bursar', 'admin'] },
    ],
  },
  {
    id: 'online_centre',
    label: 'Online Centre',
    icon: Video,
    roles: ['admin', 'principal', 'bursar'],
    subItems: [
      { label: 'Centre Operations', href: '/online/centre', roles: ['bursar', 'admin', 'principal'], online: true },
    ],
  },
  {
    id: 'family_portal',
    label: 'Family Portal',
    icon: Users,
    roles: ['parent'],
    subItems: [
      { label: 'Home & Overview', href: '/parent/home', roles: ['parent'] },
      // Online content lives as a card in /parent/home — no separate nav item.
      // Phase 8E Task 1: staff already reach /calendar via the Academics
      // group; parents had no calendar entry (Family Portal only).
      { label: 'School Calendar', href: '/calendar', roles: ['parent'] },
    ],
  },
  {
    id: 'student_portal',
    label: 'Student Portal',
    icon: GraduationCap,
    roles: ['student'],
    subItems: [
      { label: 'My homework', href: '/student/today', roles: ['student'] },
      { label: 'My Online Learning', href: '/student/home', roles: ['student'], online: true },
    ],
  },
  {
    id: 'assessment',
    label: 'Marks & Reports',
    icon: GraduationCap,
    roles: ['teacher', 'admin', 'principal'],
    subItems: [
      { label: 'Exam Papers', href: '/assessments/papers/new', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Exam Marks', href: '/assessments/exams', roles: ['teacher', 'admin', 'principal'] },
      { label: 'Report Cards', href: '/reports/learner', roles: ['teacher', 'admin', 'principal'] },
      // School-wide grading rules and analytics are leadership setup/oversight.
      { label: 'Grading & Aggregates', href: '/assessments/grading', roles: ['admin', 'principal'] },
      { label: 'Learner Analytics', href: '/intelligence/learner', roles: ['admin', 'principal'] },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    icon: MessageSquare,
    roles: ['teacher', 'admin', 'principal', 'bursar', 'parent'],
    subItems: [
      { label: 'Announcements', href: '/communication/announcements' },
      { label: 'Messages', href: '/communication/messages', roles: ['teacher', 'parent'] },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: ShieldAlert,
    roles: ['admin', 'principal'],
    subItems: [
      { label: 'School Setup (admin)', href: '/admin/overview', roles: ['admin'] },
      { label: 'Staff Directory', href: '/staff', roles: ['admin', 'principal'] },
      { label: 'Admissions Queue', href: '/admissions', roles: ['admin', 'principal'] },
      { label: 'HR Approvals & Leave', href: '/administration/hr/approvals', roles: ['admin', 'principal'] },
      { label: 'Inventory & Assets', href: '/administration/inventory' },
      { label: 'Audit Log (preview)', href: '/administration/audit', roles: ['admin'] },
    ],
  },
  {
    id: 'staff_portal',
    label: 'My HR & Payslips',
    icon: UserCheck,
    roles: ['teacher', 'admin', 'principal', 'bursar'],
    subItems: [
      { label: 'Leave & Balances', href: '/people/hr/leave' },
      { label: 'Salary Advances', href: '/people/hr/advances' },
      { label: 'My Payslips', href: '/people/hr/payslips' },
    ],
  },
];

export type TeachingLevel = 'kindergarten' | 'primary';

/**
 * A kindergarten teacher uses the system for their own HR, school notices and
 * simple worksheets. This is a menu choice, not an access rule.
 */
const KINDERGARTEN_TEACHER_HREFS = new Set([
  '/teacher/today',
  '/teaching/worksheets',
  '/calendar',
  '/communication/announcements',
  '/communication/messages',
  '/people/hr/leave',
  '/people/hr/advances',
  '/people/hr/payslips',
]);

/**
 * The menu for a role. For a teacher, `teachingLevel` narrows it: kindergarten
 * gets the short menu, and so does a teacher whose level is still 'loading',
 * so the full teaching menu never flashes for them.
 */
export function navigationFor(role: UserRole, teachingLevel: TeachingLevel | 'loading' = 'primary', options: { teachesOnline?: boolean } = {}): NavGroup[] {
  const shortMenu = role === 'teacher' && teachingLevel !== 'primary';
  const allowed = (href?: string) => !shortMenu || (href !== undefined && KINDERGARTEN_TEACHER_HREFS.has(href));
  return NAVIGATION_CONFIG
    .filter((group) => !group.roles || group.roles.includes(role))
    .map((group) => group.subItems
      ? { ...group, subItems: group.subItems.filter((sub) => (!sub.roles || sub.roles.includes(role)) && allowed(sub.href) && (!sub.online || options.teachesOnline === true)) }
      : group)
    .filter((group) => group.subItems ? group.subItems.length > 0 : allowed(group.href));
}
