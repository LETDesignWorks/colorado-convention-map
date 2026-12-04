import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { isUploadedAddress } from '../territories/address-visibility.js';

// Exercise the serializer used by ordinary saves and recovery copies without
// booting the planner or connecting to any live database.
const main = fs.readFileSync(new URL('../territories/app-main.js', import.meta.url), 'utf8');
const start = main.indexOf('function serializeHouse(house) {');
const finish = main.indexOf('\nfunction decodeHouseChunk', start);
assert.ok(start >= 0 && finish > start);
const context = { clean: value => String(value ?? '').trim(), isUploadedAddress };
vm.createContext(context);
vm.runInContext(main.slice(start, finish), context);
const serialize = house => context.serializeHouse(house);
const roundTrip = house => JSON.parse(JSON.stringify(serialize(house)));

test('an ordinary save keeps notes and unknown nested importer metadata', () => {
  const home = {
    id: 'synthetic-home', address: '100 Example Street', lat: 39.58, lng: -104.94,
    congregation: 'Northglenn', notes: 'Use the rear entrance.',
    importedDetails: { originalTerritory: '12', labels: ['upstairs', 'gate'] }
  };
  const saved = serialize(home);
  assert.equal(saved.notes, home.notes);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.importedDetails)), home.importedDetails);
  saved.importedDetails.labels.push('changed copy');
  assert.deepEqual(home.importedDetails.labels, ['upstairs', 'gate'], 'Saving must not alias live nested metadata');
});

test('unmapped null and empty coordinates never become a false zero map location', () => {
  for (const [lat, lng] of [[null, ''], ['', null], [undefined, undefined]]) {
    const saved = roundTrip({ id: 'unmapped', address: 'Pending Example Street', lat, lng, notes: 'Needs location repair' });
    assert.equal(saved.lat, lat ?? null);
    assert.equal(saved.lng, lng ?? null);
    assert.equal(saved.notes, 'Needs location repair');
  }
});

test('known coordinate, ownership and uploaded-source fields remain normalized', () => {
  const saved = roundTrip({
    id: 'mapped', address: '200 Example Street', lat: '39.5801', lng: '-104.9402',
    congregation: '  Northglenn  ', source: 'Imported CSV / GeoJSON',
    bulkBatchIds: [12, 'next'], bulkBatchNames: ['  Morning workset  ']
  });
  assert.equal(saved.lat, 39.5801);
  assert.equal(saved.lng, -104.9402);
  assert.equal(saved.congregation, 'Northglenn');
  assert.equal(saved.bulkImported, true);
  assert.deepEqual(saved.bulkBatchIds, ['12', 'next']);
  assert.deepEqual(saved.bulkBatchNames, ['Morning workset']);
  assert.equal(Object.hasOwn(roundTrip({ id: 'blank-owner', address: 'Example', congregation: ' ' }), 'congregation'), false);
});

test('do-not-call restrictions and their notes survive a saved-row round trip', () => {
  const saved = roundTrip({
    id: 'avoid', address: '300 Example Street', lat: 39.59, lng: -104.93,
    avoid: true, included: false, territoryId: 'obsolete-membership', avoidTerritoryId: 'territory-one',
    congregation: 'Northglenn', notes: 'Do not visit.', avoidDetails: { confirmed: true }
  });
  assert.equal(saved.avoid, true);
  assert.equal(saved.included, false);
  assert.equal(saved.territoryId, null);
  assert.equal(saved.avoidTerritoryId, 'territory-one');
  assert.equal(saved.notes, 'Do not visit.');
  assert.deepEqual(saved.avoidDetails, { confirmed: true });
});
