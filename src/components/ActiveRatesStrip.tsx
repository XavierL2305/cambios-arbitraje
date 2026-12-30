import { SlidersHorizontal } from 'lucide-react';
import type { BankFeeConfig, P2PFeeConfig } from '../lib/calculator';
import { formatCopNumber, formatFeeLabel, formatRate } from '../lib/format';

interface ActiveRatesStripProps {
  flow: 'flow1' | 'flow2';
  trm: number;
  bcv: number;
  binanceVesBuy: number;
  binanceVesSell: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
  hasOverrides: boolean;
  onOpenTasas: () => void;
}

export function ActiveRatesStrip({
  flow,
  trm,
  bcv,
  binanceVesBuy,
  binanceVesSell,
  p2pFee,
  bankFee,
  hasOverrides,
  onOpenTasas,
}: ActiveRatesStripProps) {
  const pills =
    flow === 'flow1'
      ? [
          { label: 'TRM', value: trm > 0 ? `${formatCopNumber(trm)} COP` : '—' },
          { label: 'Binance BUY', value: binanceVesBuy > 0 ? `${formatRate(binanceVesBuy, 2)} Bs` : '—' },
          { label: 'P2P', value: formatFeeLabel(p2pFee) },
          ...(bankFee.enabled ? [{ label: 'Banco', value: `${bankFee.percent}%` }] : []),
        ]
      : [
          { label: 'BCV', value: bcv > 0 ? `${formatRate(bcv, 2)} Bs` : '—' },
          { label: 'Binance SELL', value: binanceVesSell > 0 ? `${formatRate(binanceVesSell, 2)} Bs` : '—' },
          { label: 'P2P', value: formatFeeLabel(p2pFee) },
          ...(bankFee.enabled ? [{ label: 'Banco', value: `${bankFee.percent}%` }] : []),
        ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm">
        {pills.map((pill) => (
          <span key={pill.label} className="inline-flex items-baseline gap-1 whitespace-nowrap">
            <span className="font-medium text-[var(--text-secondary)]">{pill.label}:</span>
            <span className="font-bold tabular-nums text-[var(--text-primary)]">{pill.value}</span>
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={onOpenTasas}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Ajustar tasas</span>
        {hasOverrides && (
          <span
            className="h-2 w-2 rounded-full bg-amber-500"
            title="Hay tasas editadas manualmente"
            aria-label="Hay tasas editadas manualmente"
          />
        )}
      </button>
    </div>
  );
}
