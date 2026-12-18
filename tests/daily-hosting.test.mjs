import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentStatus,setLocationDecision,keepLocationDecisions,SERVICE_DATES,dateLabel,defaultHostingPlan,cleanHostingPlan,congregationProfile,hostingReport,suggestHosting,hostingPayload,readHostingRecord,hostingRevision,hostingSheets} from '../assignments/hosting-model.mjs';
const center=(id,lat)=>({id,name:id,lat,lng:-104.99});
const point=(id,lat,busStatus='approved')=>({...center(id,lat),address:id+' address',busStatus});
const home=(id,lat)=>({id,name:id,home:{address:id+' home',point:lat?center(id,lat):null,status:lat?'mapped':'missing'}});
const data=()=>({ready:true,centers:[center('ccc',39.74),center('dtc',39.62)],locations:[point('Denver hall',39.745),point('DTC hall',39.621),point('Conditional',39.74,'conditional'),point('Unsuitable',39.74,'not-suitable'),point('Unreviewed',39.74,'not-reviewed')],congregations:[home('Local central',39.744),home('Local south',39.622),home('Visiting',40.8),home('Address missing',null)],assignments:[]});
const setup=(date=SERVICE_DATES[0],total=100,dtc=50)=>{const plan=defaultHostingPlan();Object.assign(plan.days.find(d=>d.date===date),{total,dtc});return plan;};
const slot=(id,overrides={})=>({id,date:SERVICE_DATES[0],congregationId:'Local central',meetingPointId:'Denver hall',hub:'ccc',delegates:50,...overrides});
// IDs are deliberately independent of display names.
function fixture(){const d=data();for(const c of d.congregations)c.id=c.id.replaceAll(' ','_');for(const p of d.locations)p.id=p.id.replaceAll(' ','_');return d;}
const validSlot=(id,overrides={})=>({...slot(id),congregationId:'Local_central',meetingPointId:'Denver_hall',...overrides});
test('automatic host suggestions keep on-call congregations in reserve',()=>{
 const plan=setup(),data=fixture();
 for(const congregation of data.congregations)congregation.planningRole='volunteer-only';
 const result=suggestHosting(plan,data,SERVICE_DATES[0]);
 assert.deepEqual(result.slots,[]);assert.deepEqual(result.remaining,{ccc:50,dtc:50});
});
test('the seven service dates exclude May 28–30 and include the two confirmed post-convention days',()=>{
 assert.deepEqual(SERVICE_DATES,['2027-05-23','2027-05-24','2027-05-25','2027-05-26','2027-05-27','2027-05-31','2027-06-01']);assert.match(dateLabel(SERVICE_DATES[0]),/Sun/);assert.equal(defaultHostingPlan().days[5].policy,'local-only');assert.equal(defaultHostingPlan().days[2].policy,'visiting-first');
});
test('DTC is part of the daily total, unknown totals stay unknown, zero is a valid forecast',()=>{
 const p=setup(),d=fixture();let r=hostingReport(p,d);assert.deepEqual(r.days[0].demand,{ccc:50,dtc:50});assert.equal(r.days[1].demand.ccc,null);
 Object.assign(p.days[0],{total:0,dtc:0});r=hostingReport(p,d);assert.equal(r.days[0].shortfall.ccc,0);p.days[0].dtc=1;r=hostingReport(p,d);assert.equal(r.days[0].demand.ccc,null);assert.match(r.days[0].issues[0],/cannot exceed/);assert.throws(()=>suggestHosting(p,d,SERVICE_DATES[0]),/cannot exceed/);
});
test('local and visiting classification can be overridden, while missing addresses are flagged',()=>{
 const p=defaultHostingPlan(),d=fixture();assert.equal(congregationProfile(p,d.congregations[0],d.centers).kind,'local');assert.equal(congregationProfile(p,d.congregations[2],d.centers).available.length,0);assert.equal(congregationProfile(p,d.congregations[3],d.centers).kind,'unknown');
 p.profiles.push({id:'Address_missing',kind:'visiting',dates:['2027-05-27'],capacity:30,notes:'In Denver for convention'});const prof=congregationProfile(p,d.congregations[3],d.centers);assert.equal(prof.kind,'visiting');assert.deepEqual(prof.available,['2027-05-27']);assert.equal(prof.capacity,30);
});
test('suggestions match DTC delegates near DTC and Denver demand near the Convention Center, using approved venues only',()=>{
 const p=setup(),d=fixture(),suggestions=suggestHosting(p,d,SERVICE_DATES[0]);assert.equal(suggestions.slots.length,2);assert.equal(suggestions.slots.find(s=>s.hub==='dtc').meetingPointId,'DTC_hall');assert.equal(suggestions.slots.find(s=>s.hub==='ccc').meetingPointId,'Denver_hall');assert.deepEqual(suggestions.remaining,{ccc:0,dtc:0});assert.equal(p.slots.length,0);
 for(const s of suggestions.slots)assert.equal(d.locations.find(p=>p.id===s.meetingPointId).busStatus,'approved');
});
test('visiting congregations enter suggestions only on their stated dates, with local hosts favored afterward',()=>{
 const d=fixture(),p=setup('2027-05-27',50,0);p.profiles.push({id:'Visiting',kind:'auto',dates:['2027-05-27','2027-06-01'],capacity:null,notes:''});
 assert.equal(suggestHosting(p,d,'2027-05-27').slots[0].congregationId,'Visiting');Object.assign(p.days[0],{total:50,dtc:0});assert.notEqual(suggestHosting(p,d,'2027-05-23').slots[0].congregationId,'Visiting');
 Object.assign(p.days[6],{total:50,dtc:0});assert.notEqual(suggestHosting(p,d,'2027-06-01').slots[0].congregationId,'Visiting');p.days[6].policy='visiting-first';assert.equal(suggestHosting(p,d,'2027-06-01').slots[0].congregationId,'Visiting');
});
test('all congregations remain in coverage, with availability and hosting reported separately',()=>{
 const d=fixture(),p=setup();p.slots=[validSlot('host')];const r=hostingReport(p,d);assert.equal(r.totalCongregations,4);assert.equal(r.hostedCount,1);assert.equal(r.unplanned.length,3);assert.ok(r.unplanned.some(c=>c.id==='Address_missing'));assert.equal(r.profiles.get('Visiting').available.length,0);
});
test('daily venue capacity is shared across pickup areas and congregations',()=>{
 const d=fixture(),p=setup('2027-05-23',100,30);d.locations=[d.locations[0]];const suggested=suggestHosting(p,d,SERVICE_DATES[0]);assert.equal(suggested.slots.reduce((n,s)=>n+s.delegates,0),50);assert.equal(suggested.remaining.ccc+suggested.remaining.dtc,50);
 p.meetingLimits=[{id:'Denver_hall',capacity:100}];assert.equal(suggestHosting(p,d,SERVICE_DATES[0]).slots.reduce((n,s)=>n+s.delegates,0),80);
});
test('over-capacity and duplicate daily hosts are flagged and excluded from coverage',()=>{
 const p=setup(),d=fixture();p.slots=[validSlot('one'),validSlot('two',{congregationId:'Local_south',hub:'dtc'})];let r=hostingReport(p,d);assert.equal(r.days[0].planned.ccc+r.days[0].planned.dtc,0);assert.ok(r.rows.every(r=>r.issues.some(s=>s.includes('meeting point’s daily capacity'))));
 p.slots[1].meetingPointId='DTC_hall';p.slots[1].congregationId='Local_central';r=hostingReport(p,d);assert.ok(r.rows.every(r=>r.issues.some(s=>s.includes('more than one hosting slot'))));
});
test('changed approvals keep old slots visible for review without counting their delegates',()=>{
 const p=setup(),d=fixture();p.slots=[validSlot('saved')];assert.equal(hostingReport(p,d).days[0].planned.ccc,50);d.locations[0].busStatus='conditional';const r=hostingReport(p,d);assert.equal(r.rows.length,1);assert.equal(r.days[0].planned.ccc,0);assert.equal(r.approvalProblems,1);assert.throws(()=>suggestHosting(p,d,SERVICE_DATES[0]),/flagged/);
});
test('changing availability or post-convention policy reveals invalid saved slots',()=>{
 const p=setup('2027-06-01',50,0),d=fixture();p.slots=[validSlot('visitor',{date:'2027-06-01',congregationId:'Visiting'})];p.profiles=[{id:'Visiting',kind:'visiting',dates:['2027-06-01'],capacity:50,notes:''}];assert.match(hostingReport(p,d).rows[0].issues.join(' '),/local congregations only/);p.days[6].policy='visiting-first';assert.equal(hostingReport(p,d).rows[0].valid,true);p.profiles[0].dates=[];assert.match(hostingReport(p,d).rows[0].issues.join(' '),/not available/);
});
test('suggestions preserve existing hosts and rotate to congregations without another hosting day',()=>{
 const p=setup('2027-05-24',50,0),d=fixture();p.slots=[validSlot('prior')];const next=suggestHosting(p,d,'2027-05-24');assert.equal(next.slots[0].congregationId,'Local_south');assert.equal(p.slots.length,1);p.slots.push({...next.slots[0],id:'accepted'});assert.equal(suggestHosting(p,d,'2027-05-24').slots.length,0);
});
test('planning inputs save and reload with revision checks without changing map assignments',()=>{
 const p=setup();p.slots=[validSlot('slot')];p.apiKey='never-save';const payload=hostingPayload(p),record={id:'record',revision:2,...payload};assert.equal(readHostingRecord(record).plan.slots[0].meetingPointId,'Denver_hall');assert.equal(hostingRevision(record,2),3);assert.throws(()=>hostingRevision(record,1),/changed elsewhere/);assert.throws(()=>hostingRevision(null,1),/changed elsewhere/);assert.equal(JSON.stringify(payload).includes('never-save'),false);assert.equal(readHostingRecord({...record,recordType:'congregation-assignment'}),null);
});
test('malformed dates, non-whole delegate counts and duplicate slot identifiers are rejected',()=>{
 const p=setup();p.slots=[validSlot('a',{date:'2027-05-28'})];assert.throws(()=>cleanHostingPlan(p),/seven service dates/);p.slots=[validSlot('a'),validSlot('a')];assert.throws(()=>cleanHostingPlan(p),/identifier/);p.slots=[];p.days[0].total=10.5;assert.throws(()=>cleanHostingPlan(p),/whole number/);
});
test('Excel includes day totals, meeting names, congregation names, availability and transparent assumptions',()=>{
 const p=setup(),d=fixture();p.slots=[validSlot('one')];const sheets=hostingSheets(p,d);assert.equal(sheets.length,5);assert.equal(sheets[4].name,"Location use");assert.equal(sheets[0].rows.length,7);assert.equal(sheets[1].rows[0][1],'Denver hall');assert.equal(sheets[1].rows[0][3],'Local central');assert.equal(sheets[2].rows.length,4);assert.ok(sheets[3].rows.some(r=>String(r[1]).includes('not driving times')));
});
test('SMPW reduces the correct pickup areas before suggestions and remaining assignments',()=>{
 const plan=setup(SERVICE_DATES[0],200,60),data=fixture();
 Object.assign(plan.days[0],{smpw:40,smpwDtc:15});
 plan.slots=[validSlot('existing',{delegates:30})];
 const day=hostingReport(plan,data).days[0];
 assert.deepEqual(day.demand,{ccc:115,dtc:45});
 assert.equal(day.forCongregations,160);assert.equal(day.stillToAssign,130);
 assert.deepEqual(day.shortfall,{ccc:85,dtc:45});
 const otherArea=hostingReport({...plan,slots:[validSlot('extra',{hub:'dtc',delegates:50})]},data).days[0];
 assert.equal(otherArea.excess.dtc,5);assert.equal(otherArea.stillToAssign,115);
 const next=suggestHosting(plan,data,SERVICE_DATES[0]);
 assert.equal(next.slots.find(s=>s.hub==='dtc').delegates,45);
 assert.deepEqual(hostingSheets(plan,data)[0].rows[0].slice(-4),[40,15,160,130]);
});
test('all-SMPW days need no host slots; invalid counts flag only the affected day',()=>{
 const plan=setup(SERVICE_DATES[0],100,30),data=fixture();
 Object.assign(plan.days[0],{smpw:100,smpwDtc:30});
 assert.deepEqual(suggestHosting(plan,data,SERVICE_DATES[0]),{slots:[],remaining:{ccc:0,dtc:0}});
 for(const [smpw,smpwDtc,pattern] of [[101,30,/cannot exceed the daily total/],[20,25,/cannot exceed either/],[40,31,/cannot exceed either/],[80,0,/At least 10/]]){
  Object.assign(plan.days[0],{smpw,smpwDtc});const [day,following]=hostingReport(plan,data).days;
  assert.deepEqual(day.demand,{ccc:null,dtc:null});assert.equal(day.stillToAssign,null);
  assert.match(day.issues.join(' '),pattern);assert.deepEqual(following.issues,[]);
  assert.throws(()=>suggestHosting(plan,data,SERVICE_DATES[0]),pattern);
 }
 plan.days[0].total=null;plan.days[0].smpw=5;assert.equal(hostingReport(plan,data).days[0].forCongregations,null);
 for(const count of [-1,1.5]){plan.days[0].smpw=count;assert.throws(()=>cleanHostingPlan(plan),/whole number/);}
});
test('legacy plans default to zero SMPW and current counts round-trip in shared plan payloads',()=>{
 const plan=setup();delete plan.days[0].smpw;delete plan.days[0].smpwDtc;
 assert.deepEqual(hostingReport(plan,fixture()).days[0].demand,{ccc:50,dtc:50});
 Object.assign(plan.days[0],{smpw:30,smpwDtc:10});
 const saved=readHostingRecord({...hostingPayload(plan),id:'example',revision:1});
 assert.deepEqual(saved.plan.days[0],plan.days[0]);
});

test('co-hosts share one delegate group and reserve ministry support cannot fill hospitality alone',()=>{
 const plan=setup(SERVICE_DATES[0],50,0),data=fixture();
 const [lead,cohost,reserve]=data.congregations;
 for(const c of data.congregations)Object.assign(c,{planningRole:'invited',publishers:100});
 Object.assign(lead,{publisherCountNeedsReview:true});Object.assign(reserve,{planningRole:'volunteer-only'});
 plan.slots=[validSlot('group')];
 const coverage=()=>hostingReport(plan,data).rows[0].staffing;
 assert.equal(coverage().leadCount,null);
 plan.slots[0].leadPublishers=35;
 plan.profiles=[{id:reserve.id,kind:'visiting',dates:[SERVICE_DATES[0]],capacity:null,notes:''}];
 plan.slots[0].support=[{id:reserve.id,publishers:15}];
 assert.deepEqual([coverage().ministryGap,coverage().combinedGap],[0,50]);
 plan.slots[0].support.push({id:cohost.id,publishers:50});
 const report=hostingReport(plan,data);
 assert.deepEqual([coverage().ministryGap,coverage().combinedGap],[0,0]);
 assert.deepEqual([report.days[0].planned.ccc,report.days[0].hosts,report.days[0].backups],[50,2,1]);
 assert.ok(report.scheduledDates.get(cohost.id).has(SERVICE_DATES[0]));
 assert.deepEqual(readHostingRecord({...hostingPayload(plan),revision:1}).plan.slots,plan.slots);
 const meeting=hostingSheets(plan,data)[1].rows[0];assert.ok(meeting.includes('Visiting (Volunteer-only) (15)'));
 plan.slots[0].leadPublishers=0;plan.slots[0].support=[{id:reserve.id,publishers:80}];
 assert.deepEqual([coverage().ministryGap,coverage().combinedGap],[0,50]);
 plan.profiles[0].dates=[];
 assert.match(coverage().helpers[0].issue,/Unavailable/);
 assert.deepEqual([coverage().ministryGap,coverage().combinedGap],[50,100]);
});
test('support is reserved for its group on that date and duplicate or invalid counts are rejected',()=>{
 const plan=setup(SERVICE_DATES[0],100,0),data=fixture();
 data.congregations.forEach(c=>Object.assign(c,{planningRole:'invited',publishers:25}));
 const helper=data.congregations[1].id;
 plan.slots=[validSlot('group',{support:[{id:helper,publishers:25}]})];
 const result=suggestHosting(plan,data,SERVICE_DATES[0]);
 assert.equal(result.slots.length,0);
 plan.slots[0].support.push({id:helper,publishers:2});
 assert.throws(()=>cleanHostingPlan(plan),/only once/);plan.slots[0].support.pop();
 plan.slots[0].support[0].publishers=-1;assert.throws(()=>cleanHostingPlan(plan),/whole number/);
});

import {centerRoutes,driveBand} from '../assignments/center-drives.mjs';
import {changePick,picks,railDefaults,cleanPicks} from '../assignments/rail-picks.mjs';
test('CCC labels use unrounded driving seconds, reject bad pins and group shared halls',async()=>{
 assert.equal(driveBand(4500),'≤75 min');
 assert.equal(driveBand(4500.01),'Over 75 min');
 assert.equal(driveBand(null),'Check route');
 let calls=0;
 const routes=centerRoutes({lat:39.74,lng:-105},async url=>{
   calls++;assert.match(url,/driving\/-105.000000,39.740000;.*sources=0&destinations=1;2/);
   return {ok:true,json:async()=>({code:'Ok',durations:[[4498,4600]]})};
 });
 const a={point:{lat:40,lng:-105}},b={point:{lat:40.1,lng:-105}},bad={point:{lat:39,lng:106}};
 await routes.ensure([a,b,b,bad]);await routes.ensure([a]);
 assert.equal(calls,1);assert.equal(routes.label(a),'≤75 min · 75 min');
 assert.equal(routes.label(b),'Over 75 min · 77 min');assert.equal(routes.label(bad),'Check route');
});
test('proposal changes follow the station, persist, and never approve it',()=>{
 const plan=defaultHostingPlan();plan.proposal=true;
 const date=plan.days[0].date,id=railDefaults[0].id;
 plan.slots=[{id:'draft',date,meetingPointId:id,hub:'ccc',delegates:50,congregationId:'test'}];
 const station={id:'rtd-12345',lat:39.72,lng:-105,locationType:'rail-station',busStatus:'not-reviewed'};
 const data={locations:[station],congregations:[],centers:[]};
 changePick(plan,0,{id:station.id,place:'Park',address:'Test street'},data);
 const restored=cleanHostingPlan(JSON.parse(hostingPayload(plan).planJson));
 assert.equal(restored.slots[0].meetingPointId,station.id);
 assert.equal(picks(restored)[0].place,'Park');
 assert.equal(hostingReport(restored,data).approvalProblems,1);
 assert.throws(()=>cleanPicks([railDefaults[0],railDefaults[0]]));
 assert.equal(picks(defaultHostingPlan())[0].id,id);
});
test('five-group daily venue limit is independent of delegate capacity',()=>{
 const plan=defaultHostingPlan();plan.meetingLimits=[{id:'one',groups:5,capacity:250}];
 plan.slots=Array.from({length:6},(_,i)=>({id:'group'+i,congregationId:'c'+i,date:plan.days[0].date,delegates:25,hub:'ccc',meetingPointId:'one'}));
 const check=()=>hostingReport(plan,{}).rows.some(r=>r.issues.some(s=>s.includes('group limit')));
 assert.equal(check(),true);plan.slots.pop();assert.equal(check(),false);
});

import {pasteSchedule} from '../assignments/roster-paste.mjs';
test('spreadsheet import validates daily targets, duplicate use and preserves original',()=>{
 const plan=defaultHostingPlan();plan.days.forEach((d,i)=>d.total=i?0:50);
 const data={ready:true,locations:[{...point('ah',39.74),name:'Assembly Hall'},{...point('dc',39.8),name:'Douglas County Fairgrounds'}],centers:[center('ccc',39.74)],congregations:[{id:'A',name:'A',planningRole:'invited',publishers:117,home:{point:{lat:39.74,lng:-104.99}}}]};
 const draft=pasteSchedule('1\tAH\tA',plan,data);
 assert.equal(draft.slots.length,1);assert.equal(draft.meetingLimits[0].groups,5);assert.equal(plan.slots.length,0);
 assert.throws(()=>pasteSchedule('1 AH A A',plan,data),/Duplicate/);
 assert.throws(()=>pasteSchedule('2 AH A',plan,data),/Day 1/);
});

import {scheduleView,scheduleIndex,rosterRows} from '../assignments/roster-model.mjs';
test('new devices preview the latest populated proposal and can switch without rewriting a plan',()=>{
 const empty=defaultHostingPlan(),earlier={...empty,proposal:true,slots:[validSlot('A')]},later={...empty,proposal:true,slots:[validSlot('B')]};
 const items=[{id:'old',updated:6,plan:earlier},{id:'new',updated:9,plan:later},{id:'blank',updated:11,plan:empty}];
 assert.equal(scheduleView(empty,items),later);
 assert.equal(scheduleView(earlier,items),earlier);
 assert.equal(scheduleView(earlier,items,'new'),later);
 assert.equal(scheduleView(empty,items,'current'),empty);
 assert.equal(scheduleView(empty,[]),empty);
 assert.equal(scheduleView(later,items,'map'),null);
 assert.deepEqual(empty.slots,[]);
});
test('tentative lead and support dates stay visible without adding unapproved groups to coverage',()=>{
 const data=fixture(),plan=setup(SERVICE_DATES[3],50,0);
 plan.proposal=true;
 for(const c of data.congregations)c.planningRole='invited';
 plan.slots=[validSlot('B',{meetingPointId:'Conditional',date:SERVICE_DATES[3],congregationId:'Visiting',support:[{id:'Local_central',publishers:35}]}),validSlot('A')];
 const before=JSON.stringify(plan);
 const index=scheduleIndex(rosterRows(data,plan)),report=hostingReport(plan,data);
 assert.equal(index.size,2);
 assert.deepEqual(index.get('Local_central').map(g=>[g.weekday,g.meetingPointId,g.role]),[['Sunday','Denver_hall','Lead'],['Wednesday','Conditional','Support']]);
 assert.equal(index.get('Visiting')[0].partners,'Local central');
 assert.equal(report.days[3].planned.ccc,0);
 assert.equal(report.scheduledDates.has('Visiting'),false);
 assert.equal(report.listedDates.get('Visiting').has(SERVICE_DATES[3]),true);
 assert.match(exportedDates('Visiting'),/2027-05-26 \(pending\)/);
 function exportedDates(id){const s=hostingSheets(plan,data).find(x=>x.name==='Congregation availability');return s.rows[data.congregations.findIndex(c=>c.id===id)][7];}
 assert.equal(JSON.stringify(plan),before);
});

test('location decisions apply to one dated group only and survive a shared save',()=>{
 const plan=setup(),data=fixture();plan.proposal=true;
 plan.slots=[validSlot('first'),validSlot('second',{date:SERVICE_DATES[1]})];
 assert.equal(assignmentStatus(plan,plan.slots[0]),'Proposed');
 setLocationDecision(plan,'first',true,data.locations);
 const read=readHostingRecord({...hostingPayload(plan),id:'sample',revision:1}).plan;
 assert.deepEqual(read.slots.map(s=>assignmentStatus(read,s)),['Official','Proposed']);
 assert.equal(read.proposal,true);
 assert.equal(read.slots[0].delegates,50);
 const edit=f=>{const next=structuredClone(read);f(next.slots[0]);return keepLocationDecisions(read,next).slots[0].official;};
 assert.equal(edit(s=>s.delegates=45),true);
 assert.equal(edit(s=>s.date=SERVICE_DATES[2]),false);
 assert.equal(edit(s=>s.meetingPointId='DTC_hall'),false);
 assert.equal(edit(s=>s.congregationId='Local_south'),false);
 assert.equal(edit(s=>s.support=[{id:'Local_south',publishers:3}]),false);
 setLocationDecision(read,'first',false,data.locations);
 assert.equal(assignmentStatus(read,read.slots[0]),'Proposed');
 read.slots[0].meetingPointId='Conditional';
 assert.throws(()=>setLocationDecision(read,'first',true,data.locations),/approved/);
 assert.throws(()=>setLocationDecision(read,'first',true,[]),/approved/);
 assert.equal(assignmentStatus({},{}),'Scheduled');
});
