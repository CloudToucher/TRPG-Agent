import { createMapViewer } from './tactical-map-renderer.js';
import { SCENARIOS, TERRAINS, TERRAIN_LABELS, cellAt, findPath, generateMap, walkable } from './tactical-map-model.js';

const params = new URLSearchParams(location.search);
const byId = id => document.getElementById(id);
const scenarioById = id => SCENARIOS.find(s => s.id === id) || SCENARIOS[0];
const numberOr = (value, fallback) => {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed >>> 0 : fallback;
};
const state = {
  scene: scenarioById(params.get('scene')),
  seed: null,
  mode: params.get('mode') === 'tactical' ? 'tactical' : 'scene',
  view: ['overview', 'top', 'detail'].includes(params.get('view')) ? params.get('view') : 'overview',
  phase: Math.max(0, Math.min(2, Number(params.get('phase')) || 0)),
  map: null,
  selected: null,
  lastPath: [],
  ready: false,
  frames: 0,
};
state.seed = numberOr(params.get('seed'), state.scene.seed);

const canvas = byId('map-canvas');
const labels = byId('map-labels');
let viewer;

function terrainRule(cell) {
  if (!cell) return '';
  if (cell.terrain === 'water') return '深水格不可步行。';
  if (cell.terrain === 'wall') return '整格阻挡，不可进入，也不提供穿越路线。';
  if (cell.terrain === 'cover') return '实体掩体占据格子，作为视觉地标与遮挡表达。';
  if (cell.terrain === 'rough') return '可进入，但移动代价为 2。';
  if (cell.terrain === 'high') return '可进入，直接移动时会检查相邻格高差。';
  if (cell.hazard) return '可进入，安全路径会额外避让这类预警格。';
  return '可进入，移动代价为 1。';
}
function cellState(cell) {
  if (!cell) return '—';
  if (cell.hazard) return '预警';
  if (!walkable(cell)) return '阻挡';
  return '可行走';
}
function updateUrl() {
  const next = new URL(location.href);
  next.searchParams.set('scene', state.scene.id);
  next.searchParams.set('mode', state.mode);
  next.searchParams.set('view', state.view);
  next.searchParams.set('seed', String(state.seed));
  next.searchParams.set('phase', String(state.phase));
  history.replaceState(null, '', next);
}
function renderScenarioTabs() {
  const host = byId('scenario-tabs');
  host.innerHTML = SCENARIOS.map(s => `<button class="scenario-tab${s.id === state.scene.id ? ' is-active' : ''}" data-scene="${s.id}" type="button"><b>${s.number}</b><span>${s.title}</span></button>`).join('');
  host.querySelectorAll('[data-scene]').forEach(button => button.addEventListener('click', () => selectScene(button.dataset.scene)));
}
function renderSceneCopy() {
  const s = state.scene;
  byId('scene-kicker').textContent = `${s.number} / ${s.category}`;
  byId('scene-title').textContent = s.title;
  byId('scene-subtitle').textContent = s.subtitle;
  byId('scene-description').textContent = s.description;
  byId('objective-text').textContent = s.objective;
  byId('footer-seed').textContent = `seed ${state.seed}`;
  renderScenarioTabs();
}
function renderModeControls() {
  document.querySelectorAll('[data-mode]').forEach(button => button.classList.toggle('is-active', button.dataset.mode === state.mode));
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('is-active', button.dataset.view === state.view));
  byId('mode-label').textContent = state.mode === 'scene' ? '场景视图' : '战术视图';
  byId('view-label').textContent = state.view === 'overview' ? '总览机位' : state.view === 'top' ? '俯视机位' : '重点机位';
}
function renderPhase() {
  const notes = state.scene.notes || [];
  document.querySelectorAll('[data-phase]').forEach(button => button.classList.toggle('is-active', Number(button.dataset.phase) === state.phase));
  byId('phase-note').textContent = `${notes[state.phase] || ''} 当前只展示路线节奏，不接正式战斗结算。`;
}
function renderAudit(audit) {
  byId('audit-cells').textContent = audit?.cells ?? '—';
  byId('audit-walkable').textContent = audit ? `${audit.reachable}/${audit.walkable}` : '—';
  byId('audit-route').textContent = audit ? `${audit.routeLength} 格 / ${audit.routeCost}` : '—';
  byId('audit-triangles').textContent = audit?.triangles?.toLocaleString?.() ?? '—';
  const clean = audit && audit.violations.length === 0;
  const badge = byId('audit-badge');
  badge.textContent = clean ? '通过' : audit ? '需检查' : '检查中';
  badge.className = `audit-badge ${clean ? 'pass' : audit ? 'fail' : 'pending'}`;
  byId('audit-message').textContent = clean
    ? `模型连通，目标可达，${audit.geometryViolations?.length || 0} 个几何违规。渲染 ${audit.meshes} 组 / ${audit.drawCalls} 次绘制。`
    : audit ? audit.violations.join(' · ') : '正在等待首帧。';
}
function renderSelected(cell) {
  state.selected = cell;
  byId('selected-key').textContent = cell ? `${cell.col},${cell.row}` : '未选择';
  byId('selected-empty').hidden = Boolean(cell);
  byId('selected-detail').hidden = !cell;
  if (!cell) return;
  byId('selected-name').textContent = cell.terrain === 'ground' ? '普通六边格' : TERRAIN_LABELS[cell.terrain].split(' · ')[0];
  byId('selected-terrain').textContent = cell.terrain.toUpperCase();
  byId('selected-height').textContent = cell.height.toFixed(2);
  byId('selected-zone').textContent = cell.zone;
  byId('selected-state').textContent = cellState(cell);
  byId('selected-rule').textContent = terrainRule(cell);
}
function renderLabels() {
  if (!viewer || !state.map) return;
  const positions = viewer.labelPositions();
  labels.innerHTML = positions.map(label => `<span class="map-label ${label.kind === 'objective' ? 'objective' : 'landmark'}" style="left:${label.x}px;top:${label.y}px;opacity:${label.visible ? 1 : 0}">${label.name}</span>`).join('');
}
function refreshAudit() {
  if (!viewer) return;
  renderAudit(viewer.audit());
}
function applyState({resetSelection = true} = {}) {
  if (!viewer) return;
  viewer.setMode(state.mode);
  viewer.view(state.view);
  viewer.setPhase(state.phase);
  if (resetSelection) {
    state.lastPath = [];
    renderSelected(null);
    viewer.refreshPath(state.mode === 'tactical' ? state.map.route : []);
  }
  renderModeControls();
  renderPhase();
  renderLabels();
  refreshAudit();
  updateUrl();
}
function loadScene(sceneId, seed = undefined) {
  state.scene = scenarioById(sceneId);
  state.seed = numberOr(seed, state.scene.seed);
  state.map = generateMap(state.scene.id, state.seed);
  byId('seed-input').value = String(state.seed);
  renderSceneCopy();
  viewer.load(state.map);
  applyState();
  byId('ready-dot').className = 'status-dot';
  byId('ready-label').textContent = '首帧渲染中';
}
function selectScene(id) { loadScene(id); }
function regenerate() {
  const input = byId('seed-input');
  const seed = numberOr(input.value, state.scene.seed);
  loadScene(state.scene.id, seed);
}
function setMode(mode) {
  state.mode = mode === 'tactical' ? 'tactical' : 'scene';
  applyState({resetSelection: false});
}
function setView(view) {
  state.view = ['overview', 'top', 'detail'].includes(view) ? view : 'overview';
  applyState({resetSelection: false});
}
function setPhase(phase) {
  state.phase = Math.max(0, Math.min(2, Number(phase) || 0));
  viewer.setPhase(state.phase);
  renderPhase();
  updateUrl();
  renderLabels();
}
function selectCell(cell, path) {
  renderSelected(cell);
  state.lastPath = path || [];
  viewer.refreshPath(state.mode === 'tactical' ? state.lastPath : []);
  refreshAudit();
}
function downloadShot() {
  const url = viewer.screenshot();
  const link = document.createElement('a');
  link.href = url;
  link.download = `map-${state.scene.id}-${state.mode}-${state.view}-${state.seed}.png`;
  link.click();
}
async function copyJson() {
  const exportMap = {...state.map, index: undefined, route: state.map.route.map(c => c.key)};
  const text = JSON.stringify(exportMap, (key, value) => key === 'index' ? undefined : value, 2);
  try {
    await navigator.clipboard.writeText(text);
    byId('copy-json').textContent = '已复制';
    setTimeout(() => byId('copy-json').textContent = '复制地图 JSON', 1300);
  } catch {
    window.prompt('复制地图 JSON', text);
  }
}
function wire() {
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
  document.querySelectorAll('[data-phase]').forEach(button => button.addEventListener('click', () => setPhase(button.dataset.phase)));
  byId('regenerate').addEventListener('click', regenerate);
  byId('seed-input').addEventListener('keydown', event => { if (event.key === 'Enter') regenerate(); });
  byId('download-shot').addEventListener('click', downloadShot);
  byId('copy-json').addEventListener('click', copyJson);
}

viewer = createMapViewer(canvas, selectCell);
viewer.onFrame(() => {
  state.frames = viewer.frames;
  renderLabels();
  if (!state.ready && state.frames >= 2) {
    state.ready = true;
    byId('ready-dot').className = 'status-dot ready';
    byId('ready-label').textContent = '渲染就绪';
    refreshAudit();
  }
});
wire();
loadScene(state.scene.id, state.seed);

window.__mapDemo = {
  get ready() { return state.ready; },
  get frames() { return state.frames; },
  get map() { return state.map; },
  get viewer() { return viewer; },
  audit: () => viewer.audit(),
  selectScene,
  setMode,
  setView,
  regenerate: seed => loadScene(state.scene.id, seed),
  setPhase,
};
