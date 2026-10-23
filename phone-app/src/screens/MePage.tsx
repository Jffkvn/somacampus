import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { displayUsername } from '@/lib/signInUsername';
import { InstallCard } from '../InstallCard';
import { PopupsSwitch } from '../PopupsCard';
import { stopPopupsBeforeSignOut } from '../popups';
import { clearFamilyData, selectChild, useChildren } from '../family';
import { PageTitle, Panel, Section, childColour } from '../ui';
import { clearOutboxFor, outboxFor } from '../outbox';
import { forgetStaffDay } from '../staffDay';
import { AllMenus, WaitingToSend } from './StaffMeParts';

const ROLE_TEXT: Record<string, string> = {
  parent: 'Parent',
  student: 'Pupil',
  teacher: 'Teacher',
  principal: 'Head teacher',
  admin: 'School office',
  bursar: 'Bursar',
};

/** Me: who is signed in, settings, and Sign out (always the last tab). */
export const MePage: React.FC = () => {
  const { user, fullName, role, schoolId, signOut } = useAuth();
  const navigate = useNavigate();
  const kids = useChildren(role === 'parent' ? schoolId : null);
  const staff = role !== 'parent' && role !== 'student';
  const initials = (fullName || '?')
    .split(/\s+/)
    .filter((w) => !/^(mr|mrs|ms|miss|dr)\.?$/i.test(w))
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  const [signingOut, setSigningOut] = useState(false);
  const handleSignOut = async () => {
    if (signingOut) return;
    const left = outboxFor(user?.id).length;
    if (left > 0 && !window.confirm(`${left === 1 ? '1 thing is' : `${left} things are`} not sent yet. Signing out removes ${left === 1 ? 'it' : 'them'} from this phone. Sign out anyway?`)) return;
    setSigningOut(true);
    // A shared phone: whoever signs in next must not get this person's pop-ups.
    await stopPopupsBeforeSignOut();
    clearFamilyData();
    if (user?.id) clearOutboxFor(user.id);
    forgetStaffDay();
    void signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-5 phone-rise">
      <PageTitle>Me</PageTitle>
      <Panel className="flex items-center gap-3.5">
        <span className="w-14 h-14 rounded-full bg-primary text-white grid place-items-center text-lg font-extrabold shrink-0">{initials}</span>
        <span className="min-w-0">
          <span className="block text-lg font-bold text-ink truncate">{fullName}</span>
          <span className="block text-sm text-text-muted truncate">
            {ROLE_TEXT[role] ?? role} · {displayUsername(user?.email)}
          </span>
        </span>
      </Panel>

      {role === 'parent' && kids.data && kids.data.length > 0 && (
        <Section title="My children">
          <Panel className="divide-y divide-line/60 py-1">
            {kids.data.map((c, i) => (
              <button
                key={c.studentId}
                onClick={() => {
                  selectChild(c.studentId);
                  navigate('/parent/home');
                }}
                className="phone-press w-full flex items-center gap-3 py-3 text-left"
              >
                <span className="w-9 h-9 rounded-full grid place-items-center text-white text-sm font-extrabold" style={{ background: childColour(i) }}>
                  {c.name.charAt(0)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-ink truncate">{c.name}</span>
                  <span className="block text-xs text-text-muted">{c.class}</span>
                </span>
                <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
              </button>
            ))}
          </Panel>
        </Section>
      )}

      {staff && user?.id && <WaitingToSend userId={user.id} />}

      <Panel className="divide-y divide-line/60 py-1">
        <PopupsSwitch />
        <Link to="/notifications/preferences" className="phone-press flex items-center gap-3 py-3">
          <span className="w-9 h-9 rounded-xl bg-[#FDE8DF] text-[#C94A1A] grid place-items-center">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="flex-1 font-bold text-ink">Notifications</span>
          <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
        </Link>
        {role === 'student' ? (
          <div className="flex items-center gap-3 py-3">
            <span className="w-9 h-9 rounded-xl bg-[#FFF3CC] text-[#9A5B00] grid place-items-center">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="flex-1 font-bold text-ink">Forgot your password?</span>
            <span className="text-sm text-text-muted">Ask your parent</span>
          </div>
        ) : (
          <Link to="/account/password" className="phone-press flex items-center gap-3 py-3">
            <span className="w-9 h-9 rounded-xl bg-[#FFF3CC] text-[#9A5B00] grid place-items-center">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="flex-1 font-bold text-ink">Change password</span>
            <ChevronRight className="w-5 h-5 text-text-muted" aria-hidden="true" />
          </Link>
        )}
      </Panel>

      {staff && <AllMenus role={role} />}

      <InstallCard />

      <button
        onClick={() => void handleSignOut()}
        disabled={signingOut}
        className="phone-press w-full min-h-14 rounded-2xl bg-white text-critical-text font-bold flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(20,50,59,.05),0_10px_30px_rgba(20,50,59,.07)]"
      >
        <LogOut className="w-5 h-5" aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
      <p className="text-sm text-text-muted text-center">Signing out removes your details from this phone.</p>
    </div>
  );
};
