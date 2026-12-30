import { useId, useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Minus,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CloudSyncStatus,
  HistoryItem,
  NewHistoryItem,
  OperationFlow,
} from '../hooks/useHistory';
import {
  formatCopNumber,
  formatRate,
  formatSignedCop,
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
  formatUsdt,
  formatVes,
  parseLocaleNumber,
} from '../lib/format';
import {
  aggregateHistoryVolumes,
  extractItemVolumes,
  recalculateEditedFlow1,
  recalculateEditedFlow2,
} from '../lib/historyMath';

interface HistoryPanelProps {
  items: HistoryItem[];
  stats: {
    todayUsd: number;
    totalUsd: number;
    totalCop: number;
    todayCount: number;
    totalCount: number;
  };
  onUpdate: (id: string, updated: NewHistoryItem) => void;
  onRevert: (id: string) => void;
  onRemove: (id: string) => void;
  onRestore: (item: HistoryItem) => void;
  onClear: () => void;
  cloudStatus: CloudSyncStatus;
  syncError: string | null;
  onSyncNow: () => void;
}

interface EditDraft {
  note: string;
  ves: string;
  rate: string;
  cop: string;
  usdCash: string;
  usdt: string;
  refRate: string;
  refLabel: string;
}

export function HistoryPanel({
  items,
  stats,
  onUpdate,
  onRevert,
  onRemove,
  onRestore,
  onClear,
  cloudStatus,
  syncError,
  onSyncNow,
}: HistoryPanelProps) {
  const [filter, setFilter] = useState<'all' | OperationFlow>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [lastDeleted, setLastDeleted] = useState<HistoryItem | null>(null);

  const formIdPrefix = useId();

  const visibleItems = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.flow === filter)),
    [items, filter],
  );

  const volumes = useMemo(() => aggregateHistoryVolumes(visibleItems), [visibleItems]);

  const formatTimestamp = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const startEdit = (item: HistoryItem) => {
    const v = extractItemVolumes(item);
    setEditingId(item.id);
    setDraft({
      note: item.note,
      ves: v.vesAmount > 0 ? String(Number(v.vesAmount.toFixed(2))) : '',
      rate:
        item.flow === 'cop-to-usdt'
          ? v.streetRate > 0
            ? String(Number(v.streetRate.toFixed(4)))
            : ''
          : v.deliveryRate > 0
            ? String(Number(v.deliveryRate.toFixed(4)))
            : '',
      cop: v.copAmount > 0 ? String(Math.round(v.copAmount)) : '',
      usdCash: v.usdCashAmount > 0 ? String(Number(v.usdCashAmount.toFixed(2))) : '',
      usdt: v.usdtAmount > 0 ? String(Number(v.usdtAmount.toFixed(2))) : '',
      refRate: v.refRate > 0 ? String(Number(v.refRate.toFixed(2))) : '',
      refLabel: v.refLabel || 'TRM Colombia',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const handleDelete = (item: HistoryItem) => {
    if (editingId === item.id) cancelEdit();
    setLastDeleted(item);
    onRemove(item.id);
  };

  const computePreview = (item: HistoryItem, currentDraft: EditDraft): NewHistoryItem | null => {
    const vesAmount = parseLocaleNumber(currentDraft.ves);
    const usdtAmount = parseLocaleNumber(currentDraft.usdt);

    if (item.flow === 'cop-to-usdt') {
      const copAmount = parseLocaleNumber(currentDraft.cop);
      const refRate = parseLocaleNumber(currentDraft.refRate);
      if (copAmount <= 0 || usdtAmount <= 0 || refRate <= 0) return null;
      return recalculateEditedFlow1({
        note: currentDraft.note,
        copAmount,
        vesAmount,
        usdtAmount,
        refRate,
        refLabel: currentDraft.refLabel || 'TRM Colombia',
      });
    }

    const usdCashAmount = parseLocaleNumber(currentDraft.usdCash);
    if (vesAmount <= 0 || usdCashAmount <= 0 || usdtAmount <= 0) return null;
    return recalculateEditedFlow2({
      note: currentDraft.note,
      vesAmount,
      usdCashAmount,
      usdtAmount,
    });
  };

  const saveEdit = (item: HistoryItem) => {
    if (!draft) return;
    const preview = computePreview(item, draft);
    if (!preview) return;
    onUpdate(item.id, preview);
    cancelEdit();
  };

  const showCopChip = volumes.totalCop > 0 || filter === 'cop-to-usdt';
  const showVesChip = volumes.totalVes > 0;
  const showUsdCashChip = volumes.totalUsdCash > 0 || filter === 'usdt-to-usd';

  return (
    <section aria-labelledby="historial-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="historial-heading" className="text-base font-bold text-[var(--text-primary)]">
            Historial guardado ({stats.totalCount})
          </h2>
          <button
            type="button"
            onClick={onSyncNow}
            title={syncError ?? 'Sincronizar historial con la nube'}
            className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition ${
              cloudStatus === 'synced'
                ? 'border-[var(--profit-border)] bg-[var(--profit-bg)] text-[var(--profit-text)]'
                : cloudStatus === 'syncing'
                  ? 'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                  : 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]'
            }`}
          >
            {cloudStatus === 'syncing' ? (
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : cloudStatus === 'synced' ? (
              <Cloud className="h-3 w-3" aria-hidden="true" />
            ) : (
              <CloudOff className="h-3 w-3" aria-hidden="true" />
            )}
            <span>
              {cloudStatus === 'synced'
                ? 'Nube sincronizada'
                : cloudStatus === 'syncing'
                  ? 'Sincronizando…'
                  : 'Modo local'}
            </span>
          </button>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('¿Borrar todo el historial guardado en este dispositivo?')) {
                cancelEdit();
                setLastDeleted(null);
                onClear();
              }
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--loss-text)] transition hover:bg-[var(--loss-bg)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Limpiar todo
          </button>
        )}
      </div>

      {/* Summary Cards (Profit) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Hoy ({stats.todayCount} op.)
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatSignedUsd(stats.todayUsd, 'USD')}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Total acumulado (USD/USDT)
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatSignedUsd(stats.totalUsd, 'USD')}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Total Flujo 1 (COP)
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatSignedCop(stats.totalCop)}
          </p>
        </div>
      </div>

      {/* Undo Delete Banner */}
      {lastDeleted && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--warn-text)] sm:text-sm"
        >
          <span>
            Operación eliminada
            {lastDeleted.note ? ` (“${lastDeleted.note}”)` : ''}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onRestore(lastDeleted);
                setLastDeleted(null);
              }}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-current/30 bg-[var(--surface)]/80 px-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--surface)]"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Deshacer
            </button>
            <button
              type="button"
              onClick={() => setLastDeleted(null)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--surface)]/50"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Filter Row + Right-aligned Volume Accumulator */}
      {items.length > 0 && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: 'all', label: 'Todos' },
                { value: 'cop-to-usdt', label: 'COP → USDT' },
                { value: 'usdt-to-usd', label: 'USDT → USD efectivo' },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`min-h-9 rounded-xl border px-3 text-xs font-semibold transition ${
                  filter === f.value
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleItems.length > 0 && (
            <div
              aria-label="Volumen total movido en el filtro actual"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 px-3 py-2 text-xs"
            >
              <span className="font-semibold text-[var(--text-secondary)]">Movido:</span>

              {showCopChip && (
                <span className="inline-flex items-baseline gap-1 whitespace-nowrap font-bold tabular-nums text-[var(--text-primary)]">
                  {formatCopNumber(volumes.totalCop)} COP
                </span>
              )}

              {showVesChip && (
                <>
                  {showCopChip && (
                    <span className="text-[var(--text-secondary)]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span className="inline-flex flex-wrap items-baseline gap-1 tabular-nums">
                    <span className="font-bold text-[var(--text-primary)]">
                      {formatVes(volumes.totalVes)}
                    </span>
                    {filter !== 'usdt-to-usd' &&
                      volumes.weightedCopPerVes !== null &&
                      volumes.totalFlow1Ves > 0 && (
                        <span
                          className="text-[11px] font-medium text-[var(--text-secondary)]"
                          title="Bolívares de Flujo 1 multiplicados por su tasa COP/Bs"
                        >
                          (× {formatRate(volumes.weightedCopPerVes, 2)} ={' '}
                          {formatCopNumber(volumes.totalVesCopEquivalent)} COP)
                        </span>
                      )}
                    {filter === 'usdt-to-usd' && volumes.weightedVesPerUsd !== null && (
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        (prom. {formatRate(volumes.weightedVesPerUsd, 2)} Bs/USD)
                      </span>
                    )}
                  </span>
                </>
              )}

              <span className="text-[var(--text-secondary)]" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-baseline gap-1 whitespace-nowrap font-bold tabular-nums text-[var(--text-primary)]">
                {formatUsdt(volumes.totalUsdt)}
              </span>

              {showUsdCashChip && (
                <>
                  <span className="text-[var(--text-secondary)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-baseline gap-1 whitespace-nowrap font-bold tabular-nums text-[var(--text-primary)]">
                    {formatUsd(volumes.totalUsdCash)} ef.
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-control)] bg-[var(--surface)]/50 p-6 text-center text-sm text-[var(--text-secondary)]">
          Todavía no hay operaciones guardadas en este filtro. Usa “Registrar operación” o el botón “Guardar” en cualquiera de los flujos para llevar tu control.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visibleItems.map((item) => {
            const isEditing = editingId === item.id && draft !== null;

            if (isEditing && draft) {
              const preview = computePreview(item, draft);
              const isFlow1 = item.flow === 'cop-to-usdt';
              const vesNum = parseLocaleNumber(draft.ves);
              const rateNum = parseLocaleNumber(draft.rate);
              const noteId = `${formIdPrefix}-${item.id}-note`;
              const vesId = `${formIdPrefix}-${item.id}-ves`;
              const rateId = `${formIdPrefix}-${item.id}-rate`;
              const copId = `${formIdPrefix}-${item.id}-cop`;
              const usdId = `${formIdPrefix}-${item.id}-usd`;
              const usdtId = `${formIdPrefix}-${item.id}-usdt`;
              const refId = `${formIdPrefix}-${item.id}-ref`;

              return (
                <li
                  key={item.id}
                  className="rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] p-4 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                        {isFlow1 ? 'Editando COP → USDT' : 'Editando USDT → USD'}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {formatTimestamp(item.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <label
                        htmlFor={noteId}
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Nota
                      </label>
                      <input
                        id={noteId}
                        type="text"
                        value={draft.note}
                        onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                        placeholder="Nota opcional"
                        className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={vesId}
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Bolívares (Bs)
                      </label>
                      <input
                        id={vesId}
                        type="text"
                        inputMode="decimal"
                        value={draft.ves}
                        onChange={(e) => {
                          const nextVes = e.target.value;
                          const parsedVes = parseLocaleNumber(nextVes);
                          const next: EditDraft = { ...draft, ves: nextVes };
                          if (parsedVes > 0 && rateNum > 0) {
                            if (isFlow1) {
                              next.cop = String(Math.round(parsedVes * rateNum));
                            } else {
                              next.usdCash = String(Number((parsedVes / rateNum).toFixed(2)));
                            }
                          }
                          setDraft(next);
                        }}
                        className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={rateId}
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        {isFlow1 ? 'Tasa (COP/Bs)' : 'Tasa (Bs/USD)'}
                      </label>
                      <input
                        id={rateId}
                        type="text"
                        inputMode="decimal"
                        value={draft.rate}
                        onChange={(e) => {
                          const nextRate = e.target.value;
                          const parsedRate = parseLocaleNumber(nextRate);
                          const next: EditDraft = { ...draft, rate: nextRate };
                          if (vesNum > 0 && parsedRate > 0) {
                            if (isFlow1) {
                              next.cop = String(Math.round(vesNum * parsedRate));
                            } else {
                              next.usdCash = String(Number((vesNum / parsedRate).toFixed(2)));
                            }
                          }
                          setDraft(next);
                        }}
                        className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                      />
                    </div>

                    {isFlow1 ? (
                      <div className="space-y-1">
                        <label
                          htmlFor={copId}
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          Pesos (COP = Bs × Tasa)
                        </label>
                        <input
                          id={copId}
                          type="text"
                          inputMode="decimal"
                          value={draft.cop}
                          onChange={(e) => {
                            const nextCop = e.target.value;
                            const parsedCop = parseLocaleNumber(nextCop);
                            const next: EditDraft = { ...draft, cop: nextCop };
                            if (vesNum > 0 && parsedCop > 0) {
                              next.rate = String(Number((parsedCop / vesNum).toFixed(4)));
                            }
                            setDraft(next);
                          }}
                          className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label
                          htmlFor={usdId}
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          USD efectivo
                        </label>
                        <input
                          id={usdId}
                          type="text"
                          inputMode="decimal"
                          value={draft.usdCash}
                          onChange={(e) => {
                            const nextUsd = e.target.value;
                            const parsedUsd = parseLocaleNumber(nextUsd);
                            const next: EditDraft = { ...draft, usdCash: nextUsd };
                            if (vesNum > 0 && parsedUsd > 0) {
                              next.rate = String(Number((vesNum / parsedUsd).toFixed(4)));
                            }
                            setDraft(next);
                          }}
                          className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <label
                        htmlFor={usdtId}
                        className="block text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        {isFlow1 ? 'USDT netos' : 'USDT gastados'}
                      </label>
                      <input
                        id={usdtId}
                        type="text"
                        inputMode="decimal"
                        value={draft.usdt}
                        onChange={(e) => setDraft({ ...draft, usdt: e.target.value })}
                        className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                      />
                    </div>

                    {isFlow1 && (
                      <div className="space-y-1">
                        <label
                          htmlFor={refId}
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          Ref. ({draft.refLabel})
                        </label>
                        <input
                          id={refId}
                          type="text"
                          inputMode="decimal"
                          value={draft.refRate}
                          onChange={(e) => setDraft({ ...draft, refRate: e.target.value })}
                          className="min-h-10 w-full rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Live Preview */}
                  <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs sm:text-sm tabular-nums">
                      {preview ? (
                        <span className="font-semibold text-[var(--text-primary)]">
                          Vista previa: {formatSignedUsd(preview.profitUsd, 'USD')} (
                          {formatSignedPercent(preview.profitPercent)})
                          {preview.profitCop !== null
                            ? ` · ${formatSignedCop(preview.profitCop)}`
                            : ''}
                        </span>
                      ) : (
                        <span className="text-[var(--loss-text)] font-medium">
                          Ingresa montos mayores a 0 para guardar.
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-muted)] sm:text-sm"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!preview}
                        onClick={() => saveEdit(item)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Guardar cambios
                      </button>
                    </div>
                  </div>
                </li>
              );
            }

            const Icon =
              item.verdict === 'profit'
                ? TrendingUp
                : item.verdict === 'loss'
                  ? TrendingDown
                  : Minus;
            const badgeStyle =
              item.verdict === 'profit'
                ? 'bg-[var(--profit-bg)] text-[var(--profit-text)] border-[var(--profit-border)]'
                : item.verdict === 'loss'
                  ? 'bg-[var(--loss-bg)] text-[var(--loss-text)] border-[var(--loss-border)]'
                  : 'bg-[var(--warn-bg)] text-[var(--warn-text)] border-[var(--warn-border)]';

            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                      {item.flow === 'cop-to-usdt' ? 'COP → USDT' : 'USDT → USD'}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {formatTimestamp(item.createdAt)}
                    </span>
                    {item.previousSnapshot && (
                      <span className="rounded-md bg-[var(--warn-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--warn-text)]">
                        Editado
                      </span>
                    )}
                    {item.note && (
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        · {item.note}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {item.headline}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">{item.subline}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums ${badgeStyle}`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {formatSignedUsd(item.profitUsd, 'USD')} (
                      {formatSignedPercent(item.profitPercent)})
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {item.previousSnapshot && (
                      <button
                        type="button"
                        onClick={() => onRevert(item.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-2.5 text-xs font-semibold text-[var(--warn-text)] transition hover:opacity-90"
                        aria-label="Revertir operación a valores anteriores"
                        title="Revertir al valor anterior"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revertir</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Editar operación"
                      title="Editar operación"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--loss-bg)] hover:text-[var(--loss-text)]"
                      aria-label="Eliminar operación del historial"
                      title="Eliminar operación"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
