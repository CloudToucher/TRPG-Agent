// Headless screenshot tool for the Alabaster web client (no Vite, no approvals).
// Spins up a tiny static server over web-client/, opens a page in headless
// Chromium (SwiftShader WebGL), optionally clicks an fx-lab button, then grabs
// one or more frames so the AI assistant can inspect them with its image reader.
//
// Usage:
//   node scripts/shot.mjs [options]
//     --out <dir>          output directory            (default: style-lab-shots)
//     --name <base>        file name prefix            (default: shot)
//     --path <urlpath>     page to open                (default: /src/fx-lab.html)
//     --wait <ms>          settle time after load      (default: 3500)
//     --click <label>      fx-lab button data-label to trigger (repeatable)
//     --frames <list>      ms offsets after click to capture, e.g. 150,500,1200 (default: 600)
//     --size <WxH>         viewport                    (default: 1500x920)
//     --scale <n>          deviceScaleFactor           (default: 1)
//     --target <unitId>    fx-lab: select this unit before clicking (hero/boss/...)
//     --eval <js>          run JS in page before capture (repeatable)
//     --clip <x,y,w,h>     crop region (CSS px)
//     --all                fx-lab: capture every button once (uses --frames)
//
// Examples:
//   node scripts/shot.mjs --click "雷链 thunder-chain" --frames 120,400,900
//   node scripts/shot.mjs --path / --wait 5000 --name battle
//   node scripts/shot.mjs --all --frames 500 --out style-lab-shots/sweep

import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Sandbox fix: extra shared libs fetched by scripts/setup-headless.sh.
const LIBDIR = path.join(process.env.ALABASTER_LIBDIR || path.join(os.homedir(), '.cache', 'alabaster-libs'), 'usr/lib/x86_64-linux-gnu');
const launchEnv = existsSync(LIBDIR) ? { ...process.env, LD_LIBRARY_PATH: [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') } : process.env;
const args = process.argv.slice(2);
const opt = { out: 'style-lab-shots', name: 'shot', path: '/src/fx-lab.html', wait: 3500, click: [], frames: '600', size: '1500x920', scale: 1, target: '', eval: [], clip: '', all: false };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith('--')) continue;
  const k = a.slice(2);
  if (k === 'all') { opt.all = true; continue; }
  const v = args[++i];
  if (Array.isArray(opt[k])) opt[k].push(v); else opt[k] = v;
}
const outDir = path.resolve(ROOT, opt.out);
await mkdir(outDir, { recursive: true });
const [W, H] = opt.size.split('x').map(Number);
const frames = String(opt.frames).split(',').map(Number).filter(n => !Number.isNaN(n));
const clip = opt.clip ? (() => { const [x, y, width, height] = opt.clip.split(',').map(Number); return { x, y, width, height }; })() : undefined;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const data = await readFile(path.join(ROOT, p));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ headless: true, env: launchEnv, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(opt.scale) });
const logs = [];
page.on('console', m => { if (!/favicon/.test(m.text())) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));

const saved = [];
const snap = async (label) => {
  const file = path.join(outDir, `${opt.name}${label ? '_' + label : ''}.png`);
  await page.screenshot({ path: file, clip });
  saved.push(file);
};
const safe = s => s.replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');

try {
  await page.goto(`http://127.0.0.1:${port}${opt.path}`, { waitUntil: 'load' });
  await page.waitForTimeout(Number(opt.wait));
  for (const js of opt.eval) await page.evaluate(js);
  if (opt.target) await page.evaluate(id => { const f = window.__battlefield; if (!f) return; const e = f.units.get(id); if (e) { for (const [uid, u] of f.units) u.label.classList.toggle('selected', uid === id); document.getElementById('target').textContent = id; } }, opt.target);

  const labels = opt.all
    ? await page.$$eval('.fx-button', bs => bs.map(b => b.dataset.label))
    : opt.click;

  if (!labels.length) { await snap(''); }
  for (const label of labels) {
    const tag = labels.length > 1 || opt.all ? safe(label) : '';
    const btn = page.locator(`.fx-button[data-label="${label}"]`);
    if (!(await btn.count())) { logs.push(`MISSING BUTTON: ${label}`); continue; }
    await page.waitForFunction(() => !document.body.classList.contains('busy'), undefined, { timeout: 15000 }).catch(() => {});
    const t0 = Date.now();
    await btn.click({ force: true });
    let last = 0;
    for (const ms of frames) {
      const delay = ms - (Date.now() - t0);
      if (delay > 0) await page.waitForTimeout(delay);
      await snap(tag ? `${tag}_${ms}` : `${ms}`);
      last = ms;
    }
    if (opt.all) await page.waitForFunction(() => !document.body.classList.contains('busy'), undefined, { timeout: 15000 }).catch(() => {});
  }
} finally {
  console.log(saved.map(f => path.relative(ROOT, f)).join('\n'));
  if (logs.length) console.log('--- console ---\n' + logs.slice(0, 40).join('\n'));
  await browser.close();
  server.close();
}
