import test from 'node:test';
import assert from 'node:assert/strict';
import { collectSavedTerritories } from '../territories/saved-territories-model.js';
import { filterCongregationSourceRecords, filterCongregationGroups, sessionContentStamp } from '../territories/meeting-session-model.js';
import { createMeetingSessionManager } from '../territories/meeting-session-service.js';
import { currentWorkFor, readPlanAddresses, readPlanTerritories } from '../territories/saved-work-model.js';
import { chooseMeetingPlan, latestMeetingBoundary } from '../territories/meeting-place-model.js';

const copy = value => JSON.parse(JSON.stringify(value));
const east = 'Eastlake Spanish - Thornton', north = 'Northglenn', hallId = '17';
const shape = { type: 'Polygon', coordinates: [[[-105.02,39.57],[-105,39.57],[-105,39.59],[-105.02,39.59],[-105.02,39.57]]] };
const versionId = (source, id, index = 0) => JSON.stringify([source, id, index]);
const home = (id, territoryId, number = 100) => ({ id, address: `${number} Example Street, Test City, CO 80000`,
  lat: 39.58, lng: -105.01, included: true, avoid: false, territoryId });
const territory = (id, owner, extra = {}) => ({ id, name: 'T-01', geometry: copy(shape), houseIds: [`${id}-home`],
  ...(owner ? { congregation: owner } : {}), ...extra });
const manifest = retiredVersionIds => ({ schemaVersion: 1, operationId: 'organization-qa', retiredVersionIds });
function addPlan(records, id, owner, territories, houses = [], extra = {}) {
  const chunkIds = houses.length ? [`${id}-chunk`] : [];
  const record = { id, recordType: 'territory-plan', hallId, congregation: owner, saveKind: 'work',
    sessionScope: 'congregation', updatedAt: 1, territories: copy(territories), chunkIds,
    houseCount: houses.length, ...extra };
  records.set(id, record);
  if (houses.length) records.set(chunkIds[0], { id: chunkIds[0], recordType: 'territory-plan-chunk', planId: id, houses: copy(houses) });
  return record;
}
const collect = (records, readSnapshot = async () => { throw Error('Unexpected PDF read'); }) =>
  collectSavedTerritories({ records, hallId, readSnapshot });

test('retirement skips exact plan indices before geometry and home decoding', async () => {
  const records = new Map();
  addPlan(records, 'mixed', east, [territory('retired', null, { geometryJson: '{invalid' }), territory('retained', east)],
    [home('retired-home', 'retired'), home('retained-home', 'retained', 200)], { sessionScope: 'meeting-place' });
  addPlan(records, 'broken-old', east, [territory('broken', east)], [], { chunkIds: ['missing'], houseCount: 1 });
  addPlan(records, 'organization', north, [], [], { congregationOrganization: manifest([
    versionId('plan', 'mixed', 0), versionId('plan', 'broken-old', 0)
  ]) });
  const before = copy([...records]);
  const result = await collect(records);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.groups.flatMap(group => group.versions.map(version => version.id)), [versionId('plan', 'mixed', 1)]);
  assert.deepEqual(result.groups[0].versions[0].houses.map(house => house.id), ['retained-home']);
  assert.deepEqual([...records], before, 'Retirement never edits the source backups');
});

test('retired PDF and original versions are skipped before fetching snapshots', async () => {
  const records = new Map();
  records.set('archive', { id: 'archive', recordType: 'territory-pdf', hallId, congregation: east,
    territoryId: 'old', territoryName: 'T-01', snapshotFlavor: 'latest', originalPdf: { snapshotFlavor: 'original' } });
  addPlan(records, 'organization', north, [], [], { congregationOrganization: manifest([versionId('pdf', 'archive')]) });
  const reads = [];
  const readSnapshot = async record => {
    reads.push(record.snapshotFlavor);
    if (record.snapshotFlavor === 'latest') throw Error('Retired snapshot must not be fetched');
    return { hall: { id: hallId }, congregation: east, territory: territory('old', east), houses: [home('old-home', 'old')] };
  };
  const result = await collect(records, readSnapshot);
  assert.deepEqual(reads, ['original']);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.groups.flatMap(group => group.versions.map(version => version.source)), ['original']);
  records.get('organization').congregationOrganization.retiredVersionIds.push(versionId('original', 'archive'));
  reads.length = 0;
  const reset = await collect(records, readSnapshot);
  assert.deepEqual(reads, []);
  assert.deepEqual(reset.groups, []);
  assert.deepEqual(reset.issues, []);
});

test('a retirement from another hall or a deleted manifest cannot suppress this hall', async () => {
  const records = new Map();
  addPlan(records, 'active', north, [territory('north', north)], [home('north-home', 'north')]);
  addPlan(records, 'elsewhere', east, [], [], { hallId: '18', congregationOrganization: manifest([versionId('plan', 'active')]) });
  addPlan(records, 'deleted', east, [], [], { deletedAt: 1, congregationOrganization: manifest([versionId('plan', 'active')]) });
  assert.equal((await collect(records)).groups[0].versions[0].recordId, 'active');
});

test('recovery backups and address-only plans do not contribute automatic territory versions', async () => {
  const records = new Map();
  const recovery = addPlan(records, 'recovery', east, [territory('old', east)], [home('old-home', 'old')],
    { organizationBackup: true, saveKind: 'backup' });
  addPlan(records, 'damaged-recovery', east, [], [], { organizationBackup: true, saveKind: 'backup', territoriesJson: '{invalid' });
  const addressOnly = addPlan(records, 'old-addresses', east, [], [], { chunkIds: ['missing'], houseCount: 40 });
  const result = await collect(records);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(readPlanTerritories(recovery).map(item => item.id), ['old']);
  assert.deepEqual(readPlanAddresses(recovery, records).map(item => item.id), ['old-home'], 'Explicit recovery still reads the original saved addresses');
  assert.throws(() => readPlanAddresses(addressOnly, records), /incomplete/, 'Opening a full damaged plan still validates its address chunks');
});

test('foreign manifests survive congregation filtering without decoding unrelated data', async () => {
  const records = new Map();
  addPlan(records, 'old-east', east, [territory('old-east', east)], [], { chunkIds: ['missing-old'], houseCount: 1 });
  const foreign = addPlan(records, 'north-organization', north, [territory('north', north)], [], {
    chunkIds: ['missing-north'], houseCount: 1, congregationOrganization: manifest([versionId('plan', 'old-east')])
  });
  const before = copy(foreign);
  const scoped = filterCongregationSourceRecords(records, east);
  assert.ok(scoped.has(foreign.id), 'The other congregation can still supply the retirement decision');
  assert.notEqual(scoped.get(foreign.id), foreign, 'The projection does not mutate a saved record');
  const result = await collect(scoped);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(foreign, before);
  assert.equal((await collect(filterCongregationSourceRecords(records, north))).issues.length, 1,
    'A broken active Northglenn source still blocks Northglenn; it is not silently hidden');
});

test('a congregation reset retires its old accepted boundary and allows later approvals', () => {
  const records = new Map();
  const boundary = (id, congregation, updatedAt) => ({ id, recordType: 'territory-boundary', hallId,
    congregation, meetingPlaceBoundary: true, boundary: copy(shape), updatedAt });
  records.set('east-old-boundary', boundary('east-old-boundary', east, 10));
  records.set('north-boundary', boundary('north-boundary', north, 20));
  addPlan(records, 'organization', north, [], [], { createdAt: 30, updatedAt: 100,
    congregationOrganization: { ...manifest([]), resets: [{ congregation: east, versionIds: [] }] } });
  assert.equal(latestMeetingBoundary(records, hallId, east), null);
  assert.equal(latestMeetingBoundary(records, hallId, north).record.id, 'north-boundary');
  records.set('east-equal-boundary', boundary('east-equal-boundary', east, 30));
  assert.equal(latestMeetingBoundary(records, hallId, east), null, 'A boundary at the reset time is still retired');
  records.set('east-new-boundary', boundary('east-new-boundary', east, 40));
  assert.equal(latestMeetingBoundary(records, hallId, east).record.id, 'east-new-boundary',
    'Updating reset-record metadata later does not invalidate a newly approved boundary');
  addPlan(records, 'other-hall-reset', east, [], [], { hallId: '18', createdAt: 200,
    congregationOrganization: { ...manifest([]), resets: [{ congregation: east, versionIds: [] }] } });
  addPlan(records, 'deleted-reset', east, [], [], { deletedAt: 300, createdAt: 300,
    congregationOrganization: { ...manifest([]), resets: [{ congregation: east, versionIds: [] }] } });
  assert.equal(latestMeetingBoundary(records, hallId, east).record.id, 'east-new-boundary');
});

function organizedFixture() {
  const records = new Map();
  const oldNorth = territory('north', null), oldEast = territory('east', null, { name: 'T-02' });
  const northHome = home('north-home', 'north'), eastHome = home('east-home', 'east', 200);
  addPlan(records, 'north-earlier', north, [oldNorth], [northHome]);
  addPlan(records, 'mixed', east, [oldNorth, oldEast], [northHome, eastHome], { sessionScope: 'meeting-place', updatedAt: 2 });
  addPlan(records, 'recovery', east, [oldNorth, oldEast], [northHome, eastHome],
    { saveKind: 'backup', organizationBackup: true, updatedAt: 50 });
  addPlan(records, 'north-organized', north, [territory('north', north, { name: 'NG-01' })], [northHome], {
    updatedAt: 20, congregationOrganization: manifest([
      versionId('plan', 'north-earlier'), versionId('plan', 'mixed', 0), versionId('plan', 'mixed', 1)
    ])
  });
  addPlan(records, 'east-reset', east, [], [], { updatedAt: 20 });
  let current = { hallId, hallName: 'Shared meeting place', congregation: east, currentPlanId: 'east-reset',
    sessionScope: 'congregation', generation: 1, editId: null, editing: false, houses: [], territories: [], boundary: null };
  const saved = [];
  const manager = createMeetingSessionManager({
    isAdmin: () => true, status: () => 'ready', capture: () => copy(current), records: () => records,
    hall: () => ({ id: hallId, name: 'Shared meeting place' }), readSnapshot: async () => { throw Error('Unexpected PDF'); },
    confirm: () => true, askName: () => 'Eastlake work', message() {},
    saveSnapshot: async draft => { saved.push(copy(draft)); return `saved-${saved.length}`; },
    apply: (draft, stamp) => { assert.equal(stamp, sessionContentStamp(current)); current = copy(draft); }
  });
  return { records, manager, saved, get current() { return current; } };
}

test('the saved empty Eastlake workspace stays empty through loading, save, register and duplicate review', async () => {
  const fixture = organizedFixture(), before = copy([...fixture.records]);
  assert.equal(currentWorkFor([...fixture.records.values()], hallId, east).id, 'east-reset');
  assert.equal(chooseMeetingPlan(fixture.records, hallId, east).plan.id, 'east-reset');
  assert.deepEqual(readPlanAddresses(fixture.records.get('east-reset'), fixture.records), []);
  await fixture.manager.save();
  assert.deepEqual(fixture.saved[0].houses, []);
  assert.deepEqual(fixture.saved[0].territories, []);
  assert.deepEqual((await fixture.manager.registerSnapshot()).rows, []);
  assert.deepEqual((await fixture.manager.reviewDuplicates()).territories, []);
  const all = await collect(fixture.records);
  assert.deepEqual(all.groups.flatMap(group => group.versions.map(version => version.territory.id)), ['north']);
  assert.deepEqual(filterCongregationGroups(all.groups, east), []);
  assert.deepEqual(filterCongregationGroups(all.groups, north)[0].versions[0].houses.map(house => house.id), ['north-home']);
  assert.deepEqual([...fixture.records], before, 'Northglenn and original mixed backups remain unchanged');
});

test('Eastlake can reuse an old territory name after reset without reviving its previous addresses', async () => {
  const fixture = organizedFixture();
  fixture.current.territories.push(territory('east-new', east));
  fixture.current.houses.push({ ...home('east-new-home', 'east-new', 300), congregation: east });
  await fixture.manager.save();
  assert.deepEqual(fixture.saved[0].territories.map(item => [item.id, item.name]), [['east-new', 'T-01']]);
  assert.deepEqual(fixture.saved[0].houses.map(item => item.id), ['east-new-home']);
  assert.deepEqual(readPlanAddresses(fixture.records.get('north-organized'), fixture.records).map(item => item.id), ['north-home']);
});
