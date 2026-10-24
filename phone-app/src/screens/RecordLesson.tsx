import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { useToast } from '@/components/ui/Toast';
import { resolveMyEmployeeId } from '@/modules/auth/identity';
import { getLessonContext, getRecordedLesson, submitLesson, type RecordedLesson } from '@/modules/teaching/lessonService';
import { LessonNoteHelpers } from '@/modules/teaching/LessonNoteHelpers';
import { toLocalYYYYMMDD } from '@/modules/teacher/scheduleUtils';
import { clearTeacherTodayCache } from '@/modules/teacher/teacherService';
import { useOnline } from '../usePhoneApp';
import { isNetworkError, keepLesson, sendWaiting, type LessonPayload } from '../outbox';
import { useTeacherDay } from '../staffDay';
import { ErrorNote, LoadingCards, PageTitle, Panel } from '../ui';
import { timeLabel } from './TeacherToday';

export const HOW: Array<{ value: LessonPayload['status']; label: string }> = [
  { value: 'completed', label: 'As planned' },
  { value: 'partial', label: 'Partly' },
  { value: 'not_completed', label: 'Not taught' },
];
const OUTCOME: Record<string, string> = { completed: 'As planned', partial: 'Partly', not_completed: 'Not taught', struggled: 'Class struggled', advanced: 'Went further' };

interface LessonInfo { schoolId: string; classId: string; subjectName: string; className: string; startTime: string; mine: boolean }

export const RecordLesson: React.FC = () => {
  const { classId, lessonId } = useParams<{ classId: string; lessonId: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();
  const { user, schoolId } = useAuth();
  const today = toLocalYYYYMMDD();
  const asked = search.get('date');
  const lessonDate = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;
  const { day } = useTeacherDay(user?.id, schoolId);

  const [info, setInfo] = useState<LessonInfo | null>(null);
  const [recorded, setRecorded] = useState<RecordedLesson | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [how, setHow] = useState<LessonPayload['status'] | null>(null);
  const [taught, setTaught] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lessonId) return;
    let active = true;
    (async () => {
      try {
        const ctx = await getLessonContext(lessonId, lessonDate);
        const [me, existing] = await Promise.all([resolveMyEmployeeId(ctx.schoolId), getRecordedLesson(lessonId, lessonDate)]);
        if (!active) return;
        setInfo({ schoolId: ctx.schoolId, classId: ctx.classId, subjectName: ctx.subjectName, className: [ctx.className, ctx.streamName].filter(Boolean).join(' '), startTime: ctx.startTime, mine: Boolean(me) && me === ctx.teacherId });
        setRecorded(existing);
      } catch (e) {
        if (!active) return;
        // No signal: use today's timetable kept on the phone.
        const entry = day?.schedule.find((s) => s.id === lessonId);
        if (entry && lessonDate === day?.date) {
          setInfo({ schoolId: entry.schoolId || schoolId || '', classId: entry.classId, subjectName: entry.subjectName, className: [entry.className, entry.streamName].filter(Boolean).join(' '), startTime: entry.startTime, mine: true });
        } else if (day || !navigator.onLine) {
          setLoadError(e instanceof Error && !isNetworkError(e) ? e.message : 'This lesson needs a connection to open.');
        }
      }
    })();
    return () => { active = false; };
  }, [lessonId, lessonDate, day, schoolId]);

  if (loadError) return <div className="space-y-4"><PageTitle>Record lesson</PageTitle><ErrorNote>{loadError}</ErrorNote></div>;
  if (!info) return <LoadingCards count={3} />;

  const when = `${info.className} · ${lessonDate === today ? timeLabel(info.startTime.slice(0, 5)) : new Date(`${lessonDate}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}`;

  if (recorded || !info.mine) {
    return (
      <div className="space-y-4 phone-rise">
        <PageTitle eyebrow="Lesson">{info.subjectName}</PageTitle>
        <p className="text-sm text-text-muted -mt-2">{when}</p>
        {recorded ? (
          <Panel className="space-y-2">
            <p className="flex items-center gap-2 font-bold text-success-text"><CheckCircle2 className="w-5 h-5" aria-hidden="true" /> Recorded{recorded.recordedLate ? ' late' : ''} · {OUTCOME[recorded.status] ?? recorded.status}</p>
            {recorded.whatWasTaught && <p><span className="font-bold">Taught: </span>{recorded.whatWasTaught}</p>}
            {recorded.visibleNote && <p><span className="font-bold">Note for parents: </span>{recorded.visibleNote}</p>}
          </Panel>
        ) : (
          <ErrorNote>Only the teacher of this lesson records it. It is not recorded yet.</ErrorNote>
        )}
      </div>
    );
  }

  const payload = (): LessonPayload => ({
    timetableEntryId: lessonId!, classId: info.classId, schoolId: info.schoolId, label: `${info.subjectName}, ${info.className}`,
    lessonDate, status: how!, whatWasTaught: taught.trim(), visibleNote: note.trim(),
  });

  const save = async () => {
    if (!how) { setError('Choose how the lesson went.'); return; }
    setSaving(true); setError(null);
    const keepOnPhone = () => {
      try {
        keepLesson(user!.id, payload());
      } catch (e) {
        // Not kept: say so and leave the record open, never "saved".
        setError(e instanceof Error ? e.message : 'This phone could not keep the lesson record.');
        setSaving(false);
        return;
      }
      toast.success('Lesson saved on this phone. It will send when online.'); navigate('/teacher/today', { replace: true });
    };
    if (!navigator.onLine) { keepOnPhone(); return; }
    try {
      const p = payload();
      await submitLesson(
        { lessonId: '', timetableEntryId: p.timetableEntryId, status: p.status, whatWasTaught: p.whatWasTaught, visibleLessonNote: p.visibleNote, lessonDate: p.lessonDate, submittedAt: new Date().toISOString(), submittedBy: user!.id },
        { schoolId: p.schoolId, classId: p.classId, subjectId: '', teacherId: '' },
      );
      clearTeacherTodayCache();
      void sendWaiting(user!.id);
      toast.success('Lesson record saved'); navigate('/teacher/today', { replace: true });
    } catch (e) {
      if (isNetworkError(e)) { keepOnPhone(); return; }
      setError(e instanceof Error ? e.message : 'The lesson could not be recorded.');
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-4 phone-rise">
      <div>
        <PageTitle eyebrow="Record lesson">{info.subjectName}</PageTitle>
        <p className="text-sm text-text-muted mt-1">{when}{lessonDate < today ? ' · recorded late' : ''}</p>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-text-muted mb-2">How did it go?</p>
        <div role="radiogroup" aria-label="How did it go?" className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1">
          {HOW.map((h) => (
            <button key={h.value} type="button" role="radio" aria-checked={how === h.value} onClick={() => { setHow(h.value); setError(null); }}
              className={`phone-press min-h-11 rounded-xl text-sm font-bold ${how === h.value ? 'bg-white text-ink shadow' : 'text-text-muted'}`}>
              {h.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="block text-sm font-bold text-ink mb-1">What you taught</span>
        <textarea value={taught} onChange={(e) => setTaught(e.target.value)} rows={3} maxLength={4000}
          className="w-full rounded-2xl border border-line bg-white px-4 py-3" placeholder="A few words are enough" />
      </label>
      <label className="block">
        <span className="block text-sm font-bold text-ink mb-1">Note for parents <span className="font-normal text-text-muted">(optional)</span></span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={4000}
          className="w-full rounded-2xl border border-line bg-white px-4 py-3" placeholder="What to practise at home" />
      </label>

      <Panel>
        {online ? (
          <>
            <p className="text-sm font-bold text-ink mb-2">Or speak, or take a photo of your notes</p>
            <LessonNoteHelpers schoolId={info.schoolId} timetableEntryId={lessonId!} disabled={saving}
              onUse={(target, text) => (target === 'taught' ? setTaught((t) => (t ? `${t}\n${text}` : text)) : setNote((t) => (t ? `${t}\n${text}` : text)))} />
          </>
        ) : (
          <p className="text-sm text-text-muted">Voice notes and photos need a connection to be written down. With no signal, type a few words; the record is kept on this phone and sent later.</p>
        )}
      </Panel>

      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="button" onClick={() => void save()} disabled={saving}
        className="phone-press w-full min-h-14 rounded-2xl bg-primary text-white font-bold disabled:opacity-50">
        {saving ? 'Saving…' : online ? 'Save lesson record' : 'Save on this phone'}
      </button>
      <p className="text-sm text-text-muted text-center">Term-plan goals can be ticked on the <Link to={`/teaching/classes/${classId}/lessons/${lessonId}?desktop=1`} className="font-bold text-primary">full lesson page</Link>.</p>
    </div>
  );
};
