import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { resourceLibraryService, type ResourceRemovalRequest } from './resourceLibraryService';

/**
 * Removing a library resource. A teacher asks and gives a reason; school
 * leadership decides, or removes directly. Removed resources are archived.
 * `leadership` only chooses which controls show; the server enforces who may act.
 */
export const ResourceRemovalControls: React.FC<{
  resourceId: string;
  title: string;
  leadership: boolean;
  pending?: ResourceRemovalRequest;
  disabled?: boolean;
  onChanged: () => void | Promise<void>;
}> = ({ resourceId, title, leadership, pending, disabled, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await action(); setOpen(false); setReason(''); await onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'That could not be done. Please try again.'); }
    finally { setBusy(false); }
  };
  const submit = () => {
    if (!reason.trim()) { setError('Give a reason first.'); return; }
    void run(() => leadership ? resourceLibraryService.removeResource(resourceId, reason) : resourceLibraryService.requestRemoval(resourceId, reason));
  };

  if (pending) return (
    <div className="text-sm space-y-2">
      <p className="text-warning-text">Removal requested: {pending.reason}</p>
      {leadership ? <div className="flex gap-2">
        <Button variant="outline" size="sm" isLoading={busy} disabled={disabled} onClick={() => void run(() => resourceLibraryService.decideRemoval(pending.id, 'remove'))}>Remove from library</Button>
        <Button variant="ghost" size="sm" disabled={busy || disabled} onClick={() => void run(() => resourceLibraryService.decideRemoval(pending.id, 'keep'))}>Keep it</Button>
      </div> : <p className="text-text-muted">Waiting for school leadership to decide.</p>}
      {error && <p role="alert" className="text-critical-text">{error}</p>}
    </div>
  );

  return open ? (
    <div className="text-sm space-y-2">
      <label className="block font-medium">Why should “{title}” be removed?
        <input aria-label={`Reason for removing ${title}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="For example, saved twice by mistake" className="block mt-1 w-full border border-line-field rounded-lg p-2 font-normal" />
      </label>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" isLoading={busy} onClick={submit}>{leadership ? 'Remove from library' : 'Send request'}</Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setOpen(false); setReason(''); setError(null); }}>Cancel</Button>
      </div>
      {error && <p role="alert" className="text-critical-text">{error}</p>}
    </div>
  ) : (
    <Button variant="ghost" size="sm" disabled={disabled} onClick={() => setOpen(true)}>{leadership ? 'Remove' : 'Ask to remove'}</Button>
  );
};
