import {validPoint} from './location-model.mjs';
import {dateLabel} from './hosting-model.mjs?v=volunteers-1218c';
import {isVolunteer,volunteerName,volunteerRole} from './volunteer-only.mjs?v=volunteers-1218c';

// Both lists are drawn from roster records, one per congregation even when it
// has more than one assignment at a site. A shared home can include unassigned members.
export function mapCounts(assigned) {
 const count=assigned.length, volunteers=assigned.filter(isVolunteer).length;
 const detail=volunteers?' · '+volunteers+' volunteer-only':'';
 return {count,volunteers,detail,label:count+' assigned'+detail};
}
export function volunteerBadge(volunteers) {
 return volunteers?'<b class="volunteer-map-badge" aria-hidden="true">V</b>':'';
}

// Resolve by slot and congregation IDs so identical names at a shared hall
// cannot attach a label to the wrong partner. Keep the roster index unchanged.
export function mapSchedule(index,plan,rosterById) {
 const teams=new Map();
 for(const slot of plan?.slots||[]){
  const ids=new Set([slot.congregationId,...(slot.support||[]).map(member=>member.id)]);
  const volunteers=[...ids].map(id=>rosterById.get(id)).filter(isVolunteer);
  if(volunteers.length)teams.set(slot.id,volunteers);
 }
 if(!teams.size)return index;
 const result=new Map();
 for(const [id,groups] of index){
  result.set(id,groups.map(g=>{
   const names=(teams.get(g.group)||[]).filter(c=>c.id!==id).map(c=>c.name);
   if(!names.length)return g;
   return {...g,volunteerPartners:'Volunteer-only partner'+(names.length===1?'':'s')+' · '+names.join(', ')};
  }));
 }
 return result;
}

// The active view is independent of the batch selection and the manual edit form.
export function destinations(scheduled,manual,locations,focus=''){
 const choices=scheduled.length?scheduled:manual?.meetingPointId?[{...manual,place:manual.meetingPointName,role:'Manual'}]:[];
 const groups=new Map();
 for(const g of choices){
  const id=String(g.meetingPointId);
  if(focus&&id!==focus)continue;
  const site=locations.find(p=>String(p.id)===id);
  if(!groups.has(id))groups.set(id,{id,site,title:g.place||site?.name||id,dates:[]});
  groups.get(id).dates.push(g.date?[dateLabel(g.date),volunteerRole(g),g.volunteerPartners].filter(Boolean).join(' · '):'Manual assignment');
 }
 return [...groups.values()];
}
export function focusPair(map,home,stops){
 const pins=[home,...stops.map(x=>x.site)].filter(p=>p&&validPoint(p.lat,p.lng));
 if(!map||!pins.length||!stops.length)return false;
 map.stop?.();map.closePopup?.();
 const compact=map.getSize().x<510;
 map.fitBounds(pins.map(p=>[Number(p.lat),Number(p.lng)]),{
  paddingTopLeft:[compact?48:88,78],paddingBottomRight:[compact?76:98,compact?102:148],
  maxZoom:15,animate:false
 });
 return true;
}
export function showPair(panel,c,home,stops,esc){
 panel.hidden=!c;
 if(!c){panel.replaceChildren();return;}
 const html='<div><strong>'+esc(volunteerName(c))+'</strong>'+(!home?.point?' · Home pin needed':'')+
  (stops.length?stops.map((stop,i)=>'<div><b>M'+(i+1)+' · '+esc(stop.title)+'</b> &nbsp; '+esc(stop.dates.join(' / '))+
  (!stop.site?' · Check site pin':'')+'</div>').join(''):'<div>No meeting point assigned</div>')+'</div>'+
  '<button class="text-button" type="button" data-end-pair>Clear</button>';
 if(panel.innerHTML!==html)panel.innerHTML=html;
}
