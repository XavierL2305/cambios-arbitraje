import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { formatRelativeAge } from '../lib/format';

interface StaleBannerProps {
  hasData: boolean;
  isStale: boolean;
  lastError: string | null;
  ageMinutes: number;
  missingFeeds: string[];
  isRefreshing: boolean;
  onRetry: () => void;
}

export function StaleBanner({
  hasData,
  isStale,
  lastError,
  ageMinutes,
  missingFeeds,
  isRefreshing,
  onRetry,
}: StaleBannerProps) {
  const showError = !hasData && !isRefreshing;
  const showStale = hasData && isStale;
  const showMissing = hasData && missingFeeds.length > 0;

  if (!showError && !showStale && !showMissing) {
    return null;
  }

  const isCritical = showError || lastError !== null;

  return (
    <div
      role="alert"
      className={`rounded-2xl border-2 px-4 py-3.5 ${
        isCritical
          ? 'border-[var(--loss-border)] bg-[var(--loss-bg)] text-[var(--loss-text)]'
          : 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          {isCritical ? (
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <div className="space-y-0.5 text-sm">
            {showError ? (
              <>
                <p className="font-bold">No se pudieron cargar las tasas en vivo</p>
                <p className="opacity-90">
                  {lastError ?? 'Verifica tu conexión o ingresa las tasas manualmente en las tarjetas de abajo.'}
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">
                  Tasas desactualizadas — {formatRelativeAge(ageMinutes)}
                </p>
                <p className="opacity-90">
                  {lastError
                    ? `${lastError} Estás viendo el último respaldo guardado.`
                    : missingFeeds.length > 0
                      ? `Faltan tasas automáticas (${missingFeeds.join(', ')}). Ingresa o verifica el valor antes de operar.`
                      : 'Han pasado más de 10 minutos desde la última sincronización. Confirma las tasas antes de cambiar.'}
                </p>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={isRefreshing}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-current/30 bg-[var(--surface)]/80 px-3.5 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface)] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          Reintentar
        </button>
      </div>
    </div>
  );
}
