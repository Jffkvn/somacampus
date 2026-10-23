import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { useChildOverview, useChildren, useSelectedChild } from '../family';
import { ChildSwitcher, ErrorNote, LoadingCards, PageTitle, Panel, Section, dayLabel, money } from '../ui';

const channelText: Record<string, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile money',
  bank_transfer: 'Bank',
  cheque: 'Cheque',
};

/** The child's fee statement: what the school charged and the payments it has received. */
export const ParentFees: React.FC = () => {
  const { schoolId } = useAuth();
  const kids = useChildren(schoolId);
  const child = useSelectedChild(kids.data);
  const overview = useChildOverview(schoolId, child?.studentId ?? null);
  const finance = overview.data?.finance ?? null;
  const currency = finance?.charges[0]?.currency ?? 'UGX';
  const paidShare = finance && finance.totalAssessed > 0 ? Math.min(100, Math.round((finance.totalPaid / finance.totalAssessed) * 100)) : 0;

  return (
    <div className="space-y-5 phone-rise">
      <PageTitle>Fees</PageTitle>
      {kids.error && <ErrorNote>{kids.error}</ErrorNote>}
      {kids.data && <ChildSwitcher kids={kids.data} selectedId={child?.studentId ?? null} />}
      {overview.error && <ErrorNote>{overview.error}</ErrorNote>}
      {child && !overview.data && !overview.error && <LoadingCards count={2} />}

      {overview.data && !finance && (
        <Panel>
          <p className="font-bold text-ink">No fee statement yet</p>
          <p className="text-sm text-text-muted mt-1">When the bursar records charges and payments for {child?.name}, they show here.</p>
        </Panel>
      )}

      {finance && (
        <>
          <div className="rounded-[26px] p-5 text-white" style={{ background: 'linear-gradient(135deg,#1A8A84,#0F6B6B 55%,#0B5656)' }}>
            <p className="text-sm font-semibold text-white/80">Balance</p>
            <p className="text-[32px] font-extrabold tracking-tight tabular-nums mt-0.5">{finance.balance > 0 ? money(finance.balance, currency) : 'Fully paid'}</p>
            <div className="h-2.5 rounded-full bg-white/20 mt-4 overflow-hidden">
              <div className="h-full rounded-full bg-[#FFC83D]" style={{ width: `${paidShare}%` }} />
            </div>
            <div className="flex justify-between text-sm text-white/80 mt-2">
              <span>Paid {money(finance.totalPaid, currency)}</span>
              <span>of {money(finance.totalAssessed, currency)}</span>
            </div>
          </div>

          <Section title="Charges">
            <Panel className="divide-y divide-line/60 py-1">
              {finance.charges.map((c) => (
                <div key={c.id} className="flex items-center gap-3 py-3">
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-ink">{c.description}</span>
                    <span className="block text-xs text-text-muted">{c.dueDate ? `Due ${dayLabel(c.dueDate)}` : ''}{c.balance > 0 ? ` · ${money(c.balance, c.currency)} left` : ' · paid'}</span>
                  </span>
                  <b className="tabular-nums text-ink">{money(c.amount, c.currency)}</b>
                </div>
              ))}
              {finance.charges.length === 0 && <p className="py-3 text-sm text-text-muted">No charges recorded.</p>}
            </Panel>
          </Section>

          <Section title="Payments the school has received">
            <Panel className="divide-y divide-line/60 py-1">
              {finance.payments.map((p) => (
                <div key={p.id} className="flex items-center gap-3 py-3">
                  <span className="w-9 h-9 rounded-full bg-success-tint text-success-text grid place-items-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-ink">{dayLabel(p.paymentDate)}</span>
                    <span className="block text-xs text-text-muted">
                      {channelText[p.paymentChannel] ?? p.paymentChannel}
                      {p.receiptNumber ? ` · receipt ${p.receiptNumber}` : ''}
                    </span>
                  </span>
                  <b className="tabular-nums text-success-text">{money(p.amount, p.currency)}</b>
                </div>
              ))}
              {finance.payments.length === 0 && <p className="py-3 text-sm text-text-muted">No payments recorded yet.</p>}
            </Panel>
          </Section>
          <p className="text-sm text-text-muted">Pay the way you do today. The bursar records it, and it shows here.</p>
        </>
      )}
    </div>
  );
};
