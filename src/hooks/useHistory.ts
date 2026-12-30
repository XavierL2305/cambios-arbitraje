import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type OperationFlow = 'cop-to-usdt' | 'usdt-to-usd';
export type CloudSyncStatus = 'syncing' | 'synced' | 'offline' | 'error';

export interface HistoryItemBase {
  id: string;
  createdAt: string;
  flow: OperationFlow;
  note: string;
  headline: string;
  subline: string;
  profitUsd: number;
  profitCop: number | null;
  profitPercent: number;
  verdict: 'profit' | 'breakeven' | 'loss';
  copAmount?: number;
  vesAmount?: number;
  usdtAmount?: number;
  usdCashAmount?: number;
  streetRate?: number;
  deliveryRate?: number;
  refRate?: number;
  refLabel?: string;
  binanceRate?: number;
  editedAt?: string;
}

export interface HistoryItem extends HistoryItemBase {
  previousSnapshot?: HistoryItemBase;
}

export type NewHistoryItem = Omit<HistoryItemBase, 'id' | 'createdAt' | 'editedAt'>;

const HISTORY_STORAGE_KEY = 'cambios_history_v1';
const MIGRATED_STORAGE_KEY = 'cambios_cloud_migrated_v1';
const MAX_HISTORY_ITEMS = 200;

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

function isMigrated(): boolean {
  try {
    return localStorage.getItem(MIGRATED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markMigrated() {
  try {
    localStorage.setItem(MIGRATED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

function toSnapshot(item: HistoryItem): HistoryItemBase {
  const { previousSnapshot: _ignored, ...rest } = item;
  return rest;
}

export function useHistory() {
  const [items, setItems] = useState<HistoryItem[]>(() => loadHistory());
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('syncing');
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const commitLocal = useCallback((next: HistoryItem[]) => {
    setItems(next);
    saveHistory(next);
  }, []);

  const syncFromCloud = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setCloudStatus('syncing');

    try {
      const localItems = loadHistory();
      const res = await fetch('/api/history', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setSyncError('Sesión expirada. Recarga para iniciar sesión.');
        } else {
          setSyncError(`Error de sincronización (HTTP ${res.status}).`);
        }
        setCloudStatus('error');
        return;
      }

      const data = (await res.json()) as { items?: HistoryItem[] };
      const remoteItems = Array.isArray(data.items) ? data.items : [];

      if (localItems.length > 0 && !isMigrated()) {
        const remoteIds = new Set(remoteItems.map((i) => i.id));
        const missingLocally = localItems.filter((i) => !remoteIds.has(i.id));
        if (missingLocally.length > 0) {
          const importRes = await fetch('/api/history/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ items: missingLocally }),
          });
          if (importRes.ok) {
            const importData = (await importRes.json()) as { items?: HistoryItem[] };
            const merged = Array.isArray(importData.items) ? importData.items : remoteItems;
            markMigrated();
            commitLocal(merged);
            setCloudStatus('synced');
            setSyncError(null);
            return;
          }
        } else {
          markMigrated();
        }
      } else if (!isMigrated() && localItems.length === 0) {
        markMigrated();
      }

      commitLocal(remoteItems);
      setCloudStatus('synced');
      setSyncError(null);
    } catch {
      setCloudStatus('offline');
      setSyncError('Sin conexión con la nube. Mostrando copia local.');
    } finally {
      syncingRef.current = false;
    }
  }, [commitLocal]);

  useEffect(() => {
    void syncFromCloud();
  }, [syncFromCloud]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [syncFromCloud]);

  const addItem = useCallback((item: NewHistoryItem) => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextItem: HistoryItem = {
      ...item,
      id,
      createdAt: new Date().toISOString(),
    };
    setItems((prev) => {
      const updated = [nextItem, ...prev].slice(0, MAX_HISTORY_ITEMS);
      saveHistory(updated);
      return updated;
    });

    void (async () => {
      try {
        const res = await fetch('/api/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(nextItem),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { item?: HistoryItem };
        if (data.item) {
          setItems((prev) => {
            const updated = prev.map((it) => (it.id === id ? data.item! : it));
            saveHistory(updated);
            return updated;
          });
        }
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
        setSyncError('Guardado solo en este dispositivo (sin conexión).');
      }
    })();
  }, []);

  const updateItem = useCallback((id: string, updatedFields: NewHistoryItem) => {
    setItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        const snapshot = toSnapshot(item);
        return {
          ...updatedFields,
          id: item.id,
          createdAt: item.createdAt,
          editedAt: new Date().toISOString(),
          previousSnapshot: snapshot,
        };
      });
      saveHistory(updated);
      return updated;
    });

    void (async () => {
      try {
        const res = await fetch(`/api/history/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(updatedFields),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { item?: HistoryItem };
        if (data.item) {
          setItems((prev) => {
            const updated = prev.map((it) => (it.id === id ? data.item! : it));
            saveHistory(updated);
            return updated;
          });
        }
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
        setSyncError('No se pudo sincronizar la edición con la nube.');
      }
    })();
  }, []);

  const revertItem = useCallback((id: string) => {
    setItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id || !item.previousSnapshot) return item;
        return { ...item.previousSnapshot };
      });
      saveHistory(updated);
      return updated;
    });

    void (async () => {
      try {
        const res = await fetch(`/api/history/${encodeURIComponent(id)}/revert`, {
          method: 'POST',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { item?: HistoryItem };
        if (data.item) {
          setItems((prev) => {
            const updated = prev.map((it) => (it.id === id ? data.item! : it));
            saveHistory(updated);
            return updated;
          });
        }
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
        setSyncError('No se pudo sincronizar la reversión con la nube.');
      }
    })();
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      saveHistory(updated);
      return updated;
    });

    void (async () => {
      try {
        const res = await fetch(`/api/history/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
        setSyncError('Eliminado localmente (sin conexión para sincronizar).');
      }
    })();
  }, []);

  const restoreItem = useCallback((itemToRestore: HistoryItem) => {
    setItems((prev) => {
      if (prev.some((i) => i.id === itemToRestore.id)) return prev;
      const updated = [itemToRestore, ...prev]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, MAX_HISTORY_ITEMS);
      saveHistory(updated);
      return updated;
    });

    void (async () => {
      try {
        const res = await fetch('/api/history/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ items: [itemToRestore] }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
      }
    })();
  }, []);

  const clearHistory = useCallback(() => {
    setItems([]);
    saveHistory([]);

    void (async () => {
      try {
        const res = await fetch('/api/history', { method: 'DELETE' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setCloudStatus('synced');
        setSyncError(null);
      } catch {
        setCloudStatus('offline');
        setSyncError('No se pudo limpiar el historial en la nube.');
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    let todayUsd = 0;
    let totalUsd = 0;
    let totalCop = 0;
    let todayCount = 0;

    for (const item of items) {
      totalUsd += item.profitUsd;
      if (item.profitCop !== null) {
        totalCop += item.profitCop;
      }
      if (new Date(item.createdAt).getTime() >= todayMs) {
        todayUsd += item.profitUsd;
        todayCount += 1;
      }
    }

    return { todayUsd, totalUsd, totalCop, todayCount, totalCount: items.length };
  }, [items]);

  return {
    items,
    cloudStatus,
    syncError,
    syncNow: syncFromCloud,
    addItem,
    updateItem,
    revertItem,
    removeItem,
    restoreItem,
    clearHistory,
    stats,
  };
}
