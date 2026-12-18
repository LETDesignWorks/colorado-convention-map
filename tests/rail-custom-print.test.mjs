import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {railOverview} from '../assignments/meeting-print.mjs';
import {railDetails,closeupPage} from '../assignments/rail-closeups.mjs';
import {railPage,streetUrl} from '../assignments/meeting-map-page.mjs';

const locations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations;
const atlas={references:[],sites:[]};
function custom(assignments){
 const edited={...railDefaults[1],place:'Updated meeting area',address:'First Ave',parking:'Custom parking'};
 const sheet=railOverview([edited],locations,atlas);
 sheet.items[0].assignments=assignments;
 const detail=railDetails(sheet)[0];
 return [railPage(sheet,atlas,streetUrl(sheet)),closeupPage(detail,streetUrl(detail))];
}

test('the custom map and its close-up keep the host team, service date and one delegate count',()=>{
 const team={date:'2027-05-24',when:'Mon, May 24',names:'Partner & North + West <West>',delegates:50};
 for(const html of custom([team])){
  assert.match(html,/Updated meeting area/);
  assert.match(html,/Custom parking/);
  assert.match(html,/Mon, May 24/);
  assert.match(html,/Partner &amp; North \+ West &lt;West&gt;/);
  assert.equal((html.match(/50 delegates/g)||[]).length,1);
  assert.doesNotMatch(html,/No meeting|<West>|(?:href|src)="[^"]*(?:Partner|North|2027-05-24)/);
 }
});

test('saved weekdays are shown without an invented count or calendar date',()=>{
 for(const html of custom([{date:'',when:'Tue, Thu',names:'Manual host',delegates:null}])){
  assert.match(html,/Tue, Thu/);
  assert.match(html,/Manual host/);
  assert.doesNotMatch(html,/No meeting|\d+ delegates|null|undefined/);
 }
});

test('repeat visits keep each team with its date and count',()=>{
 for(const html of custom([
  {date:'2027-05-24',when:'Mon, May 24',names:'North',delegates:45},
  {date:'2027-05-25',when:'Tue, May 25',names:'West',delegates:1}
 ])){
  assert.match(html,/Mon, May 24.*North.*45 delegates/);
  assert.match(html,/Tue, May 25.*West.*1 delegate</);
  assert.doesNotMatch(html,/No meeting/);
 }
});

test('ordinary host lines keep the six stations together and large teams get continuation pages',()=>{
 const sheet=railOverview(railDefaults,locations,atlas);
 for(const entry of sheet.items)entry.assignments=[{when:'Mon, May 24',names:'North + South',delegates:50}];
 const first=railPage(sheet,atlas);
 assert.equal((first.match(/<section/g)||[]).length,1);
 assert.equal((first.match(/North \+ South/g)||[]).length,6);
 sheet.items[0].assignments[0].names='Additional congregation + '.repeat(8)+'Last partner';
 const long=railPage(sheet,atlas);
 assert.equal((long.match(/<section/g)||[]).length,2);
 assert.match(long,/Last partner/);
 assert.match(long,/rail-num">6</);
});
