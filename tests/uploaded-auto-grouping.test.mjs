import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { groupNearbyHomes } from '../territories/proximity-grouping.js';
import { assembleMeetingSession } from '../territories/meeting-session-model.js';
import { nameKey as libraryNameKey } from '../territories/backup-merge-model.js';
import { isUploadedAddress } from '../territories/address-visibility.js';
import { territoryAllowsHouse, enforceTerritoryAddressSources } from '../territories/territory-address-source.js';
import { nextAvailableTerritoryName } from '../territories/congregation-names.js';

const source = fs.readFileSync(new URL('../territories/app-main.js', import.meta.url), 'utf8');
function actual(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
const home = (id, props = {}) => ({ id, address: `${100 + Number(id)} Example St`, lat: 39.7, lng: -104.9,
  included: true, avoid: false, territoryId: null, ...props });
const plain = value => JSON.parse(JSON.stringify(value));
function harness(houses, options = {}) {
  const messages = []; let serial = 0;
  const context = {
    houses, territories: options.territories || [], selectedCongregation: 'Example congregation',
    activeTerritoryEditId: null, drawMode: '', sessionRemovedNames: [], sessionBaseline: new Map(), libraryNameKey, groupNearbyHomes, isUploadedAddress, territoryAllowsHouse, enforceTerritoryAddressSources, nextAvailableTerritoryName,
    els: { automaticGroupingSource: { value: options.mode || 'uploaded' }, groupingMethod: { value: 'compact' }, territoryPrefix: { value: 'T' } },
    TERRITORY_COLORS: ['blue'], requireAdmin: () => true, confirm: () => options.confirm !== false,
    targetSizeValue: () => 4, validMapCoordinates: h => h.lat != null && h.lng != null && Number.isFinite(+h.lat) && Number.isFinite(+h.lng),
    friendlyError: e => e.message, clean: value => String(value || '').trim(), initialPrefix: () => 'T',
    uniqueId: () => `new-${++serial}`, toast: message => messages.push(message), clearSelection() {}, renderAllPlanningData() {}
  };
  vm.createContext(context);
  vm.runInContext(['nextTerritoryName', 'recalculateTerritoryHouseIds', 'rememberRemovedTerritories', 'automaticGrouping'].map(actual).join('\n'), context);
  return { context, messages, run: () => context.automaticGrouping() };
}

test('main grouping ignores invalid background coordinates and preserves all background rows', () => {
  const h = harness([home('1', { bulkImported: true }), home('2', { bulkImported: true, lng: -104.9001 }),
    home('3', { source: 'County assessor', lat: null }), home('4', { source: 'Manual map click' }),
    home('5', { bulkImported: true, included: false }), home('6', { avoid: true, included: false })]);
  h.run();
  assert.deepEqual(plain(h.context.territories.flatMap(t => t.houseIds)).sort(), ['1', '2']);
  assert.ok(h.context.territories.every(t => t.addressSource === 'uploaded'));
  assert.equal(h.context.houses.length, 6);
  assert.ok(h.context.houses.slice(2).every(house => house.territoryId === null));
  assert.equal(h.context.houses[5].avoid, true);
});

test('an unmapped included upload blocks grouping before any territory is changed', () => {
  const h = harness([home('1', { bulkImported: true, territoryId: 'old' }), home('2', { bulkImported: true, lat: null })],
    { territories: [{ id: 'old', name: 'Existing territory', houseIds: ['1'] }] });
  const before = JSON.stringify({ houses: h.context.houses, territories: h.context.territories });
  h.run();
  assert.equal(JSON.stringify({ houses: h.context.houses, territories: h.context.territories }), before);
  assert.match(h.messages[0], /repair/i);
});

test('uploaded-only grouping never falls back to assessor or manual addresses', () => {
  const h = harness([home('1', { source: 'County GIS' }), home('2', { source: 'Manual map click' })]);
  h.run();
  assert.equal(h.context.territories.length, 0);
  assert.match(h.messages[0], /Upload and map/);
});

test('explicit all-address mode remains available and creates unrestricted territories', () => {
  const h = harness([home('1', { bulkImported: true }), home('2', { source: 'County GIS' }), home('3', { source: 'Manual map click' })], { mode: 'all' });
  h.run();
  assert.deepEqual(plain(h.context.territories.flatMap(t => t.houseIds)).sort(), ['1', '2', '3']);
  assert.ok(h.context.territories.every(t => !t.addressSource));
});

test('declining replacement preserves existing groups and assignments', () => {
  const h = harness([home('1', { bulkImported: true, territoryId: 'old' })],
    { confirm: false, territories: [{ id: 'old', houseIds: ['1'] }] });
  const before = JSON.stringify({ houses: h.context.houses, territories: h.context.territories });
  h.run();
  assert.equal(JSON.stringify({ houses: h.context.houses, territories: h.context.territories }), before);
});

function manualDrawingHarness(houses, mode = 'uploaded') {
  let enabled = false, prompts = 0;
  const messages = [], context = { requireAdmin: () => true, boundaryGeometry: {}, houses, territories: [],
    els: { automaticGroupingSource: { value: mode } }, territoryAllowsHouse,
    activeManualTerritoryDrawer: null, pendingTerritoryAddressScope: null, drawMode: null, activeTerritoryEditId: null,
    nextTerritoryName: () => 'T-01', clean: String, prompt: () => { prompts++; return 'Manual territory'; },
    cancelTerritoryBoundaryEdit() {}, updateLiveTerritoryBoundaryCount() {},
    TERRITORY_COLORS: ['blue'], map: {}, toast: message => messages.push(message),
    L: { Draw: { Polygon: class { enable() { enabled = true; } } } } };
  vm.createContext(context); vm.runInContext(actual('drawManualTerritoryBoundary'), context);
  return { context, messages, run: () => context.drawManualTerritoryBoundary(),
    enabled: () => enabled, prompts: () => prompts };
}

test('manual drawing captures uploaded-only eligibility before counting or creating a boundary', () => {
  const h = manualDrawingHarness([home('1', { bulkImported: true }), home('2', { source: 'County GIS' }),
    home('3', { bulkImported: true, included: false }), home('4', { bulkImported: true, avoid: true })]);
  h.run();
  assert.equal(h.enabled(), true);
  assert.deepEqual(plain(h.context.pendingTerritoryAddressScope), { addressSource: 'uploaded' });
  assert.match(h.messages.at(-1), /checking 1 uploaded address/);
});

test('opening manual drawing with other loaded addresses requires explicit all-address selection', () => {
  const h = manualDrawingHarness([home('1', { source: 'County GIS' })], 'all');
  h.run();
  assert.equal(h.enabled(), true);
  assert.deepEqual(plain(h.context.pendingTerritoryAddressScope), {});
});

test('manual drawing never substitutes automatic homes when the uploaded selection is empty', () => {
  const h = manualDrawingHarness([home('1', { source: 'County GIS' }), home('2', { source: 'Manual map click' })]);
  h.run();
  assert.equal(h.enabled(), false);
  assert.equal(h.prompts(), 0);
  assert.equal(h.context.pendingTerritoryAddressScope, null);
  assert.match(h.messages[0], /Upload and map/);
});

test('workset grouping waits until an active boundary edit is finished', () => {
  const bulk = fs.readFileSync(new URL('../territories/bulk-addresses.js', import.meta.url), 'utf8');
  const code = bulk.slice(bulk.indexOf('function groupBatch(){'), bulk.indexOf('function geometry(drawer)'));
  const messages = [];
  const context = { requireAdmin: () => true, api: { getSessionWorkspace: () => ({ editing: true }) }, toast: text => messages.push(text) };
  vm.createContext(context); vm.runInContext(code, context);
  context.groupBatch();
  assert.match(messages[0], /Finish or cancel/);
});


test('replaced assessor territories cannot return from historical copies on a later save', () => {
  const old = { id: 'old-gis', name: 'Older assessor group', houseIds: ['3'], congregation: 'Example congregation' };
  const h = harness([home('1', { bulkImported: true }), home('2', { bulkImported: true }), home('3', { source: 'County GIS', territoryId: old.id })], { territories: [old] });
  h.run();
  const workspace = { hallId: '17', congregation: 'Example congregation', sessionScope: 'congregation', houses: plain(h.context.houses), territories: plain(h.context.territories), removedTerritoryNames: plain(h.context.sessionRemovedNames) };
  const historic = [{ key: 'old-gis', versions: [{ id: 'old-version', hallId: '17', congregation: 'Example congregation', territory: old, houses: [home('3', { source: 'County GIS', territoryId: old.id })] }] }];
  const draft = assembleMeetingSession(workspace, historic);
  assert.equal(draft.territories.some(t => t.id === old.id), false);
  assert.equal(draft.houses.find(house => house.id === '3').territoryId, null);
  assert.deepEqual(draft.territories.flatMap(t => t.houseIds).sort(), ['1', '2']);
});
