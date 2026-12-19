import crypto from 'node:crypto';
import {
  TOKEN_TTL_SECONDS,
  clientIp,
  fail,
  isValidTarget,
  noStore,
  sendJson,
  sha256Hex,
  signToken,
  timingSafeEqualHex,
} from '../_lib/yc-gtm.js';

const MAX_BODY_BYTES = 4 * 1024;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

/** @type {Map<string, { count: number, resetAt: number }>} */
const attempts = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  if (attempts.size > 5000) {
    for (const [key, entry] of attempts) if (now >= entry.resetAt) attempts.delete(key);
  }
  const entry = attempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { limited: false, retryAfter: 0 };
  }
  entry.count += 1;
  return {
    limited: entry.count > RATE_LIMIT_MAX,
    retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

function parseBody(req) {
  if (typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
    const raw = String(req.body);
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return Promise.reject(new Error('body_too_large'));
    try { return Promise.resolve(JSON.parse(raw || '{}')); } catch { return Promise.resolve({}); }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('body_too_large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'method_not_allowed', 'POST only.');
  }

  const expectedHash = String(process.env.YC_GTM_BUNDLE_PASSWORD_SHA256 || '').trim();
  const secret = String(process.env.YC_GTM_SIGNING_SECRET || '').trim();
  if (!/^[0-9a-f]{64}$/i.test(expectedHash) || secret.length < 32) {
    return fail(res, 503, 'not_configured', 'The bundle unlock service is not configured yet.');
  }

  const limit = checkRateLimit(clientIp(req));
  if (limit.limited) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return fail(res, 429, 'rate_limited', 'Too many attempts. Try again later.');
  }

  let body;
  try {
    body = await parseBody(req);
  } catch {
    return fail(res, 413, 'body_too_large', 'Request body too large.');
  }

  const password = typeof body?.password === 'string' ? body.password.trim() : '';
  const target = typeof body?.target === 'string' && body.target ? body.target.trim() : 'all';
  if (!isValidTarget(target)) {
    return fail(res, 400, 'invalid_target', 'Unknown install target.');
  }
  if (!password || password.length > 256) {
    // Burn a hash so timing stays similar to a real comparison.
    crypto.createHash('sha256').update('empty').digest();
    return fail(res, 401, 'unauthorized', 'Incorrect passphrase.');
  }

  if (!timingSafeEqualHex(sha256Hex(password), expectedHash)) {
    return fail(res, 401, 'unauthorized', 'Incorrect passphrase.');
  }

  const { token, exp } = signToken(target, secret);
  const installCommand = 'curl -fsSL -H "Authorization: Bearer ' + token + '" https://superada.ai/api/yc-gtm/install/' + target + ' | sh';
  return sendJson(res, 200, {
    ok: true,
    token,
    target,
    expiresAt: new Date(exp * 1000).toISOString(),
    expiresInSeconds: TOKEN_TTL_SECONDS,
    installCommand,
  });
}
