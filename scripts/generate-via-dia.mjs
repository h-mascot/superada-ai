#!/usr/bin/env node
/**
 * Generate 4x2 animated spritesheet PNGs via GPT-6.2 inside Dia browser
 * (single-target CDP WebSocket on 127.0.0.1:9333) and post-process them into
 * transparent animated WebP + static fallback + optional icon + QA sheet.
 *
 * Usage:
 *   node scripts/generate-via-dia.mjs \
 *     --manifest scripts/animated-assets-manifest.json \
 *     [--group site|resources_hubs|resources_items] \
 *     [--only slug1,slug2] \
 *     [--concurrency 2] \
 *     [--force]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CDP_BASE = process.env.DIA_CDP_URL || 'http://127.0.0.1:9333';
const RAW_DIR = '/tmp/superada-anim-raw';
const QA_DIR = '/tmp/superada-anim-qa';

const STYLE_BIBLE =
  'Tactile 3D studio craft miniature made of matte terracotta clay, glazed cream ceramic, ' +
  'brushed warm brass, oiled walnut wood, and thick cream archival paper. Warm cohesive palette: ' +
  '#fbf6ee cream, #c76a10 terracotta amber, #2b2118 espresso, sage moss, and muted slate blue. ' +
  'Single iconic physical object photographed from a slightly elevated 3/4 isometric studio angle, ' +
  'completely locked stationary camera and base position across all cells, centered with generous ~15% pure white margin inside each cell. ' +
  'Soft diffused daylight studio softbox lighting, crisp clean silhouette edges. ' +
  'Pure flat solid #FFFFFF studio white background ONLY — NO dividing grid lines, NO cell borders, NO floor, ' +
  'NO horizon line, NO cast shadow, NO drop shadow, NO pedestal, NO gradient, NO text, NO letters, NO numbers, NO watermarks.';

function parseArgs(argv) {
  const args = {
    manifest: 'scripts/animated-assets-manifest.json',
    group: null,
    only: null,
    concurrency: 2,
    force: false,
    fallback: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--group') args.group = argv[++i];
    else if (a === '--only') args.only = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--concurrency') args.concurrency = Math.max(1, Number(argv[++i]) || 2);
    else if (a === '--force') args.force = true;
    else if (a === '--no-fallback') args.fallback = false;
  }
  return args;
}

function isAnimatedWebp(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const st = fs.statSync(filePath);
  if (st.size < 200) return false;
  const buf = fs.readFileSync(filePath, { encoding: null }).subarray(0, 64);
  return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.includes(Buffer.from('ANIM'));
}

function outputsComplete(entry) {
  const outDir = path.join(REPO_ROOT, entry.out_dir);
  const slug = entry.output_slug || entry.slug;
  const anim = path.join(outDir, `${slug}.webp`);
  const stat = path.join(outDir, `${slug}-static.webp`);
  if (!isAnimatedWebp(anim) || !fs.existsSync(stat) || fs.statSync(stat).size === 0) return false;
  if (entry.also_icon) {
    const icon = path.join(outDir, `${slug}-icon.webp`);
    const iconStat = path.join(outDir, `${slug}-icon-static.webp`);
    if (!isAnimatedWebp(icon) || !fs.existsSync(iconStat) || fs.statSync(iconStat).size === 0) return false;
  }
  return true;
}

function buildPrompt(entry) {
  const extra = entry.extra ? ` ${entry.extra}` : '';
  return (
    `Wide horizontal 2:1 sprite sheet image containing exactly 8 equal rectangular cells arranged in 4 columns by 2 rows ` +
    `(left to right, top row then bottom row) showing a calm seamless 8-frame looping animation where frame 8 returns cleanly into frame 1. ` +
    `${STYLE_BIBLE} ` +
    `Subject: ${entry.subject} ` +
    `Looping motion across the 8 frames: ${entry.motion}${extra}`
  );
}

const openTabs = new Set();

async function closeTab(id) {
  openTabs.delete(id);
  try {
    await fetch(`${CDP_BASE}/json/close/${id}`);
  } catch {
    // ignore cleanup failures
  }
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    for (const id of [...openTabs]) await closeTab(id);
    process.exit(130);
  });
}

async function createCdpSession() {
  const res = await fetch(`${CDP_BASE}/json/new?about:blank`, { method: 'PUT' });
  if (!res.ok) throw new Error(`CDP new tab failed: HTTP ${res.status}`);
  const target = await res.json();
  openTabs.add(target.id);

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket open timeout')), 10000);
    ws.onopen = () => {
      clearTimeout(timer);
      resolve();
    };
    ws.onerror = (err) => {
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('WebSocket error'));
    };
  });

  let seq = 1;
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', onMsg);
        reject(new Error(`CDP timeout on ${method}`));
      }, 30000);
      const onMsg = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id === id) {
          clearTimeout(timer);
          ws.removeEventListener('message', onMsg);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evalVal = async (expression, awaitPromise = false) => {
    const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise, expression });
    return r.result?.value;
  };

  const clickPt = async (pt) => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
  };

  return { target, ws, send, evalVal, clickPt };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateRawPngViaDia(entry) {
  const { target, ws, send, evalVal, clickPt } = await createCdpSession();
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url: 'https://chatgpt.com/images' });

    // Wait up to 20s for composer or detect auth/challenge block
    let readyState = null;
    for (let i = 0; i < 20; i++) {
      await sleep(1000);
      readyState = await evalVal(`(() => {
        const txt = document.body?.innerText || '';
        const title = document.title || '';
        const hasBox = !!document.querySelector('[role="textbox"][contenteditable="true"], #prompt-textarea');
        const loggedOut = !hasBox && /log in|sign up|verify you are human|just a moment/i.test(title + ' ' + txt.slice(0, 400));
        return { hasBox, loggedOut, title, url: location.href };
      })()`);
      if (readyState?.hasBox) break;
      if (readyState?.loggedOut && i >= 4) {
        throw new Error(`DIA_AUTH_OR_CHALLENGE: ${JSON.stringify(readyState)}`);
      }
    }
    if (!readyState?.hasBox) {
      throw new Error(`Composer not ready on chatgpt.com/images: ${JSON.stringify(readyState)}`);
    }

    // Ensure model is NOT 6 Pro -> switch to GPT-6.2
    const modelLabel = await evalVal(`document.querySelector('button[aria-label="Select ChatGPT model"]')?.innerText || ''`);
    if (/pro/i.test(modelLabel)) {
      const modelPt = await evalVal(`(() => { const el = document.querySelector('button[aria-label="Select ChatGPT model"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
      if (modelPt) {
        await clickPt(modelPt);
        await sleep(550);
        const proItem = await evalVal(`(() => { const el = [...document.querySelectorAll('[role="menuitem"]')].find(e => /Pro/i.test(e.innerText || '')); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
        if (proItem) {
          await clickPt(proItem);
          await sleep(550);
          const g62 = await evalVal(`(() => { const el = [...document.querySelectorAll('[role="menuitemradio"], [role="menuitem"]')].find(e => (e.innerText || '').trim().startsWith('GPT-6.2')); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
          if (g62) {
            await clickPt(g62);
            await sleep(550);
          }
        }
      }
    }

    // Focus composer and insert prompt
    const boxPt = await evalVal(`(() => { const el = document.querySelector('[role="textbox"][contenteditable="true"], #prompt-textarea'); const b = el.getBoundingClientRect(); return { x: b.left + Math.min(80, b.width / 2), y: b.top + b.height / 2 }; })()`);
    await clickPt(boxPt);
    await sleep(250);
    await send('Input.insertText', { text: buildPrompt(entry) });
    await sleep(350);

    const sendPt = await evalVal(`(() => { const el = document.querySelector('button[data-testid="send-button"], button[aria-label*="Send"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    if (sendPt) await clickPt(sendPt);
    else {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    }

    // Poll up to 110s for generated 4x2 image
    let generated = null;
    for (let i = 0; i < 40; i++) {
      await sleep(3000);
      const st = await evalVal(`(() => {
        const stop = !!document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop"]');
        const imgs = [...document.querySelectorAll('main img')]
          .filter(img => img.naturalWidth >= 800 && img.naturalHeight >= 400)
          .map(img => ({ src: img.currentSrc || img.src, w: img.naturalWidth, h: img.naturalHeight }));
        const errTxt = (document.querySelector('main')?.innerText || '').slice(-500);
        const rateLimit = /limit reached|too many requests|try again later|unable to generate/i.test(errTxt);
        return { stop, imgs, rateLimit, errTxt };
      })()`);
      if (st?.imgs?.length > 0 && !st.stop) {
        generated = st.imgs[st.imgs.length - 1];
        break;
      }
      if (!st?.stop && st?.rateLimit) {
        throw new Error(`DIA_RATE_LIMIT: ${st.errTxt.slice(0, 220)}`);
      }
    }
    if (!generated) {
      throw new Error(`Dia generation timeout after 120s for ${entry.slug}`);
    }

    const dl = await evalVal(
      `(async () => {
        const res = await fetch(${JSON.stringify(generated.src)});
        if (!res.ok) throw new Error('fetch HTTP ' + res.status);
        const buf = new Uint8Array(await res.arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
        return { ct: res.headers.get('content-type') || '', size: buf.length, b64: btoa(bin) };
      })()`,
      true,
    );
    const rawPath = path.join(RAW_DIR, entry.group, `${entry.slug}.png`);
    fs.mkdirSync(path.dirname(rawPath), { recursive: true });
    fs.writeFileSync(rawPath, Buffer.from(dl.b64, 'base64'));
    return { rawPath, width: generated.w, height: generated.h, bytes: dl.size };
  } finally {
    try {
      ws.close();
    } catch {
      // ignore
    }
    await closeTab(target.id);
  }
}

function runPrepare(rawPath, entry) {
  const outSlug = entry.output_slug || entry.slug;
  const qaOut = path.join(QA_DIR, entry.group, `${outSlug}-qa.png`);
  const cmd = [
    path.join(REPO_ROOT, 'scripts', 'prepare-animated-asset.py'),
    rawPath,
    outSlug,
    '--out-dir',
    entry.out_dir,
    '--variant',
    entry.variant || 'card',
    '--grid',
    entry.grid || '4,2',
    '--align',
    entry.align || 'auto',
    '--min-lum',
    String(entry.min_lum ?? 244),
    '--max-chroma',
    String(entry.max_chroma ?? 8),
    '--duration-ms',
    String(entry.duration_ms ?? 220),
    '--quality',
    String(entry.quality ?? 80),
    '--qa-out',
    qaOut,
  ];
  if (entry.also_icon) cmd.push('--also-icon');
  if (entry.auto_holes !== false) cmd.push('--auto-holes');
  if (entry.max_kb) cmd.push('--max-kb', String(entry.max_kb));
  for (const [hx, hy] of entry.holes || []) cmd.push('--hole', `${hx},${hy}`);

  const res = spawnSync('python3', cmd, { cwd: REPO_ROOT, encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`prepare-animated-asset failed:\n${res.stderr}\n${res.stdout}`);
  }
  return res.stdout.trim();
}

function fallbackCodex(entry) {
  const res = spawnSync(
    'python3',
    [
      path.join(REPO_ROOT, 'scripts', 'generate-animated-asset.py'),
      '--group',
      entry.group,
      '--only',
      entry.slug,
      '--concurrency',
      '1',
    ],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  );
  if (res.status !== 0) {
    throw new Error(`Codex fallback failed:\n${res.stderr}\n${res.stdout}`);
  }
  return res.stdout.trim();
}

async function processOne(entry, opts) {
  const key = `${entry.group}/${entry.slug}`;
  if (!opts.force && outputsComplete(entry)) {
    return { key, status: 'skipped_existing' };
  }

  const rawPath = path.join(RAW_DIR, entry.group, `${entry.slug}.png`);
  if (!opts.force && fs.existsSync(rawPath) && fs.statSync(rawPath).size > 50000) {
    const msg = runPrepare(rawPath, entry);
    return { key, status: 'prepared_cached_raw', detail: msg };
  }

  const t0 = Date.now();
  try {
    const info = await generateRawPngViaDia(entry);
    const msg = runPrepare(info.rawPath, entry);
    return { key, status: 'ok_dia', secs: ((Date.now() - t0) / 1000).toFixed(1), detail: msg };
  } catch (err) {
    const msg = String(err?.message || err);
    if (opts.fallback && !/DIA_AUTH_OR_CHALLENGE/.test(msg)) {
      console.warn(`WARN ${key}: Dia error (${msg}), falling back to Codex CLI...`);
      const detail = fallbackCodex(entry);
      return { key, status: 'ok_codex_fallback', detail };
    }
    throw err;
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const manifestPath = path.isAbsolute(opts.manifest) ? opts.manifest : path.join(REPO_ROOT, opts.manifest);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const selected = manifest.filter((e) => {
    if ((e.mode || 'create') !== 'create') return false;
    if (opts.group && e.group !== opts.group) return false;
    if (opts.only && !opts.only.has(e.slug) && !opts.only.has(e.output_slug)) return false;
    return true;
  });

  if (selected.length === 0) {
    console.error('No create-mode manifest entries matched filters.');
    process.exit(1);
  }

  console.log(`Processing ${selected.length} Dia GPT-6.2 entries (concurrency=${opts.concurrency}, force=${opts.force})...`);
  let cursor = 0;
  const failures = [];

  async function worker() {
    while (cursor < selected.length) {
      const idx = cursor++;
      const entry = selected[idx];
      const key = `${entry.group}/${entry.slug}`;
      try {
        const res = await processOne(entry, opts);
        console.log(`PASS ${key}: ${res.status}${res.secs ? ` (${res.secs}s)` : ''} ${res.detail || ''}`);
      } catch (err) {
        failures.push({ key, err: String(err?.message || err) });
        console.error(`FAIL ${key}: ${String(err?.message || err)}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, selected.length) }, () => worker()));

  if (failures.length > 0) {
    console.error(`\n${failures.length}/${selected.length} failed.`);
    process.exit(1);
  }
  console.log(`\nCompleted ${selected.length}/${selected.length} entries successfully.`);
}

main();
