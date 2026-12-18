import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultHostingPlan,hostingReport,cleanHostingPlan,hostingSheets} from '../assignments/hosting-model.mjs';
import {teamOptions,addTeamChoices,pairingPanel,returnToReserve,reserveSummary} from '../assignments/meeting-teams.mjs';
import {meetingDays,meetingPanel} from '../assignments/meeting-days.mjs';
import {rosterRows} from '../assignments/roster-model.mjs';

const wed='2027-05-26',thu='2027-05-27';
const site={id:'s',name:'Hall & park',busStatus:'approved',lat:39.7,lng:-104.9};
const invite=(id,publishers,extra={})=>({id,name:id,planningRole:'invited',language:'English',publishers,...extra});
const standby=(id,publishers,extra={})=>invite(id,publishers,{planningRole:'volunteer-only',...extra});
const slot=(id,date=wed)=>({id,date,hub:'ccc',congregationId:id,meetingPointId:'s',delegates:50});
function setup(){
 const plan={...defaultHostingPlan(),proposal:true,meetingCapacity:250,slots:[
   {...slot('a'),support:[{id:'partner',publishers:48}]},slot('b',thu),slot('c')
 ]};
 const data={ready:true,congregations:[invite('a',70),invite('partner',88),invite('b',97),invite('c',155),
  standby('small',9),standby('large',80),standby('other',55,{language:'Spanish'})],locations:[site]};
 const report=()=>hostingReport(plan,data);
 const options=()=>teamOptions(report(),data,true);
 return {plan,data,report,options};
}
const select=choices=>choices.map(x=>({id:x.c.id,slotId:x.row.id,publishers:x.publishers}));

test('invited-only review defaults to no volunteer-only suggestions or checked reserves',()=>{
 const {data,report,options}=setup();
 const base=teamOptions(report(),data);
 assert.equal(base.choices.length,0);
 assert.doesNotMatch(pairingPanel(base),/data-team-id/);
 assert.doesNotMatch(pairingPanel(options()),/type="checkbox" checked/);
 assert.match(reserveSummary(report(),data),/3 in reserve · 0 scheduled/);
});
test('returning helpers preserves all invited assignments and leaves the directory untouched',()=>{
 const {data,report,plan,options}=setup(), original=structuredClone(plan),directory=structuredClone(data);
 const {choices}=options();addTeamChoices(plan,choices,select(choices));
 assert.match(reserveSummary(report(),data),/1 in reserve · 2 scheduled/);
 assert.equal(returnToReserve(plan,data),2);
 assert.deepEqual(plan,original);assert.deepEqual(data,directory);
 assert.equal(returnToReserve(plan,data),0);
 assert.equal(report().listedDates.has('partner'),true);
 assert.doesNotMatch(reserveSummary(report(),data),/data-action/);
});
test('return to reserve protects existing leads and waits for the directory',()=>{
 const {data,plan}=setup();
 assert.throws(()=>returnToReserve(plan,{...data,ready:false}));
 plan.slots[2].congregationId='small';
 const before=structuredClone(plan);
 assert.throws(()=>returnToReserve(plan,data));
 assert.deepEqual(before,plan);
});

test('sub-100 hosts retain partners and receive different ministry backups without confirming dates',()=>{
 const {plan,data,report,options}=setup();
 const orig=structuredClone(plan);
 const choices=options().choices;
 assert.deepEqual(plan,orig);
 assert.deepEqual(select(choices),[{id:'large',slotId:'a',publishers:30},{id:'small',slotId:'b',publishers:3}]);
 addTeamChoices(plan,choices,select(choices));
 assert.deepEqual(plan.profiles,[]);
 assert.deepEqual(plan.slots[0].support[0],orig.slots[0].support[0]);
 assert.equal(options().choices.length,0);
 assert.equal(report().listedDates.size,6);
 assert.equal(report().scheduledDates.has('large'),false);
 assert.equal(report().rows[0].staffing.reserve,0);
 assert.deepEqual(cleanHostingPlan(plan).slots,plan.slots);
 assert.match(pairingPanel(options()),/2 of 2 have ministry backup/);
 assert.equal(rosterRows(data,plan).find(c=>c.id==='large').groups[0].role,'Backup');
 assert.ok(JSON.stringify(hostingSheets(plan,data)).includes('large (Volunteer-only) (30'));
});
test('only proposes same-language, known, unused, available congregations',()=>{
 const {plan,data,options}=setup();
 data.congregations.push(standby('unknown',null),standby('pending',42,{publisherCountNeedsReview:true}),standby('manual',50));
 data.assignments=[{congregationId:'manual'}];
 plan.profiles=[{id:'large',kind:'visiting',dates:[]},{id:'small',kind:'visiting',dates:[wed]}];
 assert.deepEqual(select(options().choices),[{id:'small',slotId:'a',publishers:9}]);
 plan.days.find(d=>d.date===wed).policy='local-only';
 assert.equal(options().choices.length,0);
 plan.days.find(d=>d.date===wed).policy='visiting-first';
 data.ready=false;assert.equal(options().choices.length,0);
 data.ready=true;plan.proposal=false;assert.equal(options().choices.length,0);
});
test('uses actual entered lead count, limits requests to ministry target, never guesses a missing count',()=>{
 const {plan,data,options}=setup();
 plan.slots[2].leadPublishers=31;
 data.congregations[0].publishers=null;
 assert.deepEqual(options().hosts.map(x=>x.id),['b','c']);
 assert.equal(options().choices.find(x=>x.row.id==='c').publishers,50);
 plan.slots[2].leadPublishers=100;
 assert.deepEqual(options().hosts.map(x=>x.id),['b']);
});
test('unplaced invited partner needs a selection without pins and otherwise defaults to the nearest eligible lead',()=>{
 const {data,options}=setup();
 data.congregations.push(invite('invited',32));
 assert.equal(options().choices.at(-1).row,null);
 const home=lat=>({point:{lat,lng:-105}});
 data.congregations.at(-1).home=home(39.71);
 data.congregations[2].home=home(39.7);
 data.congregations[0].home=home(40.9);
 assert.equal(options().choices.at(-1).row.id,'b');
});
test('stale and duplicate selections are rejected before any writes',()=>{
 const {plan,options}=setup();
 const {choices}=options(),items=select(choices);
 const before=structuredClone(plan);
 for(const selected of [[],[...items,items[0]],[items[0],{...items[1],publishers:56}],[{...items[0],slotId:'c'}]]){
  assert.throws(()=>addTeamChoices(plan,choices,selected));
  assert.deepEqual(plan,before);
 }
});
test('daily totals combine meetings at a site, use assigned amounts, and separate standby from primary publishers',()=>{
 const {plan,report,options}=setup();
 const {choices}=options();addTeamChoices(plan,choices,select(choices));
 plan.slots[2].leadPublishers=101;
 const {days}=meetingDays(report(),'s');
 assert.deepEqual(days.map(d=>[d.title,d.publishers,d.standby,d.delegates]),[
   ['Wednesday, May 26',219,30,100],['Thursday, May 27',97,3,50]]);
 assert.equal(days[0].groups.length,2);
 assert.match(meetingPanel(site,report(),[],true),/Hall &amp; park/);
 assert.match(meetingPanel(site,report(),[],true),/219 planned publishers/);
 assert.match(meetingPanel({...site,id:'other'},report(),[],true),/No congregations assigned/);
});
test('unknown counts, duplicates and manual weekdays do not inflate day totals',()=>{
 const {data,plan,report}=setup();
 data.congregations[0].publisherCountNeedsReview=true;
 plan.slots[2].support=[{id:'partner',publishers:48}];
 const manual=[{c:invite('partner',88),weekdays:['Wednesday']},{c:invite('x',21),weekdays:['Monday']},
   {c:standby('y',12),weekdays:[]}];
 const {days,extra}=meetingDays(report(),'s',manual);
 assert.equal(days[0].missing,1);assert.equal(days[0].duplicates,true);
 assert.equal(days[0].publishers,203);
 assert.deepEqual(extra.map(d=>[d.title,d.publishers,d.standby]),[['Monday',21,0],['Day not set',0,12]]);
 assert.match(meetingPanel(site,null,[],false),/Checking assignments/);
});
