import test from 'node:test';
import assert from 'node:assert/strict';
import { latestWork, currentWorkFor } from '../territories/saved-work-model.js';
import { chooseMeetingPlan, latestMeetingBoundary } from '../territories/meeting-place-model.js';
import { congregationKey, versionCongregation, filterCongregationGroups, scopedLibraryRecords,
  assembleMeetingSession, withSessionTerritories, sessionContentStamp } from '../territories/meeting-session-model.js';
import { createMeetingSessionManager } from '../territories/meeting-session-service.js';
import { groupTerritoriesByName } from '../territories/backup-merge-model.js';

const copy = value => JSON.parse(JSON.stringify(value));
const shape = { type: 'Polygon', coordinates: [[[-105.02,39.57],[-105,39.57],[-105,39.59],[-105.02,39.59],[-105.02,39.57]]] };
const home = (id, territoryId = null, extra = {}) => ({ id, address: `${id} Example Street`, lat: 39.58, lng: -105.01,
  included: true, avoid: false, territoryId, ...extra });
const territory = (id, congregation, extra = {}) => ({ id, name: 'Territory 1', congregation, geometry: copy(shape), houseIds: [], ...extra });
const workspace = (congregation = 'Eastlake Spanish', extra = {}) => ({ hallId: '17', hallName: 'Shared meeting place', congregation,
  sessionScope: 'congregation', generation: 1, editId: null, editing: false, houses: [], territories: [], boundary: copy(shape), ...extra });
const plan = (id, congregation, extra = {}) => ({ id, recordType: 'territory-plan', saveKind: 'work', sessionScope: 'congregation',
  hallId: '17', hallName: 'Shared meeting place', congregation, updatedAt: 10, ...extra });
const version = (id, congregation, extra = {}) => ({ id: `version-${id}`, key: `key-${id}`, hallId: '17', congregation,
  source: 'plan', recordId: `plan-${id}`, territory: territory(id, congregation), houses: [home(id, id)], time: 10, ...extra });
const rawGroup = (...versions) => ({ key: versions[0].key, versions });

test('latest work retains each congregation alongside a legacy whole-location snapshot', () => {
  const records = [plan('east-old', 'Eastlake Spanish'), plan('east-current', 'Eastlake Spanish', { updatedAt: 20 }),
    plan('north', 'Northglenn'), plan('third', 'Third congregation'),
    plan('legacy', 'Northglenn', { sessionScope: 'meeting-place', updatedAt: 100 }),
    plan('deleted', 'Eastlake Spanish', { deletedAt: 200, updatedAt: 200 })];
  assert.deepEqual(latestWork(records).map(item => item.id).sort(), ['east-current', 'legacy', 'north', 'third']);
  assert.equal(currentWorkFor(records, '17', ' eastlake   spanish ').id, 'east-current');
  assert.equal(currentWorkFor(records, '17', 'Northglenn').id, 'north');
  assert.equal(currentWorkFor(records, '17', 'New congregation'), null);
});

test('automatic loading never selects a mixed meeting-place snapshot or another congregation', () => {
  const legacy = plan('legacy-all', 'Eastlake Spanish', { sessionScope: 'meeting-place', updatedAt: 100 });
  const oldSingle = plan('old-single', 'Northglenn', { sessionScope: undefined, saveKind: undefined, addressSetMode: true });
  const records = new Map([legacy, oldSingle].map(record => [record.id, record]));
  assert.equal(chooseMeetingPlan(records, '17', 'Eastlake Spanish'), null);
  assert.equal(currentWorkFor([legacy], '17', 'Eastlake Spanish'), null);
  assert.equal(chooseMeetingPlan(records, '17', 'Northglenn').plan.id, 'old-single');
  assert.equal(chooseMeetingPlan(records, '17', 'Northglenn').legacy, true);
  const exact = plan('north-current', 'Northglenn', { sessionScope: undefined });
  records.set(exact.id, exact);
  assert.equal(chooseMeetingPlan(records, '17', 'Northglenn').plan.id, 'north-current');
});

test('a congregation never loads another congregation’s newer approved boundary', () => {
  const boundary = (id, congregation, updatedAt) => ({ id, recordType: 'territory-boundary', hallId: '17', congregation,
    meetingPlaceBoundary: true, boundary: copy(shape), updatedAt });
  const records = new Map([boundary('east-boundary', 'Eastlake Spanish', 10), boundary('north-boundary', 'Northglenn', 100)].map(record => [record.id, record]));
  assert.equal(latestMeetingBoundary(records, '17', 'eastlake   spanish').record.id, 'east-boundary');
  assert.equal(latestMeetingBoundary(records, '17', 'Third congregation'), null);
});

test('raw versions are separated by their congregation before equal territory names are grouped', () => {
  const east = version('east-1', 'Eastlake Spanish'), north = version('north-1', 'Northglenn', { time: 20 });
  const all = [rawGroup(east), rawGroup(north)], before = copy(all);
  const eastGroups = groupTerritoriesByName(filterCongregationGroups(all, 'eastlake   spanish'), new Map(), '17', new Map(), 'Eastlake Spanish');
  const northGroups = groupTerritoriesByName(filterCongregationGroups(all, 'Northglenn'), new Map(), '17', new Map(), 'Northglenn');
  assert.equal(eastGroups.length, 1); assert.equal(eastGroups[0].versions.length, 1);
  assert.equal(eastGroups[0].versions[0].territory.id, 'east-1');
  assert.equal(northGroups[0].versions[0].territory.id, 'north-1');
  assert.deepEqual(all, before);
  assert.equal(congregationKey(' Eastlake  Spanish '), 'EASTLAKE SPANISH');
  assert.equal(versionCongregation({ congregation: 'Wrong parent', territory: { congregation: 'Northglenn' } }), 'Northglenn');
});

test('filtering a historical group discards another congregation’s keep selection', () => {
  const east = version('east-1', 'Eastlake Spanish'), north = version('north-1', 'Northglenn');
  const mixed = { ...rawGroup(north, east), nameBucket: 'TERRITORY 1', keptVersionId: north.id, nameChoiceSaved: true };
  const filtered = filterCongregationGroups([mixed], 'Eastlake Spanish')[0];
  assert.deepEqual(filtered.versions.map(item => item.id), [east.id]);
  assert.equal(filtered.keptVersionId, ''); assert.equal(filtered.nameChoiceSaved, false);
  assert.equal(filtered.key, east.key);
});

test('new choices and compatible legacy choices are restricted to the selected congregation', () => {
  const east = version('east-1', 'Eastlake Spanish');
  const records = new Map([
    ['plain', { recordType: 'territory-plan' }],
    ['east', { recordType: 'territory-name-choice', congregation: 'Eastlake Spanish' }],
    ['north', { recordType: 'territory-name-choice', congregation: 'Northglenn' }],
    ['legacy-east', { recordType: 'territory-name-choice', versionId: east.id, territoryKey: east.key }],
    ['legacy-north', { recordType: 'territory-name-choice', versionId: 'foreign-version', territoryKey: east.key }],
    ['legacy-key', { recordType: 'territory-name-choice', territoryKey: east.key }]
  ]);
  assert.deepEqual([...scopedLibraryRecords(records, [rawGroup(east)], 'Eastlake Spanish').keys()], ['plain', 'east', 'legacy-east', 'legacy-key']);
});

test('a congregation save cannot import the other congregation’s identically named territory', () => {
  const east = version('east-1', 'Eastlake Spanish'), north = version('north-1', 'Northglenn', { time: 20 });
  const mixedGroup = { ...rawGroup(north, east), nameBucket: 'TERRITORY 1' };
  const current = workspace('Eastlake Spanish', { houses: [home('new-upload')] });
  const saved = assembleMeetingSession(current, [mixedGroup]);
  assert.equal(saved.sessionScope, 'congregation');
  assert.deepEqual(saved.territories.map(item => item.id), ['east-1']);
  assert.deepEqual(saved.houses.map(item => item.id).sort(), ['east-1', 'new-upload']);
  assert.ok(saved.houses.every(item => item.congregation === 'Eastlake Spanish'));
  assert.deepEqual(current.territories, []);
});

test('foreign explicit selections and mixed editable work fail before any replacement', () => {
  const current = workspace(), before = copy(current), foreign = version('north-1', 'Northglenn');
  assert.throws(() => assembleMeetingSession(current, [], { selected: foreign }), /another congregation/);
  assert.deepEqual(current, before);
  assert.throws(() => assembleMeetingSession(workspace('Eastlake Spanish', { territories: [territory('north-1', 'Northglenn')] }), []), /another congregation/);
  assert.throws(() => assembleMeetingSession(workspace('Eastlake Spanish', { houses: [home('north', null, { congregation: 'Northglenn' })] }), []), /another congregation/);
});

test('a complete congregation session never replays an older whole-location base', () => {
  const current = workspace('Eastlake Spanish', { houses: [home('east-upload')] });
  const base = workspace('Northglenn', { sessionScope: 'meeting-place', houses: [home('north', 'north-1')], territories: [territory('north-1', 'Northglenn')] });
  const saved = assembleMeetingSession(current, [], { base });
  assert.deepEqual(saved.houses.map(item => item.id), ['east-upload']); assert.equal(saved.territories.length, 0);
});

test('deletion and current edits only affect the selected congregation in an all-location view', () => {
  const east = version('east-1', 'Eastlake Spanish'), north = version('north-1', 'Northglenn');
  const groups = [east, north].map(item => ({ ...rawGroup(item), nameBucket: 'TERRITORY 1' }));
  const deleted = workspace('Eastlake Spanish', { removedTerritoryNames: ['TERRITORY 1', 'ID:east-1'] });
  assert.deepEqual(withSessionTerritories(groups, deleted).map(group => group.versions[0].territory.id), ['north-1']);
  const edited = workspace('Eastlake Spanish', { houses: [home('new-east', 'east-1')], territories: [territory('east-1', 'Eastlake Spanish')] });
  const shown = withSessionTerritories(groups, edited);
  assert.equal(shown.length, 2);
  assert.equal(shown.find(group => group.versions[0].territory.id === 'east-1').versions[0].source, 'session');
  assert.equal(shown.find(group => group.versions[0].territory.id === 'north-1').versions[0].source, 'plan');
});

function serviceFixture(extra = {}) {
  let current = workspace('Eastlake Spanish', { houses: [home('upload')], ...extra });
  const east = plan('east-plan', 'Eastlake Spanish', { territories: [territory('east-1', 'Eastlake Spanish')], chunkIds: ['east-chunk'], houseCount: 1 });
  const north = plan('north-plan', 'Northglenn', { territories: [territory('north-1', 'Northglenn')], chunkIds: ['north-chunk'], houseCount: 1, updatedAt: 20 });
  const records = new Map([east, north,
    { id: 'east-chunk', recordType: 'territory-plan-chunk', planId: east.id, houses: [home('east', 'east-1')] },
    { id: 'north-chunk', recordType: 'territory-plan-chunk', planId: north.id, houses: [home('north', 'north-1')] }
  ].map(record => [record.id, record]));
  const saved = [], opened = [];
  const host = { isAdmin: () => true, status: () => 'ready', capture: () => copy(current), records: () => records,
    hall: () => ({ id: '17', name: 'Shared meeting place' }), readSnapshot: async () => { throw Error('Unexpected archive'); },
    readBase: () => { throw Error('A complete congregation session must not read an older mixed base'); },
    confirm: () => true, confirmVersion: () => true, askName: () => 'Eastlake Spanish work', message() {},
    saveSnapshot: async (draft, options) => { saved.push({ draft: copy(draft), options }); return 'saved-east'; },
    apply: (draft, stamp) => { assert.equal(stamp, sessionContentStamp(current)); current = copy(draft); },
    editBoundary: id => opened.push(id) };
  return { manager: createMeetingSessionManager(host), saved, opened, records, get current() { return current; } };
}

test('the actual session service filters before grouping and saves congregation scope and provenance', async () => {
  const fixture = serviceFixture();
  await fixture.manager.save();
  assert.equal(fixture.saved.length, 1);
  const result = fixture.saved[0];
  assert.equal(result.options.sessionScope, 'congregation'); assert.equal(result.draft.sessionScope, 'congregation');
  assert.deepEqual(result.draft.territories.map(item => item.id), ['east-1']);
  assert.ok(!result.draft.houses.some(item => item.id === 'north'));
  assert.deepEqual(result.options.sourceVersionIds, [JSON.stringify(['plan', 'east-plan', 0])]);
  assert.equal(fixture.records.get('north-plan').territories[0].congregation, 'Northglenn');
});

test('editing, checkout and duplicate review operate only within the active congregation', async () => {
  const fixture = serviceFixture();
  await assert.rejects(fixture.manager.edit(version('north-1', 'Northglenn')), /another congregation/);
  assert.deepEqual(fixture.opened, []);
  const register = await fixture.manager.registerSnapshot();
  assert.equal(register.congregation, 'Eastlake Spanish');
  assert.deepEqual(register.rows.map(row => row.id), ['east-1']);
  const duplicates = await fixture.manager.reviewDuplicates();
  assert.deepEqual(duplicates.territories.map(item => item.id), ['east-1']);
  await assert.rejects(fixture.manager.reviewDuplicates(version('north-1', 'Northglenn')), /another congregation/);
});

test('duplicate cleanup retains congregation scope so the next save cannot import another congregation', async () => {
  const fixture = serviceFixture({ houses: [home('copy-1', null, { address: '100 Example Street, Test City, CO 80000' }),
    home('copy-2', null, { address: '100 Example Street, Test City, CO 80000' })] });
  const review = await fixture.manager.reviewDuplicates();
  assert.ok(review.report.groups.length);
  const cleanup = await fixture.manager.repairDuplicates(review.token);
  assert.equal(cleanup.removed, 1);
  assert.equal(fixture.current.sessionScope, 'congregation');
  await fixture.manager.save();
  assert.equal(fixture.saved[0].draft.sessionScope, 'congregation');
  assert.deepEqual(fixture.saved[0].draft.territories.map(item => item.id), ['east-1']);
  assert.ok(!fixture.saved[0].draft.houses.some(item => item.id === 'north'));
});

test('unreadable unrelated sources cannot block a congregation save, checkout, or duplicate review', async () => {
  const fixture = serviceFixture();
  fixture.records.set('foreign-broken', plan('foreign-broken', 'Northglenn', { territoriesJson: '{invalid', chunkIds: ['missing'], houseCount: 1 }));
  fixture.records.set('foreign-pdf', { id: 'foreign-pdf', recordType: 'territory-pdf', hallId: '17', congregation: 'Northglenn', territoryId: 'north-bad' });
  await fixture.manager.save();
  assert.equal(fixture.saved.length, 1);
  assert.deepEqual((await fixture.manager.registerSnapshot()).rows.map(row => row.id), ['east-1']);
  assert.deepEqual((await fixture.manager.reviewDuplicates()).territories.map(item => item.id), ['east-1']);
});

test('unreadable selected-congregation sources still block saving instead of silently disappearing', async () => {
  const fixture = serviceFixture();
  fixture.records.set('own-broken', plan('own-broken', 'Eastlake Spanish', { territoriesJson: '{invalid' }));
  await assert.rejects(fixture.manager.save(), /this congregation could not be read/);
  assert.equal(fixture.saved.length, 0);
  assert.deepEqual(fixture.current.houses.map(item => item.id), ['upload']);
});

test('a legacy mixed source declaring this congregation remains subject to completeness checks', async () => {
  const fixture = serviceFixture();
  fixture.records.set('mixed-broken', plan('mixed-broken', 'Northglenn', { sessionScope: 'meeting-place',
    territories: [territory('east-legacy', 'Eastlake Spanish')], chunkIds: ['missing'], houseCount: 1 }));
  await assert.rejects(fixture.manager.save(), /this congregation could not be read/);
  assert.equal(fixture.saved.length, 0);
});
