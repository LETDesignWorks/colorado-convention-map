import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railDefaults,changePick,picks} from '../assignments/rail-picks.mjs';
import {railCards} from '../assignments/rail-ui.mjs';
import {railParking} from '../assignments/rail-parking.mjs';
import {defaultHostingPlan,hostingPayload,readHostingRecord} from '../assignments/hosting-model.mjs';
import {railOverview} from '../assignments/meeting-print.mjs';
import {railPage,streetUrl} from '../assignments/meeting-map-page.mjs';

const locations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations.map(s=>({...s,locationType:'rail-station'}));
const data={locations,centers:[]};
const atlas={references:[],sites:[{id:railDefaults[1].id,entries:['2027-05-25','2027-05-25','2027-05-31'].map(date=>({date}))}]};
const station=spot=>locations.find(s=>s.id===spot.id);

test('Rail PDF lists both addresses, parking restrictions and selected service days for the six suggested spots on one page',()=>{
 const sheet=railOverview(railDefaults,locations,atlas,'2027-05-25');
 const page=railPage(sheet,atlas);
 assert.equal((page.match(/<section/g)||[]).length,1);
 assert.equal((page.match(/<b>Parking<\/b>/g)||[]).length,6);
 assert.equal((page.match(/<b>Suggested field service meeting location<\/b>/g)||[]).length,6);
 assert.equal((page.match(/www.google.com\/maps\/search/g)||[]).length,12);
 for(const stop of railDefaults){
  assert.ok(page.includes(stop.place));
  assert.ok(page.includes(encodeURIComponent(stop.address)));
 }
 for(const name of ['Rude Rec Center south lot','Paco Sánchez Park lot','885 Tennyson','Get permission first','Mountair Park lot','E Kentucky Ave','Civic Center garage'])assert.ok(page.includes(name),name);
 assert.doesNotMatch(page,/NaN|undefined|May 31|Find nearby parking/);
 assert.equal(sheet.items[1].days,'Tue May 25');
 assert.equal(railOverview(railDefaults,locations,atlas).items[1].days,'Tue May 25, Mon May 31');
 assert.doesNotMatch(streetUrl(sheet),/Holden|Tennyson|Park|Tue/);
});
test('Edits persist in shared plans and appear in both card and PDF without stale lots or inserted HTML',()=>{
 const plan=defaultHostingPlan();
 changePick(plan,1,{...railDefaults[1],place:'New & improved',address:'50 A & B St',parking:'  Lot D · 9th & Main <script>  '},data);
 const saved=readHostingRecord({...hostingPayload(plan),revision:1}).plan;
 const spot=picks(saved)[1];
 assert.equal(spot.parking,'Lot D · 9th & Main <script>');
 for(const html of [railCards(saved,data),railPage(railOverview([spot],locations,atlas),atlas)]){
  assert.match(html,/Lot D · 9th &amp; Main &lt;script&gt;/);
  assert.doesNotMatch(html,/Paco Sánchez Park lot|<script>/);
 }
 assert.match(railCards(saved,data),/data-pick="parking"/);
 const edited={...spot,parking:''};
 assert.ok(railParking(edited,station(edited)).search);
 const other=railDefaults[3];
 assert.match(railParking({...other,address:'Another address'},station(other)).label,/RTD Park-n-Ride/);
 assert.ok(railParking(other,{...station(other),lat:38}).search);
});
test('Missing pins stay unpinned and ten selections use continuation pages with stable numbering',()=>{
 const stops=locations.slice(0,10).map((s,i)=>({id:s.id,place:'Gather at spot '+i,address:'Address '+i}));
 const sheet=railOverview(stops,[{...locations[0],lat:null},...locations.slice(1)],atlas);
 assert.equal(sheet.items[0].from,null);
 const html=railPage(sheet,atlas,streetUrl(sheet));
 assert.equal((html.match(/<section/g)||[]).length,2);
 assert.match(html,/Pin needed/);
 assert.match(html,/rail-num">10</);
 assert.equal((html.match(/<article/g)||[]).length,10);
 assert.doesNotMatch(html,/NaN|undefined/);
});
