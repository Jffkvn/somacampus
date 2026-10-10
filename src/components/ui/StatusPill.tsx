import React from 'react';
import { cn } from '../../lib/utils';

export type StatusVariant = 'success' | 'pending' | 'warning' | 'critical' | 'info' | 'neutral';

export interface StatusPillProps {
  status: StatusVariant;
  label?: string;
  children?: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
  showDot?: boolean;
  icon?: React.ReactNode;
}

const statusStyles: Record<StatusVariant, { pill: string; dot: string }> = {
  success: {
    pill: 'bg-success-tint text-success-text border-[var(--status-success-border)]',
    dot: 'bg-success',
  },
  pending: {
    pill: 'bg-pending-tint text-pending-text border-[var(--status-pending-border)]',
    dot: 'bg-pending',
  },
  warning: {
    pill: 'bg-warning-tint text-warning-text border-[var(--status-warning-border)]',
    dot: 'bg-warning',
  },
  critical: {
    pill: 'bg-critical-tint text-critical-text border-[var(--status-error-border)]',
    dot: 'bg-critical',
  },
  info: {
    pill: 'bg-info-tint text-info-text border-[var(--status-info-border)]',
    dot: 'bg-info',
  },
  neutral: {
    pill: 'bg-neutral-tint text-neutral-text border-[var(--status-neutral-border)]',
    dot: 'bg-neutral',
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({
  status,
  label,
  children,
  size = 'sm',
  className,
  showDot = true,
  icon,
}) => {
  const { pill, dot } = statusStyles[status] || statusStyles.neutral;
  const sizeClass = size === 'sm' ? 'text-xs px-2.5 py-0.5' : 'text-sm px-3 py-1';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium rounded-full border select-none',
        sizeClass,
        pill,
        className
      )}
    >
      {icon && <span aria-hidden="true" className="shrink-0">{icon}</span>}
      {showDot && !icon && <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-full shrink-0', dot)} />}
      <span>{label || children}</span>
    </span>
  );
};
