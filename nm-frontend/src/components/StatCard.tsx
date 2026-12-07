import clsx from 'clsx';
import { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  description?: string;
  accent: 'teal' | 'green' | 'amber' | 'red' | 'blue' | 'purple';
  trend?: { value: number; label: string };
}

const ACCENT_STYLES = {
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-100',
  },
  green: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-100',
  },
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-100',
  },
  red: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-100',
  },
  blue: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-100',
  },
  purple: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-100',
  },
};

export function StatCard({ label, value, icon, accent, trend, description }: StatCardProps) {
  const s = ACCENT_STYLES[accent];

  const isPositive = trend && trend.value >= 0;

  return (
    <div
      className={clsx(
        'group relative overflow-hidden rounded-xl border border-slate-200/80 bg-white p-5',
        'shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
        'transition-all duration-200 ease-out',
        'hover:-translate-y-0.5 hover:border-emerald-200',
        'hover:shadow-[0_8px_24px_rgba(15,23,42,0.07)]',
      )}
    >
      {/* Subtle accent indicator */}
      <div
        className={clsx(
          'absolute inset-x-0 top-0 h-[2px] opacity-0 transition-opacity duration-200 group-hover:opacity-100',
          accent === 'red' && 'bg-red-400',
          accent === 'amber' && 'bg-amber-400',
          accent === 'blue' && 'bg-blue-400',
          accent === 'purple' && 'bg-purple-400',
          (accent === 'green' || accent === 'teal') && 'bg-emerald-500',
        )}
      />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
            {label}
          </p>

          <p className="mt-3 text-[28px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>

          {description && <p className="mt-2 text-xs text-slate-500">{description}</p>}
        </div>

        <div
          className={clsx(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
            'transition-transform duration-200 group-hover:scale-105',
            s.bg,
            s.text,
            s.border,
            '[&>svg]:h-[19px] [&>svg]:w-[19px]',
          )}
        >
          {icon}
        </div>
      </div>

      {trend && (
        <div className="mt-5 flex min-h-[20px] items-center gap-2 border-t border-slate-100 pt-3">
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-bold tabular-nums',
              isPositive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700',
            )}
          >
            <span aria-hidden="true">{isPositive ? '↑' : '↓'}</span>
            {Math.abs(trend.value)}%
          </span>

          <span className="text-[11px] text-slate-400">{trend.label}</span>
        </div>
      )}
    </div>
  );
}
