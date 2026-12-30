import { describe, expect, it } from 'vitest';
import {
  calculateFlow1,
  calculateFlow2,
  calculateRecordedFlow1,
  calculateRecordedFlow2,
} from './calculator';

describe('calculateFlow1 (COP → Bs → USDT)', () => {
  it('computes the exact user scenario with fixed 0.60 USDT fee', () => {
    const res = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });

    expect(res.valid).toBe(true);
    expect(res.vesReceived).toBeCloseTo(500_000 / 2.9, 6);
    expect(res.vesBankFee).toBe(0);
    expect(res.usdtGross).toBeCloseTo(500_000 / 2.9 / 1114, 6);
    expect(res.p2pFeeUsdt).toBe(0.6);
    expect(res.usdtNet).toBeCloseTo(res.usdtGross - 0.6, 6);
    expect(res.effectiveCopPerUsdt).toBeCloseTo(500_000 / res.usdtNet, 4);
    expect(res.profitCop).toBeCloseTo(res.usdtNet * 3419.64 - 500_000, 4);
    expect(res.verdict).toBe('profit');
  });

  it('turns a small amount into a loss due to fixed 0.60 USDT fee and computes exact break-even', () => {
    const small = calculateFlow1({
      mode: 'cop',
      amount: 20_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });
    expect(small.verdict).toBe('loss');
    expect(small.minCopBreakEven).not.toBeNull();

    const atBreakEven = calculateFlow1({
      mode: 'cop',
      amount: small.minCopBreakEven!,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });
    expect(atBreakEven.profitCop).toBeCloseTo(0, 2);
  });

  it('returns null minCopBreakEven when rate loses money even before P2P fee', () => {
    const res = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: 3.2,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });
    expect(res.verdict).toBe('loss');
    expect(res.minCopBreakEven).toBeNull();
  });

  it('applies 0.3% interbank Bs fee accurately', () => {
    const res = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'none', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(res.vesForP2P).toBeCloseTo(res.vesReceived / 1.003, 6);
    expect(res.vesBankFee).toBeCloseTo(res.vesReceived - res.vesForP2P, 6);
    expect(res.p2pFeeUsdt).toBe(0);
  });

  it('solves targetUsdt backwards so resulting net USDT matches the target', () => {
    const target = 150;
    const inverse = calculateFlow1({
      mode: 'targetUsdt',
      amount: target,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'percent', fixedUsdt: 0.6, percent: 0.25 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(inverse.usdtNet).toBeCloseTo(target, 6);

    const forward = calculateFlow1({
      mode: 'cop',
      amount: inverse.copGiven,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'percent', fixedUsdt: 0.6, percent: 0.25 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(forward.usdtNet).toBeCloseTo(target, 6);
  });

  it('computes max acceptable street COP/Bs and Binance VES/USDT BUY accurately', () => {
    const res = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });

    const atMaxStreet = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: res.maxStreetCopPerVes!,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(atMaxStreet.profitCop).toBeCloseTo(0, 2);

    const atMaxBinance = calculateFlow1({
      mode: 'cop',
      amount: 500_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: res.maxBinanceVesBuy!,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(atMaxBinance.profitCop).toBeCloseTo(0, 2);
  });

  it('handles ves mode with suggested COP payout for desired margin', () => {
    const res = calculateFlow1({
      mode: 'ves',
      amount: 100_000,
      streetCopPerVes: 2.9,
      binanceVesBuy: 1114,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
      targetMarginPercent: 3,
    });
    expect(res.maxCopToBreakEven).toBeCloseTo(res.recoveredCopAtRef, 4);
    expect(res.suggestedCopForMargin).toBeCloseTo(res.recoveredCopAtRef / 1.03, 4);
  });
});

describe('calculateFlow2 (USDT → Bs → USD Cash)', () => {
  it('computes profit when delivering Bs at BCV and selling USDT higher on Binance', () => {
    const res = calculateFlow2({
      mode: 'usdCash',
      amount: 100,
      deliveryVesPerUsd: 950.65,
      binanceVesSell: 1102.75,
      bcvRate: 950.65,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });
    const expectedUsdtGross = 95_065 / 1102.75;
    expect(res.valid).toBe(true);
    expect(res.usdtGrossNeeded).toBeCloseTo(expectedUsdtGross, 6);
    expect(res.usdtTotalCost).toBeCloseTo(expectedUsdtGross + 0.6, 6);
    expect(res.profitUsd).toBeCloseTo(100 - res.usdtTotalCost, 6);
    expect(res.minUsdCashToBreakEven).toBeCloseTo(res.usdtTotalCost, 6);
    expect(res.bcvVsBinanceSpreadPercent).toBeCloseTo(((1102.75 - 950.65) / 950.65) * 100, 4);
    expect(res.verdict).toBe('profit');
  });

  it('adds 0.3% interbank fee and percentage P2P fee properly in vesRequested mode', () => {
    const res = calculateFlow2({
      mode: 'vesRequested',
      amount: 50_000,
      deliveryVesPerUsd: 950.65,
      binanceVesSell: 1102.75,
      usdCashOverride: 55,
      bcvRate: 950.65,
      p2pFee: { mode: 'percent', fixedUsdt: 0.6, percent: 0.5 },
      bankFee: { enabled: true, percent: 0.3 },
    });
    expect(res.usdCashReceived).toBe(55);
    expect(res.vesDelivered).toBe(50_000);
    expect(res.vesNeededFromP2P).toBeCloseTo(50_000 * 1.003, 6);
    expect(res.vesBankFee).toBeCloseTo(150, 6);
    const gross = 50_150 / 1102.75;
    expect(res.p2pFeeUsdt).toBeCloseTo(gross * 0.005, 6);
    expect(res.usdtTotalCost).toBeCloseTo(gross * 1.005, 6);
  });

  it('flags loss when delivery rate exceeds Binance SELL rate', () => {
    const res = calculateFlow2({
      mode: 'usdCash',
      amount: 100,
      deliveryVesPerUsd: 1120,
      binanceVesSell: 1102.75,
      bcvRate: 950.65,
      p2pFee: { mode: 'none', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });
    expect(res.profitUsd).toBeLessThan(0);
    expect(res.verdict).toBe('loss');
  });
});

describe('calculateRecordedFlow1 (operación realizada COP → Bs → USDT)', () => {
  it('computes the exact user case: 112.000 COP for 38.621 Bs in rate mode', () => {
    const res = calculateRecordedFlow1({
      copGiven: 112_000,
      vesReceived: 38_621,
      binanceMode: 'rate',
      binanceVesBuy: 1111,
      exactUsdtNet: 0,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: false, percent: 0.3 },
    });

    expect(res.valid).toBe(true);
    expect(res.impliedCopPerVes).toBeCloseTo(112_000 / 38_621, 5);
    expect(res.usdtGross).toBeCloseTo(38_621 / 1111, 5);
    expect(res.p2pFeeUsdt).toBe(0.6);
    expect(res.usdtNet).toBeCloseTo(38_621 / 1111 - 0.6, 5);
    expect(res.recoveredCopAtRef).toBeCloseTo(res.usdtNet * 3419.64, 4);
    expect(res.profitCop).toBeCloseTo(res.recoveredCopAtRef - 112_000, 4);
    expect(res.verdict).toBe('profit');
  });

  it('applies bankFee ON in rate mode', () => {
    const res = calculateRecordedFlow1({
      copGiven: 112_000,
      vesReceived: 38_621,
      binanceMode: 'rate',
      binanceVesBuy: 1111,
      exactUsdtNet: 0,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });

    expect(res.vesForP2P).toBeCloseTo(38_621 / 1.003, 5);
    expect(res.vesBankFee).toBeCloseTo(38_621 - res.vesForP2P, 5);
    expect(res.usdtGross).toBeCloseTo(res.vesForP2P / 1111, 5);
    expect(res.usdtNet).toBeCloseTo(res.usdtGross - 0.6, 5);
  });

  it('supports exactUsdt mode ignoring fees and computing implied Binance rate', () => {
    const res = calculateRecordedFlow1({
      copGiven: 112_000,
      vesReceived: 38_621,
      binanceMode: 'exactUsdt',
      binanceVesBuy: 1111,
      exactUsdtNet: 34.0,
      referenceCopPerUsd: 3419.64,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });

    expect(res.valid).toBe(true);
    expect(res.usdtNet).toBe(34.0);
    expect(res.p2pFeeUsdt).toBe(0);
    expect(res.vesBankFee).toBe(0);
    expect(res.impliedBinanceVesRate).toBeCloseTo(38_621 / 34.0, 5);
    expect(res.effectiveCopPerUsdt).toBeCloseTo(112_000 / 34.0, 4);
    expect(res.profitCop).toBeCloseTo(34.0 * 3419.64 - 112_000, 4);
  });
});

describe('calculateRecordedFlow2 (operación realizada USDT → Bs → USD)', () => {
  it('computes real profit in rate mode with bank and P2P fees', () => {
    const res = calculateRecordedFlow2({
      vesDelivered: 95_065,
      usdCashReceived: 100,
      binanceMode: 'rate',
      binanceVesSell: 1109,
      exactUsdtSpent: 0,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });

    expect(res.valid).toBe(true);
    expect(res.impliedDeliveryVesPerUsd).toBeCloseTo(950.65, 4);
    expect(res.vesNeededFromP2P).toBeCloseTo(95_065 * 1.003, 4);
    expect(res.usdtTotalCost).toBeCloseTo((95_065 * 1.003) / 1109 + 0.6, 5);
    expect(res.profitUsd).toBeCloseTo(100 - res.usdtTotalCost, 5);
    expect(res.verdict).toBe('profit');
  });

  it('supports exactUsdt mode computing implied Binance SELL rate', () => {
    const res = calculateRecordedFlow2({
      vesDelivered: 95_065,
      usdCashReceived: 100,
      binanceMode: 'exactUsdt',
      binanceVesSell: 1109,
      exactUsdtSpent: 87.5,
      p2pFee: { mode: 'fixed', fixedUsdt: 0.6, percent: 0.2 },
      bankFee: { enabled: true, percent: 0.3 },
    });

    expect(res.valid).toBe(true);
    expect(res.usdtTotalCost).toBe(87.5);
    expect(res.vesBankFee).toBe(0);
    expect(res.p2pFeeUsdt).toBe(0);
    expect(res.impliedBinanceVesRate).toBeCloseTo(95_065 / 87.5, 4);
    expect(res.profitUsd).toBeCloseTo(12.5, 4);
    expect(res.effectiveUsdtPerUsdCash).toBeCloseTo(0.875, 4);
  });
});
