export type Verdict = 'profit' | 'breakeven' | 'loss';

export type P2PFeeMode = 'fixed' | 'none' | 'percent';

export interface P2PFeeConfig {
  mode: P2PFeeMode;
  fixedUsdt: number;
  percent: number;
}

export interface BankFeeConfig {
  enabled: boolean;
  percent: number;
}

export type Flow1Mode = 'cop' | 'ves' | 'targetUsdt';

export interface Flow1Input {
  mode: Flow1Mode;
  amount: number;
  /** Explicit COP per 1 Bs (e.g. 2.90 means 1 Bs = 2.90 COP) */
  streetCopPerVes: number;
  /** Binance P2P USDT/VES BUY price (Bs paid to acquire 1 USDT) */
  binanceVesBuy: number;
  /** Reference COP per 1 USD/USDT (TRM, Binance COP SELL, or manual) */
  referenceCopPerUsd: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
  /** Desired profit % when mode === 'ves' (used for suggested COP payout) */
  targetMarginPercent?: number;
}

export interface Flow1Result {
  valid: boolean;
  copGiven: number;
  vesReceived: number;
  vesBankFee: number;
  vesForP2P: number;
  usdtGross: number;
  p2pFeeUsdt: number;
  usdtNetRaw: number;
  usdtNet: number;
  effectiveCopPerUsdt: number | null;
  usdEquivalentAtRef: number;
  recoveredCopAtRef: number;
  profitCop: number;
  profitUsdt: number;
  profitPercent: number;
  verdict: Verdict;
  minCopBreakEven: number | null;
  maxStreetCopPerVes: number | null;
  maxBinanceVesBuy: number | null;
  maxCopToBreakEven: number | null;
  suggestedCopForMargin: number | null;
}

export type Flow2Mode = 'usdCash' | 'vesRequested';

export interface Flow2Input {
  mode: Flow2Mode;
  amount: number;
  /** Bs delivered per 1 USD cash received */
  deliveryVesPerUsd: number;
  /** Binance P2P USDT/VES SELL price (Bs received per 1 USDT sold) */
  binanceVesSell: number;
  /** Optional actual USD cash received override when mode === 'vesRequested' */
  usdCashOverride?: number | null;
  /** Reference BCV rate for BCV vs Binance spread indicator */
  bcvRate?: number | null;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
}

export interface Flow2Result {
  valid: boolean;
  usdCashReceived: number;
  vesDelivered: number;
  vesBankFee: number;
  vesNeededFromP2P: number;
  usdtGrossNeeded: number;
  p2pFeeUsdt: number;
  usdtTotalCost: number;
  profitUsd: number;
  profitVes: number;
  profitPercent: number;
  effectiveUsdtPerUsdCash: number | null;
  minUsdCashToBreakEven: number;
  bcvVsBinanceSpreadPercent: number | null;
  verdict: Verdict;
}

const BREAKEVEN_BAND_PERCENT = 0.15;

function safeNonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getVerdict(profitPercent: number): Verdict {
  if (!Number.isFinite(profitPercent)) return 'loss';
  if (Math.abs(profitPercent) < BREAKEVEN_BAND_PERCENT) return 'breakeven';
  return profitPercent > 0 ? 'profit' : 'loss';
}

function getBankMultiplier(bankFee: BankFeeConfig): number {
  if (!bankFee.enabled) return 1;
  const pct = safeNonNegative(bankFee.percent);
  return 1 + pct / 100;
}

function getP2PFeeUsdt(grossUsdt: number, p2pFee: P2PFeeConfig): number {
  if (p2pFee.mode === 'none') return 0;
  if (p2pFee.mode === 'fixed') return safeNonNegative(p2pFee.fixedUsdt);
  const pct = Math.min(safeNonNegative(p2pFee.percent), 99.9);
  return grossUsdt * (pct / 100);
}

export function calculateFlow1(input: Flow1Input): Flow1Result {
  const empty: Flow1Result = {
    valid: false,
    copGiven: 0,
    vesReceived: 0,
    vesBankFee: 0,
    vesForP2P: 0,
    usdtGross: 0,
    p2pFeeUsdt: 0,
    usdtNetRaw: 0,
    usdtNet: 0,
    effectiveCopPerUsdt: null,
    usdEquivalentAtRef: 0,
    recoveredCopAtRef: 0,
    profitCop: 0,
    profitUsdt: 0,
    profitPercent: 0,
    verdict: 'breakeven',
    minCopBreakEven: null,
    maxStreetCopPerVes: null,
    maxBinanceVesBuy: null,
    maxCopToBreakEven: null,
    suggestedCopForMargin: null,
  };

  const amount = safeNonNegative(input.amount);
  const streetCopPerVes = safeNonNegative(input.streetCopPerVes);
  const binanceVesBuy = safeNonNegative(input.binanceVesBuy);
  const referenceCopPerUsd = safeNonNegative(input.referenceCopPerUsd);
  const targetMarginPercent = safeNonNegative(input.targetMarginPercent ?? 0);

  if (amount <= 0 || streetCopPerVes <= 0 || binanceVesBuy <= 0 || referenceCopPerUsd <= 0) {
    return empty;
  }

  const b = getBankMultiplier(input.bankFee);
  const fixedFeeUsdt = input.p2pFee.mode === 'fixed' ? safeNonNegative(input.p2pFee.fixedUsdt) : 0;
  const pctRatio =
    input.p2pFee.mode === 'percent' ? Math.min(safeNonNegative(input.p2pFee.percent), 99.9) / 100 : 0;
  const keepRatio = 1 - pctRatio;

  let copGiven = 0;
  let vesReceived = 0;
  let vesForP2P = 0;
  let vesBankFee = 0;
  let usdtGross = 0;
  let p2pFeeUsdt = 0;
  let usdtNetRaw = 0;

  if (input.mode === 'targetUsdt') {
    const targetNet = amount;
    if (input.p2pFee.mode === 'fixed') {
      usdtGross = targetNet + fixedFeeUsdt;
      p2pFeeUsdt = fixedFeeUsdt;
    } else if (input.p2pFee.mode === 'percent') {
      usdtGross = targetNet / keepRatio;
      p2pFeeUsdt = usdtGross - targetNet;
    } else {
      usdtGross = targetNet;
      p2pFeeUsdt = 0;
    }
    usdtNetRaw = targetNet;
    vesForP2P = usdtGross * binanceVesBuy;
    vesReceived = vesForP2P * b;
    vesBankFee = vesReceived - vesForP2P;
    copGiven = vesReceived * streetCopPerVes;
  } else {
    if (input.mode === 'cop') {
      copGiven = amount;
      vesReceived = copGiven / streetCopPerVes;
    } else {
      vesReceived = amount;
      copGiven = vesReceived * streetCopPerVes;
    }
    vesForP2P = vesReceived / b;
    vesBankFee = vesReceived - vesForP2P;
    usdtGross = vesForP2P / binanceVesBuy;
    p2pFeeUsdt = getP2PFeeUsdt(usdtGross, input.p2pFee);
    usdtNetRaw = usdtGross - p2pFeeUsdt;
  }

  const usdtNet = Math.max(0, usdtNetRaw);
  const effectiveCopPerUsdt = usdtNet > 0 ? copGiven / usdtNet : null;
  const usdEquivalentAtRef = copGiven / referenceCopPerUsd;
  const recoveredCopAtRef = usdtNet * referenceCopPerUsd;
  const profitCop = recoveredCopAtRef - copGiven;
  const profitUsdt = usdtNet - usdEquivalentAtRef;
  const profitPercent = copGiven > 0 ? (profitCop / copGiven) * 100 : 0;

  // Minimum COP required to break even given current rates & fixed P2P fee
  const grossCostCopPerUsdt = streetCopPerVes * b * binanceVesBuy;
  const marginPerCop = (referenceCopPerUsd * keepRatio) / grossCostCopPerUsdt - 1;
  let minCopBreakEven: number | null = null;
  if (fixedFeeUsdt === 0) {
    minCopBreakEven = marginPerCop >= 0 ? 0 : null;
  } else if (marginPerCop > 0) {
    minCopBreakEven = (fixedFeeUsdt * referenceCopPerUsd) / marginPerCop;
  }

  // Max acceptable street COP/Bs and Binance VES/USDT BUY rates for this operation size
  const denomBase = b * (copGiven / referenceCopPerUsd + fixedFeeUsdt);
  const maxStreetCopPerVes =
    denomBase > 0 ? (copGiven * keepRatio) / (binanceVesBuy * denomBase) : null;
  const maxBinanceVesBuy =
    denomBase > 0 ? (copGiven * keepRatio) / (streetCopPerVes * denomBase) : null;

  const maxCopToBreakEven = input.mode === 'ves' ? recoveredCopAtRef : null;
  const suggestedCopForMargin =
    input.mode === 'ves' ? recoveredCopAtRef / (1 + targetMarginPercent / 100) : null;

  return {
    valid: true,
    copGiven,
    vesReceived,
    vesBankFee,
    vesForP2P,
    usdtGross,
    p2pFeeUsdt,
    usdtNetRaw,
    usdtNet,
    effectiveCopPerUsdt,
    usdEquivalentAtRef,
    recoveredCopAtRef,
    profitCop,
    profitUsdt,
    profitPercent,
    verdict: usdtNet <= 0 && copGiven > 0 ? 'loss' : getVerdict(profitPercent),
    minCopBreakEven,
    maxStreetCopPerVes,
    maxBinanceVesBuy,
    maxCopToBreakEven,
    suggestedCopForMargin,
  };
}

export function calculateFlow2(input: Flow2Input): Flow2Result {
  const empty: Flow2Result = {
    valid: false,
    usdCashReceived: 0,
    vesDelivered: 0,
    vesBankFee: 0,
    vesNeededFromP2P: 0,
    usdtGrossNeeded: 0,
    p2pFeeUsdt: 0,
    usdtTotalCost: 0,
    profitUsd: 0,
    profitVes: 0,
    profitPercent: 0,
    effectiveUsdtPerUsdCash: null,
    minUsdCashToBreakEven: 0,
    bcvVsBinanceSpreadPercent: null,
    verdict: 'breakeven',
  };

  const amount = safeNonNegative(input.amount);
  const deliveryVesPerUsd = safeNonNegative(input.deliveryVesPerUsd);
  const binanceVesSell = safeNonNegative(input.binanceVesSell);

  if (amount <= 0 || deliveryVesPerUsd <= 0 || binanceVesSell <= 0) {
    return empty;
  }

  const b = getBankMultiplier(input.bankFee);
  let usdCashReceived = 0;
  let vesDelivered = 0;

  if (input.mode === 'usdCash') {
    usdCashReceived = amount;
    vesDelivered = usdCashReceived * deliveryVesPerUsd;
  } else {
    vesDelivered = amount;
    const override = input.usdCashOverride;
    usdCashReceived =
      override != null && Number.isFinite(override) && override > 0
        ? override
        : vesDelivered / deliveryVesPerUsd;
  }

  const vesNeededFromP2P = vesDelivered * b;
  const vesBankFee = vesNeededFromP2P - vesDelivered;
  const usdtGrossNeeded = vesNeededFromP2P / binanceVesSell;
  const p2pFeeUsdt = getP2PFeeUsdt(usdtGrossNeeded, input.p2pFee);
  const usdtTotalCost = usdtGrossNeeded + p2pFeeUsdt;

  const profitUsd = usdCashReceived - usdtTotalCost;
  const profitVes = profitUsd * binanceVesSell;
  const profitPercent = usdtTotalCost > 0 ? (profitUsd / usdtTotalCost) * 100 : 0;
  const effectiveUsdtPerUsdCash = usdCashReceived > 0 ? usdtTotalCost / usdCashReceived : null;

  const bcvRate = input.bcvRate;
  const bcvVsBinanceSpreadPercent =
    bcvRate != null && Number.isFinite(bcvRate) && bcvRate > 0
      ? ((binanceVesSell - bcvRate) / bcvRate) * 100
      : null;

  return {
    valid: true,
    usdCashReceived,
    vesDelivered,
    vesBankFee,
    vesNeededFromP2P,
    usdtGrossNeeded,
    p2pFeeUsdt,
    usdtTotalCost,
    profitUsd,
    profitVes,
    profitPercent,
    effectiveUsdtPerUsdCash,
    minUsdCashToBreakEven: usdtTotalCost,
    bcvVsBinanceSpreadPercent,
    verdict: getVerdict(profitPercent),
  };
}

export type RecordedBinanceMode = 'rate' | 'exactUsdt';

export interface RecordedFlow1Input {
  copGiven: number;
  vesReceived: number;
  binanceMode: RecordedBinanceMode;
  binanceVesBuy: number;
  exactUsdtNet: number;
  referenceCopPerUsd: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
}

export interface RecordedFlow1Result {
  valid: boolean;
  copGiven: number;
  vesReceived: number;
  impliedCopPerVes: number | null;
  vesBankFee: number;
  vesForP2P: number;
  usdtGross: number;
  p2pFeeUsdt: number;
  usdtNet: number;
  impliedBinanceVesRate: number | null;
  effectiveCopPerUsdt: number | null;
  usdEquivalentAtRef: number;
  recoveredCopAtRef: number;
  profitCop: number;
  profitUsdt: number;
  profitPercent: number;
  verdict: Verdict;
}

export function calculateRecordedFlow1(input: RecordedFlow1Input): RecordedFlow1Result {
  const copGiven = safeNonNegative(input.copGiven);
  const vesReceived = safeNonNegative(input.vesReceived);
  const referenceCopPerUsd = safeNonNegative(input.referenceCopPerUsd);
  const impliedCopPerVes = copGiven > 0 && vesReceived > 0 ? copGiven / vesReceived : null;

  const empty: RecordedFlow1Result = {
    valid: false,
    copGiven,
    vesReceived,
    impliedCopPerVes,
    vesBankFee: 0,
    vesForP2P: 0,
    usdtGross: 0,
    p2pFeeUsdt: 0,
    usdtNet: 0,
    impliedBinanceVesRate: null,
    effectiveCopPerUsdt: null,
    usdEquivalentAtRef: 0,
    recoveredCopAtRef: 0,
    profitCop: 0,
    profitUsdt: 0,
    profitPercent: 0,
    verdict: 'breakeven',
  };

  if (copGiven <= 0 || vesReceived <= 0 || referenceCopPerUsd <= 0) {
    return empty;
  }

  let vesForP2P = vesReceived;
  let vesBankFee = 0;
  let usdtGross = 0;
  let p2pFeeUsdt = 0;
  let usdtNetRaw = 0;
  let impliedBinanceVesRate: number | null = null;

  if (input.binanceMode === 'exactUsdt') {
    const exactUsdtNet = safeNonNegative(input.exactUsdtNet);
    if (exactUsdtNet <= 0) return empty;
    usdtNetRaw = exactUsdtNet;
    usdtGross = exactUsdtNet;
    impliedBinanceVesRate = vesReceived / exactUsdtNet;
  } else {
    const binanceVesBuy = safeNonNegative(input.binanceVesBuy);
    if (binanceVesBuy <= 0) return empty;
    const b = getBankMultiplier(input.bankFee);
    vesForP2P = vesReceived / b;
    vesBankFee = vesReceived - vesForP2P;
    usdtGross = vesForP2P / binanceVesBuy;
    p2pFeeUsdt = getP2PFeeUsdt(usdtGross, input.p2pFee);
    usdtNetRaw = usdtGross - p2pFeeUsdt;
    impliedBinanceVesRate = binanceVesBuy;
  }

  const usdtNet = Math.max(0, usdtNetRaw);
  const effectiveCopPerUsdt = usdtNet > 0 ? copGiven / usdtNet : null;
  const usdEquivalentAtRef = copGiven / referenceCopPerUsd;
  const recoveredCopAtRef = usdtNet * referenceCopPerUsd;
  const profitCop = recoveredCopAtRef - copGiven;
  const profitUsdt = usdtNet - usdEquivalentAtRef;
  const profitPercent = (profitCop / copGiven) * 100;

  return {
    valid: true,
    copGiven,
    vesReceived,
    impliedCopPerVes,
    vesBankFee,
    vesForP2P,
    usdtGross,
    p2pFeeUsdt,
    usdtNet,
    impliedBinanceVesRate,
    effectiveCopPerUsdt,
    usdEquivalentAtRef,
    recoveredCopAtRef,
    profitCop,
    profitUsdt,
    profitPercent,
    verdict: usdtNet <= 0 ? 'loss' : getVerdict(profitPercent),
  };
}

export interface RecordedFlow2Input {
  vesDelivered: number;
  usdCashReceived: number;
  binanceMode: RecordedBinanceMode;
  binanceVesSell: number;
  exactUsdtSpent: number;
  p2pFee: P2PFeeConfig;
  bankFee: BankFeeConfig;
}

export interface RecordedFlow2Result {
  valid: boolean;
  vesDelivered: number;
  usdCashReceived: number;
  impliedDeliveryVesPerUsd: number | null;
  vesBankFee: number;
  vesNeededFromP2P: number;
  usdtGrossNeeded: number;
  p2pFeeUsdt: number;
  usdtTotalCost: number;
  impliedBinanceVesRate: number | null;
  profitUsd: number;
  profitVes: number;
  profitPercent: number;
  effectiveUsdtPerUsdCash: number | null;
  verdict: Verdict;
}

export function calculateRecordedFlow2(input: RecordedFlow2Input): RecordedFlow2Result {
  const vesDelivered = safeNonNegative(input.vesDelivered);
  const usdCashReceived = safeNonNegative(input.usdCashReceived);
  const impliedDeliveryVesPerUsd =
    vesDelivered > 0 && usdCashReceived > 0 ? vesDelivered / usdCashReceived : null;

  const empty: RecordedFlow2Result = {
    valid: false,
    vesDelivered,
    usdCashReceived,
    impliedDeliveryVesPerUsd,
    vesBankFee: 0,
    vesNeededFromP2P: 0,
    usdtGrossNeeded: 0,
    p2pFeeUsdt: 0,
    usdtTotalCost: 0,
    impliedBinanceVesRate: null,
    profitUsd: 0,
    profitVes: 0,
    profitPercent: 0,
    effectiveUsdtPerUsdCash: null,
    verdict: 'breakeven',
  };

  if (vesDelivered <= 0 || usdCashReceived <= 0) {
    return empty;
  }

  let vesNeededFromP2P = vesDelivered;
  let vesBankFee = 0;
  let usdtGrossNeeded = 0;
  let p2pFeeUsdt = 0;
  let usdtTotalCost = 0;
  let impliedBinanceVesRate: number | null = null;

  if (input.binanceMode === 'exactUsdt') {
    const exactUsdtSpent = safeNonNegative(input.exactUsdtSpent);
    if (exactUsdtSpent <= 0) return empty;
    usdtTotalCost = exactUsdtSpent;
    usdtGrossNeeded = exactUsdtSpent;
    impliedBinanceVesRate = vesDelivered / exactUsdtSpent;
  } else {
    const binanceVesSell = safeNonNegative(input.binanceVesSell);
    if (binanceVesSell <= 0) return empty;
    const b = getBankMultiplier(input.bankFee);
    vesNeededFromP2P = vesDelivered * b;
    vesBankFee = vesNeededFromP2P - vesDelivered;
    usdtGrossNeeded = vesNeededFromP2P / binanceVesSell;
    p2pFeeUsdt = getP2PFeeUsdt(usdtGrossNeeded, input.p2pFee);
    usdtTotalCost = usdtGrossNeeded + p2pFeeUsdt;
    impliedBinanceVesRate = binanceVesSell;
  }

  const profitUsd = usdCashReceived - usdtTotalCost;
  const profitVes = profitUsd * (impliedBinanceVesRate ?? 0);
  const profitPercent = usdtTotalCost > 0 ? (profitUsd / usdtTotalCost) * 100 : 0;
  const effectiveUsdtPerUsdCash = usdtTotalCost / usdCashReceived;

  return {
    valid: true,
    vesDelivered,
    usdCashReceived,
    impliedDeliveryVesPerUsd,
    vesBankFee,
    vesNeededFromP2P,
    usdtGrossNeeded,
    p2pFeeUsdt,
    usdtTotalCost,
    impliedBinanceVesRate,
    profitUsd,
    profitVes,
    profitPercent,
    effectiveUsdtPerUsdCash,
    verdict: getVerdict(profitPercent),
  };
}
