import test from 'node:test';
import assert from 'node:assert/strict';
import { groupNearbyHomes, DEFAULT_GROUPING_MAX_GAP_MILES, DEFAULT_GROUPING_MAX_SPAN_MILES } from '../territories/proximity-grouping.js';

const MILES_PER_DEGREE = 69.09;
const home = (id, x, y, extra = {}) => ({ id, address: `${100 + id} Example St`,
  lat: 39.7 + y / MILES_PER_DEGREE, lng: -104.9 + x / (MILES_PER_DEGREE * Math.cos(39.7 * Math.PI / 180)), ...extra });
const grid = (count, start = 0, x = 0, y = 0, step = .015) => Array.from({ length: count }, (_, i) => home(start + i, x + (i % 10) * step, y + Math.floor(i / 10) * step));
const ids = groups => groups.map(group => group.map(item => item.id));
function distance(a, b) {
  const r = Math.PI / 180, dlat = (Number(a.lat) - Number(b.lat)) * r, dlng = (Number(a.lng) - Number(b.lng)) * r;
  const square = Math.sin(dlat / 2) ** 2 + Math.cos(Number(a.lat) * r) * Math.cos(Number(b.lat) * r) * Math.sin(dlng / 2) ** 2;
  return 2 * 3958.7613 * Math.asin(Math.min(1, Math.sqrt(square)));
}
function assertComplete(groups, input, target) {
  assert.equal(groups.flat().length, input.length);
  assert.equal(new Set(groups.flat()).size, new Set(input).size);
  assert.deepEqual(groups.flat().map(item => item.id).sort((a, b) => a - b), input.map(item => item.id).sort((a, b) => a - b));
  assert.ok(groups.every(group => group.length && group.length <= target));
  for (const item of groups.flat()) assert.ok(input.includes(item), 'return original address objects');
}
function assertClose(groups, gap = DEFAULT_GROUPING_MAX_GAP_MILES, span = DEFAULT_GROUPING_MAX_SPAN_MILES) {
  for (const group of groups) {
    const visited = new Set([0]);
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < group.length; i++) if (!visited.has(i) && [...visited].some(j => distance(group[i], group[j]) <= gap + 1e-9)) { visited.add(i); changed = true; }
    }
    assert.equal(visited.size, group.length, 'every group must stay connected without another territory bridging it');
    for (const a of group) for (const b of group) assert.ok(distance(a, b) <= span + 1e-9, 'no long stretched groups');
  }
}

test('separate neighborhoods remain separate instead of filling an exact target', () => {
  const first = grid(23), second = grid(17, 100, 2), input = [...first, ...second];
  const groups = groupNearbyHomes(input, 30);
  assertComplete(groups, input, 30); assertClose(groups);
  assert.deepEqual(groups.map(group => group.length).sort((a, b) => a - b), [17, 23]);
  assert.ok(groups.every(group => group.every(item => item.id < 100) || group.every(item => item.id >= 100)));
});

test('a dense neighborhood splits into compact bounded groups without losing its remainder', () => {
  const input = grid(326), before = JSON.stringify(input), groups = groupNearbyHomes(input, 40);
  assertComplete(groups, input, 40); assertClose(groups);
  assert.equal(groups.length, 9);
  assert.ok(groups.every(group => group.length >= 20));
  assert.equal(JSON.stringify(input), before, 'grouping must not change records or order');
});

test('scattered homes on the same named street do not get joined in street mode', () => {
  const input = [...grid(8), ...grid(9, 100, 3), ...grid(7, 200, -3)];
  const groups = groupNearbyHomes(input, 40, { method: 'street' });
  assertComplete(groups, input, 40); assertClose(groups);
  assert.equal(groups.length, 3);
});

test('a small tail is kept near its neighbors and never combined with a remote tail', () => {
  const input = [...grid(41), ...grid(42, 100, 3)];
  for (const method of ['compact', 'street']) {
    const groups = groupNearbyHomes(input, 40, { method });
    assertComplete(groups, input, 40); assertClose(groups);
    assert.ok(groups.every(group => group.every(item => item.id < 100) || group.every(item => item.id >= 100)));
  }
});

test('long sparse chains create smaller territories rather than stretching to the target', () => {
  const input = Array.from({ length: 20 }, (_, i) => home(i, i * .22, 0));
  const groups = groupNearbyHomes(input, 40);
  assertComplete(groups, input, 40); assertClose(groups);
  assert.ok(groups.length > 1);
  assert.ok(groups.every(group => group.length <= 4));
});

test('coincident apartment units remain distinct, with deterministic balanced grouping', () => {
  const input = Array.from({ length: 81 }, (_, i) => home(i, 0, 0, { address: `100 Example St Unit ${i + 1}` }));
  const groups = groupNearbyHomes(input, 40);
  assertComplete(groups, input, 40); assertClose(groups);
  assert.deepEqual(groups.map(group => group.length).sort((a, b) => a - b), [27, 27, 27]);
  assert.deepEqual(ids(groupNearbyHomes([...input].reverse(), 40)), ids(groups));
});

test('grouping is stable when distinct input records are shuffled', () => {
  const input = grid(131), shuffled = [...input].sort((a, b) => (a.id * 31) % 137 - (b.id * 31) % 137);
  for (const method of ['compact', 'street']) assert.deepEqual(ids(groupNearbyHomes(shuffled, 20, { method })), ids(groupNearbyHomes(input, 20, { method })));
});

test('numeric coordinate strings behave identically and keep their original values', () => {
  const input = grid(56), strings = input.map(item => ({ ...item, lat: String(item.lat), lng: String(item.lng) }));
  const groups = groupNearbyHomes(strings, 20);
  assert.deepEqual(ids(groups), ids(groupNearbyHomes(input, 20)));
  assert.ok(groups.flat().every(item => typeof item.lat === 'string' && typeof item.lng === 'string'));
});

test('configured gap and span limits are both enforced', () => {
  const input = Array.from({ length: 12 }, (_, i) => home(i, i * .08, 0));
  const separated = groupNearbyHomes(input, 40, { maxGapMiles: .04, maxSpanMiles: .5 });
  assert.equal(separated.length, input.length);
  const connected = groupNearbyHomes(input, 40, { maxGapMiles: .1, maxSpanMiles: .3 });
  assertComplete(connected, input, 40); assertClose(connected, .1, .3);
  assert.ok(connected.length > 1);
});

test('each resulting group remains connected after a spatial partition', () => {
  const input = [home(0, 0, 0), home(1, .19, 0), home(2, .38, 0), home(3, 0, .19), home(4, .38, .19), home(5, 0, .38), home(6, .38, .38)];
  const groups = groupNearbyHomes(input, 4);
  assertComplete(groups, input, 4); assertClose(groups);
});

test('one-home targets, empty arrays, and invalid locations have explicit behavior', () => {
  assert.deepEqual(groupNearbyHomes([], 30), []);
  assert.equal(groupNearbyHomes(grid(10), 1).length, 10);
  for (const bad of [{ lat: null, lng: -105 }, { lat: '', lng: -105 }, { lat: 91, lng: -105 }, { lat: 39, lng: NaN }]) {
    assert.throws(() => groupNearbyHomes([bad], 30), /valid latitude and longitude/);
  }
  assert.throws(() => groupNearbyHomes(grid(2), 30, { maxGapMiles: 0 }), /positive numbers/);
});

test('large dense imports and apartment towers complete without pairwise clustering work', () => {
  const input = grid(10000, 0, 0, 0, .0004), groups = groupNearbyHomes(input, 200);
  assertComplete(groups, input, 200);
  assert.equal(groups.length, 50);
  const tower = Array.from({ length: 10000 }, (_, i) => home(i, 0, 0));
  assert.equal(groupNearbyHomes(tower, 200).flat().length, 10000);
});
