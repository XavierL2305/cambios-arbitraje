import type { HistoryItem, NewHistoryItem } from '../hooks/useHistory';
import type { Verdict } from './calculator';
import {
  formatCop,
  formatRate,
  formatUsd,
  formatUsdt,
  formatVes,
  parseLocaleNumber,
} from './format';

const BREAKEVEN_BAND_PERCENT = 0.15;

function getVerdict(profitPercent: number): Verdict {
  if (!Number.isFinite(profitPercent)) return 'loss';
  if (Math.abs(profitPercent) < BREAKEVEN_BAND_PERCENT) return 'breakeven';
  return profitPercent > 0 ? 'profit' : 'loss';
}

export interface ExtractedVolumes {
  copAmount: number;
  vesAmount: number;
  usdtAmount: number;
  usdCashAmount: number;
  streetRate: number;
  deliveryRate: number;
  refRate: number;
  refLabel: string;
  binanceRate: number;
}

export function extractItemVolumes(item: HistoryItem): ExtractedVolumes {
  let copAmount = typeof item.copAmount === 'number' && Number.isFinite(item.copAmount) ? item.copAmount : 0;
  let vesAmount = typeof item.vesAmount === 'number' && Number.isFinite(item.vesAmount) ? item.vesAmount : 0;
  let usdtAmount = typeof item.usdtAmount === 'number' && Number.isFinite(item.usdtAmount) ? item.usdtAmount : 0;
  let usdCashAmount =
    typeof item.usdCashAmount === 'number' && Number.isFinite(item.usdCashAmount) ? item.usdCashAmount : 0;
  let streetRate = typeof item.streetRate === 'number' && Number.isFinite(item.streetRate) ? item.streetRate : 0;
  let deliveryRate =
    typeof item.deliveryRate === 'number' && Number.isFinite(item.deliveryRate) ? item.deliveryRate : 0;
  let refRate = typeof item.refRate === 'number' && Number.isFinite(item.refRate) ? item.refRate : 0;
  let refLabel = item.refLabel ?? '';
  let binanceRate =
    typeof item.binanceRate === 'number' && Number.isFinite(item.binanceRate) ? item.binanceRate : 0;

  if (item.flow === 'cop-to-usdt') {
    if (copAmount <= 0) {
      const m = /([\d.,]+)\s*COP/i.exec(item.headline);
      if (m) copAmount = parseLocaleNumber(m[1]);
    }
    if (usdtAmount <= 0) {
      const m = /([\d.,]+)\s*USDT/i.exec(item.headline);
      if (m) usdtAmount = parseLocaleNumber(m[1]);
    }
    if (vesAmount <= 0) {
      const m = /([\d.,]+)\s*Bs(?!\s*\/)/i.exec(item.subline);
      if (m && !item.subline.slice(0, m.index).match(/(Binance|Exacto)\s*\(?$/i)) {
        vesAmount = parseLocaleNumber(m[1]);
      }
    }
    if (streetRate <= 0) {
      const m = /([\d.,]+)\s*COP\/Bs/i.exec(item.subline);
      if (m) streetRate = parseLocaleNumber(m[1]);
    }
    if (vesAmount <= 0 && copAmount > 0 && streetRate > 0) {
      vesAmount = copAmount / streetRate;
    }
    if (streetRate <= 0 && copAmount > 0 && vesAmount > 0) {
      streetRate = copAmount / vesAmount;
    }
    if (binanceRate <= 0) {
      const m = /(?:Binance|Exacto)\s*\(?([\d.,]+)\s*Bs/i.exec(item.subline);
      if (m) binanceRate = parseLocaleNumber(m[1]);
    }
    if (!refLabel) {
      const m = /Ref\.\s*(.+)$/i.exec(item.subline);
      if (m) refLabel = m[1].trim();
    }
    if (refRate <= 0 && copAmount > 0 && usdtAmount > 0 && item.profitCop !== null) {
      const implied = (copAmount + item.profitCop) / usdtAmount;
      if (Number.isFinite(implied) && implied > 0) {
        refRate = implied;
      }
    }
  } else {
    if (usdtAmount <= 0) {
      const m = /([\d.,]+)\s*USDT/i.exec(item.headline);
      if (m) usdtAmount = parseLocaleNumber(m[1]);
    }
    if (usdCashAmount <= 0) {
      const m = /\$?([\d.,]+)\s*USD/i.exec(item.headline);
      if (m) usdCashAmount = parseLocaleNumber(m[1]);
    }
    if (vesAmount <= 0) {
      const m = /^([\d.,]+)\s*Bs/i.exec(item.subline);
      if (m) vesAmount = parseLocaleNumber(m[1]);
    }
    if (deliveryRate <= 0) {
      const m = /(?:a|\()\s*([\d.,]+)\s*Bs(?:\/USD)?/i.exec(item.subline);
      if (m) deliveryRate = parseLocaleNumber(m[1]);
    }
    if (deliveryRate <= 0 && vesAmount > 0 && usdCashAmount > 0) {
      deliveryRate = vesAmount / usdCashAmount;
    }
    if (binanceRate <= 0) {
      const m = /(?:Binance|Exacto)\s*\(?([\d.,]+)\s*Bs/i.exec(item.subline);
      if (m) binanceRate = parseLocaleNumber(m[1]);
    }
  }

  return {
    copAmount: Number.isFinite(copAmount) && copAmount > 0 ? copAmount : 0,
    vesAmount: Number.isFinite(vesAmount) && vesAmount > 0 ? vesAmount : 0,
    usdtAmount: Number.isFinite(usdtAmount) && usdtAmount > 0 ? usdtAmount : 0,
    usdCashAmount: Number.isFinite(usdCashAmount) && usdCashAmount > 0 ? usdCashAmount : 0,
    streetRate: Number.isFinite(streetRate) && streetRate > 0 ? streetRate : 0,
    deliveryRate: Number.isFinite(deliveryRate) && deliveryRate > 0 ? deliveryRate : 0,
    refRate: Number.isFinite(refRate) && refRate > 0 ? refRate : 0,
    refLabel: refLabel || 'TRM Colombia',
    binanceRate: Number.isFinite(binanceRate) && binanceRate > 0 ? binanceRate : 0,
  };
}

export interface AggregatedVolumes {
  totalCop: number;
  totalVes: number;
  totalFlow1Ves: number;
  totalVesCopEquivalent: number;
  weightedCopPerVes: number | null;
  totalUsdt: number;
  totalUsdCash: number;
  totalFlow2Ves: number;
  weightedVesPerUsd: number | null;
}

export function aggregateHistoryVolumes(items: HistoryItem[]): AggregatedVolumes {
  let totalCop = 0;
  let totalVes = 0;
  let totalFlow1Ves = 0;
  let totalVesCopEquivalent = 0;
  let totalUsdt = 0;
  let totalUsdCash = 0;
  let totalFlow2Ves = 0;

  for (const item of items) {
    const v = extractItemVolumes(item);
    totalUsdt += v.usdtAmount;
    totalVes += v.vesAmount;

    if (item.flow === 'cop-to-usdt') {
      totalCop += v.copAmount;
      totalFlow1Ves += v.vesAmount;
      if (v.vesAmount > 0 && v.streetRate > 0) {
        totalVesCopEquivalent += v.vesAmount * v.streetRate;
      } else {
        totalVesCopEquivalent += v.copAmount;
      }
    } else {
      totalUsdCash += v.usdCashAmount;
      totalFlow2Ves += v.vesAmount;
    }
  }

  return {
    totalCop,
    totalVes,
    totalFlow1Ves,
    totalVesCopEquivalent,
    weightedCopPerVes: totalFlow1Ves > 0 ? totalCop / totalFlow1Ves : null,
    totalUsdt,
    totalUsdCash,
    totalFlow2Ves,
    weightedVesPerUsd: totalUsdCash > 0 ? totalFlow2Ves / totalUsdCash : null,
  };
}

export function recalculateEditedFlow1(params: {
  note: string;
  copAmount: number;
  vesAmount: number;
  usdtAmount: number;
  refRate: number;
  refLabel: string;
}): NewHistoryItem {
  const { note, copAmount, vesAmount, usdtAmount, refRate, refLabel } = params;
  const streetRate = vesAmount > 0 ? copAmount / vesAmount : 0;
  const binanceRate = usdtAmount > 0 && vesAmount > 0 ? vesAmount / usdtAmount : 0;
  const recoveredCop = usdtAmount * refRate;
  const profitCop = recoveredCop - copAmount;
  const profitUsdt = refRate > 0 ? usdtAmount - copAmount / refRate : 0;
  const profitPercent = copAmount > 0 ? (profitCop / copAmount) * 100 : 0;
  const verdict = getVerdict(profitPercent);

  const sublineParts = [
    vesAmount > 0 ? `${formatVes(vesAmount)}${streetRate > 0 ? ` (${formatRate(streetRate, 2)} COP/Bs)` : ''}` : null,
    binanceRate > 0 ? `Exacto (${formatRate(binanceRate, 2)} Bs)` : null,
    refLabel ? `Ref. ${refLabel}` : null,
  ].filter(Boolean);

  return {
    flow: 'cop-to-usdt',
    note: note.trim(),
    headline: `${formatCop(copAmount)} → ${formatUsdt(usdtAmount)}`,
    subline: sublineParts.join(' · '),
    profitUsd: profitUsdt,
    profitCop,
    profitPercent,
    verdict,
    copAmount,
    vesAmount,
    usdtAmount,
    streetRate,
    refRate,
    refLabel,
    binanceRate,
  };
}

export function recalculateEditedFlow2(params: {
  note: string;
  vesAmount: number;
  usdCashAmount: number;
  usdtAmount: number;
}): NewHistoryItem {
  const { note, vesAmount, usdCashAmount, usdtAmount } = params;
  const deliveryRate = usdCashAmount > 0 ? vesAmount / usdCashAmount : 0;
  const binanceRate = usdtAmount > 0 ? vesAmount / usdtAmount : 0;
  const profitUsd = usdCashAmount - usdtAmount;
  const profitPercent = usdtAmount > 0 ? (profitUsd / usdtAmount) * 100 : 0;
  const verdict = getVerdict(profitPercent);

  const sublineParts = [
    `${formatVes(vesAmount)}${deliveryRate > 0 ? ` (${formatRate(deliveryRate, 2)} Bs/USD)` : ''}`,
    binanceRate > 0 ? `Exacto (${formatRate(binanceRate, 2)} Bs)` : null,
  ].filter(Boolean);

  return {
    flow: 'usdt-to-usd',
    note: note.trim(),
    headline: `${formatUsdt(usdtAmount)} → ${formatUsd(usdCashAmount)}`,
    subline: sublineParts.join(' · '),
    profitUsd,
    profitCop: null,
    profitPercent,
    verdict,
    vesAmount,
    usdCashAmount,
    usdtAmount,
    deliveryRate,
    binanceRate,
  };
}
