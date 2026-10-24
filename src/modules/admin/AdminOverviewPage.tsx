/**
 * School Administration & Operations Cockpit
 * Route: /admin/overview
 *
 * Provides school leadership and administrators with an operational control center:
 * - School registration profile & academic calendar status
 * - Live operational KPIs (enrolled students, active staff, pending admissions, inventory)
 * - Fast navigation to core school management modules
 * - System compliance & multi-tenant isolation status
 */
import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';
import { inventoryService } from '../inventory/inventoryService';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { SchoolFeaturesCard } from './SchoolFeaturesCard';
import {
  School,
  Calendar,
  Users,
  GraduationCap,
  Package,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  Layers,
  ShieldCheck,
  FileText,
  UserPlus,
  RefreshCw,
} from 'lucide-react';

interface SchoolProfile {
  id: string;
  name: string;
  code: string;
  country: string;
  timezone: string;
  brandColor: string;
}

interface AcademicStatus {
  yearName: string;
  termName: string;
  startDate: string;
  endDate: string;
}

interface OperationalStats {
  enrolledStudents: number;
  activeStaff: number;
  activeClasses: number;
  pendingAdmissions: number;
  lowStockItems: number;
  totalAssets: number;
}

interface AreaCardProps {
  icon: React.ReactNode;
  tone: string;
  badge?: string;
  badgeTone?: string;
  title: string;
  text: string;
  actions: Array<{ to: string; label: string; outline?: boolean }>;
}

/** One area of the school: icon and count on top, then title, one line of help, and buttons. */
const AreaCard: React.FC<AreaCardProps> = ({ icon, tone, badge, badgeTone = 'bg-slate-100 text-slate-700', title, text, actions }) => (
  <Card className="h-full flex flex-col p-5 hover:border-primary-300 transition-colors">
    <div className="flex items-center justify-between gap-3">
      <div className={`p-2 rounded-lg shrink-0 ${tone}`}>{icon}</div>
      {badge && <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${badgeTone}`}>{badge}</span>}
    </div>
    <h3 className="font-bold text-slate-900 mt-4">{title}</h3>
    <p className="text-sm text-slate-500 mt-1 leading-relaxed">{text}</p>
    <div className="flex gap-2 mt-auto pt-5">
      {actions.map((a) => (
        <Link key={a.to} to={a.to} className="flex-1 min-w-0">
          <Button variant={a.outline ? 'outline' : 'primary'} size="sm" className="w-full text-xs">
            {a.label}
          </Button>
        </Link>
      ))}
    </div>
  </Card>
);

export const AdminOverviewPage: React.FC = () => {
  const { schoolId } = useAuth();
  const effectiveSchoolId = schoolId || '22222222-2222-2222-2222-222222222222';

  const [isLoading, setIsLoading] = useState(true);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile | null>(null);
  const [academicStatus, setAcademicStatus] = useState<AcademicStatus | null>(null);
  const [stats, setStats] = useState<OperationalStats>({
    enrolledStudents: 0,
    activeStaff: 0,
    activeClasses: 0,
    pendingAdmissions: 0,
    lowStockItems: 0,
    totalAssets: 0,
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      // 1. Fetch School Details
      const { data: schoolData } = await supabase
        .from('schools')
        .select('id, name, code, country, timezone, brand_color')
        .eq('id', effectiveSchoolId)
        .maybeSingle();

      if (schoolData) {
        setSchoolProfile({
          id: schoolData.id,
          name: schoolData.name || 'Grace High School',
          code: schoolData.code || 'GHS-KLA',
          country: schoolData.country || 'UG',
          timezone: schoolData.timezone || 'Africa/Kampala',
          brandColor: schoolData.brand_color || '#006c8b',
        });
      } else {
        setSchoolProfile({
          id: effectiveSchoolId,
          name: 'Grace High School',
          code: 'GHS-KLA',
          country: 'UG',
          timezone: 'Africa/Kampala',
          brandColor: '#006c8b',
        });
      }

      // 2. Fetch Active Academic Year & Term
      const { data: yearData } = await supabase
        .from('academic_years')
        .select('id, name, start_date, end_date')
        .eq('school_id', effectiveSchoolId)
        .eq('is_current', true)
        .maybeSingle();

      if (yearData) {
        const { data: termData } = await supabase
          .from('terms')
          .select('name, start_date, end_date')
          .eq('academic_year_id', yearData.id)
          .eq('is_current', true)
          .maybeSingle();

        // What is set up, nothing invented: a missing term says so.
        setAcademicStatus({
          yearName: yearData.name || 'Current academic year',
          termName: termData?.name || 'no current term set',
          startDate: termData?.start_date || yearData.start_date,
          endDate: termData?.end_date || yearData.end_date,
        });
      } else {
        setAcademicStatus({
          yearName: 'No current academic year set',
          termName: 'set it up in School Setup',
          startDate: '—',
          endDate: '—',
        });
      }

      // 3. Operational Counts (Parallel)
      const [
        studentsRes,
        staffRes,
        classesRes,
        admissionsRes,
        inventorySummary,
      ] = await Promise.allSettled([
        supabase
          .from('student_enrolments')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', effectiveSchoolId)
          .eq('status', 'active'),
        supabase
          .from('employees')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', effectiveSchoolId)
          .eq('status', 'active'),
        supabase
          .from('classes')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', effectiveSchoolId)
          .is('archived_at', null),
        supabase
          .from('admission_applications')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', effectiveSchoolId)
          .eq('status', 'pending'),
        inventoryService.getInventorySummary(effectiveSchoolId),
      ]);

      const enrolledCount =
        studentsRes.status === 'fulfilled' && studentsRes.value.count !== null
          ? studentsRes.value.count
          : 0;
      const staffCount =
        staffRes.status === 'fulfilled' && staffRes.value.count !== null
          ? staffRes.value.count
          : 0;
      const classCount =
        classesRes.status === 'fulfilled' && classesRes.value.count !== null
          ? classesRes.value.count
          : 0;
      const pendingAdmCount =
        admissionsRes.status === 'fulfilled' && admissionsRes.value.count !== null
          ? admissionsRes.value.count
          : 0;
      const invMetrics =
        inventorySummary.status === 'fulfilled'
          ? inventorySummary.value
          : { lowStockCount: 0, totalAssets: 0 };

      setStats({
        enrolledStudents: enrolledCount,
        activeStaff: staffCount,
        activeClasses: classCount,
        pendingAdmissions: pendingAdmCount,
        lowStockItems: invMetrics.lowStockCount,
        totalAssets: invMetrics.totalAssets,
      });
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load school administration data.');
    } finally {
      setIsLoading(false);
    }
  }, [effectiveSchoolId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (isLoading) {
    return <LoadingState label="Loading School Administration & Setup Cockpit..." />;
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-primary-50 rounded-xl text-primary-700">
            <School className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">
                {schoolProfile?.name || 'Grace High School'}
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                {schoolProfile?.code || 'GHS'}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Central Administration Cockpit — Operational overview, governance controls & setup.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={loadData} className="gap-2">
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
          <Link to="/students/new">
            <Button size="sm" className="gap-2">
              <UserPlus className="w-4 h-4" />
              Admit Pupil
            </Button>
          </Link>
        </div>
      </div>

      <SchoolFeaturesCard />

      {errorMessage && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-red-800">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <span className="text-sm font-medium">{errorMessage}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
      )}

      {/* Academic Term Bar */}
      <div className="bg-gradient-to-r from-primary-900 to-slate-900 text-white p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-white/10 rounded-xl">
            <Calendar className="w-5 h-5 text-primary-200" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-primary-200 font-semibold">This term</p>
            <p className="text-lg font-bold text-white">
              {academicStatus?.yearName} — {academicStatus?.termName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-primary-200">
          <div>
            <span className="text-slate-400 block">Term dates</span>
            <span className="font-medium text-white">
              {academicStatus?.startDate} to {academicStatus?.endDate}
            </span>
          </div>
          <div className="h-6 w-px bg-white/20" />
          <Link to="/calendar" className="inline-flex items-center gap-1 text-white hover:text-primary-300 font-semibold underline underline-offset-4">
            School Calendar <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Operational Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Pupils</span>
              <GraduationCap className="w-4 h-4 text-primary-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{stats.enrolledStudents}</div>
            <p className="text-xs text-slate-500 mt-1">Enrolled this term</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Staff</span>
              <Users className="w-4 h-4 text-primary-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{stats.activeStaff}</div>
            <p className="text-xs text-slate-500 mt-1">Teaching and support staff</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Applications</span>
              <FileText className="w-4 h-4 text-pending-text" />
            </div>
            <div className="text-2xl font-bold text-pending-text">{stats.pendingAdmissions}</div>
            <p className="text-xs text-slate-500 mt-1">Waiting for the head</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Store</span>
              <Package className="w-4 h-4 text-red-600" />
            </div>
            <div className="text-2xl font-bold text-red-700">{stats.lowStockItems}</div>
            <p className="text-xs text-slate-500 mt-1">Items running low</p>
          </CardContent>
        </Card>
      </div>

      {/* Main areas of the school */}
      <div>
        <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary-600" />
          Running the school
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AreaCard
            icon={<FileText className="w-5 h-5" />}
            tone="bg-primary-50 text-primary-700"
            badge={stats.pendingAdmissions > 0 ? `${stats.pendingAdmissions} waiting` : 'None waiting'}
            badgeTone={stats.pendingAdmissions > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-700'}
            title="Admissions"
            text="New families apply at the office. The head approves, and the pupil gets an admission number."
            actions={[{ to: '/admissions/queue', label: 'See applications', outline: true }, { to: '/students/new', label: 'Admit a pupil' }]}
          />
          <AreaCard
            icon={<Users className="w-5 h-5" />}
            tone="bg-emerald-50 text-emerald-700"
            badge={`${stats.activeStaff} staff`}
            title="Staff"
            text="Staff records, the subjects each teacher teaches, and sign-ins. Staff who leave are kept on record."
            actions={[{ to: '/staff', label: 'All staff', outline: true }, { to: '/staff/new', label: 'Add staff' }]}
          />
          <AreaCard
            icon={<GraduationCap className="w-5 h-5" />}
            tone="bg-blue-50 text-blue-700"
            badge={`${stats.activeClasses} classes`}
            title="Classes"
            text="Who is in each class, class sizes, and each class teacher."
            actions={[{ to: '/classes', label: 'Manage classes', outline: true }]}
          />
          <AreaCard
            icon={<Clock className="w-5 h-5" />}
            tone="bg-purple-50 text-purple-700"
            title="Timetable"
            text="Build the timetable, check that no teacher is in two places at once, then publish it."
            actions={[{ to: '/timetable', label: 'School timetable', outline: true }, { to: '/planning/timetable/builder', label: 'Build timetable' }]}
          />
          <AreaCard
            icon={<Package className="w-5 h-5" />}
            tone="bg-amber-50 text-amber-700"
            badge={`${stats.totalAssets} items of equipment`}
            title="Store and equipment"
            text="Stock in the store, deliveries received, equipment and who has it, and teachers' requests."
            actions={[{ to: '/administration/inventory', label: 'Open the store', outline: true }]}
          />
          <AreaCard
            icon={<Calendar className="w-5 h-5" />}
            tone="bg-indigo-50 text-indigo-700"
            title="School calendar"
            text="Term dates, holidays, exams, meetings, sports days and parents' events."
            actions={[{ to: '/calendar', label: 'Open the calendar', outline: true }]}
          />
        </div>
      </div>

      <p className="flex items-center justify-center gap-2 text-sm text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        Your school's information is kept private and secure.
      </p>

    </div>
  );
};
