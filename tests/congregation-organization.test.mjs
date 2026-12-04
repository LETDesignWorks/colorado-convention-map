import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCongregationOrganization, retiredCongregationVersionIds, filterOrganizedTerritoryGroups } from '../territories/congregation-organization-model.js';
import { assembleMeetingSession } from '../territories/meeting-session-model.js';

const copy = value => JSON.parse(JSON.stringify(value));
const east = 'Eastlake Spanish', north = 'Northglenn';
const shape = { type: 'Polygon', coordinates: [[[-105.02,39.57],[-105,39.57],[-105,39.59],[-105.02,39.59],[-105.02,39.57]]] };
const house = (id, territoryId = null, extra = {}) => ({ id, address: `${id} Example Street`, lat: 39.58, lng: -105.01,
  included: true, avoid: false, territoryId, ...extra });
const territory = (id, name = `Territory ${id}`, extra = {}) => ({ id, name, geometry: copy(shape), houseIds: [], ...extra });
const workspace = (congregation, extra = {}) => ({ hallId: '17', congregation, sessionScope: 'congregation',
  houses: [], territories: [], boundary: copy(shape), removedTerritoryNames: [], ...extra });
const version = (id, tid, congregation = east, extra = {}) => ({ id, key: JSON.stringify(['17', tid]), hallId: '17', congregation,
  source: 'plan', recordId: `record-${id}`, territory: territory(tid), houses: [house(tid, tid)], ...extra });
const input = extra => ({ hallId: '17', operationId: 'review-1', workspaces: [workspace(east), workspace(north)],
  versions: [version('v1', 'n1')], moves: [{ versionId: 'v1', relatedVersionIds: ['v1'], congregation: north }], ...extra });
const scope = (result, name) => result.drafts.find(draft => draft.congregation === name);

test('moving an explicitly selected legacy territory splits its container and preserves all other work', () => {
  const older = version('old-n1', 'n1', north, { territory: territory('n1', 'Old number') });
  const latest = version('new-n1', 'n1', east, { territory: territory('n1', 'Mixed number', { addressSource: 'uploaded', houseIds: ['101'] }),
    houses: [house('101', 'n1', { bulkImported: true, unit: 'A', notes: 'Older note' }), house('103', null, { avoid: true, included: false, avoidTerritoryId: 'n1', avoidSource: 'Saved warning' })] });
  const source = workspace(east, { territories: [copy(latest.territory), territory('e1')], houses: [
    house('101', 'n1', { bulkImported: true, unit: 'A', notes: 'Latest current note', contactPreference: 'Spanish', source: 'Uploaded workset' }),
    house('102', 'n1', { bulkImported: true, unit: 'B', notes: 'New address only in current work' }),
    house('103', null, { avoid: true, included: false, avoidTerritoryId: 'n1', avoidSource: 'Current warning' }),
    house('201', 'e1'), house('202') ] });
  const destination = workspace(north, { territories: [territory('n0', 'Existing Northglenn')], houses: [house('1', 'n0')] });
  const third = workspace('Third congregation', { territories: [territory('third')], houses: [house('301', 'third')] });
  const request = input({ workspaces: [source, destination, third], versions: [older, latest], moves: [
    { versionId: latest.id, relatedVersionIds: [latest.id, older.id], congregation: north, name: 'Northglenn 01' } ] });
  const before = copy(request), result = buildCongregationOrganization(request);
  assert.deepEqual(request, before, 'the review is pure and leaves original records untouched');
  assert.equal(result.drafts.length, 2);
  assert.deepEqual(scope(result, east).territories.map(item => item.id), ['e1']);
  assert.deepEqual(scope(result, east).houses.map(item => item.id).sort(), ['103', '201', '202']);
  assert.ok(scope(result, east).removedTerritoryNames.includes('ID:n1'));
  const target = scope(result, north), moved = target.territories.find(item => item.id === 'n1');
  assert.equal(moved.name, 'Northglenn 01'); assert.equal(moved.addressSource, 'uploaded');
  assert.deepEqual(moved.geometry, shape); assert.deepEqual(moved.houseIds, ['101']);
  assert.equal(target.houses.find(item => item.id === '102').territoryId, null);
  const current = target.houses.find(item => item.id === '101');
  assert.equal(current.notes, 'Latest current note'); assert.equal(current.unit, 'A');
  assert.equal(current.contactPreference, 'Spanish'); assert.equal(current.source, 'Uploaded workset');
  const warning = target.houses.find(item => item.id === '103');
  assert.equal(warning.avoid, true); assert.equal(warning.included, false); assert.equal(warning.territoryId, null);
  assert.match(warning.avoidSource, /Current warning/); assert.match(warning.avoidSource, /Saved warning/);
  assert.ok(target.houses.every(item => item.congregation === north));
  assert.deepEqual(new Set(result.organization.retiredVersionIds), new Set(['new-n1', 'old-n1']));
  assert.deepEqual(result.backups.find(item => item.congregation === east), source);
  assert.deepEqual(result.backups.find(item => item.congregation === north), destination);
  assert.equal(result.summary.movedTerritories, 1);
});

test('explicitly owned selected territory is removed from its actual mixed current container', () => {
  const selected = version('v1', 'n1', north, { territory: territory('n1', 'Northglenn 01', { congregation: north }), houses: [house('1', 'n1', { congregation: north })] });
  const mixed = workspace(east, { territories: [copy(selected.territory), territory('e1', 'Eastlake 01', { congregation: east })],
    houses: [house('1', 'n1', { congregation: north }), house('2', 'e1', { congregation: east }),
      house('3', null, { congregation: north, avoid: true, included: false, avoidTerritoryId: 'n1' })] });
  const result = buildCongregationOrganization(input({ workspaces: [mixed, workspace(north)], versions: [selected] }));
  assert.deepEqual(scope(result, east).territories.map(item => item.id), ['e1']);
  assert.deepEqual(scope(result, east).houses.map(item => item.id), ['2']);
  assert.deepEqual(scope(result, north).houses.map(item => item.id).sort(), ['1', '3']);
  assert.equal(scope(result, north).houses.find(item => item.id === '3').avoid, true);
});

test('same-owner move supports a reviewed rename and clears obsolete removal keys for the live territory', () => {
  const saved = version('v1', 'n1', north, { territory: territory('n1', 'Old name', { congregation: north }) });
  const current = workspace(north, { territories: [copy(saved.territory)], houses: [house('n1', 'n1')], removedTerritoryNames: ['ID:n1', 'NORTHGLENN 01'] });
  const result = buildCongregationOrganization(input({ workspaces: [current], versions: [saved], moves: [
    { versionId: saved.id, congregation: north, name: 'Northglenn 01' } ] }));
  assert.equal(result.drafts.length, 1); assert.equal(result.drafts[0].territories[0].name, 'Northglenn 01');
  assert.ok(!result.drafts[0].removedTerritoryNames.includes('ID:n1'));
  assert.ok(!result.drafts[0].removedTerritoryNames.includes('NORTHGLENN 01'));
  assert.deepEqual(result.drafts[0].territories[0].houseIds, ['n1']);
});

test('reset keeps do-not-call warnings, clears the reviewed congregation, and preserves the other congregation', () => {
  const saved = version('old-east', 'e1', east, { houses: [house('1', 'e1'), house('2', null, { avoid: true, included: false, avoidTerritoryId: 'e1' })] });
  const source = workspace(east, { territories: [copy(saved.territory)], houses: [house('1', 'e1'), house('3'),
    house('4', null, { avoid: true, included: false, notes: 'Current warning' })], addressDuplicateRemovals: ['old-removal'] });
  const other = workspace(north, { territories: [territory('n1')], houses: [house('5', 'n1')] });
  const request = input({ workspaces: [source, other], versions: [saved], moves: [], resets: [{ congregation: east, versionIds: [saved.id] }] });
  const before = copy(request), result = buildCongregationOrganization(request), reset = scope(result, east);
  assert.deepEqual(request, before); assert.equal(result.drafts.length, 1);
  assert.deepEqual(reset.territories, []); assert.equal(reset.boundary, null);
  assert.deepEqual(reset.houses.map(item => item.id).sort(), ['2', '4']);
  assert.ok(reset.houses.every(item => item.avoid && !item.included && !item.territoryId && !item.avoidTerritoryId));
  assert.equal(reset.houses.find(item => item.id === '4').notes, 'Current warning');
  assert.deepEqual(reset.addressDuplicateRemovals, []);
  assert.equal(result.summary.removedAddresses, 2); assert.equal(result.summary.preservedAvoids, 2);
  assert.deepEqual(result.backups, [source]);
});

test('a historical-only reset reports unique visitable homes while keeping apartment units separate', () => {
  const a = version('a', 'e1', east, { houses: [house('1', 'e1', { address: '100 Example Street', unit: 'A' }),
    house('2', 'e1', { address: '100 Example Street', unit: 'B' }), house('3', 'e1', { included: false })] });
  const b = version('b', 'e1', east, { houses: [house('4', 'e1', { address: '100 Example Street', unit: 'A' })] });
  const result = buildCongregationOrganization(input({ versions: [a, b], moves: [], resets: [{ congregation: east, versionIds: ['a', 'b'] }] }));
  assert.equal(result.summary.removedAddresses, 2); assert.equal(result.summary.retiredVersions, 2);
  assert.deepEqual(scope(result, east).houses, []);
});

test('exact retirement prevents old territory revival while permitting new uploads and leaving backups unchanged', () => {
  const old = version('old', 'e1'), future = version('future', 'new'), other = version('north', 'n1', north);
  const source = workspace(east, { territories: [copy(old.territory)], houses: copy(old.houses) });
  const result = buildCongregationOrganization(input({ workspaces: [source, workspace(north)], versions: [old, other], moves: [], resets: [{ congregation: east, versionIds: ['old'] }] }));
  const records = new Map([['manifest', { id: 'manifest', recordType: 'territory-plan', hallId: '17', congregation: north, congregationOrganization: result.organization }]]);
  const groups = [old, future, other].map(item => ({ key: item.key, versions: [item], keptVersionId: item.id, nameChoiceSaved: true }));
  const visible = filterOrganizedTerritoryGroups(groups, records, '17');
  assert.deepEqual(visible.map(group => group.versions[0].id), ['future', 'north']);
  const reconstructed = assembleMeetingSession(scope(result, east), visible);
  assert.deepEqual(reconstructed.territories.map(item => item.id), ['new']);
  assert.deepEqual(result.backups[0], source);
  assert.deepEqual(groups[0].versions, [old]);
});

test('retirement ignores other halls, deleted manifests, and unknown schema versions', () => {
  const manifest = (id, extra = {}) => ({ id, recordType: 'territory-plan', hallId: '17', congregationOrganization: { schemaVersion: 1, retiredVersionIds: [id] }, ...extra });
  const records = new Map([manifest('valid'), manifest('foreign', { hallId: '18' }), manifest('deleted', { deletedAt: 1 }),
    manifest('future-schema', { congregationOrganization: { schemaVersion: 2, retiredVersionIds: ['future-schema'] } })].map(record => [record.id, record]));
  assert.deepEqual([...retiredCongregationVersionIds(records, '17')], ['valid']);
});

test('retired kept selection falls back only to visible versions without mutating source groups', () => {
  const a = version('a', 't'), b = version('b', 't');
  const groups = [{ key: a.key, versions: [a, b], keptVersionId: a.id, nameChoiceSaved: true }], before = copy(groups);
  const records = [{ recordType: 'territory-plan', hallId: '17', congregationOrganization: { schemaVersion: 1, retiredVersionIds: ['a'] } }];
  const shown = filterOrganizedTerritoryGroups(groups, records, '17')[0];
  assert.deepEqual(shown.versions.map(item => item.id), ['b']); assert.equal(shown.keptVersionId, '');
  assert.equal(shown.nameChoiceSaved, false); assert.deepEqual(groups, before);
});

test('moves retain source restrictions and do not promote background addresses into uploaded territory membership', () => {
  const restricted = territory('n1', 'Uploaded only', { addressSource: 'uploaded', bulkBatchId: 'batch-a', houseIds: ['1', '2', '3'] });
  const saved = version('v1', 'n1', east, { territory: restricted, houses: [house('1', 'n1', { bulkImported: true, bulkBatchId: 'batch-a' }),
    house('2', 'n1', { bulkImported: true, bulkBatchId: 'batch-b' }), house('3', 'n1', { source: 'County assessor' }),
    house('4', null, { avoid: true, included: false, source: 'County assessor', avoidTerritoryId: 'n1' })] });
  const result = buildCongregationOrganization(input({ versions: [saved] })), target = scope(result, north);
  assert.deepEqual(target.territories[0].houseIds, ['1']); assert.equal(target.houses.length, 4);
  assert.equal(target.houses.find(item => item.id === '2').territoryId, null);
  assert.equal(target.houses.find(item => item.id === '3').territoryId, null);
  assert.equal(target.houses.find(item => item.id === '4').avoid, true);
  assert.equal(target.territories[0].bulkBatchId, 'batch-a');
});

test('unrelated territories cannot be retired implicitly as historical copies', () => {
  const request = input({ versions: [version('v1', 'n1'), version('other', 'e1')], moves: [{ versionId: 'v1', relatedVersionIds: ['other'], congregation: north }] });
  assert.throws(() => buildCongregationOrganization(request), /same territory ID/);
});

test('unknown, incomplete and foreign-hall selected versions fail before any input is changed', () => {
  for (const request of [input({ moves: [{ versionId: 'missing', congregation: north }] }),
    input({ versions: [version('v1', 'n1', east, { error: 'Missing addresses' })] }),
    input({ versions: [version('v1', 'n1', east, { hallId: '18' })] })]) {
    const before = copy(request);
    assert.throws(() => buildCongregationOrganization(request), /no longer|incomplete|another meeting location/);
    assert.deepEqual(request, before);
  }
});

test('name and ID conflicts are rejected rather than overwriting destination territories', () => {
  const sameName = workspace(north, { territories: [territory('other', '  territory N1 ')] });
  assert.throws(() => buildCongregationOrganization(input({ workspaces: [workspace(east), sameName] })), /already has a territory named/);
  const sameId = workspace(north, { territories: [territory('n1', 'A different territory', { congregation: north })] });
  assert.throws(() => buildCongregationOrganization(input({ workspaces: [workspace(east), sameId] })), /already used/);
});

test('same address ID with conflicting units or coordinates is rejected', () => {
  for (const extra of [{ unit: 'B' }, { lat: 39.6 }]) {
    const saved = version('v1', 'n1', east, { houses: [house('1', 'n1', { unit: 'A' })] });
    const current = workspace(east, { territories: [copy(saved.territory)], houses: [house('1', 'n1', { unit: 'A', ...extra })] });
    assert.throws(() => buildCongregationOrganization(input({ workspaces: [current, workspace(north)], versions: [saved] })), /different homes or map points/);
  }
});

test('reset requires reviewed history and cannot clear explicit foreign work', () => {
  assert.throws(() => buildCongregationOrganization(input({ moves: [], resets: [{ congregation: east }] })), /explicit reviewed list/);
  assert.throws(() => buildCongregationOrganization(input({ versions: [version('v1', 'n1', north)], moves: [], resets: [{ congregation: east, versionIds: ['v1'] }] })), /another congregation/);
  const mixed = workspace(east, { territories: [territory('n1', 'Northglenn 01', { congregation: north })] });
  assert.throws(() => buildCongregationOrganization(input({ workspaces: [mixed, workspace(north)], moves: [], resets: [{ congregation: east, versionIds: [] }] })), /another congregation/);
});

test('a logical territory cannot be assigned twice through different historical versions', () => {
  const request = input({ workspaces: [workspace(east), workspace(north), workspace('Third congregation')], versions: [version('a', 'n1'), version('b', 'n1')],
    moves: [{ versionId: 'a', congregation: north }, { versionId: 'b', congregation: 'Third congregation' }] });
  assert.throws(() => buildCongregationOrganization(request), /more than one destination/);
});
