// Shared helpers for the password-gated YC Go-To-Market Skills Bundle.
// Files under api/_lib are not exposed as routes by Vercel.
import crypto from 'node:crypto';

export const BUNDLE_SLUGS = [
  'yc-ambition-raiser',
  'yc-cold-emails',
  'yc-conferences',
  'yc-find-sales-leads',
  'yc-launch-plan',
  'yc-metrics-benchmarks',
  'yc-pivoting',
  'yc-pricing-advice',
  'yc-sales-advice',
  'yc-set-my-metrics',
  'yc-talk-to-users',
];

export const TOKEN_TTL_SECONDS = 15 * 60;
const PRIVATE_REPO = 'h-mascot/yc-gtm-skills-bundle';
const PRIVATE_REF = 'main';

export function isValidTarget(target) {
  return target === 'all' || BUNDLE_SLUGS.includes(target);
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

export function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a.toLowerCase(), 'utf8');
  const right = Buffer.from(b.toLowerCase(), 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function signToken(target, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const payload = { t: target, exp: nowSeconds + TOKEN_TTL_SECONDS, n: crypto.randomBytes(8).toString('hex') };
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return { token: body + '.' + sig, exp: payload.exp };
}

export function verifyToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = crypto.createHmac('sha256', secret).update(parts[0]).digest();
  let given;
  try { given = Buffer.from(parts[1], 'base64url'); } catch { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return null; }
  if (!payload || typeof payload.exp !== 'number' || payload.exp <= nowSeconds) return null;
  if (!isValidTarget(payload.t)) return null;
  return payload;
}

export function githubToken() {
  return process.env.YC_GTM_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '';
}

export async function fetchSkillFile(slug, token) {
  const url = 'https://api.github.com/repos/' + PRIVATE_REPO + '/contents/skills/' + encodeURIComponent(slug) + '/SKILL.md?ref=' + PRIVATE_REF;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github.raw',
      Authorization: 'Bearer ' + token,
      'User-Agent': 'superada-yc-gtm-bundle',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error('upstream_' + response.status);
  return Buffer.from(await response.arrayBuffer());
}

export function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim();
  if (Array.isArray(forwarded) && forwarded.length) return String(forwarded[0]).trim();
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.length) return realIp.trim();
  return req.socket?.remoteAddress || 'unknown';
}

export function noStore(res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
}

export function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body, null, 2));
}

export function fail(res, status, code, message) {
  return sendJson(res, status, { ok: false, error: { code, message } });
}
