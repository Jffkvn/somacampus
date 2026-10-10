import React from 'react';
import { cn } from '../../lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { parseStatValue, useCountUp } from '../../lib/numberFlow';

export interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  trend?: {
    value: string;
    direction: 'up' | 'down' | 'neutral';
    isPositive?: boolean;
  };
  icon?: React.ComponentType<{ className?: string }>;
  iconColor?: string;
  href?: string;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  trend,
  icon: Icon,
  iconColor = 'text-primary',
  href,
  className,
}) => {
  const { numeric, format } = parseStatValue(value);
  const animated = useCountUp(numeric ?? 0);
  const display = numeric === null ? String(value) : format(animated);

  const content = (
    <div
      className={cn(
        'p-5 bg-white rounded-2xl border border-line/70 transition-all duration-150',
        'shadow-[var(--elev-1,0_1px_2px_0_rgba(20,50,59,0.04))]',
        href && 'hover:shadow-[var(--elev-2,0_4px_12px_-2px_rgba(20,50,59,0.08))] hover:border-slate-300 group cursor-pointer',
        className
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-text-muted">
          {label}
        </span>
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-surface-tint/50 flex items-center justify-center border border-line/60">
            <Icon className={cn('w-4 h-4', iconColor)} />
          </div>
        )}
      </div>

      <div className="mt-3 flex items-baseline justify-between">
        <div className="text-2xl font-bold text-ink tracking-tight tabular-nums">
          {display}
        </div>
        {trend && (
          <div
            className={cn(
              'flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full',
              trend.direction === 'up'
                ? trend.isPositive !== false
                  ? 'text-success-text bg-success-tint'
                  : 'text-critical-text bg-critical-tint'
                : trend.direction === 'down'
                ? trend.isPositive !== false
                  ? 'text-success-text bg-success-tint'
                  : 'text-critical-text bg-critical-tint'
                : 'text-neutral-text bg-neutral-tint'
            )}
          >
            {trend.direction === 'up' && <TrendingUp className="w-3 h-3" />}
            {trend.direction === 'down' && <TrendingDown className="w-3 h-3" />}
            {trend.direction === 'neutral' && <Minus className="w-3 h-3" />}
            <span>{trend.value}</span>
          </div>
        )}
      </div>

      {subValue && (
        <p className="mt-1 text-xs text-text-muted">
          {subValue}
        </p>
      )}
    </div>
  );

  if (href) {
    return <Link to={href} className="block no-underline">{content}</Link>;
  }

  return content;
};
