import { resolveMyStaffIdentity } from '../auth/staffIdentity';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { teacherService } from './teacherService';
import type { TeacherTodayViewModel, ClassResponsibility, TimetableEntry } from '../../types/domain';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { loadTeacherHomework } from './teacherPrefetch';
import type { TeacherLearningCockpit } from '../learning/learningCockpitDomain';
import { TeacherMarkingCockpitPanels } from '../learning/TeacherMarkingCockpit';
import { UnrecordedLessonsCard } from './UnrecordedLessonsCard';
import { HandInSummaryCard } from './HandInSummaryCard';
import { QuizFollowUpsTodo } from './QuizFollowUpsTodo';
import { Clock, CheckCircle2, BookOpen, MapPin, ClipboardCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { greetFirstName, toLocalYYYYMMDD } from './scheduleUtils';
import { InstallCard } from '@phone/index';

interface StudentRosterItem {
  id: string;
  name: string;
  admissionNumber: string;
  status: 'present' | 'absent' | 'late' | 'excused';
}

export const TeacherTodayPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, schoolId } = useAuth();
  const school = useSchoolIdentity();
  const [followUpKey, setFollowUpKey] = useState(0);
  const [data, setData] = useState<TeacherTodayViewModel | null>(null);
  const [learning, setLearning] = useState<TeacherLearningCockpit | null>(null);
  const [learningError, setLearningError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isClockingIn, setIsClockingIn] = useState(false);
  const [clockError, setClockError] = useState<string | null>(null);
  const [attendanceModalClass, setAttendanceModalClass] = useState<ClassResponsibility | null>(null);
  const [roster, setRoster] = useState<StudentRosterItem[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [isSubmittingAttendance, setIsSubmittingAttendance] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const pageSequence = useRef(0);
  const rosterSequence = useRef(0);
  const originalStatuses = useRef(new Map<string, StudentRosterItem['status']>());
  const loadedFor = useRef<{ schoolId: string; email: string } | null>(null);
  const registerFor = useRef<{ schoolId: string; classId: string; streamId?: string; date: string } | null>(null);

  const loadData = useCallback(async () => {
    const sequence = ++pageSequence.current;
    ++rosterSequence.current;
    registerFor.current = null;
    loadedFor.current = null;
    setData(null); setLearning(null); setLearningError(null); setLoadError(null);
    setAttendanceModalClass(null); setRoster([]); setIsSubmittingAttendance(false); setIsLoading(true);
    if (!user?.email || !schoolId) {
      setLoadError('No school selected. Sign in again or contact the school office.');
      setIsLoading(false);
      return;
    }
    try {
      const staff = await resolveMyStaffIdentity(schoolId, user.id);
      if (!staff) throw new Error('No staff record is linked to this account. Ask the school office to check it.');
      if (sequence !== pageSequence.current) return;
      const date = toLocalYYYYMMDD();
      // Summaries do not wait for attendance or roster counts to finish.
      void loadTeacherHomework(staff.id, schoolId, date)
        .then(value => { if (sequence === pageSequence.current) setLearning(value); })
        .catch(err => { if (sequence === pageSequence.current) setLearningError(err instanceof Error ? err.message : 'Homework summaries could not be loaded.'); });
      const result = await teacherService.getTeacherToday(staff.id, date, schoolId, staff);
      if (sequence !== pageSequence.current) return;
      loadedFor.current = { schoolId, email: user.email };
      setData(result);
    } catch (err) {
      if (sequence === pageSequence.current) setLoadError(err instanceof Error ? err.message : 'Your teaching day could not be loaded.');
    } finally {
      if (sequence === pageSequence.current) setIsLoading(false);
    }
  }, [user?.id, user?.email, schoolId]);

  useEffect(() => {
    void loadData();
    return () => { ++pageSequence.current; ++rosterSequence.current; };
  }, [loadData]);

  const hasCurrentIdentity = () => Boolean(schoolId && user?.email && loadedFor.current?.schoolId === schoolId && loadedFor.current.email === user.email);
  const openLesson = (entry: TimetableEntry) => navigate(`/teaching/classes/${entry.classId}/lessons/${entry.id}`);

  const handleClockIn = async () => {
    if (!data || !hasCurrentIdentity()) return;
    setIsClockingIn(true); setClockError(null);
    try {
      const result = await teacherService.clockIn(data.teacherId);
      if (!hasCurrentIdentity()) return;
      setData(prev => prev ? { ...prev, clockInStatus: { isClockedIn: result.isClockedIn, clockedInAt: result.clockedInAt, verificationMethod: result.verificationMethod, locationVerified: result.verificationMethod === 'verified_gps' } } : null);
    } catch (err) {
      setClockError(err instanceof Error ? err.message : 'Clock-in could not be saved. Please try again.');
    } finally { setIsClockingIn(false); }
  };

  const handleOpenAttendanceModal = async (responsibility: ClassResponsibility) => {
    if (isSubmittingAttendance) return;
    const sequence = ++rosterSequence.current;
    registerFor.current = null;
    originalStatuses.current.clear();
    setAttendanceModalClass(responsibility); setRoster([]); setRosterError(null); setSaveError(null); setCorrectionReason(''); setRosterLoading(true);
    if (!data || !schoolId || !hasCurrentIdentity() || !responsibility.isCurrentUserClassTeacher) {
      setRosterError('The school or class assignment is unavailable. Reload your teaching day.'); setRosterLoading(false); return;
    }
    try {
      const pupils = await teacherService.getClassStudents(responsibility.classId, responsibility.streamId, data.date, schoolId);
      if (sequence !== rosterSequence.current || !hasCurrentIdentity()) return;
      setRoster(pupils);
      if (pupils.length === 0) { setRosterError('No pupils are enrolled in this class for the selected date. Ask the school office to check the roster.'); return; }
      originalStatuses.current = new Map(pupils.map(p => [p.id, p.status]));
      registerFor.current = { schoolId, classId: responsibility.classId, streamId: responsibility.streamId, date: data.date };
    } catch (err) {
      if (sequence === rosterSequence.current) setRosterError(err instanceof Error ? err.message : 'The class register could not be loaded. Please retry.');
    } finally { if (sequence === rosterSequence.current) setRosterLoading(false); }
  };

  const closeRegister = useCallback(() => { if (isSubmittingAttendance) return; ++rosterSequence.current; registerFor.current = null; setAttendanceModalClass(null); setRoster([]); }, [isSubmittingAttendance]);
  const changedPupils = roster.filter(p => originalStatuses.current.get(p.id) !== p.status);
  const handleSaveDailyAttendance = async () => {
    const context = registerFor.current;
    if (!data || !attendanceModalClass || !hasCurrentIdentity() || rosterLoading || rosterError || roster.length === 0 || !context || context.schoolId !== schoolId || context.classId !== attendanceModalClass.classId || context.streamId !== attendanceModalClass.streamId || context.date !== data.date) return;
    const isCorrection = Boolean(attendanceModalClass.todayDailyAttendance?.isRecorded);
    if (isCorrection && changedPupils.length > 0 && !correctionReason.trim()) { setSaveError('Add a reason for the attendance changes before saving.'); return; }
    const pageSeq = pageSequence.current;
    const rosterSeq = rosterSequence.current;
    const stillCurrent = () => pageSeq === pageSequence.current && rosterSeq === rosterSequence.current && registerFor.current === context && hasCurrentIdentity();
    setIsSubmittingAttendance(true); setSaveError(null);
    try {
      const result = await teacherService.recordDailyAttendance({ schoolId: context.schoolId, classId: context.classId, streamId: context.streamId, date: context.date, classTeacherId: attendanceModalClass.classTeacherId, recordedByTeacherId: data.teacherId, records: roster.map(p => ({ studentId: p.id, status: p.status, correctionReason: isCorrection && originalStatuses.current.get(p.id) !== p.status ? correctionReason.trim() : undefined })) });
      if (!stillCurrent()) return;
      setData(prev => prev ? { ...prev, classResponsibilities: prev.classResponsibilities.map(c => c.classId === context.classId && c.streamId === context.streamId ? { ...c, todayDailyAttendance: { sessionId: result.id, isRecorded: true, recordedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), recordedByTeacherId: prev.teacherId, recordedByTeacherName: prev.teacherName, isRecordedByClassTeacher: prev.teacherId === c.classTeacherId, totalStudents: result.totalStudents, presentCount: result.presentCount, absentCount: result.absentCount, lateCount: result.lateCount, excusedCount: result.excusedCount } } : c) } : null);
      ++rosterSequence.current; registerFor.current = null; setAttendanceModalClass(null); setRoster([]);
      setIsSubmittingAttendance(false);
    } catch (err) { if (stillCurrent()) setSaveError(err instanceof Error ? err.message : 'Attendance could not be saved. Your changes remain here; please retry.'); }
    finally { if (stillCurrent()) setIsSubmittingAttendance(false); }
  };

  if (isLoading) return <LoadingState label="Loading your teaching day…" />;
  if (!data) return <Card><CardContent className="p-6 space-y-3"><h1 className="text-xl font-bold text-ink">Your teaching day is unavailable</h1><p role="alert" className="text-sm text-critical-text">{loadError ?? 'Sign in to your staff account to continue.'}</p><Button onClick={loadData}>Try again</Button></CardContent></Card>;

  const now = new Date();
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isToday = data.date === toLocalYYYYMMDD(now);
  const completed = new Set(data.completedLessonIds);
  const pastUnrecorded = data.schedule.filter(e => isToday && e.endTime <= nowTime && !completed.has(e.id));
  const responsibilities = data.classResponsibilities.filter(c => c.isCurrentUserClassTeacher);
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const schoolName = school.status === 'verified' && school.schoolId === schoolId ? school.name : school.status === 'loading' ? 'Loading school name…' : 'School name unavailable';
  const canSaveRegister = !rosterLoading && !rosterError && roster.length > 0 && Boolean(registerFor.current) && hasCurrentIdentity();

  return <div className="space-y-6 max-w-6xl mx-auto">
    <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold text-ink">{greeting}, {greetFirstName(data.teacherName)}</h1>
        <p className="text-base text-slate-600 mt-1.5">{data.dayLabel} · <span className="font-bold text-ink">{data.schedule.length ? `${data.schedule.length} ${data.schedule.length === 1 ? 'Lesson' : 'Lessons'} today` : 'No lessons today'}</span> · <span>{schoolName}</span></p>
      </div>
      <div className="space-y-2">{data.clockInStatus.isClockedIn ? <div className="rounded-xl border border-success/20 bg-success-tint px-4 py-3 text-sm text-success-text flex items-center gap-2"><CheckCircle2 className="w-5 h-5" /><span>Clocked in{data.clockInStatus.clockedInAt ? ` at ${data.clockInStatus.clockedInAt}` : ''}{data.clockInStatus.verificationMethod === 'flagged' ? ' · Office review pending' : ''}</span></div> : <Button variant="primary" isLoading={isClockingIn} onClick={handleClockIn} leftIcon={<Clock className="w-4 h-4" />} className="min-h-11">Clock in</Button>}{clockError && <p role="alert" className="text-sm text-critical-text max-w-sm">{clockError}</p>}</div>
    </header>
    <InstallCard />
    {schoolId && <HandInSummaryCard schoolId={schoolId} teacherId={data.teacherId} onClosed={() => setFollowUpKey((k) => k + 1)} />}

    <div className="flex flex-wrap gap-6">
      <section aria-labelledby="todays-lessons" className="flex-[1_1_420px] min-w-0 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h2 id="todays-lessons" className="text-xl font-extrabold text-ink flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary" aria-hidden="true" />Today’s lessons</h2>
          <button type="button" className="text-sm font-bold text-primary min-h-11" onClick={() => navigate('/teacher/week')}>My week</button>
        </div>
        {data.schedule.length === 0 ? (
          <p className="text-base text-slate-600 py-2">No lessons today. If you expected one, ask the school office to check your published timetable.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.schedule.map(entry => {
              const recorded = completed.has(entry.id);
              const past = isToday && entry.endTime <= nowTime;
              const now = isToday && entry.startTime <= nowTime && entry.endTime > nowTime;
              return (
                <li key={entry.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 ${now ? 'bg-surface-tint -mx-3 px-3 rounded-xl' : ''}`}>
                  <span className={`w-14 font-bold ${now ? 'text-primary' : 'text-slate-600'}`}>{entry.startTime}</span>
                  <span className="flex-1 min-w-0 font-bold text-ink">
                    {entry.className} · {entry.subjectName}{now && <span className="font-semibold text-primary"> · now</span>}
                    {entry.roomName && <span className="block text-sm font-normal text-slate-600 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{entry.roomName}</span>}
                  </span>
                  {recorded ? (
                    <span className="text-sm font-bold text-success-text">Recorded</span>
                  ) : past || now ? (
                    <button type="button" className="text-sm font-bold text-primary min-h-11" onClick={() => openLesson(entry)}>Record lesson</button>
                  ) : (
                    <button type="button" className="text-sm font-semibold text-slate-600 min-h-11" onClick={() => openLesson(entry)}>Later</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="to-do" className="flex-[1_1_320px] min-w-0 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
        <h2 id="to-do" className="text-xl font-extrabold text-ink flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-primary" aria-hidden="true" />To do</h2>
        {responsibilities.map(c => {
          const taken = Boolean(c.todayDailyAttendance?.isRecorded);
          return (
            <button key={`${c.classId}:${c.streamId ?? ''}`} type="button" aria-label={`${taken ? 'View or correct attendance' : 'Take attendance'}, ${c.className}`} onClick={() => handleOpenAttendanceModal(c)} className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 text-left min-h-11">
              <span className="font-bold text-ink">Morning register, {c.className}</span>
              <span className={`font-bold ${taken ? 'text-success-text' : 'text-rose-800'}`}>{taken ? `${c.todayDailyAttendance?.presentCount ?? 0} present` : 'Not taken'}</span>
            </button>
          );
        })}
        {responsibilities.map(c => (
          <Link key={`report:${c.classId}:${c.streamId ?? ''}`} to="/school-reports/my-class" className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 min-h-11 no-underline">
            <span className="font-bold text-ink">Class report, {c.className}</span>
            <span className="font-bold text-primary">Open</span>
          </Link>
        ))}
        <QuizFollowUpsTodo refreshKey={followUpKey} />
        {learning && (
          <a href="#marking" className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 min-h-11 no-underline">
            <span className="font-bold text-ink">Work to check</span>
            <span className="font-bold text-ink">{learning.stats.toMark}</span>
          </a>
        )}
        <a href="#unrecorded" className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 min-h-11 no-underline">
          <span className="font-bold text-ink">Lessons not recorded this week</span>
          <span className="font-bold text-ink">{(data.unrecordedLessons?.length ?? 0) + pastUnrecorded.length}</span>
        </a>
        {responsibilities.length === 0 && !learning && (data.unrecordedLessons?.length ?? 0) + pastUnrecorded.length === 0 && (
          <p className="text-base text-slate-600">Nothing waiting.</p>
        )}
      </section>
    </div>

    <div id="unrecorded">{schoolId && <UnrecordedLessonsCard schoolId={schoolId} teacherId={data.teacherId} today={data.date} loaded={data.unrecordedLessons} />}</div>
    <div id="marking">{learning && <TeacherMarkingCockpitPanels cockpit={learning} />}</div>
    {learningError && <Card><CardContent className="p-4"><p role="alert" className="text-sm text-critical-text">Homework summaries could not be loaded: {learningError}</p><Button variant="outline" className="mt-3" onClick={async () => { if (!schoolId || !hasCurrentIdentity()) return; const seq = pageSequence.current; try { const value = await loadTeacherHomework(data.teacherId, schoolId, data.date); if (seq === pageSequence.current) { setLearning(value); setLearningError(null); } } catch (err) { if (seq === pageSequence.current) setLearningError(err instanceof Error ? err.message : 'Please try again.'); } }}>Retry homework summaries</Button></CardContent></Card>}



    {attendanceModalClass && <Modal isOpen onClose={closeRegister} title={`${attendanceModalClass.className} Register`} maxWidth="max-w-2xl">
      <p className="text-sm text-text-muted">Morning attendance · {data.dayLabel}</p>
      <div className="p-5 overflow-y-auto space-y-4">{rosterLoading && <LoadingState label="Loading the class register…" />}{rosterError && <div role="alert" className="rounded-xl border border-critical/20 bg-critical-tint p-4 space-y-3"><p className="text-sm text-critical-text">{rosterError}</p><Button variant="outline" onClick={() => handleOpenAttendanceModal(attendanceModalClass)}>Retry roster</Button></div>}
        {!rosterLoading && !rosterError && roster.length > 0 && <><p className="text-sm text-text-muted">{roster.length} pupils · Draft: {roster.filter(p => p.status === 'present').length} present · {roster.filter(p => p.status === 'absent').length} absent</p>{attendanceModalClass.todayDailyAttendance?.isRecorded && <div className="rounded-xl bg-warning-tint border border-warning/20 p-4"><p className="text-sm text-warning-text">This register was already recorded. Any changes need a reason.</p>{changedPupils.length > 0 && <label className="block text-sm font-medium mt-3">Reason for attendance changes<input value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} placeholder="For example, arrived late after a clinic visit" className="block mt-1 w-full border border-line-field rounded-lg p-3" /></label>}</div>}
          <ul className="divide-y divide-line">{roster.map(pupil => <li key={pupil.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><p className="font-semibold text-ink">{pupil.name}</p><p className="text-sm text-text-muted">{pupil.admissionNumber}</p></div><div className="flex flex-wrap gap-1">{(['present', 'absent', 'late', 'excused'] as const).map(status => <button key={status} disabled={isSubmittingAttendance} aria-label={`${pupil.name} — mark ${status}`} aria-pressed={pupil.status === status} onClick={() => setRoster(prev => prev.map(row => row.id === pupil.id ? { ...row, status } : row))} className={`min-h-11 px-3 rounded-lg text-sm capitalize border ${pupil.status === status ? 'bg-primary text-white border-primary font-semibold' : 'bg-white text-ink border-line-field hover:bg-surface-tint'}`}>{status}</button>)}</div></li>)}</ul>
        </>}{saveError && <p role="alert" className="text-sm text-critical-text flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{saveError}</p>}
      </div>
      <div className="p-5 border-t border-line flex flex-wrap items-center justify-end gap-3"><Button variant="outline" onClick={closeRegister} disabled={isSubmittingAttendance}>Cancel</Button><Button disabled={!canSaveRegister} isLoading={isSubmittingAttendance} onClick={handleSaveDailyAttendance}>Save daily class attendance</Button></div>
    </Modal>}
  </div>;
};
