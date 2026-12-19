import {
  BUNDLE_SLUGS,
  fail,
  fetchSkillFile,
  githubToken,
  isValidTarget,
  noStore,
  verifyToken,
} from '../../_lib/yc-gtm.js';

function requestTarget(req) {
  const fromQuery = req.query?.target;
  if (typeof fromQuery === 'string' && fromQuery) return fromQuery;
  if (Array.isArray(fromQuery) && fromQuery.length) return String(fromQuery[0]);
  try {
    const url = new URL(req.url || '', 'https://superada.ai');
    const q = url.searchParams.get('target');
    if (q) return q;
    const match = url.pathname.match(/\/api\/yc-gtm\/install\/([^/]+)\/?$/);
    if (match) return decodeURIComponent(match[1]);
  } catch {}
  return '';
}

function bearer(req) {
  const header = req.headers['authorization'] || req.headers['Authorization'];
  if (typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : '';
}

function shellQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

export function buildInstaller(files) {
  const lines = [
    '#!/usr/bin/env sh',
    '# YC Go-To-Market Skills Bundle installer (password-gated, generated per request).',
    'set -eu',
    '',
    'DEST="\${SKILLS_DIR:-'
      + '\${INSTALL_DIR:-'
      + '\${AGENT_SKILLS_DIR:-$HOME/.cursor/skills}}}"',
    'mkdir -p "$DEST"',
    '',
    'decode() {',
    '  if printf "" | base64 -d >/dev/null 2>&1; then base64 -d; else base64 -D; fi',
    '}',
    '',
  ];
  for (const file of files) {
    const b64 = file.content.toString('base64');
    const chunks = b64.match(/.{1,76}/g) || [];
    lines.push('mkdir -p "$DEST"/' + shellQuote(file.slug));
    lines.push('decode > "$DEST"/' + shellQuote(file.slug) + "/SKILL.md <<'YC_GTM_B64'");
    lines.push(...chunks);
    lines.push('YC_GTM_B64');
    lines.push('printf "Installed %s\\n" "$DEST"/' + shellQuote(file.slug) + '/SKILL.md');
    lines.push('');
  }
  lines.push('printf "Done: ' + files.length + ' skill(s) installed into %s\\n" "$DEST"');
  lines.push('');
  return lines.join('\n');
}

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return fail(res, 405, 'method_not_allowed', 'GET only.');
  }

  const secret = String(process.env.YC_GTM_SIGNING_SECRET || '').trim();
  const ghToken = githubToken();
  if (secret.length < 32 || !ghToken) {
    return fail(res, 503, 'not_configured', 'The bundle install service is not configured yet.');
  }

  const target = requestTarget(req).trim();
  if (!isValidTarget(target)) {
    return fail(res, 404, 'unknown_target', 'Unknown install target.');
  }

  const payload = verifyToken(bearer(req), secret);
  if (!payload) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="yc-gtm-skills-bundle"');
    return fail(res, 401, 'unauthorized', 'A valid, unexpired unlock token is required.');
  }
  if (payload.t !== target && payload.t !== 'all') {
    return fail(res, 403, 'target_mismatch', 'This unlock token does not cover that target.');
  }

  const slugs = target === 'all' ? BUNDLE_SLUGS : [target];
  let files;
  try {
    files = await Promise.all(slugs.map(async (slug) => ({ slug, content: await fetchSkillFile(slug, ghToken) })));
  } catch {
    return fail(res, 502, 'bundle_unavailable', 'The bundle could not be read right now. Try again shortly.');
  }

  const script = buildInstaller(files);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="install-yc-gtm-' + target + '.sh"');
  if (req.method === 'HEAD') return res.end();
  return res.end(script);
}
