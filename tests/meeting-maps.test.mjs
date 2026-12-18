import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atlasFor,mapSheets,driveLabel,gaps,gapPages,loadMeetingTimes,timeFor} from '../assignments/meeting-atlas.mjs';
import {chartLayout,mapPage} from '../assignments/meeting-map-page.mjs';
import {destinations,focusPair} from '../assignments/meeting-focus.mjs';
import {dateLabel} from '../assignments/hosting-model.mjs';
import {renderAssignmentReportHtml} from '../assignments/report-pdf.mjs';
import {buildAssignmentReport} from '../assignments/report-model.mjs';
const points=[{id:'s',name:'South & West',lat:39.6,lng:-104.9},{id:'e',name:'East',lat:39.7,lng:-104.8}];
const cs=['A','B','C','D','E','F','G'].map((id,i)=>({id,name:i===3?'<D>':id,planningRole:i===2||i===4?'volunteer-only':i===5?'unlisted':'invited',
 home:i===6?null:{point:{lat:39.7+i/100,lng:-105}},centerDrive:'Over 75 min from CCC'}));
const env={congregations:cs,locations:points,centers:[]};
const row=(i,helpers=[])=>({valid:false,congregationId:'A',meetingPointId:points[i].id,point:points[i],staffing:{helpers}});
const report={plan:{railStops:[]},days:[{date:'2027-05-24',rows:[row(0,[{id:'B',issue:'Confirm date'},{id:'C',reserve:true},{id:'G'}])]},{date:'2027-05-26',rows:[row(1)]}]};
test('all provisional roles count once, with a separate roll of genuine gaps even when printing one map',()=>{
 const a=atlasFor(report,env,dateLabel);
 assert.deepEqual(a.summary.groups.map(g=>g.people.map(p=>p.id)),[['D'],['E'],['F']]);
 const html=gapPages(a.summary);
 assert.match(html,/&lt;D&gt;/);assert.doesNotMatch(html,/<D>/);
 const s=mapSheets(a,'s','2027-05-24');assert.equal(s.length,1);
 assert.equal(mapSheets(a,'s','2027-05-26').length,0);
 assert.equal(a.summary.count,3);assert.equal(mapSheets(a).flatMap(s=>s.items).length,5);
 const sheet=mapPage(s[0],a,0,1);
 for(const match of ['Volunteer-only','Support','Lead','Hall pin needed','South &amp; West','Mon, May 24','Check route','Unassigned · 3'])assert.ok(sheet.includes(match));
 assert.doesNotMatch(sheet,/from CCC|NaN|Infinity/);
 assert.match(gapPages(gaps(cs,new Set(cs.map(c=>c.id)))),/0 unassigned/);
});
test('drive times go from the home hall to the correct meeting pin and include exactly 75 minutes',async()=>{
 assert.match(driveLabel(4500).text,/≤75/);assert.match(driveLabel(4500.01).text,/Over 75/);
 assert.match(driveLabel(0).text,/0 min/);assert.match(driveLabel(null).text,/Check route/);
 const pages=mapSheets(atlasFor(report,env,dateLabel));
 await loadMeetingTimes(pages,{fetcher:async url=>{
  assert.match(url,/driving\/-105.000000,39.700000;/);
  assert.ok(url.includes('sources=0;1;2&destinations=3;4'));assert.ok(!url.includes('South'));
  return {ok:true,json:async()=>({code:'Ok',durations:[[4700,1300],[800,4300],[3600,4100]],fallback_speed_cells:[[1,1]],sources:[{},{},{distance:1900}]})};
 }});
 assert.equal(timeFor(pages[0].items[0]),4700);
 assert.equal(timeFor(pages[1].items[0]),1300);
 for(const h of pages[1].items.slice(1))assert.equal(timeFor(h),undefined);
 await loadMeetingTimes(pages,{fetcher:async()=>{throw Error('Offline')}});
 assert.equal(timeFor(pages[1].items[1]),undefined);
});
test('a full hall can share the meeting pin without losing numbered markers',()=>{
 const a=atlasFor(report,env,dateLabel);
 const site=a.sites[0];site.entries=Array.from({length:18},(_,i)=>({...site.entries[0],from:site.pin,team:'Team '+Math.floor(i/3)}));
 const sheets=mapSheets(a,site.id);
 assert.deepEqual(sheets.map(s=>s.items.length),[6,6,6]);
 for(const sheet of sheets){
  const {marks,center}=chartLayout(sheet,[]);
  marks.forEach(({x,y},i)=>{
   assert.ok(Math.hypot(x-center.x,y-center.y)>30);
   for(const b of marks.slice(i+1))assert.ok(Math.hypot(x-b.x,y-b.y)>=30);
  });
 }
});
test('selecting a congregation fits the home and all dated stops without writing a manual assignment',()=>{
 const dated=['s','e','s'].map((meetingPointId,i)=>({meetingPointId,date:'2027-05-2'+(3+i),role:'Lead'}));
 const manual={meetingPointId:'x'};
 const stops=destinations(dated,manual,points);
 assert.deepEqual(stops.map(s=>s.id),['s','e']);assert.equal(stops[0].dates.length,2);
 assert.deepEqual(destinations(dated,manual,points,'e').map(x=>x.id),['e']);
 assert.equal(destinations([],manual,points)[0].id,'x');
 let bounds;
 assert.equal(focusPair({getSize:()=>({x:350}),fitBounds:p=>{bounds=p}},cs[0].home.point,stops),true);
 assert.deepEqual(bounds,[[39.7,-105],[39.6,-104.9],[39.7,-104.8]]);
 assert.equal(manual.meetingPointId,'x');
});
test('manual map uses only manual assignments, preserves weekdays and prints missing names',()=>{
 const manual=buildAssignmentReport({congregations:cs,locations:points,assignmentFor:id=>id==='B'?{meetingPointId:'s'}:null,serviceDaysFor:()=>['Monday','Thursday']});
 const a=atlasFor(manual,env,dateLabel);
 assert.equal(a.summary.count,6);assert.equal(a.sites[0].entries[0].when,'Mon, Thu');
 assert.match(renderAssignmentReportHtml(manual),/Unassigned congregations[\s\S]*&lt;D&gt;/);
});
test('co-located addresses with small pin offsets are a known match, but a review flag blocks routing',()=>{
 const site={...points[0],address:'150 Main Street, Denver CO 80202'};
 const home={address:'150 Main St, Denver, CO',point:{lat:site.lat+0.0001,lng:site.lng}};
 const roster=cs.slice(0,2).map((c,i)=>({...c,home:i?{...home,status:'review'}:home}));
 const data={congregations:roster,locations:[site]};
 const info=buildAssignmentReport({...data,assignmentFor:()=>({meetingPointId:site.id})});
 const a=atlasFor(info,data,dateLabel),s=mapSheets(a)[0];
 assert.equal(timeFor(s.items[0]),0);
 assert.equal(timeFor(s.items[1]),undefined);
 const html=mapPage(s,a,0,1);
 assert.match(html,/Same site/);assert.match(html,/Review address/);
});
test('a long unassigned roster is paginated without missing or repeating names',()=>{
 const records=Array.from({length:66},(_,i)=>({id:String(i),name:'Hall ['+i+']',planningRole:i<4?'invited':i===65?'unlisted':'volunteer-only'}));
 const html=gapPages(gaps(records,new Set()));
 assert.equal(html.match(/class="gap-sheet"/g).length,2);
 for(const r of records)assert.equal(html.split(r.name).length,2);
});
