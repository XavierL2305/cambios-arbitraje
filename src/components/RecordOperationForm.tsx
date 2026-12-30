import { useId, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BookmarkPlus,
  Check,
  History,
  SlidersHorizontal,
} from 'lucide-react';
import {
  calculateRecordedFlow1,
  calculateRecordedFlow2,
  type BankFeeConfig,
  type P2PFeeConfig,
  type RecordedBinanceMode,
} from '../lib/calculator';
import {
  formatCop,
  formatCopNumber,
  formatFeeLabel,
  formatRate,
  formatSignedCop,
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  formatUsdt,
  formatVes,
  parseLocaleNumber,
} from '../lib/format';
import { VerdictCard } from './VerdictCard';
import type { HistoryItem, OperationFlow } from '../hooks/useHistory';

type RefSource = 'trm' | 'binanceCop' | 'manual';

interface RecordOperationFormProps {
  flow: OperationFlow;
  onChangeFlow: (flow: OperationFlow) => void;
  trm: number;
  binanceVesBuy: number;
  binanceVesSell: number;
  binanceCopSell: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
  onSaveHistory: (item: Omit<HistoryItem, 'id' | 'createdAt'>) => void;
  onOpenTasas: () => void;
  onViewHistory: () => void;
}

export function RecordOperationForm({
  flow,
  onChangeFlow,
  trm,
  binanceVesBuy,
  binanceVesSell,
  binanceCopSell,
  p2pFee,
  bankFee,
  onSaveHistory,
  onOpenTasas,
  onViewHistory,
}: RecordOperationFormProps) {
  // Flow 1 state
  const [copDraft, setCopDraft] = useState('');
  const [vesReceivedDraft, setVesReceivedDraft] = useState('');
  const [binanceMode1, setBinanceMode1] = useState<RecordedBinanceMode>('rate');
  const [binanceBuyDraft, setBinanceBuyDraft] = useState<string | null>(null);
  const [exactUsdtNetDraft, setExactUsdtNetDraft] = useState('');
  const [refSource, setRefSource] = useState<RefSource>('trm');
  const [manualRefDraft, setManualRefDraft] = useState<string | null>(null);

  // Flow 2 state
  const [vesDeliveredDraft, setVesDeliveredDraft] = useState('');
  const [usdCashDraft, setUsdCashDraft] = useState('');
  const [binanceMode2, setBinanceMode2] = useState<RecordedBinanceMode>('rate');
  const [binanceSellDraft, setBinanceSellDraft] = useState<string | null>(null);
  const [exactUsdtSpentDraft, setExactUsdtSpentDraft] = useState('');

  // Shared note & feedback
  const [note, setNote] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const copId = useId();
  const vesRecId = useId();
  const binanceBuyId = useId();
  const exactNetId = useId();
  const manualRefId = useId();
  const vesDelId = useId();
  const usdCashId = useId();
  const binanceSellId = useId();
  const exactSpentId = useId();
  const noteId = useId();

  const effectiveBinanceBuy =
    binanceBuyDraft !== null ? parseLocaleNumber(binanceBuyDraft) : binanceVesBuy;
  const effectiveBinanceSell =
    binanceSellDraft !== null ? parseLocaleNumber(binanceSellDraft) : binanceVesSell;
  const effectiveManualRef =
    manualRefDraft !== null ? parseLocaleNumber(manualRefDraft) : trm;

  const refRate =
    refSource === 'trm'
      ? trm
      : refSource === 'binanceCop'
        ? binanceCopSell
        : effectiveManualRef;

  const refLabel =
    refSource === 'trm'
      ? 'TRM Colombia'
      : refSource === 'binanceCop'
        ? 'Binance USDT/COP'
        : 'Manual';

  const copGiven = parseLocaleNumber(copDraft);
  const vesReceived = parseLocaleNumber(vesReceivedDraft);
  const exactUsdtNet = parseLocaleNumber(exactUsdtNetDraft);

  const result1 = useMemo(
    () =>
      calculateRecordedFlow1({
        copGiven,
        vesReceived,
        binanceMode: binanceMode1,
        binanceVesBuy: effectiveBinanceBuy,
        exactUsdtNet,
        referenceCopPerUsd: refRate,
        p2pFee,
        bankFee,
      }),
    [copGiven, vesReceived, binanceMode1, effectiveBinanceBuy, exactUsdtNet, refRate, p2pFee, bankFee],
  );

  const vesDelivered = parseLocaleNumber(vesDeliveredDraft);
  const usdCashReceived = parseLocaleNumber(usdCashDraft);
  const exactUsdtSpent = parseLocaleNumber(exactUsdtSpentDraft);

  const result2 = useMemo(
    () =>
      calculateRecordedFlow2({
        vesDelivered,
        usdCashReceived,
        binanceMode: binanceMode2,
        binanceVesSell: effectiveBinanceSell,
        exactUsdtSpent,
        p2pFee,
        bankFee,
      }),
    [vesDelivered, usdCashReceived, binanceMode2, effectiveBinanceSell, exactUsdtSpent, p2pFee, bankFee],
  );

  const activeValid = flow === 'cop-to-usdt' ? result1.valid : result2.valid;

  const handleSave = () => {
    if (flow === 'cop-to-usdt') {
      if (!result1.valid) return;
      const impliedRateText = result1.impliedCopPerVes
        ? `${formatRate(result1.impliedCopPerVes, 2)} COP/Bs`
        : '';
      const binanceText =
        binanceMode1 === 'exactUsdt' && result1.impliedBinanceVesRate
          ? `Exacto (${formatRate(result1.impliedBinanceVesRate, 2)} Bs)`
          : `Binance ${formatRate(effectiveBinanceBuy, 2)} Bs`;
      onSaveHistory({
        flow: 'cop-to-usdt',
        note: note.trim(),
        headline: `${formatCop(result1.copGiven)} → ${formatUsdt(result1.usdtNet)}`,
        subline: `${formatVes(result1.vesReceived)} (${impliedRateText}) · ${binanceText} · Ref. ${refLabel}`,
        profitUsd: result1.profitUsdt,
        profitCop: result1.profitCop,
        profitPercent: result1.profitPercent,
        verdict: result1.verdict,
        copAmount: result1.copGiven,
        vesAmount: result1.vesReceived,
        usdtAmount: result1.usdtNet,
        streetRate: result1.impliedCopPerVes ?? 0,
        refRate,
        refLabel,
        binanceRate:
          binanceMode1 === 'exactUsdt'
            ? result1.impliedBinanceVesRate ?? 0
            : effectiveBinanceBuy,
      });
    } else {
      if (!result2.valid) return;
      const impliedDeliveryText = result2.impliedDeliveryVesPerUsd
        ? `${formatRate(result2.impliedDeliveryVesPerUsd, 2)} Bs/USD`
        : '';
      const binanceText =
        binanceMode2 === 'exactUsdt' && result2.impliedBinanceVesRate
          ? `Exacto (${formatRate(result2.impliedBinanceVesRate, 2)} Bs)`
          : `Binance ${formatRate(effectiveBinanceSell, 2)} Bs`;
      onSaveHistory({
        flow: 'usdt-to-usd',
        note: note.trim(),
        headline: `${formatUsdt(result2.usdtTotalCost)} → ${formatUsd(result2.usdCashReceived)}`,
        subline: `${formatVes(result2.vesDelivered)} (${impliedDeliveryText}) · ${binanceText}`,
        profitUsd: result2.profitUsd,
        profitCop: null,
        profitPercent: result2.profitPercent,
        verdict: result2.verdict,
        vesAmount: result2.vesDelivered,
        usdCashAmount: result2.usdCashReceived,
        usdtAmount: result2.usdtTotalCost,
        deliveryRate: result2.impliedDeliveryVesPerUsd ?? 0,
        binanceRate:
          binanceMode2 === 'exactUsdt'
            ? result2.impliedBinanceVesRate ?? 0
            : effectiveBinanceSell,
      });
    }
    setNote('');
    setSavedNotice(true);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Registrar operación realizada
          </h2>
          <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
            Ingresa los montos reales que ya cambiaste para calcular tu tasa implícita y ver si ganas o pierdes en Binance.
          </p>
        </div>

        {/* Flow selector */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-[var(--text-secondary)]">
            ¿Qué cambio realizaste?
          </legend>
          <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1 sm:grid-cols-2">
            {(
              [
                { value: 'cop-to-usdt', label: 'COP → Bs → USDT', Icon: ArrowLeftRight },
                { value: 'usdt-to-usd', label: 'USDT → Bs → USD efectivo', Icon: Banknote },
              ] as const
            ).map((opt) => {
              const active = flow === opt.value;
              const { Icon } = opt;
              return (
                <label
                  key={opt.value}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="record-flow"
                    value={opt.value}
                    checked={active}
                    onChange={() => {
                      onChangeFlow(opt.value);
                      setSavedNotice(false);
                    }}
                    className="sr-only"
                  />
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {flow === 'cop-to-usdt' ? (
          <>
            {/* Real amounts */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor={copId} className="block text-sm font-semibold text-[var(--text-primary)]">
                  Pesos entregados (COP)
                </label>
                <input
                  id={copId}
                  type="text"
                  inputMode="decimal"
                  value={copDraft}
                  onChange={(e) => {
                    setCopDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder="Ej. 112000"
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={vesRecId} className="block text-sm font-semibold text-[var(--text-primary)]">
                  Bolívares recibidos (Bs)
                </label>
                <input
                  id={vesRecId}
                  type="text"
                  inputMode="decimal"
                  value={vesReceivedDraft}
                  onChange={(e) => {
                    setVesReceivedDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder="Ej. 38621"
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>
            </div>

            {result1.impliedCopPerVes !== null && (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-muted)]/70 px-3.5 py-2 text-sm">
                <span className="font-medium text-[var(--text-secondary)]">Tasa real implícita:</span>
                <span className="font-bold tabular-nums text-[var(--text-primary)]">
                  {formatRate(result1.impliedCopPerVes, 2)} COP/Bs
                </span>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  (1 Bs = {formatRate(result1.impliedCopPerVes, 4)} COP)
                </span>
              </div>
            )}

            {/* Binance conversion mode */}
            <fieldset className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <legend className="text-sm font-semibold text-[var(--text-primary)]">
                Al cambiar en Binance
              </legend>

              <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1 sm:grid-cols-2">
                {(
                  [
                    { value: 'rate', label: 'Estimar con tasa Binance' },
                    { value: 'exactUsdt', label: 'Ya cambié (USDT netos exactos)' },
                  ] as const
                ).map((m) => {
                  const active = binanceMode1 === m.value;
                  return (
                    <label
                      key={m.value}
                      className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition sm:text-sm ${
                        active
                          ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="record-binance-mode-1"
                        value={m.value}
                        checked={active}
                        onChange={() => setBinanceMode1(m.value)}
                        className="sr-only"
                      />
                      {m.label}
                    </label>
                  );
                })}
              </div>

              {binanceMode1 === 'rate' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="space-y-1">
                      <label htmlFor={binanceBuyId} className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Tasa Binance BUY (Bs por 1 USDT)
                      </label>
                      <input
                        id={binanceBuyId}
                        type="text"
                        inputMode="decimal"
                        value={
                          binanceBuyDraft !== null
                            ? binanceBuyDraft
                            : binanceVesBuy > 0
                              ? binanceVesBuy.toFixed(2)
                              : ''
                        }
                        onChange={(e) => setBinanceBuyDraft(e.target.value)}
                        placeholder="Ej. 1111.00"
                        className="min-h-11 w-40 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-bold tabular-nums text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-4 text-xs text-[var(--text-secondary)]">
                      <span>
                        Comisión P2P: <strong className="text-[var(--text-primary)]">{formatFeeLabel(p2pFee)}</strong>
                        {bankFee.enabled ? ` · Banco: ${bankFee.percent}%` : ' · Sin fee banco'}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenTasas}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                      >
                        <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                        Cambiar en Tasas
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor={exactNetId} className="block text-xs font-semibold text-[var(--text-secondary)]">
                    USDT netos exactos que te quedaron en Binance (ya descontadas comisiones)
                  </label>
                  <input
                    id={exactNetId}
                    type="text"
                    inputMode="decimal"
                    value={exactUsdtNetDraft}
                    onChange={(e) => setExactUsdtNetDraft(e.target.value)}
                    placeholder="Ej. 34.15"
                    className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)] sm:w-56"
                  />
                </div>
              )}
            </fieldset>

            {/* Reference comparison */}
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
                        name="record-flow1-ref"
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
                      value={manualRefDraft !== null ? manualRefDraft : trm > 0 ? trm.toFixed(2) : ''}
                      onChange={(e) => setManualRefDraft(e.target.value)}
                      className="min-h-11 w-32 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-semibold tabular-nums text-[var(--text-primary)]"
                    />
                    <span className="text-xs font-medium text-[var(--text-secondary)]">COP/USD</span>
                  </div>
                )}
              </div>
            </fieldset>
          </>
        ) : (
          <>
            {/* Flow 2 real amounts */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor={vesDelId} className="block text-sm font-semibold text-[var(--text-primary)]">
                  Bolívares transferidos (Bs)
                </label>
                <input
                  id={vesDelId}
                  type="text"
                  inputMode="decimal"
                  value={vesDeliveredDraft}
                  onChange={(e) => {
                    setVesDeliveredDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder="Ej. 95065"
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={usdCashId} className="block text-sm font-semibold text-[var(--text-primary)]">
                  USD en efectivo recibidos (USD)
                </label>
                <input
                  id={usdCashId}
                  type="text"
                  inputMode="decimal"
                  value={usdCashDraft}
                  onChange={(e) => {
                    setUsdCashDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder="Ej. 100"
                  className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>
            </div>

            {result2.impliedDeliveryVesPerUsd !== null && (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-muted)]/70 px-3.5 py-2 text-sm">
                <span className="font-medium text-[var(--text-secondary)]">Tasa real entregada:</span>
                <span className="font-bold tabular-nums text-[var(--text-primary)]">
                  {formatRate(result2.impliedDeliveryVesPerUsd, 2)} Bs/USD
                </span>
              </div>
            )}

            {/* Binance cost mode */}
            <fieldset className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <legend className="text-sm font-semibold text-[var(--text-primary)]">
                Costo en Binance
              </legend>

              <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-[var(--surface-muted)] p-1 sm:grid-cols-2">
                {(
                  [
                    { value: 'rate', label: 'Estimar con tasa Binance SELL' },
                    { value: 'exactUsdt', label: 'Ya cambié (USDT gastados exactos)' },
                  ] as const
                ).map((m) => {
                  const active = binanceMode2 === m.value;
                  return (
                    <label
                      key={m.value}
                      className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition sm:text-sm ${
                        active
                          ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="record-binance-mode-2"
                        value={m.value}
                        checked={active}
                        onChange={() => setBinanceMode2(m.value)}
                        className="sr-only"
                      />
                      {m.label}
                    </label>
                  );
                })}
              </div>

              {binanceMode2 === 'rate' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="space-y-1">
                    <label htmlFor={binanceSellId} className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Tasa Binance SELL (Bs por 1 USDT)
                    </label>
                    <input
                      id={binanceSellId}
                      type="text"
                      inputMode="decimal"
                      value={
                        binanceSellDraft !== null
                          ? binanceSellDraft
                          : binanceVesSell > 0
                            ? binanceVesSell.toFixed(2)
                            : ''
                      }
                      onChange={(e) => setBinanceSellDraft(e.target.value)}
                      placeholder="Ej. 1109.00"
                      className="min-h-11 w-40 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-bold tabular-nums text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-4 text-xs text-[var(--text-secondary)]">
                    <span>
                      Comisión P2P: <strong className="text-[var(--text-primary)]">{formatFeeLabel(p2pFee)}</strong>
                      {bankFee.enabled ? ` · Banco: ${bankFee.percent}%` : ' · Sin fee banco'}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenTasas}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                    >
                      <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                      Cambiar en Tasas
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor={exactSpentId} className="block text-xs font-semibold text-[var(--text-secondary)]">
                    USDT totales gastados en Binance (incluyendo comisiones)
                  </label>
                  <input
                    id={exactSpentId}
                    type="text"
                    inputMode="decimal"
                    value={exactUsdtSpentDraft}
                    onChange={(e) => setExactUsdtSpentDraft(e.target.value)}
                    placeholder="Ej. 86.30"
                    className="min-h-12 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-lg font-bold tabular-nums text-[var(--text-primary)] sm:w-56"
                  />
                </div>
              )}
            </fieldset>
          </>
        )}
      </section>

      {/* Verdict */}
      {flow === 'cop-to-usdt' ? (
        <VerdictCard
          verdict={result1.verdict}
          valid={result1.valid}
          primaryValue={formatSignedCop(result1.profitCop)}
          secondaryValue={`${formatSignedUsd(result1.profitUsdt, 'USDT')} frente a ${refLabel} (${formatCopNumber(refRate)} COP)`}
          percentLabel={formatSignedPercent(result1.profitPercent)}
          metrics={[
            {
              label: 'USDT netos',
              value: formatUsdt(result1.usdtNet),
              hint:
                binanceMode1 === 'exactUsdt' && result1.impliedBinanceVesRate
                  ? `Implícita: ${formatRate(result1.impliedBinanceVesRate, 2)} Bs`
                  : `Brutos: ${result1.usdtGross.toFixed(2)}`,
            },
            {
              label: 'Costo real / USDT',
              value: result1.effectiveCopPerUsdt ? `${formatCopNumber(result1.effectiveCopPerUsdt)} COP` : '—',
              hint: `Ref: ${formatCopNumber(refRate)}`,
            },
            {
              label: 'Tasa implícita',
              value: result1.impliedCopPerVes ? `${formatRate(result1.impliedCopPerVes, 2)} COP/Bs` : '—',
              hint:
                binanceMode1 === 'rate' && bankFee.enabled
                  ? `Fee banco: -${formatVes(result1.vesBankFee)}`
                  : binanceMode1 === 'rate' && result1.p2pFeeUsdt > 0
                    ? `Fee P2P: -${result1.p2pFeeUsdt.toFixed(2)} USDT`
                    : undefined,
            },
            {
              label: 'Valor a ref.',
              value: formatCop(result1.recoveredCopAtRef),
              hint: `Entregaste: ${formatCopNumber(result1.copGiven)}`,
            },
          ]}
        />
      ) : (
        <VerdictCard
          verdict={result2.verdict}
          valid={result2.valid}
          primaryValue={formatSignedUsd(result2.profitUsd, 'USD')}
          secondaryValue={`Equivalente a ${formatVes(result2.profitVes)}`}
          percentLabel={formatSignedPercent(result2.profitPercent)}
          metrics={[
            {
              label: 'USDT gastados',
              value: formatUsdt(result2.usdtTotalCost),
              hint:
                binanceMode2 === 'exactUsdt' && result2.impliedBinanceVesRate
                  ? `Implícita: ${formatRate(result2.impliedBinanceVesRate, 2)} Bs`
                  : `Brutos: ${result2.usdtGrossNeeded.toFixed(2)}`,
            },
            {
              label: 'Tasa entregada',
              value: result2.impliedDeliveryVesPerUsd
                ? `${formatRate(result2.impliedDeliveryVesPerUsd, 2)} Bs/USD`
                : '—',
            },
            {
              label: 'Costo / $1 USD',
              value: result2.effectiveUsdtPerUsdCash
                ? `${result2.effectiveUsdtPerUsdCash.toFixed(4)} USDT`
                : '—',
            },
            {
              label: 'Bs transferidos',
              value: formatVes(result2.vesDelivered),
              hint:
                binanceMode2 === 'rate' && bankFee.enabled
                  ? `+${formatVes(result2.vesBankFee)} banco`
                  : undefined,
            },
          ]}
        />
      )}

      {/* Save Action */}
      {activeValid && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <label htmlFor={noteId} className="sr-only">
                Nota opcional de la operación
              </label>
              <input
                id={noteId}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nota opcional (ej. cliente, banco o referencia)"
                className="min-h-11 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)] transition hover:opacity-90 sm:flex-none"
              >
                {savedNotice ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                )}
                {savedNotice ? 'Guardada' : 'Guardar operación en historial'}
              </button>

              {savedNotice && (
                <button
                  type="button"
                  onClick={onViewHistory}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--surface-muted)] px-3.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)]"
                >
                  <History className="h-4 w-4" aria-hidden="true" />
                  Ver historial
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
