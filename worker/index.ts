import { requireAuthorizedUser } from './auth';
import {
  clearOperations,
  deleteOperation,
  getSettings,
  importOperations,
  insertOperation,
  listOperations,
  revertOperation,
  saveSettings,
  updateOperation,
  type HistoryItemBase,
  type HistoryItemRecord,
  type UserSettingsRecord,
} from './db';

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

interface BinanceAdvItem {
  privilegeType?: unknown;
  adv?: {
    price?: string;
    privilegeDesc?: unknown;
  };
  advertiser?: {
    userType?: string;
  };
}

interface BinanceResponse {
  data?: BinanceAdvItem[];
}

interface CriptoYaResponse {
  ask?: number;
  bid?: number;
  totalAsk?: number;
  totalBid?: number;
  time?: number;
}

const REQUEST_TIMEOUT_MS = 7000;
const FULL_CACHE_TTL_SECONDS = 60;
const DEGRADED_CACHE_TTL_SECONDS = 20;

const BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function isPositiveFinite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit = {},
): Promise<{ status: number; data: T | null; error?: string }> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      return { status: response.status, data: null, error: `HTTP ${response.status}` };
    }
    const data = (await response.json()) as T;
    return { status: response.status, data };
  } catch (err) {
    return {
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

async function fetchTrm(warnings: string[]): Promise<RateEntry | null> {
  const primary = await fetchJsonWithTimeout<{ valor?: number; fechaActualizacion?: string }>(
    'https://co.dolarapi.com/v1/trm',
    { headers: { Accept: 'application/json' } },
  );
  if (primary.data && isPositiveFinite(primary.data.valor)) {
    return {
      value: primary.data.valor,
      date: primary.data.fechaActualizacion ?? null,
      source: 'dolarapi-co',
    };
  }

  warnings.push(`DolarApi TRM falló (${primary.error ?? 'sin datos'}), intentando datos.gov.co.`);

  const fallback = await fetchJsonWithTimeout<Array<{ valor?: string; vigenciadesde?: string }>>(
    'https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde%20DESC',
    { headers: { Accept: 'application/json' } },
  );
  const first = fallback.data?.[0];
  const parsed = first?.valor ? Number(first.valor) : NaN;
  if (isPositiveFinite(parsed)) {
    return {
      value: parsed,
      date: first?.vigenciadesde ?? null,
      source: 'datos-gov-co',
    };
  }

  warnings.push(`No se pudo obtener la TRM de Colombia (${fallback.error ?? 'respuesta inválida'}).`);
  return null;
}

async function fetchBcv(warnings: string[]): Promise<RateEntry | null> {
  const result = await fetchJsonWithTimeout<{ promedio?: number; fechaActualizacion?: string }>(
    'https://ve.dolarapi.com/v1/dolares/oficial',
    { headers: { Accept: 'application/json' } },
  );
  if (result.data && isPositiveFinite(result.data.promedio)) {
    return {
      value: result.data.promedio,
      date: result.data.fechaActualizacion ?? null,
      source: 'dolarapi-ve',
    };
  }

  warnings.push(`No se pudo obtener el BCV oficial (${result.error ?? 'respuesta inválida'}).`);
  return null;
}

async function fetchBinanceSide(
  fiat: 'VES' | 'COP',
  tradeType: 'BUY' | 'SELL',
): Promise<{
  price: number | null;
  sampleSize: number;
  status: number;
  error?: string;
}> {
  const payload = {
    asset: 'USDT',
    fiat,
    tradeType,
    page: 1,
    rows: 15,
    publisherType: 'merchant',
    payTypes: fiat === 'VES' ? ['PagoMovil', 'Banesco'] : [],
    transAmount: fiat === 'VES' ? '50000' : '400000',
  };

  const res = await fetchJsonWithTimeout<BinanceResponse>(BINANCE_P2P_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': BROWSER_USER_AGENT,
    },
    body: JSON.stringify(payload),
  });

  if (!res.data?.data || !Array.isArray(res.data.data)) {
    return {
      price: null,
      sampleSize: 0,
      status: res.status,
      error: res.error ?? 'Empty Binance data',
    };
  }

  const prices = res.data.data
    .filter(
      (item) =>
        item.privilegeType == null &&
        item.adv?.privilegeDesc == null &&
        item.advertiser?.userType === 'merchant',
    )
    .map((item) => Number(item.adv?.price))
    .filter(isPositiveFinite)
    .slice(0, 5);

  if (prices.length === 0) {
    return {
      price: null,
      sampleSize: 0,
      status: res.status,
      error: 'Sin anuncios verificados no promocionados',
    };
  }

  return {
    price: median(prices),
    sampleSize: prices.length,
    status: res.status,
  };
}

async function fetchP2PPair(
  fiat: 'VES' | 'COP',
  warnings: string[],
): Promise<P2PPairRate | null> {
  const [buyRes, sellRes] = await Promise.all([
    fetchBinanceSide(fiat, 'BUY'),
    fetchBinanceSide(fiat, 'SELL'),
  ]);

  if (isPositiveFinite(buyRes.price) && isPositiveFinite(sellRes.price)) {
    let buy = buyRes.price;
    let sell = sellRes.price;
    if (buy < sell) {
      warnings.push(
        `Binance P2P USDT/${fiat} devolvió BUY < SELL (${buy} < ${sell}); se corrigió el orden.`,
      );
      [buy, sell] = [sell, buy];
    }
    return {
      buy,
      sell,
      source: 'binance-p2p',
      buySampleSize: buyRes.sampleSize,
      sellSampleSize: sellRes.sampleSize,
      updatedAt: new Date().toISOString(),
    };
  }

  const diagnostic: P2PDiagnostic = {
    buyStatus: buyRes.status,
    sellStatus: sellRes.status,
    buyError: buyRes.error,
    sellError: sellRes.error,
  };

  warnings.push(
    `Binance P2P USDT/${fiat} directo no disponible (BUY: ${buyRes.status || 'ERR'}, SELL: ${sellRes.status || 'ERR'}). Usando respaldo CriptoYa.`,
  );

  const criptoYaUrl = `https://criptoya.com/api/binancep2p/USDT/${fiat}/1`;
  const cyRes = await fetchJsonWithTimeout<CriptoYaResponse>(criptoYaUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': BROWSER_USER_AGENT,
    },
  });

  const rawAsk = cyRes.data?.totalAsk ?? cyRes.data?.ask;
  const rawBid = cyRes.data?.totalBid ?? cyRes.data?.bid;
  if (isPositiveFinite(rawAsk) && isPositiveFinite(rawBid)) {
    const buy = Math.max(rawAsk, rawBid);
    const sell = Math.min(rawAsk, rawBid);
    const updatedAt = isPositiveFinite(cyRes.data?.time)
      ? new Date(cyRes.data.time * 1000).toISOString()
      : new Date().toISOString();
    return {
      buy,
      sell,
      source: 'criptoya-fallback',
      buySampleSize: 1,
      sellSampleSize: 1,
      updatedAt,
      diagnostic,
    };
  }

  diagnostic.fallbackStatus = cyRes.status;
  diagnostic.fallbackError = cyRes.error;

  if (fiat === 'VES') {
    const paraleloRes = await fetchJsonWithTimeout<{
      promedio?: number;
      fechaActualizacion?: string;
    }>('https://ve.dolarapi.com/v1/dolares/paralelo', {
      headers: { Accept: 'application/json' },
    });
    if (paraleloRes.data && isPositiveFinite(paraleloRes.data.promedio)) {
      warnings.push(
        `CriptoYa USDT/VES también falló (${cyRes.error ?? 'sin datos'}). Usando referencia única paralelo DolarApi.`,
      );
      const val = paraleloRes.data.promedio;
      return {
        buy: val,
        sell: val,
        source: 'dolarapi-paralelo-fallback',
        buySampleSize: 1,
        sellSampleSize: 1,
        updatedAt: paraleloRes.data.fechaActualizacion ?? new Date().toISOString(),
        diagnostic,
      };
    }
  }

  warnings.push(
    `No se pudo obtener USDT/${fiat} de Binance ni de fuentes de respaldo (${cyRes.error ?? 'sin datos'}).`,
  );
  return null;
}

function apiJson(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function handleRatesRequest(request: Request, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const forceRefresh = url.searchParams.get('force') === '1';
  const cache = caches.default;
  const cacheKey = new Request(new URL('/api/rates', request.url).toString(), { method: 'GET' });

  if (!forceRefresh) {
    const cachedRes = await cache.match(cacheKey);
    if (cachedRes) {
      const cachedData = (await cachedRes.json()) as RatesPayload;
      const hitPayload: RatesPayload = { ...cachedData, cached: true };
      return apiJson(hitPayload, 200, {
        'X-Cache': 'HIT',
        'Cache-Control': `public, max-age=${cachedData.cacheTtlSeconds || FULL_CACHE_TTL_SECONDS}`,
      });
    }
  }

  const warnings: string[] = [];
  const [trmSettled, bcvSettled, vesSettled, copSettled] = await Promise.allSettled([
    fetchTrm(warnings),
    fetchBcv(warnings),
    fetchP2PPair('VES', warnings),
    fetchP2PPair('COP', warnings),
  ]);

  const trm = trmSettled.status === 'fulfilled' ? trmSettled.value : null;
  const bcv = bcvSettled.status === 'fulfilled' ? bcvSettled.value : null;
  const binanceVes = vesSettled.status === 'fulfilled' ? vesSettled.value : null;
  const binanceCop = copSettled.status === 'fulfilled' ? copSettled.value : null;

  const hasAnyRate = Boolean(trm || bcv || binanceVes || binanceCop);
  const isComplete = Boolean(trm && bcv && binanceVes && binanceCop);
  const ttl = isComplete ? FULL_CACHE_TTL_SECONDS : DEGRADED_CACHE_TTL_SECONDS;

  const payload: RatesPayload = {
    fetchedAt: new Date().toISOString(),
    cached: false,
    cacheTtlSeconds: ttl,
    trm,
    bcv,
    binanceVes,
    binanceCop,
    warnings,
  };

  if (hasAnyRate) {
    const responseToCache = apiJson(payload, 200, {
      'X-Cache': 'MISS',
      'Cache-Control': `public, max-age=${ttl}`,
    });
    ctx.waitUntil(cache.put(cacheKey, responseToCache.clone()));
    return responseToCache;
  }

  return apiJson(payload, 502, { 'X-Cache': 'BYPASS' });
}

function validateNewItem(raw: unknown): Omit<HistoryItemBase, 'id' | 'createdAt' | 'editedAt'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.flow !== 'cop-to-usdt' && obj.flow !== 'usdt-to-usd') return null;
  if (typeof obj.headline !== 'string' || typeof obj.subline !== 'string') return null;
  if (typeof obj.profitUsd !== 'number' || !Number.isFinite(obj.profitUsd)) return null;
  if (typeof obj.profitPercent !== 'number' || !Number.isFinite(obj.profitPercent)) return null;

  return {
    flow: obj.flow,
    note: typeof obj.note === 'string' ? obj.note.slice(0, 200) : '',
    headline: obj.headline.slice(0, 200),
    subline: obj.subline.slice(0, 300),
    profitUsd: obj.profitUsd,
    profitCop: typeof obj.profitCop === 'number' && Number.isFinite(obj.profitCop) ? obj.profitCop : null,
    profitPercent: obj.profitPercent,
    verdict: obj.verdict === 'profit' || obj.verdict === 'loss' ? obj.verdict : 'breakeven',
    copAmount: typeof obj.copAmount === 'number' && Number.isFinite(obj.copAmount) ? obj.copAmount : undefined,
    vesAmount: typeof obj.vesAmount === 'number' && Number.isFinite(obj.vesAmount) ? obj.vesAmount : undefined,
    usdtAmount: typeof obj.usdtAmount === 'number' && Number.isFinite(obj.usdtAmount) ? obj.usdtAmount : undefined,
    usdCashAmount:
      typeof obj.usdCashAmount === 'number' && Number.isFinite(obj.usdCashAmount) ? obj.usdCashAmount : undefined,
    streetRate: typeof obj.streetRate === 'number' && Number.isFinite(obj.streetRate) ? obj.streetRate : undefined,
    deliveryRate:
      typeof obj.deliveryRate === 'number' && Number.isFinite(obj.deliveryRate) ? obj.deliveryRate : undefined,
    refRate: typeof obj.refRate === 'number' && Number.isFinite(obj.refRate) ? obj.refRate : undefined,
    refLabel: typeof obj.refLabel === 'string' ? obj.refLabel.slice(0, 80) : undefined,
    binanceRate: typeof obj.binanceRate === 'number' && Number.isFinite(obj.binanceRate) ? obj.binanceRate : undefined,
  };
}

function validateSettings(raw: unknown): Omit<UserSettingsRecord, 'updatedAt'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const street = obj.streetCopPerVes;
  if (typeof street !== 'number' || !Number.isFinite(street) || street <= 0) return null;

  const p2p = obj.p2pFee as Record<string, unknown> | undefined;
  const bank = obj.bankFee as Record<string, unknown> | undefined;
  if (!p2p || typeof p2p !== 'object' || !bank || typeof bank !== 'object') return null;

  const mode = p2p.mode === 'fixed' || p2p.mode === 'none' || p2p.mode === 'percent' ? p2p.mode : 'fixed';
  const fixedUsdt = typeof p2p.fixedUsdt === 'number' && Number.isFinite(p2p.fixedUsdt) && p2p.fixedUsdt >= 0 ? p2p.fixedUsdt : 0.6;
  const percent = typeof p2p.percent === 'number' && Number.isFinite(p2p.percent) && p2p.percent >= 0 ? Math.min(p2p.percent, 50) : 0.2;
  const bankEnabled = Boolean(bank.enabled);
  const bankPercent = typeof bank.percent === 'number' && Number.isFinite(bank.percent) && bank.percent >= 0 ? Math.min(bank.percent, 10) : 0.3;

  return {
    streetCopPerVes: street,
    p2pFee: { mode, fixedUsdt, percent },
    bankFee: { enabled: bankEnabled, percent: bankPercent },
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);

      if (url.pathname === '/api/logout') {
        return Response.redirect(new URL('/cdn-cgi/access/logout', request.url).toString(), 302);
      }

      if (!url.pathname.startsWith('/api/')) {
        return apiJson({ error: 'Not found' }, 404);
      }

      // Every /api/* route strictly verifies Cloudflare Access JWT and allowed email
      const auth = await requireAuthorizedUser(request, env, ctx);
      if (!auth.ok) {
        return apiJson({ error: auth.error }, auth.status);
      }
      const ownerEmail = auth.email;

      if (url.pathname === '/api/me' && request.method === 'GET') {
        return apiJson({ email: ownerEmail, cloudSync: true });
      }

      if (url.pathname === '/api/rates') {
        if (request.method !== 'GET') {
          return apiJson({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
        }
        return await handleRatesRequest(request, ctx);
      }

      if (url.pathname === '/api/settings') {
        if (request.method === 'GET') {
          const settings = await getSettings(env.DB, ownerEmail);
          return apiJson({ settings });
        }
        if (request.method === 'PUT') {
          const body = await request.json();
          const parsed = validateSettings(body);
          if (!parsed) {
            return apiJson({ error: 'Configuración inválida' }, 400);
          }
          const saved = await saveSettings(env.DB, ownerEmail, parsed);
          return apiJson({ settings: saved });
        }
        return apiJson({ error: 'Method not allowed' }, 405, { Allow: 'GET, PUT' });
      }

      if (url.pathname === '/api/history/import' && request.method === 'POST') {
        const body = (await request.json()) as { items?: unknown };
        const list = Array.isArray(body?.items) ? (body.items as HistoryItemRecord[]) : [];
        const result = await importOperations(env.DB, ownerEmail, list);
        return apiJson(result);
      }

      if (url.pathname === '/api/history') {
        if (request.method === 'GET') {
          const items = await listOperations(env.DB, ownerEmail);
          return apiJson({ items });
        }
        if (request.method === 'POST') {
          const body = (await request.json()) as Record<string, unknown>;
          const parsed = validateNewItem(body);
          if (!parsed) {
            return apiJson({ error: 'Datos de operación inválidos' }, 400);
          }
          const id =
            typeof body.id === 'string' && body.id.trim().length > 0 && body.id.length <= 80
              ? body.id.trim()
              : crypto.randomUUID();
          const createdAt =
            typeof body.createdAt === 'string' && !Number.isNaN(new Date(body.createdAt).getTime())
              ? body.createdAt
              : new Date().toISOString();
          const item = await insertOperation(env.DB, ownerEmail, {
            ...parsed,
            id,
            createdAt,
          });
          return apiJson({ item }, 201);
        }
        if (request.method === 'DELETE') {
          await clearOperations(env.DB, ownerEmail);
          return apiJson({ ok: true });
        }
        return apiJson({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST, DELETE' });
      }

      const revertMatch = /^\/api\/history\/([^/]+)\/revert$/.exec(url.pathname);
      if (revertMatch && request.method === 'POST') {
        const id = decodeURIComponent(revertMatch[1]);
        const reverted = await revertOperation(env.DB, ownerEmail, id);
        if (!reverted) {
          return apiJson({ error: 'No hay versión anterior para revertir' }, 404);
        }
        return apiJson({ item: reverted });
      }

      const itemMatch = /^\/api\/history\/([^/]+)$/.exec(url.pathname);
      if (itemMatch) {
        const id = decodeURIComponent(itemMatch[1]);
        if (request.method === 'PUT') {
          const body = await request.json();
          const parsed = validateNewItem(body);
          if (!parsed) {
            return apiJson({ error: 'Datos de operación inválidos' }, 400);
          }
          const updated = await updateOperation(env.DB, ownerEmail, id, parsed);
          if (!updated) {
            return apiJson({ error: 'Operación no encontrada' }, 404);
          }
          return apiJson({ item: updated });
        }
        if (request.method === 'DELETE') {
          await deleteOperation(env.DB, ownerEmail, id);
          return apiJson({ ok: true });
        }
        return apiJson({ error: 'Method not allowed' }, 405, { Allow: 'PUT, DELETE' });
      }

      return apiJson({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          message: err instanceof Error ? err.message : 'Unknown error',
          path: new URL(request.url).pathname,
        }),
      );
      return apiJson({ error: 'Internal server error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
