import {picks} from './rail-picks.mjs?v=field-service-1217c';
import {knownPublishers} from './publisher-planning.mjs';
import {cleanHostingPlan,hostingReport,isApprovedMeeting} from './hosting-model.mjs?v=field-service-1217c';

// Prepare an independent proposal from four spreadsheet columns. Never write to
// the source plan or infer visitor availability or meeting-site approval.
export function pasteSchedule(input,original,data){
 if(!data.ready)throw Error('Wait for the shared directory and meeting points.');
 const plan=cleanHostingPlan(original);
 if(!input.trim()||input.length>160000)throw Error('Paste one row per group, up to 160,000 characters.');
 if(plan.days.some(d=>d.dtc!==d.smpwDtc))throw Error('Use the manual group editor for a split pickup plan.');
 plan.name='Draft • 2027 service teams & rail • May 23 SMPW ×2 · May 31 PM · June 1 AM';
 plan.proposal=true;
 plan.railStops=picks(plan);
 plan.slots=[];
 const invited=new Map(data.congregations.filter(c=>c.planningRole==='invited'&&knownPublishers(c)).map(c=>[c.id,c]));
 const points=new Map(data.locations.map(p=>[String(p.id),p]));
 const big=new Map([['AH','Assembly Hall'],['DCC','Douglas County Fairgrounds']]);
 for(const [code,name] of big){
   const v=data.locations.find(p=>p.name===name);
   if(!v)throw Error('Cannot find '+name+'.');
   points.set(code,v);
   plan.meetingLimits=plan.meetingLimits.filter(m=>m.id!==v.id);
   plan.meetingLimits.push({id:v.id,capacity:250,groups:5});
 }
 plan.railStops.forEach((p,i)=>points.set('R'+(i+1),points.get(p.id)));
 const dcount=plan.days.map(()=>0),seen=new Set();
 for(const [row,raw] of input.trim().split(/\r?\n/).entries()){
   const line=raw.trim();
   if(!line)continue;
   const [day,place,lead,helper,extra]=line.split(/[\s,]+/),i=Number(day)-1;
   const date=plan.days[i]?.date,point=points.get(place);
   const fail=msg=>{throw Error('Row '+(row+1)+' • '+msg);};
   if(!date||!point||extra||!invited.has(lead)||(helper&&!invited.has(helper)))fail('Check day, venue and invited congregation IDs.');
   if(!isApprovedMeeting(point)&&(!plan.railStops.some(s=>s.id===point.id)||point.busStatus==='not-suitable'))fail('Use a suitable venue or recommended station awaiting review.');
   for(const id of [lead,helper].filter(Boolean)){
    const k=date+'-'+id;
    if(seen.has(k))fail('Duplicate congregation on this date.');
    seen.add(k);
   }
   const slot={id:'S'+day+'-'+String(++dcount[i]).padStart(2,'0'),date,hub:'ccc',congregationId:lead,meetingPointId:point.id,delegates:50};
   if(helper)slot.support=[{id:helper,publishers:invited.get(helper).publishers}];
   plan.slots.push(slot);
 }
 for(const [i,d] of plan.days.entries()){
   if(d.total===null||d.total-d.smpw!==dcount[i]*50)throw Error('Day '+(i+1)+' must match its field service total in groups of 50.');
   d.policy=i===3||i===4?'visiting-first':'local-only';
 }
 const report=hostingReport(plan,data);
 for(const row of report.rows){
   if(row.issues.some(s=>/capacity|limit|local congregations only/.test(s)))throw Error(row.id+' • Check group limits or local eligibility.');
   if(row.staffing.helpers.some(h=>h.issue&&h.issue!=='Confirm partner date.'))throw Error(row.id+' • Check partner eligibility.');
 }
 return report.plan;
}
