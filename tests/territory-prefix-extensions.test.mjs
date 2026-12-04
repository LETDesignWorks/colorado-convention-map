import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { congregationTerritoryPrefix } from '../territories/congregation-names.js';

const workflow = fs.readFileSync(new URL('../territories/territory-workflow-ui.js', import.meta.url), 'utf8');
const flex = fs.readFileSync(new URL('../territories/territory-flex-grouping-pdf.js', import.meta.url), 'utf8');
function actual(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return source.slice(start, source.indexOf('\n}', start) + 2);
}
function harness() {
  let hall = { id: '17', number: 17, markerLabel: '17' }, congregation = 'Eastlake Spanish - Thornton', planId = '';
  const events = [], timers = [], handlers = {};
  const input = { value: 'KH17-ES', dataset: {}, dispatchEvent: event => events.push(event.type) };
  const context = {
    clean: value => String(value ?? '').trim(), congregationTerritoryPrefix,
    selectedHall: () => hall, selectedCongregation: () => congregation,
    api: { getCurrentPlanId: () => planId }, prefixWasManuallyEdited: false, lastAutoPrefix: '', lastPrefixContext: '',
    addPrefixNote() {}, Event,
    setTimeout: callback => timers.push(callback),
    document: { getElementById: id => id === 'territoryPrefix' ? input : ['hallSelect', 'congregationSelect'].includes(id)
      ? { addEventListener: (event, callback) => { handlers[`${id}:${event}`] = callback; } } : null }
  };
  vm.createContext(context);
  vm.runInContext(['hallPrefix', 'updateAutoPrefix', 'wirePrefix'].map(name => actual(workflow, name)).join('\n'), context);
  return { context, input, events, handlers, timers,
    select(name, prefix, saved = '') { congregation = name; input.value = prefix; planId = saved; },
    hall(value) { hall = value; }, settle() { while (timers.length) timers.shift()(); }
  };
}

test('workflow startup and delayed context callbacks preserve congregation-aware defaults', () => {
  const h = harness(); h.context.wirePrefix(); h.settle();
  for (let refresh = 0; refresh < 6; refresh += 1) h.context.updateAutoPrefix();
  assert.equal(h.input.value, 'KH17-ES');
  h.select('Northglenn', 'KH17-NG'); h.handlers['congregationSelect:change'](); h.settle();
  assert.equal(h.input.value, 'KH17-NG');
  h.select('Eastlake Spanish - Thornton', 'KH17-ES'); h.handlers['hallSelect:change'](); h.settle();
  assert.equal(h.input.value, 'KH17-ES');
});

test('a delayed forced update cannot overwrite a restored custom saved prefix', () => {
  const h = harness(); h.context.wirePrefix();
  h.select('Eastlake Spanish - Thornton', 'ES-CUSTOM', 'saved-east');
  h.handlers['congregationSelect:change'](); h.settle();
  h.context.updateAutoPrefix(true);
  assert.equal(h.input.value, 'ES-CUSTOM');
  assert.deepEqual(h.events, []);
});

test('unsaved custom prefixes survive enhancement refreshes without an input event', () => {
  const h = harness(); h.context.updateAutoPrefix();
  h.input.value = 'MY-PREFIX';
  h.context.updateAutoPrefix(true); h.context.updateAutoPrefix(false);
  assert.equal(h.input.value, 'MY-PREFIX');
});

test('an empty default gets the shared prefix and informs bulk input listeners', () => {
  const h = harness(); h.input.value = '';
  h.context.updateAutoPrefix();
  assert.equal(h.input.value, 'KH17-ES');
  assert.deepEqual(h.events, ['change']);
});

test('the PDF extension has the same fallback for Eastlake and Northglenn', () => {
  let congregation = 'Eastlake Spanish - Thornton';
  const context = { congregationTerritoryPrefix, selectedHall: () => ({ number: 17 }), selectedCongregation: () => congregation };
  vm.createContext(context); vm.runInContext(actual(flex, 'hallPrefix'), context);
  assert.equal(context.hallPrefix(), 'KH17-ES');
  congregation = 'Northglenn';
  assert.equal(context.hallPrefix(), 'KH17-NG');
});
