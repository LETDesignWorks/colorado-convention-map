import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import * as turf from '@turf/turf';
import { scanBoundaryDuplicateAddresses as scan, cleanBoundaryDuplicateAddresses as clean, duplicateRemovalFingerprint, duplicateBoundaryGeometry } from '../territories/boundary-address-duplicates.js';
import { createMeetingSessionManager } from '../territories/meeting-session-service.js';
import { assembleMeetingSession, sessionContentStamp } from '../territories/meeting-session-model.js';
import { mountDuplicateAddressReview } from '../territories/address-duplicates-ui.js';

const shape = turf.bboxPolygon([-105.02, 39.57, -105, 39.59]).geometry;
const clone = value => structuredClone(value);
const home = (id, extra = {}) => ({ id, address: '100 Example St, Test City CO 80001', lat: 39.58, lng: -105.01, included: true, territoryId: '1', source: 'Assessor GIS', ...extra });
const territory = (id, houseIds, extra = {}) => ({ id, name: `Territory ${id}`, houseIds, geometry: clone(shape), ...extra });
const workspace = (houses = [home('gis'), home('upload', { bulkImported: true, source: 'Prepared address list' })], territories = null) => ({ hallId: '21', hallName: 'Test Hall', congregation: 'Test congregation', generation: 1, editId: null, editing: false, sessionScope: '', boundary: clone(shape), houses, territories: territories || [territory('1', houses.filter(h => h.territoryId === '1').map(h => h.id))] });

test('boundary scan is read-only, includes every source and preserves full-array keeper indexes', () => {
  const w = workspace([home('out-first', { lat: 39.9 }), home('gis'), home('upload', { bulkImported: true }), home('out-last', { lat: 39.9 })]);
  const before = JSON.stringify(w), report = scan(w, shape, turf);
  assert.equal(report.duplicates, 1); assert.deepEqual(report.scope, { inside: 2, outside: 2, unmapped: 0, total: 4 });
  assert.deepEqual(report.groups[0].entries.map(e => e.index), [1, 2]); assert.equal(report.groups[0].preferredIndex, 2);
  assert.equal(JSON.stringify(w), before);
  const result = clean(w, shape, turf);
  assert.equal(result.removed, 1); assert.deepEqual(result.draft.houses.map(h => h.id), ['out-first', 'upload', 'out-last']);
  assert.deepEqual(result.draft.houses[0], w.houses[0]); assert.deepEqual(result.draft.houses[2], w.houses[3]);
  assert.deepEqual(result.draft.territories[0].houseIds, ['out-first', 'upload', 'out-last']);
});

test('outside duplicate groups and unlocated rows remain unchanged', () => {
  const outside = [home('outside-a', { address: '200 Other St', lat: 39.9, territoryId: '2' }), home('outside-b', { address: '200 Other St', lat: 39.9, territoryId: '2' })];
  const missing = home('missing', { lat: null, territoryId: null });
  const w = workspace([...outside, home('gis'), missing, home('upload', { bulkImported: true })], [territory('1', ['gis', 'upload']), territory('2', outside.map(h => h.id), { customField: 'Keep me' })]);
  const result = clean(w, shape, turf);
  assert.deepEqual(result.draft.houses.filter(h => h.id.startsWith('outside')), outside);
  assert.deepEqual(result.draft.houses.find(h => h.id === 'missing'), missing);
  assert.deepEqual(result.draft.territories[1], w.territories[1]);
  assert.equal(result.remaining.scope.unmapped, 1); assert.equal(result.remaining.groups.length, 0);
});

test('polygon holes and multipolygon components determine scope, not territory assignment', () => {
  const hole = turf.bboxPolygon([-105.012, 39.578, -105.008, 39.582]).geometry.coordinates[0];
  const holed = turf.polygon([shape.coordinates[0], hole]).geometry;
  const w = workspace([home('hole-a'), home('hole-b'), home('inside-a', { lng: -105.015 }), home('inside-b', { lng: -105.015, territoryId: null })]);
  assert.equal(scan(w, holed, turf).scope.inside, 2); assert.equal(clean(w, holed, turf).removed, 1);
  const second = turf.bboxPolygon([-105.02, 39.88, -105, 39.92]).geometry;
  const multi = turf.multiPolygon([shape.coordinates, second.coordinates]).geometry;
  assert.equal(scan(workspace([home('a'), home('b', { lat: 39.9 })]), multi, turf).scope.inside, 2);
});

test('boundary cleanup keeps uploaded provenance and all restrictive flags', () => {
  const w = workspace([home('avoid', { avoid: true, included: false, territoryId: null, avoidTerritoryId: '1', avoidSource: 'Do not call list' }), home('upload', { bulkImported: true, bulkBatchId: 'batch-a', bulkBatchName: 'Uploaded list', manualGap: true })]);
  const result = clean(w, shape, turf), kept = result.draft.houses[0];
  assert.equal(kept.id, 'upload'); assert.equal(kept.avoid, true); assert.equal(kept.included, false); assert.equal(kept.territoryId, null);
  assert.equal(kept.manualGap, true); assert.equal(kept.bulkImported, true); assert.ok(kept.bulkBatchIds.includes('batch-a'));
  assert.equal(kept.avoidSource, 'Do not call list'); assert.deepEqual(result.draft.territories[0].houseIds, []);
});

test('complete directional addresses stay preferred over an upload missing the direction', () => {
  const w = workspace([home('directional', { address: '100 S Example St, Test City CO 80001' }), home('upload', { bulkImported: true })]);
  assert.equal(scan(w, shape, turf).groups[0].preferredIndex, 0);
  assert.equal(clean(w, shape, turf).draft.houses[0].id, 'directional');
});

test('different units and explicit street directions remain separate', () => {
  const w = workspace([home('unit-1', { address: '100 Example St Apt 1' }), home('unit-2', { address: '100 Example St Apt 2' }), home('north', { address: '200 N Example St' }), home('south', { address: '200 S Example St' })]);
  assert.equal(scan(w, shape, turf).duplicates, 0); assert.equal(clean(w, shape, turf).removed, 0);
});

test('uncertain locations and cross-territory matches need an explicit keeper and destination', () => {
  const w = workspace([home('gis'), home('upload', { lat: 39.581, bulkImported: true, territoryId: '2' })], [territory('1', ['gis']), territory('2', ['upload'])]);
  const report = scan(w, shape, turf), group = report.groups[0];
  assert.equal(group.safe, false); assert.equal(clean(w, shape, turf).removed, 0);
  assert.throws(() => clean(w, shape, turf, { [group.key]: { keepIndex: 1 } }), /Choose which territory/);
  const result = clean(w, shape, turf, { [group.key]: { keepIndex: 1, territoryId: '1' } });
  assert.equal(result.draft.houses[0].id, 'upload'); assert.equal(result.draft.houses[0].territoryId, '1');
  assert.deepEqual(result.draft.territories.map(t => t.houseIds), [['upload'], []]);
  const unassigned = clean(w, shape, turf, { [group.key]: { keepIndex: 1, territoryId: '' } });
  assert.equal(unassigned.draft.houses[0].territoryId, null); assert.deepEqual(unassigned.draft.territories.map(t => t.houseIds), [[], []]);
});

test('same address ID outside the boundary blocks cleanup without changing any data', () => {
  const w = workspace([home('shared'), home('inside-copy'), home('shared', { lat: 39.9, territoryId: '2' })], [territory('1', ['shared', 'inside-copy']), territory('2', ['shared'])]);
  const before = JSON.stringify(w);
  assert.throws(() => clean(w, shape, turf), /record ID.*outside/); assert.equal(JSON.stringify(w), before);
  w.houses[2].address = '500 Completely Different St';
  assert.throws(() => clean(w, shape, turf), /Different addresses share an ID/);
});

test('empty, malformed, unclosed or null-coordinate boundaries fail safely', () => {
  for (const geometry of [null, { type: 'Polygon', coordinates: [] }, { type: 'Polygon', coordinates: [[[null, 39.57], [-105, 39.57], [-105, 39.59], [null, 39.57]]] }, { type: 'Polygon', coordinates: [[[-105.02, 39.57], [-105, 39.57], [-105, 39.59], [-105.02, 39.59]]] }]) {
    assert.throws(() => duplicateBoundaryGeometry(geometry), /boundary/);
  }
});

test('partial legacy cleanup does not revive removed rows or lose unrelated saved work', () => {
  const old = workspace([home('gis'), home('upload', { bulkImported: true }), home('other', { address: '500 Other St', territoryId: '2', lat: 39.9 }), home('unassigned', { address: '700 Another St', territoryId: null, lat: 39.9 })], [territory('1', ['gis', 'upload']), territory('2', ['other'])]);
  const current = workspace(); current.editId = '1';
  const cleaned = clean(current, shape, turf).draft;
  assert.equal(cleaned.sessionScope, ''); assert.deepEqual(cleaned.addressDuplicateRemovals, [duplicateRemovalFingerprint(current.houses[0])]);
  const saved = assembleMeetingSession(cleaned, [], { base: old });
  assert.deepEqual(saved.houses.map(h => h.id).sort(), ['other', 'unassigned', 'upload']); assert.equal(saved.territories.length, 2);
  assert.deepEqual(saved.addressDuplicateRemovals, cleaned.addressDuplicateRemovals);
  // A new upload with the same source ID is current work and is not suppressed.
  const reuploaded = clone(cleaned); reuploaded.houses.push(clone(current.houses[0]));
  assert.equal(assembleMeetingSession(reuploaded, []).houses.length, 2);
});

test('new avoid or exclusion information in a saved source is never suppressed as the old duplicate', () => {
  const current = workspace(), cleaned = clean(current, shape, turf).draft;
  const later = clone(current); later.houses[0].avoid = true; later.houses[0].included = false; later.houses[0].territoryId = null;
  const result = assembleMeetingSession(cleaned, [], { base: later });
  assert.ok(result.houses.some(house => house.avoid));
  assert.ok(result.houses.filter(house => house.address === current.houses[0].address).every(house => house.avoid && house.included === false));
});

function harness({ status = 'ready', admin = true, base = null, records = new Map() } = {}) {
  let current = workspace(), yes = true;
  const calls = [], saved = [];
  const host = {
    turf, isAdmin: () => admin, status: () => status, capture: () => clone(current), context: () => [current.hallId, current.generation], records: () => new Map(records), hall: () => ({ id: current.hallId, name: current.hallName }),
    readBase: () => base, readSnapshot: async () => { throw new Error('unexpected historical read'); },
    confirm: async message => { calls.push(['confirm', message]); return yes; }, askName: () => 'Cleaned boundary',
    saveSnapshot: async draft => { saved.push(clone(draft)); return 'saved'; },
    apply: (draft, stamp) => { assert.equal(stamp, sessionContentStamp(current)); current = { ...clone(draft), generation: current.generation + 1 }; calls.push(['apply']); }, message: () => {}
  };
  return { host, calls, saved, manager: createMeetingSessionManager(host), get current() { return current; }, set current(value) { current = value; }, set yes(value) { yes = value; }, set admin(value) { admin = value; } };
}

test('current boundary review works while saved records are loading and reads no saved data', async () => {
  const h = harness({ status: 'loading' }); h.host.records = () => { throw new Error('must not read history'); };
  const before = JSON.stringify(h.current), report = await h.manager.reviewBoundaryDuplicates();
  assert.equal(report.report.duplicates, 1); assert.equal(JSON.stringify(h.current), before); assert.equal(h.calls.length, 0);
  await h.manager.repairDuplicates(report.token); assert.equal(h.current.houses.length, 1); assert.equal(h.saved.length, 0);
});

test('boundary preview cleanup and undo preserve outside data and are explicit', async () => {
  const h = harness(); h.current.houses.unshift(home('outside', { lat: 39.9, territoryId: null }));
  const original = clone(h.current), report = await h.manager.reviewBoundaryDuplicates();
  h.yes = false; assert.equal(await h.manager.repairDuplicates(report.token), null); assert.deepEqual(h.current, original);
  h.yes = true; const result = await h.manager.repairDuplicates(report.token); assert.equal(result.undoAvailable, true); assert.equal(h.manager.canUndoBoundaryDuplicateCleanup(), true);
  assert.match(h.calls.find(call => call[0] === 'confirm')[1], /inside the selected boundary/);
  const undo = await h.manager.undoBoundaryDuplicateCleanup(); assert.equal(undo.restored, 1);
  assert.deepEqual(h.current.houses, original.houses); assert.deepEqual(h.current.territories, original.territories); assert.deepEqual(h.current.addressDuplicateRemovals, original.addressDuplicateRemovals);
  assert.equal(h.manager.canUndoBoundaryDuplicateCleanup(), false); assert.equal(h.saved.length, 0);
});

test('later address or boundary edits prevent stale cleanup and stale undo', async () => {
  const h = harness(); const preview = await h.manager.reviewBoundaryDuplicates();
  h.current.houses.push(home('new', { address: '999 New St' }));
  await assert.rejects(h.manager.repairDuplicates(preview.token), /changed/); assert.equal(h.current.houses.length, 3);
  const next = await h.manager.reviewBoundaryDuplicates(); await h.manager.repairDuplicates(next.token);
  h.current.boundary.coordinates[0][1][0] -= .001;
  assert.equal(h.manager.canUndoBoundaryDuplicateCleanup(), false); await assert.rejects(h.manager.undoBoundaryDuplicateCleanup(), /newer edits/);
  assert.equal(h.current.houses.length, 2);
});

test('sign-out or a meeting-place change during confirmation prevents cleanup', async () => {
  for (const change of [h => { h.admin = false; }, h => { h.current.hallId = '22'; }]) {
    const h = harness(), report = await h.manager.reviewBoundaryDuplicates();
    h.host.confirm = async () => { change(h); return true; };
    await assert.rejects(h.manager.repairDuplicates(report.token), /changed/); assert.equal(h.current.houses.length, 2);
  }
});

test('territory scope uses its drawn geometry and includes unassigned uploaded rows', async () => {
  const h = harness(); h.current.boundary = null; h.current.houses[1].territoryId = null;
  const report = await h.manager.reviewBoundaryDuplicates({ territoryId: '1' });
  assert.equal(report.boundaryLabel, 'Territory 1'); assert.equal(report.report.duplicates, 1);
  await assert.rejects(h.manager.reviewBoundaryDuplicates({ territoryId: 'missing' }), /no longer/);
});

test('partial bounded cleanup stays removed through full review, save and reopen', async () => {
  const older = workspace(); older.houses.push(home('other', { address: '500 Other St', territoryId: '2', lat: 39.9 })); older.territories.push(territory('2', ['other']));
  const records = new Map([
    ['p', { id: 'p', recordType: 'territory-plan', hallId: '21', congregation: 'Test congregation', houseCount: older.houses.length, chunkIds: ['c'], territories: older.territories }],
    ['c', { id: 'c', recordType: 'territory-plan-chunk', planId: 'p', houses: older.houses }]
  ]);
  const h = harness({ base: older, records }); h.current.editId = '1';
  const boundary = await h.manager.reviewBoundaryDuplicates(); await h.manager.repairDuplicates(boundary.token);
  assert.equal(h.current.territories.length, 1); assert.equal(h.current.houses.length, 1);
  const all = await h.manager.reviewDuplicates(); assert.equal(all.report.duplicates, 0); assert.equal(h.current.houses.length, 1);
  await h.manager.save(); assert.equal(h.saved.length, 1); assert.deepEqual(h.saved[0].houses.map(home => home.id).sort(), ['other', 'upload']);
  const reopened = harness({ base: older, records }); reopened.current = clone(h.saved[0]);
  assert.equal((await reopened.manager.reviewDuplicates()).report.duplicates, 0); await reopened.manager.save(); assert.equal(reopened.saved[0].houses.length, 2);
});

const settle = () => new Promise(resolve => setTimeout(resolve, 25));
test('quick boundary scan reveals collapsed review, prefers upload, removes and offers undo', async () => {
  const dom = new JSDOM('<section class="planner-menu-collapsed"><button class="planner-menu-toggle">Open</button><section id="savedTerritoriesCard"></section></section>', { url: 'https://example.invalid' });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  document.querySelector('.planner-menu-toggle').onclick = () => document.querySelector('.planner-menu-collapsed').classList.remove('planner-menu-collapsed');
  const h = harness({ status: 'loading' });
  const api = { isAdmin: h.host.isAdmin, getSavedRecordsStatus: h.host.status, getSelectedHall: h.host.hall, getSelectedCongregation: () => h.current.congregation, getWorkspaceGeneration: () => h.current.generation, getBoundaryGeometry: () => h.current.boundary, getTerritories: () => h.current.territories, getHouses: () => h.current.houses, meetingSessionManager: h.manager };
  const ui = mountDuplicateAddressReview(api);
  assert.equal(document.getElementById('scanAllDuplicates').disabled, true); assert.equal(document.getElementById('scanBoundaryDuplicates').disabled, false);
  await ui.scanBoundary(); assert.equal(document.querySelector('.planner-menu-collapsed'), null);
  assert.equal(document.querySelector('[data-dup-keep]').value, '1'); assert.match(document.getElementById('duplicateScanStatus').textContent, /2 loaded address record/);
  document.getElementById('applyDuplicateCleanup').click(); await settle(); assert.equal(h.current.houses.length, 1); assert.equal(document.getElementById('undoBoundaryDuplicateCleanup').hidden, false);
  document.getElementById('undoBoundaryDuplicateCleanup').click(); await settle(); assert.equal(h.current.houses.length, 2); assert.match(document.getElementById('duplicateScanStatus').textContent, /undone/);
  dom.window.close();
});
