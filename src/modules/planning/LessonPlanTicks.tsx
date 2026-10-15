import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { lessonPlanService, type LessonPlan } from './lessonPlanService';

/** What the teacher chose on the lesson card: the unit taught and any goals ticked. */
export interface PlanSelection { unitId: string | null; unitTitle: string | null; objectiveIds: string[] }

/**
 * On the lesson card: the unit of the teacher's own term plan due this week, with
 * its official goals to tick as taught in this lesson. Ticking is optional; the
 * teacher can switch unit when the class is ahead or behind.
 */
export const LessonPlanTicks: React.FC<{
  schoolId: string; classId: string; subjectId: string; date: string; disabled?: boolean;
  onChange: (selection: PlanSelection) => void;
}> = ({ schoolId, classId, subjectId, date, disabled, onChange }) => {
  const [plan, setPlan] = useState<LessonPlan | null | undefined>(undefined);
  const [unitId, setUnitId] = useState<string>('');
  const [ticked, setTicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPlan(undefined); setError(null); setTicked([]);
    lessonPlanService.getPlanForLesson(schoolId, classId, subjectId, date)
      .then((p) => { if (!cancelled) { setPlan(p); setUnitId(p?.currentUnitId ?? ''); } })
      .catch((e) => { if (!cancelled) { setPlan(null); setError(e instanceof Error ? e.message : 'Could not load your term plan.'); } });
    return () => { cancelled = true; };
  }, [schoolId, classId, subjectId, date]);

  useEffect(() => {
    const unit = plan?.units.find((u) => u.id === unitId);
    onChange({ unitId: unit?.id ?? null, unitTitle: unit?.title ?? null, objectiveIds: ticked });
  }, [ticked, unitId, plan, onChange]);

  if (plan === undefined) return <p className="text-xs text-slate-500">Loading your term plan…</p>;
  if (error) return <p role="alert" className="text-xs text-red-700">{error}</p>;
  if (!plan) return <p className="text-xs text-slate-500">There is no term plan for this class and subject this term yet. You can still record the lesson.</p>;

  const unit = plan.units.find((u) => u.id === unitId);
  const isThisWeek = unit && plan.weekNumber !== null && plan.weekNumber >= unit.weekStart && plan.weekNumber <= unit.weekEnd;
  return (
    <fieldset className="rounded-xl border border-slate-200 p-3 space-y-2">
      <legend className="text-xs font-bold text-slate-800 px-1">From your plan</legend>
      <p className="text-xs text-slate-600">
        <Link className="font-semibold text-primary" to={`/planning/schemes/${plan.schemeId}`}>{plan.schemeTitle}</Link>
        {plan.weekNumber !== null ? ` · ${plan.termName}, week ${plan.weekNumber}` : ` · ${plan.termName}`}
        {plan.status === 'draft' ? ' · draft' : ''}
      </p>
      {!plan.units.length ? <p className="text-xs text-slate-500">Your plan has no units yet.</p> : <>
        <label className="block text-xs font-semibold text-slate-800">{isThisWeek ? 'In your plan this week' : 'Unit'}
          <select aria-label="Unit taught" value={unitId} disabled={disabled} className="block mt-1 w-full px-2 py-1.5 text-sm rounded-lg border border-slate-300 bg-white font-normal"
            onChange={(e) => { setUnitId(e.target.value); setTicked([]); }}>
            {plan.units.map((u) => <option key={u.id} value={u.id}>Unit {u.unitNumber}: {u.title} (weeks {u.weekStart}–{u.weekEnd})</option>)}
          </select></label>
        {unit && (unit.goals.length ? <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-800">Goals taught in this lesson (tick any). The lesson counts towards this unit either way.</p>
          {unit.goals.map((g) => <label key={g.id} className="flex items-start gap-2 text-xs text-slate-700 min-h-9 cursor-pointer">
            <input type="checkbox" className="mt-0.5 w-4 h-4" aria-label={`Taught ${g.code}`} disabled={disabled} checked={ticked.includes(g.id)}
              onChange={(e) => setTicked((t) => (e.target.checked ? [...t, g.id] : t.filter((id) => id !== g.id)))} />
            <span><span className="font-mono font-bold text-primary">{g.code}</span> {g.description}</span>
          </label>)}
        </div> : <p className="text-xs text-slate-500">This lesson will count towards this unit.</p>)}
      </>}
    </fieldset>
  );
};
