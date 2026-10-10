import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { financeService } from '../finance/financeService';
import { studentService } from '../students/studentService';
import type { StudentFeeStatement } from '../../types/domain';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { formatCurrency } from '../../lib/utils';
import { ArrowLeft, Printer, Receipt, AlertCircle } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';

interface ClubRow {
  activityName: string;
  status: string;
  chargeAmount: number | null;
  clearance: string;
}

/**
 * Pupil fee dossier: identity, totals, charges, payments + receipts,
 * club enrolments with charge/clearance, printable statement.
 */
export const FeeProfilePage: React.FC = () => {
  const { studentId } = useParams<{ studentId: string }>();
  const { schoolId } = useAuth();
  const schoolIdentity = useSchoolIdentity(schoolId);
  const [statement, setStatement] = useState<StudentFeeStatement | null>(null);
  const [statementContext, setStatementContext] = useState<{
    studentId: string;
    schoolId: string | null;
  } | null>(null);
  const [clubs, setClubs] = useState<ClubRow[]>([]);
  const [className, setClassName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    // Clear statement immediately on context change to prevent stale display
    setStatement(null);
    setStatementContext(null);
    setClubs([]);
    setClassName('');
    setIsLoading(true);
    setError(null);

    (async () => {
      try {
        if (!studentId) throw new Error('No pupil selected.');
        const [stmt, dir] = await Promise.all([
          financeService.getStudentFeeStatement(studentId),
          schoolId ? studentService.getStudentDirectory(schoolId) : Promise.resolve([]),
        ]);
        if (!isCurrent) return;
        if (!stmt) throw new Error('No fee record found for this pupil.');
        const studentClubs = await financeService.getStudentClubEnrolments(studentId);
        if (!isCurrent) return;

        setStatement(stmt);
        setStatementContext({ studentId, schoolId: schoolId ?? null });
        setClassName(dir.find((d) => d.studentId === studentId)?.className ?? stmt.className);
        setClubs(studentClubs);
        setIsLoading(false);
      } catch (err) {
        if (!isCurrent) return;
        setError(err instanceof Error ? err.message : 'Could not load fee profile.');
        setIsLoading(false);
      }
    })();

    return () => {
      isCurrent = false;
    };
  }, [studentId, schoolId]);

  // Strict verification check: loaded school identity must be verified, have a non-empty name,
  // and match BOTH the active student route and the school context that produced the loaded statement.
  const isSchoolVerified =
    schoolIdentity.status === 'verified' &&
    Boolean(schoolIdentity.schoolId) &&
    Boolean(schoolIdentity.name && schoolIdentity.name.trim().length > 0) &&
    statementContext !== null &&
    statementContext.studentId === studentId &&
    statementContext.schoolId === schoolIdentity.schoolId;

  const handlePrint = () => {
    if (!isSchoolVerified) return;
    window.print();
  };

  if (isLoading) return <LoadingState label="Loading pupil fee profile..." />;
  if (error || !statement) {
    return (
      <div className="space-y-4">
        <Link to="/fees">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1" /> Fee Accounts
          </Button>
        </Link>
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-800">
          {error ?? 'No fee record found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-3 animate-in fade-in duration-300">
      {/* Printable Official School Statement Letterhead (print only) */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-3">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary text-white font-bold flex items-center justify-center text-sm">
              {isSchoolVerified
                ? (schoolIdentity.code || schoolIdentity.name!.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase())
                : 'SCH'}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                {isSchoolVerified ? schoolIdentity.name : 'School Identity Unavailable / Unverified'}
              </h1>
              <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                Official Pupil Fee Statement & Ledger
              </p>
              {!isSchoolVerified && (
                <p className="text-[10px] font-bold text-rose-700 uppercase mt-0.5">
                  Unverified Statement — Official School Authority Not Verified
                </p>
              )}
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p>
              Pupil: <span className="font-bold text-slate-900">{statement.studentName}</span>
            </p>
            <p>
              Admission No:{' '}
              <span className="font-semibold text-slate-900">{statement.admissionNumber}</span>
            </p>
            {className && (
              <p>
                Class: <span className="font-semibold text-slate-900">{className}</span>
              </p>
            )}
            <p className="mt-0.5 text-[10px] text-slate-400">
              Printed on:{' '}
              {new Date().toLocaleDateString('en-UG', { dateStyle: 'medium' })}
            </p>
          </div>
        </div>
      </div>

      {/* Screen Warning Notice for Unverified School Context */}
      {!isSchoolVerified && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            {schoolIdentity.status === 'loading'
              ? 'Verifying school identity… Official statement printing is disabled while loading.'
              : schoolIdentity.status === 'unavailable'
              ? 'Official school statements cannot be issued without verified school authority. Please sign in with an authorized school account.'
              : 'School context mismatch: This statement does not match the active verified school identity.'}
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link to="/fees">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1" /> Fee Accounts
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">{statement.studentName}</h1>
            <p className="text-xs text-slate-500">
              {statement.admissionNumber}
              {className ? ` • ${className}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill
            status={statement.clearanceStatus === 'cleared' ? 'success' : statement.clearanceStatus === 'partial' ? 'warning' : 'critical'}
            label={statement.clearanceStatus}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePrint}
            disabled={!isSchoolVerified}
            title={!isSchoolVerified ? 'School identity unverified or mismatched — printing blocked' : 'Print statement'}
          >
            <Printer className="w-4 h-4 mr-1" /> Print statement
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:gap-2">
        <Card className="print:shadow-none print:border-slate-200">
          <CardContent className="print:py-2 print:px-3">
            <p className="text-xs font-bold text-slate-500 uppercase">Assessed</p>
            <p className="text-2xl print:text-xl font-extrabold text-slate-900">{formatCurrency(statement.totalAssessed)}</p>
          </CardContent>
        </Card>
        <Card className="print:shadow-none print:border-slate-200">
          <CardContent className="print:py-2 print:px-3">
            <p className="text-xs font-bold text-slate-500 uppercase">Paid</p>
            <p className="text-2xl print:text-xl font-extrabold text-emerald-700">{formatCurrency(statement.totalPaid)}</p>
          </CardContent>
        </Card>
        <Card className="print:shadow-none print:border-slate-200">
          <CardContent className="print:py-2 print:px-3">
            <p className="text-xs font-bold text-slate-500 uppercase">Balance</p>
            <p className={`text-2xl print:text-xl font-extrabold ${statement.balance > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {formatCurrency(statement.balance)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="print:shadow-none print:border-slate-200">
        <CardHeader className="print:py-2 print:px-3">
          <CardTitle className="print:text-sm">Charges</CardTitle>
          <CardDescription className="print:hidden">Assessed term charges with amounts paid and owing.</CardDescription>
        </CardHeader>
        <CardContent className="print:py-2 print:px-3">
          {statement.charges.length === 0 ? (
            <p className="text-sm text-slate-500">No charges assessed yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="p-3 print:py-1.5 print:px-2">Fee item</th>
                    <th className="p-3 print:py-1.5 print:px-2 text-right">Amount</th>
                    <th className="p-3 print:py-1.5 print:px-2 text-right">Paid</th>
                    <th className="p-3 print:py-1.5 print:px-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statement.charges.map((c) => (
                    <tr key={c.id}>
                      <td className="p-3 print:py-1.5 print:px-2 font-medium text-slate-900">{c.description}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-right">{formatCurrency(c.amount)}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-right text-emerald-700 font-semibold">{formatCurrency(c.paidAmount)}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-right font-bold">{formatCurrency(c.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="print:shadow-none print:border-slate-200">
        <CardHeader className="print:py-2 print:px-3">
          <CardTitle className="print:text-sm">Payment history & receipts</CardTitle>
          <CardDescription className="print:hidden">Every recorded payment with receipt reference.</CardDescription>
        </CardHeader>
        <CardContent className="print:py-2 print:px-3">
          {statement.payments.length === 0 ? (
            <p className="text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {statement.payments.map((p) => (
                <div key={p.id} className="py-3 print:py-1.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <Receipt className="w-4 h-4 text-slate-400 mt-0.5 print:hidden" />
                    <div>
                      <p className="text-sm print:text-xs font-bold text-slate-900">{formatCurrency(p.amount)}</p>
                      <p className="text-xs print:text-[10px] text-slate-500">
                        {p.paymentDate} • {p.paymentChannel}
                        {p.receiptNumber ? ` • ${p.receiptNumber}` : ''}
                        {p.payerName ? ` • ${p.payerName}` : ''}
                      </p>
                      {p.unallocatedAmount > 0 && (
                        <p className="text-xs print:text-[10px] text-amber-700">
                          {formatCurrency(p.unallocatedAmount)} held as unallocated credit
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusPill status={p.status === 'fully_allocated' ? 'success' : 'warning'} label={p.status} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="print:shadow-none print:border-slate-200">
        <CardHeader className="print:py-2 print:px-3">
          <CardTitle className="print:text-sm">Clubs & activities</CardTitle>
          <CardDescription className="print:hidden">Enrolments with linked charges and operational clearance.</CardDescription>
        </CardHeader>
        <CardContent className="print:py-2 print:px-3">
          {clubs.length === 0 ? (
            <p className="text-sm text-slate-500">Not enrolled in any clubs or activities.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="p-3 print:py-1.5 print:px-2">Activity</th>
                    <th className="p-3 print:py-1.5 print:px-2">Status</th>
                    <th className="p-3 print:py-1.5 print:px-2 text-right">Charge</th>
                    <th className="p-3 print:py-1.5 print:px-2 text-center">Clearance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clubs.map((c, i) => (
                    <tr key={`${c.activityName}-${i}`}>
                      <td className="p-3 print:py-1.5 print:px-2 font-medium text-slate-900">{c.activityName}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-slate-600">{c.status}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-right">{c.chargeAmount == null ? '—' : formatCurrency(c.chargeAmount)}</td>
                      <td className="p-3 print:py-1.5 print:px-2 text-center">
                        <StatusPill
                          status={c.clearance === 'cleared' ? 'success' : c.clearance === 'not_cleared' ? 'critical' : 'warning'}
                          label={c.clearance}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Restrained Platform Attribution (Print only) */}
      <div className="hidden print:flex items-center justify-between pt-3 print:pt-2 border-t border-slate-200 text-[10px] text-slate-500">
        <span>Official Student Financial Record • {statement.studentName} ({statement.admissionNumber})</span>
        <span className="font-medium text-slate-600">Powered by SomaCampus</span>
      </div>
    </div>
  );
};
