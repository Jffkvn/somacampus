import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { CommandPalette } from '../ui/CommandPalette';
import { ToastProvider } from '../ui/Toast';
import { UserRole, getRoleLandingRoute } from '../../config/permissions';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { applySchoolTheme, rememberBranding, rememberedBranding } from '../../lib/schoolTheme';
import { displayUsername } from '../../lib/signInUsername';
import { useMyTeachingLevel } from '../../lib/useMyTeachingLevel';
import { canAccessPath } from '../../lib/teacherPrivacy';
import { OfflineStrip, PageLoadBoundary, PhoneShell, stopPopupsBeforeSignOut, usePhoneLayout } from '@phone/index';

export const AppShell: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user, fullName, switchDevRole, signOut } = useAuth();
  const teachingLevel = useMyTeachingLevel();
  const schoolIdentity = useSchoolIdentity();
  // Parents and pupils on a phone get the phone app's frame (bottom tabs, bell top right).
  const phoneLayout = usePhoneLayout(role);
  // The school's own colours for everyone signed in there; SomaCampus colours otherwise.
  // The school's colours: the ones remembered from last time show straight away (no flash of
  // SomaCampus colours), then the school record confirms or updates them.
  React.useLayoutEffect(() => {
    applySchoolTheme(rememberedBranding());
    return () => applySchoolTheme(null);
  }, []);
  const brandingKey = JSON.stringify(schoolIdentity.branding);
  React.useEffect(() => {
    if (schoolIdentity.status === 'loading') return;
    applySchoolTheme(schoolIdentity.branding);
    rememberBranding(schoolIdentity.branding);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandingKey, schoolIdentity.status]);

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  // P1 — ⌘K / Ctrl+K command palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleRoleChange = (newRole: UserRole) => {
    switchDevRole(newRole);
    const landing = getRoleLandingRoute(newRole);
    navigate(landing);
  };

  const handleSignOut = async () => {
    await stopPopupsBeforeSignOut();
    void signOut();
    navigate('/login');
  };

  /**
   * Cross-audit P0: RequireAccess only wraps some routes — direct URLs to
   * unwrapped staff surfaces (/students, /teaching/*, …) bypassed the
   * allowlist. Gate EVERY in-shell path here so the sidebar filter and the
   * route arbiter cannot drift.
   */
  if (!canAccessPath(role, location.pathname)) {
    return <Navigate to={getRoleLandingRoute(role)} replace />;
  }

  if (phoneLayout) {
    return (
      <ToastProvider>
        <PhoneShell role={role} schoolName={schoolIdentity.name} />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
    <div className="min-h-screen bg-slate-50 text-ink flex">
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}

      <div className="print:hidden" data-print="hide">
        <Sidebar
          currentRole={role}
          teachingLevel={teachingLevel}
          teachesOnline={schoolIdentity.features?.teachesOnline === true}
          isMobileOpen={isMobileNavOpen}
          onMobileClose={() => setIsMobileNavOpen(false)}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
          schoolName={schoolIdentity.name}
          schoolCode={schoolIdentity.code}
          schoolStatus={schoolIdentity.status}
          schoolLogoUrl={schoolIdentity.logoUrl}
        />
      </div>

      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <TopHeader
          currentRole={role}
          userName={fullName}
          userEmail={displayUsername(user?.email)}
          onRoleChange={handleRoleChange}
          onSignOut={handleSignOut}
          onMobileMenuToggle={() => setIsMobileNavOpen(!isMobileNavOpen)}
          schoolName={schoolIdentity.name}
        />

        <OfflineStrip />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-screen-2xl w-full mx-auto pb-16">
          <PageLoadBoundary resetKey={location.pathname}>
            <Outlet context={{ currentRole: role }} />
          </PageLoadBoundary>
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} role={role} teachingLevel={teachingLevel} teachesOnline={schoolIdentity.features?.teachesOnline === true} />
    </div>
    </ToastProvider>
  );
};
