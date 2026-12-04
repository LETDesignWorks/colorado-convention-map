import test from 'node:test';
import assert from 'node:assert/strict';
import { congregationTerritoryPrefix, nextAvailableTerritoryName } from '../territories/congregation-names.js';

const hall = { id: '17', number: 17, markerLabel: '17', congregations: ['Northglenn', 'Eastlake Spanish - Thornton'] };

test('location 17 gives Northglenn and Eastlake Spanish separate recognizable defaults', () => {
  assert.equal(congregationTerritoryPrefix(hall, 'Northglenn'), 'KH17-NG');
  assert.equal(congregationTerritoryPrefix(hall, 'Eastlake Spanish - Thornton'), 'KH17-ES');
  assert.equal(congregationTerritoryPrefix(hall, 'North Glenn'), 'KH17-NG');
  assert.equal(congregationTerritoryPrefix(hall, ' East Lake Spanish '), 'KH17-ES');
  assert.equal(congregationTerritoryPrefix(hall, 'Welby Hills - Thornton'), 'KH17-WH');
});

test('language remains part of the prefix and a locality suffix does not', () => {
  const sharedHall = { number: 2 };
  assert.equal(congregationTerritoryPrefix(sharedHall, 'Sloans Lake English - Denver'), 'KH2-SLE');
  assert.equal(congregationTerritoryPrefix(sharedHall, 'Sloans Lake Spanish - Denver'), 'KH2-SLS');
  assert.equal(congregationTerritoryPrefix(sharedHall, 'Sloans Lake Spanish — Denver'), 'KH2-SLS');
  assert.equal(congregationTerritoryPrefix(sharedHall, 'Sloans Lake (Spanish)'), 'KH2-SLS');
  assert.equal(congregationTerritoryPrefix({ number: 18 }, 'Eastlake Spanish'), 'KH18-ES');
});

test('prefixes support custom markers, accents, and missing context within the input limit', () => {
  assert.equal(congregationTerritoryPrefix({ markerLabel: 'KH17' }, 'Northglenn Congregation'), 'KH17-NG');
  assert.equal(congregationTerritoryPrefix({ markerLabel: 'M-2' }, 'Español Central'), 'KHM2-EC');
  assert.equal(congregationTerritoryPrefix({ id: '17' }, 'Eastlake Spanish'), 'KH17-ES');
  assert.equal(congregationTerritoryPrefix(null, ''), 'KH-T');
  assert.ok(congregationTerritoryPrefix({ markerLabel: 'MEETING-PLACE-123456' }, 'One Two Three Four Five').length <= 12);
});

test('deleted number gaps cannot cause a duplicate default name', () => {
  const territories = [{ name: 'KH17-NG-01' }, { name: 'KH17-NG-03' }];
  assert.equal(nextAvailableTerritoryName('KH17-NG', territories), 'KH17-NG-02');
  assert.equal(nextAvailableTerritoryName('KH17-NG', territories, { start: 3 }), 'KH17-NG-04');
  assert.equal(nextAvailableTerritoryName('KH17-NG', territories, { start: 5 }), 'KH17-NG-05');
});

test('another congregation does not consume numbers, while unlabeled legacy names stay reserved', () => {
  const territories = [
    { name: 'T-01', congregation: 'Northglenn' },
    { name: 'T-02', congregation: 'Eastlake Spanish' },
    { name: 'T-03' },
    { name: 'T-04', congregation: 'Third Congregation' },
  ];
  assert.equal(nextAvailableTerritoryName('T', territories, { congregation: 'Eastlake Spanish' }), 'T-01');
  assert.equal(nextAvailableTerritoryName('T', territories, { start: 2, congregation: 'Eastlake Spanish' }), 'T-04');
  assert.equal(nextAvailableTerritoryName('T', territories), 'T-05');
});

test('normalization handles user casing and spacing without merging distinct owners', () => {
  const territories = [
    { name: ' kh17-es-01 ', congregation: ' Eastlake   Spanish ' },
    { name: 'KH17-ES-02', congregation: 'East Lake Spanish' },
  ];
  assert.equal(nextAvailableTerritoryName(' kh17-es ', territories, { congregation: 'eastlake spanish' }), 'KH17-ES-02');
});

test('custom prefixes and existing saved names are preserved', () => {
  const territories = [{ id: 'old', name: 'N-01', congregation: 'Northglenn' }, { id: 'other', name: 'Custom Name' }];
  const before = JSON.stringify(territories);
  assert.equal(nextAvailableTerritoryName('My Prefix', territories), 'MY PREFIX-01');
  assert.equal(nextAvailableTerritoryName(congregationTerritoryPrefix(hall, 'Northglenn'), territories), 'KH17-NG-01');
  assert.equal(JSON.stringify(territories), before);
});

test('several generated names remain unique with gaps and counts above 99', () => {
  const territories = [{ name: 'T-99' }, { name: 'T-101' }];
  for (let index = 99; index < 102; index += 1) {
    territories.push({ name: nextAvailableTerritoryName('T', territories, { start: index }) });
  }
  assert.deepEqual(territories.slice(2).map(territory => territory.name), ['T-100', 'T-102', 'T-103']);
  assert.equal(new Set(territories.map(territory => territory.name)).size, territories.length);
  assert.equal(nextAvailableTerritoryName('', [], { start: Number.NaN }), 'T-01');
  assert.equal(nextAvailableTerritoryName('T', [], { start: -4 }), 'T-01');
});
