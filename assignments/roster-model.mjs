import {volunteerName, volunteerRole} from './volunteer-only.mjs?v=volunteers-1218c';
import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {capacityIndex,capacityNote} from './delegate-capacity.mjs?v=teamtotals-20261217';
import {knownPublishers,roleLabel} from './publisher-planning.mjs';

export const CONTACT_TYPE='private-congregation-directory';
const text=(x,max=160)=>{
 const s=String(x??'').trim();
 if(s.length>max||/[\x00-\x1f]/.test(s))throw Error('Check the text fields.');
 return s;
};
const count=value=>{
 if(value==null||value==='')return null;
 if(!/^\d{1,5}$/.test(String(value)))throw Error('Check the counts.');
 return Number(value);
};
const email=value=>{
 const s=text(value);
 if(s&&!/^[A-Za-z0-9._+-]+@jwpub\.org$/i.test(s))throw Error('Check the JWPub addresses.');
 return s;
};
function contact(r){
 return {number:text(r.number,12),elders:count(r.elders),servants:count(r.servants),circuit:text(r.circuit,40),
  overseer:text(r.overseer),coordinator:email(r.coordinator),secretary:email(r.secretary),distribution:email(r.distribution)};
}
export function readPrivate(record){
 if(!record||record.recordType!==CONTACT_TYPE||record.schemaVersion!==1||!Array.isArray(record.rows)||
    !Number.isSafeInteger(record.revision)||record.revision<1)throw Error('Unrecognized private directory.');
 const rows=new Map();
 for(const raw of record.rows){
  const row=contact(raw);
  if(!/^\d+$/.test(row.number)||rows.has(row.number))throw Error('Check congregation numbers.');
  rows.set(row.number,row);
 }
 return {rows,revision:record.revision};
}
const key=s=>text(s).replace(/ \(USA\)$/i,'').toLowerCase();
// Paste D:Q from the source. Match both identifiers, independent of row order.
// Never store the duplicated address column, source lines or publisher formulas.
export function parseDirectory(tsv,directory){
 const expected=new Map(directory.filter(c=>c.number).map(c=>[c.number,c]));
 const rows=new Map();
 for(const [i,line] of tsv.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  if(!line.trim())continue;
  try{
   const cells=line.split('\t').map(v=>v.trim());
   if(cells.length!==14)throw Error('Copy columns D through Q, including blank cells.');
   const [number,,name,language,role,elders,servants,publishers,circuit,overseer,coordinator,secretary,,distribution]=cells;
   const c=expected.get(number);
   if(!c||!name||key(c.sourceName)!==key(name)||rows.has(number))throw Error('Check the number, name or duplicate.');
   if(!language||!role||((role==='Volunteer-Only Congregation')!==(c.planningRole==='volunteer-only'))||
     (knownPublishers(c)&&count(publishers)!==c.publishers))throw Error('Review the role and publishers against the published roster.');
   rows.set(number,contact({number,elders,servants,circuit,overseer,coordinator,secretary,distribution}));
  }catch(e){throw Error('Row '+(i+1)+' — '+e.message);}
 }
 if(!rows.size||rows.size!==expected.size)throw Error('Include all '+expected.size+' numbered congregations, without headings.');
 return [...rows.values()];
}

export function rosterRows(data,plan){
 const sites=new Map(data.locations.map(x=>[String(x.id),x]));
 const rows=data.congregations.map(c=>({...c,groups:[]}));
 const byId=new Map(rows.map(c=>[c.id,c]));
 const caps=capacityIndex(plan,byId);
 for(const s of plan?.slots||[]){
  const cap=caps.get(s);
  const site=sites.get(s.meetingPointId),pick=plan.railStops?.find(p=>p.id===s.meetingPointId);
  const team=[s.congregationId,...(s.support||[]).map(h=>h.id)];
  for(const id of team){
   const c=byId.get(id);
   if(c)c.groups.push({status:assignmentStatus(plan,s),date:s.date,group:s.id,capacity:cap.members.includes(id)?capacityNote(cap):'',meetingPointId:String(s.meetingPointId),address:pick?.address||site?.address||'',role:id===s.congregationId?'Lead':c.planningRole==='volunteer-only'?'Backup':'Support',
    place:[site?.name||s.meetingPointId,pick?.place].filter(Boolean).join(' → '),
    partnerLabels:team.filter(x=>x!==id).map(x=>volunteerName(byId.get(x),x)).join(', '),
    partners:team.filter(x=>x!==id).map(x=>byId.get(x)?.name||x).join(', ')});
  }
 }
 for(const c of rows)c.groups.sort((a,b)=>a.date.localeCompare(b.date));
 return rows.sort((a,b)=>a.name.localeCompare(b.name));
}

// A preview never opens a shared plan for editing. On a new device an empty
// planner can still display the most recently saved, populated proposal.
export function scheduleView(current,shared,choice='auto'){
 if(choice==='map')return null;
 if(choice==='current')return current;
 const selected=shared.find(r=>r.id===choice);
 if(selected)return selected.plan;
 if(current?.slots?.length)return current;
 const latest=shared.filter(r=>r.plan.proposal&&r.plan.slots.length)
   .sort((a,b)=>(b.updated||0)-(a.updated||0))[0];
 return latest?.plan||current;
}

export function scheduleIndex(rows){
 const index=new Map();
 for(const c of rows)if(c.groups.length)index.set(c.id,c.groups.map(g=>({
  ...g,weekday:new Date(g.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long'})
 })));
 return index;
}

export function rosterSheet(rows){
 return {name:'Roster',headers:['Congregation','Number','Language','Role','Publishers','Drive from CCC','Home address','Groups in open plan (confirm dates and sites)','Group potential · 2 publishers per delegate (no backups)'],
  widths:[44,14,25,22,16,28,55,90,64],reserveRows:rows.flatMap((c,i)=>c.planningRole==='volunteer-only'?[i]:[]),
  rows:rows.map(c=>[c.name,c.number||'',c.language,roleLabel(c),knownPublishers(c)?c.publishers:'Pending',c.centerDrive||'Check route',
   c.home?.address||'',c.groups.map(g=>[g.date,g.status,volunteerRole(g),g.place,g.partnerLabels||g.partners].filter(Boolean).join(' · ')).join(' / '),c.groups.filter(g=>g.capacity).map(g=>g.date+' · '+g.capacity).join(' / ')])};
}
