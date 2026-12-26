// Headless screenshots of the style-lab page (no Vite, no approvals needed).
// One-time per sandbox: bash scripts/setup-headless.sh   (installs Playwright's Chromium + libXdamage)
// Usage: node scripts/lab-shot.mjs <shots.json>
// Optional browser: LAB_BROWSER=<executable path>, or shots.json executablePath (e.g. installed Edge on Windows).
// shots.json: { "out": "<dir>", "size": "1500x1000", "scale": 1, "frames": 3,
//               "shots": [ { "name": "S2", "query": "only=S2&t=12&tags=0",
//                            "cams": [ { "name": "S2_lake", "az": 0.9, "el": 0.56, "zoom": 4.6, "tx": 2.4, "tz": 15.6, "ty": 0.4, "t": 20 } ] } ] }
// Each shot loads /src/style-lab.html?<query>, waits for a few rendered frames and saves <name>.png (the first card's .view only).
// Every entry in cams then moves the first view's camera (az / el / zoom, look-at point tx,ty,tz, frozen time t) and saves
// another png without reloading. The audit (triangles, style violations) and any console errors are printed at the end.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.env.LAB_ROOT || path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { chromium } = await import(pathToFileURL(path.join(ROOT, 'node_modules/playwright/index.mjs')).href);
const cfg = JSON.parse(await readFile(process.argv[2], 'utf8'));
const outDir = path.resolve(ROOT, cfg.out || 'style-lab-shots'); await mkdir(outDir, { recursive: true });
const [W, H] = (cfg.size || '1500x1000').split('x').map(Number);
const LIBDIR = path.join(process.env.ALABASTER_LIBDIR || path.join(os.homedir(), '.cache', 'alabaster-libs'), 'usr/lib/x86_64-linux-gnu');
const env = existsSync(LIBDIR) ? { ...process.env, LD_LIBRARY_PATH: [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') } : process.env;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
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

const browser = await chromium.launch({ headless: true, env, executablePath: cfg.executablePath || process.env.LAB_BROWSER || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(cfg.scale || 1) });
const logs = [];
page.on('console', m => { if (!/favicon/.test(m.text())) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '')));
page.on('requestfailed', r => logs.push('REQFAILED: ' + r.url()));

const waitFrames = async n => {
  const f0 = await page.evaluate(() => window.__lab?.frames ?? 0);
  await page.waitForFunction(([f, k]) => (window.__lab?.frames ?? 0) >= f + k, [f0, n], { timeout: 160000, polling: 100 });
};
const snap = async name => {
  const file = path.join(outDir, name + '.png');
  const view = page.locator('.card .view').first();
  if (await view.count()) await view.screenshot({ path: file }); else await page.screenshot({ path: file });
  console.log('saved ' + file);
};
try {
  for (const s of cfg.shots) {
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${port}/src/style-lab.html?${s.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__lab && (window.__lab.ready || document.querySelector('#fail')), undefined, { timeout: 160000 });
    const fail = await page.evaluate(() => document.querySelector('#fail')?.textContent || '');
    if (fail) { console.log('LOAD FAILED: ' + fail); continue; }
    await waitFrames(cfg.frames || 3);
    await snap(s.name);
    for (const c of s.cams || []) {
      await page.evaluate(c => { const v = window.__lab.views[0];
        if (c.az !== undefined) v.az = c.az; if (c.el !== undefined) v.elev = c.el; if (c.zoom !== undefined) v.zoom = c.zoom;
        if (c.tx !== undefined) v.target.x = c.tx; if (c.ty !== undefined) v.target.y = c.ty; if (c.tz !== undefined) v.target.z = c.tz;
        if (c.t !== undefined) window.__lab.time = c.t; }, c);
      await waitFrames(cfg.frames || 3);
      await snap(c.name);
    }
    const audit = await page.evaluate(() => { const a = window.__lab.audit(); return { cards: window.__lab.views.length, meshes: a.meshes, triangles: a.triangles, violations: a.violations }; });
    console.log(`[${s.name}] ${((Date.now() - t0) / 1000).toFixed(1)}s audit ` + JSON.stringify(audit));
  }
} catch (e) { console.log('SCRIPT ERROR: ' + e.message); }
finally {
  if (logs.length) console.log('--- console ---\n' + logs.slice(0, 60).join('\n'));
  await browser.close(); server.close();
}
