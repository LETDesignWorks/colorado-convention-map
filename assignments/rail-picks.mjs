// Station IDs refer to the RTD catalog already on the assignments map.
// The meeting spot is a scouting suggestion, never a suitability decision.
export const railDefaults = [
  {
    "id": "rtd-175",
    "place": "Rude Park",
    "address": "2855 W Holden Pl, Denver, CO",
    "note": "Check the approach from Federal Blvd and stadium events."
  },
  {
    "id": "rtd-176",
    "place": "Paco Sánchez Park",
    "address": "1290 Knox Ct, Denver, CO",
    "note": "Check the path and arrange off-site parking. RTD lists no station parking."
  },
  {
    "id": "rtd-177",
    "place": "Lakewood / Dry Gulch Park",
    "address": "1100 Perry St, Denver, CO",
    "note": "Find a level area clear of the shared trail and confirm group space."
  },
  {
    "id": "rtd-178",
    "place": "Mountair Park",
    "address": "5620 W 14th Ave, Lakewood, CO",
    "note": "Check the walk from Sheridan and ask Lakewood about shelter capacity."
  },
  {
    "id": "rtd-128",
    "place": "Washington Park",
    "address": "S Downing St & E Louisiana Ave, Denver, CO",
    "note": "Walk east to the park first to check crossings and the group meeting area."
  },
  {
    "id": "rtd-60",
    "place": "CityCenter Amphitheater",
    "address": "Englewood Civic Center, Englewood, CO",
    "note": "Check the step-free route near the station stairs and amphitheater availability."
  }
];
// Persist user-chosen close-up pins as simple coordinate pairs in the plan.
export function readRailPin(value){
 const m=String(value??'').match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
 if(!m||+m[1]<38||+m[1]>41||+m[2]<-107||+m[2]>-103)return null;
 return {lat:+m[1],lng:+m[2]};
}
export function cleanPicks(list) {
  if (!Array.isArray(list) || list.length > 10) throw Error('Choose up to ten rail stations.');
  const used = new Set();
  return list.map(item => {
    const id = String(item.id);
    if (!/^rtd-\d+$/.test(id) || used.has(id)) throw Error('Choose a different RTD station for each meeting spot.');
    used.add(id);
    const place = String(item.place ?? '').trim().slice(0,100);
    const address = String(item.address ?? '').trim().slice(0,150);
    if (!place || !address) throw Error('Enter a meeting spot and its address or cross streets.');
    const parking = String(item.parking ?? '').trim().slice(0,150);
    const pins={};
    for(const k of ['meetingPin','parkingPin']){
      if(!String(item[k]??'').trim())continue;
      const p=readRailPin(item[k]);
      if(!p)throw Error('Choose a valid map pin near the Denver rail network.');
      pins[k]=p.lat.toFixed(6)+','+p.lng.toFixed(6);
    }
    return {id,place,address,note:String(item.note ?? '').trim().slice(0,180),...(parking?{parking}:{}),...pins};
  });
}
export const picks = plan => plan.railStops ?? railDefaults;
export const railPick = (plan,id) => picks(plan).find(x => x.id === id);
export function changePick(plan,index,item,data) {
  const next = picks(plan).slice(), old = next[index];
  if (!old) throw Error('Reopen this meeting spot to edit it.');
  const station = data.locations.find(p=>p.id===item.id && p.locationType==='rail-station');
  if (!station || station.busStatus==='not-suitable') throw Error('Choose a rail station that is available for review.');
  next[index] = item;
  const checked = cleanPicks(next);
  if (old.id !== item.id) {
    const affected = plan.slots.filter(s=>s.meetingPointId===old.id);
    if (affected.length && !plan.proposal) throw Error('Reassign existing groups before replacing this station in a regular plan.');
    if (affected.some(s=>plan.slots.some(t=>t.date===s.date && t.meetingPointId===item.id)))
      throw Error('That station already has a group on one of these dates.');
    if (affected.some(s=>s.delegates > (plan.meetingLimits.find(l=>l.id===item.id)?.capacity ?? plan.meetingCapacity)))
      throw Error('This group exceeds the new station’s capacity.');
    for (const slot of affected) slot.meetingPointId = item.id;
  }
  plan.railStops = checked;
}
export const groupLimit = (plan,id) => plan.meetingLimits.find(m=>m.id===id)?.groups ?? (railPick(plan,id) ? 1 : Infinity);
export const proposedPool = row => (row.staffing.leadCount??0)+row.staffing.helpers.filter(h=>!h.reserve).reduce((n,h)=>n+h.publishers,0);
export const statusText = r => [...r.issues,...r.staffing.helpers.filter(h=>h.issue).map(h=>h.name+' • '+h.issue)].join(' ') || 'Check turnout';
export function routeLink(point,pick) {
  return 'https://www.google.com/maps/dir/?api=1&travelmode=walking&origin='+encodeURIComponent(point.lat+','+point.lng)+'&destination='+encodeURIComponent(pick.address);
}
export function railSheet(plan,locations) {
  return {name:'Rail meeting spots',headers:['Station','Gather at','Address or entrance','Groups','Station review','Before using this spot'],widths:[37,33,52,12,25,78],
    rows:picks(plan).map(x=>{
      const p=locations.find(y=>y.id===x.id);
      return [p?.name||x.id,x.place,x.address,plan.slots.filter(s=>s.meetingPointId===x.id).length,p?.busStatus||'Check station',x.note||'Verify walking route and permission'];
    })};
}
