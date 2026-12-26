import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const baseUrl = process.env.MAP_DEMO_URL || 'http://127.0.0.1:5173/map-demos.html';
const outputDir = path.resolve('map-demo-shots');
const edgePath = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
fs.mkdirSync(outputDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: fs.existsSync(edgePath) ? edgePath : undefined,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--mute-audio',
  ],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1080 }, deviceScaleFactor: 1 });
const consoleErrors = [];
const pageErrors = [];
page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page.on('pageerror', error => pageErrors.push(String(error?.stack || error)));

const result = { baseUrl, screenshots: [], checks: [], consoleErrors, pageErrors };
const sceneIds = ['clinic', 'harbor', 'salt'];
const views = ['overview', 'top', 'detail'];

async function openScene(scene, mode = 'scene', view = 'overview') {
  const url = `${baseUrl}?scene=${scene}&mode=${mode}&view=${view}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__mapDemo?.ready === true, null, { timeout: 15000 });
  await page.waitForTimeout(350);
  return page.evaluate(() => ({
    ready: window.__mapDemo.ready,
    frames: window.__mapDemo.frames,
    audit: window.__mapDemo.audit(),
    canvas: document.querySelector('#map-canvas')?.getBoundingClientRect().toJSON(),
    labels: window.__mapDemo.viewer.labelPositions(),
  }));
}

for (const scene of sceneIds) {
  const data = await openScene(scene, 'scene', 'overview');
  result.checks.push({ scene, mode: 'scene', view: 'overview', ...data });
  const file = path.join(outputDir, `${scene}-scene-overview.png`);
  await page.screenshot({ path: file, fullPage: true });
  result.screenshots.push(file);

  await page.getByRole('button', { name: '战术' }).click();
  await page.waitForTimeout(300);
  const tactical = await page.evaluate(() => ({ audit: window.__mapDemo.audit(), mode: window.__mapDemo.viewer.mode }));
  result.checks.push({ scene, mode: 'tactical', view: 'overview', ...tactical });
  const tacticalFile = path.join(outputDir, `${scene}-tactical-overview.png`);
  await page.screenshot({ path: tacticalFile, fullPage: true });
  result.screenshots.push(tacticalFile);

  for (const view of ['top', 'detail']) {
    await page.getByRole('button', { name: view === 'top' ? '俯视' : '重点' }).click();
    await page.waitForTimeout(250);
    const viewData = await page.evaluate(() => ({
      view: window.__mapDemo.viewer.mode,
      audit: window.__mapDemo.audit(),
      labels: window.__mapDemo.viewer.labelPositions(),
    }));
    result.checks.push({ scene, mode: 'tactical', view, ...viewData });
    const viewFile = path.join(outputDir, `${scene}-tactical-${view}.png`);
    await page.screenshot({ path: viewFile, fullPage: true });
    result.screenshots.push(viewFile);
  }

  await page.getByRole('button', { name: '总览' }).click();
  await page.getByRole('button', { name: '场景' }).click();
  await page.locator('#seed-input').fill('123456');
  await page.getByRole('button', { name: '重新生成' }).click();
  await page.waitForTimeout(250);
  const regenerated = await page.evaluate(() => ({
    ready: window.__mapDemo.ready,
    seed: window.__mapDemo.map.seed,
    audit: window.__mapDemo.audit(),
  }));
  result.checks.push({ scene, action: 'regenerate', ...regenerated });
  const cell = await page.locator('#map-canvas').boundingBox();
  if (cell) await page.mouse.click(cell.x + cell.width * 0.5, cell.y + cell.height * 0.5);
  await page.waitForTimeout(150);
  result.checks.push({ scene, action: 'select-cell', selected: await page.locator('#selected-key').textContent() });
}

await fs.promises.writeFile(path.join(outputDir, 'verification.json'), JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify({
  screenshots: result.screenshots,
  checks: result.checks.length,
  consoleErrors: result.consoleErrors,
  pageErrors: result.pageErrors,
  auditFailures: result.checks.filter(item => item.audit?.violations?.length).map(item => ({ scene: item.scene, mode: item.mode, view: item.view, violations: item.audit.violations })),
}, null, 2));
await browser.close();
