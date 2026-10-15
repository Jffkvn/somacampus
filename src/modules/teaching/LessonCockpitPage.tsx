import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getLessonContext, submitLesson, getRecordedLesson, type RecordedLesson } from './lessonService';
import { resolveMyEmployeeId } from '../auth/identity';
import { useAuth } from '../../lib/authContext';
import { getDailyAttendanceCoverage, type DailyAttendanceCoverage } from '../teacher/attendanceCoverage';
import { resolveCockpitAttendanceStrip, formatCockpitStripMessage } from './cockpitAttendance';
import { toHHMM, toLocalYYYYMMDD } from '../teacher/scheduleUtils';
import type { LessonContext, LessonSubmission } from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { LoadingState } from '../../components/ui/LoadingState';
import { AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { LessonPlanTicks, type PlanSelection } from '../planning/LessonPlanTicks';
import { LessonNoteHelpers } from './LessonNoteHelpers';

type LessonStatus = LessonSubmission['status'];

const STATUS_OPTIONS: Array<{ value: LessonStatus; label: string }> = [
  { value: 'completed', label: 'Completed' },
  { value: 'partial', label: 'Partial' },
  { value: 'not_completed', label: 'Not completed' },
  { value: 'struggled', label: 'Struggled' },
  { value: 'advanced', label: 'Advanced' },
];
const NO_SELECTION: PlanSelection = { unitId: null, unitTitle: null, objectiveIds: [] };
const field = 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 bg-white';
const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * The lesson card: record a lesson after it has started (or up to 7 days late, which
 * is marked as late), against the unit of the teacher's own term plan, with any goals
 * taught and notes typed, photographed or spoken.
 */
export const LessonCockpitPage: React.FC = () => {
  const { classId, lessonId } = useParams<{ classId: string; lessonId: string }>();
  const { role } = useAuth();
  // The principal or admin may record for an absent teacher; the server checks the real role.
  const leadership = role === 'principal' || role === 'admin';
  const [search] = useSearchParams();
  const entryId = lessonId ?? '';
  const today = toLocalYYYYMMDD();
  const requestedDate = search.get('date');
  const lessonDate = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today ? requestedDate : today;
  const isLate = lessonDate < today;

  const [context, setContext] = useState<LessonContext | null>(null);
  const [coverage, setCoverage] = useState<DailyAttendanceCoverage | null>(null);
  const [recorded, setRecorded] = useState<RecordedLesson | null>(null);
  const [isOwnLesson, setIsOwnLesson] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [status, setStatus] = useState<LessonStatus>('completed');
  const [whatWasTaught, setWhatWasTaught] = useState('');
  const [visibleLessonNote, setVisibleLessonNote] = useState('');
  const [privateReflection, setPrivateReflection] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedLessonId, setSubmittedLessonId] = useState<string | null>(null);
  const [selection, setSelection] = useState<PlanSelection>(NO_SELECTION);
  const onSelection = useCallback((s: PlanSelection) => setSelection(s), []);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setClock(new Date()), 30_000); return () => window.clearInterval(t); }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!classId || !entryId) {
        setLoadError('Missing class or lesson reference in the URL.');
        setIsLoading(false);
        return;
      }
      try {
        setIsLoading(true);
        setLoadError(null);
        const ctx = await getLessonContext(entryId, lessonDate);
        if (cancelled) return;
        // Only the lesson's own teacher records it; anyone else (school leadership) reads it.
        const [me, existing] = await Promise.all([resolveMyEmployeeId(ctx.schoolId), getRecordedLesson(entryId, lessonDate)]);
        if (cancelled) return;
        setIsOwnLesson(Boolean(me) && me === ctx.teacherId);
        setRecorded(existing);
        setContext(ctx);
        // Daily attendance belongs to today; a late record does not change it.
        if (!isLate) {
          const cov = await getDailyAttendanceCoverage(ctx.schoolId, ctx.classId, ctx.streamId ?? null, today);
          if (!cancelled) setCoverage(cov);
        }
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message ?? 'Could not load the lesson. Please try again.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [classId, entryId, lessonDate, isLate, today]);

  if (isLoading || (!context && !loadError)) return <LoadingState label="Loading the lesson..." />;

  if (loadError || !context) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Lesson unavailable</CardTitle>
          <StatusPill status="critical" label="Error" />
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600 flex items-center gap-2"><AlertCircle className="w-4 h-4 text-red-500" />{loadError ?? 'Could not load the lesson.'}</p>
          <Link to="/teacher/today" className="text-sm font-semibold text-primary hover:underline">Back to Today view</Link>
        </CardContent>
      </Card>
    );
  }

  if (submittedLessonId) {
    const topic = selection.unitTitle ?? context.curriculum.topic ?? '';
    const createAssignmentUrl = `/teaching/assignments/new?lessonId=${submittedLessonId}&classId=${context.classId}&streamId=${context.streamId ?? ''}&subjectId=${context.subjectId}&topic=${encodeURIComponent(topic)}`;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Lesson recorded</CardTitle>
          <StatusPill status="success" label={isLate ? 'Recorded late' : 'Recorded'} />
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {context.subjectName} for {context.className}{isLate ? ` on ${longDate(lessonDate)}` : ''} was recorded.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link to={createAssignmentUrl}><Button variant="primary" size="sm">+ Create homework</Button></Link>
            <Link to="/teacher/today"><Button variant="outline" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>Back to Today view</Button></Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const recordingForTeacher = !isOwnLesson && leadership;
  if (recorded || (!isOwnLesson && !leadership)) {
    const OUTCOME: Record<LessonStatus, string> = { completed: 'Completed', partial: 'Partial', not_completed: 'Not completed', struggled: 'Class struggled', advanced: 'Advanced' };
    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <PageHeader eyebrow={isLate ? `Lesson of ${longDate(lessonDate)}` : 'Lesson'} title={`${context.className} • ${context.subjectName}`}
          description={`${context.startTime} – ${context.endTime}${context.roomName ? ` • ${context.roomName}` : ''} • ${context.teacherName}`} />
        <Card>
          <CardHeader>
            <CardTitle>{recorded ? 'Lesson record' : 'Not recorded yet'}</CardTitle>
            {recorded && <StatusPill status={recorded.recordedLate ? 'pending' : 'success'} label={recorded.recordedLate ? 'Recorded late' : 'Recorded'} />}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!recorded ? <p className="text-slate-600">{context.teacherName} records this lesson after it has started.</p> : <>
              {recorded.recordedByRole && recorded.recordedByRole !== 'teacher' && (
                <p className="font-semibold text-amber-800">Recorded by the {recorded.recordedByRole}, not by {context.teacherName}.</p>
              )}
              <p><span className="font-semibold">How it went:</span> {OUTCOME[recorded.status] ?? recorded.status}</p>
              {recorded.whatWasTaught && <p><span className="font-semibold">What was taught:</span> {recorded.whatWasTaught}</p>}
              {recorded.goals.length > 0 && <div><p className="font-semibold">Goals taught</p><ul className="list-disc pl-5">{recorded.goals.map((g) => <li key={g.code}><span className="font-mono font-bold text-primary">{g.code}</span> {g.description}</li>)}</ul></div>}
              {recorded.visibleNote && <p><span className="font-semibold">Lesson note:</span> {recorded.visibleNote}</p>}
              {recorded.submittedAt && <p className="text-slate-500">Recorded {new Date(recorded.submittedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{recorded.recordedLate ? ', after the lesson day' : ''}.</p>}
            </>}
            <Link to={isOwnLesson ? '/teacher/today' : '/teaching/lessons'} className="inline-flex text-sm font-semibold text-primary hover:underline">
              {isOwnLesson ? 'Back to Today view' : 'Back to lessons'}
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const strip = resolveCockpitAttendanceStrip(context.teacherId, coverage?.session?.recordedByName, coverage ?? { covered: false });
  const attendanceSessionId = !isLate && strip.state === 'recorded' ? strip.sessionId : undefined;
  const recordedHHMM = strip.state === 'recorded' ? (toHHMM(strip.recordedAt) ?? strip.recordedAt.slice(0, 5)) : '';

  // A lesson can be recorded once it has started; the server checks this too.
  const nowHHMM = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`;
  const notStartedYet = !isLate && nowHHMM < context.startTime;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visibleLessonNote.trim()) { setSubmitError('Write a short lesson note.'); return; }
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const sub: LessonSubmission = {
        lessonId: `lesson-${entryId}-${Date.now()}`,
        timetableEntryId: entryId,
        status,
        whatWasTaught,
        visibleLessonNote,
        privateReflection: privateReflection.trim() ? privateReflection : undefined,
        attendanceSessionId,
        objectiveIds: selection.objectiveIds,
        unitId: selection.unitId ?? undefined,
        lessonDate: isLate ? lessonDate : undefined,
        submittedAt: new Date().toISOString(),
        submittedBy: context.teacherId,
      };
      const { lessonId: savedId } = await submitLesson(sub, {
        schoolId: context.schoolId,
        classId: context.classId,
        subjectId: context.subjectId,
        teacherId: context.teacherId,
        ...(context.streamId ? { streamId: context.streamId } : {}),
        curriculumTopic: selection.unitTitle ?? context.subjectName,
        objectiveIds: selection.objectiveIds,
      });
      setSubmittedLessonId(savedId);
    } catch (err: any) {
      // The form is kept as it was; only the reason is shown.
      setSubmitError(err?.message ?? 'Could not record the lesson. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow={isLate ? `Lesson of ${longDate(lessonDate)}` : 'Lesson'}
        title={`${context.className} • ${context.subjectName}`}
        description={`${context.startTime} – ${context.endTime}${context.roomName ? ` • ${context.roomName}` : ''} • ${context.teacherName}`}
      />

      {!isLate && (
        <Card>
          <CardHeader>
            <CardTitle>Daily class attendance</CardTitle>
            {strip.state === 'recorded'
              ? <StatusPill status="success" label={recordedHHMM ? `Recorded ${recordedHHMM}` : 'Recorded'} />
              : <StatusPill status="pending" label="Not recorded yet" />}
          </CardHeader>
          <CardContent className="space-y-2">
            {strip.state === 'recorded'
              ? <p className="text-xs text-slate-600">{formatCockpitStripMessage(strip)}</p>
              : <div className="space-y-2">
                  <p className="text-xs text-amber-800">Daily morning attendance has not been recorded yet.</p>
                  <Link to="/teacher/today" className="text-sm font-semibold text-primary hover:underline">Record in Today view</Link>
                </div>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Record the lesson</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {recordingForTeacher && (
              <p role="status" className="text-xs font-semibold rounded-xl border border-amber-300 bg-amber-50 text-amber-800 p-3">
                You are recording this lesson for {context.teacherName}, for example because they are absent. It will show as recorded by the {role}.
              </p>
            )}
            {isLate && (
              <p role="status" className="text-xs font-semibold rounded-xl border border-amber-300 bg-amber-50 text-amber-800 p-3">
                You are recording the lesson of {longDate(lessonDate)}. It will be shown to school leadership as recorded late.
              </p>
            )}
            {notStartedYet && (
              <p role="status" className="text-xs font-semibold rounded-xl border border-amber-300 bg-amber-50 text-amber-800 p-3">
                This lesson starts at {context.startTime}. You can record it once it has started.
              </p>
            )}
            <LessonPlanTicks schoolId={context.schoolId} classId={context.classId} subjectId={context.subjectId}
              date={lessonDate} disabled={isSubmitting} onChange={onSelection} />

            <fieldset>
              <legend className="text-xs font-bold text-slate-800 mb-2">How did the lesson go?</legend>
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <label key={opt.value} className={`px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer transition-all ${
                    status === opt.value ? 'bg-primary text-white border-primary shadow-xs' : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'}`}>
                    <input type="radio" name="lesson-status" value={opt.value} checked={status === opt.value} onChange={() => setStatus(opt.value)} className="sr-only" />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <LessonNoteHelpers schoolId={context.schoolId} timetableEntryId={entryId} disabled={isSubmitting}
              onUse={(target, text) => (target === 'taught'
                ? setWhatWasTaught((t) => (t.trim() ? `${t.trim()}\n${text}` : text))
                : setVisibleLessonNote((t) => (t.trim() ? `${t.trim()}\n${text}` : text)))} />

            <div>
              <label htmlFor="cockpit-what-taught" className="block text-xs font-bold text-slate-800 mb-1">What was taught</label>
              <textarea id="cockpit-what-taught" value={whatWasTaught} onChange={(e) => setWhatWasTaught(e.target.value)} rows={3}
                className={field} placeholder="e.g. Adding two-digit numbers with place value counters" />
            </div>

            <div>
              <label htmlFor="cockpit-visible-note" className="block text-xs font-bold text-slate-800 mb-1">Lesson note (required)</label>
              <textarea id="cockpit-visible-note" value={visibleLessonNote} onChange={(e) => setVisibleLessonNote(e.target.value)} rows={3} required
                className={field} placeholder="Seen by school leadership and the teachers of this class, not by parents" />
            </div>

            <div>
              <label htmlFor="cockpit-private-reflection" className="block text-xs font-bold text-slate-800 mb-1">Private reflection (only you)</label>
              <textarea id="cockpit-private-reflection" value={privateReflection} onChange={(e) => setPrivateReflection(e.target.value)} rows={2}
                className={field} placeholder="Only visible to you, never shared with leadership" />
            </div>

            {submitError ? <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" />{submitError}</p> : null}

            <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} disabled={notStartedYet}>
              {isLate ? 'Record lesson (late)' : 'Record lesson'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
