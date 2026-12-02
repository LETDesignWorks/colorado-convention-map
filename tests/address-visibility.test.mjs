import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAutomaticAddress, isUploadedAddress, createAddressVisibilityController,
  addressVisibilityCounts
} from '../territories/address-visibility.js';

const official = { id: 'gis', address: '100 Test Street', source: 'Douglas County Address Points', included: true, territoryId: 't1' };
const uploaded = { id: 'upload', address: '200 Test Street', source: 'Imported CSV / GeoJSON', included: true };
const manual = { id: 'manual', address: '300 Test Street', source: 'Manual map point', included: true };

test('official, parcel and gap-fill sources hide while imported/manual provenance wins', () => {
  for (const source of ['Douglas County Address Points', 'Jefferson County Master Address', 'Denver Assessor Parcels', 'Colorado Public Address Composite', 'Colorado Public Parcel Situs Address']) {
    assert.equal(isAutomaticAddress({ source }), true, source);
    assert.equal(isAutomaticAddress({ source, bulkImported: true }), false, 'Uploaded match remains visible');
    assert.equal(isAutomaticAddress({ source, bulkBatchIds: ['b1'] }), false);
    assert.equal(isAutomaticAddress({ source, manualGap: true }), false, 'Manually added match remains visible');
  }
  for (const house of [uploaded, manual, { source: 'Manual missing address — U.S. Census Geocoder' }, { source: 'Manual avoid address — County search' }, { source: 'Prepared address list' }, { classification: 'Imported' }, { source: '' }, {}]) {
    assert.equal(isAutomaticAddress(house), false);
  }
  assert.equal(isUploadedAddress({ source: 'Imported GeoJSON' }), true);
  assert.equal(isUploadedAddress({ source: 'Uploaded address file' }), true);
  assert.equal(isUploadedAddress({ source: 'Colorado Public Address Composite', bulkBatchId: 'upload' }), true);
});

test('hide/show is reversible, hides assigned official rows and protects avoid records without mutating data', () => {
  const avoid = { ...official, id: 'avoid', avoid: true, avoidSource: 'DO NOT CALL', included: false };
  const houses = [official, uploaded, manual, avoid];
  const before = JSON.stringify(houses);
  const changes = [];
  const controller = createAddressVisibilityController({ onChange: hidden => changes.push(hidden) });
  assert.deepEqual(houses.filter(controller.isVisible).map(h => h.id), ['gis', 'upload', 'manual', 'avoid']);
  controller.setHidden(true);
  assert.deepEqual(houses.filter(controller.isVisible).map(h => h.id), ['upload', 'manual', 'avoid']);
  controller.setHidden(true);
  assert.deepEqual(changes, [true], 'Reapplying the same setting does not rerender');
  controller.setHidden(false);
  assert.deepEqual(houses.filter(controller.isVisible).map(h => h.id), ['gis', 'upload', 'manual', 'avoid']);
  assert.deepEqual(changes, [true, false]);
  assert.equal(JSON.stringify(houses), before, 'Addresses, assignment and exclusion state are never rewritten');
});

test('browser preference survives reload and applies to new automatic loads', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const first = createAddressVisibilityController({ storage });
  first.setHidden(true);
  const restored = createAddressVisibilityController({ storage });
  assert.equal(restored.isHidden(), true);
  assert.equal(restored.isVisible({ ...official, id: 'new-gis' }), false);
  assert.equal(restored.isVisible({ ...official, bulkImported: true }), true);
  restored.setHidden(false);
  assert.equal(createAddressVisibilityController({ storage }).isHidden(), false);
});

test('blocked browser storage never prevents display changes', () => {
  const storage = { getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); } };
  const controller = createAddressVisibilityController({ storage });
  assert.equal(controller.isHidden(), false);
  controller.setHidden(true);
  assert.equal(controller.isVisible(official), false);
  controller.setHidden(false);
  assert.equal(controller.isVisible(official), true);
});

test('source counts include hidden assigned homes and keep avoid counts separate', () => {
  assert.deepEqual(addressVisibilityCounts([official, uploaded, manual, { ...official, avoid: true }]), {
    automatic: 1, uploadedOrManual: 2, avoid: 1
  });
});
