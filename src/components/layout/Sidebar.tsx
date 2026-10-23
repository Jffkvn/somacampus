import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { SomaCampusLogo } from '../brand/SomaCampusLogo';
import { NAVIGATION_CONFIG, navigationFor, type TeachingLevel } from '../../config/navigation';
import { UserRole } from '../../config/permissions';
import { cn } from '../../lib/utils';

export interface SidebarProps {
  currentRole: UserRole;
  /** Teachers only: narrows the menu for kindergarten staff. */
  teachingLevel?: TeachingLevel | 'loading';
  /** Online lessons and the Online Centre appear only at schools that teach online. */
  teachesOnline?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  schoolName?: string | null;
  schoolCode?: string | null;
  schoolStatus?: 'loading' | 'verified' | 'unavailable';
  /** The school's logo: shown at the top instead of SomaCampus, which becomes "powered by". */
  schoolLogoUrl?: string | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRole,
  teachingLevel = 'primary',
  teachesOnline = false,
  isCollapsed = false,
  onToggleCollapse,
  isMobileOpen = false,
  onMobileClose,
  schoolName,
  schoolCode,
  schoolStatus,
  schoolLogoUrl,
}) => {
  const location = useLocation();

  // Filter top-level navigation groups by current role
  const visibleGroups = navigationFor(currentRole, teachingLevel, { teachesOnline });

  // Track expanded accordion groups
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAVIGATION_CONFIG.forEach((group) => {
      if (group.subItems) {
        const isCurrent = group.subItems.some((sub) =>
          location.pathname.startsWith(sub.href)
        );
        initial[group.id] = isCurrent;
      }
    });
    return initial;
  });

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  return (
    <aside
      className={cn(
        'fixed top-0 bottom-0 left-0 z-40 flex flex-col transition-all duration-300 select-none shadow-2xl',
        'bg-nav-rail border-r border-nav-deep',
        isCollapsed ? 'w-20' : 'w-64',
        // Mobile Drawer Handling
        isMobileOpen
          ? 'translate-x-0'
          : '-translate-x-full lg:translate-x-0'
      )}
    >
      {/* Brand Header */}
      <div className="h-18 px-4 flex items-center justify-between border-b border-nav-deep">
        {schoolLogoUrl && schoolStatus === 'verified' ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <img src={schoolLogoUrl} alt={schoolName ?? 'School logo'} className="w-10 h-10 object-contain shrink-0" />
            {!isCollapsed && <span className="text-sm font-bold text-white leading-tight truncate">{schoolName}</span>}
          </div>
        ) : !isCollapsed ? (
          <SomaCampusLogo variant="full" size="sm" theme="dark" />
        ) : (
          <SomaCampusLogo variant="icon" size="sm" theme="dark" />
        )}
        <div className="flex items-center gap-1">
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="hidden lg:flex p-1.5 rounded-lg text-nav-muted hover:text-white hover:bg-white/10 transition-colors"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
          {onMobileClose && (
            <button
              onClick={onMobileClose}
              className="lg:hidden p-1.5 rounded-lg text-nav-muted hover:text-white hover:bg-white/10"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 custom-scrollbar">
        {visibleGroups.map((group) => {
          const Icon = group.icon;
          const isExpanded = expandedGroups[group.id];

          // Top-level direct link (e.g. Today)
          if (!group.subItems || group.subItems.length === 0) {
            return (
              <NavLink
                key={group.id}
                to={group.href || '#'}
                onClick={onMobileClose}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-all duration-150',
                    isActive
                      ? 'bg-nav-active text-white border-l-4 border-nav-marker font-semibold shadow-inner'
                      : 'text-nav-muted hover:text-white hover:bg-white/10'
                  )
                }
              >
                <Icon className="w-5 h-5 flex-shrink-0 text-nav-muted group-hover:text-white" />
                {!isCollapsed && <span>{group.label}</span>}
              </NavLink>
            );
          }

          // Expandable accordion group
          const visibleSubItems = group.subItems.filter(
            (sub) => !sub.roles || sub.roles.includes(currentRole)
          );

          if (visibleSubItems.length === 0) return null;

          const isGroupActive = visibleSubItems.some((sub) =>
            location.pathname.startsWith(sub.href)
          );

          return (
            <div key={group.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={cn(
                  'w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-sm transition-all duration-150',
                  isGroupActive
                    ? 'text-white bg-white/10'
                    : 'text-nav-muted hover:text-white hover:bg-white/10'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon className={cn('w-5 h-5 flex-shrink-0', isGroupActive ? 'text-highlight' : 'text-nav-muted')} />
                  {!isCollapsed && <span>{group.label}</span>}
                </div>
                {!isCollapsed && (
                  <span className="text-nav-muted">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </span>
                )}
              </button>

              {/* Submenu Accordion — liquid height (P1) */}
              <div
                className={cn('nav-accordion', isExpanded && !isCollapsed && 'is-open')}
                aria-hidden={!isExpanded || isCollapsed}
              >
                <div className="nav-accordion-inner">
                  <div className="pl-9 pr-2 py-1 space-y-1">
                    {visibleSubItems.map((sub) => (
                      <NavLink
                        key={sub.href}
                        to={sub.href}
                        end={sub.exact}
                        onClick={onMobileClose}
                        tabIndex={isCollapsed || !isExpanded ? -1 : undefined}
                        className={({ isActive }) =>
                          cn(
                            'block px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150',
                            isActive
                              ? 'bg-nav-active/60 text-white font-semibold border-l-2 border-nav-marker'
                              : 'text-nav-muted hover:text-white hover:bg-white/10'
                          )
                        }
                      >
                        {sub.label}
                      </NavLink>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer with School Context */}
      {!isCollapsed && (
        <div className="p-4 border-t border-nav-deep bg-nav-deep/80">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/40 flex items-center justify-center font-bold text-xs text-white">
              {schoolCode ||
                (schoolName
                  ? schoolName
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 3)
                      .toUpperCase()
                  : 'SC')}
            </div>
            <div className="overflow-hidden leading-tight">
              <p className="text-xs font-semibold text-white truncate">
                {schoolStatus === 'verified' && schoolName
                  ? schoolName
                  : schoolStatus === 'loading'
                  ? 'Loading school…'
                  : 'SomaCampus School'}
              </p>
              <p className="text-[10px] text-nav-muted">
                {schoolLogoUrl ? 'Powered by SomaCampus' : schoolCode ? `Code: ${schoolCode}` : 'School Portal'}
              </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
