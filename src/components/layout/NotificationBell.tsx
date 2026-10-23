import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CheckCheck, Settings2 } from 'lucide-react';
import type { UserRole } from '../../config/permissions';
import { cn } from '../../lib/utils';
import { useDismiss } from '../../lib/useDismiss';
import {
  notificationService,
  resolveMyPersonId,
  notificationLine,
  type NotificationItem,
} from '../../modules/notifications/notificationService';

/**
 * The bell: new notices and their count. Shared by the computer header and the phone app's
 * top bar. Closes when you tap outside it, press Escape, or move to another page.
 */
export const NotificationBell: React.FC<{ currentRole: UserRole; phone?: boolean }> = ({ currentRole, phone = false }) => {
  const [showBell, setShowBell] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  useDismiss(showBell, () => setShowBell(false), bellRef);
  const { pathname } = useLocation();
  useEffect(() => {
    setShowBell(false);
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

  return (
    <div className="relative" ref={bellRef}>
      <button
        onClick={handleBellToggle}
        className={cn(
          'relative rounded-xl text-text-muted hover:text-ink hover:bg-surface-tint/40 transition-colors',
          phone ? 'w-11 h-11 grid place-items-center bg-white shadow-sm border border-line/60 rounded-full' : 'p-2',
        )}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} new` : 'Notifications'}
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
        <div
          className={cn(
            'fixed left-3 right-3 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-xl border border-line/70 z-50 overflow-hidden animate-in fade-in zoom-in-95',
            phone ? 'top-[calc(4rem+env(safe-area-inset-top,0px))]' : 'top-[4.75rem]',
          )}
        >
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
              <p className="px-4 py-6 text-sm sm:text-xs text-text-muted text-center">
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
            className="flex items-center justify-center gap-1.5 px-4 py-3 sm:py-2.5 text-xs sm:text-[11px] font-semibold text-text-muted hover:bg-surface-tint/40 border-t border-line/50"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Notification preferences</span>
          </Link>
        </div>
      )}
    </div>
  );
};
