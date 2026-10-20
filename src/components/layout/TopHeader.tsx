import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, User, ChevronDown, Sparkles } from 'lucide-react';
import { UserRole } from '../../config/permissions';
import { cn } from '../../lib/utils';
import { useDismiss } from '../../lib/useDismiss';
import { NotificationBell } from './NotificationBell';

export interface TopHeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  onMobileMenuToggle: () => void;
  userName?: string;
  userEmail?: string;
  onSignOut?: () => void;
  schoolName?: string | null;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentRole,
  onRoleChange,
  onMobileMenuToggle,
  userName = 'Sarah Namukasa',
  userEmail = 'sarah.n@graceschool.ac.ug',
  onSignOut,
  schoolName,
}) => {
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  // Menus close when you tap outside them, press Escape, or move to another page.
  const roleMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  useDismiss(showRoleMenu, () => setShowRoleMenu(false), roleMenuRef);
  useDismiss(showUserMenu, () => setShowUserMenu(false), userMenuRef);
  const { pathname } = useLocation();
  useEffect(() => {
    setShowRoleMenu(false);
    setShowUserMenu(false);
  }, [pathname]);
  const availableRoles: Array<{ id: UserRole; label: string; desc: string }> = [
    { id: 'teacher', label: 'Teacher', desc: 'Classroom, Today & attendance' },
    { id: 'principal', label: 'Principal', desc: 'School leadership & oversight' },
    { id: 'bursar', label: 'Finance / Bursar', desc: 'Fee accounts & payment reconciliation' },
    { id: 'admin', label: 'School Admin', desc: 'Full institutional configuration' },
    { id: 'parent', label: 'Parent', desc: 'Family progress & fee status' },
    { id: 'student', label: 'Student', desc: 'Assignments & diagnostic quizzes' },
  ];

  return (
    <header className="sticky top-0 z-30 h-18 glass-panel border-b border-line/60 px-4 lg:px-8 flex items-center justify-between print:hidden" data-print="hide">
      {/* Left: Mobile hamburger & breadcrumb/school pill */}
      <div className="flex items-center gap-3">
        <button
          onClick={onMobileMenuToggle}
          className="lg:hidden p-2 rounded-xl text-text-muted hover:text-ink hover:bg-surface-tint/40"
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-surface-tint/60 border border-line/60 text-xs text-ink max-w-[170px] sm:max-w-none">
          <span className="w-2 h-2 rounded-full bg-success animate-pulse shrink-0" />
          <span className="font-semibold text-ink truncate">
            {schoolName || 'SomaCampus'}
          </span>
          <span className="text-text-muted hidden sm:inline">•</span>
          <span className="hidden sm:inline">Academic Year 2026-2027</span>
        </div>
      </div>

      {/* Right Controls: Dev Role Switcher, Notifications, User Profile */}
      <div className="flex items-center gap-3">
        {/* DEV ONLY Role Switcher: Explicitly isolated from production auth */}
        {import.meta.env.DEV && (
          <div className="relative" ref={roleMenuRef}>
            <button
              onClick={() => setShowRoleMenu(!showRoleMenu)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-tint border border-line text-ink text-xs font-semibold hover:bg-surface-tint/80 transition-colors shadow-2xs"
              title="Development Persona Preview"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="capitalize">Role: {currentRole}</span>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
            </button>

            {showRoleMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-line/70 p-2 z-50 animate-in fade-in zoom-in-95">
                <div className="px-3 py-2 border-b border-line/50 mb-1">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-text-muted">
                    Dev Persona Switcher
                  </p>
                  <p className="text-[10px] text-warning-text font-medium mt-0.5">
                    Isolated to dev mode; not used in production auth.
                  </p>
                </div>
                <div className="space-y-1">
                  {availableRoles.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        onRoleChange(r.id);
                        setShowRoleMenu(false);
                      }}
                      className={cn(
                        'w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex flex-col',
                        currentRole === r.id
                          ? 'bg-primary/10 text-primary font-semibold'
                          : 'text-ink/80 hover:bg-surface-tint/40'
                      )}
                    >
                      <span>{r.label}</span>
                      <span className="text-[10px] text-text-muted font-normal">{r.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notification Bell */}
        <NotificationBell currentRole={currentRole} />

        {/* User Profile */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => {
              setShowUserMenu(!showUserMenu);
            }}
            aria-expanded={showUserMenu}
            aria-label="Your account"
            className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-xl hover:bg-surface-tint/40 transition-colors"
          >
            <div className="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center font-bold text-xs shadow-sm">
              {userName.charAt(0)}
            </div>
            <div className="hidden md:block text-left leading-tight pr-1">
              <p className="text-xs font-semibold text-ink">{userName}</p>
              <p className="text-[10px] text-text-muted capitalize">{currentRole}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-xl border border-line/70 p-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3 py-2 border-b border-line/50">
                <p className="text-xs font-semibold text-ink">{userName}</p>
                <p className="text-[11px] text-text-muted truncate">{userEmail}</p>
              </div>
              <div className="pt-1">
                <Link
                  to="/account/password"
                  onClick={() => setShowUserMenu(false)}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-ink/80 hover:bg-surface-tint/40 flex items-center gap-2"
                >
                  <User className="w-3.5 h-3.5 text-text-muted" />
                  <span>Change my password</span>
                </Link>
                {onSignOut && (
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-critical hover:bg-critical-tint flex items-center gap-2 border-t border-line/50 mt-1"
                  >
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
