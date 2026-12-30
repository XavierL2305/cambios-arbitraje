import { useId, useMemo, useState } from 'react';
import { Copy, Check, BookmarkPlus, ArrowRight } from 'lucide-react';
import {
  calculateFlow2,
  type BankFeeConfig,
  type Flow2Mode,
  type P2PFeeConfig,
} from '../lib/calculator';
import {
  buildFlow2WhatsApp,
  formatFeeLabel,
  formatRate,
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  formatUsdt,
  formatVes,
  parseLocaleNumber,
} from '../lib/format';
import { VerdictCard } from './VerdictCard';
import type { HistoryItem } from '../hooks/useHistory';

type DeliveryPreset = 'bcv' | 'avg' | 'custom';

interface Flow2CalculatorProps {
  bcvRate: number;
  binanceVesSell: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
  onSaveHistory: (item: Omit<HistoryItem, 'id' | 'createdAt'>) => void;
}

const USD_PRESETS = [50, 100, 200, 500];

export function Flow2Calculator({
  bcvRate,
  binanceVesSell,
  p2pFee,
  bankFee,
  onSaveHistory,
}: Flow2CalculatorProps) {
  const [mode, setMode] = useState<Flow2Mode>('usdCash');
  const [amountDraft, setAmountDraft] = useState('100');
  const [deliveryPreset, setDeliveryPreset] = useState<DeliveryPreset>('bcv');
  const [customDeliveryDraft, setCustomDeliveryDraft] = useState(() =>
    bcvRate > 0 ? bcvRate.toFixed(2) : '950',
  );
  const [usdOverrideDraft, setUsdOverrideDraft] = useState('');
  const [note, setNote] = useState('');
  const [copiedKind, setCopiedKind] = useState<'client' | 'internal' | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const amountId = useId();
  const customRateId = useId();
  const usdOverrideId = useId();
  const noteId = useId();

  const avgRate = bcvRate > 0 && binanceVesSell > 0 ? (bcvRate + binanceVesSell) / 2 : 0;

  const deliveryVesPerUsd =
    deliveryPreset === 'bcv'
      ? bcvRate
      : deliveryPreset === 'avg'
        ? avgRate
        : parseLocaleNumber(customDeliveryDraft);

  const deliveryLabel =
    deliveryPreset === 'bcv'
      ? 'BCV'
      : deliveryPreset === 'avg'
        ? 'Promedio BCV/Binance'
        : 'Personalizada';

  const amount = parseLocaleNumber(amountDraft);
  const usdOverrideParsed = parseLocaleNumber(usdOverrideDraft);

  const result = useMemo(
    () =>
      calculateFlow2({
        mode,
        amount,
        deliveryVesPerUsd,
        binanceVesSell,
        usdCashOverride: mode === 'vesRequested' && usdOverrideParsed > 0 ? usdOverrideParsed : null,
        bcvRate: bcvRate > 0 ? bcvRate : null,
        p2pFee,
        bankFee,
      }),
    [mode, amount, deliveryVesPerUsd, binanceVesSell, usdOverrideParsed, bcvRate, p2pFee, bankFee],
  );

  const handleCopy = async (kind: 'client' | 'internal') => {
    if (!result.valid) return;
    const text = buildFlow2WhatsApp(kind, {
      result,
      deliveryVesPerUsd,
      deliveryLabel,
      binanceVesSell,
      p2pFee,
      bankFee,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    } catch {
      window.prompt('Copia el resumen:', text);
    }
  };

  const handleSave = () => {
    if (!result.valid) return;
    onSaveHistory({
      flow: 'usdt-to-usd',
      note: note.trim(),
      headline: `${formatUsdt(result.usdtTotalCost)} → ${formatUsd(result.usdCashReceived)}`,
      subline: `${formatVes(result.vesDelivered)} (${formatRate(deliveryVesPerUsd, 2)} Bs/USD · ${deliveryLabel}) · Binance ${formatRate(binanceVesSell, 2)} Bs`,
      profitUsd: result.profitUsd,
      profitCop: null,
      profitPercent: result.profitPercent,
      verdict: result.verdict,
      vesAmount: result.vesDelivered,
      usdCashAmount: result.usdCashReceived,
      usdtAmount: result.usdtTotalCost,
      deliveryRate: deliveryVesPerUsd,
      binanceRate: binanceVesSell,
    });
    setNote('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const modes: Array<{ value: Flow2Mode; label: string }> = [
    { value: 'usdCash', label: 'Me dan USD efectivo' },
    { value: 'vesRequested', label: 'Me piden Bs exactos' },
  ];

  return (
    <div className="space-y-5">
      {/* Inputs Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <fieldset className="flex-1 space-y-2 min-w-[240px]">
            <legend className="text-sm font-semibold text-[var(--text-secondary)]">
              ¿Qué dato tienes a mano?
            </legend>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1">
              {modes.map((m) => {
                const active = mode === m.value;
                return (
                  <label
                    key={m.value}
                    className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-xs font-semibold transition sm:text-sm ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="flow2-mode"
                      value={m.value}
                      checked={active}
                      onChange={() => {
                        setMode(m.value);
                        if (m.value === 'usdCash') setAmountDraft('100');
                        if (m.value === 'vesRequested') setAmountDraft('95000');
                      }}
                      className="sr-only"
                    />
                    {m.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {result.bcvVsBinanceSpreadPercent !== null && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 px-3.5 py-2 text-right">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Brecha BCV vs Binance</p>
              <p className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                {formatSignedPercent(result.bcvVsBinanceSpreadPercent)}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Amount Input */}
          <div className="space-y-2">
            <label htmlFor={amountId} className="block text-sm font-semibold text-[var(--text-primary)]">
              {mode === 'usdCash' ? 'Dólares en efectivo que recibes (USD)' : 'Bolívares que te piden transferir (Bs)'}
            </label>
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
              placeholder={mode === 'usdCash' ? 'Ej. 100' : 'Ej. 95000'}
              className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
            />
            {mode === 'usdCash' ? (
              <div className="flex flex-wrap gap-1.5">
                {USD_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountDraft(String(preset))}
                    className="min-h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-semibold tabular-nums text-[var(--text-primary)] transition hover:border-[var(--accent)]"
                  >
                    ${preset}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-1 pt-1">
                <label htmlFor={usdOverrideId} className="block text-xs font-medium text-[var(--text-secondary)]">
                  USD efectivo real que te entregan (opcional)
                </label>
                <input
                  id={usdOverrideId}
                  type="text"
                  inputMode="decimal"
                  value={usdOverrideDraft}
                  onChange={(e) => setUsdOverrideDraft(e.target.value)}
                  placeholder={
                    deliveryVesPerUsd > 0 && amount > 0
                      ? `Auto: ${(amount / deliveryVesPerUsd).toFixed(2)} USD`
                      : 'Calculado según tasa'
                  }
                  className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
                />
              </div>
            )}
          </div>

          {/* Delivery Rate Preset Selector */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--text-primary)]">
              Tasa de entrega — Bs por 1 USD
            </legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  {
                    value: 'bcv',
                    title: 'BCV Oficial',
                    sub: bcvRate > 0 ? `${formatRate(bcvRate, 2)} Bs` : 'Sin dato',
                  },
                  {
                    value: 'avg',
                    title: 'Promedio',
                    sub: avgRate > 0 ? `${formatRate(avgRate, 2)} Bs` : 'Sin dato',
                  },
                  { value: 'custom', title: 'Personalizada', sub: 'Editar Bs/USD' },
                ] as const
              ).map((opt) => {
                const active = deliveryPreset === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="flow2-delivery"
                      value={opt.value}
                      checked={active}
                      onChange={() => {
                        setDeliveryPreset(opt.value);
                        if (opt.value === 'custom' && bcvRate > 0) {
                          setCustomDeliveryDraft(bcvRate.toFixed(2));
                        }
                      }}
                      className="sr-only"
                    />
                    <span className="font-semibold">{opt.title}</span>
                    <span className={`text-xs tabular-nums ${active ? 'opacity-90' : 'text-[var(--text-secondary)]'}`}>
                      {opt.sub}
                    </span>
                  </label>
                );
              })}
            </div>

            {deliveryPreset === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <label htmlFor={customRateId} className="sr-only">
                  Tasa personalizada en Bs por 1 USD
                </label>
                <input
                  id={customRateId}
                  type="text"
                  inputMode="decimal"
                  value={customDeliveryDraft}
                  onChange={(e) => setCustomDeliveryDraft(e.target.value)}
                  className="min-h-11 w-36 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-bold tabular-nums text-[var(--text-primary)]"
                />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Bs por 1 USD</span>
              </div>
            )}
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {deliveryVesPerUsd > 0
                ? `1 USD efectivo = ${formatRate(deliveryVesPerUsd, 2)} Bs · Venta Binance: ${formatRate(binanceVesSell, 2)} Bs/USDT`
                : 'Verifica la tasa de entrega y venta Binance P2P.'}
            </p>
          </fieldset>
        </div>
      </section>

      {/* Verdict Card */}
      <VerdictCard
        verdict={result.verdict}
        valid={result.valid}
        primaryValue={formatSignedUsd(result.profitUsd, 'USD')}
        secondaryValue={`Equivalente a ${formatVes(result.profitVes)} al cambio Binance SELL`}
        percentLabel={formatSignedPercent(result.profitPercent)}
        alertMessage={
          result.valid && result.profitUsd < 0
            ? `Para no perder necesitas cobrar al menos ${formatUsd(result.minUsdCashToBreakEven)} en efectivo.`
            : null
        }
        metrics={[
          {
            label: 'USDT gastados',
            value: formatUsdt(result.usdtTotalCost),
            hint: `Brutos: ${result.usdtGrossNeeded.toFixed(2)}`,
          },
          {
            label: 'Bs a transferir',
            value: formatVes(result.vesDelivered),
            hint: bankFee.enabled ? `+${formatVes(result.vesBankFee)} banco` : 'Sin fee banco',
          },
          {
            label: 'Costo / $1 USD',
            value: result.effectiveUsdtPerUsdCash ? `${result.effectiveUsdtPerUsdCash.toFixed(4)} USDT` : '—',
            hint: formatFeeLabel(p2pFee),
          },
          {
            label: 'Mín. en efectivo',
            value: formatUsd(result.minUsdCashToBreakEven),
            hint: 'Para quedar en tablas',
          },
        ]}
      />

      {/* Breakdown & Actions */}
      {result.valid && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Desglose paso a paso</h3>

          <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-sm tabular-nums text-[var(--text-primary)]">
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5 font-semibold">
              {formatVes(result.vesDelivered)}
            </li>
            {bankFee.enabled && (
              <>
                <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <li className="rounded-lg bg-[var(--warn-bg)] px-3 py-1.5 text-[var(--warn-text)]">
                  <span className="font-semibold">+{formatVes(result.vesBankFee)}</span>
                  <span className="ml-1 text-xs">({bankFee.percent}% banco)</span>
                </li>
              </>
            )}
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5">
              <span className="font-semibold">{formatUsdt(result.usdtGrossNeeded)}</span>
              <span className="ml-1.5 text-xs text-[var(--text-secondary)]">
                (÷ {formatRate(binanceVesSell, 2)} Bs)
              </span>
            </li>
            {result.p2pFeeUsdt > 0 && (
              <>
                <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <li className="rounded-lg bg-[var(--warn-bg)] px-3 py-1.5 text-[var(--warn-text)]">
                  <span className="font-semibold">+{formatUsdt(result.p2pFeeUsdt)}</span>
                  <span className="ml-1 text-xs">(P2P)</span>
                </li>
              </>
            )}
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5 font-semibold">
              {formatUsdt(result.usdtTotalCost)} total
            </li>
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-3 py-1.5 font-bold">
              Recibes {formatUsd(result.usdCashReceived)}
            </li>
          </ol>

          <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopy('client')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] transition hover:opacity-90"
              >
                {copiedKind === 'client' ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedKind === 'client' ? 'Copiado' : 'Copiar para cliente'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopy('internal')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-muted)]"
              >
                {copiedKind === 'internal' ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedKind === 'internal' ? 'Copiado' : 'Copiar interno'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={noteId} className="sr-only">
                Nota opcional para guardar en el historial
              </label>
              <input
                id={noteId}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nota (ej. cliente o banco)"
                className="min-h-11 flex-1 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] sm:w-52 sm:flex-none"
              />
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--surface-muted)] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]"
              >
                {savedNotice ? (
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                )}
                {savedNotice ? 'Guardado' : 'Guardar'}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
