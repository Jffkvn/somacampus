import React, { useState } from 'react';
import { Check, Link2, ListChecks, Unlink } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { termPlanCheckService, type PlanCheck, type UnitGoalLink } from './termPlanCheckService';

export interface CheckableUnit { id: string; unitNumber: number; title: string; weekStart: number; weekEnd: number; learningFocus?: string | null }

/**
 * "Check my plan": the teacher's units on one side, suggestions from the official
 * curriculum on the other. Suggestions are advice; a goal is linked to a unit only
 * when someone allowed to change the plan presses "Link to this unit".
 */
export const PlanCheckPanel: React.FC<{
  schoolId: string; schemeId: string; units: CheckableUnit[]; links: UnitGoalLink[]; canEdit: boolean; onLinksChanged: () => void;
}> = ({ schoolId, schemeId, units, links, canEdit, onLinksChanged }) => {
  const [result, setResult] = useState<PlanCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setChecking(true); setError(null);
    try { setResult(await termPlanCheckService.check(schoolId, schemeId)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not check the plan.'); }
    finally { setChecking(false); }
  };

  const setLink = async (unitId: string, objectiveId: string, linked: boolean) => {
    const key = `${unitId}:${objectiveId}`;
    setBusyKey(key); setError(null);
    try { await termPlanCheckService.setLink(unitId, objectiveId, linked); onLinksChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : 'The goal could not be changed.'); }
    finally { setBusyKey(null); }
  };

  const isLinked = (unitId: string, objectiveId: string) => links.some((l) => l.unitId === unitId && l.objectiveId === objectiveId);
  // Every suggested goal not yet linked, unit by unit; the teacher can unlink any afterwards.
  const pending = result ? units.flatMap((unit) => (result.units.find((u) => u.unitNumber === unit.unitNumber)?.goalCodes ?? [])
    .map((code) => result.goals[code]).filter((g): g is { id: string; description: string } => Boolean(g))
    .filter((g) => !isLinked(unit.id, g.id)).map((g) => ({ unitId: unit.id, objectiveId: g.id }))) : [];
  const linkAll = async () => {
    setBusyKey('all'); setError(null);
    let linked = 0;
    try {
      for (const p of pending) { await termPlanCheckService.setLink(p.unitId, p.objectiveId, true); linked++; }
    } catch (e) {
      setError(`${linked} of ${pending.length} goals were linked. ${e instanceof Error ? e.message : 'The rest could not be linked.'}`);
    } finally { setBusyKey(null); onLinksChanged(); }
  };
  const linkedCodes = new Set(links.map((l) => l.code));
  const goal = (code: string) => result?.goals[code];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>3. Check my plan</CardTitle>
          <p className="text-sm text-text-muted mt-1">Compare the units with the official Cambridge learning goals for this subject and year.</p>
        </div>
        <Button onClick={() => void run()} isLoading={checking} disabled={!units.length} leftIcon={<ListChecks className="w-4 h-4" />}>
          {result ? 'Check again' : 'Check my plan'}
        </Button>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        {!units.length && <p className="text-sm text-text-muted">Add the units of the plan first.</p>}
        {checking && <p className="text-sm text-text-muted">Checking against the curriculum. This can take up to a minute.</p>}
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        {result && <>
          <div role="status" className="text-sm rounded-lg border border-warning-border bg-warning-tint text-warning-text p-3 space-y-1">
            <p className="font-semibold">These are AI suggestions and can be wrong.</p>
            <p>Read each one against the goal's wording before linking it. Nothing changes in your plan unless you press "Link to this unit".</p>
            <p>You and the school decide the order of topics. The curriculum says what to teach in the year, not in which term.</p>
            {result.ignoredCodes > 0 && <p>{result.ignoredCodes} suggested code(s) were not official goals and were left out.</p>}
          </div>
          {result.summary && <p className="text-sm text-ink">{result.summary}</p>}
          {canEdit && pending.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
            <Button size="sm" isLoading={busyKey === 'all'} disabled={busyKey !== null} onClick={() => void linkAll()} leftIcon={<Link2 className="w-4 h-4" />}>
              Link all {pending.length} suggestions
            </Button>
            <span className="text-sm text-text-muted">Then unlink any that do not fit your plan.</span>
          </div>}

          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-label="Your plan" className="space-y-3">
              <h3 className="font-semibold text-ink">Your plan · {result.subjectName}, Year {result.year}</h3>
              {units.map((unit) => {
                const suggestion = result.units.find((u) => u.unitNumber === unit.unitNumber);
                const unitLinks = links.filter((l) => l.unitId === unit.id);
                const suggested = (suggestion?.goalCodes ?? []).filter((code) => !unitLinks.some((l) => l.code === code));
                return <div key={unit.id} className="rounded-xl border border-line p-3 space-y-2">
                  <p className="font-semibold text-ink">Unit {unit.unitNumber}: {unit.title} <span className="font-normal text-text-muted">· weeks {unit.weekStart}–{unit.weekEnd}</span></p>
                  {unit.learningFocus && <p className="text-sm text-text-muted">{unit.learningFocus}</p>}
                  {unitLinks.length > 0 && <ul className="space-y-1">{unitLinks.map((l) => <li key={l.objectiveId} className="text-sm flex items-start gap-2">
                    <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden />
                    <span className="flex-1"><span className="font-mono font-bold text-primary">{l.code}</span> {l.description}</span>
                    {canEdit && <Button variant="ghost" size="sm" disabled={busyKey !== null} onClick={() => void setLink(unit.id, l.objectiveId, false)}
                      leftIcon={<Unlink className="w-3.5 h-3.5" />} aria-label={`Unlink ${l.code} from unit ${unit.unitNumber}`}>Unlink</Button>}
                  </li>)}</ul>}
                  {suggested.length > 0 && <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Suggested goals</p>
                    <ul className="space-y-1">{suggested.map((code) => {
                      const g = goal(code);
                      if (!g) return null;
                      return <li key={code} className="text-sm flex items-start gap-2">
                        <span className="flex-1"><span className="font-mono font-bold text-primary">{code}</span> {g.description}</span>
                        {canEdit && <Button variant="outline" size="sm" isLoading={busyKey === `${unit.id}:${g.id}`} disabled={busyKey !== null || isLinked(unit.id, g.id)}
                          onClick={() => void setLink(unit.id, g.id, true)} leftIcon={<Link2 className="w-3.5 h-3.5" />} aria-label={`Link ${code} to unit ${unit.unitNumber}`}>Link to this unit</Button>}
                      </li>;
                    })}</ul>
                  </div>}
                  {suggestion?.note && <p className="text-sm text-text-muted italic">{suggestion.note}</p>}
                  {!suggestion && <p className="text-sm text-text-muted">No suggestion was given for this unit.</p>}
                </div>;
              })}
            </section>

            <section aria-label="Suggestions" className="space-y-3 lg:sticky lg:top-4 lg:self-start">
              <h3 className="font-semibold text-ink">Suggestions</h3>
              {(result.timing.length > 0 || result.order.length > 0) && <div className="rounded-xl border border-line p-3 space-y-2 text-sm">
                {result.timing.length > 0 && <div><p className="font-semibold">Timing</p><ul className="list-disc pl-5">{result.timing.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
                {result.order.length > 0 && <div><p className="font-semibold">Order of units</p><ul className="list-disc pl-5">{result.order.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
              </div>}
              {(() => {
                const open = result.notCovered.filter((c) => !linkedCodes.has(c));
                const otherTerm = open.filter((c) => result.elsewhere[c]?.length);
                const nowhere = open.filter((c) => !result.elsewhere[c]?.length);
                return <>
                  <div className="rounded-xl border border-line p-3 space-y-2 text-sm">
                    <p className="font-semibold">Not planned anywhere yet ({nowhere.length})</p>
                    <p className="text-text-muted">Goals of the year that are not in this plan or in this class's other term plans. You choose the term for them.</p>
                    <ul className="space-y-1 max-h-96 overflow-y-auto">{nowhere.map((code) => <li key={code}>
                      <span className="font-mono font-bold text-primary">{code}</span> {goal(code)?.description}</li>)}</ul>
                  </div>
                  {otherTerm.length > 0 && <div className="rounded-xl border border-line p-3 space-y-2 text-sm">
                    <p className="font-semibold">Planned in another term ({otherTerm.length})</p>
                    <ul className="space-y-1 max-h-64 overflow-y-auto">{otherTerm.map((code) => <li key={code}>
                      <span className="font-mono font-bold text-primary">{code}</span> {goal(code)?.description}
                      <span className="block text-xs text-text-muted">{result.elsewhere[code].join(', ')}</span></li>)}</ul>
                  </div>}
                </>;
              })()}
            </section>
          </div>
        </>}
      </CardContent>
    </Card>
  );
};
