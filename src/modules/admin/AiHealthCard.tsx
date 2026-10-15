import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';

interface Check { name: string; ok: boolean; problem?: string }

/**
 * Tells the principal or admin whether the school's AI is working, so a broken or
 * expired key is noticed before teachers meet errors. The check generates nothing.
 */
export const AiHealthCard: React.FC<{ schoolId: string }> = ({ schoolId }) => {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const run = useCallback(async () => {
    setChecking(true); setError(null);
    const { data, error: fnError } = await supabase.functions.invoke('ai-teaching-assistant', { body: { action: 'ai_health', payload: { schoolId } }, timeout: 40000 });
    if (fnError || !Array.isArray(data?.checks)) setError('The AI set-up could not be checked. The AI service itself may be down.');
    else setChecks(data.checks as Check[]);
    setChecking(false);
  }, [schoolId]);
  useEffect(() => { void run(); }, [run]);

  const broken = checks?.filter((c) => !c.ok) ?? [];
  const failing = Boolean(error) || broken.length > 0;
  return (
    <Card className={failing ? 'border-critical/30' : undefined}>
      <CardContent className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink flex items-center gap-2">
            {checks && !failing ? <CheckCircle2 className="w-5 h-5 text-success-text" aria-hidden /> : failing ? <AlertTriangle className="w-5 h-5 text-critical-text" aria-hidden /> : null}
            AI for teachers
          </h2>
          <Button variant="outline" size="sm" isLoading={checking} onClick={() => void run()}>Check again</Button>
        </div>
        {!checks && !error && <p className="text-sm text-text-muted">Checking…</p>}
        {checks && !failing && <p className="text-sm text-text-muted">Working: {checks.map((c) => c.name.split(' (')[0]).join(' and ')}.</p>}
        {failing && <div role="alert" className="text-sm space-y-2">
          {error && <p className="text-critical-text">{error}</p>}
          {broken.map((c) => <p key={c.name} className="text-critical-text"><span className="font-semibold">{c.name}:</span> {c.problem}</p>)}
          <p className="text-text-muted">Teachers will see errors when they use these until it is fixed. To fix a key: create a new key in the AI provider's account (with a long or no expiry), then in Supabase open Edge Functions, Secrets, and replace OPENAI_API_KEY. Then press "Check again".</p>
        </div>}
      </CardContent>
    </Card>
  );
};
