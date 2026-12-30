import { describe, expect, it } from 'vitest';
import {
  aggregateHistoryVolumes,
  extractItemVolumes,
  recalculateEditedFlow1,
  recalculateEditedFlow2,
} from './historyMath';
import type { HistoryItem } from '../hooks/useHistory';

describe('historyMath legacy parsing & aggregation', () => {
  const legacyItems: HistoryItem[] = [
    {
      id: 'legacy-1',
      createdAt: '2026-12-30T15:37:00.000Z',
      flow: 'cop-to-usdt',
      note: 'Dinero abuela a pesos',
      headline: '260.000 COP → 80.34 USDT',
      subline: '90.000,00 Bs (2,89 COP/Bs) · Binance 1.112,00 Bs · Ref. TRM Colombia',
      profitUsd: 4.3,
      profitCop: 14705,
      profitPercent: 5.66,
      verdict: 'profit',
    },
    {
      id: 'legacy-2',
      createdAt: '2026-12-30T15:29:00.000Z',
      flow: 'cop-to-usdt',
      note: 'Damaris 112000 pesos',
      headline: '112.000 COP → 34.59 USDT',
      subline: '38.621,00 Bs (2,90 COP/Bs) · Exacto (1.116,54 Bs) · Ref. TRM Colombia',
      profitUsd: 1.84,
      profitCop: 6298,
      profitPercent: 5.61,
      verdict: 'profit',
    },
  ];

  it('extracts volumes cleanly from legacy Flow 1 records', () => {
    const v1 = extractItemVolumes(legacyItems[0]);
    expect(v1.copAmount).toBe(260_000);
    expect(v1.vesAmount).toBe(90_000);
    expect(v1.usdtAmount).toBeCloseTo(80.34, 2);
    expect(v1.streetRate).toBeCloseTo(2.89, 2);
    expect(v1.binanceRate).toBeCloseTo(1112, 2);
    expect(v1.refLabel).toBe('TRM Colombia');
    expect(v1.refRate).toBeGreaterThan(3300);

    const v2 = extractItemVolumes(legacyItems[1]);
    expect(v2.copAmount).toBe(112_000);
    expect(v2.vesAmount).toBe(38_621);
    expect(v2.usdtAmount).toBeCloseTo(34.59, 2);
    expect(v2.streetRate).toBeCloseTo(2.9, 2);
    expect(v2.binanceRate).toBeCloseTo(1116.54, 2);
  });

  it('aggregates COP, Bs, weighted rate, and USDT across legacy items', () => {
    const agg = aggregateHistoryVolumes(legacyItems);
    expect(agg.totalCop).toBe(372_000);
    expect(agg.totalVes).toBe(128_621);
    expect(agg.totalUsdt).toBeCloseTo(114.93, 2);
    expect(agg.weightedCopPerVes).toBeCloseTo(372_000 / 128_621, 4);
    expect(agg.totalUsdCash).toBe(0);
  });

  it('derives Bs from COP / streetRate when legacy Flow 1 subline omitted Bs', () => {
    const item: HistoryItem = {
      id: 'legacy-calc-1',
      createdAt: '2026-12-30T15:00:00.000Z',
      flow: 'cop-to-usdt',
      note: '',
      headline: '500.000 COP → 154.64 USDT',
      subline: '2,90 COP/Bs · Binance 1.110,60 Bs · Ref. TRM Colombia',
      profitUsd: 8.43,
      profitCop: 28826,
      profitPercent: 5.77,
      verdict: 'profit',
    };
    const v = extractItemVolumes(item);
    expect(v.vesAmount).toBeCloseTo(500_000 / 2.9, 2);
  });

  it('recalculates edited Flow 1 and Flow 2 operations accurately', () => {
    const edited1 = recalculateEditedFlow1({
      note: 'Ajustado',
      copAmount: 270_000,
      vesAmount: 90_000,
      usdtAmount: 80.34,
      refRate: 3419.64,
      refLabel: 'TRM Colombia',
    });
    expect(edited1.streetRate).toBe(3);
    expect(edited1.profitCop).toBeCloseTo(80.34 * 3419.64 - 270_000, 2);
    expect(edited1.verdict).toBe('profit');

    const edited2 = recalculateEditedFlow2({
      note: 'Efectivo corregido',
      vesAmount: 95_065,
      usdCashAmount: 100,
      usdtAmount: 86.5,
    });
    expect(edited2.deliveryRate).toBeCloseTo(950.65, 2);
    expect(edited2.profitUsd).toBeCloseTo(13.5, 2);
    expect(edited2.verdict).toBe('profit');
  });

  it('aggregates Flow 2 structured records cleanly', () => {
    const f2: HistoryItem = {
      id: 'f2-1',
      createdAt: '2026-12-30T16:00:00.000Z',
      flow: 'usdt-to-usd',
      note: '',
      headline: '86.58 USDT → $100.00 USD',
      subline: '95.064,69 Bs (950,65 Bs/USD) · Binance 1.109,00 Bs',
      profitUsd: 13.42,
      profitCop: null,
      profitPercent: 15.5,
      verdict: 'profit',
      vesAmount: 95_064.69,
      usdCashAmount: 100,
      usdtAmount: 86.58,
      deliveryRate: 950.6469,
      binanceRate: 1109,
    };
    const agg = aggregateHistoryVolumes([...legacyItems, f2]);
    expect(agg.totalCop).toBe(372_000);
    expect(agg.totalVes).toBeCloseTo(128_621 + 95_064.69, 2);
    expect(agg.totalUsdt).toBeCloseTo(114.93 + 86.58, 2);
    expect(agg.totalUsdCash).toBe(100);
    expect(agg.weightedVesPerUsd).toBeCloseTo(950.6469, 2);
  });
});
