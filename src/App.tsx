import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  ClipboardList,
  History,
  Info,
  SlidersHorizontal,
} from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { useRates } from './hooks/useRates';
import { useHistory, type OperationFlow } from './hooks/useHistory';
import type { BankFeeConfig, P2PFeeConfig } from './lib/calculator';
import { Header } from './components/Header';
import { StaleBanner } from './components/StaleBanner';
import { ActiveRatesStrip } from './components/ActiveRatesStrip';
import { LiveRatesBar } from './components/LiveRatesBar';
import { CommissionControls } from './components/CommissionControls';
import { Flow1Calculator } from './components/Flow1Calculator';
import { Flow2Calculator } from './components/Flow2Calculator';
import { RecordOperationForm } from './components/RecordOperationForm';
import { HistoryPanel } from './components/HistoryPanel';

type ActiveTab = 'flow1' | 'flow2' | 'registro' | 'tasas';
type RegistroView = 'record' | 'history';

const STREET_KEY = 'cambios_street_rate_v1';
const P2P_FEE_KEY = 'cambios_p2p_fee_v1';
const BANK_FEE_KEY = 'cambios_bank_fee_v1';

const DEFAULT_P2P_FEE: P2PFeeConfig = {
  mode: 'fixed',
  fixedUsdt: 0.6,
  percent: 0.2,
};

const DEFAULT_BANK_FEE: BankFeeConfig = {
  enabled: false,
  percent: 0.3,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const rates = useRates();
  const history = useHistory();

  const [activeTab, setActiveTab] = useState<ActiveTab>('flow1');
  const [registroView, setRegistroView] = useState<RegistroView>('record');
  const [recordFlow, setRecordFlow] = useState<OperationFlow>('cop-to-usdt');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [settingsHydrated, setSettingsHydrated] = useState(false);

  const [streetCopPerVes, setStreetCopPerVes] = useState<number>(() => {
    const saved = loadJson<number>(STREET_KEY, 2.9);
    return Number.isFinite(saved) && saved > 0 ? saved : 2.9;
  });

  const [p2pFee, setP2PFee] = useState<P2PFeeConfig>(() => {
    const saved = loadJson<Partial<P2PFeeConfig>>(P2P_FEE_KEY, {});
    return {
      mode:
        saved.mode === 'fixed' || saved.mode === 'none' || saved.mode === 'percent'
          ? saved.mode
          : DEFAULT_P2P_FEE.mode,
      fixedUsdt:
        typeof saved.fixedUsdt === 'number' && Number.isFinite(saved.fixedUsdt)
          ? saved.fixedUsdt
          : DEFAULT_P2P_FEE.fixedUsdt,
      percent:
        typeof saved.percent === 'number' && Number.isFinite(saved.percent)
          ? saved.percent
          : DEFAULT_P2P_FEE.percent,
    };
  });

  const [bankFee, setBankFee] = useState<BankFeeConfig>(() => {
    const saved = loadJson<Partial<BankFeeConfig>>(BANK_FEE_KEY, {});
    return {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_BANK_FEE.enabled,
      percent:
        typeof saved.percent === 'number' && Number.isFinite(saved.percent)
          ? saved.percent
          : DEFAULT_BANK_FEE.percent,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STREET_KEY, JSON.stringify(streetCopPerVes));
    } catch {
      // Ignore storage errors
    }
  }, [streetCopPerVes]);

  useEffect(() => {
    try {
      localStorage.setItem(P2P_FEE_KEY, JSON.stringify(p2pFee));
    } catch {
      // Ignore storage errors
    }
  }, [p2pFee]);

  useEffect(() => {
    try {
      localStorage.setItem(BANK_FEE_KEY, JSON.stringify(bankFee));
    } catch {
      // Ignore storage errors
    }
  }, [bankFee]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [meRes, settingsRes] = await Promise.all([
          fetch('/api/me', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
          fetch('/api/settings', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
        ]);
        if (!active) return;
        if (meRes.ok) {
          const meData = (await meRes.json()) as { email?: string };
          if (meData.email) setUserEmail(meData.email);
        }
        if (settingsRes.ok) {
          const sData = (await settingsRes.json()) as {
            settings?: {
              streetCopPerVes?: number;
              p2pFee?: P2PFeeConfig;
              bankFee?: BankFeeConfig;
            } | null;
          };
          const s = sData.settings;
          if (s) {
            if (typeof s.streetCopPerVes === 'number' && Number.isFinite(s.streetCopPerVes) && s.streetCopPerVes > 0) {
              setStreetCopPerVes(s.streetCopPerVes);
            }
            if (s.p2pFee) {
              setP2PFee(s.p2pFee);
            }
            if (s.bankFee) {
              setBankFee(s.bankFee);
            }
          }
        }
      } catch {
        // Ignore offline errors — keep local settings
      } finally {
        if (active) setSettingsHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!settingsHydrated) return;
    const timer = window.setTimeout(() => {
      void fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ streetCopPerVes, p2pFee, bankFee }),
      }).catch(() => {
        // Ignore offline errors
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [settingsHydrated, streetCopPerVes, p2pFee, bankFee]);

  const openRecordWithFlow = (flow: OperationFlow) => {
    setRecordFlow(flow);
    setRegistroView('record');
    setActiveTab('registro');
  };

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    shortLabel: string;
    Icon: typeof ArrowLeftRight;
    badge?: number;
    dot?: boolean;
  }> = [
    { id: 'flow1', label: 'COP → USDT', shortLabel: 'COP→USDT', Icon: ArrowLeftRight },
    { id: 'flow2', label: 'USDT → USD', shortLabel: 'USDT→USD', Icon: Banknote },
    {
      id: 'registro',
      label: 'Registro',
      shortLabel: 'Registro',
      Icon: ClipboardList,
      badge: history.stats.totalCount > 0 ? history.stats.totalCount : undefined,
    },
    {
      id: 'tasas',
      label: 'Tasas',
      shortLabel: 'Tasas',
      Icon: SlidersHorizontal,
      dot: rates.hasOverrides,
    },
  ];

  const warnings = rates.data?.warnings ?? [];

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <Header
        theme={resolvedTheme}
        onToggleTheme={toggleTheme}
        status={rates.status}
        ageMinutes={rates.ageMinutes}
        cached={Boolean(rates.data?.cached)}
        isRefreshing={rates.isRefreshing}
        onRefresh={() => void rates.refresh(true)}
        userEmail={userEmail}
      />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5 pb-12 sm:px-6">
        <StaleBanner
          hasData={Boolean(rates.data)}
          isStale={rates.isStale}
          lastError={rates.lastError}
          ageMinutes={rates.ageMinutes}
          missingFeeds={rates.missingFeeds}
          isRefreshing={rates.isRefreshing}
          onRetry={() => void rates.refresh(true)}
        />

        {/* 4 Focused Apartados Navigation */}
        <nav
          aria-label="Apartados de la aplicación"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1"
        >
          <div role="tablist" className="grid grid-cols-4 gap-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              const { Icon } = tab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition sm:min-h-12 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="relative inline-flex items-center">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tab.dot && (
                      <span
                        className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500"
                        title="Hay tasas editadas manualmente"
                        aria-label="Hay tasas editadas manualmente"
                      />
                    )}
                  </span>
                  <span className="hidden sm:inline whitespace-nowrap">{tab.label}</span>
                  <span className="sm:hidden whitespace-nowrap">{tab.shortLabel}</span>
                  {tab.badge !== undefined && (
                    <span className="hidden rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--accent-fg)] tabular-nums sm:inline-block">
                      {tab.badge}
                    </span>
                  )}
                  {tab.badge !== undefined && (
                    <span className="sr-only"> ({tab.badge} operaciones guardadas)</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Apartado 1: COP → Bs → USDT */}
        {activeTab === 'flow1' && (
          <div className="space-y-4">
            <ActiveRatesStrip
              flow="flow1"
              trm={rates.effectiveRates.trm}
              bcv={rates.effectiveRates.bcv}
              binanceVesBuy={rates.effectiveRates.binanceVesBuy}
              binanceVesSell={rates.effectiveRates.binanceVesSell}
              p2pFee={p2pFee}
              bankFee={bankFee}
              hasOverrides={rates.hasOverrides}
              onOpenTasas={() => setActiveTab('tasas')}
            />

            <Flow1Calculator
              streetCopPerVes={streetCopPerVes}
              onChangeStreetCopPerVes={setStreetCopPerVes}
              trm={rates.effectiveRates.trm}
              binanceVesBuy={rates.effectiveRates.binanceVesBuy}
              binanceCopSell={rates.effectiveRates.binanceCopSell}
              p2pFee={p2pFee}
              bankFee={bankFee}
              onSaveHistory={history.addItem}
            />

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => openRecordWithFlow('cop-to-usdt')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--surface)] sm:text-sm"
              >
                <span>¿Ya hiciste este cambio? Registrar montos exactos</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Apartado 2: USDT → Bs → USD efectivo */}
        {activeTab === 'flow2' && (
          <div className="space-y-4">
            <ActiveRatesStrip
              flow="flow2"
              trm={rates.effectiveRates.trm}
              bcv={rates.effectiveRates.bcv}
              binanceVesBuy={rates.effectiveRates.binanceVesBuy}
              binanceVesSell={rates.effectiveRates.binanceVesSell}
              p2pFee={p2pFee}
              bankFee={bankFee}
              hasOverrides={rates.hasOverrides}
              onOpenTasas={() => setActiveTab('tasas')}
            />

            <Flow2Calculator
              bcvRate={rates.effectiveRates.bcv}
              binanceVesSell={rates.effectiveRates.binanceVesSell}
              p2pFee={p2pFee}
              bankFee={bankFee}
              onSaveHistory={history.addItem}
            />

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => openRecordWithFlow('usdt-to-usd')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--surface)] sm:text-sm"
              >
                <span>¿Ya hiciste este cambio? Registrar montos exactos</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Apartado 3: Registro (Registrar operación realizada + Historial) */}
        {activeTab === 'registro' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-1">
              <button
                type="button"
                aria-pressed={registroView === 'record'}
                onClick={() => setRegistroView('record')}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition sm:text-sm ${
                  registroView === 'record'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Registrar operación</span>
              </button>
              <button
                type="button"
                aria-pressed={registroView === 'history'}
                onClick={() => setRegistroView('history')}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition sm:text-sm ${
                  registroView === 'history'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Historial ({history.stats.totalCount})</span>
              </button>
            </div>

            {registroView === 'record' ? (
              <RecordOperationForm
                flow={recordFlow}
                onChangeFlow={setRecordFlow}
                trm={rates.effectiveRates.trm}
                binanceVesBuy={rates.effectiveRates.binanceVesBuy}
                binanceVesSell={rates.effectiveRates.binanceVesSell}
                binanceCopSell={rates.effectiveRates.binanceCopSell}
                p2pFee={p2pFee}
                bankFee={bankFee}
                onSaveHistory={history.addItem}
                onOpenTasas={() => setActiveTab('tasas')}
                onViewHistory={() => setRegistroView('history')}
              />
            ) : (
              <HistoryPanel
                items={history.items}
                stats={history.stats}
                onUpdate={history.updateItem}
                onRevert={history.revertItem}
                onRemove={history.removeItem}
                onRestore={history.restoreItem}
                onClear={history.clearHistory}
                cloudStatus={history.cloudStatus}
                syncError={history.syncError}
                onSyncNow={() => void history.syncNow()}
              />
            )}
          </div>
        )}

        {/* Apartado 4: Tasas y comisiones */}
        {activeTab === 'tasas' && (
          <div className="space-y-5">
            <LiveRatesBar
              data={rates.data}
              effectiveRates={rates.effectiveRates}
              overrides={rates.overrides}
              hasOverrides={rates.hasOverrides}
              onSetOverride={rates.setOverride}
              onResetAllOverrides={rates.resetAllOverrides}
            />

            <CommissionControls
              p2pFee={p2pFee}
              onChangeP2PFee={setP2PFee}
              bankFee={bankFee}
              onChangeBankFee={setBankFee}
            />

            {warnings.length > 0 && (
              <details
                open
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-secondary)]"
              >
                <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Avisos de fuentes ({warnings.length})
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        <footer className="border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-secondary)]">
          Los cálculos son referenciales; confirma siempre la tasa final en Binance P2P y el monto exacto antes de transferir. Tus datos e historial se guardan únicamente en este dispositivo.
        </footer>
      </main>
    </div>
  );
}
