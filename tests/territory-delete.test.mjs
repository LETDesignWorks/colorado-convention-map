import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { groupTerritoriesByName, nameKey } from '../territories/backup-merge-model.js';
import { assembleMeetingSession, sessionChanges, withSessionTerritories } from '../territories/meeting-session-model.js';

const planner = fs.readFileSync(new URL('../territories/app-main.js', import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const geometry = {
  type: 'Polygon',
  coordinates: [[[-105.02,39.57],[-105,39.57],[-105,39.59],[-105.02,39.59],[-105.02,39.57]]]
};
function productionFunction(name) {
  const start = planner.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Missing production function ${name}`);
  const end = planner.indexOf('\n}', start);
  assert.ok(end > start, `Missing function end for ${name}`);
  return planner.slice(start, end + 2);
}
function fixture({ allowed = true, confirmed = true } = {}) {
  const events = [], confirmations = [], messages = [];
  const home = (id, territoryId, extra = {}) => ({
    id, address: `${id} Example Street`, lat: 39.58, lng: -105.01,
    included: true, avoid: false, territoryId, ...extra
  });
  const context = vm.createContext({
    houses: [
      home('uploaded', 't-5', { source: 'Imported CSV', bulkImported: true, notes: 'Keep this note' }),
      home('excluded', 't-5', { included: false }),
      home('avoid', null, { included: false, avoid: true, avoidTerritoryId: 't-5', avoidSource: 'Do Not Visit upload' }),
      home('other', 't-13'),
      home('other-avoid', null, { included: false, avoid: true, avoidTerritoryId: 't-13' }),
      home('unassigned', null)
    ],
    territories: [
      { id: 't-5', name: '  Territory  5  ', houseIds: ['uploaded'], geometry: clone(geometry) },
      { id: 't-13', name: 'Territory 13', houseIds: ['other'], geometry: clone(geometry) }
    ],
    activeTerritoryEditId: 't-5', savedTerritoryEditId: 't-5', focusedTerritoryId: 't-5',
    sessionRemovedNames: [], sessionBaseline: new Map(), sessionAddressDuplicateRemovals: [],
    selectedHall: { id: 'qa-hall', name: 'Example meeting place' }, selectedCongregation: 'Example congregation',
    currentPlanId: null, meetingSessionScope: 'meeting-place', workspaceGeneration: 1,
    drawMode: null, manualHouseMode: false, boundaryGeometry: clone(geometry),
    libraryNameKey: nameKey, sessionChanges,
    requireAdmin: () => allowed,
    confirm: message => { confirmations.push(message); return confirmed; },
    cancelTerritoryBoundaryEdit(showNotice) {
      events.push({ type: 'cancel-editor', id: context.activeTerritoryEditId, showNotice });
      context.activeTerritoryEditId = null;
    },
    renderAllPlanningData() { events.push({ type: 'render' }); },
    setPlanSaveMessage: (...args) => messages.push(args),
    toast: (...args) => messages.push(args)
  });
  for (const name of ['deleteTerritory', 'sessionWorkspace']) vm.runInContext(productionFunction(name), context);
  return { context, events, confirmations, messages };
}
function state(context) {
  return clone({
    houses: context.houses, territories: context.territories,
    activeTerritoryEditId: context.activeTerritoryEditId,
    savedTerritoryEditId: context.savedTerritoryEditId, focusedTerritoryId: context.focusedTerritoryId,
    sessionRemovedNames: context.sessionRemovedNames, boundaryGeometry: context.boundaryGeometry
  });
}
function historicalGroup(territory, houses) {
  const historical = { ...clone(territory), id: 'old-t-5' };
  return {
    key: 'historical-5', nameBucket: nameKey(territory.name), versions: [{
      id: 'historical-version', key: 'historical-5', hallId: 'qa-hall', congregation: 'Example congregation',
      territory: historical,
      houses: clone(houses).map(home => ({ ...home, territoryId: home.avoid ? null : historical.id }))
    }]
  };
}

test('canceling territory deletion preserves the active edit and every address', () => {
  const f = fixture({ confirmed: false }), before = state(f.context);
  assert.equal(f.context.deleteTerritory('t-5'), false);
  assert.deepEqual(state(f.context), before);
  assert.equal(f.confirmations.length, 1);
  assert.ok(f.confirmations[0].includes('Territory  5'), 'The confirmation identifies the selected territory');
  assert.deepEqual(f.events, []);
  assert.deepEqual(f.messages, []);
});

test('missing territories and non-admin callers cannot delete or open a confirmation', () => {
  for (const [options, id] of [[{}, 'missing'], [{ allowed: false }, 't-5']]) {
    const f = fixture(options), before = state(f.context);
    assert.equal(f.context.deleteTerritory(id), false);
    assert.deepEqual(state(f.context), before);
    assert.deepEqual(f.confirmations, []);
    assert.deepEqual(f.events, []);
  }
});

test('confirmed deletion ends its edit and releases assignments without removing homes or protection flags', () => {
  const f = fixture(), before = state(f.context);
  assert.equal(f.context.deleteTerritory('t-5'), true);
  const expectedHouses = before.houses.map(home => ({
    ...home,
    ...(home.territoryId === 't-5' ? { territoryId: null } : {}),
    ...(home.avoidTerritoryId === 't-5' ? { avoidTerritoryId: null } : {})
  }));
  assert.deepEqual(clone(f.context.houses), expectedHouses);
  assert.deepEqual(clone(f.context.territories), [before.territories[1]]);
  assert.equal(f.context.activeTerritoryEditId, null);
  assert.equal(f.context.savedTerritoryEditId, null);
  assert.equal(f.context.focusedTerritoryId, null);
  assert.deepEqual(clone(f.context.boundaryGeometry), before.boundaryGeometry);
  assert.deepEqual(f.events.filter(event => event.type === 'cancel-editor'), [{ type: 'cancel-editor', id: 't-5', showNotice: false }]);
  assert.ok(f.events.some(event => event.type === 'render'));
  assert.ok(f.messages.some(([message]) => /SAVE YOUR WORK/i.test(message)), 'The user is told how to retain the deletion');
});

test('deleting another territory preserves an unrelated editor and saved-territory focus', () => {
  const f = fixture();
  f.context.activeTerritoryEditId = 't-13';
  f.context.savedTerritoryEditId = 't-13';
  f.context.focusedTerritoryId = 't-13';
  assert.equal(f.context.deleteTerritory('t-5'), true);
  assert.equal(f.context.activeTerritoryEditId, 't-13');
  assert.equal(f.context.savedTerritoryEditId, 't-13');
  assert.equal(f.context.focusedTerritoryId, 't-13');
  assert.ok(!f.events.some(event => event.type === 'cancel-editor'));
});

test('deletion stores the normalized name and stable ID once, including when no baseline exists', () => {
  const f = fixture();
  const removedName = nameKey(f.context.territories[0].name);
  f.context.sessionRemovedNames.push('EARLIER REMOVAL', removedName);
  assert.equal(f.context.sessionBaseline.size, 0);
  assert.equal(f.context.deleteTerritory('t-5'), true);
  const expected = ['EARLIER REMOVAL', removedName, 'ID:t-5'].sort();
  assert.deepEqual(Array.from(f.context.sessionRemovedNames).sort(), expected);
  assert.deepEqual(Array.from(f.context.sessionWorkspace().removedTerritoryNames).sort(), expected);
});

test('a territory without a name has a stable ID removal key', () => {
  const f = fixture(); f.context.territories[0].name = '';
  assert.equal(f.context.deleteTerritory('t-5'), true);
  assert.deepEqual(Array.from(f.context.sessionRemovedNames), ['ID:t-5']);
});

test('deleting a renamed territory persists both names so its original saved version stays removed', () => {
  const f = fixture();
  const originalName = 'Original Territory 5', renamedName = 'Renamed Territory 5';
  const original = { ...clone(f.context.territories[0]), name: originalName };
  const group = historicalGroup(original, f.context.houses.filter(home => home.territoryId === 't-5'));
  f.context.sessionBaseline.set('t-5', { name: nameKey(originalName), stamp: 'previous-saved-version' });
  f.context.territories[0].name = renamedName;
  assert.equal(f.context.deleteTerritory('t-5'), true);
  // Ordinary plan saves persist this list directly, independently of the
  // transient baseline that also contributes changes to sessionWorkspace().
  const persistedNames = clone(f.context.sessionRemovedNames);
  assert.deepEqual(persistedNames.sort(), [nameKey(originalName), nameKey(renamedName), 'ID:t-5'].sort());
  const reopened = clone(f.context.sessionWorkspace());
  reopened.removedTerritoryNames = persistedNames;
  const saved = assembleMeetingSession(reopened, [group]);
  assert.deepEqual(saved.territories.map(territory => territory.id), ['t-13']);
  assert.ok(withSessionTerritories([group], reopened).every(item => item.nameBucket !== group.nameBucket));
});

test('deleted saved territories cannot return from history during save or session rendering', () => {
  const f = fixture(), before = state(f.context);
  const group = historicalGroup(before.territories[0], before.houses.filter(home => home.territoryId === 't-5'));
  assert.equal(f.context.sessionBaseline.size, 0, 'Opening a saved version can start without a baseline');
  assert.equal(f.context.deleteTerritory('t-5'), true);
  const workspace = clone(f.context.sessionWorkspace());
  assert.equal(workspace.editing, false);
  const saved = assembleMeetingSession(workspace, [group]);
  assert.deepEqual(saved.territories.map(territory => territory.id), ['t-13']);
  assert.deepEqual(saved.houses, workspace.houses);
  assert.deepEqual(saved.removedTerritoryNames.sort(), [nameKey(before.territories[0].name), 'ID:t-5'].sort());
  assert.ok(withSessionTerritories([group], workspace).every(item => item.nameBucket !== group.nameBucket));
  const reopened = assembleMeetingSession(clone(saved), [group]);
  assert.deepEqual(reopened.territories, saved.territories);
  assert.deepEqual(reopened.houses, saved.houses);
});

test('deleting an older archived version also suppresses its differently named latest version and saved base', () => {
  const f = fixture();
  f.context.territories[0].name = 'Older Territory A';
  f.context.sessionBaseline.set('t-5', { name: nameKey('Baseline Territory B'), stamp: 'saved-baseline' });
  const houses = clone(f.context.houses.filter(home => home.territoryId === 't-5'));
  const key = JSON.stringify(['qa-hall', 't-5']);
  const raw = [{
    key,
    versions: ['Newest Territory C', 'Baseline Territory B', 'Older Territory A'].map((name, index) => ({
      key, id: `archive-${index}`, time: 30 - index * 10, hallId: 'qa-hall', congregation: 'Example congregation',
      territory: { ...clone(f.context.territories[0]), name }, houses: clone(houses)
    }))
  }];
  const groups = groupTerritoriesByName(raw, new Map(), 'qa-hall');
  assert.equal(groups[0].nameBucket, nameKey('Newest Territory C'));
  const originalHistory = clone(groups);
  assert.equal(f.context.deleteTerritory('t-5'), true);
  const workspace = clone(f.context.sessionWorkspace());
  assert.ok(!workspace.removedTerritoryNames.includes(groups[0].nameBucket), 'The latest archived name was not present in the edited workspace or baseline');
  assert.ok(workspace.removedTerritoryNames.includes('ID:t-5'));
  const saved = assembleMeetingSession(workspace, groups);
  assert.deepEqual(saved.territories.map(territory => territory.id), ['t-13']);
  assert.deepEqual(saved.houses, workspace.houses);
  const rendered = withSessionTerritories(groups, workspace);
  assert.ok(rendered.every(group => group.versions.every(version => version.territory.id !== 't-5')));
  assert.deepEqual(groups, originalHistory, 'Historical records remain intact for intentional recovery');

  const base = {
    hallId: 'qa-hall', congregation: 'Example congregation',
    territories: [clone(groups[0].versions[0].territory)],
    houses: [
      { id: 'base-only', address: '100 New Example Street', lat: 39.581, lng: -105.012, included: true, avoid: false, territoryId: 't-5' },
      { id: 'base-avoid', address: '102 New Example Street', lat: 39.582, lng: -105.012, included: false, avoid: true, territoryId: null, avoidTerritoryId: 't-5' }
    ]
  };
  const restored = assembleMeetingSession({ ...workspace, sessionScope: '' }, groups, { base });
  assert.deepEqual(restored.territories.map(territory => territory.id), ['t-13']);
  assert.equal(restored.houses.find(home => home.id === 'base-only').territoryId, null);
  const avoid = restored.houses.find(home => home.id === 'base-avoid');
  assert.equal(avoid.avoid, true);
  assert.equal(avoid.included, false);
  assert.equal(avoid.avoidTerritoryId, null);
  const reopened = assembleMeetingSession(clone(saved), groups);
  assert.deepEqual(reopened.territories, saved.territories);
});

test('a mixed-ID library group keeps its unrelated default when only a historical territory was deleted', () => {
  const f = fixture();
  const oldKey = JSON.stringify(['qa-hall', 't-5']), latestKey = JSON.stringify(['qa-hall', 'other-latest']);
  const historical = {
    key: oldKey, id: 'older-c', time: 10, hallId: 'qa-hall', congregation: 'Example congregation',
    territory: { ...clone(f.context.territories[0]), name: 'Territory C' },
    houses: clone(f.context.houses.filter(home => home.territoryId === 't-5'))
  };
  const latest = {
    key: latestKey, id: 'latest-c', time: 30, hallId: 'qa-hall', congregation: 'Example congregation',
    territory: { id: 'other-latest', name: 'Territory C', geometry: clone(geometry), houseIds: ['latest-home'] },
    houses: [{ id: 'latest-home', address: '200 Example Street', lat: 39.583, lng: -105.012, included: true, avoid: false, territoryId: 'other-latest' }]
  };
  const groups = groupTerritoriesByName([
    { key: oldKey, versions: [historical] }, { key: latestKey, versions: [latest] }
  ], new Map(), 'qa-hall');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].versions[0].territory.id, 'other-latest');
  assert.ok(groups[0].versions.some(version => version.territory.id === 't-5'));
  assert.equal(f.context.deleteTerritory('t-5'), true);
  const workspace = clone(f.context.sessionWorkspace());
  const rendered = withSessionTerritories(groups, workspace);
  const retained = rendered.find(group => group.nameBucket === nameKey('Territory C'));
  assert.ok(retained, 'The unrelated default territory remains visible');
  assert.equal(retained.versions[0].territory.id, 'other-latest');
  const saved = assembleMeetingSession(workspace, groups);
  assert.deepEqual(saved.territories.map(territory => territory.id).sort(), ['other-latest', 't-13']);
  assert.equal(saved.houses.find(home => home.id === 'latest-home').territoryId, 'other-latest');
});

test('a deliberately recreated territory can reuse a deleted name without restoring the old version', () => {
  const f = fixture(), before = state(f.context);
  const group = historicalGroup(before.territories[0], before.houses.filter(home => home.territoryId === 't-5'));
  f.context.deleteTerritory('t-5');
  f.context.territories.push({ ...before.territories[0], id: 'replacement-5' });
  f.context.houses.find(home => home.id === 'uploaded').territoryId = 'replacement-5';
  const saved = assembleMeetingSession(clone(f.context.sessionWorkspace()), [group]);
  assert.deepEqual(saved.territories.map(territory => territory.id).sort(), ['replacement-5', 't-13']);
  assert.deepEqual(saved.removedTerritoryNames, ['ID:t-5']);
  assert.equal(saved.houses.find(home => home.id === 'uploaded').territoryId, 'replacement-5');
});
