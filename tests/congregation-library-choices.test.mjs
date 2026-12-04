import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTerritoriesByName, deletionProblem } from '../territories/backup-merge-model.js';
import { libraryChoice, createLibraryManager } from '../territories/library-management-model.js';

const hallId = '17';
const east = 'Eastlake Spanish - Thornton', north = 'Northglenn';
const key = id => JSON.stringify([hallId, id]);
const version = (id, congregation, time = 1, territoryId = id) => ({
  id: JSON.stringify(['plan', id, 0]), key: key(territoryId), hallId, congregation, time,
  territory: { id: territoryId, name: 'T-01', congregation }, houses: [{ id: `home-${id}`, address: '1 Example Street', included: true, territoryId }]
});
const group = (...versions) => ({ key: versions[0].key, versions });
const choice = (id, selected, updatedAt = 10, extra = {}) => ({
  id, recordType: 'territory-name-choice', hallId, normalizedName: 'T-01',
  territoryKey: selected.key, versionId: selected.id, updatedAt, ...extra
});
const plan = (id, congregation, territories) => ({ id, recordType: 'territory-plan', hallId, congregation, territories });

test('two congregations can each keep T-01 without changing the other congregation', () => {
  const eOld = version('east-old', east, 1, 'e'), eNew = version('east-new', east, 2, 'e');
  const nOld = version('north-old', north, 1, 'n'), nNew = version('north-new', north, 2, 'n');
  const groups = [group(eNew, eOld), group(nNew, nOld)];
  const records = new Map([
    ['east', choice('east', eOld, 10, { congregation: '  EASTLAKE   Spanish - Thornton  ', hiddenVersionIds: [eNew.id] })],
    ['north', choice('north', nNew, 20, { congregation: north, hiddenVersionIds: [nOld.id] })]
  ]);
  const before = JSON.stringify(groups);
  const eastGroups = groupTerritoriesByName(groups, records, hallId, new Map(), east);
  const northGroups = groupTerritoriesByName(groups, records, hallId, new Map(), north);
  assert.deepEqual(eastGroups.map(item => item.versions.map(v => v.id)), [[eOld.id]]);
  assert.deepEqual(northGroups.map(item => item.versions.map(v => v.id)), [[nNew.id]]);
  assert.equal(eastGroups[0].nameChoiceSaved, true);
  assert.equal(northGroups[0].nameChoiceSaved, true);
  assert.equal(JSON.stringify(groups), before, 'Source history is unchanged');
});

test('legacy choices are honored only when their chosen version belongs to the scoped group', () => {
  const eOld = version('east-old', east, 1, 'e'), eNew = version('east-new', east, 2, 'e');
  const n = version('north', north, 3, 'n');
  const records = new Map([
    ['legacy-east', choice('legacy-east', eOld, 10)],
    ['legacy-north', choice('legacy-north', n, 20, { hiddenVersionIds: [eOld.id, eNew.id] })]
  ]);
  const result = groupTerritoriesByName([group(eNew, eOld), group(n)], records, hallId, new Map(), east);
  assert.equal(result.length, 1);
  assert.equal(result[0].keptVersionId, eOld.id);
  assert.equal(result[0].versions.length, 2);
});

test('legacy key-only choices stay within their congregation and missing versions do not fall back by key', () => {
  const e = version('east', east), n = version('north', north);
  const records = new Map([
    ['key-only', { ...choice('key-only', e), versionId: '' }],
    ['missing', choice('missing', e, 20, { versionId: 'unavailable-version' })]
  ]);
  const result = groupTerritoriesByName([group(e), group(n)], records, hallId, new Map(), east);
  assert.equal(result[0].nameChoiceSaved, true);
  assert.equal(result[0].keptVersionId, '');
  const outside = groupTerritoriesByName([group(n)], records, hallId, new Map(), north);
  assert.equal(outside[0].nameChoiceSaved, false);
});

test('library choice resolves legacy ownership from a mixed saved plan per territory', () => {
  const e = version('mixed', east, 1, 'e'), n = version('north', north);
  const records = new Map([
    ['mixed', plan('mixed', north, [e.territory])],
    ['north', plan('north', north, [n.territory])],
    ['east-choice', choice('east-choice', e, 10)],
    ['north-choice', choice('north-choice', n, 20, { congregation: north })]
  ]);
  assert.equal(libraryChoice(records, hallId, ' t-01 ', ' EASTLAKE  SPANISH - THORNTON ').id, 'east-choice');
  assert.equal(libraryChoice(records, hallId, 'T-01', north).id, 'north-choice');
  assert.equal(libraryChoice(records, hallId, 'T-01', 'Third congregation'), null);
});

test('explicit whole-hall callers keep the earlier grouping and lookup behavior', () => {
  const e = version('east', east), n = version('north', north, 2);
  const records = new Map([['choice', choice('choice', e, 10, { congregation: east })]]);
  const result = groupTerritoriesByName([group(e), group(n)], records, hallId);
  assert.equal(result.length, 1);
  assert.equal(result[0].versions.length, 2);
  assert.equal(result[0].keptVersionId, e.id);
  assert.equal(libraryChoice(records, hallId, 'T-01').id, 'choice');
});

test('same-name kept backups remain protected separately for each congregation', () => {
  const e = version('east', east), n = version('north', north);
  const ePlan = plan('east', east, [e.territory]), nPlan = plan('north', north, [n.territory]);
  const records = new Map([
    ['east', ePlan], ['north', nPlan],
    ['east-choice', choice('east-choice', e, 10, { congregation: east })],
    ['north-choice', choice('north-choice', n, 20, { congregation: north })]
  ]);
  assert.match(deletionProblem(ePlan, records, null), /kept territory version/);
  assert.match(deletionProblem(nPlan, records, null), /kept territory version/);
});

test('library operations write congregation ownership and reject another active congregation', async () => {
  const records = new Map(), writes = [];
  let congregation = east;
  const host = { isAdmin: () => true, status: () => 'ready', hall: () => ({ id: hallId, name: 'Example Hall' }),
    capture: () => ({ hallId, congregation, sessionScope: 'congregation' }), records: () => records,
    saveSnapshot: async (snapshot) => { records.set('copy', plan('copy', snapshot.congregation, snapshot.territories)); return 'copy'; },
    writeChoice: async (id, name, territoryKey, details) => {
      const result = { id: `choice-${writes.length}`, recordType: 'territory-name-choice', hallId: id, normalizedName: name,
        territoryKey, updatedAt: writes.length + 10, ...details };
      writes.push(result); records.set(result.id, result); return result;
    }
  };
  const manager = createLibraryManager(host), e = version('east', east);
  await manager.keep(e);
  assert.equal(writes[0].congregation, east);
  const kept = version('copy', east, 2, e.territory.id);
  await manager.removeOthers(group(kept, e));
  assert.equal(writes[1].congregation, east);
  assert.deepEqual(writes[1].hiddenVersionIds, [e.id]);
  congregation = north;
  await assert.rejects(manager.keep(e), /congregation/);
  await assert.rejects(manager.removeOthers(group(kept, e)), /congregation/);
  assert.equal(writes.length, 2);
});
