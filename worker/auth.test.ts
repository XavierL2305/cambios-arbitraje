import { beforeAll, describe, expect, it } from 'vitest';
import { verifyAccessJwt } from './auth';

const TEAM_DOMAIN = 'example.cloudflareaccess.com';
const EXPECTED_AUD = 'test-aud-123';
const ALLOWED_EMAIL = 'owner@example.com';
const KID = 'key-1';

let privateKey: CryptoKey;
let publicJwk: JsonWebKey & { kid?: string };

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signJwt(
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'RS256', kid: KID, typ: 'JWT' },
): Promise<string> {
  const h = toBase64Url(JSON.stringify(header));
  const p = toBase64Url(JSON.stringify(payload));
  const signingInput = new TextEncoder().encode(`${h}.${p}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signingInput),
  );
  return `${h}.${p}.${toBase64Url(sig)}`;
}

beforeAll(async () => {
  const keyPair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  privateKey = keyPair.privateKey;
  const exported = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  publicJwk = { ...exported, kid: KID };
});

describe('verifyAccessJwt', () => {
  const now = 1_800_000_000;

  it('accepts a valid JWT signed for the allowed email (case-insensitive)', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: [EXPECTED_AUD],
      exp: now + 3600,
      email: 'Owner@example.com',
    });

    const result = await verifyAccessJwt(token, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async () => [publicJwk],
    });

    expect(result).toEqual({ ok: true, email: 'owner@example.com' });
  });

  it('rejects a validly signed JWT for an unauthorized email with 403', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: EXPECTED_AUD,
      exp: now + 3600,
      email: 'intruso@gmail.com',
    });

    const result = await verifyAccessJwt(token, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async () => [publicJwk],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
  });

  it('rejects wrong audience with 401', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: 'other-aud',
      exp: now + 3600,
      email: ALLOWED_EMAIL,
    });

    const result = await verifyAccessJwt(token, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async () => [publicJwk],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it('rejects expired token with 401', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: EXPECTED_AUD,
      exp: now - 60,
      email: ALLOWED_EMAIL,
    });

    const result = await verifyAccessJwt(token, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async () => [publicJwk],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it('rejects tampered payload/signature with 401', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: EXPECTED_AUD,
      exp: now + 3600,
      email: 'intruso@gmail.com',
    });
    const [h, , sig] = token.split('.');
    const forgedPayload = toBase64Url(
      JSON.stringify({
        iss: `https://${TEAM_DOMAIN}`,
        aud: EXPECTED_AUD,
        exp: now + 3600,
        email: ALLOWED_EMAIL,
      }),
    );

    const result = await verifyAccessJwt(`${h}.${forgedPayload}.${sig}`, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async () => [publicJwk],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it('retries uncached JWKS once on key rotation', async () => {
    const token = await signJwt({
      iss: `https://${TEAM_DOMAIN}`,
      aud: EXPECTED_AUD,
      exp: now + 3600,
      email: ALLOWED_EMAIL,
    });
    const calls: boolean[] = [];

    const result = await verifyAccessJwt(token, {
      teamDomain: TEAM_DOMAIN,
      expectedAud: EXPECTED_AUD,
      allowedEmail: ALLOWED_EMAIL,
      nowSeconds: now,
      fetchJwks: async (bypassCache) => {
        calls.push(bypassCache);
        return bypassCache ? [publicJwk] : [];
      },
    });

    expect(result).toEqual({ ok: true, email: ALLOWED_EMAIL });
    expect(calls).toEqual([false, true]);
  });
});
