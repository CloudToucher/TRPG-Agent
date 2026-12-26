import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = join(root, 'test-results');
const baseUrl = process.env.ALABASTER_URL || 'http://127.0.0.1:4173/';
const browsers = [process.env.ALABASTER_BROWSER, join(process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'), join(process.env.ProgramFiles || 'C:/Program Files', 'Microsoft/Edge/Application/msedge.exe')].filter(Boolean);
const executablePath = browsers.find(path => existsSync(path));

mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'msedge' }), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__ALABASTER__?.scene?.renderer?.domElement?.width), undefined, { timeout: 15_000 });
  await page.waitForSelector('#loadScreen', { state: 'detached', timeout: 5_000 });
  await page.waitForTimeout(120);
  const desktop = await page.evaluate(() => {
    const game = window.__ALABASTER__.game;
    const canvas = window.__ALABASTER__.scene.renderer.domElement;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return { canvas: [canvas.width, canvas.height], webgl: gl.getParameter(gl.VERSION), viewport: [innerWidth, innerHeight], pageWidth: document.documentElement.scrollWidth, moves: game.moves.size, units: game.alive.length, hp: game.hero.hp };
  });
  const screenshot = await page.screenshot({ path: join(output, 'alabaster-desktop.png') });
  const pixels = await page.evaluate(async (encoded) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${encoded}`)).blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const rect = document.querySelector('#scene canvas').getBoundingClientRect();
    const image = context.getImageData(Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height));
    const colorBuckets = new Set();
    let nonWhiteSamples = 0;
    let redSamples = 0;
    for (let y = 3; y < image.height; y += 7) for (let x = 3; x < image.width; x += 7) {
      const i = (y * image.width + x) * 4;
      const [r, g, b] = image.data.subarray(i, i + 3);
      if (r < 238 || g < 238 || b < 232) nonWhiteSamples++;
      if (r > 150 && r > g * 1.28 && r > b * 1.1) redSamples++;
      colorBuckets.add(`${r >> 4},${g >> 4},${b >> 4}`);
    }
    return { nonWhiteSamples, redSamples, colorBuckets: colorBuckets.size };
  }, screenshot.toString('base64'));
  Object.assign(desktop, pixels);
  console.log('Desktop rendering metrics:', JSON.stringify(desktop));
  assert.ok(desktop.canvas[0] > 0 && desktop.canvas[1] > 0, 'the 3D battlefield canvas must render');
  assert.ok(desktop.nonWhiteSamples > 70, `the 3D battlefield must contain visible sculpture and board detail (${desktop.nonWhiteSamples} nonwhite pixel samples)`);
  assert.ok(desktop.colorBuckets > 12, `the 3D frame must contain sculptural shading (${desktop.colorBuckets} pixel color buckets)`);
  assert.ok(desktop.redSamples > 2, `the 3D frame must show the red accents (${desktop.redSamples} red pixel samples)`);
  assert.ok(desktop.moves > 0 && desktop.units === 3 && desktop.hp === 10, 'the encounter and hero action points must be ready');
  assert.equal(desktop.pageWidth, desktop.viewport[0], 'the desktop page must not overflow horizontally');

  await page.getByRole('button', { name: /战斗手册/ }).click();
  await page.getByRole('heading', { name: /一步，一刃，一念/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /落子开始/ }).click();
  await page.waitForSelector('#tutorialModal', { state: 'hidden' });

  const targetTile = await page.evaluate(() => {
    const { scene, game } = window.__ALABASTER__;
    const candidates = [...game.moves].map(([key, path]) => {
      const point = scene.projectTile(key);
      const hit = scene.pick({ clientX: point.x, clientY: point.y });
      const [, q, r] = /(-?\d+),(-?\d+)/.exec(key);
      const nearest = Math.min(...game.alive.map(enemy => (Math.abs(+q - enemy.q) + Math.abs(+r - enemy.r) + Math.abs(+q + +r - enemy.q - enemy.r)) / 2));
      return { key, ...point, reachable: Boolean(hit?.tile && hit.key === key && !hit.unit), distance: nearest, pathLength: path.length };
    }).filter(tile => tile.reachable).sort((a, b) => a.distance - b.distance || a.pathLength - b.pathLength);
    return candidates[0];
  });
  assert.ok(targetTile, 'at least one reachable hex must be visible and selectable');
  console.log('Move test target:', JSON.stringify(targetTile));
  await page.mouse.click(targetTile.x, targetTile.y);
  await page.waitForFunction(k => !window.__ALABASTER__.game.minor && window.__ALABASTER__.game.hero.q === Number(k.split(',')[0]) && window.__ALABASTER__.game.hero.r === Number(k.split(',')[1]), targetTile.key, { timeout: 5_000 });
  await page.waitForFunction(() => !window.__ALABASTER__.ui.busy, undefined, { timeout: 5_000 });
  const movement = await page.evaluate(() => ({ q: window.__ALABASTER__.game.hero.q, r: window.__ALABASTER__.game.hero.r, main: window.__ALABASTER__.game.main, minor: window.__ALABASTER__.game.minor }));
  assert.deepEqual(movement, { q: Number(targetTile.key.split(',')[0]), r: Number(targetTile.key.split(',')[1]), main: true, minor: false }, 'movement must use the minor action and preserve the main action');

  await page.getByRole('button', { name: /结束回合/ }).click();
  await page.waitForFunction(() => window.__ALABASTER__.game.round === 2 || window.__ALABASTER__.game.phase === 'defeat', undefined, { timeout: 20_000 });
  const enemyTurn = await page.evaluate(() => ({ phase: window.__ALABASTER__.game.phase, round: window.__ALABASTER__.game.round, hp: window.__ALABASTER__.game.hero.hp, enemies: window.__ALABASTER__.game.alive.map(e => ({ id: e.id, q: e.q, r: e.r, hp: e.hp })), targets: window.__ALABASTER__.game.targets.map(e => e.id) }));
  assert.equal(enemyTurn.phase, 'player', 'automatic pursuit and attacks must resolve back to the player');
  assert.equal(enemyTurn.round, 2, 'the enemy turn must advance the round');
  assert.ok(enemyTurn.hp < 10, 'an adjacent enemy must automatically attack');
  assert.ok(enemyTurn.targets.length > 0, 'enemy pursuit must bring an enemy into attack range');

  const targetId = enemyTurn.targets[0];
  const hpBefore = enemyTurn.enemies.find(e => e.id === targetId).hp;

  await page.evaluate(id => {
    const { scene } = window.__ALABASTER__;
    window.__ALABASTER__.visualSlashTest = scene.strike('hero', id, false);
    return true;
  }, targetId);
  await page.waitForFunction(id => {
    const slash = window.__ALABASTER__.scene.boardGroup.getObjectByName('contact-slash');
    return slash?.userData.targetId === id;
  }, targetId, { timeout: 2_000 });
  const slash = await page.evaluate(id => {
    const { scene } = window.__ALABASTER__;
    const slash = scene.boardGroup.getObjectByName('contact-slash');
    slash.updateMatrixWorld(true);
    const mesh = slash.children.find(child => child.isMesh);
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox.getSize(new slash.position.constructor());
    const anchor = slash.getWorldPosition(new slash.position.constructor());
    const target = scene.units.get(id).group.position.clone();
    target.y += .98;
    target.applyMatrix4(scene.boardGroup.matrixWorld);
    const a = anchor.clone().project(scene.camera);
    const b = target.clone().project(scene.camera);
    return { attackerId: slash.userData.attackerId, targetId: slash.userData.targetId, arcWidth: Number(size.x.toFixed(3)), arcHeight: Number(size.y.toFixed(3)), anchoredToTarget: Math.hypot(a.x-b.x, a.y-b.y) < .01, longConnectingBeam: slash.children.some(child => child.isMesh && child.geometry.boundingBox && child.geometry.boundingBox.max.z - child.geometry.boundingBox.min.z > 1) };
  }, targetId);
  assert.equal(slash.targetId, targetId, 'the attack arc must live at the selected target');
  assert.equal(slash.anchoredToTarget, true, 'the attack arc must stay beside the struck miniature');
  assert.ok(slash.arcWidth < 1 && slash.arcHeight < 1, 'the arc must stay short and local instead of spanning the space between pieces');
  assert.equal(slash.longConnectingBeam, false, 'the attack must not emit a long line between the miniatures');
  await page.screenshot({ path: join(output, 'alabaster-attack.png') });
  await page.evaluate(() => window.__ALABASTER__.visualSlashTest);
  await page.getByRole('button', { name: /斩击/ }).click();
  const enemyPoint = await page.evaluate(id => window.__ALABASTER__.scene.projectUnit(id), targetId);
  await page.mouse.click(enemyPoint.x, enemyPoint.y);
  await page.waitForSelector('#diceOverlay.show', { timeout: 3_000 });
  await page.screenshot({ path: join(output, 'alabaster-dice.png') });
  await page.waitForFunction(id => {
    const game = window.__ALABASTER__.game;
    return !game.main || game.phase === 'victory' || game.phase === 'defeat';
  }, targetId, { timeout: 5_000 });
  await page.waitForFunction(() => document.querySelector('#diceOverlay').getAttribute('aria-hidden') === 'true' && !window.__ALABASTER__.ui.busy, undefined, { timeout: 5_000 });
  const attack = await page.evaluate(id => ({ hp: window.__ALABASTER__.game.enemies.find(e => e.id === id).hp, phase: window.__ALABASTER__.game.phase, damage: window.__ALABASTER__.game.totalDamage, diceHidden: document.querySelector('#diceOverlay').getAttribute('aria-hidden'), log: document.querySelector('#battleLog').innerText }), targetId);
  assert.ok(hpBefore > attack.hp && attack.damage > 0, 'a real die roll must damage the selected adjacent enemy');
  assert.equal(attack.diceHidden, 'true', 'the animated die must resolve and close');
  assert.match(attack.log, /掷出 [1-6] 点/, 'the combat log must report the rolled die');

  await page.getByRole('button', { name: /守势/ }).click();
  await page.waitForFunction(() => window.__ALABASTER__.game.hero.shield === 2 && !window.__ALABASTER__.game.minor, undefined, { timeout: 5_000 });
  const guard = await page.evaluate(() => ({ shield: window.__ALABASTER__.game.hero.shield, main: window.__ALABASTER__.game.main, minor: window.__ALABASTER__.game.minor }));
  assert.deepEqual(guard, { shield: 2, main: false, minor: false }, 'guard must consume the secondary action and preserve the hero shield');
  await page.waitForFunction(() => !window.__ALABASTER__.ui.busy, undefined, { timeout: 5_000 });

  await page.setViewportSize({ width: 884, height: 720 });
  await page.waitForTimeout(120);
  const tablet = await page.evaluate(() => ({ viewport: [innerWidth, innerHeight], pageWidth: document.documentElement.scrollWidth, stats: [...document.querySelectorAll('.stat strong')].map(el => ({ label: el.innerText, clipped: el.scrollWidth > el.clientWidth })) }));
  assert.equal(tablet.pageWidth, tablet.viewport[0], 'the tablet layout must not overflow horizontally');
  assert.ok(tablet.stats.every(stat => !stat.clipped), 'character statistics must fit between tablet and desktop breakpoints');
  await page.screenshot({ path: join(output, 'alabaster-tablet.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  const mobile = await page.evaluate(() => ({ viewport: [innerWidth, innerHeight], pageWidth: document.documentElement.scrollWidth, scene: [Math.round(document.querySelector('#scene').clientWidth), Math.round(document.querySelector('#scene').clientHeight)], healthVisible: document.querySelector('#healthBar').getBoundingClientRect().width > 0, enemies: [...document.querySelectorAll('.enemy-card')].length, actions: [...document.querySelectorAll('.action-name')].map(el => ({ label: el.innerText, clipped: el.scrollWidth > el.clientWidth })), stats: [...document.querySelectorAll('.stat strong')].map(el => ({ label: el.innerText, clipped: el.scrollWidth > el.clientWidth })) }));
  assert.equal(mobile.pageWidth, mobile.viewport[0], 'the mobile layout must not overflow horizontally');
  assert.equal(mobile.healthVisible, true, 'the sculpted ten-slot health bar must remain visible on mobile');
  assert.equal(mobile.enemies, 3, 'all target cards must remain visible on mobile');
  assert.ok(mobile.scene[0] > 300 && mobile.scene[1] > 250, 'the three-dimensional battle map must stay inspectable on mobile');
  assert.ok(mobile.actions.every(action => !action.clipped), 'action labels must fit the narrow screen');
  assert.ok(mobile.stats.every(stat => !stat.clipped), 'character statistics must fit on the narrow card');
  await page.screenshot({ path: join(output, 'alabaster-mobile.png'), fullPage: true });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(async () => {
    const { game, scene, restart } = window.__ALABASTER__;
    restart();
    game.enemies[0].q = 1;
    game.enemies[0].r = 2;
    game.enemies[0].hp = 1;
    game.enemies[1].hp = 0;
    game.enemies[2].hp = 0;
    await scene.move('shade', [game.board.get('1,2')]);
    scene.updateHighlights();
    scene.setMode('attack', true);
  });
  await page.getByRole('button', { name: /斩击/ }).click();
  const finalEnemyPoint = await page.evaluate(() => {
    const { scene } = window.__ALABASTER__;
    const center = scene.projectUnit('shade');
    const offsets = [[0, 0], [0, -14], [0, 14], [-12, 0], [12, 0], [-8, -10], [8, -10]];
    for (const [dx, dy] of offsets) {
      const point = { x: center.x + dx, y: center.y + dy };
      if (scene.pick({ clientX: point.x, clientY: point.y })?.unit === 'shade') return point;
    }
    return center;
  });
  await page.mouse.click(finalEnemyPoint.x, finalEnemyPoint.y);
  await page.waitForSelector('#diceOverlay.show', { timeout: 3_000 });
  await page.waitForFunction(() => window.__ALABASTER__.game.phase === 'victory', undefined, { timeout: 6_000 });
  await page.getByRole('heading', { name: /白境，重归寂静/ }).waitFor({ state: 'visible', timeout: 5_000 });
  await page.screenshot({ path: join(output, 'alabaster-victory.png') });
  assert.equal(await page.getByRole('button', { name: /再开一局/ }).isVisible(), true, 'victory must offer a new run');
  await page.getByRole('button', { name: /再开一局/ }).click();
  await page.waitForFunction(() => window.__ALABASTER__.game.hero.hp === 10 && window.__ALABASTER__.game.alive.length === 3 && window.__ALABASTER__.game.round === 1, undefined, { timeout: 3_000 });

  await page.evaluate(async () => {
    const { game, scene } = window.__ALABASTER__;
    game.hero.hp = 1;
    game.enemies[0].q = 1;
    game.enemies[0].r = 2;
    await scene.move('shade', [game.board.get('1,2')]);
  });
  await page.getByRole('button', { name: /结束回合/ }).click();
  await page.waitForFunction(() => window.__ALABASTER__.game.phase === 'defeat', undefined, { timeout: 8_000 });
  await page.getByRole('heading', { name: /最后一道白光/ }).waitFor({ state: 'visible', timeout: 5_000 });
  assert.equal(await page.getByRole('button', { name: /再开一局/ }).isVisible(), true, 'defeat must offer a new run');
  await page.getByRole('button', { name: /再开一局/ }).click();
  await page.waitForFunction(() => window.__ALABASTER__.game.phase === 'player' && window.__ALABASTER__.game.hero.hp === 10 && window.__ALABASTER__.game.alive.length === 3, undefined, { timeout: 3_000 });
  assert.deepEqual(errors, [], `the game must not emit browser errors: ${errors.join('; ')}`);

  console.log(JSON.stringify({ passed: true, screenshots: ['test-results/alabaster-desktop.png', 'test-results/alabaster-dice.png', 'test-results/alabaster-attack.png', 'test-results/alabaster-tablet.png', 'test-results/alabaster-mobile.png', 'test-results/alabaster-victory.png'], desktop, movement, enemyTurn, attack, guard, tablet, mobile, victoryAndRestart: 'passed', defeatAndRestart: 'passed', browserErrors: errors }, null, 2));
} finally {
  await browser.close();
}
