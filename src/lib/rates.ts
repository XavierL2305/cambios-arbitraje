export interface RateEntry {
  value: number;
  date: string | null;
  source: 'dolarapi-co' | 'datos-gov-co' | 'dolarapi-ve';
}

export interface P2PDiagnostic {
  buyStatus?: number;
  sellStatus?: number;
  buyError?: string;
  sellError?: string;
  fallbackStatus?: number;
  fallbackError?: string;
}

export interface P2PPairRate {
  buy: number;
  sell: number;
  source: 'binance-p2p' | 'criptoya-fallback' | 'dolarapi-paralelo-fallback';
  buySampleSize: number;
  sellSampleSize: number;
  updatedAt: string | null;
  diagnostic?: P2PDiagnostic;
}

export interface RatesPayload {
  fetchedAt: string;
  cached: boolean;
  cacheTtlSeconds: number;
  trm: RateEntry | null;
  bcv: RateEntry | null;
  binanceVes: P2PPairRate | null;
  binanceCop: P2PPairRate | null;
  warnings: string[];
}

export type OverrideKey =
  | 'trm'
  | 'bcv'
  | 'binanceVesBuy'
  | 'binanceVesSell'
  | 'binanceCopBuy'
  | 'binanceCopSell';

export type RateOverrides = Partial<Record<OverrideKey, number>>;

export function getSourceLabel(source: string | undefined): string {
  switch (source) {
    case 'dolarapi-co':
      return 'DolarApi CO';
    case 'datos-gov-co':
      return 'datos.gov.co';
    case 'dolarapi-ve':
      return 'DolarApi VE';
    case 'binance-p2p':
      return 'Binance P2P';
    case 'criptoya-fallback':
      return 'CriptoYa (respaldo)';
    case 'dolarapi-paralelo-fallback':
      return 'Paralelo DolarApi';
    default:
      return 'Manual';
  }
}
