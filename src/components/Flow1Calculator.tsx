import { useId, useMemo, useState } from 'react';
import { Copy, Check, BookmarkPlus, ArrowRight, Minus, Plus } from 'lucide-react';
import {
  calculateFlow1,
  type BankFeeConfig,
  type Flow1Mode,
  type P2PFeeConfig,
} from '../lib/calculator';
import {
  buildFlow1WhatsApp,
  formatCop,
  formatCopNumber,
  formatFeeLabel,
  formatRate,
  formatSignedCop,
  formatSignedPercent,
  formatSignedUsd,
  formatUsdt,
  formatVes,
  parseLocaleNumber,
} from '../lib/format';
import { VerdictCard } from './VerdictCard';
import type { HistoryItem } from '../hooks/useHistory';

type RefSource = 'trm' | 'binanceCop' | 'manual';

interface Flow1CalculatorProps {
  streetCopPerVes: number;
  onChangeStreetCopPerVes: (val: number) => void;
  trm: number;
  binanceVesBuy: number;
  binanceCopSell: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
  onSaveHistory: (item: Omit<HistoryItem, 'id' | 'createdAt'>) => void;
}

const STREET_PRESETS = [2.8, 2.9, 3.0, 3.1];
const COP_PRESETS = [100_000, 300_000, 500_000, 1_000_000];

export function Flow1Calculator({
  streetCopPerVes,
  onChangeStreetCopPerVes,
  trm,
  binanceVesBuy,
  binanceCopSell,
  p2pFee,
  bankFee,
  onSaveHistory,
}: Flow1CalculatorProps) {
  const [mode, setMode] = useState<Flow1Mode>('cop');
  const [amountDraft, setAmountDraft] = useState('500000');
  const [streetDraft, setStreetDraft] = useState(() => streetCopPerVes.toFixed(2));
  const [refSource, setRefSource] = useState<RefSource>('trm');
  const [manualRefDraft, setManualRefDraft] = useState(() => (trm > 0 ? trm.toFixed(2) : '3400'));
  const [targetMarginDraft, setTargetMarginDraft] = useState('2');
  const [note, setNote] = useState('');
  const [copiedKind, setCopiedKind] = useState<'client' | 'internal' | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const amountId = useId();
  const streetId = useId();
  const manualRefId = useId();
  const marginId = useId();
  const noteId = useId();

  const amount = parseLocaleNumber(amountDraft);
  const targetMarginPercent = parseLocaleNumber(targetMarginDraft);

  const refRate =
    refSource === 'trm'
      ? trm
      : refSource === 'binanceCop'
        ? binanceCopSell
        : parseLocaleNumber(manualRefDraft);

  const refLabel =
    refSource === 'trm'
      ? 'TRM Colombia'
      : refSource === 'binanceCop'
        ? 'Binance USDT/COP'
        : 'Manual';

  const result = useMemo(
    () =>
      calculateFlow1({
        mode,
        amount,
        streetCopPerVes,
        binanceVesBuy,
        referenceCopPerUsd: refRate,
        p2pFee,
        bankFee,
        targetMarginPercent,
      }),
    [mode, amount, streetCopPerVes, binanceVesBuy, refRate, p2pFee, bankFee, targetMarginPercent],
  );

  const updateStreet = (next: number) => {
    const clamped = Math.max(0.01, Math.round(next * 100) / 100);
    onChangeStreetCopPerVes(clamped);
    setStreetDraft(clamped.toFixed(2));
  };

  const amountLabel =
    mode === 'cop'
      ? 'Pesos que entregas (COP)'
      : mode === 'ves'
        ? 'Bolívares que te transfieren (Bs)'
        : 'USDT netos que quieres recibir';

  const alertMessage = useMemo(() => {
    if (!result.valid) return null;
    if (result.minCopBreakEven === null) {
      return `Con ${formatRate(streetCopPerVes, 2)} COP/Bs y Binance ${formatRate(binanceVesBuy, 2)} Bs/USDT sales perdiendo antes de comisiones frente a ${refLabel}.`;
    }
    if (p2pFee.mode === 'fixed' && p2pFee.fixedUsdt > 0 && result.copGiven < result.minCopBreakEven) {
      return `La comisión fija de ${p2pFee.fixedUsdt.toFixed(2)} USDT se come tu margen: necesitas al menos ${formatCop(result.minCopBreakEven)} para quedar en tablas.`;
    }
    return null;
  }, [result, streetCopPerVes, binanceVesBuy, refLabel, p2pFee]);

  const handleCopy = async (kind: 'client' | 'internal') => {
    if (!result.valid) return;
    const text = buildFlow1WhatsApp(kind, {
      result,
      streetCopPerVes,
      binanceVesBuy,
      refLabel,
      refRate,
      p2pFee,
      bankFee,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    } catch {
      // Clipboard blocked fallback
      window.prompt('Copia el resumen:', text);
    }
  };

  const handleSave = () => {
    if (!result.valid) return;
    onSaveHistory({
      flow: 'cop-to-usdt',
      note: note.trim(),
      headline: `${formatCop(result.copGiven)} → ${formatUsdt(result.usdtNet)}`,
      subline: `${formatVes(result.vesReceived)} (${formatRate(streetCopPerVes, 2)} COP/Bs) · Binance ${formatRate(binanceVesBuy, 2)} Bs · Ref. ${refLabel}`,
      profitUsd: result.profitUsdt,
      profitCop: result.profitCop,
      profitPercent: result.profitPercent,
      verdict: result.verdict,
      copAmount: result.copGiven,
      vesAmount: result.vesReceived,
      usdtAmount: result.usdtNet,
      streetRate: streetCopPerVes,
      refRate,
      refLabel,
      binanceRate: binanceVesBuy,
    });
    setNote('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const modes: Array<{ value: Flow1Mode; label: string }> = [
    { value: 'cop', label: 'Entrego COP' },
    { value: 'ves', label: 'Me pasan Bs' },
    { value: 'targetUsdt', label: 'Quiero USDT' },
  ];

  return (
    <div className="space-y-5">
      {/* Inputs Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-[var(--text-secondary)]">
            ¿Desde qué dato quieres calcular?
          </legend>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1">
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
                    name="flow1-mode"
                    value={m.value}
                    checked={active}
                    onChange={() => {
                      setMode(m.value);
                      if (m.value === 'cop') setAmountDraft('500000');
                      if (m.value === 'ves') setAmountDraft('170000');
                      if (m.value === 'targetUsdt') setAmountDraft('150');
                    }}
                    className="sr-only"
                  />
                  {m.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Amount Input */}
          <div className="space-y-2">
            <label htmlFor={amountId} className="block text-sm font-semibold text-[var(--text-primary)]">
              {amountLabel}
            </label>
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
              placeholder="Ej. 500000"
              className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
            />
            {mode === 'cop' && (
              <div className="flex flex-wrap gap-1.5">
                {COP_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountDraft(String(preset))}
                    className="min-h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-semibold tabular-nums text-[var(--text-primary)] transition hover:border-[var(--accent)]"
                  >
                    {preset === 1_000_000 ? '1M' : `${preset / 1000}k`}
                  </button>
                ))}
              </div>
            )}
            {mode === 'ves' && (
              <div className="flex items-center gap-2 pt-1">
                <label htmlFor={marginId} className="text-xs font-medium text-[var(--text-secondary)]">
                  Margen objetivo (%)
                </label>
                <input
                  id={marginId}
                  type="text"
                  inputMode="decimal"
                  value={targetMarginDraft}
                  onChange={(e) => setTargetMarginDraft(e.target.value)}
                  className="min-h-9 w-20 rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
                />
              </div>
            )}
          </div>

          {/* Street Rate (explicit COP per 1 Bs) */}
          <div className="space-y-2">
            <label htmlFor={streetId} className="block text-sm font-semibold text-[var(--text-primary)]">
              Tasa calle — COP por 1 Bs
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateStreet(streetCopPerVes - 0.05)}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--surface-muted)] text-[var(--text-primary)] transition hover:border-[var(--accent)]"
                aria-label="Bajar tasa calle en 0.05 COP por Bs"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="relative flex-1">
                <input
                  id={streetId}
                  type="text"
                  inputMode="decimal"
                  value={streetDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setStreetDraft(v);
                    const parsed = parseLocaleNumber(v);
                    if (parsed > 0) onChangeStreetCopPerVes(parsed);
                  }}
                  onBlur={() => {
                    if (streetCopPerVes > 0) setStreetDraft(streetCopPerVes.toFixed(2));
                  }}
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 pr-18 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                  aria-describedby="street-helper"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--text-secondary)]">
                  COP/Bs
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateStreet(streetCopPerVes + 0.05)}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--surface-muted)] text-[var(--text-primary)] transition hover:border-[var(--accent)]"
                aria-label="Subir tasa calle en 0.05 COP por Bs"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {STREET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateStreet(preset)}
                    className={`min-h-8 rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition ${
                      Math.abs(streetCopPerVes - preset) < 0.001
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {preset.toFixed(2)}
                  </button>
                ))}
              </div>
              <span id="street-helper" className="text-xs text-[var(--text-secondary)] tabular-nums">
                1 Bs = {formatRate(streetCopPerVes, 2)} COP
              </span>
            </div>
          </div>
        </div>

        {/* Comparison Reference */}
        <fieldset className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <legend className="text-sm font-semibold text-[var(--text-primary)]">
            Comparar ganancia/pérdida contra:
          </legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  value: 'trm',
                  title: 'TRM Colombia',
                  sub: trm > 0 ? `${formatCopNumber(trm)} COP` : 'Sin dato',
                },
                {
                  value: 'binanceCop',
                  title: 'Binance USDT/COP',
                  sub: binanceCopSell > 0 ? `${formatCopNumber(binanceCopSell)} COP` : 'Sin dato',
                },
                { value: 'manual', title: 'Manual', sub: 'Personalizada' },
              ] as const
            ).map((opt) => {
              const active = refSource === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 text-[var(--text-primary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="flow1-ref"
                    value={opt.value}
                    checked={active}
                    onChange={() => setRefSource(opt.value)}
                    className="sr-only"
                  />
                  <span className="font-semibold">{opt.title}</span>
                  <span className={`text-xs tabular-nums ${active ? 'opacity-90' : 'text-[var(--text-secondary)]'}`}>
                    {opt.sub}
                  </span>
                </label>
              );
            })}

            {refSource === 'manual' && (
              <div className="flex items-center gap-1.5">
                <label htmlFor={manualRefId} className="sr-only">
                  Tasa de referencia manual en COP por USD
                </label>
                <input
                  id={manualRefId}
                  type="text"
                  inputMode="decimal"
                  value={manualRefDraft}
                  onChange={(e) => setManualRefDraft(e.target.value)}
                  className="min-h-11 w-32 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-semibold tabular-nums text-[var(--text-primary)]"
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">COP/USD</span>
              </div>
            )}
          </div>
        </fieldset>
      </section>

      {/* Verdict Card */}
      <VerdictCard
        verdict={result.verdict}
        valid={result.valid}
        primaryValue={formatSignedCop(result.profitCop)}
        secondaryValue={`${formatSignedUsd(result.profitUsdt, 'USDT')} frente a ${refLabel} (${formatCopNumber(refRate)} COP)`}
        percentLabel={formatSignedPercent(result.profitPercent)}
        alertMessage={alertMessage}
        metrics={[
          {
            label: 'USDT netos',
            value: formatUsdt(result.usdtNet),
            hint: `Brutos: ${result.usdtGross.toFixed(2)}`,
          },
          {
            label: 'Costo real / USDT',
            value: result.effectiveCopPerUsdt ? `${formatCopNumber(result.effectiveCopPerUsdt)} COP` : '—',
            hint: `Ref: ${formatCopNumber(refRate)}`,
          },
          {
            label: mode === 'ves' ? 'Tope COP (tablas)' : 'Máx. COP/Bs',
            value:
              mode === 'ves' && result.maxCopToBreakEven !== null
                ? formatCop(result.maxCopToBreakEven)
                : result.maxStreetCopPerVes !== null
                  ? `${formatRate(result.maxStreetCopPerVes, 2)} COP/Bs`
                  : '—',
            hint:
              mode === 'ves' && result.suggestedCopForMargin !== null
                ? `Sugerido (${targetMarginPercent}%): ${formatCopNumber(result.suggestedCopForMargin)}`
                : result.maxBinanceVesBuy !== null
                  ? `Binance máx: ${formatRate(result.maxBinanceVesBuy, 2)}`
                  : undefined,
          },
          {
            label: 'Mín. en tablas',
            value:
              result.minCopBreakEven === null
                ? 'Tasa en pérdida'
                : result.minCopBreakEven === 0
                  ? 'Cualquier monto'
                  : formatCop(result.minCopBreakEven),
            hint: p2pFee.mode === 'fixed' ? `Fee: ${p2pFee.fixedUsdt.toFixed(2)} USDT` : formatFeeLabel(p2pFee),
          },
        ]}
      />

      {/* Breakdown & Actions */}
      {result.valid && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Desglose paso a paso</h3>

          <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-sm tabular-nums text-[var(--text-primary)]">
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5 font-semibold">
              {formatCop(result.copGiven)}
            </li>
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5">
              <span className="font-semibold">{formatVes(result.vesReceived)}</span>
              <span className="ml-1.5 text-xs text-[var(--text-secondary)]">
                (÷ {formatRate(streetCopPerVes, 2)})
              </span>
            </li>
            {bankFee.enabled && (
              <>
                <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <li className="rounded-lg bg-[var(--warn-bg)] px-3 py-1.5 text-[var(--warn-text)]">
                  <span className="font-semibold">-{formatVes(result.vesBankFee)}</span>
                  <span className="ml-1 text-xs">({bankFee.percent}% banco)</span>
                </li>
              </>
            )}
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg bg-[var(--surface-muted)] px-3 py-1.5">
              <span className="font-semibold">{formatUsdt(result.usdtGross)}</span>
              <span className="ml-1.5 text-xs text-[var(--text-secondary)]">
                (÷ {formatRate(binanceVesBuy, 2)} Bs)
              </span>
            </li>
            {result.p2pFeeUsdt > 0 && (
              <>
                <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <li className="rounded-lg bg-[var(--warn-bg)] px-3 py-1.5 text-[var(--warn-text)]">
                  <span className="font-semibold">-{formatUsdt(result.p2pFeeUsdt)}</span>
                  <span className="ml-1 text-xs">(P2P)</span>
                </li>
              </>
            )}
            <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <li className="rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-3 py-1.5 font-bold">
              {formatUsdt(result.usdtNet)} netos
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
