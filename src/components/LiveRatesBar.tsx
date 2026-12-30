import { useId, useState } from 'react';
import { Pencil, RotateCcw, Check, X } from 'lucide-react';
import type { OverrideKey, RateOverrides, RatesPayload } from '../lib/rates';
import { getSourceLabel } from '../lib/rates';
import { formatRate, formatShortDate, parseLocaleNumber } from '../lib/format';

interface LiveRatesBarProps {
  data: RatesPayload | null;
  effectiveRates: {
    trm: number;
    bcv: number;
    binanceVesBuy: number;
    binanceVesSell: number;
    binanceCopBuy: number;
    binanceCopSell: number;
  };
  overrides: RateOverrides;
  hasOverrides: boolean;
  onSetOverride: (key: OverrideKey, value: number | null) => void;
  onResetAllOverrides: () => void;
}

interface EditableRateRowProps {
  label: string;
  unit: string;
  value: number;
  liveValue: number | null;
  isEdited: boolean;
  onSave: (value: number | null) => void;
  decimals?: 2 | 4;
  compact?: boolean;
}

function EditableRateValue({
  label,
  unit,
  value,
  liveValue,
  isEdited,
  onSave,
  decimals = 2,
  compact = false,
}: EditableRateRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputId = useId();

  const startEdit = () => {
    setDraft(value > 0 ? String(Number(value.toFixed(decimals))) : '');
    setEditing(true);
  };

  const commit = () => {
    const parsed = parseLocaleNumber(draft);
    if (parsed > 0) {
      if (liveValue !== null && Math.abs(parsed - liveValue) < 0.0001) {
        onSave(null);
      } else {
        onSave(parsed);
      }
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Editar {label} ({unit})
        </label>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
          }}
          className="min-h-10 w-full min-w-0 rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-2.5 text-base font-semibold tabular-nums text-[var(--text-primary)]"
          placeholder={unit}
        />
        <button
          type="submit"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-fg)]"
          aria-label={`Guardar ${label}`}
        >
          <Check className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--surface)] text-[var(--text-secondary)]"
          aria-label="Cancelar edición"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-1.5">
          <span
            className={`tabular-nums font-bold tracking-tight text-[var(--text-primary)] ${
              compact ? 'text-base' : 'text-xl'
            }`}
          >
            {value > 0 ? formatRate(value, decimals) : 'Sin dato'}
          </span>
          <span className="text-xs font-medium text-[var(--text-secondary)]">{unit}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {isEdited && (
          <button
            type="button"
            onClick={() => onSave(null)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--accent)] transition hover:bg-[var(--surface-muted)]"
            aria-label={`Restaurar ${label} al valor en vivo`}
            title="Volver al valor en vivo"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={startEdit}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
          aria-label={`Editar ${label}`}
          title={`Editar ${label}`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function LiveRatesBar({
  data,
  effectiveRates,
  overrides,
  hasOverrides,
  onSetOverride,
  onResetAllOverrides,
}: LiveRatesBarProps) {
  const bcvVsVesSpread =
    effectiveRates.bcv > 0 && effectiveRates.binanceVesSell > 0
      ? ((effectiveRates.binanceVesSell - effectiveRates.bcv) / effectiveRates.bcv) * 100
      : null;

  return (
    <section aria-labelledby="tasas-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tasas-heading" className="text-sm font-semibold text-[var(--text-secondary)]">
          Tasas de referencia (toca el lápiz para modificar)
        </h2>
        {hasOverrides && (
          <button
            type="button"
            onClick={onResetAllOverrides}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--surface-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar todas a en vivo
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* TRM Colombia */}
        <article className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">TRM Colombia</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {data?.trm ? `${getSourceLabel(data.trm.source)}${data.trm.date ? ` · ${formatShortDate(data.trm.date)}` : ''}` : 'Sin dato automático'}
              </p>
            </div>
            {overrides.trm !== undefined && (
              <span className="rounded-md bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
                Editada
              </span>
            )}
          </div>
          <EditableRateValue
            label="TRM Colombia"
            unit="COP/USD"
            value={effectiveRates.trm}
            liveValue={data?.trm?.value ?? null}
            isEdited={overrides.trm !== undefined}
            onSave={(val) => onSetOverride('trm', val)}
            decimals={2}
          />
        </article>

        {/* BCV Oficial */}
        <article className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">BCV Oficial</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {data?.bcv ? `${getSourceLabel(data.bcv.source)}${data.bcv.date ? ` · ${formatShortDate(data.bcv.date)}` : ''}` : 'Sin dato automático'}
              </p>
            </div>
            {overrides.bcv !== undefined ? (
              <span className="rounded-md bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
                Editada
              </span>
            ) : bcvVsVesSpread !== null ? (
              <span
                className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--text-secondary)]"
                title="Diferencia entre Binance SELL USDT/VES y BCV"
              >
                Brecha {bcvVsVesSpread >= 0 ? '+' : ''}
                {bcvVsVesSpread.toFixed(1)}%
              </span>
            ) : null}
          </div>
          <EditableRateValue
            label="BCV Oficial"
            unit="Bs/USD"
            value={effectiveRates.bcv}
            liveValue={data?.bcv?.value ?? null}
            isEdited={overrides.bcv !== undefined}
            onSave={(val) => onSetOverride('bcv', val)}
            decimals={2}
          />
        </article>

        {/* Binance P2P USDT/VES */}
        <article className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Binance USDT/VES</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {data?.binanceVes ? getSourceLabel(data.binanceVes.source) : 'Sin dato automático'}
              </p>
            </div>
            {(overrides.binanceVesBuy !== undefined || overrides.binanceVesSell !== undefined) && (
              <span className="rounded-md bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
                Editada
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Compra USDT (Flujo 1)</p>
              <EditableRateValue
                label="Binance VES Compra"
                unit="Bs"
                value={effectiveRates.binanceVesBuy}
                liveValue={data?.binanceVes?.buy ?? null}
                isEdited={overrides.binanceVesBuy !== undefined}
                onSave={(val) => onSetOverride('binanceVesBuy', val)}
                decimals={2}
                compact
              />
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-1.5">
              <p className="text-xs text-[var(--text-secondary)]">Venta USDT (Flujo 2)</p>
              <EditableRateValue
                label="Binance VES Venta"
                unit="Bs"
                value={effectiveRates.binanceVesSell}
                liveValue={data?.binanceVes?.sell ?? null}
                isEdited={overrides.binanceVesSell !== undefined}
                onSave={(val) => onSetOverride('binanceVesSell', val)}
                decimals={2}
                compact
              />
            </div>
          </div>
        </article>

        {/* Binance P2P USDT/COP */}
        <article className="flex flex-col justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Binance USDT/COP</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {data?.binanceCop ? getSourceLabel(data.binanceCop.source) : 'Sin dato automático'}
              </p>
            </div>
            {(overrides.binanceCopBuy !== undefined || overrides.binanceCopSell !== undefined) && (
              <span className="rounded-md bg-[var(--warn-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
                Editada
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Venta USDT (Ref. Flujo 1)</p>
              <EditableRateValue
                label="Binance COP Venta"
                unit="COP"
                value={effectiveRates.binanceCopSell}
                liveValue={data?.binanceCop?.sell ?? null}
                isEdited={overrides.binanceCopSell !== undefined}
                onSave={(val) => onSetOverride('binanceCopSell', val)}
                decimals={2}
                compact
              />
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-1.5">
              <p className="text-xs text-[var(--text-secondary)]">Compra USDT</p>
              <EditableRateValue
                label="Binance COP Compra"
                unit="COP"
                value={effectiveRates.binanceCopBuy}
                liveValue={data?.binanceCop?.buy ?? null}
                isEdited={overrides.binanceCopBuy !== undefined}
                onSave={(val) => onSetOverride('binanceCopBuy', val)}
                decimals={2}
                compact
              />
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
