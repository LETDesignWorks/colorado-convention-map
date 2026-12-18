import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railDefaults,cleanPicks} from '../assignments/rail-picks.mjs';
import {railOverview} from '../assignments/meeting-print.mjs';
import {railDetails,closeupPage,closeupLayout} from '../assignments/rail-closeups.mjs';
import {streetUrl,chartLayout} from '../assignments/meeting-map-page.mjs';
import {jointTravel,trip} from '../assignments/group-travel.mjs';
import {schedulePages} from '../assignments/rail-ui.mjs';
import {simpleScheduleSheet} from '../assignments/simple-schedule.mjs';
import {defaultHostingPlan,hostingReport,hostingPayload,readHostingRecord,dateLabel} from '../assignments/hosting-model.mjs';
import {pairPending,canPairPending} from '../assignments/hosting-staff.mjs';

const locations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations.map(s=>({...s,locationType:'rail-station'}));
const atlas={sites:[{id:railDefaults[2].id,entries:[{date:'2027-05-26'}]}]};
test('six close-ups zoom to three separate labeled pins with unclipped badges and place-specific walking links',()=>{
 const overview=railOverview(railDefaults,locations,atlas);
 const sheets=railDetails(overview);
 assert.equal(sheets.length,6);
 for(const [i,s] of sheets.entries()){
  const url=streetUrl(s);
  assert.match(url,/USGSNAIPImagery/);
  assert.match(streetUrl(s,true),/USGSTopo/);
  assert.doesNotMatch(url,/Denver|Park|2027-05/);
  const {scale,boxes}=closeupLayout(s);
  assert.ok(scale>chartLayout(overview,[]).scale*4);
  assert.equal(boxes.length,3);
  assert.equal(new Set(boxes.map(b=>b.pin.x+','+b.pin.y)).size,3);
  for(const b of boxes){
   assert.ok(b.x>45&&b.x<455&&b.y>14&&b.y<448);
   assert.ok(b.pin.x>0&&b.pin.x<500&&b.pin.y>0&&b.pin.y<462);
   for(const c of boxes)if(c!==b)assert.ok(Math.abs(b.x-c.x)>=90||Math.abs(b.y-c.y)>=29);
  }
  const html=closeupPage(s,url);
  assert.equal((html.match(/data-rail-pin=/g)||[]).length,3);
  assert.equal((html.match(/travelmode=walking/g)||[]).length,2);
  assert.ok(html.includes(railDefaults[i].place));
  assert.doesNotMatch(html,/undefined|NaN/);
  assert.match(closeupPage(s),/Pin positions only/);
 }
 assert.match(closeupPage(sheets[2]),/Wed May 26/);
 assert.match(closeupPage(sheets[2]),/Get permission first/);
});
test('edits remove inappropriate map pins, retain manual replacements after save and keep private input out of map fetches',()=>{
 const spot={...railDefaults[0],parking:'New parking',address:'<West road>',place:'New park'};
 const details=s=>railDetails(railOverview([s],locations,atlas))[0];
 const stale=closeupPage(details(spot));
 assert.doesNotMatch(stale,/Rude|Holden|<West road>|data-rail-pin="[PM]"/);
 assert.match(stale,/Meeting pin pending/);
 assert.throws(()=>cleanPicks([{...spot,parkingPin:'39,105'}]));
 const plan={...defaultHostingPlan(),railStops:[{...spot,meetingPin:'39.7, -105',parkingPin:'39.7,-105.0001'}]};
 const saved=readHostingRecord({...hostingPayload(plan),revision:1}).plan.railStops[0];
 assert.equal(saved.parkingPin,'39.700000,-105.000100');
 const html=closeupPage(details(saved));
 assert.equal((html.match(/data-rail-pin=/g)||[]).length,3);
 assert.doesNotMatch(streetUrl(details(saved)),/New|West|park/);
});
const within={id:'a',name:'Lead',centerDrive:'≤75 min · 75 min',planningRole:'invited',publishers:108};
const over={id:'b',name:'Support',centerDrive:'Over 75 min · 76 min',planningRole:'invited',publishers:45};
test('individual bands and joint summaries distinguish mixed pairs, groups, city estimates and unknowns',()=>{
 const label=(first,...helpers)=>jointTravel({congregation:first,staffing:{helpers}}).summary;
 assert.equal(label(within,within),'Both within 75 min');
 assert.equal(label(over,over),'Both over 75 min');
 assert.equal(label(within,over),'1 within 75 min · 1 over 75 min');
 assert.equal(label(over,over,over),'All 3 over 75 min');
 assert.equal(label(over,within,{}),'1 within 75 min · 1 over 75 min · 1 to verify');
 assert.equal(trip({name:'Williston Spanish Group - ND'}).label,'Over 75 min (city estimate)');
 assert.equal(trip({...within,name:'Hot Springs - SD'}).band,'within');
});
test('Aspen completes the Wednesday group with a city estimate only when hall routing is unavailable',()=>{
 const aspen={name:'Aspen'};
 const group=jointTravel({congregation:over,staffing:{helpers:[over,aspen]}});
 assert.equal(group.summary,'All 3 over 75 min');
 assert.equal(group.trips[2].label,'Over 75 min (city estimate)');
 assert.equal(trip({...aspen,centerDrive:within.centerDrive}).band,'within');
 assert.equal(trip({name:'Aspen Grove'}).band,'unknown');
 assert.equal(trip({name:'Westridge Spanish - Craig CO'}).band,'over');
});
test('a pending proposal partner survives sharing and appears in reports without confirming dates or inflating totals',()=>{
 const c={id:'c',name:'Third',planningRole:'invited',centerDrive:'Over 75 min · 228 min'};
 const data={locations:[{id:'hall',name:'Hall'}],congregations:[within,over,c]};
 const plan={...defaultHostingPlan(),proposal:true,slots:[{id:'s',date:'2027-05-27',meetingPointId:'hall',hub:'ccc',congregationId:'a',delegates:50,support:[{id:'b',publishers:32}]}]};
 const report=hostingReport(plan,data);
 assert.equal(canPairPending(report,report.rows[0],{...c,planningRole:'volunteer-only'}),false);
 assert.equal(canPairPending(report,report.rows[0],within),false);
 assert.equal(canPairPending(report,report.rows[0],undefined),false);
 pairPending(plan,report,'s',c);
 assert.throws(()=>pairPending(plan,report,'s',c));
 const saved=readHostingRecord({...hostingPayload(plan),revision:3}).plan;
 const next=hostingReport(saved,data);
 assert.deepEqual(saved.profiles,[]);
 assert.equal(next.rows[0].capacity.publishers,140);
 assert.equal(next.listedDates.size,3);
 const sheet=simpleScheduleSheet(next);
 assert.equal(sheet.rows.length,1);assert.equal(sheet.rows[0][5],50);
 const pdf=schedulePages(next,dateLabel,'','','');
 for(const text of [JSON.stringify(sheet.rows),pdf]){
  assert.match(text,/Meeting together · 3 congregations/);
  assert.match(text,/1 within 75 min · 2 over 75 min/);
  assert.match(text,/turnout pending/i);
 }
});
