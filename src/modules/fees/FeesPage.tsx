import React, { useState, useEffect } from 'react';
import { financeService } from '../finance/financeService';
import { StudentFeeAccount, StudentFeeStatement, FeePayment } from '../../types/domain';
import { StatCard } from '../../components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatCurrency } from '../../lib/utils';
import { DollarSign, Upload, Search, CheckCircle2, AlertCircle, PlusCircle, Receipt, X, FileText, Wallet } from 'lucide-react';
import { moneyShort } from '../schoolReports/schoolReportsService';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { useToast } from '../../components/ui/Toast';
import { studentService, StudentDirectoryRow } from '../students/studentService';

interface PupilOption {
  id: string;
  name: string;
  admissionNumber: string;
  className: string;
}

export const FeesPage: React.FC = () => {
  const navigate = useNavigate();
  const { schoolId } = useAuth();
  const toast = useToast();
  const [accounts, setAccounts] = useState<StudentFeeAccount[]>([]);
  const [pupils, setPupils] = useState<PupilOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [pageError, setPageError] = useState<string | null>(null);

  // Modals state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeStatement, setActiveStatement] = useState<StudentFeeStatement | null>(null);
  const [lastReceipt, setLastReceipt] = useState<FeePayment | null>(null);
  const [unallocatedCredit, setUnallocatedCredit] = useState<number | null>(null);

  // Form state for rapid intake
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [amount, setAmount] = useState('');
  const [channel, setChannel] = useState<FeePayment['paymentChannel']>('bank_deposit');
  const [reference, setReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  async function loadData() {
    try {
      setIsLoading(true);
      setPageError(null);
      if (!schoolId) {
        setPageError('No school selected. Sign in to load fee accounts.');
        setAccounts([]);
        setPupils([]);
        return;
      }
      const [accs, dir, unalloc] = await Promise.all([
        financeService.getStudentFeeAccounts(schoolId, ''),
        studentService.getStudentDirectory(schoolId),
        financeService.getUnallocatedCredit(schoolId),
      ]);
      setAccounts(accs);
      setUnallocatedCredit(unalloc);
      const opts = dir.map((d: StudentDirectoryRow) => ({
        id: d.studentId,
        name: d.fullName,
        admissionNumber: d.admissionNumber,
        className: d.className,
      }));
      setPupils(opts);
      // Never auto-pick a pupil — operator must choose every payment.
      setSelectedStudentId((prev) => (opts.some((o) => o.id === prev) ? prev : ''));
    } catch (err) {
      console.error('Failed to load fee accounts', err);
      setPageError('Could not load fee accounts. Please retry.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  const totalAssessed = accounts.reduce((sum, a) => sum + a.assessedAmount, 0);
  const totalCollected = accounts.reduce((sum, a) => sum + a.paidAmount, 0);
  const totalCashReceived = unallocatedCredit == null ? null : totalCollected + unallocatedCredit;
  const totalOutstanding = accounts.reduce((sum, a) => sum + a.balance, 0);
  const clearancePercentage = totalAssessed > 0 ? ((totalCollected / totalAssessed) * 100).toFixed(1) : '0';

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setPaymentError(null);
      if (!schoolId) throw new Error('No school selected. Sign in before recording payments.');
      if (!selectedStudentId) throw new Error('Select an enrolled pupil before recording payments.');
      if (!paymentDate) throw new Error('Enter the bank / mobile-money transaction date.');
      if (!amount || Number(amount) <= 0) throw new Error('Enter the payment amount.');
      const needsProviderRef = channel !== 'cash';
      if (needsProviderRef && !reference.trim()) {
        throw new Error('Enter the bank / mobile-money slip or transaction reference.');
      }
      const pmt = await financeService.recordPayment({
        schoolId,
        studentId: selectedStudentId,
        amount: parseFloat(amount) || 0,
        paymentDate,
        paymentChannel: channel,
        paymentReference: reference.trim() || undefined,
        payerName,
        payerPhone,
        notes,
      });

      setLastReceipt(pmt);
      setShowPaymentModal(false);
      // Never reuse the previous slip on the next entry.
      setAmount('');
      setReference('');
      setPayerName('');
      setPayerPhone('');
      setNotes('');
      setPaymentDate('');
      setSelectedStudentId('');
      await loadData();
      toast.success(
        'Payment recorded',
        `Receipt ${pmt.paymentReference || pmt.id} · ${formatCurrency(pmt.amount)} allocated automatically.`
      );
    } catch (err: any) {
      setPaymentError(err?.message || 'Failed to record payment');
      toast.error('Payment not recorded', err?.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenStatement = async (studentId: string) => {
    const stmt = await financeService.getStudentFeeStatement(studentId);
    setActiveStatement(stmt);
  };

  if (isLoading && accounts.length === 0) {
    return <LoadingState variant="table" rows={8} label="Loading fee accounts & clearance ledgers..." />;
  }

  const filteredAccounts = accounts.filter((acc) => {
    const s = pupils.find((st) => st.id === acc.studentId);
    const text = `${s?.name || ''} ${s?.admissionNumber || ''} ${s?.className || ''}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {pageError && (
        <div role="alert" className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-sm text-rose-800">
          {pageError}
        </div>
      )}
      {/* Top Header & Actions */}
      <PageHeader
        eyebrow="Money"
        title="School fees"
        description="What each family has been charged, what they have paid, and who still owes."
        actions={
          <>
            <Button
              variant="accent"
              leftIcon={<PlusCircle className="w-4 h-4" />}
              onClick={() => {
                setLastReceipt(null);
                setShowPaymentModal(true);
              }}
            >
              Record Payment
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Upload className="w-4 h-4" />}
              onClick={() => navigate('/fees/import')}
            >
              Import a bank or mobile money statement
            </Button>
          </>
        }
      />

      {/* Success Notification Banner on Payment */}
      {lastReceipt && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Payment Recorded Successfully • Receipt #{lastReceipt.receiptNumber}
              </p>
              <p className="text-xs text-emerald-700">
                Amount: {formatCurrency(lastReceipt.amount)} via {lastReceipt.paymentChannel} (Ref: {lastReceipt.paymentReference}). Allocated automatically against student charges.
              </p>
            </div>
          </div>
          <button
            onClick={() => setLastReceipt(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-medium p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* P2 — financial truth hierarchy: cash in hand first, then allocation split */}
      <section aria-label="Cash and allocation summary" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-1 rounded-2xl border border-line-decorative bg-surface-tint p-5 shadow-[var(--elev-1)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                Fees received
              </span>
              <Wallet className="w-4 h-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {totalCashReceived == null ? 'Unknown (credit load failed)' : formatCurrency(totalCashReceived)}
            </p>
            <p className="mt-1 text-xs text-slate-500">By bank and mobile money this term</p>
          </div>
          <StatCard
            label="Matched to fees"
            value={formatCurrency(totalCollected)}
            subValue={`${clearancePercentage}% of all fees paid`}
            icon={CheckCircle2}
            iconColor="text-emerald-600"
          />
          <StatCard
            label="Paid in advance"
            value={unallocatedCredit == null ? 'Unknown' : formatCurrency(unallocatedCredit)}
            subValue="Extra paid by families, not yet used"
            icon={Receipt}
            iconColor="text-amber-600"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <StatCard
            label="Total fees charged"
            value={formatCurrency(totalAssessed)}
            subValue="This term"
            icon={DollarSign}
          />
          <StatCard
            label="Still owed"
            value={formatCurrency(totalOutstanding)}
            subValue="By families who have not paid in full"
            icon={AlertCircle}
            iconColor="text-red-600"
          />
        </div>
      </section>

      {/* Unallocated credit: money received but not matched to any bill line */}
      {unallocatedCredit != null && unallocatedCredit > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            <strong>{formatCurrency(unallocatedCredit)}</strong> received from parents is not yet matched to any bill
            line (typically overpayment or a payment that arrived before fees were billed). It is kept as credit on the
            pupil's account — allocate it from the pupil's statement or refund at the office.
          </span>
        </div>
      )}

      {/* Accounts Ledger Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Each pupil</CardTitle>
            <CardDescription>
              Fees charged, paid and still owed. Open a statement to see every payment.
            </CardDescription>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search student, class, admission..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </CardHeader>

        <CardContent>
          {/* Phones: what each pupil still owes, one row each; tap for the account. */}
          <ul className="sm:hidden divide-y divide-slate-100 -my-2">
            {filteredAccounts.map((acc) => {
              const s = pupils.find((st) => st.id === acc.studentId);
              return (
                <li key={acc.id} className="flex items-center gap-3 py-3">
                  <Link to={`/fees/${acc.studentId}`} className="flex-1 min-w-0 no-underline">
                    <span className="block font-semibold text-primary truncate">{s?.name || 'Student'}</span>
                    <span className="block text-xs text-slate-500 truncate">{s?.className || '—'} · paid {moneyShort(acc.paidAmount)} of {moneyShort(acc.assessedAmount)}</span>
                  </Link>
                  <span className={`shrink-0 text-right font-bold ${acc.balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {acc.assessedAmount <= 0 ? <span className="text-xs font-semibold text-slate-500">Not yet billed</span> : acc.balance > 0 ? formatCurrency(acc.balance) : 'Cleared'}
                  </span>
                  <button onClick={() => handleOpenStatement(acc.studentId)} aria-label={`Statement for ${s?.name || 'this pupil'}`}
                    className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-100 text-slate-700">
                    <FileText className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-y border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4 text-right">Assessed</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.map((acc) => {
                  const s = pupils.find((st) => st.id === acc.studentId);
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/fees/${acc.studentId}`}
                          className="font-semibold text-primary hover:underline block"
                        >
                          {s?.name || 'Student'}
                        </Link>
                        <span className="text-xs text-slate-500 font-mono">
                          {s?.admissionNumber || '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {s?.className || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-slate-600">
                        {formatCurrency(acc.assessedAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-emerald-700">
                        {formatCurrency(acc.paidAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                        {acc.balance > 0 ? (
                          <span className="text-rose-600">{formatCurrency(acc.balance)}</span>
                        ) : (
                          <span className="text-emerald-600">UGX 0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill
                          status={
                            acc.assessedAmount <= 0
                              ? 'neutral'
                              : acc.clearanceStatus === 'cleared'
                              ? 'success'
                              : acc.clearanceStatus === 'partial'
                              ? 'warning'
                              : 'critical'
                          }
                          label={
                            acc.assessedAmount <= 0
                              ? 'Not yet billed'
                              : acc.clearanceStatus === 'cleared'
                              ? 'Cleared'
                              : acc.clearanceStatus === 'partial'
                              ? 'Partial'
                              : 'Overdue'
                          }
                        />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleOpenStatement(acc.studentId)}
                          className="inline-flex items-center gap-1 min-h-[32px] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-primary bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" /> Statement
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Record Payment Fast Intake Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold text-slate-900">Record Fee Payment</h3>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Select Student
                </label>
                  {pupils.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No enrolled pupils found. Admit and enrol pupils before recording payments.
                    </p>
                  ) : (
                  <select
                    required
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full text-sm border border-line-field rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  >
                    <option value="">— Select pupil —</option>
                    {pupils.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.admissionNumber} — {s.className})
                      </option>
                    ))}
                  </select>
                  )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Amount (UGX)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    step="500"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full text-sm font-semibold border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Payment Channel
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as any)}
                    className="w-full text-sm border border-line-field rounded-lg p-2.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  >
                    <option value="bank_deposit">Bank Deposit</option>
                    <option value="mobile_money">MTN / Airtel Mobile Money</option>
                    <option value="bank_transfer">Electronic Funds Transfer</option>
                    <option value="cash">Cash Voucher</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Transaction date
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full text-sm border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Reference / Slip / TxID
                </label>
                <input
                  type="text"
                  placeholder="e.g. BNK-123498 or MM-881920"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full text-sm border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Payer Name
                  </label>
                  <input
                    type="text"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    className="w-full text-sm border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Payer Phone
                  </label>
                  <input
                    type="tel"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    className="w-full text-sm border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Payment Reference / Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Term 1 tuition payment"
                  className="w-full text-sm border border-line-field bg-white rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100 text-xs text-emerald-800">
                <span className="font-semibold">Automated Allocation:</span> Payment will allocate against the oldest outstanding charges (Tuition first, then Catering, then Clubs). Excess amount will be retained as unallocated credit.
              </div>

              {paymentError && (
                <div role="alert" className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-xs text-rose-800">
                  {paymentError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <Button variant="secondary" onClick={() => setShowPaymentModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" isLoading={isSubmitting}>
                  Confirm & Allocate Payment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Fee Statement Modal */}
      {activeStatement && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-6 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{activeStatement.studentName}</h3>
                <p className="text-xs text-slate-500">
                  Admission: {activeStatement.admissionNumber} • {activeStatement.className}
                </p>
                <Link
                  to={`/fees/${activeStatement.studentId}`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Open full fee profile →
                </Link>
              </div>
              <button
                onClick={() => setActiveStatement(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Charges Breakdown */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Assessed Term Charges
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Fee Item</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3 text-right">Paid</th>
                      <th className="p-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeStatement.charges.map((chg) => (
                      <tr key={chg.id}>
                        <td className="p-3 font-medium text-slate-900">{chg.description}</td>
                        <td className="p-3 text-right">{formatCurrency(chg.amount)}</td>
                        <td className="p-3 text-right text-emerald-700 font-semibold">{formatCurrency(chg.paidAmount)}</td>
                        <td className="p-3 text-right font-bold text-slate-900">
                          {chg.balance > 0 ? (
                            <span className="text-rose-600">{formatCurrency(chg.balance)}</span>
                          ) : (
                            <span className="text-emerald-600">UGX 0</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment History */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Recorded Payments & Receipts
              </h4>
              {activeStatement.payments.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No payments recorded yet for this student.</p>
              ) : (
                <div className="space-y-2">
                  {activeStatement.payments.map((p) => (
                    <div key={p.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900 block">
                          Receipt #{p.receiptNumber} • {formatCurrency(p.amount)}
                        </span>
                        <span className="text-slate-500">
                          {p.paymentDate} via {p.paymentChannel} (Ref: {p.paymentReference})
                        </span>
                      </div>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px] uppercase">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Statement Summary Banner */}
            <div className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 uppercase tracking-wider block">Total Outstanding Balance</span>
                <span className="text-xl font-bold text-white">
                  {formatCurrency(activeStatement.balance)}
                </span>
              </div>
              <StatusPill
                status={activeStatement.clearanceStatus === 'cleared' ? 'success' : 'critical'}
                label={activeStatement.clearanceStatus.toUpperCase()}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
