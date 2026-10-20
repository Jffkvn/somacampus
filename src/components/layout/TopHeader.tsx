import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Bell, User, ChevronDown, Sparkles, CheckCheck, Settings2 } from 'lucide-react';
import { UserRole } from '../../config/permissions';
import { cn } from '../../lib/utils';
import { useDismiss } from '../../lib/useDismiss';
import {
  notificationService,
  resolveMyPersonId,
  notificationLine,
  type NotificationItem,
} from '../../modules/notifications/notificationService';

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
  const [showBell, setShowBell] = useState(false);
  // Menus close when you tap outside them, press Escape, or move to another page.
  const roleMenuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  useDismiss(showRoleMenu, () => setShowRoleMenu(false), roleMenuRef);
  useDismiss(showBell, () => setShowBell(false), bellRef);
  useDismiss(showUserMenu, () => setShowUserMenu(false), userMenuRef);
  const { pathname } = useLocation();
  useEffect(() => {
    setShowRoleMenu(false);
    setShowBell(false);
    setShowUserMenu(false);
  }, [pathname]);
  const [personId, setPersonId] = useState<string | null>(null);
  const [feed, setFeed] = useState<NotificationItem[]>([]);
  const [isMarkingRead, setIsMarkingRead] = useState(false);

  const loadFeed = useCallback(async (pid: string | null) => {
    if (!pid) return;
    try {
      setFeed(await notificationService.getMyNotifications(pid));
    } catch {
      // Fail-closed: header never breaks on notification errors; mock env
      // returns [] without touching the DB.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pid = await resolveMyPersonId();
        if (cancelled) return;
        setPersonId(pid);
        await loadFeed(pid);
      } catch {
        // No session / no person row / mock env: no badge, no crash.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFeed]);

  const unreadCount = feed.filter((n) => n.unread).length;

  const handleBellToggle = async () => {
    const next = !showBell;
    setShowBell(next);
    setShowUserMenu(false);
    if (next) await loadFeed(personId);
  };

  const handleMarkAllRead = async () => {
    if (!personId || unreadCount === 0 || isMarkingRead) return;
    setIsMarkingRead(true);
    try {
      await notificationService.markAllRead(personId);
      setFeed((prev) => prev.map((n) => ({ ...n, unread: false, status: 'read' as const })));
    } catch {
      // Keep existing state on failure; RLS denials surface on the page.
    } finally {
      setIsMarkingRead(false);
    }
  };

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
        <div className="relative" ref={bellRef}>
          <button
            onClick={handleBellToggle}
            className="relative p-2 rounded-xl text-text-muted hover:text-ink hover:bg-surface-tint/40 transition-colors"
            aria-label="View notifications"
            aria-expanded={showBell}
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-critical text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showBell && (
            <div className="fixed left-3 right-3 top-[4.75rem] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-xl border border-line/70 z-50 overflow-hidden animate-in fade-in zoom-in-95">
              <div className="px-4 py-3 border-b border-line/50 flex items-center justify-between">
                <p className="text-sm sm:text-xs font-bold text-ink">
                  Notifications{unreadCount > 0 ? ` (${unreadCount} new)` : ''}
                </p>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    disabled={isMarkingRead}
                    className="flex items-center gap-1 min-h-9 text-xs sm:text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{isMarkingRead ? 'Marking…' : 'Mark all read'}</span>
                  </button>
                )}
              </div>
              <div className="max-h-[60vh] sm:max-h-80 overflow-y-auto">
                {feed.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-text-muted text-center">
                    You're all caught up — no notifications.
                  </p>
                ) : (
                  feed.slice(0, 8).map((n) => {
                    const line = notificationLine(n, currentRole);
                    const body = (
                      <>
                        <p className={cn('flex items-start gap-2 text-sm sm:text-xs', n.unread ? 'font-semibold text-ink' : 'text-text-muted')}>
                          {n.unread && <span className="mt-1.5 w-2 h-2 rounded-full bg-critical shrink-0" aria-label="New" />}
                          <span>{line.title}</span>
                        </p>
                        {line.detail && <p className="text-sm sm:text-xs text-ink/80 mt-0.5">{line.detail}</p>}
                        <p className="text-xs sm:text-[10px] text-text-muted mt-0.5">
                          {n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ''}
                        </p>
                      </>
                    );
                    const cls = cn('block px-4 py-3 sm:py-2.5 border-b border-slate-50 last:border-0', n.unread ? 'bg-surface-tint' : 'bg-white');
                    return line.link
                      ? <Link key={n.id} to={line.link} onClick={() => setShowBell(false)} className={cn(cls, 'hover:bg-surface-tint')}>{body}</Link>
                      : <div key={n.id} className={cls}>{body}</div>;
                  })
                )}
              </div>
              <Link
                to="/notifications/preferences"
                onClick={() => setShowBell(false)}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-[11px] font-semibold text-text-muted hover:bg-surface-tint/40 border-t border-line/50"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Notification preferences</span>
              </Link>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => {
              setShowUserMenu(!showUserMenu);
              setShowBell(false);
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
