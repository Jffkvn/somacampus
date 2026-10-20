import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/authContext';
import { SomaCampusLogo } from '../../components/brand/SomaCampusLogo';
import { Button } from '../../components/ui/Button';
import { Lock, User, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { toSignInEmail } from '../../lib/signInUsername';
import { OfflineStrip, prefetchFamilyScreens } from '@phone/index';

interface QuickPersona {
  role: string;
  label: string;
  name: string;
  email: string;
  description: string;
}

const QUICK_PERSONAS: QuickPersona[] = [
  {
    role: 'teacher',
    label: 'Teacher',
    name: 'Sarah Namukasa',
    email: 'teacher@somacampus.ug',
    description: 'Classroom, today schedule & fast attendance',
  },
  {
    role: 'principal',
    label: 'Principal',
    name: 'Dr. Edward Ssenyonga',
    email: 'principal@somacampus.ug',
    description: 'School leadership, live teaching & alerts',
  },
  {
    role: 'admin',
    label: 'School Admin',
    name: 'Grace Mukasa',
    email: 'admin@somacampus.ug',
    description: 'Full institutional configuration & HR setup',
  },
  {
    role: 'bursar',
    label: 'Finance / Bursar',
    name: 'Patrick Opolot',
    email: 'bursar@somacampus.ug',
    description: 'Student fee ledgers & statement reconciliation',
  },
  {
    role: 'parent',
    label: 'Parent',
    name: 'Florence Kyomugisha',
    email: 'parent@somacampus.ug',
    description: 'Family fee status & child learning summary',
  },
  {
    role: 'student',
    label: 'Student',
    name: 'Amari Kyomugisha',
    email: 'student@somacampus.ug',
    description: 'Diagnostic quizzes & learning profile',
  },
];

/** Supabase's sign-in errors, in words for school staff. */
export function signInErrorText(message: string): string {
  if (/banned/i.test(message)) return 'Your sign-in has been turned off. Ask your school office.';
  if (/invalid login credentials/i.test(message)) return 'The username or password is not right. Check them against the sign-in slip and try again.';
  if (/fetch|network/i.test(message)) return 'SomaCampus could not be reached. Check the internet connection and try again.';
  return message;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    // Email, a parent's phone number, or a pupil's admission number.
    const res = await signIn(toSignInEmail(email), password);
    setIsLoading(false);

    if (res.error) {
      setErrorMsg(signInErrorText(res.error.message));
    } else if (res.landingRoute) {
      navigate(res.landingRoute);
    }
  };

  const handleQuickLogin = async (persona: QuickPersona) => {
    if (!import.meta.env.DEV) return;
    setEmail(persona.email);
    setErrorMsg(null);
    if (!password) {
      setErrorMsg('Enter the demo account password, then choose a role.');
      return;
    }
    setIsLoading(true);

    const res = await signIn(persona.email, password);
    setIsLoading(false);

    if (res.error) {
      setErrorMsg(signInErrorText(res.error.message));
    } else if (res.landingRoute) {
      navigate(res.landingRoute);
    }
  };

  // On a phone, fetch the parent and pupil screens while the person types, so home opens quickly.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 767px)').matches) return;
    const later = window.setTimeout(prefetchFamilyScreens, 800);
    return () => window.clearTimeout(later);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-nav-deep via-nav-rail to-[#0b1c21] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="fixed inset-x-0 top-0 z-50"><OfflineStrip /></div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="flex justify-center mb-4">
          <SomaCampusLogo variant="tagline" size="lg" theme="dark" />
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl px-4 sm:px-0">
        <div className="bg-white/95 backdrop-blur-xl py-8 px-6 sm:px-10 shadow-2xl rounded-3xl border border-line/60">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-ink">Sign in to your account</h2>
            <p className="text-xs text-text-muted mt-1">
              Use the details on your sign-in slip
            </p>
          </div>

          {errorMsg && (
            <div className="mb-6 p-4 rounded-2xl bg-critical-tint border border-[var(--status-error-border)] text-critical-text text-xs flex items-center gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-critical" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Email, phone number or admission number
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="As written on your sign-in slip"
                  className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-line-field bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary font-medium text-ink"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-line-field bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary font-mono text-ink"
                />
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full justify-center shadow-md font-bold"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Sign In to SomaCampus
              </Button>
            </div>
            <p className="text-[11px] text-text-muted text-center">
              Forgot your password? Pupils: ask your class teacher, or your parent can reset it. Staff and parents: ask the school office.
            </p>
          </form>

          {/* Quick Persona Selector — DEV/demo only (cross-audit P1: never ship live passwords) */}
          {import.meta.env.DEV && (
          <div className="mt-8 pt-6 border-t border-line/50">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span className="text-xs font-bold text-ink uppercase tracking-wider">
                Demo account shortcuts
              </span>
            </div>
            <p className="text-[11px] text-text-muted mb-3">
              Enter the demo account password above, then choose a role:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_PERSONAS.map((p) => (
                <button
                  key={p.role}
                  type="button"
                  onClick={() => handleQuickLogin(p)}
                  disabled={isLoading}
                  className="text-left p-3 rounded-2xl border border-line hover:border-primary/50 hover:bg-surface-tint/40 transition-all text-xs group"
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-bold text-ink group-hover:text-primary transition-colors">
                      {p.label}
                    </span>
                    <span className="text-[10px] font-semibold text-text-muted group-hover:text-primary">
                      {p.email.split('@')[0]}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted font-medium truncate">{p.name}</p>
                  <p className="text-[10px] text-text-muted/80 mt-0.5">{p.description}</p>
                </button>
              ))}
            </div>
          </div>
          )}
        </div>

        <p className="text-center text-xs text-nav-muted mt-6">
          SomaCampus by JantaHR • Secure school operating system
        </p>
      </div>
    </div>
  );
};
