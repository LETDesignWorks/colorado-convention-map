// These are review prompts from the Denver 2027 Field Service operating plan
// draft. Stable keys keep completed work attached when prompt wording changes.
export const sections = [
  ['People & schedule', [
    ['leaders','Confirm the captain, assistant and local hall contact.','Agree who opens and closes the hall, hands over packets and reports changes.'],
    ['day','Review the delegate count, meeting place and timing.','Walk through hotel pickup, arrival, ministry finish, breaks, hospitality and hotel return. Allow for parking, transfers and traffic.'],
    ['hosts','Confirm ministry volunteers and backup drivers.','Plan one ministry volunteer per delegate. Check A-2 approval for the driver and accompanying volunteer. Arrange relief and any outside help with oversight.'],
    ['updates','Agree how hosts will receive and confirm updates.','Share the captain’s and assistant’s numbers. Cover delays, weather updates, language help and who follows up if a message goes unanswered.']
  ]],
  ['Arrival & field service', [
    ['meeting','Confirm access, greeters, conductor and prayer.','Check permission, seating, restrooms and a sheltered alternative. Prepare name signs and practice a brief presentation in the host language.'],
    ['rail','If traveling by rail, confirm the station and greeting plan.','Check exit, parking, fees, payment, walking route and audibility. Coordinate staggered arrivals or separate greeting points.'],
    ['groups','Assign car groups and territories before arrival.','Where possible, match a driver and second volunteer with two delegates. Confirm names on arrival and handle changes discreetly.'],
    ['packets','Prepare one packet per group and review the route.','Include the start address, boundaries, invitations, presentation, restrooms, hospitality address and leave time. Have alternate territory ready. Leave on time even if homes remain.']
  ]],
  ['Hospitality & transportation', [
    ['venue','Confirm the hospitality venue, meal count and supplies.','Check access, parking, seating, food handling, dietary needs, beverages and supplies. Count volunteers who will eat as well as delegates.'],
    ['shifts','Assign setup, serving, guest care and cleanup.','Confirm arrival times, prayer, breaks, handoffs and closing duties. Keep drivers available for hotel return.'],
    ['vehicles','Review vehicles, passenger lists and backup rides.','Check licenses, insurance, capacity, seat belts, vehicle condition and cleaning, including pet hair. Keep the same driver where possible.'],
    ['return','Plan how to confirm every delegate’s hotel return.','Track field service and hospitality arrivals. Report driver changes or extended stays to the captain or assistant in advance. Confirm both drivers know and record the return.']
  ]],
  ['Final review', [
    ['care','Review weather, rest stops and the emergency plan.','Check the forecast the day before and again that morning. Locate water, restrooms, shelter and first aid. Review section 13 and escalate delays or missing delegates promptly.'],
    ['month','Complete the readiness review at least one month before the activity.','Review counts, coverage, packets, hospitality and transportation with the captain, assistant and local contact. Rehearse delays and driver changes.'],
    ['weeks','Reconfirm two weeks before convention week.','Send final instructions, contacts and maps. Confirm receipt and keep printed or offline copies.'],
    ['eve','Review the roster and arrangements the day before.','Confirm pickup times, sites, territories, drivers and participant needs. Assign someone to relay any morning changes before hotel departure.']
  ]]
];
export const standard = sections.flatMap(([section,rows])=>rows.map(([id,title,hint])=>({section,id,title,hint})));
export const roles = ['Congregation Captain','Captain’s Assistant'];
export const fields = [
  ['name','Full name','text',120],['mobile','Mobile phone','tel',40],
  ['email','Personal email','email',180],['jwpub','JWPub email','email',180]
];
export const TYPE = 'private-fs-contacts';
export const docId = key => 'fs-contacts-v1-'+key;
const fail = message => {throw Error(message);};
const note = 'Unrecognized private record. No changes were made.';
function clean(value, max, multiline=false) {
  if(typeof value!=='string'||value.length>max||(!multiline && /[\x00-\x1f]/.test(value)))fail('Check the text and field lengths.');
  return value.trim();
}
export function contactPair(people){
  if(!Array.isArray(people)||people.length!==2) fail('Keep one captain and one assistant.');
  return people.map(person=>Object.fromEntries(fields.map(([key,label,type,max])=>{
    const value=clean(person[key]??'',max);
    if(value&&type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))fail('Check the '+label+' address.');
    if(value&&type==='tel'&&(!/^[+0-9(). x-]+$/i.test(value)||value.replace(/\D/g,'').length<7))fail('Check the mobile number, including the area code.');
    return [key,value];
  })));
}
export const reachable = p=>Boolean(p.name&&(p.mobile||p.email||p.jwpub));
export const empty = key=>({recordType:TYPE,schemaVersion:1,key,revision:0,items:[],
  ...(key==='all'?{}:{people:contactPair([{},{}]),notes:'',marks:[]})});
const titleOf = s => clean(s,180).replace(/\s+/g,' ');
// Matching local and shared prompts have the same key even when the case or
// spacing differs. Promotion never copies a congregation's answers or contacts.
export const itemId = title => 'extra:'+titleOf(title).normalize('NFC').toLowerCase();
export function readRecord(raw,key){
  if(raw==null)return empty(key);
  if(raw.recordType!==TYPE||raw.schemaVersion!==1||raw.key!==key||!Number.isSafeInteger(raw.revision)||raw.revision<1||
     !Array.isArray(raw.items)||raw.items.some(s=>!titleOf(s)))fail(note);
  const result={...empty(key),revision:raw.revision,items:raw.items.map(titleOf)};
  if(key!=='all'){
    if(!Array.isArray(raw.marks)||raw.marks.some(m=>typeof m?.id!=='string'||!['done','na'].includes(m.state)))fail(note);
    result.people=contactPair(raw.people);
    result.notes=clean(raw.notes,3000,true);
    result.marks=raw.marks.map(({id,state})=>({id,state}));
  }
  return result;
}
export function checklist(local,common){
  const extra=new Map();
  for(const [scope,record] of [['local',local],['all',common]])for(const title of record.items){
    const id=itemId(title);
    extra.set(id,{id,title,scope,section:'Additional items'});
  }
  const marks=new Map(local.marks.map(m=>[m.id,m.state]));
  return [...standard,...extra.values()].map(item=>({...item,state:marks.get(item.id)||''}));
}
export function progress(local,common){
  const rows=checklist(local,common);
  const done=rows.filter(x=>x.state==='done').length,na=rows.filter(x=>x.state==='na').length;
  return {done,na,open:rows.length-done-na,total:rows.length,contacts:local.people.filter(reachable).length};
}

export function change(record,action) {
  const out={...record,revision:record.revision+1};
  if(action.type==='add'){
    const title=titleOf(action.title);
    if(!title)fail('Enter a checklist item.');
    const id=itemId(title);
    if(standard.some(p=>itemId(p.title)===id)||record.items.some(t=>itemId(t)===id))fail('This item is already on the checklist.');
    out.items=[...record.items,title];
  }else if(action.type==='remove'){
    out.items=record.items.filter(t=>itemId(t)!==action.id);
    if(record.items.length===out.items.length)fail('This item has already changed.');
    if(record.key!=='all')out.marks=record.marks.filter(x=>x.id!==action.id);
  }else if(record.key==='all')fail('Progress belongs to one congregation.');
  else if(action.type==='contacts'){
    out.people=contactPair(action.people);out.notes=clean(action.notes,3000,true);
  }else if(action.type==='mark'){
    if(!['done','na',''].includes(action.state)||typeof action.id!=='string')fail('Choose a checklist item.');
    out.marks=record.marks.filter(m=>m.id!==action.id);
    if(action.state)out.marks.push({id:action.id,state:action.state});
  }else fail('Choose a valid action.');
  if(new TextEncoder().encode(JSON.stringify(out)).length>800000)fail('This checklist is too large to save.');
  return out;
}

export function validatedUpdate(current,key,revision,action){
  const stored=readRecord(current,key);
  if(stored.revision!==revision)fail('This record changed on another device. Review the latest version before trying again.');
  return change(stored,action);
}
