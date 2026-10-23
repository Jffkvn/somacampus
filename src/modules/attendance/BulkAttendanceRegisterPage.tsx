import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Save,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import { classesService, type ClassDetailData, type ClassSummary, type EnrolledStudentRosterItem } from '../classes/classesService';
import { teacherService } from '../teacher/teacherService';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { SlideToConfirm } from '../../components/ui/SlideToConfirm';
import { useToast } from '../../components/ui/Toast';


interface AttendanceDraftEntry {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  streamId: string | null;
  streamName: string | null;
  status: 'present' | 'absent' | 'late' | 'excused';
  remarks: string;
}

export const BulkAttendanceRegisterPage: React.FC = () => {
  const { classId: paramClassId } = useParams<{ classId: string }>();
  const { schoolId, role, user } = useAuth();
  const toast = useToast();
  // A teacher takes the register only for the streams they are class teacher of; the principal and
  // office can take any (for example when a class teacher is away). null = no limit.
  const [myStreams, setMyStreams] = useState<Set<string> | null>(null);
  // No pilot-school fallback: missing school identity blocks the register.
  const effectiveSchoolId: string | null = schoolId;

  const [availableClasses, setAvailableClasses] = useState<ClassSummary[]>([]);
  const [activeClassId, setActiveClassId] = useState<string>(paramClassId || '');
  const [classDetail, setClassDetail] = useState<ClassDetailData | null>(null);
  const [searchParams] = useSearchParams();
  const [selectedStreamId, setSelectedStreamId] = useState<string>(searchParams.get('stream') || 'all');
  const [attendanceDate, setAttendanceDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [draftEntries, setDraftEntries] = useState<AttendanceDraftEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);

  useEffect(() => {
    if (!effectiveSchoolId) {
      setMyEmployeeId(null);
      return;
    }
    let cancelled = false;
    resolveMyEmployeeId(effectiveSchoolId)
      .then((id) => {
        if (!cancelled) setMyEmployeeId(id);
      })
      .catch(() => {
        if (!cancelled) setMyEmployeeId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveSchoolId]);

  useEffect(() => {
    async function loadClasses() {
      if (!effectiveSchoolId) {
        setLoadError('Sign in with a school account before taking attendance.');
        return;
      }
      try {
        let clsList = await classesService.listClasses(effectiveSchoolId);
        if (role === 'teacher') {
          if (!user?.id) throw new Error('Sign in again to take the register.');
          const mine = await classesService.getMyTeachingGroups(effectiveSchoolId, user.id);
          const allowed = mine.classTeacherOf;
          clsList = clsList.filter((c) => [...allowed].some((k) => k.startsWith(`${c.id}:`)));
          setMyStreams(allowed);
          if (clsList.length === 0) {
            setLoadError('You are not class teacher of a class, so there is no register for you to take. The principal or the office can take any register.');
          }
          const first = [...allowed].find((k) => clsList.some((c) => k.startsWith(`${c.id}:`)));
          const firstStream = first?.split(':')[1];
          if (firstStream && !searchParams.get('stream')) setSelectedStreamId(firstStream);
        } else {
          setMyStreams(null);
        }
        setAvailableClasses(clsList);
        if ((!paramClassId || !clsList.some((c) => c.id === paramClassId)) && clsList.length > 0) {
          setActiveClassId(clsList[0].id);
        }
      } catch (err) {
        console.error('Failed to load class list for attendance', err);
        setLoadError(err instanceof Error ? err.message : 'Your classes could not be loaded.');
      }
    }
    loadClasses();
  }, [effectiveSchoolId, paramClassId, role, user?.id]);

  const loadData = useCallback(async () => {
    const targetClassId = activeClassId || paramClassId;
    if (!targetClassId) return;
    try {
      setIsLoading(true);
      setLoadError(null);
      if (!effectiveSchoolId) {
        setLoadError('Sign in with a school account before taking attendance.');
        return;
      }
      const detail = await classesService.getClassDetails(targetClassId, effectiveSchoolId, attendanceDate);
      setClassDetail(detail);

      // Initialize draft entries from roster
      const entries: AttendanceDraftEntry[] = detail.roster.map((r: EnrolledStudentRosterItem) => ({
        studentId: r.studentId,
        admissionNumber: r.admissionNumber,
        fullName: r.fullName,
        streamId: r.streamId,
        streamName: r.streamName,
        status: r.todayAttendanceStatus !== 'not_taken' ? r.todayAttendanceStatus : 'present',
        remarks: r.attendanceRemarks || '',
      }));
      setDraftEntries(entries);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load class roster for attendance.');
    } finally {
      setIsLoading(false);
    }
  }, [activeClassId, paramClassId, effectiveSchoolId, attendanceDate]);

  useEffect(() => {
    if (activeClassId || paramClassId) {
      loadData();
    }
  }, [activeClassId, paramClassId, attendanceDate, loadData]);

  const activeRoster = useMemo(() => {
    if (selectedStreamId === 'all') return draftEntries;
    return draftEntries.filter((e) => e.streamId === selectedStreamId);
  }, [draftEntries, selectedStreamId]);

  const stats = useMemo(() => {
    const total = activeRoster.length;
    const present = activeRoster.filter((e) => e.status === 'present').length;
    const absent = activeRoster.filter((e) => e.status === 'absent').length;
    const late = activeRoster.filter((e) => e.status === 'late').length;
    const excused = activeRoster.filter((e) => e.status === 'excused').length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, late, excused, rate };
  }, [activeRoster]);

  const handleMarkAllPresent = () => {
    setDraftEntries((prev) =>
      prev.map((e) => {
        if (selectedStreamId !== 'all' && e.streamId !== selectedStreamId) return e;
        return { ...e, status: 'present', remarks: '' };
      })
    );
  };

  const handleStatusChange = (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => {
    setDraftEntries((prev) =>
      prev.map((e) => (e.studentId === studentId ? { ...e, status } : e))
    );
  };

  const handleRemarksChange = (studentId: string, remarks: string) => {
    setDraftEntries((prev) =>
      prev.map((e) => (e.studentId === studentId ? { ...e, remarks } : e))
    );
  };

  const handleSubmit = async () => {
    const targetClassId = activeClassId || paramClassId;
    if (!targetClassId || !classDetail) return;
    setIsSubmitting(true);
    setSaveSuccess(null);
    try {
      const recordsToSubmit = activeRoster.map((e) => ({
        studentId: e.studentId,
        status: e.status,
        remarks: e.remarks.trim() || undefined,
      }));

      const teacherId = classDetail.classTeacher?.teacherId || myEmployeeId || '99999999-9999-9999-9999-999999999991';
      const recorderId = myEmployeeId || teacherId;

      await teacherService.recordDailyAttendance({
        schoolId: effectiveSchoolId ?? (() => { throw new Error('School identity required'); })(),
        classId: targetClassId,
        streamId: selectedStreamId !== 'all' ? selectedStreamId : undefined,
        date: attendanceDate,
        classTeacherId: teacherId,
        recordedByTeacherId: recorderId,
        records: recordsToSubmit,
      });

      setSaveSuccess(`Daily register successfully recorded for ${recordsToSubmit.length} students.`);
      toast.success(
        'Register submitted',
        `${recordsToSubmit.length} pupils recorded for ${attendanceDate}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record daily attendance.';
      setLoadError(msg);
      toast.error('Register not saved', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <LoadingState variant="table" rows={6} label="Loading morning attendance roster..." />;
  }

  if (!classDetail) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-slate-500">Class not found.</p>
        <Link to="/classes">
          <Button variant="secondary" size="sm">Back to Classes</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-in fade-in duration-300">
      {/* Back link & Top bar */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/classes"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Classes & Streams
        </Link>
        <div className="flex items-center gap-2">
          <label htmlFor="register-date" className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Date:
          </label>
          <input
            id="register-date"
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="px-3 py-1 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
          />
        </div>
      </div>

      {/* Main Header Card */}
      <Card className="bg-gradient-to-br from-white to-slate-50/50">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Morning Register</p>
              <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5 truncate">
                {classDetail.name} Daily Attendance
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                One register taken each morning at class/stream level. Longitudinal pupil records update immediately.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleMarkAllPresent}
                leftIcon={<Zap className="w-4 h-4 text-amber-500" />}
              >
                Mark All Present
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSubmit}
                isLoading={isSubmitting}
                leftIcon={<Save className="w-4 h-4" />}
              >
                Save Register
              </Button>
            </div>
          </div>

          {/* Class & Stream Selector */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
            {availableClasses.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Class:</span>
                <select
                  value={activeClassId}
                  onChange={(e) => {
                    setActiveClassId(e.target.value);
                    {
                      const own = myStreams ? [...myStreams].find((k) => k.startsWith(`${e.target.value}:`)) : null;
                      setSelectedStreamId(own && own.split(':')[1] ? own.split(':')[1] : 'all');
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xs focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {availableClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {classDetail.streams.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="text-xs font-semibold text-slate-400 shrink-0">Stream:</span>
                {(!myStreams || myStreams.has(`${classDetail.id}:`)) && <button
                  onClick={() => setSelectedStreamId('all')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors shrink-0 ${
                    selectedStreamId === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Streams ({draftEntries.length})
                </button>}
                {classDetail.streams.filter((s) => !myStreams || myStreams.has(`${classDetail.id}:${s.id}`)).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedStreamId(s.id)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors shrink-0 ${
                      selectedStreamId === s.id
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {s.name} ({draftEntries.filter((e) => e.streamId === s.id).length})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Attendance Stats Counter */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100 text-center">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <p className="text-xs text-slate-400">Total Enrolled</p>
              <p className="text-lg font-extrabold text-slate-800">{stats.total}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <p className="text-xs text-emerald-700 font-semibold">Present</p>
              <p className="text-lg font-extrabold text-emerald-700">{stats.present}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-red-50/70 border border-red-100">
              <p className="text-xs text-red-700 font-semibold">Absent</p>
              <p className="text-lg font-extrabold text-red-700">{stats.absent}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
              <p className="text-xs text-amber-700 font-semibold">Late / Excused</p>
              <p className="text-lg font-extrabold text-amber-700">{stats.late + stats.excused}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-tint border border-line-decorative col-span-2 sm:col-span-1">
              <p className="text-xs text-primary font-semibold">Rate</p>
              <p className="text-lg font-extrabold text-primary">{stats.rate}%</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {saveSuccess && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {loadError && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Student Attendance Roster List */}
      <Card>
        <CardHeader>
          <CardTitle>Pupil Register</CardTitle>
          <CardDescription>
            Tapping a status chip marks the student. Add remarks for absences or late arrivals.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-slate-100">
            {activeRoster.map((pupil, index) => (
              <div
                key={pupil.studentId}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
              >
                {/* Pupil Info */}
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono font-semibold text-slate-400 w-6 text-right shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{pupil.fullName}</p>
                    <p className="text-xs text-slate-400">
                      {pupil.admissionNumber} {pupil.streamName ? `• ${pupil.streamName}` : ''}
                    </p>
                  </div>
                </div>

                {/* Status Toggle Buttons & Remarks */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => handleStatusChange(pupil.studentId, 'present')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        pupil.status === 'present'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(pupil.studentId, 'absent')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        pupil.status === 'absent'
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Absent
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(pupil.studentId, 'late')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        pupil.status === 'late'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Late
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(pupil.studentId, 'excused')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        pupil.status === 'excused'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Excused
                    </button>
                  </div>

                  {pupil.status !== 'present' && (
                    <input
                      type="text"
                      placeholder="Reason / remarks..."
                      value={pupil.remarks}
                      onChange={(e) => handleRemarksChange(pupil.studentId, e.target.value)}
                      className="px-3 py-1 text-xs rounded-xl border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 w-full sm:w-44 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sticky Floating Tally & Action Bar */}
      <div className="sticky bottom-4 z-30 p-3.5 bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 animate-in slide-in-from-bottom-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-700 mr-1">Tally:</span>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold text-slate-700">
            Total {stats.total}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-emerald-100/80 font-bold text-emerald-800">
            ✓ Present {stats.present}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-red-100/80 font-bold text-red-800">
            ✕ Absent {stats.absent}
          </span>
          {(stats.late > 0 || stats.excused > 0) && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100/80 font-bold text-amber-800">
              ⏱ Late/Excused {stats.late + stats.excused}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-surface-tint font-bold text-primary">
            {stats.rate}% Rate
          </span>
        </div>

        <SlideToConfirm
          label="Submit Morning Register"
          isLoading={isSubmitting}
          onConfirm={handleSubmit}
          className="w-full sm:w-auto min-w-[12rem]"
        />
      </div>
    </div>
  );
};
