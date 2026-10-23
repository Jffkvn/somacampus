import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, HandCoins, Package, Plane, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { useToast } from '@/components/ui/Toast';
import { hrService } from '@/modules/hr/hrService';
import { inventoryService } from '@/modules/inventory/inventoryService';
import { useOnline } from '../usePhoneApp';
import { ErrorNote, LoadingCards, PageTitle, Panel, dayLabel, money } from '../ui';

export interface WaitingItem {
  id: string;
  kind: 'leave' | 'advance' | 'supplies';
  title: string;
  who: string;
  what: string;
  note: string;
}

const KIND: Record<WaitingItem['kind'], { label: string; icon: LucideIcon }> = {
  leave: { label: 'Leave', icon: Plane },
  advance: { label: 'Salary advance', icon: HandCoins },
  supplies: { label: 'Supplies', icon: Package },
};

/** Everything waiting for the head, oldest first, in plain words. */
export async function loadWaiting(schoolId: string): Promise<WaitingItem[]> {
  const [hr, stock] = await Promise.all([hrService.getPendingApprovals(schoolId), inventoryService.listStockRequests(schoolId, 'pending')]);
  return [
    ...hr.leaveRequests.map<WaitingItem>((l) => ({
      id: l.id, kind: 'leave', title: 'Leave', who: l.employeeName || 'A staff member',
      what: `${l.leaveTypeName ?? 'Leave'} · ${l.workingDays} day${l.workingDays === 1 ? '' : 's'}`,
      note: `${dayLabel(l.startDate)}${l.endDate !== l.startDate ? ` to ${dayLabel(l.endDate)}` : ''}${l.reason ? ` · ${l.reason}` : ''}`,
    })),
    ...hr.advances.map<WaitingItem>((a) => ({
      id: a.id, kind: 'advance', title: 'Salary advance', who: a.employeeName || 'A staff member',
      what: money(a.amount), note: `${a.numInstalments} instalment${a.numInstalments === 1 ? '' : 's'} of ${money(a.monthlyDeduction)}${a.reason ? ` · ${a.reason}` : ''}`,
    })),
    ...stock.map<WaitingItem>((r) => ({
      id: r.id, kind: 'supplies', title: 'Supplies', who: r.requesterName || 'A staff member',
      what: r.lines.map((l) => `${l.consumableName ?? 'Item'}, ${l.requestedQty}`).join('; ') || r.purpose,
      note: r.purpose,
    })),
  ];
}

/** A card that can be swiped right to approve or left to decline; the buttons do the same. */
const SwipeCard: React.FC<{ item: WaitingItem; busy: boolean; onApprove: () => void; onDecline: () => void }> = ({ item, busy, onApprove, onDecline }) => {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
  const K = KIND[item.kind];
  const end = () => {
    const s = start.current;
    start.current = null;
    if (s?.dragging && dx > 110) onApprove();
    else if (s?.dragging && dx < -110) onDecline();
    setDx(0);
  };
  return (
    <div className="relative rounded-[22px] overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-between px-6 font-extrabold text-white" aria-hidden="true"
        style={{ background: dx >= 0 ? 'var(--green)' : 'var(--coral)' }}>
        <span className="flex items-center gap-2"><Check className="w-6 h-6" /> Approve</span>
        <span className="flex items-center gap-2">Decline <X className="w-6 h-6" /></span>
      </div>
      <Panel
        className="relative touch-pan-y"
        style={{ transform: `translateX(${dx}px) rotate(${dx / 40}deg)`, transition: start.current?.dragging ? 'none' : 'transform .35s cubic-bezier(.32,.72,0,1)' }}
        onPointerDown={(e) => { if (!busy) start.current = { x: e.clientX, y: e.clientY, dragging: false }; }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          if (!s.dragging && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(e.clientY - s.y)) s.dragging = true;
          if (s.dragging) setDx(mx);
        }}
        onPointerUp={end}
        onPointerCancel={() => { start.current = null; setDx(0); }}
      >
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#E3F1EF] text-primary grid place-items-center shrink-0"><K.icon className="w-5 h-5" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{K.label}</span>
            <span className="block font-bold text-ink truncate">{item.who}</span>
          </span>
        </div>
        <div className="text-[17px] font-extrabold text-ink mt-3">{item.what}</div>
        {item.note && <div className="text-sm text-text-muted">{item.note}</div>}
        <div className="flex gap-2.5 mt-4">
          <button type="button" disabled={busy} onClick={onDecline} className="phone-press flex-1 min-h-12 rounded-2xl bg-slate-100 text-ink font-bold disabled:opacity-50">Decline</button>
          <button type="button" disabled={busy} onClick={onApprove} className="phone-press flex-1 min-h-12 rounded-2xl bg-primary text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-50">
            <Check className="w-5 h-5" aria-hidden="true" /> Approve
          </button>
        </div>
      </Panel>
    </div>
  );
};

export const WaitingScreen: React.FC = () => {
  const { schoolId, user } = useAuth();
  const toast = useToast();
  const online = useOnline();
  const [items, setItems] = useState<WaitingItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [declining, setDeclining] = useState<WaitingItem | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(() => {
    if (!schoolId) return;
    setError(null);
    loadWaiting(schoolId).then(setItems).catch((e) => setError(e instanceof Error ? e.message : 'What is waiting could not be loaded.'));
  }, [schoolId]);
  useEffect(load, [load]);

  const decide = async (item: WaitingItem, approve: boolean, why?: string) => {
    if (!online) { toast.error('Approvals need a connection', 'Try again when you have signal.'); return; }
    if (!user?.id) return;
    setBusy(item.id);
    try {
      if (item.kind === 'leave') await hrService.decideLeaveRequest(item.id, approve ? 'approved' : 'rejected', why, user.id);
      else if (item.kind === 'advance') await hrService.decideAdvanceRequest(item.id, approve ? 'active' : 'rejected', why, user.id);
      else if (approve) await inventoryService.approveStockRequest(item.id, user.id);
      else await inventoryService.rejectStockRequest(item.id, user.id, why ?? '');
      setItems((list) => (list ?? []).filter((i) => i.id !== item.id));
      toast.success(`${KIND[item.kind].label} ${approve ? 'approved' : 'declined'}`, item.who);
    } catch (e) {
      toast.error('Not saved', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  if (error) return <div className="space-y-4"><PageTitle>Waiting</PageTitle><ErrorNote>{error}</ErrorNote></div>;
  if (!items) return <LoadingCards count={3} />;

  return (
    <div className="space-y-4 phone-rise">
      <PageTitle>Waiting for you</PageTitle>
      {items.length === 0 ? (
        <Panel className="text-center py-8">
          <span className="w-14 h-14 mx-auto rounded-full bg-success-tint text-success-text grid place-items-center"><Check className="w-7 h-7" aria-hidden="true" /></span>
          <p className="font-bold text-ink mt-3">Nothing waiting</p>
          <p className="text-sm text-text-muted">Leave, advances and supply requests appear here.</p>
        </Panel>
      ) : (
        <>
          <p className="text-sm text-text-muted">Swipe right to approve, left to decline. Or use the buttons.</p>
          {items.map((i) => (
            <SwipeCard key={i.id} item={i} busy={busy === i.id}
              onApprove={() => void decide(i, true)}
              onDecline={() => { setDeclining(i); setReason(''); }} />
          ))}
        </>
      )}

      <OtherSignOffs />

      {declining && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end" role="dialog" aria-modal="true" aria-label="Reason for declining">
          <div className="w-full bg-white rounded-t-[28px] p-5 space-y-3" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}>
            <h2 className="text-lg font-extrabold text-ink">Decline {KIND[declining.kind].label.toLowerCase()} for {declining.who}?</h2>
            <label className="block">
              <span className="block text-sm font-bold text-ink mb-1">Reason (they will see it)</span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} autoFocus
                className="w-full rounded-2xl border border-line px-4 py-3" placeholder="For example: exams that week" />
            </label>
            <div className="flex gap-2.5">
              <button type="button" onClick={() => setDeclining(null)} className="phone-press flex-1 min-h-12 rounded-2xl bg-slate-100 font-bold">Cancel</button>
              <button type="button" disabled={reason.trim().length < 3}
                onClick={() => { const d = declining; setDeclining(null); void decide(d, false, reason.trim()); }}
                className="phone-press flex-1 min-h-12 rounded-2xl bg-[var(--coral)] text-white font-bold disabled:opacity-50">Decline</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/** Sign-offs that need their own page. */
const OtherSignOffs: React.FC = () => (
  <Panel className="py-1 divide-y divide-line/60">
    {[{ to: '/payroll', label: 'Payroll to check and finish' }, { to: '/administration/hr/approvals', label: 'All HR approvals' }].map((l) => (
      <Link key={l.to} to={l.to} className="phone-press flex items-center gap-3 py-3">
        <span className="flex-1 font-bold text-ink">{l.label}</span>
        <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
      </Link>
    ))}
  </Panel>
);
