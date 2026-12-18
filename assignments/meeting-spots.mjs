import {volunteerName} from './volunteer-only.mjs?v=volunteers-1218c';
import {dateLabel,isApprovedMeeting,meetingCapacity} from './hosting-model.mjs?v=volunteers-1218c';
import {distanceMiles,validPoint} from './location-model.mjs';
import {groupLimit} from './rail-picks.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rail=p=>p?.locationType==='rail-station'||String(p?.id).startsWith('rtd-');
const hall=p=>!rail(p)&&p.locationType!=='meeting-area'&&!/fairgrounds/i.test(p.name);
const weekday=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});
const hasPin=p=>p&&validPoint(p.lat,p.lng);
const byName=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true});
function room(plan,id,date,n){
 const used=plan.slots.filter(s=>s.date===date&&s.meetingPointId===id);
 return used.length<groupLimit(plan,id)&&used.reduce((a,b)=>a+b.delegates,0)+n<=meetingCapacity(plan,id);
}
export function optionsFor(plan,locations,origin,dates,exclude=[],size=50){
 const rows=[];
 for(const p of locations){
  const id=String(p.id);
  if(!isApprovedMeeting(p)||!hall(p)||exclude.includes(id))continue;
  const open=plan?dates.filter(date=>room(plan,id,date,size)):[];
  if(plan&&!open.length)continue;
  const miles=hasPin(origin)?distanceMiles(origin,p):null;
  rows.push({id,name:p.name,address:p.address,miles,open});
 }
 return rows.sort((a,b)=>(a.miles??0)-(b.miles??0)||b.open.length-a.open.length||byName(a,b));
}

export function suggestions({plan,data,c,former='',saved='',stops=[],days=[],size=50}){
 if(!data.ready)return '<p>Waiting for approved meeting points…</p>';
 const pin=c.home?.status!=='review'&&c.home?.point;
 const profile=plan?.profiles?.find(p=>p.id===c.id);
 const dates=(plan?.days||[]).map(d=>d.date).filter(d=>stops.length?stops.some(s=>s.date===d):
  (!days.length||days.includes(weekday(d)))&&(!profile?.dates||profile.dates.includes(d)));
 const exclude=[former,saved,...stops.map(s=>s.meetingPointId)];
 const teamSize=Math.max(0,...(plan?.slots||[]).filter(s=>s.congregationId===c.id||s.support?.some(h=>h.id===c.id)).map(s=>s.delegates))||size;
 const choices=optionsFor(plan,data.locations,pin,dates,exclude,teamSize);
 const preview=id=>'<button type="button" class="text-button" data-spot-map="'+esc(id)+'" data-spot-home="'+esc(c.id)+'">Show on map</button>';
 let html='';
 if(c.planningRole==='volunteer-only'&&plan&&!stops.length){
  const sites=new Map(data.locations.map(p=>[String(p.id),p]));
  const hosts=new Map(data.congregations.map(h=>[h.id,h]));
  const matches=[];
  for(const s of plan.slots){
   const p=sites.get(s.meetingPointId),h=hosts.get(s.congregationId);
   if(!dates.includes(s.date)||!isApprovedMeeting(p)||!hall(p)||exclude.includes(s.meetingPointId)||!h||h.planningRole!=='invited')continue;
   if(c.language&&h.language&&c.language!==h.language)continue;
   matches.push({p,h,date:s.date,miles:hasPin(pin)?distanceMiles(pin,p):0});
  }
  matches.sort((a,b)=>a.miles-b.miles||a.date.localeCompare(b.date)||byName(a.p,b.p));
  const seen=new Set();
  const sitesToHelp=matches.filter(m=>!seen.has(m.p.id)&&seen.add(m.p.id)).slice(0,3);
  html='<b>Possible groups to support</b><small>On call only. Check language, need and availability.</small>'+
    (sitesToHelp.map(m=>'<div>'+esc(m.p.name)+' · '+dateLabel(m.date)+'<small>'+esc(m.h.name)+'</small>'+preview(m.p.id)+'</div>').join('')||'<small>No matching teams at approved halls.</small>');
 }
 const intro=plan?'Room for '+teamSize+' in the displayed schedule. Check availability.':'Manual map only. Choose a schedule to check dates and capacity.';
 return '<div class="spot-options">'+html+'<b>Alternative halls</b><small>'+intro+' '+(hasPin(pin)?'Straight-line miles from home hall.':'No verified home pin. Sorted by open dates and name.')+'</small>'+
 (choices.slice(0,3).map(p=>'<div>'+esc(p.name)+(p.miles==null?'':' · '+p.miles.toFixed(1)+' mi')+'<small>'+esc(p.address)+'</small><small>'+p.open.map(dateLabel).join(' · ')+'</small>'+preview(p.id)+'</div>').join('')||
 '<small>No other approved halls match. Check dates or review backup spots.</small>')+
 '<small>Preview only. Change dated groups in Daily hosting.</small><a href="#backupSpots">All backup spots</a></div>';
}

export function backupMarkup(plan,data,day){
 if(!plan||!data.ready)return '';
 const size=Number(plan.hostCapacity)||50;
 const dates=plan.days.map(d=>d.date);
 const date=dates.includes(day)?day:dates.reduce((a,b)=>plan.slots.filter(s=>s.date===b).length>plan.slots.filter(s=>s.date===a).length?b:a,dates[0]);
 const used=new Set(plan.slots.filter(s=>s.date===date).map(s=>s.meetingPointId));
 const spots=optionsFor(plan,data.locations,null,[date],[],size).filter(p=>!used.has(p.id));
 return '<summary>Backup meeting spots · '+spots.length+' unused halls on '+dateLabel(date)+'</summary>'+
 '<label>Service date <select data-backup-day>'+dates.map(d=>'<option value="'+d+'" '+(date===d?'selected':'')+'>'+dateLabel(d)+'</option>').join('')+'</select></label>'+
 '<p>Approved halls with no group scheduled that day and room for '+size+' delegates. Confirm access before making a change.</p>'+
 '<div class="backup-grid">'+(spots.map(p=>'<div><button type="button" class="text-button" data-use-site="'+esc(p.id)+'">'+esc(p.name)+'</button><small>'+esc(p.address)+'</small></div>').join('')||'No unused halls meet those requirements.')+'</div>';
}

export function railMoves(report,data){
 if(!data.ready)return '';
 const {plan}=report,rows=report.rows.filter(r=>rail(r.point)||r.meetingPointId.startsWith('rtd-'));
 if(!rows.length)return '';
 return '<details class="hp-details"><summary>Move rail meetings to halls · '+rows.length+' rail meetings</summary>'+
 '<p>Choose available halls for the same dates. Each group keeps its hosts, partners and delegates. Check the new travel arrangements before confirming.</p>'+
 '<div class="move-grid">'+rows.map(r=>{
  const choices=optionsFor(plan,data.locations,r.congregation?.home?.point,[r.date],[],r.delegates);
  const label=dateLabel(r.date)+' · '+volunteerName(r.congregation,r.congregationId);
  return '<label><b>'+esc(label)+'</b><small>'+esc([r.point?.name||r.meetingPointId,...r.staffing.helpers.map(h=>volunteerName(h))].join(' · '))+'</small>'+
   '<select data-rail-move="'+esc(r.id)+'" data-from="'+esc(r.meetingPointId)+'" aria-label="'+esc(label)+'"><option value="">Keep at station</option>'+
   choices.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label>';
 }).join('')+'</div><p role="status" data-move-count>No moves selected</p><button type="button" data-action="move-stations" class="btn primary">Apply selected moves</button></details>';
}

// Validate the entire batch against a working copy. Two changes may compete for the last open place.
export function moveMeetings(plan,data,items){
 if(!data.ready||!items.length)throw Error('Choose a hall for at least one rail meeting.');
 const next={...plan,slots:plan.slots.map(s=>({...s}))};
 for(const item of items){
  const slot=next.slots.find(s=>s.id===item.id);
  const p=data.locations.find(x=>String(x.id)===item.to);
  if(!slot||slot.meetingPointId!==item.from||!rail({id:item.from})||!isApprovedMeeting(p)||!hall(p))throw Error('A station or hall changed. Review the locations.');
  if(!room(next,item.to,slot.date,slot.delegates))throw Error(p.name+' has no remaining space on '+dateLabel(slot.date)+'. Choose another hall. No groups moved.');
  slot.meetingPointId=item.to;
 }
 plan.slots=next.slots;
}
