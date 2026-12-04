import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseCsv, rowsFromGrid, rowsFromText } from '../territories/bulk-address-parser.js';
import { normalizeAddressKey } from '../territories/_decoded_data.js';

const defaults = { city: 'Example City', state: 'CO', zip: '80000' };
const unique = rows => new Set(rows.map(row => normalizeAddressKey(row.address, true))).size;
const csv = rows => rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
const exportHeaders = ['TerritoryID','TerritoryNumber','TerritoryAddressID','TerritoryAddressApartmentID','ApartmentNumber','Number','Street','Suburb','PostalCode','State','Name','Phone','Status','Notes'];

test('326 split-field territory rows on 160 streets remain 326 full addresses', () => {
  const grid = [exportHeaders, ...Array.from({ length: 326 }, (_, i) => [
    'example-territory', String(i % 15 + 1), `example-address-${i}`, '', '', String(10000 + i),
    `Example ${i % 160} St`, 'Example City', '80000', 'CO', '', '', 'NotHome', ''
  ])];
  const rows = rowsFromText(csv(grid), defaults);
  assert.equal(rows.length, 326);
  assert.equal(unique(rows), 326);
  assert.equal(rows[0].address, '10000 Example 0 St, Example City, CO, 80000');
  for (let i = 0; i < rows.length; i++) {
    assert.equal(rows[i].houseNumber, String(10000 + i));
    assert.ok(rows[i].street.startsWith(`${10000 + i} `));
    assert.equal(rows[i].city, 'Example City');
  }
});

test('territory numbers, internal IDs, phone and status are not street-address components', () => {
  const [row] = rowsFromGrid([exportHeaders, ['55','99','987654','111','', '21','Model Ave','Sample Town','80001','CO','Example','5550100','NotHome','']], defaults);
  assert.equal(row.address, '21 Model Ave, Sample Town, CO, 80001');
  assert.equal(row.houseNumber, '21');
  assert.equal(row.lat, null); assert.equal(row.lng, null);
});

test('common split-field headers preserve leading-zero unit codes and house number ranges', () => {
  const [row] = rowsFromGrid([
    ['House Number','Street Name','Apt. Number','Municipality','Province','Postal Code','Latitude','Longitude'],
    ['123-125','Example Road','01','Sample Town','CO','80002','39.5','-105.1']
  ]);
  assert.equal(row.address, '123-125 Example Road Unit 01, Sample Town, CO, 80002');
  assert.equal(row.baseAddress, '123-125 Example Road, Sample Town, CO, 80002');
  assert.equal(row.unit, '01'); assert.equal(row.lat, 39.5); assert.equal(row.lng, -105.1);
});

test('complete address columns and already-numbered Street fields do not repeat the house number', () => {
  const [full] = rowsFromGrid([['Full Address','Number','Street'],['42 Model St, Example City, CO, 80000','42','Model St']], defaults);
  assert.equal(full.address, '42 Model St, Example City, CO, 80000');
  const [street] = rowsFromGrid([['Number','Street'],['42','42 Model St']], defaults);
  assert.equal(street.address, full.address);
  const [numericStreet] = rowsFromGrid([['Number','Street'],['42','128th Ave']], defaults);
  assert.equal(numericStreet.address, '42 128th Ave, Example City, CO, 80000');
});

test('separate and embedded apartment numbers identify distinct addresses at the same building', () => {
  const rows = rowsFromGrid([
    ['Address','ApartmentNumber'],
    ['100 Example Street','7'],
    ['100 Example Street Apt 8',''],
    ['100 Example Street, Unit 9, Example City, CO, 80000','']
  ], defaults);
  assert.equal(unique(rows), 3);
  assert.deepEqual(rows.map(row => row.unit), ['7','8','9']);
  assert.ok(rows.every(row => row.baseAddress === '100 Example Street, Example City, CO, 80000'));
  assert.equal(rows[2].address, '100 Example Street Unit 9, Example City, CO, 80000');
});

test('quoted commas, escaped quotes and multi-line notes do not shift address columns', () => {
  const text = '\uFEFF'+csv([
    ['Number','Street','Suburb','Notes'],
    ['12','Example St','Example City','First line, "quoted"\nSecond line'],
    ['14','Example St','Example City','Another note']
  ]);
  assert.equal(parseCsv(text).length, 3);
  const rows = rowsFromText(text, defaults);
  assert.equal(rows.length, 2); assert.equal(unique(rows), 2);
  assert.equal(rows[1].address, '14 Example St, Example City, CO, 80000');
});

test('tab-separated split fields and simple pasted addresses remain supported', () => {
  const table = rowsFromText('Number\tStreet\tSuburb\n10\tExample St\tSample Town\n12\tExample St\tSample Town', defaults);
  assert.equal(table.length, 2); assert.equal(unique(table), 2);
  assert.equal(table[0].address, '10 Example St, Sample Town, CO, 80000');
  const plain = rowsFromText('10 Example St\n12 Example St', defaults);
  assert.equal(plain.length, 2); assert.equal(unique(plain), 2);
  assert.equal(plain[0].address, '10 Example St, Example City, CO, 80000');
});

test('rows with only metadata cannot become an address made out of the default city', () => {
  const [row] = rowsFromGrid([exportHeaders, ['1','2','3','4','5','','','Example City','80000','CO','','','','']], defaults);
  assert.equal(row.address, ''); assert.equal(row.baseAddress, '');
});

const source = fs.readFileSync(new URL('../territories/bulk-addresses.js', import.meta.url), 'utf8');
function harness() {
  let congregation = 'Example Spanish', generation = 1;
  const houses = [];
  const elements = Object.fromEntries(['city','state','zip','file','paste','preview','import','read','name','context','message','progress','unresolved','focus'].map(name => [name,{ value:'',hidden:false,disabled:false,dataset:{},innerHTML:'',textContent:'' }]));
  Object.assign(elements.city,{value:defaults.city});Object.assign(elements.state,{value:defaults.state});Object.assign(elements.zip,{value:defaults.zip});
  elements.file.files=[];
  const api = {
    isAdmin:()=>true, getSelectedHall:()=>({id:'17',name:'Example meeting place',number:17}),
    getSelectedCongregation:()=>congregation, getWorkspaceGeneration:()=>generation,
    normalizeAddressKey, getHouses:()=>houses, addHouseRecord:record=>{houses.push(record);return true;},
    uniqueId:()=>`example-${houses.length}`, toast(){}, getBoundaryGeometry:()=>null
  };
  const context = vm.createContext({ __testApi:api,__testElements:elements,rowsFromGrid,rowsFromText,console,setTimeout,clearTimeout });
  vm.runInContext(source.slice(source.indexOf('const XLSX_URL'), source.indexOf('function inject('))+
    '\napi=__testApi;Object.assign(el,__testElements);globalThis.testState=()=>({pending:[...pending],pendingContextKey,readSequence});',context);
  context.refreshContext();
  return {context,elements,houses,changeCongregation(value){congregation=value;context.refreshContext();},save(){generation++;context.refreshContext();}};
}

test('reading a list removes true repeated full addresses while retaining different units', async () => {
  const h = harness();
  h.elements.paste.value='Number,Street,ApartmentNumber\n10,Example St,1\n10,Example St,2\n10,Example St,1';
  await h.context.readList();
  assert.equal(h.context.testState().pending.length, 2);
  assert.match(h.elements.preview.innerHTML,/2 unique addresses ready/);
  assert.match(h.elements.preview.innerHTML,/3 rows read; 1 duplicate entries removed/);
  assert.equal(h.elements.import.disabled,false);
});

test('switching congregations clears the pending file, text and preview, while a same-congregation save retains them', async () => {
  const h = harness();h.elements.paste.value='Number,Street\n10,Example St';
  h.elements.file.value='example.csv';
  await h.context.readList();h.save();
  assert.equal(h.context.testState().pending.length,1);
  assert.equal(h.elements.preview.hidden,false);
  h.changeCongregation('Example English');
  assert.equal(h.context.testState().pending.length,0);
  assert.equal(h.elements.paste.value,'');assert.equal(h.elements.file.value,'');
  assert.equal(h.elements.preview.hidden,true);assert.equal(h.elements.import.disabled,true);
});

test('a slow CSV read cannot restore pending rows after the congregation changes', async () => {
  const h=harness();let resolveRead;
  h.elements.file.files=[{name:'example.csv',text:()=>new Promise(resolve=>{resolveRead=resolve;})}];
  const reading=h.context.readList();
  h.changeCongregation('Example English');
  resolveRead('Number,Street\n10,Example St');await reading;
  assert.equal(h.context.testState().pending.length,0);
  assert.equal(h.elements.preview.hidden,true);assert.equal(h.elements.import.disabled,true);
});

test('geocoding a unit never erases its unit identity or matches it as the whole building', () => {
  const h=harness(),rows=rowsFromGrid([['Number','Street','ApartmentNumber'],['10','Example St','1'],['10','Example St','2']],defaults);
  const index=new Map(),resolved={lat:39.58,lng:-104.94,matchedAddress:'10 EXAMPLE ST, EXAMPLE CITY, CO, 80000'};
  for(const row of rows)assert.equal(h.context.addRow(row,resolved,'batch','Example batch',index),'added');
  assert.equal(h.houses.length,2);assert.deepEqual(h.houses.map(house=>house.unit),['1','2']);
  assert.ok(h.houses.every(house=>house.address.includes(`Unit ${house.unit}`)));
  assert.ok(h.houses.every(house=>house.congregation==='Example Spanish'));
  assert.equal(h.context.indexHouses().has(normalizeAddressKey(rows[0].baseAddress)),false);
});
