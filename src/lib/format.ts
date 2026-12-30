import type { Flow1Result, Flow2Result, P2PFeeConfig, BankFeeConfig } from './calculator';

const copFormatter = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const vesFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rate2Formatter = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rate4Formatter = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatCop(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${copFormatter.format(value)} COP`;
}

export function formatCopNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return copFormatter.format(value);
}

export function formatVes(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${vesFormatter.format(value)} Bs`;
}

export function formatUsdt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${usdFormatter.format(value)} USDT`;
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `$${usdFormatter.format(value)} USD`;
}

export function formatSignedCop(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = value > 0.5 ? '+' : '';
  return `${prefix}${copFormatter.format(value)} COP`;
}

export function formatSignedUsd(value: number, unit: 'USDT' | 'USD' = 'USDT'): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = value > 0.005 ? '+' : '';
  return `${prefix}${usdFormatter.format(value)} ${unit}`;
}

export function formatSignedPercent(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

export function formatRate(value: number, decimals: 2 | 4 = 2): string {
  if (!Number.isFinite(value)) return '—';
  return decimals === 4 ? rate4Formatter.format(value) : rate2Formatter.format(value);
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (match) {
    const [, y, m, d] = match;
    const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    return new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }).format(utcDate);
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatRelativeAge(ageMinutes: number): string {
  if (ageMinutes < 1) return 'hace segundos';
  if (ageMinutes === 1) return 'hace 1 min';
  if (ageMinutes < 60) return `hace ${ageMinutes} min`;
  const hours = Math.floor(ageMinutes / 60);
  if (hours === 1) return 'hace 1 h';
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}

export function parseLocaleNumber(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return 0;

  // Handle common pasted formats: "500.000", "2,90", "1,114.50", "1.114,50"
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let normalized = cleaned;

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const decimals = cleaned.length - lastComma - 1;
    normalized = decimals === 3 && cleaned.indexOf(',') === lastComma && cleaned.length > 4
      ? cleaned.replace(/,/g, '')
      : cleaned.replace(',', '.');
  } else if (lastDot > -1) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    const decimals = cleaned.length - lastDot - 1;
    if (dotCount > 1 || (decimals === 3 && cleaned.length >= 5)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatFeeLabel(p2pFee: P2PFeeConfig): string {
  if (p2pFee.mode === 'none') return 'Sin comisión (0)';
  if (p2pFee.mode === 'percent') return `${p2pFee.percent}%`;
  return `${p2pFee.fixedUsdt.toFixed(2)} USDT`;
}

export function buildFlow1WhatsApp(
  kind: 'client' | 'internal',
  params: {
    result: Flow1Result;
    streetCopPerVes: number;
    binanceVesBuy: number;
    refLabel: string;
    refRate: number;
    p2pFee: P2PFeeConfig;
    bankFee: BankFeeConfig;
  },
): string {
  const { result, streetCopPerVes, binanceVesBuy, refLabel, refRate, p2pFee, bankFee } = params;
  if (kind === 'client') {
    return [
      'Detalle del cambio COP → Bs:',
      `• Entrego: ${formatCop(result.copGiven)}`,
      `• Tasa acordada: ${formatRate(streetCopPerVes, 2)} COP/Bs`,
      `• A transferir: ${formatVes(result.vesReceived)}`,
    ].join('\n');
  }

  const lines = [
    'Resumen interno COP → Bs → USDT:',
    `• Entrego: ${formatCop(result.copGiven)}`,
    `• Tasa calle: ${formatRate(streetCopPerVes, 2)} COP/Bs`,
    `• Bs recibidos: ${formatVes(result.vesReceived)}`,
  ];
  if (bankFee.enabled) {
    lines.push(`• Comisión bancaria Bs (${bankFee.percent}%): -${formatVes(result.vesBankFee)}`);
  }
  lines.push(
    `• Binance BUY USDT/VES: ${formatRate(binanceVesBuy, 2)} Bs`,
    `• USDT brutos: ${formatUsdt(result.usdtGross)}`,
    `• Comisión P2P (${formatFeeLabel(p2pFee)}): -${formatUsdt(result.p2pFeeUsdt)}`,
    `• USDT netos: ${formatUsdt(result.usdtNet)}`,
    `• Costo real: ${result.effectiveCopPerUsdt ? `${formatCopNumber(result.effectiveCopPerUsdt)} COP/USDT` : '—'}`,
    `• Referencia (${refLabel}): ${formatCopNumber(refRate)} COP`,
    `• Resultado: ${formatSignedCop(result.profitCop)} (${formatSignedUsd(result.profitUsdt, 'USDT')} | ${formatSignedPercent(result.profitPercent)})`,
  );
  return lines.join('\n');
}

export function buildFlow2WhatsApp(
  kind: 'client' | 'internal',
  params: {
    result: Flow2Result;
    deliveryVesPerUsd: number;
    deliveryLabel: string;
    binanceVesSell: number;
    p2pFee: P2PFeeConfig;
    bankFee: BankFeeConfig;
  },
): string {
  const { result, deliveryVesPerUsd, deliveryLabel, binanceVesSell, p2pFee, bankFee } = params;
  if (kind === 'client') {
    return [
      'Detalle del cambio Bs → USD efectivo:',
      `• Bs a transferir: ${formatVes(result.vesDelivered)}`,
      `• Tasa acordada (${deliveryLabel}): ${formatRate(deliveryVesPerUsd, 2)} Bs/USD`,
      `• Efectivo a recibir: ${formatUsd(result.usdCashReceived)}`,
    ].join('\n');
  }

  const lines = [
    'Resumen interno USDT → Bs → USD efectivo:',
    `• USD efectivo recibidos: ${formatUsd(result.usdCashReceived)}`,
    `• Tasa entrega (${deliveryLabel}): ${formatRate(deliveryVesPerUsd, 2)} Bs/USD`,
    `• Bs transferidos: ${formatVes(result.vesDelivered)}`,
  ];
  if (bankFee.enabled) {
    lines.push(`• Comisión bancaria Bs (${bankFee.percent}%): +${formatVes(result.vesBankFee)}`);
  }
  lines.push(
    `• Binance SELL USDT/VES: ${formatRate(binanceVesSell, 2)} Bs`,
    `• USDT brutos necesarios: ${formatUsdt(result.usdtGrossNeeded)}`,
    `• Comisión P2P (${formatFeeLabel(p2pFee)}): +${formatUsdt(result.p2pFeeUsdt)}`,
    `• USDT totales gastados: ${formatUsdt(result.usdtTotalCost)}`,
    `• Resultado: ${formatSignedUsd(result.profitUsd, 'USD')} (${formatVes(result.profitVes)} | ${formatSignedPercent(result.profitPercent)})`,
  );
  return lines.join('\n');
}
