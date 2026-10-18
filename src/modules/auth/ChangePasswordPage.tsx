import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { SomaCampusLogo } from '../../components/brand/SomaCampusLogo';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../lib/authContext';
import { staffAccountService } from '../staff/staffAccountService';

/** The same rules the server checks, so mistakes show before sending. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Use at least one letter and one number.';
  if (password !== confirm) return 'The two passwords do not match.';
  return null;
}

/**
 * Choose your own password. `required` is the first sign-in with a temporary password from the
 * school office: nothing else in SomaCampus opens until it is done.
 */
export const ChangePasswordPage: React.FC<{ required?: boolean }> = ({ required = false }) => {
  const { user, fullName, signOut } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    try {
      await staffAccountService.changeMyPassword(password);
      setDone(true);
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your password could not be changed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-line-field bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-ink';

  const form = (
    <div className="bg-white/95 py-8 px-6 sm:px-10 shadow-2xl rounded-3xl border border-line/60">
      <h2 className="text-xl font-bold text-ink">{required ? `Welcome${fullName ? `, ${fullName.split(' ')[0]}` : ''}` : 'Change my password'}</h2>
      <p className="text-xs text-text-muted mt-1 mb-6">
        {required
          ? 'You signed in with a temporary password from the school office. Choose your own password to continue.'
          : `Signed in as ${user?.email ?? ''}.`}
      </p>
      {done && !required ? (
        <div className="p-4 rounded-2xl bg-success-tint text-success-text text-sm flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5" /> Your password has been changed.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-critical-tint text-critical-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> <span>{error}</span>
            </div>
          )}
          <label className="block">
            <span className="block text-xs font-semibold text-ink mb-1.5">New password</span>
            <span className="relative block">
              <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
            </span>
            <span className="block text-[11px] text-text-muted mt-1">At least 8 characters, with a letter and a number.</span>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-ink mb-1.5">Type it again</span>
            <span className="relative block">
              <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} />
            </span>
          </label>
          <Button type="submit" size="lg" className="w-full justify-center font-bold" isLoading={saving}>Save my password</Button>
          {required ? (
            <button type="button" onClick={() => { void signOut().then(() => navigate('/login')); }} className="w-full text-xs text-text-muted hover:text-ink">
              Not you? Sign out
            </button>
          ) : (
            <button type="button" onClick={() => navigate(-1)} className="w-full text-xs text-text-muted hover:text-ink">Cancel</button>
          )}
        </form>
      )}
    </div>
  );

  if (!required) return <div className="max-w-md mx-auto py-8">{form}</div>;
  return (
    <div className="min-h-screen bg-gradient-to-br from-nav-deep via-nav-rail to-[#0b1c21] flex flex-col justify-center py-12 px-4">
      <div className="flex justify-center mb-6"><SomaCampusLogo variant="tagline" size="lg" theme="dark" /></div>
      <div className="mx-auto w-full max-w-md">{form}</div>
    </div>
  );
};
