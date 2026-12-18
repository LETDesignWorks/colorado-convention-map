import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {railComparison,comparisonRows} from '../assignments/rail-overview.mjs';
import {railOverview} from '../assignments/meeting-print.mjs';
import {railPage} from '../assignments/meeting-map-page.mjs';
import {railDetails,closeupPage} from '../assignments/rail-closeups.mjs';
import {unionTrip} from '../assignments/rail-journeys.mjs';
import {railNetworkSvg} from '../assignments/rail-network.mjs';
import {railCards} from '../assignments/rail-ui.mjs';

const locations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations;
const atlas={references:[],sites:[]};
const plan={stops:railDefaults,locations,atlas};
test('Weekday trips follow the January AM departures with time for a group change at Belleview',()=>{
 const groups=comparisonRows(plan),trips=[...groups.selected,...groups.alternatives].map(r=>unionTrip(r.id));
 assert.deepEqual(trips.map(t=>t.minutes),['11','13','14','17','21','24','0','17–20','11–13','10–12','15–17','14–16','19–22','56','36','38','41','47'].map(t=>t+' min'));
 assert.ok(trips.slice(0,6).every(t=>t.change==='Direct'));
 assert.equal(trips.filter(t=>t.mode==='bus').length,6);
 assert.deepEqual(trips.filter(t=>t.line==='E to R').map(t=>t.change),['Change at Belleview']);
 assert.equal(parseInt(trips[13].minutes),36+16+4);
 assert.equal(unionTrip('rtd-221'),null);
 const svg=railNetworkSvg(groups);
 for (const trip of trips)assert.ok(svg.includes('>'+trip.minutes+'</text>'));
 assert.match(svg,/One train change at Belleview/);
 const cards=railCards({name:'May',slots:[],railStops:railDefaults},{locations,centers:[]});
 for(const t of trips.slice(0,6))assert.ok(cards.includes(t.detail));
});

test('Both comparison sheets show Union estimates for each row and the transfer note',()=>{
 const {selected,alternatives}=comparisonRows(plan);
 for(const alternativesOnly of [false,true]){
  const expected=alternativesOnly?alternatives:[...selected,...alternatives];
  const {html}=railComparison({...plan,alternativesOnly});
  assert.match(html,/From Union Station/);
  assert.match(html,/Change at Belleview/);
  assert.match(html,/FreeRide/);
  const summaries=[...html.matchAll(/class="rc-trip">([^<]*)</g)].map(v=>v[1]);
  assert.deepEqual(summaries,expected.map(r=>unionTrip(r.id).compact));
  assert.doesNotMatch(html,/NaN|undefined|Check RTD/);
 }
});

test('Selected packet shows travel time per station on the overview and directions on every close-up',()=>{
 const selected=railOverview(railDefaults,locations,atlas);
 const html=railPage(selected,atlas);
 assert.equal((html.match(/<section/g)||[]).length,1);
 assert.match(html,/From Union Station/);
 for(const sheet of railDetails(selected)){
  const trip=unionTrip(sheet.entry.spot.id);
  assert.ok(html.includes(trip.compact));
  const detail=closeupPage(sheet);
  assert.match(detail,/From Union Station/);
  assert.ok(detail.includes(trip.detail));
 }
});

test('Changing the picks moves the transfer and bus guidance and leaves unknown trips unestimated',()=>{
 const stops=[130,67,221].map(id=>({id:'rtd-'+id,place:'Park',address:'Denver, CO'}));
 const selected=railOverview(stops,locations,atlas);
 const html=railPage(selected,atlas);
 assert.match(html,/change at Belleview/);
 assert.match(html,/FreeRide/);
 assert.match(html,/Check RTD/);
 const other=railComparison({stops,locations,atlas,alternativesOnly:true}).html;
 assert.doesNotMatch(other,/Change at Belleview/);
 const [dayton,centre,airport]=railDetails(selected).map(sheet=>closeupPage(sheet));
 assert.match(dayton,/Belleview/);
 assert.match(centre,/FreeRide/);
 assert.match(airport,/Check RTD/);
 assert.doesNotMatch(airport,/Belleview|FreeRide/);
});
