import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { termProgressService, OUTCOME_LABEL, type PlanProgress, type UnitState } from './termProgressService';

const STATE: Record<UnitState, { label: string; tone: string }> = {
  done: { label: 'Done', tone: 'bg-success-tint text-success-text border-success-border' },
  covered: { label: 'Taught', tone: 'bg-success-tint text-success-text border-success-border' },
  moved: { label: 'Moved to a later term', tone: 'bg-surface-tint text-text-muted border-line' },
  this_week: { label: 'Being taught now', tone: 'bg-surface-tint text-primary border-primary/20' },
  behind: { label: 'Behind', tone: 'bg-warning-tint text-warning-text border-warning-border' },
  coming: { label: 'Coming up', tone: 'bg-surface text-text-muted border-line' },
};
const date = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/**
 * Term progress for one plan: what was planned, what was taught (ticked on lesson
 * cards, or a unit marked done), how the lessons went, and what moved to a later
 * term. The plan's teacher and leadership can mark a unit done or moved.
 */
export const TermProgressPanel: React.FC<{ schemeId: string; canRecord: boolean; refreshKey?: number }> = ({ schemeId, canRecord, refreshKey = 0 }) => {
  const [progress, setProgress] = useState<PlanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    setError(null);
    termProgressService.getPlanProgress(schemeId).then(setProgress).catch((e) => setError(e instanceof Error ? e.message : 'Could not load the term progress.'));
  }, [schemeId]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const mark = async (unitId: string, status: 'done' | 'moved' | 'open', note?: string) => {
    setBusy(unitId); setError(null);
    try { await termProgressService.setUnitMark(unitId, status, note); setMoving(null); setReason(''); load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'The unit could not be updated.'); }
    finally { setBusy(null); }
  };

  if (error && !progress) return <Card><CardContent className="py-4"><p role="alert" className="text-sm text-critical-text">{error}</p></CardContent></Card>;
  if (!progress) return null;
  const t = progress.totals;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Term progress</CardTitle>
          <p className="text-sm text-text-muted mt-1">
            {progress.termOver ? `${progress.termName} has ended.` : progress.weekNumber ? `${progress.termName}, week ${progress.weekNumber}.` : `${progress.termName} has not started.`}
            {' '}{t.goals ? `${t.taught} of ${t.goals} planned goal${t.goals === 1 ? '' : 's'} taught` : `${t.unitsTaught} of ${progress.units.length} unit${progress.units.length === 1 ? '' : 's'} taught`}
            {t.moved ? ` · ${t.moved} moved to a later term` : ''}
            {' · '}{t.unitsBehind ? `${t.unitsBehind} unit${t.unitsBehind === 1 ? '' : 's'} behind` : 'on track'}
            {' · '}{progress.lessonsRecorded} lesson{progress.lessonsRecorded === 1 ? '' : 's'} recorded
            {t.lateLessons ? ` (${t.lateLessons} recorded late)` : ''}
          </p>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        {progress.units.map((u) => <div key={u.id} className="rounded-xl border border-line p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ink">Unit {u.unitNumber}: {u.title} <span className="font-normal text-text-muted">· weeks {u.weekStart}–{u.weekEnd}</span></p>
            <span className={`text-xs px-2 py-0.5 rounded-full border ${STATE[u.state].tone}`}>{STATE[u.state].label}</span>
          </div>
          {u.mark?.status === 'moved' && u.mark.note && <p className="text-sm text-text-muted">Reason: {u.mark.note}</p>}
          {u.lessons > 0 && <p className="text-sm text-text-muted">{u.lessons} lesson{u.lessons === 1 ? '' : 's'} recorded for this unit{u.lateLessons ? ` (${u.lateLessons} recorded late)` : ''}</p>}
          {u.goals.length > 0 ? <ul className="space-y-1">{u.goals.map((g) => <li key={g.id} className="text-sm flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
            <span className="flex-1"><span className="font-mono font-bold text-primary">{g.code}</span> {g.description}</span>
            <span className="text-xs shrink-0 text-text-muted sm:text-right">
              {g.lessons.length ? `Taught ${date(g.lessons[0].date)} · ${OUTCOME_LABEL[g.lessons[0].outcome]}${g.lessons.length > 1 ? ` (${g.lessons.length} lessons)` : ''}`
                : g.byUnitMark ? 'Taught (unit marked done)' : g.moved ? 'Moved to a later term' : 'Not taught yet'}
            </span>
          </li>)}</ul> : null}
          {canRecord && <div className="flex flex-wrap gap-2 pt-1">
            {u.mark ? <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void mark(u.id, 'open')}>Undo "{u.mark.status === 'done' ? 'done' : 'moved'}"</Button> : <>
              <Button variant="outline" size="sm" isLoading={busy === u.id && moving !== u.id} disabled={busy !== null} onClick={() => void mark(u.id, 'done')}>Mark unit done</Button>
              <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => { setMoving(u.id); setReason(''); }}>Move to a later term</Button>
            </>}
          </div>}
          {moving === u.id && <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-48 text-sm font-medium">Why is it moving?
              <input aria-label={`Reason for moving unit ${u.unitNumber}`} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
                className="block mt-1 w-full p-2 border border-line-field rounded-lg bg-surface font-normal" placeholder="For example: Sports week took two weeks" /></label>
            <Button size="sm" isLoading={busy === u.id} disabled={!reason.trim()} onClick={() => void mark(u.id, 'moved', reason)}>Move</Button>
            <Button variant="ghost" size="sm" onClick={() => setMoving(null)}>Cancel</Button>
          </div>}
        </div>)}
      </CardContent>
    </Card>
  );
};

/** One line of term progress for a plan in a list, for teachers and leadership at a glance. */
export const PlanProgressLine: React.FC<{ schemeId: string }> = ({ schemeId }) => {
  const [progress, setProgress] = useState<PlanProgress | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    termProgressService.getPlanProgress(schemeId).then((p) => { if (!cancelled) setProgress(p); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [schemeId]);
  if (failed) return <p className="text-xs text-text-muted">Progress could not be loaded.</p>;
  if (!progress || !progress.units.length) return null;
  const t = progress.totals;
  return (
    <p className="text-sm text-text-muted">
      {t.goals ? `${t.taught} of ${t.goals} goal${t.goals === 1 ? '' : 's'} taught` : `${t.unitsTaught} of ${progress.units.length} unit${progress.units.length === 1 ? '' : 's'} taught`}
      {t.moved ? ` · ${t.moved} moved` : ''}
      {' · '}
      <span className={t.unitsBehind ? 'font-semibold text-warning-text' : 'font-semibold text-success-text'}>
        {t.unitsBehind ? `${t.unitsBehind} unit${t.unitsBehind === 1 ? '' : 's'} behind` : 'on track'}
      </span>
      {' · '}{progress.lessonsRecorded} lesson{progress.lessonsRecorded === 1 ? '' : 's'} recorded
      {t.lateLessons ? ` (${t.lateLessons} late)` : ''}
    </p>
  );
};
