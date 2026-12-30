import { useId } from 'react';
import type { BankFeeConfig, P2PFeeConfig, P2PFeeMode } from '../lib/calculator';
import { parseLocaleNumber } from '../lib/format';

interface CommissionControlsProps {
  p2pFee: P2PFeeConfig;
  onChangeP2PFee: (next: P2PFeeConfig) => void;
  bankFee: BankFeeConfig;
  onChangeBankFee: (next: BankFeeConfig) => void;
}

export function CommissionControls({
  p2pFee,
  onChangeP2PFee,
  bankFee,
  onChangeBankFee,
}: CommissionControlsProps) {
  const fixedId = useId();
  const pctId = useId();
  const bankSwitchId = useId();
  const bankPctId = useId();

  const feeModes: Array<{ value: P2PFeeMode; label: string }> = [
    { value: 'fixed', label: 'Fija (USDT)' },
    { value: 'none', label: 'Sin fee (0)' },
    { value: 'percent', label: 'Porcentaje (%)' },
  ];

  return (
    <section
      aria-labelledby="comisiones-heading"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-end">
        {/* Binance P2P Fee */}
        <fieldset className="space-y-2.5">
          <legend id="comisiones-heading" className="text-sm font-semibold text-[var(--text-primary)]">
            Comisión Binance P2P
          </legend>
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-[var(--surface-muted)] p-1 min-w-[230px]">
              {feeModes.map((item) => {
                const active = p2pFee.mode === item.value;
                return (
                  <label
                    key={item.value}
                    className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-xs font-semibold transition sm:text-sm ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="p2p-fee-mode"
                      value={item.value}
                      checked={active}
                      onChange={() => onChangeP2PFee({ ...p2pFee, mode: item.value })}
                      className="sr-only"
                    />
                    {item.label}
                  </label>
                );
              })}
            </div>

            {p2pFee.mode === 'fixed' && (
              <div className="flex items-center gap-1.5">
                <label htmlFor={fixedId} className="sr-only">
                  Comisión fija en USDT
                </label>
                <input
                  id={fixedId}
                  type="text"
                  inputMode="decimal"
                  defaultValue={String(p2pFee.fixedUsdt)}
                  key={`fixed-${p2pFee.fixedUsdt}`}
                  onBlur={(e) => {
                    const parsed = parseLocaleNumber(e.target.value);
                    onChangeP2PFee({ ...p2pFee, fixedUsdt: parsed >= 0 ? parsed : 0 });
                  }}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === '' || /^[0-9.,]+$/.test(v)) {
                      const parsed = parseLocaleNumber(v);
                      if (parsed >= 0 && !v.endsWith('.') && !v.endsWith(',')) {
                        onChangeP2PFee({ ...p2pFee, fixedUsdt: parsed });
                      }
                    }
                  }}
                  className="min-h-11 w-24 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-semibold tabular-nums text-[var(--text-primary)]"
                />
                <span className="text-sm font-medium text-[var(--text-secondary)]">USDT</span>
              </div>
            )}

            {p2pFee.mode === 'percent' && (
              <div className="flex items-center gap-1.5">
                <label htmlFor={pctId} className="sr-only">
                  Comisión porcentual P2P
                </label>
                <input
                  id={pctId}
                  type="text"
                  inputMode="decimal"
                  defaultValue={String(p2pFee.percent)}
                  key={`pct-${p2pFee.percent}`}
                  onBlur={(e) => {
                    const parsed = parseLocaleNumber(e.target.value);
                    onChangeP2PFee({ ...p2pFee, percent: Math.min(Math.max(parsed, 0), 50) });
                  }}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === '' || /^[0-9.,]+$/.test(v)) {
                      const parsed = parseLocaleNumber(v);
                      if (parsed >= 0 && parsed <= 50 && !v.endsWith('.') && !v.endsWith(',')) {
                        onChangeP2PFee({ ...p2pFee, percent: parsed });
                      }
                    }
                  }}
                  className="min-h-11 w-24 rounded-xl border border-[var(--border-control)] bg-[var(--surface)] px-3 text-base font-semibold tabular-nums text-[var(--text-primary)]"
                />
                <span className="text-sm font-medium text-[var(--text-secondary)]">%</span>
              </div>
            )}
          </div>
        </fieldset>

        {/* Interbank Bs / Pago Móvil Fee */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <label htmlFor={bankSwitchId} className="relative inline-flex cursor-pointer items-center">
              <input
                id={bankSwitchId}
                type="checkbox"
                role="switch"
                checked={bankFee.enabled}
                onChange={(e) => onChangeBankFee({ ...bankFee, enabled: e.target.checked })}
                className="peer sr-only"
              />
              <span className="block h-7 w-12 rounded-full border border-[var(--border-control)] bg-[var(--surface)] transition peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]" />
              <span className="pointer-events-none absolute left-1 h-5 w-5 rounded-full bg-[var(--text-secondary)] transition peer-checked:translate-x-5 peer-checked:bg-[var(--accent-fg)]" />
            </label>
            <label htmlFor={bankSwitchId} className="cursor-pointer">
              <span className="block text-sm font-semibold text-[var(--text-primary)]">
                Comisión bancaria Bs (Pago Móvil)
              </span>
              <span className="block text-xs text-[var(--text-secondary)]">
                {bankFee.enabled ? 'Aplicada en transferencias interbancarias' : 'Desactivada (mismo banco)'}
              </span>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor={bankPctId} className="sr-only">
              Porcentaje de comisión bancaria en Bs
            </label>
            <input
              id={bankPctId}
              type="text"
              inputMode="decimal"
              disabled={!bankFee.enabled}
              defaultValue={String(bankFee.percent)}
              key={`bank-${bankFee.percent}`}
              onBlur={(e) => {
                const parsed = parseLocaleNumber(e.target.value);
                onChangeBankFee({ ...bankFee, percent: Math.min(Math.max(parsed, 0), 10) });
              }}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '' || /^[0-9.,]+$/.test(v)) {
                  const parsed = parseLocaleNumber(v);
                  if (parsed >= 0 && parsed <= 10 && !v.endsWith('.') && !v.endsWith(',')) {
                    onChangeBankFee({ ...bankFee, percent: parsed });
                  }
                }
              }}
              className="min-h-10 w-20 rounded-lg border border-[var(--border-control)] bg-[var(--surface)] px-2.5 text-base font-semibold tabular-nums text-[var(--text-primary)] disabled:opacity-50"
            />
            <span className="text-sm font-medium text-[var(--text-secondary)]">%</span>
          </div>
        </div>
      </div>
    </section>
  );
}
