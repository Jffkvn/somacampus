import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { useToast } from '@/components/ui/Toast';
import { teacherService } from '@/modules/teacher/teacherService';
import { isNetworkError, keepRegister, sendWaiting, type Mark } from '../outbox';
import { loadRoster, useTeacherDay, type Pupil } from '../staffDay';
import { ErrorNote, LoadingCards, PageTitle, Panel } from '../ui';

const MARKS: Array<{ key: Mark; letter: string; label: string; on: string }> = [
  { key: 'present', letter: 'P', label: 'Present', on: 'bg-[var(--green)] text-white' },
  { key: 'absent', letter: 'A', label: 'Absent', on: 'bg-[var(--coral)] text-white' },
  { key: 'late', letter: 'L', label: 'Late', on: 'bg-[var(--sun)] text-ink' },
];
const AVATAR = ['#F26B3A', '#E0A400', '#2E9D6A', '#3E7CB1', '#8B5CC7', '#0F6B6B'];
const initials = (n: string) => n.split(/\s+/).map((w) => w.charAt(0)).slice(0, 2).join('').toUpperCase();

/** Counts for the tiles at the top. */
export function registerCounts(marks: Record<string, Mark>): Record<'present' | 'absent' | 'late', number> {
  const c = { present: 0, absent: 0, late: 0 };
  Object.values(marks).forEach((m) => { if (m in c) c[m as keyof typeof c] += 1; });
  return c;
}

export const RegisterScreen: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, schoolId } = useAuth();
  const { day, loading, error: dayError } = useTeacherDay(user?.id, schoolId);
  const classId = params.get('class');
  const streamId = params.get('stream') ?? undefined;
  const target = day?.classResponsibilities.find((c) => c.isCurrentUserClassTeacher && c.classId === classId && (c.streamId ?? undefined) === streamId)
    ?? day?.classResponsibilities.find((c) => c.isCurrentUserClassTeacher);

  const [pupils, setPupils] = useState<Pupil[] | null>(null);
  const [keptAt, setKeptAt] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!day || !target || !user?.id || !schoolId) return;
    let active = true;
    loadRoster(user.id, schoolId, target, day.date)
      .then(({ pupils: list, keptAt: at }) => {
        if (!active) return;
        setPupils(list);
        setKeptAt(at);
        setMarks(Object.fromEntries(list.map((p) => [p.id, p.status])));
      })
      .catch((e) => active && setLoadError(e instanceof Error ? e.message : 'The class list could not be loaded.'));
    return () => { active = false; };
  }, [day, target, user?.id, schoolId]);

  const original = useMemo(() => Object.fromEntries((pupils ?? []).map((p) => [p.id, p.status])), [pupils]);
  const alreadyTaken = Boolean(target?.todayDailyAttendance?.isRecorded);
  const changed = (pupils ?? []).filter((p) => original[p.id] !== marks[p.id]);
  const counts = registerCounts(marks);

  if (loading || (!pupils && !loadError && !dayError && target)) return <LoadingCards count={5} />;
  if (!day || !target) {
    return (
      <div className="space-y-4">
        <PageTitle>Morning register</PageTitle>
        <ErrorNote>{dayError ?? 'The morning register is taken by the class teacher. The principal or office can take it from the computer page when the class teacher is away.'}</ErrorNote>
      </div>
    );
  }
  if (loadError || !pupils) return <div className="space-y-4"><PageTitle>{target.className}</PageTitle><ErrorNote>{loadError ?? 'The class list could not be loaded.'}</ErrorNote></div>;
  if (pupils.length === 0) return <div className="space-y-4"><PageTitle>{target.className}</PageTitle><ErrorNote>No pupils are enrolled in this class today. Ask the school office to check the class list.</ErrorNote></div>;

  const payload = () => ({
    schoolId: schoolId!, classId: target.classId, streamId: target.streamId, className: target.className, date: day.date,
    classTeacherId: target.classTeacherId, recordedByTeacherId: day.teacherId,
    records: pupils.map((p) => ({ studentId: p.id, name: p.name, status: marks[p.id] })),
  });

  const save = async () => {
    if (alreadyTaken && changed.length > 0 && !reason.trim()) { setSaveError('Add a reason for the changes before saving.'); return; }
    setSaving(true); setSaveError(null);
    // A correction carries each pupil's mark as loaded here, so it cannot overwrite a later change.
    const correction = alreadyTaken && changed.length ? { reason: reason.trim(), expected: original as Record<string, Mark> } : undefined;
    const keepOnPhone = () => {
      try {
        keepRegister(user!.id, { ...payload(), ...(correction ? { correction } : {}) });
      } catch (e) {
        // Not kept: say so and leave the register open, never "saved".
        setSaveError(e instanceof Error ? e.message : 'This phone could not keep the register.');
        setSaving(false);
        return;
      }
      toast.success('Register saved on this phone. It will send when online.'); navigate('/teacher/today', { replace: true });
    };
    if (!navigator.onLine) { keepOnPhone(); return; }
    try {
      await teacherService.recordDailyAttendance({
        ...payload(),
        records: pupils.map((p) => ({ studentId: p.id, status: marks[p.id], correctionReason: alreadyTaken && original[p.id] !== marks[p.id] ? reason.trim() : undefined })),
        ...(correction ? { expectedMarks: correction.expected } : {}),
      });
      void sendWaiting(user!.id);
      toast.success(`Register sent · ${counts.present + counts.late} in school`); navigate('/teacher/today', { replace: true });
    } catch (e) {
      if (isNetworkError(e)) { keepOnPhone(); return; }
      setSaveError(e instanceof Error ? e.message : 'The register could not be saved.');
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-28">
      <PageTitle eyebrow="Morning register">{target.className}</PageTitle>
      <p className="text-sm text-text-muted -mt-2">
        {new Date(`${day.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        {alreadyTaken ? ` · taken${target.todayDailyAttendance?.recordedAt ? ` at ${target.todayDailyAttendance.recordedAt}` : ''}${target.todayDailyAttendance?.recordedByTeacherName ? ` by ${target.todayDailyAttendance.recordedByTeacherName}` : ''}` : ' · everyone starts as present'}
      </p>
      {keptAt && <p className="rounded-2xl bg-warning-tint text-warning-text px-4 py-3 text-sm font-semibold">No signal · using the class list kept on this phone. Saving keeps the register here until it can send.</p>}

      <div className="grid grid-cols-3 gap-2.5">
        {[['Present', counts.present, 'bg-[#E3F1EF] text-primary'], ['Absent', counts.absent, 'bg-[#FDE8DF] text-[#C94A1A]'], ['Late', counts.late, 'bg-[#FFF3CC] text-[#9A5B00]']].map(([l, v, cls]) => (
          <div key={l as string} className={`rounded-2xl px-3 py-2.5 ${cls}`}>
            <div className="text-2xl font-extrabold tabular-nums">{v}</div>
            <div className="text-xs font-bold">{l}</div>
          </div>
        ))}
      </div>

      <Panel className="py-1 px-3.5 divide-y divide-line/60">
        {pupils.map((p, i) => (
          <div key={p.id} className="flex items-center gap-3 py-2.5">
            <span className="w-9 h-9 rounded-full grid place-items-center text-white text-xs font-extrabold shrink-0" style={{ background: AVATAR[i % AVATAR.length] }}>{initials(p.name)}</span>
            <span className="flex-1 min-w-0 font-bold text-[15px] text-ink truncate">{p.name}</span>
            <span role="radiogroup" aria-label={p.name} className="flex gap-1.5">
              {MARKS.map((m) => {
                const on = marks[p.id] === m.key;
                return (
                  <button key={m.key} type="button" role="radio" aria-checked={on} aria-label={m.label}
                    onClick={() => setMarks((s) => ({ ...s, [p.id]: m.key }))}
                    className={`phone-press w-10 h-10 rounded-xl text-sm font-extrabold ${on ? m.on : 'bg-slate-100 text-slate-500'}`}>
                    {m.letter}
                  </button>
                );
              })}
            </span>
          </div>
        ))}
      </Panel>

      {alreadyTaken && changed.length > 0 && (
        <label className="block">
          <span className="block text-sm font-bold text-ink mb-1">Why are you changing {changed.length === 1 ? '1 pupil' : `${changed.length} pupils`}?</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full min-h-12 rounded-2xl border border-line bg-white px-4" placeholder="For example: arrived after the register" />
        </label>
      )}
      {saveError && <ErrorNote>{saveError}</ErrorNote>}

      <div className="fixed left-0 right-0 bottom-0 z-40 phone-glass border-t border-line/60 px-4 pt-3" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}>
        <button type="button" onClick={() => void save()} disabled={saving || (alreadyTaken && changed.length === 0)}
          className="phone-press w-full min-h-14 rounded-2xl bg-primary text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50">
          <Check className="w-5 h-5" aria-hidden="true" /> {saving ? 'Saving…' : alreadyTaken ? (changed.length ? 'Save changes' : 'No changes') : 'Save register'}
        </button>
      </div>
    </div>
  );
};
