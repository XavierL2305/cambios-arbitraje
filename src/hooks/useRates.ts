import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OverrideKey, RateOverrides, RatesPayload } from '../lib/rates';

const RATES_STORAGE_KEY = 'cambios_rates_cache_v1';
const STALE_THRESHOLD_MINUTES = 10;

export type SyncStatus = 'loading' | 'live' | 'stale' | 'error';

function loadCachedRates(): RatesPayload | null {
  try {
    const raw = localStorage.getItem(RATES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RatesPayload;
    if (!parsed || typeof parsed.fetchedAt !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedRates(payload: RatesPayload) {
  try {
    localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function computeAgeMinutes(iso: string | null): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / 60_000));
}

export function useRates() {
  const [data, setData] = useState<RatesPayload | null>(() => loadCachedRates());
  const [overrides, setOverrides] = useState<RateOverrides>({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [ageMinutes, setAgeMinutes] = useState<number>(() =>
    computeAgeMinutes(loadCachedRates()?.fetchedAt ?? null),
  );
  const inFlightRef = useRef(false);

  const refresh = useCallback(async (force = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRefreshing(true);

    try {
      const endpoint = force ? '/api/rates?force=1' : '/api/rates';
      const response = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as RatesPayload;
      const hasAny = Boolean(payload.trm || payload.bcv || payload.binanceVes || payload.binanceCop);
      if (!hasAny) {
        throw new Error('La API no devolvió tasas válidas');
      }
      setData(payload);
      saveCachedRates(payload);
      setAgeMinutes(computeAgeMinutes(payload.fetchedAt));
      setLastError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error de red';
      setLastError(`Sin conexión con el servidor de tasas (${message}).`);
    } finally {
      inFlightRef.current = false;
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAgeMinutes(computeAgeMinutes(data?.fetchedAt ?? null));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [data?.fetchedAt]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const currentAge = computeAgeMinutes(data?.fetchedAt ?? null);
        setAgeMinutes(currentAge);
        if (!data || currentAge >= 2) {
          void refresh(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [data, refresh]);

  const setOverride = useCallback((key: OverrideKey, value: number | null) => {
    setOverrides((prev) => {
      const next = { ...prev };
      if (value === null || !Number.isFinite(value) || value <= 0) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  }, []);

  const resetAllOverrides = useCallback(() => {
    setOverrides({});
  }, []);

  const effectiveRates = useMemo(() => {
    return {
      trm: overrides.trm ?? data?.trm?.value ?? 0,
      bcv: overrides.bcv ?? data?.bcv?.value ?? 0,
      binanceVesBuy: overrides.binanceVesBuy ?? data?.binanceVes?.buy ?? 0,
      binanceVesSell: overrides.binanceVesSell ?? data?.binanceVes?.sell ?? 0,
      binanceCopBuy: overrides.binanceCopBuy ?? data?.binanceCop?.buy ?? 0,
      binanceCopSell: overrides.binanceCopSell ?? data?.binanceCop?.sell ?? 0,
    };
  }, [data, overrides]);

  const missingFeeds = useMemo(() => {
    if (!data) return [];
    const missing: string[] = [];
    if (!data.trm && !overrides.trm) missing.push('TRM');
    if (!data.bcv && !overrides.bcv) missing.push('BCV');
    if (!data.binanceVes && !overrides.binanceVesBuy && !overrides.binanceVesSell) {
      missing.push('Binance VES');
    }
    if (!data.binanceCop && !overrides.binanceCopSell) missing.push('Binance COP');
    return missing;
  }, [data, overrides]);

  const isStale = Boolean(data) && (lastError !== null || ageMinutes >= STALE_THRESHOLD_MINUTES);

  const status: SyncStatus = !data
    ? isRefreshing
      ? 'loading'
      : 'error'
    : isStale
      ? 'stale'
      : 'live';

  return {
    data,
    effectiveRates,
    overrides,
    setOverride,
    resetAllOverrides,
    hasOverrides: Object.keys(overrides).length > 0,
    isRefreshing,
    lastError,
    ageMinutes,
    missingFeeds,
    isStale,
    status,
    refresh,
  };
}
