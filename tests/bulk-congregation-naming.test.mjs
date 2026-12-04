import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { congregationTerritoryPrefix, nextAvailableTerritoryName } from '../territories/congregation-names.js';
import { groupNearbyHomes } from '../territories/proximity-grouping.js';

const source = fs.readFileSync(new URL('../territories/bulk-addresses.js', import.meta.url), 'utf8');
const code = source.slice(source.indexOf('const XLSX_URL'), source.indexOf('function inject('));
const copy = value => JSON.parse(JSON.stringify(value));

function harness({ congregation = 'Northglenn', territories = [], houses = [] } = {}) {
  let hall = { id: '17', number: 17, name: 'Shared meeting location' };
  let mainPrefix = congregationTerritoryPrefix(hall, congregation), planId = '', sequence = 0;
  const messages = [], prompts = [];
  const elements = Object.fromEntries(['prefix','file','paste','preview','import','progress','unresolved','focus','message','context','name','read','target','method']
    .map(name => [name, { value: '', dataset: {}, hidden: false, disabled: false, checked: false, innerHTML: '', textContent: '' }]));
  elements.target.value = '1';
  elements.method.value = 'compact';
  const api = {
    isAdmin: () => true, getSelectedHall: () => hall, getSelectedCongregation: () => congregation,
    getTerritoryPrefix: () => mainPrefix, setTerritoryPrefix: value => { mainPrefix = value; },
    getCurrentPlanId: () => planId, getSessionWorkspace: () => ({ editing: false }),
    getTerritories: () => territories, getHouses: () => houses,
    uniqueId: () => `new-territory-${++sequence}`, recalculateTerritoryHouseIds() {}, render() {},
    toast: message => messages.push(message)
  };
  const context = vm.createContext({ __testApi: api, __testElements: elements,
    congregationTerritoryPrefix, nextAvailableTerritoryName, groupNearbyHomes,
    confirm: () => true, prompt: (message, suggestion) => { prompts.push(suggestion); return ''; },
    console, setTimeout, clearTimeout
  });
  vm.runInContext(code + '\napi=__testApi;Object.assign(el,__testElements);activeBatchId="upload";', context);
  context.refreshContext();
  return { context, elements, territories, messages, prompts,
    mainPrefix: () => mainPrefix,
    switchTo(value, nextHall = hall, stalePrefix = null) {
      congregation = value; hall = nextHall; planId = '';
      mainPrefix = stalePrefix ?? congregationTerritoryPrefix(hall, congregation);
      context.refreshContext();
    },
    restore(prefix, id) { mainPrefix = prefix; planId = id; context.refreshContext(); },
    editBulk(prefix) { elements.prefix.value = prefix; context.updatePrefix(); },
    selectBatch() { vm.runInContext('activeBatchId="upload";', context); }
  };
}

test('switching congregation or location resets the bulk prefix to its current workspace', () => {
  const h = harness();
  assert.equal(h.elements.prefix.value, 'KH17-NG');
  h.editBulk('NG-CUSTOM');
  h.switchTo('Eastlake Spanish - Thornton');
  assert.equal(h.elements.prefix.value, 'KH17-ES');
  h.editBulk('ES-CUSTOM');
  h.switchTo('Eastlake Spanish - Thornton', { id: '18', number: 18, name: 'Another location' });
  assert.equal(h.elements.prefix.value, 'KH18-ES');
  h.switchTo('Northglenn', { id: '17', number: 17 });
  assert.equal(h.elements.prefix.value, 'KH17-NG');
});

test('a saved plan restores its own prefix and a custom bulk prefix is available to save', () => {
  const h = harness({ congregation: 'Eastlake Spanish - Thornton' });
  h.restore('ES-SAVED', 'plan-a');
  assert.equal(h.elements.prefix.value, 'ES-SAVED');
  h.editBulk(' es-custom ');
  assert.equal(h.mainPrefix(), 'ES-CUSTOM');
  h.context.refreshContext();
  assert.equal(h.elements.prefix.value, ' es-custom ');
  h.restore('ES-OTHER', 'plan-b');
  assert.equal(h.elements.prefix.value, 'ES-OTHER');
});

test('bulk rejects a prior congregation prefix left in the main field during a switch', () => {
  const h = harness();
  h.switchTo('Eastlake Spanish - Thornton', undefined, 'K17-N');
  assert.equal(h.elements.prefix.value, 'KH17-ES');
  assert.equal(h.mainPrefix(), 'KH17-ES');
  h.context.refreshContext();
  assert.equal(h.elements.prefix.value, 'KH17-ES');
});

test('known unsaved legacy defaults are upgraded before bulk adopts them', () => {
  const h = harness({ congregation: 'Eastlake Spanish - Thornton' });
  for (const old of ['K17-ET', 'ET', 'T']) {
    h.restore(old, '');
    assert.equal(h.elements.prefix.value, 'KH17-ES');
    assert.equal(h.mainPrefix(), 'KH17-ES');
  }
});

test('saved custom prefixes survive even when they match an older generated default', () => {
  const h = harness({ congregation: 'Eastlake Spanish - Thornton' });
  for (const prefix of ['K17-ET', 'ET', 'N', 'T', 'EAST-CUSTOM']) {
    h.restore(prefix, `saved-${prefix}`);
    assert.equal(h.elements.prefix.value, prefix);
    assert.equal(h.mainPrefix(), prefix);
  }
});

test('an explicitly edited prefix stays custom even when it matches a legacy default', () => {
  const h = harness({ congregation: 'Eastlake Spanish - Thornton' });
  h.editBulk('ET'); h.context.refreshContext();
  assert.equal(h.elements.prefix.value, 'ET');
  assert.equal(h.mainPrefix(), 'ET');
});

test('bulk grouping uses free names within the selected congregation and keeps legacy names reserved', () => {
  const congregation = 'Eastlake Spanish';
  const territories = [
    { id: 'north', name: 'KH17-ES-02', congregation: 'Northglenn' },
    { id: 'east', name: 'KH17-ES-01', congregation },
    { id: 'legacy', name: 'KH17-ES-03' },
  ];
  const originals = copy(territories);
  const houses = [1, 2, 3].map(index => ({ id: String(index), address: `${index} Example Street`,
    lat: 39.9 + index * .0001, lng: -104.9, bulkBatchId: 'upload', bulkBatchName: 'Eastlake upload' }));
  const h = harness({ congregation, territories, houses });
  h.context.groupBatch();
  assert.deepEqual(copy(territories.slice(0, 3)), originals);
  assert.deepEqual(territories.slice(3).map(territory => territory.name), ['KH17-ES-02', 'KH17-ES-04', 'KH17-ES-05']);
  assert.ok(territories.slice(3).every(territory => territory.congregation === congregation));
  assert.ok(territories.slice(3).every(territory => territory.addressSource === 'uploaded'));
  assert.equal(new Set(houses.map(house => house.territoryId)).size, 3);
});

test('manual drawing suggests an available name with the current congregation prefix', () => {
  const congregation = 'Eastlake Spanish';
  const h = harness({ congregation,
    territories: [{ name: 'KH17-ES-01', congregation }, { name: 'KH17-ES-03', congregation }],
    houses: [{ id: '1', lat: 39.9, lng: -104.9, bulkBatchId: 'upload' }]
  });
  h.context.manualBatch();
  assert.deepEqual(h.prompts, ['KH17-ES-02']);
});
