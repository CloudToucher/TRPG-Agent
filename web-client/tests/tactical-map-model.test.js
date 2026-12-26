import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENARIOS,
  TERRAINS,
  canStep,
  cellAt,
  findPath,
  generateMap,
  neighbors,
  walkable,
  auditMap,
} from '../src/tactical-map-model.js';

function mapSignature(map) {
  return JSON.stringify({
    id: map.id,
    seed: map.seed,
    cells: map.cells.map(({ key, terrain, height, zone, variant, hazard }) => ({ key, terrain, height, zone, variant, hazard })),
    objects: map.objects,
    landmarks: map.landmarks,
    route: map.route.map((cell) => cell.key),
  });
}

test('all scene templates pass the topology audit', () => {
  for (const spec of SCENARIOS) {
    const map = generateMap(spec.id, spec.seed);
    const report = auditMap(map);
    assert.deepEqual(report.violations, [], `${spec.id} should have no audit violations`);
    assert.equal(report.cells, 19 * 13);
    assert.ok(report.routeLength >= 2);
    assert.ok(report.reachable >= report.walkable);
  }
});

test('same seed reproduces the same map signature', () => {
  for (const spec of SCENARIOS) {
    assert.equal(mapSignature(generateMap(spec.id, spec.seed)), mapSignature(generateMap(spec.id, spec.seed)));
  }
});

test('seed changes local variation without claiming a new scene skeleton', () => {
  for (const spec of SCENARIOS) {
    const base = generateMap(spec.id, spec.seed);
    const alternate = generateMap(spec.id, spec.seed + 1);
    assert.deepEqual(
      base.cells.map((cell) => cell.key),
      alternate.cells.map((cell) => cell.key),
      `${spec.id} keeps the same hex skeleton`
    );
    assert.ok(
      base.cells.some((cell, index) => cell.variant !== alternate.cells[index].variant)
      || base.objects.some((object, index) => JSON.stringify(object) !== JSON.stringify(alternate.objects[index])),
      `${spec.id} exposes seed-driven local variation`
    );
  }
});

test('terrain registry includes every supported terrain type', () => {
  const seen = new Set();
  for (const spec of SCENARIOS) {
    for (const cell of generateMap(spec.id, spec.seed).cells) seen.add(cell.terrain);
  }
  assert.deepEqual([...TERRAINS].sort(), [...seen].sort());
});

test('generated routes use adjacent traversable cells and avoid hazards when safe', () => {
  for (const spec of SCENARIOS) {
    const map = generateMap(spec.id, spec.seed);
    const route = findPath(map, spec.start, spec.goal, { safe: true });
    assert.ok(route.length > 1, `${spec.id} route should exist`);
    assert.deepEqual([route[0].col, route[0].row], spec.start);
    assert.deepEqual([route.at(-1).col, route.at(-1).row], spec.goal);
    route.forEach((cell) => assert.equal(walkable(cell), true));
    for (let index = 1; index < route.length; index += 1) {
      const previous = route[index - 1];
      const current = route[index];
      assert.ok(neighbors(map, previous).some((neighbor) => neighbor.key === current.key));
      assert.equal(canStep(previous, current), true);
      assert.equal(current.hazard, false, `${spec.id} safe route should avoid hazard cells`);
    }
  }
});

test('all seeded scene goals remain reachable', () => {
  const seeds = [1, 7, 31, 24031, 70329, 90317, 4294967295];
  for (const spec of SCENARIOS) {
    for (const seed of seeds) {
      const map = generateMap(spec.id, seed);
      assert.ok(findPath(map, spec.start, spec.goal).length, `${spec.id} seed ${seed} should reach the objective`);
      assert.ok(walkable(cellAt(map, ...spec.goal)));
    }
  }
});
test('default generation uses the scenario seed and supported piece archetypes', () => {
  const supported = new Set(['gunner', 'shield', 'healer', 'warlock', 'beast', 'boss']);
  for (const spec of SCENARIOS) {
    const map = generateMap(spec.id);
    assert.equal(map.seed, spec.seed, `${spec.id} should use its documented default seed`);
    for (const unit of map.units) assert.equal(supported.has(unit.archetype), true, `${unit.id} should use a registered piece archetype`);
  }
});