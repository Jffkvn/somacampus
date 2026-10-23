import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { studentService, StudentDirectoryRow } from './studentService';
import { useAuth } from '../../lib/authContext';
import { classesService } from '../classes/classesService';
import { Card, CardContent } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusPill } from '../../components/ui/StatusPill';
import { Users, Search, ArrowRight, UserPlus, Filter } from 'lucide-react';

const PILOT_SCHOOL_ID = '22222222-2222-2222-2222-222222222222';

export const StudentDirectoryPage: React.FC = () => {
  const { role, schoolId, user } = useAuth();
  const [scopeError, setScopeError] = useState<string | null>(null);
  const activeSchoolId = schoolId || PILOT_SCHOOL_ID;

  const [rows, setRows] = useState<StudentDirectoryRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');

  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);
        setScopeError(null);
        if (role === 'teacher') {
          // Teachers see the pupils they teach or look after, not the whole school.
          if (!user?.id) throw new Error('Sign in again to see your pupils.');
          const [all, mine] = await Promise.all([
            studentService.getStudentDirectory(activeSchoolId),
            classesService.getMyTeachingGroups(activeSchoolId, user.id),
          ]);
          const groups = new Set([...mine.classTeacherOf, ...mine.teaches]);
          const wholeClass = new Set([...groups].filter((k) => k.endsWith(':')).map((k) => k.slice(0, -1)));
          setRows(all.filter((r) => r.classId && (wholeClass.has(r.classId) || groups.has(`${r.classId}:${r.streamId ?? ''}`))));
        } else {
          setRows(await studentService.getStudentDirectory(activeSchoolId));
        }
      } catch (err) {
        console.error('Failed to load student directory', err);
        setRows([]);
        setScopeError(err instanceof Error ? err.message : 'Your pupils could not be loaded.');
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [activeSchoolId, role, user?.id]);

  // Extract unique class names for quick filtering
  const classOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.className && r.className !== '—') {
        set.add(r.className);
      }
    });
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const matchesSearch =
        !q ||
        r.fullName.toLowerCase().includes(q) ||
        r.admissionNumber.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q);

      const matchesClass = selectedClass === 'all' || r.className === selectedClass;

      return matchesSearch && matchesClass;
    });
  }, [rows, search, selectedClass]);

  const canAdmit = role === 'admin' || role === 'principal';

  if (isLoading) {
    return <LoadingState label="Loading student directory..." />;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {scopeError && <p role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">{scopeError}</p>}
      <PageHeader
        eyebrow="Students & Learners"
        title={role === 'teacher' ? 'My pupils' : 'Student Directory'}
        description={role === 'teacher' ? 'Pupils in the classes you teach or look after' : 'Enrolled learners, class assignments, and student dossiers'}
        chips={<StatusPill status="info" label={`${filtered.length} learners`} />}
        actions={
          canAdmit ? (
            <Link
              to="/students/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-primary hover:bg-primary-hover rounded-xl shadow-sm transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Admit Student</span>
            </Link>
          ) : undefined
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, admission number, or class..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50"
          />
        </div>

        {classOptions.length > 0 && (
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="px-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 text-slate-700"
            >
              <option value="all">All Classes ({rows.length})</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Directory List */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No students found</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {rows.length === 0
              ? 'No active enrolments are visible for this school right now.'
              : 'No students match your filter or search query. Try resetting filters.'}
          </p>
          {canAdmit && (
            <div className="pt-2">
              <Link
                to="/students/new"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-primary hover:text-primary-hover bg-surface-tint border border-primary/20 rounded-xl"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Admit your first student</span>
              </Link>
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <Link
                  key={s.studentId}
                  to={`/students/${s.studentId}`}
                  className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-surface-tint/30 transition-colors group"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-surface-tint border border-primary/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <span className="text-sm font-bold text-primary">
                        {s.fullName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate group-hover:text-primary transition-colors">
                          {s.fullName}
                        </p>
                        {s.status && s.status !== 'active' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600 uppercase">
                            {s.status}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                        <span className="font-mono text-slate-600 font-medium">{s.admissionNumber}</span>
                        <span>•</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold text-slate-700">
                          {s.className}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline">
                      View Dossier
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
