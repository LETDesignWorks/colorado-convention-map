import test from 'node:test';
import assert from 'node:assert/strict';
import {locationUse,locationUseSheet,usagePages,panelUse} from '../assignments/location-use.mjs';
import {hostingReport,hostingSheets,defaultHostingPlan,dateLabel} from '../assignments/hosting-model.mjs';
import {meetingPanel} from '../assignments/meeting-days.mjs';
import {schedulePages} from '../assignments/rail-ui.mjs';
import {atlasFor,mapSheets} from '../assignments/meeting-atlas.mjs';
import {mapPage} from '../assignments/meeting-map-page.mjs';
import {workbookBytes} from '../assignments/excel-export.mjs';

const point=(id,name,busStatus='approved')=>({id,name,busStatus,address:'Main St',lat:39.7,lng:-104.9});
function fixture(){
 const plan={...defaultHostingPlan(),proposal:true,railStops:[{id:'rtd-1',place:'Park',address:'1 Pine St'}],meetingCapacity:250};
 const locations=[point(1,'22nd Ave - Denver'),point('fair','Fairgrounds'),point('empty','Unused & ready'),
  point('rtd-1','Planned rail','not-reviewed'),point('rtd-2','Other station','not-reviewed'),point('blocked','Unsuitable','not-suitable')];
 const congregations=['lead','two','third','partner'].map(id=>({id,name:id,planningRole:'invited',publishers:123}));
 for(const {date} of plan.days)plan.slots.push({id:'s'+date,meetingPointId:'fair',date,congregationId:'lead',hub:'ccc',delegates:50});
 plan.slots.push({...plan.slots[2],id:'second',congregationId:'two',support:[{id:'partner',publishers:29}]});
 plan.slots.push({...plan.slots[2],id:'other',congregationId:'third',meetingPointId:'rtd-1'});
 return {data:{locations,congregations,ready:true},plan};
}

test('PDF flags selected and other rail stations below the name, without marking regular halls',()=>{
 const {data,plan}=fixture();
 const marker='<br><strong class="rail-print-label">LIGHT RAIL</strong>';
 for(const mode of ['schedule','both','over70','atleast70']){
  plan.slots.find(s=>s.id==='other').leadPublishers=150;
  const html=schedulePages(hostingReport(plan,data),dateLabel,'','','summary',mode);
  assert.ok(html.includes('Planned rail'+marker+' · Park<small>1 Pine St</small>'));
  assert.equal(html.split(marker).length-1,1);
 }
 const station=data.locations.find(p=>p.id==='rtd-2');
 station.locationType='rail-station';
 plan.slots.find(s=>s.id==='other').meetingPointId=station.id;
 const report=hostingReport(plan,data),usage=usagePages(report.use);
 assert.ok(usage.includes('Other station'+marker));
 assert.ok(usage.includes('Planned rail'+marker));
 assert.equal(usage.split(marker).length-1,2);
 assert.ok(schedulePages(report,dateLabel,'','','summary').includes('Other station'+marker+'<small>Main St</small>'));
 assert.doesNotMatch(schedulePages(report,dateLabel,'','fair','summary'),/LIGHT RAIL/);
});

test('a busy site counts one date per day no matter how many groups or partners it has',()=>{
 const {plan,data}=fixture(),use=hostingReport(plan,data).use;
 assert.equal(use.rows.length,4);assert.equal(use.full,1);assert.equal(use.partial,1);assert.equal(use.unused,2);
 assert.equal(use.byId.get('fair').used,7);
 assert.deepEqual(use.byId.get('fair').counts,[1,1,2,1,1,1,1]);
 assert.equal(use.byId.get('1').label,'Unused · 0/7');
 assert.equal(use.byId.get('rtd-1').used,1);
 assert.ok(!use.byId.has('rtd-2')&&!use.byId.has('blocked'));
 assert.equal(use.byId.get('fair').open,'None');
});
test('moving one group from a multi-group site updates both locations and keeps the two Tuesdays distinct',()=>{
 const {plan,data}=fixture();
 plan.slots.find(s=>s.id==='second').meetingPointId='1';
 const report=hostingReport(plan,data),use=report.use,hall=use.byId.get('1');
 assert.deepEqual(hall.counts,[0,0,1,0,0,0,0]);
 assert.match(hall.open,/Mon May 24/);assert.match(hall.open,/Mon May 31/);assert.match(hall.open,/Tue Jun 1/);
 assert.doesNotMatch(hall.open,/Tue May 25/);assert.equal(use.byId.get('fair').used,7);
 assert.equal(use.rows.reduce((sum,x)=>sum+x.total,0),plan.slots.length);
 assert.match(meetingPanel(data.locations[0],report,[],true),/Some days · 1\/7/);
 assert.match(panelUse(hall),/Tue Jun 1/);
 const html=schedulePages(report,dateLabel,'2027-05-25','1','summary');
 assert.match(html,/Location used 1 of 7 days/);
 const atlas=atlasFor(report,data,dateLabel);
 assert.match(mapPage(mapSheets(atlas,'1')[0],atlas,0,1),/No meeting 5\/23/);
});
test('review shows approved locations with zero meetings, tentative and removed sites, and escapes names',()=>{
 const {plan,data}=fixture();
 const before=structuredClone(plan);
 const print=usagePages(locationUse(plan,data.locations));
 assert.match(print,/Unused &amp; ready/);assert.equal((print.match(/class="use-empty"/g)||[]).length,20);
 assert.match(print,/Check approval/);
 assert.doesNotMatch(usagePages(locationUse(plan,data.locations),'1'),/Fairgrounds/);
 assert.deepEqual(before,plan);
 plan.slots.at(-1).meetingPointId='missing';
 const use=locationUse(plan,data.locations);
 assert.equal(use.byId.get('missing').used,1);assert.equal(use.byId.get('rtd-1').used,0);
 assert.equal(locationUse(null,[]),null);
});
test('Excel includes all seven daily counts, highlights zeros and includes the full open date list',()=>{
 const {plan,data}=fixture(),sheets=hostingSheets(plan,data);
 const x=sheets.find(s=>s.name==='Location use');
 assert.deepEqual(x,locationUseSheet(locationUse(plan,data.locations)));
 assert.ok(x.rows.every(r=>r.length===x.headers.length));
 assert.equal(x.headers.length,x.widths.length);
 const r=x.rows.find(r=>r[0]==='22nd Ave - Denver');
 assert.equal(r[1].value,'Unused');assert.deepEqual(r.slice(2,4),[0,7]);
 assert.equal(r[4].value,0);assert.equal(r[4].style,9);assert.equal(r[11],0);assert.match(r[12],/Tue Jun 1/);
 assert.equal(x.rows.find(row=>row[0]==='Fairgrounds')[11],8);
 const bytes=new TextDecoder().decode(workbookBytes(sheets));
 assert.match(bytes,/Location use/);assert.match(bytes,/Tue May 25/);
});
test('full seven-date review remains available for empty plans and splits larger reports into balanced pages',()=>{
 const {plan}=fixture();plan.slots=[];plan.railStops=[];
 const use=locationUse(plan,Array.from({length:33},(_,i)=>point(i,'Site '+i)));
 assert.equal(use.unused,33);assert.equal(use.dates.length,7);
 assert.equal((usagePages(use).match(/class="use-sheet"/g)||[]).length,2);
});
