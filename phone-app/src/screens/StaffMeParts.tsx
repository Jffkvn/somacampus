import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, Send } from 'lucide-react';
import { navigationFor } from '@/config/navigation';
import type { UserRole } from '@/config/permissions';
import { useMyTeachingLevel } from '@/lib/useMyTeachingLevel';
import { useSchoolIdentity } from '@/lib/useSchoolIdentity';
import { dropItem, itemTitle, sendAsCorrection, sendWaiting, useOutbox, type OutboxItem } from '../outbox';
import { useOnline } from '../usePhoneApp';
import { ErrorNote, Panel, Section } from '../ui';

const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const counts = (marks: Record<string, string>) => {
  const v = Object.values(marks);
  return `${v.filter((m) => m === 'present').length} present · ${v.filter((m) => m === 'absent').length} absent · ${v.filter((m) => m === 'late').length} late`;
};

/** A register the office (or the teacher) already saved, with different marks: the teacher chooses. */
const Conflict: React.FC<{ item: Extract<OutboxItem, { kind: 'register' }> }> = ({ item }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const saved = item.saved!;
  const mine = Object.fromEntries(item.payload.records.map((r) => [r.studentId, r.status]));
  const differ = item.payload.records.filter((r) => saved.statuses[r.studentId] !== r.status);
  return (
    <div className="space-y-3">
      <p className="font-bold text-ink">{itemTitle(item)}: already taken by {saved.by}{saved.at ? ` at ${new Date(saved.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.</p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-slate-50 p-2.5"><b className="block">Already saved</b>{counts(saved.statuses)}</div>
        <div className="rounded-xl bg-[#FFF3CC] p-2.5"><b className="block">Yours, on this phone</b>{counts(mine)}</div>
      </div>
      {differ.length > 0 && <p className="text-sm text-text-muted">Different: {differ.map((r) => r.name).join(', ')}.</p>}
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, if you send yours"
        className="w-full min-h-11 rounded-xl border border-line px-3" />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex gap-2">
        <button type="button" onClick={() => dropItem(item.id)} className="phone-press flex-1 min-h-11 rounded-xl bg-slate-100 font-bold">Keep the saved one</button>
        <button type="button" onClick={() => { setError(null); sendAsCorrection(item.id, reason).catch((e) => setError(e instanceof Error ? e.message : 'Not sent.')); }}
          className="phone-press flex-1 min-h-11 rounded-xl bg-primary text-white font-bold">Send mine</button>
      </div>
    </div>
  );
};

/** Registers and lesson records kept on this phone. */
export const WaitingToSend: React.FC<{ userId: string }> = ({ userId }) => {
  const items = useOutbox(userId);
  const online = useOnline();
  if (items.length === 0) return null;
  return (
    <Section title="Saved on this phone" action={online ? <button type="button" onClick={() => void sendWaiting(userId)} className="text-sm font-bold text-primary">Send now</button> : undefined}>
      <div id="waiting" />
      <Panel className="py-1 divide-y divide-line/60">
        {items.map((i) => (
          <div key={i.id} className="py-3">
            {i.state === 'conflict' && i.kind === 'register' && i.saved ? <Conflict item={i} /> : i.state === 'refused' ? (
              <div className="space-y-2">
                <p className="flex items-start gap-2 font-bold text-critical-text"><AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" /> {itemTitle(i)}: not accepted</p>
                <p className="text-sm text-ink">{i.message}</p>
                <button type="button" onClick={() => dropItem(i.id)} className="phone-press min-h-11 px-4 rounded-xl bg-slate-100 font-bold">Remove from this phone</button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Send className="w-5 h-5 text-[#9A5B00] shrink-0" aria-hidden="true" />
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-ink truncate">{itemTitle(i)}</span>
                  <span className="block text-sm text-text-muted">Saved {when(i.savedAt)} · {i.state === 'sending' ? 'sending…' : 'will send when online'}</span>
                </span>
              </div>
            )}
          </div>
        ))}
      </Panel>
    </Section>
  );
};

/** Every menu the computer's side menu has, so nothing is out of reach on a phone. */
export const AllMenus: React.FC<{ role: UserRole }> = ({ role }) => {
  const level = useMyTeachingLevel();
  const school = useSchoolIdentity();
  const groups = navigationFor(role, level, { teachesOnline: school.features?.teachesOnline === true });
  return (
    <Section title="Everything else">
      <div className="space-y-3">
        {groups.map((g) => (
          <Panel key={g.id} className="py-1">
            {g.subItems ? (
              <>
                <p className="flex items-center gap-2 pt-2 pb-1 text-xs font-bold uppercase tracking-wide text-text-muted"><g.icon className="w-4 h-4" /> {g.label}</p>
                <div className="divide-y divide-line/60">
                  {g.subItems.map((s) => (
                    <Link key={s.href} to={s.href} className="phone-press flex items-center gap-3 py-2.5">
                      <span className="flex-1 font-semibold text-ink">{s.label}</span>
                      <ChevronRight className="w-4 h-4 text-text-muted" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </>
            ) : g.href ? (
              <Link to={g.href} className="phone-press flex items-center gap-3 py-3">
                <g.icon className="w-5 h-5 text-primary" />
                <span className="flex-1 font-bold text-ink">{g.label}</span>
                <ChevronRight className="w-4 h-4 text-text-muted" aria-hidden="true" />
              </Link>
            ) : null}
          </Panel>
        ))}
      </div>
      <p className="text-sm text-text-muted">Planning, making quizzes, payroll and timetables also work here, but are easier on a computer.</p>
    </Section>
  );
};
