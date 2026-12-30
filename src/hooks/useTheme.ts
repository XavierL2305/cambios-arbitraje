import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'cambios_theme';

export type ResolvedTheme = 'light' | 'dark';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredOverride(): ResolvedTheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyMeta(override: ResolvedTheme | null) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', override ?? 'light dark');
  }
}

export function useTheme() {
  const [override, setOverride] = useState<ResolvedTheme | null>(() => getStoredOverride());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  const resolvedTheme: ResolvedTheme = override ?? systemTheme;

  useEffect(() => {
    applyMeta(override);
  }, [override]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
      }
    };
    mq.addEventListener('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const currentSystem = getSystemTheme();
    const currentResolved = override ?? currentSystem;
    const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark';
    const nextOverride = target === currentSystem ? null : target;
    setOverride(nextOverride);
    applyMeta(nextOverride);
    try {
      if (nextOverride) {
        localStorage.setItem(STORAGE_KEY, nextOverride);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors (private mode, blocked storage)
    }
  }, [override]);

  return { resolvedTheme, override, toggleTheme };
}
