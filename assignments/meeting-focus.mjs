import {validPoint} from './location-model.mjs';
import {dateLabel} from './hosting-model.mjs?v=spots-1';

// The active view is independent of the batch selection and the manual edit form.
export function destinations(scheduled,manual,locations,focus=''){
 const choices=scheduled.length?scheduled:manual?.meetingPointId?[{...manual,place:manual.meetingPointName,role:'Manual'}]:[];
 const groups=new Map();
 for(const g of choices){
  const id=String(g.meetingPointId);
  if(focus&&id!==focus)continue;
  const site=locations.find(p=>String(p.id)===id);
  if(!groups.has(id))groups.set(id,{id,site,title:g.place||site?.name||id,dates:[]});
  groups.get(id).dates.push(g.date?dateLabel(g.date)+' · '+g.role:'Manual assignment');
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
 const html='<div><strong>'+esc(c.name)+'</strong>'+(!home?.point?' · Home pin needed':'')+
  (stops.length?stops.map((stop,i)=>'<div><b>M'+(i+1)+' · '+esc(stop.title)+'</b> &nbsp; '+esc(stop.dates.join(' / '))+
  (!stop.site?' · Check site pin':'')+'</div>').join(''):'<div>No meeting point assigned</div>')+'</div>'+
  '<button class="text-button" type="button" data-end-pair>Clear</button>';
 if(panel.innerHTML!==html)panel.innerHTML=html;
}
