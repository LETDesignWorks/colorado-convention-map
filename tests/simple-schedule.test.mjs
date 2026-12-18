import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simpleScheduleSheet} from '../assignments/simple-schedule.mjs';
import {hostingReport,defaultHostingPlan} from '../assignments/hosting-model.mjs';
import {driveBand} from '../assignments/center-drives.mjs';
import {workbookBytes} from '../assignments/excel-export.mjs';

function fixture(){
 const person=(id,publishers,time,planningRole='invited')=>({id,name:id,publishers,planningRole,centerDrive:driveBand(time)+' · 75 min'});
 const data={locations:[{id:'hall',name:'East Hall',address:'1 Main St, Denver, CO'},{id:'rtd-176',name:'Knox Station',address:'Station platform'}],
  congregations:[person('First',100,4500),person('Partner',80,4500.1),person('Reserve',200,300,'volunteer-only'),
   person('Solo',142,4400),person('Unknown',null,null),person('Small',139,3900)]};
 const slot=(id,date='2027-05-26')=>({id,congregationId:id,meetingPointId:'hall',date,hub:'ccc',delegates:50});
 const plan={...defaultHostingPlan(),proposal:true,slots:[
  slot('Unknown','2027-06-01'),
  {...slot('First'),support:[{id:'Partner',publishers:40},{id:'Reserve',publishers:50}]},
  {...slot('Solo','2027-05-25'),meetingPointId:'rtd-176',delegates:35},slot('Small')
 ]};
 return {plan,data,sheet:()=>simpleScheduleSheet(hostingReport(plan,data))};
}
test('one row per group in date order with matching home drive bands, addresses and no double counted delegates',()=>{
 const {sheet,plan}=fixture(),before=structuredClone(plan);
 const s=sheet();
 assert.equal(s.headers.length,7);
 assert.equal(s.headers[3],'Congregation’s distance from the Convention Center');
 assert.deepEqual(s.rows.map(r=>r[1]),['Tuesday','Wednesday','Wednesday','Tuesday']);
 assert.equal(s.rows.length,plan.slots.length);
 assert.equal(s.rows.reduce((n,r)=>n+r[5],0),185);
 assert.equal(new Date((s.rows[0][0]-25569)*86400000).toISOString().slice(0,10),'2027-05-25');
 assert.deepEqual(s.rows[1].slice(2),['Meeting together · 3 congregations\n1. First\n2. Partner\n3. Reserve (Volunteer-only)','2 within 75 min · 1 over 75 min\n1. Within 75 min · 75 min\n2. Over 75 min · 75 min\n3. Within 75 min · 75 min','East Hall\n1 Main St, Denver, CO\nProposed',50,'Yes']);
 assert.deepEqual(s.rows.map(r=>r[6]),['Yes','Yes','No','Check roster']);
 assert.equal(s.rows[3][3],'Check route');
 assert.ok(s.heights[1]>=54);
 assert.deepEqual(plan,before);
 plan.slots[1].support[0].publishers=39;
 assert.equal(sheet().rows[1][6],'No','on-call publishers cannot qualify a team');
});
test('uses the selected meeting spot rather than the platform and follows plan edits',()=>{
 const {plan,sheet}=fixture();
 assert.match(sheet().rows[0][4],/Knox Station · Paco Sánchez Park\n1290 Knox Ct/);
 plan.railStops=[{id:'rtd-176',place:'Updated meeting point',address:'10 A & B St'}];
 assert.equal(sheet().rows[0][4],'Knox Station · Updated meeting point\n10 A & B St\nProposed');
 plan.slots[2].official=true;
 assert.equal(sheet().rows[0][4],'Knox Station · Updated meeting point\n10 A & B St\nOfficial');
 assert.match(sheet().rows[1][4],/Proposed$/);
});
test('simple XLSX has one filterable print-ready worksheet, Excel dates, numeric delegates and literal names',()=>{
 const {data,sheet}=fixture();
 data.congregations[3].name='=2+3 <Solo>';
 const xml=new TextDecoder().decode(workbookBytes([sheet()]));
 assert.equal((xml.match(/<sheet name=/g)||[]).length,1);
 assert.match(xml,/<sheet name="Schedule"/);
 assert.match(xml,/<pane ySplit="1"/);
 assert.match(xml,/Print_Titles/);
 assert.match(xml,/<autoFilter ref="A1:G5"/);
 assert.match(xml,/orientation="landscape" fitToWidth="1" fitToHeight="0"/);
 assert.match(xml,/<c r="A2" s="11"><v>\d+<\/v>/);
 assert.match(xml,/<c r="F2" s="14"><v>35<\/v>/);
 assert.match(xml,/=2\+3 &lt;Solo&gt;/);
 assert.doesNotMatch(xml,/<f>|Station platform|Daily delegate coverage|Planning assumptions/);
});
