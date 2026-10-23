import React, { lazy, useEffect, useState } from 'react';
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate, useParams } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ModulePlaceholder } from './components/ui/ModulePlaceholder';
import { LoginPage } from './modules/auth/LoginPage';
import { AuthProvider, useAuth } from './lib/authContext';
import './modules/teacher/teacherPrefetch';
import { supabase } from './lib/supabase';
import { LoadingState } from './components/ui/LoadingState';
import { canAccessPath } from './lib/teacherPrivacy';
import { getRoleLandingRoute } from './config/permissions';
import { ChangePasswordPage } from './modules/auth/ChangePasswordPage';
import { mustChangePassword } from './modules/staff/staffAccountService';
import { OpeningScreen, PhoneOr, UpdatePrompt } from '@phone/index';

/**
 * Each page downloads only when someone opens it, so a parent on a phone does not
 * download payroll or the timetable builder. AppShell shows a loading state meanwhile.
 */
function lazyPage<M extends Record<K, React.ComponentType<any>>, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
): React.LazyExoticComponent<M[K]> {
  return lazy(() => load().then((m) => ({ default: m[name] })));
}

const TeacherTodayPage = lazyPage(() => import('./modules/teacher/TeacherTodayPage'), 'TeacherTodayPage');
const TeacherWeekPage = lazyPage(() => import('./modules/teacher/TeacherWeekPage'), 'TeacherWeekPage');
const SchoolDashboardPage = lazyPage(() => import('./modules/leadership/SchoolDashboardPage'), 'SchoolDashboardPage');
const LiveLessonsMonitorPage = lazyPage(() => import('./modules/leadership/LiveLessonsMonitorPage'), 'LiveLessonsMonitorPage');
const FeesPage = lazyPage(() => import('./modules/fees/FeesPage'), 'FeesPage');
const FeeSetupPage = lazyPage(() => import('./modules/fees/FeeSetupPage'), 'FeeSetupPage');
const FeeProfilePage = lazyPage(() => import('./modules/fees/FeeProfilePage'), 'FeeProfilePage');
const LessonCockpitPage = lazyPage(() => import('./modules/teaching/LessonCockpitPage'), 'LessonCockpitPage');
const StudentDirectoryPage = lazyPage(() => import('./modules/students/StudentDirectoryPage'), 'StudentDirectoryPage');
const FamilySignInsPage = lazyPage(() => import('./modules/students/FamilySignInsPage'), 'FamilySignInsPage');
const PupilHomePage = lazyPage(() => import('./modules/learning/PupilHomePage'), 'PupilHomePage');
const ParentChildQuizPage = lazyPage(() => import('./modules/parent/ParentChildQuizPage'), 'ParentChildQuizPage');
const StudentDetailPage = lazyPage(() => import('./modules/students/StudentDetailPage'), 'StudentDetailPage');
const AdmitStudentPage = lazyPage(() => import('./modules/admissions/AdmitStudentPage'), 'AdmitStudentPage');
const AdmissionsQueuePage = lazyPage(() => import('./modules/admissions/AdmissionsQueuePage'), 'AdmissionsQueuePage');
const AssignmentsListPage = lazyPage(() => import('./modules/teaching/AssignmentsListPage'), 'AssignmentsListPage');
const AssignmentCreatePage = lazyPage(() => import('./modules/teaching/AssignmentCreatePage'), 'AssignmentCreatePage');
const AssignmentReviewPage = lazyPage(() => import('./modules/teaching/AssignmentReviewPage'), 'AssignmentReviewPage');
const OnlineDayPage = lazyPage(() => import('./modules/online/OnlineDayPage'), 'OnlineDayPage');
const CentreOpsPage = lazyPage(() => import('./modules/online/CentreOpsPage'), 'CentreOpsPage');
const OnlineSessionCockpitPage = lazyPage(() => import('./modules/online/OnlineSessionCockpitPage'), 'OnlineSessionCockpitPage');
const CurriculumExplorerPage = lazyPage(() => import('./modules/curriculum/CurriculumExplorerPage'), 'CurriculumExplorerPage');
const SchemesOfWorkPage = lazyPage(() => import('./modules/planning/SchemesOfWorkPage'), 'SchemesOfWorkPage');
const SchemeDetailPage = lazyPage(() => import('./modules/planning/SchemeDetailPage'), 'SchemeDetailPage');
const TimetablePolicyPage = lazyPage(() => import('./modules/planning/TimetablePolicyPage'), 'TimetablePolicyPage');
const TimetableDraftPage = lazyPage(() => import('./modules/planning/TimetableDraftPage'), 'TimetableDraftPage');
const PayrollDashboardPage = lazyPage(() => import('./modules/payroll/PayrollDashboardPage'), 'PayrollDashboardPage');
const DesignBenchPage = lazyPage(() => import('./modules/admin/DesignBenchPage'), 'DesignBenchPage');
const MyHRPage = lazyPage(() => import('./modules/hr/MyHRPage'), 'MyHRPage');
const ActivitiesPage = lazyPage(() => import('./modules/activities/ActivitiesPage'), 'ActivitiesPage');
const AnnouncementsPage = lazyPage(() => import('./modules/communication/AnnouncementsPage'), 'AnnouncementsPage');
const MessagesPage = lazyPage(() => import('./modules/communication/MessagesPage'), 'MessagesPage');
const NotificationPreferencesPage = lazyPage(() => import('./modules/notifications/NotificationPreferencesPage'), 'NotificationPreferencesPage');
// Phone app screens (phone-app/src/screens): same data and access rules, phone layout.
const PhoneParentHome = lazyPage(() => import('@phone/screens/ParentHome'), 'ParentHome');
const PhoneParentHomework = lazyPage(() => import('@phone/screens/ParentHomework'), 'ParentHomework');
const PhoneParentFees = lazyPage(() => import('@phone/screens/ParentFees'), 'ParentFees');
const PhoneParentAttendance = lazyPage(() => import('@phone/screens/ParentAttendance'), 'ParentAttendance');
const PhonePupilHome = lazyPage(() => import('@phone/screens/PupilScreens'), 'PupilHome');
const PhonePupilMarks = lazyPage(() => import('@phone/screens/PupilScreens'), 'PupilMarks');
const PhoneMePage = lazyPage(() => import('@phone/screens/MePage'), 'MePage');
const PhoneQuiz = lazyPage(() => import('@phone/screens/QuizScreen'), 'QuizScreen');
const PhoneTeacherToday = lazyPage(() => import('@phone/screens/TeacherToday'), 'TeacherToday');
const PhoneRegister = lazyPage(() => import('@phone/screens/RegisterScreen'), 'RegisterScreen');
const PhoneRecordLesson = lazyPage(() => import('@phone/screens/RecordLesson'), 'RecordLesson');
const PhoneTeacherHomework = lazyPage(() => import('@phone/screens/TeacherHomework'), 'TeacherHomework');
const PhoneHeadToday = lazyPage(() => import('@phone/screens/HeadToday'), 'HeadToday');
const PhoneWaiting = lazyPage(() => import('@phone/screens/WaitingScreen'), 'WaitingScreen');
const ParentHomePage = lazyPage(() => import('./modules/parent/ParentHomePage'), 'ParentHomePage');
const StudentOnlineHomePage = lazyPage(() => import('./modules/online/StudentOnlineHomePage'), 'StudentOnlineHomePage');
const StudentQuizPage = lazyPage(() => import('./modules/learning/StudentQuizPage'), 'StudentQuizPage');
const ReportCardPage = lazyPage(() => import('./modules/learning/ReportCardPage'), 'ReportCardPage');
const AssessmentPackPage = lazyPage(() => import('./modules/learning/AssessmentPackPage'), 'AssessmentPackPage');
const StudentAnalyticsPanel = lazyPage(() => import('./modules/learning/StudentAnalyticsPanel'), 'StudentAnalyticsPanel');
const CommunityPage = lazyPage(() => import('./modules/learning/CommunityPage'), 'CommunityPage');
const GradingScalePanel = lazyPage(() => import('./modules/learning/GradingScalePanel'), 'GradingScalePanel');
const ExamMarkEntryPage = lazyPage(() => import('./modules/learning/ExamMarkEntryPage'), 'ExamMarkEntryPage');
const ExamSittingCreatePage = lazyPage(() => import('./modules/learning/ExamSittingCreatePage'), 'ExamSittingCreatePage');
const IssuedReportPage = lazyPage(() => import('./modules/learning/IssuedReportPage'), 'IssuedReportPage');
const ExamPaperBuilderPage = lazyPage(() => import('./modules/learning/ExamPaperBuilderPage'), 'ExamPaperBuilderPage');
const QuizEditorPage = lazyPage(() => import('./modules/learning/QuizEditorPage'), 'QuizEditorPage');
const QuizResultsPage = lazyPage(() => import('./modules/learning/QuizResultsPage'), 'QuizResultsPage');
const SchoolReportsTodayPage = lazyPage(() => import('./modules/schoolReports/SchoolReportsTodayPage'), 'SchoolReportsTodayPage');
const MoneyReportPage = lazyPage(() => import('./modules/schoolReports/MoneyReportPage'), 'MoneyReportPage');
const ResultsReportPage = lazyPage(() => import('./modules/schoolReports/ResultsReportPage'), 'ResultsReportPage');
const StaffReportPage = lazyPage(() => import('./modules/schoolReports/StaffReportPage'), 'StaffReportPage');
const SuppliesReportPage = lazyPage(() => import('./modules/schoolReports/SuppliesReportPage'), 'SuppliesReportPage');
const MyClassReportPage = lazyPage(() => import('./modules/schoolReports/MyClassReportPage'), 'MyClassReportPage');
const AttendanceReportPage = lazyPage(() => import('./modules/schoolReports/AttendanceReportPage'), 'AttendanceReportPage');
const ResultsSlipDocument = lazyPage(() => import('./modules/learning/ResultsSlipDocument'), 'ResultsSlipDocument');
const SchoolCalendarPage = lazyPage(() => import('./modules/calendar/SchoolCalendarPage'), 'SchoolCalendarPage');
const WorksheetsPage = lazyPage(() => import('./modules/teaching/WorksheetsPage'), 'WorksheetsPage');
const ExpensesPage = lazyPage(() => import('./modules/expenses/ExpensesPage'), 'ExpensesPage');
const StaffDirectoryPage = lazyPage(() => import('./modules/staff/StaffDirectoryPage'), 'StaffDirectoryPage');
const HireStaffWizardPage = lazyPage(() => import('./modules/staff/HireStaffWizardPage'), 'HireStaffWizardPage');
const StaffDetailPage = lazyPage(() => import('./modules/staff/StaffDetailPage'), 'StaffDetailPage');
const ClassesPage = lazyPage(() => import('./modules/classes/ClassesPage'), 'ClassesPage');
const ClassYearPage = lazyPage(() => import('./modules/classes/ClassYearPage'), 'ClassYearPage');
const StreamPage = lazyPage(() => import('./modules/classes/StreamPage'), 'StreamPage');
const BulkAttendanceRegisterPage = lazyPage(() => import('./modules/attendance/BulkAttendanceRegisterPage'), 'BulkAttendanceRegisterPage');
const ResourceLibraryPage = lazyPage(() => import('./modules/teaching/ResourceLibraryPage'), 'ResourceLibraryPage');
const HRApprovalsPage = lazyPage(() => import('./modules/hr/HRApprovalsPage'), 'HRApprovalsPage');
const InventoryPage = lazyPage(() => import('./modules/inventory/InventoryPage'), 'InventoryPage');
const InventoryRequestPage = lazyPage(() => import('./modules/inventory/InventoryRequestPage'), 'InventoryRequestPage');
const AdminOverviewPage = lazyPage(() => import('./modules/admin/AdminOverviewPage'), 'AdminOverviewPage');

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#002b36]">
        <LoadingState label="Signing you in..." className="text-white bg-transparent border-0" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  // First sign-in with a temporary password from the school office: choose your own first.
  if (mustChangePassword(user)) {
    return <ChangePasswordPage required />;
  }
  return <>{children}</>;
};

/**
 * D11: role gate for money/leadership routes. The sidebar hides these links
 * by role, but direct-URL navigation bypasses the sidebar — without this,
 * a teacher could type /fees, /expenses, /payroll or /dashboard/school and
 * read institutional cash, payroll and fee ledgers. Denied roles fall back
 * to their own landing route. Academic + self-service HR paths stay open.
 */
// Exported for the router-level gate tests (teacher-privacy.test.tsx);
// behavior unchanged.
export const RequireAccess: React.FC<{ path: string; children: React.ReactNode }> = ({ path, children }) => {
  const { role } = useAuth();
  if (!canAccessPath(role, path)) {
    return <Navigate to={getRoleLandingRoute(role)} replace />;
  }
  return <>{children}</>;
};

/** Role-aware landing: '/' and unknown paths land each role on its own home. */
const RoleLanding: React.FC = () => {
  const { role, isLoading } = useAuth();
  if (isLoading) {
    return <LoadingState label="Loading your workspace..." />;
  }
  return <Navigate to={getRoleLandingRoute(role)} replace />;
};

/**
 * P2C-1 report cards. ?who= may be a learner email or student id.
 * Staff without ?who= get a pupil picker — never default to the teacher email.
 * School name loads from the authenticated school (never hard-coded).
 */
const ReportCardRoute: React.FC<{ canComment: boolean }> = ({ canComment }) => {
  const { schoolId, user, role } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const whoParam = params.get('who') || '';
  const isStaff = role === 'teacher' || role === 'admin' || role === 'principal';
  const fallbackWho = isStaff ? '' : (user?.email || '');
  const who = whoParam || fallbackWho;
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [schoolNameError, setSchoolNameError] = useState<string | null>(null);
  const [pickerWho, setPickerWho] = useState(who);

  useEffect(() => {
    if (!schoolId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('schools')
        .select('name')
        .eq('id', schoolId)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data?.name) {
        setSchoolName(null);
        setSchoolNameError(error?.message || 'School name unavailable — cannot issue official reports.');
        return;
      }
      setSchoolName(data.name);
      setSchoolNameError(null);
    })().catch((e: any) => {
      if (!cancelled) {
        setSchoolName(null);
        setSchoolNameError(e?.message || 'School name unavailable');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId]);

  if (!schoolId) return <LoadingState label="Loading report card..." />;
  if (!schoolName) {
    return (
      <div className="p-4 text-sm text-slate-700">
        {schoolNameError
          ? `Cannot load official school identity: ${schoolNameError}`
          : 'Loading school identity…'}
      </div>
    );
  }

  if (isStaff && !who) {
    return (
      <div className="space-y-4 max-w-2xl">
        <p className="text-sm text-slate-600">
          Select a pupil to open their report card. (Direct links may include <code>?who=</code>.)
        </p>
        <StaffLearnerPicker
          schoolId={schoolId}
          value={pickerWho}
          onChange={setPickerWho}
        />
        {pickerWho && (
          <ReportCardPage
            schoolId={schoolId}
            schoolName={schoolName}
            studentIdOrEmail={pickerWho}
            canComment={canComment}
          />
        )}
      </div>
    );
  }

  if (!who) return <LoadingState label="Loading report card..." />;
  return (
    <ReportCardPage
      schoolId={schoolId}
      schoolName={schoolName}
      studentIdOrEmail={who}
      canComment={canComment}
    />
  );
};

/** Permission-scoped learner list for staff report flows. */
const StaffLearnerPicker: React.FC<{
  schoolId: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ schoolId, value, onChange }) => {
  const [rows, setRows] = useState<Array<{ id: string; label: string }>>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('student_enrolments')
        .select('student_id, students(id, admission_number, people(first_name, last_name))')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .limit(200);
      if (cancelled) return;
      if (error) {
        setErr(error.message);
        return;
      }
      setRows(
        (data || []).map((r: any) => {
          const s = Array.isArray(r.students) ? r.students[0] : r.students;
          const p = Array.isArray(s?.people) ? s.people[0] : s?.people;
          return {
            id: String(s?.id ?? r.student_id),
            label: `${p?.first_name ?? ''} ${p?.last_name ?? ''} (${s?.admission_number ?? '—'})`.trim(),
          };
        }),
      );
    })().catch((e: any) => {
      if (!cancelled) setErr(e?.message ?? 'load failed');
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId]);
  if (err) return <p className="text-sm text-rose-700">Could not load pupils: {err}</p>;
  return (
    <select
      className="w-full text-sm border border-slate-200 rounded-lg p-2.5"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Pupil"
    >
      <option value="">— Select pupil —</option>
      {rows.map((r) => (
        <option key={r.id} value={r.id}>
          {r.label}
        </option>
      ))}
    </select>
  );
};

/** P2A-4: assessment pack + objective rollup for the signed-in learner. */
const AssessmentPackRoute: React.FC = () => {
  const { packId } = useParams<{ packId: string }>();
  const { user } = useAuth();
  const [studentId, setStudentId] = useState<string | null>(null);
  useEffect(() => {
    if (!user?.email) return;
    import('./modules/learning/learningCockpitService')
      .then((m) => m.resolveStudentId(user.email!))
      .then(setStudentId)
      .catch(console.error);
  }, [user?.email]);
  if (!packId || !studentId) return <LoadingState label="Loading assessment pack..." />;
  return <AssessmentPackPage packId={packId} studentId={studentId} />;
};

/** P2B-1: evidence-cited learner analytics for teachers. */
const LearnerAnalyticsRoute: React.FC = () => {
  const { schoolId } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const who = params.get('who') || '';
  const [studentId, setStudentId] = useState<string | null>(null);
  useEffect(() => {
    if (!who) return;
    import('./modules/learning/learningCockpitService')
      .then((m) => m.resolveStudentId(who))
      .then(setStudentId)
      .catch(console.error);
  }, [who]);
  if (!schoolId || !who || !studentId) return <LoadingState label="Loading analytics..." />;
  return (
    <StudentAnalyticsPanel studentId={studentId} schoolId={schoolId} learnerLabel={who} />
  );
};

/** P3-A: school grading scales + formula. */
const GradingScaleRoute: React.FC = () => {
  const { schoolId, role } = useAuth();
  if (!schoolId) return <LoadingState label="Loading grading..." />;
  // P2-01: school bands are admin/principal (RLS is_school_staff_role admin|principal).
  const canEdit = role === 'admin' || role === 'principal';
  return <GradingScalePanel schoolId={schoolId} canEdit={canEdit} />;
};

/** P2-03: create/list exam sittings (teacher/admin/principal). */
const ExamSittingCreateRoute: React.FC = () => {
  const { schoolId } = useAuth();
  if (!schoolId) return <LoadingState label="Loading exams..." />;
  return <ExamSittingCreatePage schoolId={schoolId} />;
};

/** P3-B: exam sitting mark entry (teacher). */
const ExamSittingRoute: React.FC = () => {
  const { sittingId } = useParams<{ sittingId: string }>();
  if (!sittingId) return <LoadingState label="Loading exam..." />;
  return <ExamMarkEntryPage sittingId={sittingId} />;
};

/** P3-C: issued immutable term report (family + staff). */
const IssuedReportRoute: React.FC = () => {
  const { reportId } = useParams<{ reportId: string }>();
  if (!reportId) return <LoadingState label="Loading issued report..." />;
  return <IssuedReportPage reportId={reportId} />;
};

/** P3-D: exam paper builder (backend AI draft, teacher approve). */
const ExamPaperBuilderRoute: React.FC = () => {
  const { schoolId } = useAuth();
  if (!schoolId) return <LoadingState label="Loading paper builder..." />;
  return <ExamPaperBuilderPage schoolId={schoolId} />;
};

/** P3-F: results slip document from an issued snapshot. */
const ResultsSlipRoute: React.FC = () => {
  const { reportId } = useParams<{ reportId: string }>();
  const [snap, setSnap] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    if (!reportId) return;
    import('./modules/learning/issuedReportService')
      .then((m) => m.issuedReportService.get(reportId))
      .then((r) => setSnap((r?.snapshot as Record<string, unknown>) ?? null))
      .catch(console.error);
  }, [reportId]);
  if (!snap) return <LoadingState label="Loading results slip..." />;
  return <ResultsSlipDocument snapshot={snap as any} />;
};

// Data router preserves the route tree and supports blocking unsaved navigation.
const appRouter = createBrowserRouter(createRoutesFromElements(
        <>
          {/* Public Authentication Route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Application Workspace */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            {/* Role-aware landing */}
            <Route index element={<RoleLanding />} />

            {/* Core Phase 1 Established Domains */}
            <Route path="teacher/today" element={<PhoneOr phone={<PhoneTeacherToday />} desktop={<TeacherTodayPage />} onlyFor={['teacher']} />} />
            <Route path="teacher/register" element={<RequireAccess path="/teacher/today"><PhoneOr phone={<PhoneRegister />} desktop={<Navigate to="/teacher/today" replace />} /></RequireAccess>} />
            <Route path="waiting" element={<RequireAccess path="/administration/hr/approvals"><PhoneOr phone={<PhoneWaiting />} desktop={<Navigate to="/administration/hr/approvals" replace />} /></RequireAccess>} />
            <Route path="account/password" element={<ChangePasswordPage />} />
            <Route path="teacher/week" element={<RequireAccess path="/teacher/week"><TeacherWeekPage /></RequireAccess>} />
            <Route path="dashboard/school" element={<RequireAccess path="/dashboard/school"><PhoneOr phone={<PhoneHeadToday />} desktop={<SchoolDashboardPage />} /></RequireAccess>} />
            <Route path="school-reports" element={<RequireAccess path="/school-reports"><SchoolReportsTodayPage /></RequireAccess>} />
            <Route path="school-reports/money" element={<RequireAccess path="/school-reports/money"><MoneyReportPage /></RequireAccess>} />
            <Route path="school-reports/results" element={<RequireAccess path="/school-reports/results"><ResultsReportPage /></RequireAccess>} />
            <Route path="school-reports/staff" element={<RequireAccess path="/school-reports/staff"><StaffReportPage /></RequireAccess>} />
            <Route path="school-reports/supplies" element={<RequireAccess path="/school-reports/supplies"><SuppliesReportPage /></RequireAccess>} />
            <Route path="school-reports/my-class" element={<RequireAccess path="/school-reports/my-class"><MyClassReportPage /></RequireAccess>} />
            <Route path="school-reports/attendance" element={<RequireAccess path="/school-reports/attendance"><AttendanceReportPage /></RequireAccess>} />
            <Route path="fees" element={<RequireAccess path="/fees"><FeesPage /></RequireAccess>} />
            <Route path="fees/setup" element={<RequireAccess path="/fees/setup"><FeeSetupPage /></RequireAccess>} />
            <Route path="fees/:studentId" element={<RequireAccess path="/fees"><FeeProfilePage /></RequireAccess>} />
            {/* P2 — dev-only design bench (Bencho); not in nav */}
            {import.meta.env.DEV && (
              <Route path="design" element={<DesignBenchPage />} />
            )}

          {/* Teacher Secondary Routes */}
          <Route path="teacher/classes" element={<ClassesPage />} />
          <Route path="teacher/timetable" element={<TimetableDraftPage initialView="schedule" />} />

          {/* Teaching Slice Routes */}
          <Route path="teaching/lessons" element={<RequireAccess path="/teaching/lessons"><LiveLessonsMonitorPage /></RequireAccess>} />
          <Route
            path="teaching/classes/:classId/lessons/:lessonId"
            element={<PhoneOr phone={<PhoneRecordLesson />} desktop={<LessonCockpitPage />} onlyFor={['teacher']} />}
          />
          <Route
            path="teaching/classes/:classId/attendance"
            element={<BulkAttendanceRegisterPage />}
          />
          <Route
            path="attendance/morning"
            element={<BulkAttendanceRegisterPage />}
          />
          <Route path="teaching/assignments" element={<PhoneOr phone={<PhoneTeacherHomework />} desktop={<AssignmentsListPage />} onlyFor={['teacher']} />} />
          <Route path="teaching/assignments/new" element={<AssignmentCreatePage />} />
          <Route path="teaching/assignments/:assignmentId" element={<AssignmentReviewPage />} />
          {/* Phase 9C Task 1: teacher online day + session cockpit. RequireAccess
              keeps the route-gate pattern; teacherPrivacy default-allows this
              path and the service + RLS arbitrate the rows (same precedent as
              the /calendar route) — a teacher only ever sees their own
              sessions, scoped by teacher_id in onlineTeachingService. */}
          <Route path="teaching/online" element={<RequireAccess path="/teaching/online"><OnlineDayPage /></RequireAccess>} />
          <Route path="teaching/online/:sessionId" element={<RequireAccess path="/teaching/online"><OnlineSessionCockpitPage /></RequireAccess>} />
          {/* Phase 9G Task 1: centre operations dashboard — full page for
              money roles only (admin/director, principal, bursar; see
              ROUTE_ROLE_ALLOWLIST). Teachers keep /teaching/online. */}
          <Route path="online/centre" element={<RequireAccess path="/online/centre"><CentreOpsPage /></RequireAccess>} />
          <Route
            path="teaching/worksheets"
            element={
              <RequireAccess path="/teaching/worksheets"><WorksheetsPage /></RequireAccess>
            }
          />
          <Route path="teaching/quizzes" element={<Navigate to="/teaching/assignments?tab=online" replace />} />
          <Route
            path="teaching/quizzes/new"
            element={
              <RequireAccess path="/teaching/quizzes">
                <QuizEditorPage />
              </RequireAccess>
            }
          />
          <Route
            path="teaching/quizzes/:quizId/results"
            element={
              <RequireAccess path="/teaching/quizzes">
                <QuizResultsPage />
              </RequireAccess>
            }
          />
          <Route
            path="teaching/quizzes/:quizId/edit"
            element={
              <RequireAccess path="/teaching/quizzes">
                <QuizEditorPage />
              </RequireAccess>
            }
          />
          <Route path="teaching/resources" element={<ResourceLibraryPage />} />

          {/* Students & Learning Routes */}
          <Route path="students" element={<StudentDirectoryPage />} />
          {/* Static segment outranks :studentId in RRv7 ranking; declared
              first for clarity. Leadership-gated (admin/principal). */}
          <Route path="students/new" element={<RequireAccess path="/students/new"><AdmitStudentPage /></RequireAccess>} />
          <Route path="students/sign-ins" element={<RequireAccess path="/students"><FamilySignInsPage /></RequireAccess>} />
          <Route path="students/:studentId" element={<StudentDetailPage />} />
          {/* Reception admissions queue — top-level (reception workflow,
              not system admin). Leadership-gated like an admin route. */}
          <Route path="admissions" element={<RequireAccess path="/admissions"><AdmissionsQueuePage /></RequireAccess>} />
          <Route path="admissions/queue" element={<Navigate to="/admissions" replace />} />
          
          {/* Staff & Faculty Routes (Slice 1 Task 4) */}
          <Route path="staff" element={<RequireAccess path="/staff"><StaffDirectoryPage /></RequireAccess>} />
          <Route path="staff/new" element={<RequireAccess path="/staff/new"><HireStaffWizardPage /></RequireAccess>} />
          <Route path="staff/:id" element={<RequireAccess path="/staff"><StaffDetailPage /></RequireAccess>} />

          <Route path="students/attendance" element={<BulkAttendanceRegisterPage />} />

          {/* Academics & Schedule Routes */}
          {/* Phase 6 Curriculum Engine & Academic Planning */}
          <Route path="curriculum" element={<CurriculumExplorerPage />} />
          <Route path="curriculum/:frameworkCode" element={<CurriculumExplorerPage />} />
          <Route path="planning/schemes" element={<SchemesOfWorkPage />} />
          <Route path="planning/schemes/:schemeId" element={<SchemeDetailPage />} />
          <Route path="planning/policies" element={<RequireAccess path="/planning/policies"><TimetablePolicyPage /></RequireAccess>} />
          <Route path="planning/timetable/builder" element={<RequireAccess path="/planning/timetable/builder"><TimetableDraftPage initialView="allocation" /></RequireAccess>} />
          <Route path="planning/timetable/draft" element={<Navigate to="/planning/timetable/builder" replace />} />
          <Route path="activities" element={<ActivitiesPage />} />

          {/* Phase 9I Timetable Intelligence & Master Schedule */}
          {/* F3: canonical mount gated to teacher/admin/principal (same page
              component as the leadership-only builder; builder stays leadership-only). Teachers keep
              their operational schedule; parent/student/bursar fall back to landing. */}
          <Route path="timetable" element={<RequireAccess path="/timetable"><TimetableDraftPage initialView="schedule" /></RequireAccess>} />
          {/* Phase 8E Task 1: read-only audience-filtered view (RequireAccess
              keeps the route-gate pattern; teacherPrivacy default-allows this
              path and the service + RLS arbitrate the rows). */}
          <Route path="calendar" element={<RequireAccess path="/calendar"><SchoolCalendarPage /></RequireAccess>} />
          <Route
            path="classes"
            element={
              <RequireAccess path="/classes">
                <ClassesPage />
              </RequireAccess>
            }
          />
          <Route
            path="academics/classes"
            element={
              <RequireAccess path="/classes">
                <ClassesPage />
              </RequireAccess>
            }
          />
          <Route path="classes/:classId" element={<RequireAccess path="/classes"><ClassYearPage /></RequireAccess>} />
          <Route path="classes/:classId/streams/:streamId" element={<RequireAccess path="/classes"><StreamPage /></RequireAccess>} />

          {/* Finance Routes */}
          <Route path="expenses" element={<RequireAccess path="/expenses"><ExpensesPage /></RequireAccess>} />
          <Route path="finance/expenses" element={<RequireAccess path="/finance/expenses"><Navigate to="/expenses" replace /></RequireAccess>} />
          <Route path="payroll" element={<RequireAccess path="/payroll"><PayrollDashboardPage /></RequireAccess>} />
          <Route path="payroll/runs" element={<RequireAccess path="/payroll"><PayrollDashboardPage /></RequireAccess>} />
          <Route
            path="fees/import"
            element={
              <RequireAccess path="/fees/import">
              <ModulePlaceholder
                title="Payment Statement Import & Reconciliation"
                moduleName="Finance & Reconciliation"
                description="Statement import is a preview shell. Record payments from the student fee account today."
                scheduledPhase="Preview — not a full staff journey yet"
              />
              </RequireAccess>
            }
          />

          {/* Staff & HR Portal Submenu Routes (Native submenus, no OneHub tabs) */}
          <Route path="people/hr" element={<Navigate to="/people/hr/leave" replace />} />
          <Route path="people/hr/leave" element={<MyHRPage section="leave" />} />
          <Route path="people/hr/advances" element={<MyHRPage section="advances" />} />
          <Route path="people/hr/payslips" element={<MyHRPage section="payslips" />} />
          <Route
            path="people/hr/approvals"
            element={
              <RequireAccess path="/administration/hr/approvals">
                <HRApprovalsPage />
              </RequireAccess>
            }
          />

          {/* Parent & Student Portal Routes */}
          <Route
            path="parent/home"
            element={
              <RequireAccess path="/parent/home">
                <PhoneOr phone={<PhoneParentHome />} desktop={<ParentHomePage />} />
              </RequireAccess>
            }
          />
          {/* Phase 9D Task 1: student online home (sessions + work +
              feedback). RequireAccess student-only, mirroring /parent/home;
              teachers/admins fall back to their own dashboards. */}
          <Route
            path="student/home"
            element={
              <RequireAccess path="/student/home">
                <StudentOnlineHomePage />
              </RequireAccess>
            }
          />
          {/* "Start it with Amari": a child's quiz on the parent's phone. */}
          <Route
            path="parent/quiz/:studentId/:quizId"
            element={
              <RequireAccess path="/parent/home">
                <PhoneOr phone={<PhoneQuiz forChild />} desktop={<ParentChildQuizPage />} />
              </RequireAccess>
            }
          />
          {/* The pupil's home: what is due first. */}
          <Route
            path="student/today"
            element={
              <RequireAccess path="/student/home">
                <PhoneOr phone={<PhonePupilHome />} desktop={<PupilHomePage />} />
              </RequireAccess>
            }
          />
          {/* Phone app screens for families (also open centred on a computer). */}
          <Route path="parent/homework" element={<RequireAccess path="/parent/homework"><PhoneOr phone={<PhoneParentHomework />} /></RequireAccess>} />
          <Route path="parent/fees" element={<RequireAccess path="/parent/fees"><PhoneOr phone={<PhoneParentFees />} /></RequireAccess>} />
          <Route path="parent/attendance" element={<RequireAccess path="/parent/attendance"><PhoneOr phone={<PhoneParentAttendance />} /></RequireAccess>} />
          <Route path="student/marks" element={<RequireAccess path="/student/marks"><PhoneOr phone={<PhonePupilMarks />} /></RequireAccess>} />
          <Route path="me" element={<PhoneOr phone={<PhoneMePage />} />} />
          {/* P2A-1 deterministic quiz taker */}
          <Route
            path="student/quiz/:quizId"
            element={
              <RequireAccess path="/student/home">
                <PhoneOr phone={<PhoneQuiz />} desktop={<StudentQuizPage />} />
              </RequireAccess>
            }
          />
          {/* P2C-1 report cards: ?who=student@somacampus.ug */}
          <Route
            path="reports/learner"
            element={
              <RequireAccess path="/teacher/today">
                <ReportCardRoute canComment />
              </RequireAccess>
            }
          />
          <Route
            path="parent/reports"
            element={
              <RequireAccess path="/parent/home">
                <ReportCardRoute canComment={false} />
              </RequireAccess>
            }
          />
          {/* P2A-4 assessment pack + objective rollup */}
          <Route
            path="assessments/pack/:packId"
            element={
              <RequireAccess path="/student/home">
                <AssessmentPackRoute />
              </RequireAccess>
            }
          />
          {/* P2B-1 evidence-cited analytics: ?who=studentIdOrEmail */}
          <Route
            path="intelligence/learner"
            element={
              <RequireAccess path="/teacher/today">
                <LearnerAnalyticsRoute />
              </RequireAccess>
            }
          />
          {/* P2D community spaces (teacher-led default) */}
          <Route
            path="community/:communityId"
            element={
              <RequireAccess path="/teacher/today">
                <CommunityPage />
              </RequireAccess>
            }
          />
          {/* P3-A grading & aggregates */}
          <Route
            path="assessments/grading"
            element={
              <RequireAccess path="/teacher/today">
                <GradingScaleRoute />
              </RequireAccess>
            }
          />
          {/* P2-03 create/list exam sittings */}
          <Route
            path="assessments/exams"
            element={
              <RequireAccess path="/assessments/exams">
                <ExamSittingCreateRoute />
              </RequireAccess>
            }
          />
          {/* P3-B exam sitting mark entry */}
          <Route
            path="assessments/exams/:sittingId"
            element={
              <RequireAccess path="/teacher/today">
                <ExamSittingRoute />
              </RequireAccess>
            }
          />
          {/* P3-C issued term report (immutable) */}
          <Route
            path="reports/issued/:reportId"
            element={
              /* Cross-audit P1: families AND staff read issued snapshots
                 (RLS already allows is_school_staff_role). Gate path matches
                 ROUTE_ROLE_ALLOWLIST /reports/issued. */
              <RequireAccess path="/reports/issued">
                <IssuedReportRoute />
              </RequireAccess>
            }
          />
          {/* P3-D paper production (backend AI draft + teacher approve) */}
          <Route
            path="assessments/papers/new"
            element={
              <RequireAccess path="/teacher/today">
                <ExamPaperBuilderRoute />
              </RequireAccess>
            }
          />
          {/* P3-F results slip (official one-pager) */}
          <Route
            path="reports/slip/:reportId"
            element={
              /* Cross-audit P1: same multi-role gate as issued reports. */
              <RequireAccess path="/reports/slip">
                <ResultsSlipRoute />
              </RequireAccess>
            }
          />

          {/* Communication Routes */}
          <Route path="communication/announcements" element={<AnnouncementsPage />} />
          {/* Phase 8D messaging: parent-teacher threads; participation + RLS
              is the data arbiter, RequireAccess keeps the route-gate pattern
              consistent with the notifications route. */}
          <Route path="communication/messages" element={<RequireAccess path="/communication/messages"><MessagesPage /></RequireAccess>} />
          {/* Phase 8C notifications: self-scoped preferences, open to all
              authenticated roles (canAccessPath default-allows unlisted paths;
              RLS + service scoping is the data arbiter). The feed itself lives
              in the TopHeader bell dropdown — no feed route. */}
          <Route path="notifications/preferences" element={<RequireAccess path="/notifications/preferences"><NotificationPreferencesPage /></RequireAccess>} />

          {/* Administration Routes */}
          <Route
            path="admin/overview"
            element={
              <RequireAccess path="/admin/overview">
                <PhoneOr phone={<PhoneHeadToday />} desktop={<AdminOverviewPage />} onlyFor={['admin']} />
              </RequireAccess>
            }
          />
          <Route path="administration/hr" element={<MyHRPage />} />
          <Route
            path="administration/hr/approvals"
            element={
              <RequireAccess path="/administration/hr/approvals">
                <HRApprovalsPage />
              </RequireAccess>
            }
          />
          <Route path="administration/payroll" element={<RequireAccess path="/administration/payroll"><PayrollDashboardPage /></RequireAccess>} />
          <Route
            path="administration/inventory"
            element={
              <RequireAccess path="/administration/inventory">
                <InventoryPage />
              </RequireAccess>
            }
          />
          {/* Teacher supply-request surface (request-only): form + own
              requests. Manager console above stays admin/principal. */}
          <Route
            path="inventory/request"
            element={
              <RequireAccess path="/inventory/request">
                <InventoryRequestPage />
              </RequireAccess>
            }
          />
          <Route
            path="administration/audit"
            element={
              <RequireAccess path="/administration/audit">
              <ModulePlaceholder
                title="System Audit Trail"
                moduleName="Administration"
                description="Audit trail UI is still a preview shell. Server-side AI audit exists; full operational history is not browsable here yet."
                scheduledPhase="Preview — not a full staff journey yet"
              />
              </RequireAccess>
            }
          />

          {/* Fallback 404 handler */}
          <Route path="*" element={<RoleLanding />} />
        </Route>
        </>
));

export const App: React.FC = () => (
  <AuthProvider>
    <OpeningScreen />
    <RouterProvider router={appRouter} />
    <UpdatePrompt />
  </AuthProvider>
);
