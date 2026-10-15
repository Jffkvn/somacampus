import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { setupStatusService, type SetupCheck } from './setupStatusService';

const ICON = { ok: CheckCircle2, attention: AlertTriangle, info: Info };
const TONE = { ok: 'text-success-text', attention: 'text-warning-text', info: 'text-text-muted' };

/** School set-up status for the principal or admin: what is missing, by name. */
export const SetupStatusCard: React.FC<{ schoolId: string }> = ({ schoolId }) => {
  const [checks, setChecks] = useState<SetupCheck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    setupStatusService.getStatus(schoolId).then(setChecks).catch((e) => setError(e instanceof Error ? e.message : 'The set-up could not be checked.'));
  }, [schoolId]);
  useEffect(() => { load(); }, [load]);

  const needs = checks?.filter((c) => c.state === 'attention').length ?? 0;
  return (
    <Card>
      <CardContent className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-ink">School set-up</h2>
            <p className="text-sm text-text-muted">{!checks ? 'Checking…' : needs ? `${needs} thing${needs === 1 ? '' : 's'} to finish before teachers can use SomaCampus fully.` : 'Everything teachers need is in place.'}</p>
          </div>
          <Button variant="outline" size="sm" onClick={load}>Check again</Button>
        </div>
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        {checks && <ul className="divide-y divide-line">
          {checks.map((c) => {
            const Icon = ICON[c.state];
            return <li key={c.id} className="py-2">
              <div className="flex items-start gap-2">
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${TONE[c.state]}`} aria-hidden />
                <div className="flex-1 text-sm">
                  <p><span className="font-semibold text-ink">{c.label}:</span> <span className="text-text-muted">{c.summary}</span></p>
                  {c.state !== 'ok' && c.fix && <p className="text-text-muted">{c.fix}</p>}
                  {c.items.length > 0 && <>
                    <button type="button" className="text-primary font-semibold text-sm min-h-9" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                      {open === c.id ? 'Hide' : `Show ${c.items.length === 1 ? 'which one' : `all ${c.items.length}`}`}
                    </button>
                    {open === c.id && <ul className="list-disc pl-5 text-text-muted">{c.items.map((i) => <li key={i}>{i}</li>)}</ul>}
                  </>}
                </div>
              </div>
            </li>;
          })}
        </ul>}
      </CardContent>
    </Card>
  );
};
