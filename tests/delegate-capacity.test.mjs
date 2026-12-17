import test from 'node:test';
import assert from 'node:assert/strict';
import {capacityBand,manualCapacity} from '../assignments/delegate-capacity.mjs';
import {hostingReport,hostingSheets,defaultHostingPlan,dateLabel} from '../assignments/hosting-model.mjs';
import {schedulePages} from '../assignments/rail-ui.mjs';
import {atlasFor,mapSheets} from '../assignments/meeting-atlas.mjs';
import {mapPage} from '../assignments/meeting-map-page.mjs';
import {rosterRows,rosterSheet} from '../assignments/roster-model.mjs';
import {workbookBytes} from '../assignments/excel-export.mjs';
import {renderAssignmentReportHtml} from '../assignments/report-pdf.mjs';
const day='2027-05-26';
function fixture(){
 const site={id:'s',name:'Main site',busStatus:'approved',lat:39.7,lng:-104.9};
 const row=(id,publishers,planningRole='invited')=>({id,name:id,publishers,planningRole});
 const data={locations:[site],congregations:[row('First',100),row('Help',60),row('Backup',200,'volunteer-only'),row('Second',141),row('Third',137)]};
 const slot=id=>({id,congregationId:id,meetingPointId:'s',date:day,hub:'ccc',delegates:50});
 const plan={...defaultHostingPlan(),proposal:true,meetingCapacity:170,slots:[
   {...slot('First'),support:[{id:'Help',publishers:43},{id:'Backup',publishers:50}]},slot('Second'),slot('Third')
 ]};
 const report=()=>hostingReport(plan,data);
 return {data,plan,report};
}
test('requires two publishers for each additional delegate, including the 71st',()=>{
 assert.deepEqual([139,140,141,142,143].map(n=>capacityBand(n).flag),['','70 only','70 only','Over 70','Over 70']);
 assert.equal(capacityBand(159).max,79);
});
test('each hosting group uses its own allocation, excluding on-call and other groups at that venue',()=>{
 const {report,plan}=fixture();
 const original=structuredClone(plan);
 const [a,b,c]=report().rows.map(r=>r.capacity);
 assert.deepEqual([a.publishers,a.max,a.flag,a.basis],[143,71,'Over 70','Combined team']);
 assert.deepEqual([a.room,a.host,a.check],[70,50,'host + site']);
 assert.deepEqual([b.flag,b.check,b.basis],['70 only','host','Lead alone']);
 assert.equal(c.flag,'');
 assert.deepEqual(plan,original);
 plan.slots[0].leadPublishers=96;
 assert.equal(report().rows[0].capacity.flag,'');
 plan.slots[0].leadPublishers=150;
 plan.meetingLimits=[{id:'s',capacity:180}];
 plan.profiles=[{id:'First',kind:'local',dates:[day],capacity:75}];
 assert.equal(report().rows[0].capacity.check,'');
});
test('unavailable and double-booked helpers and unverified estimates cannot produce flags',()=>{
 const {report,plan,data}=fixture();
 plan.profiles=[{id:'Help',kind:'visiting',dates:[]}];
 assert.equal(report().rows[0].capacity.flag,'');
 plan.profiles=[];plan.slots[2].support=[{id:'Help',publishers:10}];
 data.congregations.find(c=>c.id==='Second').publisherCountNeedsReview=true;
 assert.deepEqual(report().rows.map(r=>r.capacity.flag),['','','']);
});
test('PDF and printable maps show team potential on leads and partners only, preserving original group numbers',()=>{
 const {report,data}=fixture(),r=report();
 const html=schedulePages(r,dateLabel,day,'s','roster');
 assert.match(html,/Over 70<\/strong><small>Up to 71/);
 assert.match(html,/70 only<\/strong><small>Up to 70/);
 const over=schedulePages(r,dateLabel,day,'s','roster','over70');
 assert.match(over,/First/);assert.doesNotMatch(over,/Second|Third/);
 const both=schedulePages(r,dateLabel,day,'s','roster','atleast70');
 assert.match(both,/Second/);assert.doesNotMatch(both,/Third/);
 assert.equal(schedulePages(r,dateLabel,day,'other','roster','atleast70'),'');
 const atlas=atlasFor(r,data,dateLabel);
 const map=mapPage(mapSheets(atlas)[0],atlas,0,1);
 assert.equal(map.match(/Over 70 · 71 max/g)?.length,2);
 assert.equal(map.match(/70 only · 70 max/g)?.length,1);
});
test('Excel shortlist, full schedule and directory agree about partners and standby',()=>{
 const {plan,data}=fixture();
 const sheets=hostingSheets(plan,data);
 const short=sheets.find(s=>s.name==='70+ candidates');
 assert.equal(short.rows.length,2);
 assert.equal(short.rows[0][2].value,'Over 70');
 assert.deepEqual(short.rows[0].slice(3,8),[143,71,50,'First','Help (43)']);
 assert.equal(sheets[1].rows[1][15].value,'70 only');
 const directory=rosterSheet(rosterRows(data,plan));
 const field=id=>directory.rows.find(r=>r[0]===id).at(-1);
 assert.match(field('Help'),/Over 70 · Group estimate up to 71 delegates/);assert.equal(field('Backup'),'');assert.equal(field('Third'),'');
 for(const sheet of [...sheets,directory])assert.ok(sheet.rows.every(row=>row.length===sheet.headers.length));
 assert.match(new TextDecoder().decode(workbookBytes(sheets)),/70\+ candidates/);
});
test('manual map flags require an assignment and a verified primary publisher count',()=>{
 const item={id:'a',name:'First',days:['Wednesday'],assigned:true,publishers:142,planningRole:'invited',meetingPointName:'Hall'};
 assert.equal(manualCapacity({...item,assigned:false}),null);
 assert.equal(manualCapacity({...item,planningRole:'volunteer-only'}),null);
 assert.equal(manualCapacity({...item,publisherCountNeedsReview:true}),null);
 const html=renderAssignmentReportHtml({days:[],records:[item],total:1,assigned:1,unassigned:0});
 assert.match(html,/Over 70 · First/);
});
