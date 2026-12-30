import { Moon, RefreshCw, Sun, ArrowLeftRight, LogOut } from 'lucide-react';
import type { ResolvedTheme } from '../hooks/useTheme';
import type { SyncStatus } from '../hooks/useRates';
import { formatRelativeAge } from '../lib/format';

interface HeaderProps {
  theme: ResolvedTheme;
  onToggleTheme: () => void;
  status: SyncStatus;
  ageMinutes: number;
  cached: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  userEmail: string | null;
}

export function Header({
  theme,
  onToggleTheme,
  status,
  ageMinutes,
  cached,
  isRefreshing,
  onRefresh,
  userEmail,
}: HeaderProps) {
  const statusText =
    status === 'loading'
      ? 'Sincronizando…'
      : status === 'error'
        ? 'Sin conexión'
        : status === 'stale'
          ? `Desactualizada · ${formatRelativeAge(ageMinutes)}`
          : `En vivo · ${formatRelativeAge(ageMinutes)}`;

  const dotClass =
    status === 'live'
      ? 'bg-emerald-500'
      : status === 'stale'
        ? 'bg-amber-500'
        : status === 'error'
          ? 'bg-red-500'
          : 'bg-sky-500 animate-pulse';

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--surface-header)] backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]"
            aria-hidden="true"
          >
            <ArrowLeftRight className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-lg">
              Cambios &amp; Arbitraje
            </h1>
            <div
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
              role="status"
              aria-live="polite"
            >
              <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
              <span className="truncate tabular-nums">
                {statusText}
                {status === 'live' && cached && (
                  <span className="hidden sm:inline"> (caché)</span>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {userEmail && (
            <span
              className="hidden max-w-[180px] truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] md:inline-block"
              title={`Sesión iniciada como ${userEmail}`}
            >
              {userEmail}
            </span>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60 sm:px-3.5"
            aria-label="Actualizar tasas ahora"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">{isRefreshing ? 'Actualizando…' : 'Actualizar'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--surface)] text-[var(--text-primary)] transition hover:bg-[var(--surface-muted)]"
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {theme === 'dark' ? (
              <Sun className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Moon className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>

          <a
            href="/cdn-cgi/access/logout"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:bg-[var(--loss-bg)] hover:text-[var(--loss-text)]"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
