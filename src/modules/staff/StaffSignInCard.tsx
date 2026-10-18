import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Printer, ShieldCheck, ShieldOff, RotateCcw, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { supabase } from '../../lib/supabase';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import {
  staffAccountService, STAFF_SIGN_IN_ROLES, roleLabel,
  type StaffSignInStatus, type StaffSignInRole, type LoginSlip,
} from './staffAccountService';
import { printLoginSlip } from './loginSlip';

interface Props {
  employeeId: string;
  staffName: string;
  defaultEmail: string | null;
  isTeacher: boolean;
  /** False once the staff member has left: a new sign-in cannot be created then. */
  isActive: boolean;
}

interface HistoryRow { action: string; done_at: string; done_by: string; role_id: string | null }

const ACTION_TEXT: Record<string, string> = {
  created: 'Sign-in created',
  password_reset: 'Password reset',
  turned_off: 'Sign-in turned off',
  turned_on: 'Sign-in turned on',
  password_changed: 'Chose their own password',
};

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Sign-in for a staff member, managed by the school's admin or principal: create it with a
 * temporary password and a printable login slip, reset a forgotten password, turn it off or on.
 */
export const StaffSignInCard: React.FC<Props> = ({ employeeId, staffName, defaultEmail, isTeacher, isActive }) => {
  const school = useSchoolIdentity();
  const [status, setStatus] = useState<StaffSignInStatus | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [role, setRole] = useState<StaffSignInRole>(isTeacher ? 'teacher' : 'admin');
  const [slip, setSlip] = useState<(LoginSlip & { isReset: boolean }) | null>(null);
  const [printBlocked, setPrintBlocked] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [s, h] = await Promise.all([
        staffAccountService.getStatus(employeeId),
        supabase.from('staff_sign_in_events').select('action, done_at, done_by, role_id')
          .eq('employee_id', employeeId).order('done_at', { ascending: false }).limit(5),
      ]);
      setStatus(s);
      if (h.error) throw new Error(`The sign-in history could not be loaded: ${h.error.message}`);
      const rows = (h.data ?? []) as HistoryRow[];
      setHistory(rows);
      const ids = [...new Set(rows.map((r) => r.done_by))];
      if (ids.length) {
        const { data } = await supabase.from('people').select('auth_user_id, first_name, last_name').in('auth_user_id', ids);
        setNames(Object.fromEntries((data ?? []).map((p: any) => [p.auth_user_id, `${p.first_name} ${p.last_name}`.trim()])));
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'The sign-in could not be loaded.');
    }
  }, [employeeId]);

  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(async () => {
    const r = await staffAccountService.createSignIn(employeeId, email, role);
    setShowCreate(false);
    setSlip({ email: r.email, temporaryPassword: r.temporaryPassword, isReset: false });
  });

  const reset = () => {
    if (!window.confirm(`Reset ${staffName}'s password? Their current password stops working and they get a new temporary one.`)) return;
    void run(async () => {
      const r = await staffAccountService.resetPassword(employeeId);
      setSlip({ email: r.email, temporaryPassword: r.temporaryPassword, isReset: true });
    });
  };

  const setOff = (off: boolean) => {
    if (off && !window.confirm(`Turn off ${staffName}'s sign-in? They will no longer be able to sign in. Their records stay.`)) return;
    void run(async () => { await staffAccountService.setTurnedOff(employeeId, off); });
  };

  const print = () => {
    if (!slip) return;
    const ok = printLoginSlip({
      staffName, schoolName: school.name ?? 'Your school', email: slip.email,
      temporaryPassword: slip.temporaryPassword, address: window.location.origin,
    });
    setPrintBlocked(!ok);
  };

  const signedIn = status?.hasSignIn ? status : null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-primary" />
          <span>SomaCampus sign-in</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {loadError && <p className="text-critical-text text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4" />{loadError}</p>}
        {!status && !loadError && <p className="text-text-muted text-xs">Checking sign-in…</p>}

        {status && !status.hasSignIn && (
          <div className="space-y-3">
            <p className="text-ink">{staffName} cannot sign in to SomaCampus yet.</p>
            {isActive ? (
              <Button type="button" size="sm" onClick={() => { setActionError(null); setShowCreate(true); }}>Create sign-in</Button>
            ) : (
              <p className="text-xs text-text-muted">This staff member has left, so a sign-in cannot be created.</p>
            )}
          </div>
        )}

        {signedIn && (
          <div className="space-y-3">
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div><dt className="text-text-muted">Username</dt><dd className="font-semibold text-ink break-all">{signedIn.email ?? '—'}</dd></div>
              <div><dt className="text-text-muted">Role</dt><dd className="font-semibold text-ink">{signedIn.roles.map(roleLabel).join(', ') || '—'}</dd></div>
              <div>
                <dt className="text-text-muted">Status</dt>
                <dd className="font-semibold">
                  {signedIn.turnedOff ? <span className="text-critical-text">Turned off</span>
                    : signedIn.mustChangePassword ? <span className="text-warning-text">Waiting for first sign-in</span>
                    : <span className="text-success-text">Active</span>}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-text-muted">
              {signedIn.lastSignInAt ? `Last signed in ${when(signedIn.lastSignInAt)}.` : 'Has not signed in yet.'}
            </p>
            {!isActive && !signedIn.turnedOff && (
              <p className="text-xs text-warning-text flex items-center gap-2"><AlertCircle className="w-4 h-4" />This staff member has left but can still sign in. Turn their sign-in off.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {!signedIn.turnedOff && (
                <Button type="button" size="sm" variant="outline" onClick={reset} disabled={busy} className="gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> Reset password
                </Button>
              )}
              {signedIn.turnedOff ? (
                <Button type="button" size="sm" variant="outline" onClick={() => setOff(false)} disabled={busy} className="gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> Turn sign-in on
                </Button>
              ) : (
                <Button type="button" size="sm" variant="outline" onClick={() => setOff(true)} disabled={busy}
                  className="gap-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200">
                  <ShieldOff className="w-3.5 h-3.5" /> Turn sign-in off
                </Button>
              )}
            </div>
          </div>
        )}

        {actionError && !showCreate && <p className="text-critical-text text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4" />{actionError}</p>}

        {history.length > 0 && (
          <div className="border-t border-line/60 pt-3">
            <p className="text-xs font-semibold text-ink mb-1.5">History</p>
            <ul className="space-y-1 text-xs text-text-muted">
              {history.map((h, i) => (
                <li key={i}>
                  {ACTION_TEXT[h.action] ?? h.action}{h.role_id ? ` (${roleLabel(h.role_id)})` : ''} · {when(h.done_at)}
                  {h.action !== 'password_changed' && ` · by ${names[h.done_by] ?? 'school office'}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title={`Create sign-in for ${staffName}`} maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="space-y-4 text-sm">
          <label className="block">
            <span className="block text-xs font-semibold text-ink mb-1.5">Email (their username)</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-line-field focus:outline-none focus:ring-2 focus:ring-primary/30" />
            <span className="block text-[11px] text-text-muted mt-1">No email is sent. It is only the name they sign in with.</span>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-ink mb-1.5">Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as StaffSignInRole)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-line-field bg-white">
              {STAFF_SIGN_IN_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          {actionError && <p className="text-critical-text text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4" />{actionError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" size="sm" isLoading={busy}>Create sign-in</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={slip !== null} onClose={() => setSlip(null)} title={slip?.isReset ? 'New temporary password' : 'Sign-in created'} maxWidth="max-w-md">
        {slip && (
          <div className="space-y-4 text-sm">
            <p className="text-ink">Give these to {staffName}. They choose their own password when they first sign in.</p>
            <dl className="rounded-2xl border-2 border-dashed border-primary/40 p-4 space-y-2">
              <div><dt className="text-xs text-text-muted">Web address</dt><dd className="font-semibold text-ink">{window.location.origin}</dd></div>
              <div><dt className="text-xs text-text-muted">Username</dt><dd className="font-semibold text-ink break-all">{slip.email}</dd></div>
              <div><dt className="text-xs text-text-muted">Temporary password</dt><dd className="font-mono text-lg tracking-wider text-ink">{slip.temporaryPassword}</dd></div>
            </dl>
            <p className="text-xs text-warning-text">This password is shown only once. If it is lost, use Reset password.</p>
            {printBlocked && <p className="text-xs text-critical-text">The browser blocked the print window. Allow pop-ups for this site, or copy the details by hand.</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={print} className="gap-1.5"><Printer className="w-3.5 h-3.5" /> Print login slip</Button>
              <Button type="button" size="sm" onClick={() => setSlip(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
};
