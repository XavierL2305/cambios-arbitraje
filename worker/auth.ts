interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface JwtPayload {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  email?: string;
  sub?: string;
}

interface JwkWithKid extends JsonWebKey {
  kid?: string;
}

interface JwksResponse {
  keys?: JwkWithKid[];
}

export type AuthResult =
  | { ok: true; email: string }
  | { ok: false; status: 401 | 403; error: string };

export interface VerifyAccessJwtOptions {
  teamDomain: string;
  expectedAud: string;
  allowedEmail: string;
  nowSeconds?: number;
  fetchJwks?: (bypassCache: boolean) => Promise<JwkWithKid[]>;
}

const CLOCK_SKEW_SECONDS = 30;
const JWKS_CACHE_TTL_SECONDS = 3600;

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJsonPart<T>(part: string): T | null {
  try {
    const bytes = base64UrlToBytes(part);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function fetchJwksWithCache(
  certsUrl: string,
  ctx: ExecutionContext,
  bypassCache: boolean,
): Promise<JwkWithKid[]> {
  const cache = caches.default;
  const cacheKey = new Request(certsUrl, { method: 'GET' });

  if (!bypassCache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const parsed = (await cached.json()) as JwksResponse;
      if (Array.isArray(parsed.keys)) {
        return parsed.keys;
      }
    }
  }

  const res = await fetch(certsUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`JWKS HTTP ${res.status}`);
  }

  const parsed = (await res.json()) as JwksResponse;
  const keys = Array.isArray(parsed.keys) ? parsed.keys : [];
  if (keys.length > 0) {
    const toCache = new Response(JSON.stringify({ keys }), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${JWKS_CACHE_TTL_SECONDS}`,
      },
    });
    ctx.waitUntil(cache.put(cacheKey, toCache));
  }

  return keys;
}

export async function verifyAccessJwt(
  token: string,
  options: VerifyAccessJwtOptions,
): Promise<AuthResult> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, status: 401, error: 'Missing Access token' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed Access token' };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJsonPart<JwtHeader>(headerB64);
  const payload = decodeJsonPart<JwtPayload>(payloadB64);
  if (!header || !payload) {
    return { ok: false, status: 401, error: 'Invalid token encoding' };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return { ok: false, status: 401, error: 'Unsupported token header' };
  }

  const cleanDomain = options.teamDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const expectedIssuer = `https://${cleanDomain}`;
  if (payload.iss !== expectedIssuer) {
    return { ok: false, status: 401, error: 'Invalid token issuer' };
  }

  const audMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(options.expectedAud)
    : payload.aud === options.expectedAud;
  if (!audMatches) {
    return { ok: false, status: 401, error: 'Invalid token audience' };
  }

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return { ok: false, status: 401, error: 'Missing token expiration' };
  }
  if (payload.exp + CLOCK_SKEW_SECONDS <= now) {
    return { ok: false, status: 401, error: 'Token expired' };
  }
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf)) {
      return { ok: false, status: 401, error: 'Invalid token nbf' };
    }
    if (payload.nbf - CLOCK_SKEW_SECONDS > now) {
      return { ok: false, status: 401, error: 'Token not yet valid' };
    }
  }

  const fetchJwks = options.fetchJwks;
  if (!fetchJwks) {
    return { ok: false, status: 401, error: 'JWKS fetcher not configured' };
  }

  let keys: JwkWithKid[];
  try {
    keys = await fetchJwks(false);
  } catch {
    return { ok: false, status: 401, error: 'Unable to verify Access keys' };
  }

  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    try {
      keys = await fetchJwks(true);
      matchingKey = keys.find((k) => k.kid === header.kid);
    } catch {
      return { ok: false, status: 401, error: 'Unable to refresh Access keys' };
    }
  }

  if (!matchingKey) {
    return { ok: false, status: 401, error: 'Signing key not found' };
  }

  let signatureValid = false;
  try {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      matchingKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const sigBytes = base64UrlToBytes(signatureB64);
    const signedBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes,
      signedBytes,
    );
  } catch {
    return { ok: false, status: 401, error: 'Token signature error' };
  }

  if (!signatureValid) {
    return { ok: false, status: 401, error: 'Invalid token signature' };
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const allowed = options.allowedEmail.trim().toLowerCase();
  if (!email || email !== allowed) {
    return { ok: false, status: 403, error: 'Correo no autorizado' };
  }

  return { ok: true, email };
}

export async function requireAuthorizedUser(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<AuthResult> {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) {
    return { ok: false, status: 401, error: 'Autenticación requerida' };
  }

  const teamDomain = env.ACCESS_TEAM_DOMAIN;
  const expectedAud = env.ACCESS_AUD;
  const allowedEmail = env.ALLOWED_EMAIL;

  if (!teamDomain || !expectedAud || !allowedEmail) {
    return { ok: false, status: 401, error: 'Acceso no configurado en servidor' };
  }

  const cleanDomain = teamDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const certsUrl = `https://${cleanDomain}/cdn-cgi/access/certs`;

  return verifyAccessJwt(token, {
    teamDomain: cleanDomain,
    expectedAud,
    allowedEmail,
    fetchJwks: (bypassCache) => fetchJwksWithCache(certsUrl, ctx, bypassCache),
  });
}
