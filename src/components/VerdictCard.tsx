import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { Verdict } from '../lib/calculator';

interface VerdictMetric {
  label: string;
  value: string;
  hint?: string;
}

interface VerdictCardProps {
  verdict: Verdict;
  valid: boolean;
  primaryValue: string;
  secondaryValue: string;
  percentLabel: string;
  metrics: VerdictMetric[];
  alertMessage?: string | null;
}

export function VerdictCard({
  verdict,
  valid,
  primaryValue,
  secondaryValue,
  percentLabel,
  metrics,
  alertMessage,
}: VerdictCardProps) {
  if (!valid) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/50 p-5 text-center">
        <p className="text-sm font-medium text-[var(--text-secondary)]">
          Ingresa un monto y verifica que las tasas sean mayores a 0 para ver si ganas o pierdes.
        </p>
      </div>
    );
  }

  const config =
    verdict === 'profit'
      ? {
          label: 'GANAS',
          Icon: TrendingUp,
          styleClass:
            'border-[var(--profit-border)] bg-[var(--profit-bg)] text-[var(--profit-text)]',
        }
      : verdict === 'loss'
        ? {
            label: 'PIERDES',
            Icon: TrendingDown,
            styleClass: 'border-[var(--loss-border)] bg-[var(--loss-bg)] text-[var(--loss-text)]',
          }
        : {
            label: 'EN TABLAS',
            Icon: Minus,
            styleClass: 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]',
          };

  const { Icon } = config;

  return (
    <div className={`rounded-2xl border-2 p-5 transition-colors ${config.styleClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-sm font-bold tracking-wide">
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span>{config.label}</span>
          </div>
          <p className="text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
            {primaryValue}
          </p>
          <p className="text-sm font-semibold tabular-nums opacity-90">{secondaryValue}</p>
        </div>

        <span className="inline-flex items-center rounded-xl border border-current/25 bg-[var(--surface)]/70 px-3 py-1.5 text-base font-bold tabular-nums text-[var(--text-primary)]">
          {percentLabel}
        </span>
      </div>

      {alertMessage && (
        <p className="mt-3 rounded-xl border border-current/25 bg-[var(--surface)]/65 px-3 py-2 text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
          {alertMessage}
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-current/20 pt-4 sm:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0">
            <dt className="text-xs font-medium text-[var(--text-secondary)]">{metric.label}</dt>
            <dd className="mt-0.5 truncate text-sm font-bold tabular-nums text-[var(--text-primary)] sm:text-base">
              {metric.value}
            </dd>
            {metric.hint && (
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">{metric.hint}</p>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
