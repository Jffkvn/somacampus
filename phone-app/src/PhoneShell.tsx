import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, BookOpen, ChevronLeft, Home, Inbox, Laptop, Star, User, Wallet, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { sendWaiting } from './outbox';
import type { UserRole } from '@/config/permissions';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { OfflineStrip } from './OfflineStrip';
import { PageLoadBoundary } from './PageLoadBoundary';
import { LoadingCards } from './ui';
import './phone.css';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
}

/**
 * The same place on every screen (agreed 19 October 2026): back top left, the bell top right,
 * Home as the first tab, Me (with Sign out) as the last tab.
 */
export const PHONE_TABS: Partial<Record<UserRole, Tab[]>> = {
  parent: [
    { to: '/parent/home', label: 'Home', icon: Home },
    { to: '/parent/homework', label: 'Homework', icon: BookOpen },
    { to: '/parent/fees', label: 'Fees', icon: Wallet },
    { to: '/me', label: 'Me', icon: User },
  ],
  student: [
    { to: '/student/today', label: 'Home', icon: Home },
    { to: '/student/marks', label: 'Marks', icon: Star },
    { to: '/me', label: 'Me', icon: User },
  ],
  teacher: [
    { to: '/teacher/today', label: 'Today', icon: Home },
    { to: '/teaching/assignments', label: 'Homework', icon: BookOpen },
    { to: '/me', label: 'Me', icon: User },
  ],
  principal: [
    { to: '/dashboard/school', label: 'Today', icon: Home },
    { to: '/waiting', label: 'Waiting', icon: Inbox },
    { to: '/me', label: 'Me', icon: User },
  ],
  admin: [
    { to: '/admin/overview', label: 'Today', icon: Home },
    { to: '/waiting', label: 'Waiting', icon: Inbox },
    { to: '/me', label: 'Me', icon: User },
  ],
  bursar: [
    { to: '/fees', label: 'Fees', icon: Wallet },
    { to: '/school-reports/money', label: 'Money', icon: BarChart3 },
    { to: '/me', label: 'Me', icon: User },
  ],
};

/** Screens downloaded quietly once the app is open, so tapping a tab or a quiz is quick. */
const PREFETCH: Partial<Record<UserRole, Array<() => Promise<unknown>>>> = {
  parent: [() => import('./screens/ParentHome'), () => import('./screens/ParentHomework'), () => import('./screens/ParentFees'), () => import('./screens/ParentAttendance'), () => import('./screens/MePage'), () => import('./screens/QuizScreen')],
  student: [() => import('./screens/PupilScreens'), () => import('./screens/MePage'), () => import('./screens/QuizScreen')],
  teacher: [() => import('./screens/TeacherToday'), () => import('./screens/RegisterScreen'), () => import('./screens/RecordLesson'), () => import('./screens/TeacherHomework'), () => import('./screens/MePage')],
  principal: [() => import('./screens/HeadToday'), () => import('./screens/WaitingScreen'), () => import('./screens/MePage')],
  admin: [() => import('./screens/HeadToday'), () => import('./screens/WaitingScreen'), () => import('./screens/MePage')],
  bursar: [() => import('./screens/MePage')],
};

/** On the sign-in page of a phone: fetch the family screens while the person types. */
export function prefetchFamilyScreens(): void {
  [...(PREFETCH.parent ?? []), ...(PREFETCH.student ?? [])].forEach((load) => void load().catch(() => undefined));
}

/**
 * Pages that work on a phone but are easier on a computer (step 5, level 3): long forms, wide
 * grids and set-up. They open normally, with a short note at the top.
 */
export const EASIER_ON_COMPUTER: RegExp[] = [
  /^\/payroll/, /^\/fees\/(setup|import)/, /^\/planning\/(timetable|policies|schemes)/, /^\/curriculum/,
  /^\/teaching\/quizzes\/(new|[^/]+\/edit)/, /^\/teaching\/assignments\/new/, /^\/assessments\/(papers|grading)/,
  /^\/admissions/, /^\/students\/new/, /^\/staff\/new/, /^\/expenses/, /^\/admin\/(?!overview)/, /^\/administration\/(settings|setup|audit)/,
];

/** Full-screen pages: no tab bar (a quiz needs the whole screen). */
const FULL_SCREEN = [/^\/student\/quiz\//, /^\/parent\/quiz\//, /^\/teacher\/register/];

export const PhoneShell: React.FC<{ role: UserRole; schoolName: string | null }> = ({ role, schoolName }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const tabs = PHONE_TABS[role] ?? [];
  const isTabRoot = tabs.some((t) => t.to === pathname);
  const fullScreen = FULL_SCREEN.some((r) => r.test(pathname));
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setScrolled(false);
  }, [pathname]);

  useEffect(() => {
    const later = window.setTimeout(() => PREFETCH[role]?.forEach((load) => void load().catch(() => undefined)), 1500);
    return () => window.clearTimeout(later);
  }, [role]);

  // Registers and lesson records kept on the phone go as soon as there is signal, and when the app opens.
  const { user } = useAuth();
  useEffect(() => {
    if (!user?.id) return;
    const send = () => void sendWaiting(user.id);
    send();
    const onVisible = () => { if (document.visibilityState === 'visible') send(); };
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', onVisible);
    const every = window.setInterval(send, 120_000);
    return () => { window.removeEventListener('online', send); document.removeEventListener('visibilitychange', onVisible); window.clearInterval(every); };
  }, [user?.id]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(tabs[0]?.to ?? '/');
  };

  return (
    <div className="phone-app text-ink" ref={scroller}>
      {/* The no-signal strip and the header stay together at the top, so the strip never covers Back. */}
      <div className="sticky top-0 z-30">
      <OfflineStrip staff={role === 'teacher'} inline />
      <header
        className={`flex items-center justify-between gap-3 px-4 transition-colors ${scrolled ? 'phone-glass border-b border-line/60' : 'bg-[#f3f7f6]'}`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', minHeight: 'calc(4rem + env(safe-area-inset-top, 0px))' }}
      >
        {isTabRoot ? (
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icon_192.png" alt="" className="w-8 h-8 rounded-lg shrink-0" />
            <span className="text-sm font-bold text-ink truncate">{schoolName || 'SomaCampus'}</span>
          </div>
        ) : (
          <button onClick={goBack} className="phone-press flex items-center gap-0.5 -ml-2 min-h-11 pr-3 text-primary font-semibold text-base">
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
            Back
          </button>
        )}
        <NotificationBell currentRole={role} phone />
      </header>
      </div>

      <main className="px-4 pt-1" style={{ paddingBottom: fullScreen ? '2rem' : 'calc(7.5rem + env(safe-area-inset-bottom, 0px))' }}>
        {EASIER_ON_COMPUTER.some((r) => r.test(pathname)) && (
          <p className="mb-3 flex items-center gap-2 rounded-2xl bg-white/70 border border-line/60 px-3.5 py-2.5 text-sm text-text-muted">
            <Laptop className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
            Everything here works on a phone, but this page is easier on a computer.
          </p>
        )}
        <PageLoadBoundary resetKey={pathname} fallback={<LoadingCards />}>
          <Outlet context={{ currentRole: role }} />
        </PageLoadBoundary>
      </main>

      {!fullScreen && tabs.length > 0 && (
        <nav
          aria-label="Main"
          className="phone-tabbar fixed left-3.5 right-3.5 z-40 h-16 rounded-full flex items-center px-2 print:hidden"
          style={{ bottom: 'calc(0.9rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end
              className={({ isActive }) =>
                `phone-tab flex-1 h-12 rounded-full flex items-center justify-center gap-2 text-[13.5px] font-bold ${
                  isActive ? 'bg-primary text-white' : 'text-text-muted'
                }`
              }
            >
              <t.icon className="w-[22px] h-[22px] shrink-0" aria-hidden="true" />
              <span className="phone-tab-label">{t.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
};
