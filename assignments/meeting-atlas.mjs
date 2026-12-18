import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {manualCapacity} from './delegate-capacity.mjs';
import {validPoint,addressKey,distanceMiles} from './location-model.mjs';
import {railPick} from './rail-picks.mjs';

export const escapeText=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const point=p=>p&&validPoint(p.lat,p.lng)?{lat:Number(p.lat),lng:Number(p.lng)}:null;
const coord=p=>p.lng.toFixed(6)+','+p.lat.toFixed(6);
const byName=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true});
export function gaps(roster,placed){
 const groups=[['invited','Invited congregations'],['volunteer-only','Volunteer-only backups'],['unlisted','Role needs review']]
  .map(([role,label])=>({role,label,people:[]}));
 const seen=new Set();
 for(const c of roster){
  if(seen.has(c.id))continue;
  seen.add(c.id);
  if(!placed.has(c.id))groups[c.planningRole==='volunteer-only'?1:c.planningRole==='unlisted'?2:0].people.push({name:c.name||c.id,id:c.id});
 }
 for(const g of groups)g.people.sort(byName);
 return {groups,total:seen.size,count:groups.reduce((n,g)=>n+g.people.length,0)};
}
export function gapSummary({groups,count}){
 return count?'Unassigned · '+count+' total  /  '+groups.map((g,i)=>g.people.length+' '+['invited','volunteer-only','role to check'][i]).join('  /  '):'All congregations have a meeting location · 0 unassigned';
}
export function gapPages(summary,manual=false){
 const label=manual?'Manual map only · Daily hosting is separate':'Full schedule · All dates and locations';
 const pages=[],limit=manual?36:42;
 for(const g of summary.groups){
  let offset=0;
  while(offset<g.people.length){
   let page=pages.at(-1);
   const room=page?limit-page.reduce((n,s)=>n+s.names.length+6,0):0;
   const space=room>=Math.min(6,g.people.length-offset)?room:limit;
   if(space===limit){page=[];pages.push(page);}
   const names=g.people.slice(offset,offset+space);
   page.push({...g,names,offset});offset+=names.length;
  }
 }
 if(!pages.length)pages.push([]);
 return pages.map((page,i)=>`<section class="gap-sheet"><div class="map-kicker">Denver 2027 · ${label} · ${i+1} / ${pages.length}</div>
 <h1>Unassigned congregations</h1><p class="gap-count">${gapSummary(summary)}</p>
 <p>${manual?'These congregations have no saved manual meeting point. Check the daily schedule for proposed teams.':'This list excludes every congregation with a proposed, official or scheduled location, including pending dates, helpers and assigned backups.'}</p>
 ${page.map(g=>`<div class="gap-group ${g.role}"><h2>${g.label} · ${g.people.length}${g.offset?' (continued)':''}</h2>${g.role==='volunteer-only'?'<p>Use these congregations for extra help as needed.</p>':''}
 <div class="gap-names">${g.names.map((c,n)=>`<div><span>${n+1+g.offset}</span>${escapeText(c.name)}</div>`).join('')}</div></div>`).join('')}</section>`).join('');
}
export const gapStyles=`
.gap-sheet{break-before:page;color:#153651;font:10pt/1.35 Arial,sans-serif;padding:0}
.gap-sheet:first-child{break-before:auto}
.map-kicker{font:700 8pt/1.5 Arial,sans-serif;text-transform:uppercase;letter-spacing:1.3px;color:#27695f}
.gap-sheet h1{font:700 19pt/1.2 Arial,sans-serif;margin:5pt 0 8pt;color:#103759}
.gap-sheet p{margin:3pt 0 8pt}.gap-sheet .gap-count{font-weight:bold;color:#843817;border-bottom:1pt solid #b8cbd7;padding-bottom:6pt}
.gap-group h2{font-size:12pt;margin:12pt 0 5pt;color:#0b5374;break-after:avoid}
.gap-group.volunteer-only h2{color:#76428e}
.gap-names{display:grid;grid-template-columns:1fr 1fr;column-gap:18pt}
.gap-names div{display:flex;align-items:baseline;gap:6pt;font-size:9.5pt;line-height:1.25;border-bottom:.5pt solid #d5e0e7;padding:2.5pt 0;overflow-wrap:anywhere;break-inside:avoid}
.gap-names span{font-size:8pt;min-width:15pt;text-align:right;color:#607488}`;

// Each appearance carries its own destination. Never fill a missing route
// with a convention-center time or drop an unconfirmed partner.
export function atlasFor(report,data,label){
 const manual=!report.plan,byId=new Map(data.congregations.map(c=>[c.id,c]));
 const sites=new Map(),placed=new Set();
 function add(id,siteId,site,date,when,role,status,team,capacity,assignment=''){
  if(!siteId)return;
  placed.add(id);
  if(!sites.has(siteId))sites.set(siteId,{id:siteId,name:site?.name||siteId,address:site?.address||'',pin:point(site),
   gathering:manual?null:railPick(report.plan,siteId),use:report.use?.byId.get(siteId),entries:[]});
  const c=byId.get(id),home=c?.home;
  const from=home?.status==='review'?null:point(home?.point),to=sites.get(siteId).pin;
  const key=from&&to?coord(from)+'>'+coord(to):'';
  const address=s=>addressKey(s).replace(/\s+\d{5}(-\d{4})?$/,'');
  const sameSite=!!key&&(coord(from)===coord(to)||(distanceMiles(from,to)<0.12&&
    !!address(home.address)&&address(home.address)===address(site?.address)));
  sites.get(siteId).entries.push({id,name:c?.name||id,from,to,key,sameSite,date,when,role,status,team,capacity,assignment,reserve:c?.planningRole==='volunteer-only',
   reason:!to?'Site pin needed':home?.status==='review'?'Review address':!from?'Hall pin needed':''});
 }
 if(manual){
  for(const r of report.records)if(r.assigned)add(r.id,r.meetingPointId,data.locations.find(p=>String(p.id)===r.meetingPointId)||{name:r.meetingPointName},
   '',r.days.map(d=>d.slice(0,3)).join(', ')||'Day not set',r.planningRole==='volunteer-only'?'Backup':'Manual',!r.days.length,'',manualCapacity(r));
 }else{
  for(const day of report.days)day.rows.forEach((r,index)=>{
   const append=(id,role,check)=>add(id,r.meetingPointId,r.point,day.date,label(day.date),role,check,'Group '+(index+1),r.capacity?.members.includes(id)?r.capacity:null,assignmentStatus(report.plan,r));
   append(r.congregationId,'Lead',!r.valid);
   for(const h of r.staffing.helpers)append(h.id,h.reserve?'Backup':'Support',!r.valid||!!h.issue);
  });
 }
 const list=[...sites.values()].sort(byName);
 if(manual)for(const site of list)site.entries.sort(byName);
 return {manual,proposal:!!report.plan?.proposal,sites:list,summary:gaps(data.congregations,placed),references:towns(data)};
}

export function mapSheets(atlas,siteId='',date=''){
 const sheets=[];
 for(const site of atlas.sites){
  if(siteId&&siteId!==site.id)continue;
  const items=site.entries.filter(x=>!date||x.date===date);
  let start=0;
  while(start<items.length){
   let end=Math.min(start+8,items.length);
   // Keep a lead and its helpers together where possible.
   if(end<items.length&&items[end].team){
    const first=items.findIndex(x=>x.team===items[end].team&&x.date===items[end].date);
    if(first>start&&first<end)end=first;
   }
   sheets.push({site,items:items.slice(start,end)});start=end;
  }
 }
 return sheets;
}

export function driveLabel(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return {text:'Check route',color:'#665826'};
 const over=seconds>4500,mins=Math.ceil(seconds/60);
 return {text:(over?'Over 75':'≤75')+' min · '+mins+' min',color:over?'#a33e12':'#056859'};
}
const times=new Map();
export const timeFor=entry=>!entry.key?undefined:entry.sameSite?0:times.get(entry.key);

// Group pairs into small OSRM matrices, using only coordinates and retaining
// only requested cells. No congregation names, dates or contacts leave the app.
export async function loadMeetingTimes(sheets,{signal,progress=()=>{},fetcher=globalThis.fetch,interval=1100}={}){
 const needed=new Map();
 for(const {items} of sheets)for(const item of items){
  if(item.key&&timeFor(item)===undefined)needed.set(item.key,item.key.split('>'));
 }
 const batches=[];
 let origins=new Set(),targets=new Set(),pairs=[];
 for(const [key,[a,b]] of needed){
  if((origins.size>=54&&!origins.has(a))||(targets.size>=38&&!targets.has(b))){
   batches.push({origins,targets,pairs});origins=new Set();targets=new Set();pairs=[];
  }
  origins.add(a);targets.add(b);pairs.push([key,a,b]);
 }
 if(pairs.length)batches.push({origins,targets,pairs});
 let done=0;
 for(const batch of batches){
  if(signal?.aborted)return;
  const s=[...batch.origins],t=[...batch.targets],started=Date.now();
  const url='https://router.project-osrm.org/table/v1/driving/'+[...s,...t].join(';')+
    '?sources='+s.map((_,i)=>i).join(';')+'&destinations='+t.map((_,i)=>s.length+i).join(';')+'&annotations=duration';
  const ctrl=new AbortController(),cancel=()=>ctrl.abort(),timer=setTimeout(cancel,12000);
  signal?.addEventListener('abort',cancel,{once:true});
  try{
   const res=await fetcher(url,{signal:ctrl.signal}),body=await res.json();
   if(res.ok&&body.code==='Ok'&&!signal?.aborted){
    for(const [key,a,b] of batch.pairs){
     const i=s.indexOf(a),j=t.indexOf(b),seconds=body.durations?.[i]?.[j];
     if(body.sources?.[i]?.distance>1500||body.destinations?.[j]?.distance>1500||
       body.fallback_speed_cells?.some(([m,n])=>m===i&&n===j))continue;
     if(Number.isFinite(seconds)&&seconds>0)times.set(key,seconds);
     else if(seconds===0){
      const pin=value=>{const [lng,lat]=value.split(',').map(Number);return {lng,lat};};
      if(distanceMiles(pin(a),pin(b))<0.03)times.set(key,0);
     }
    }
   }
  }catch{/* An unavailable estimate stays explicitly unknown and can be retried. */}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  if(signal?.aborted)return;
  progress(++done,batches.length);
  const pause=interval-(Date.now()-started);
  if(done<batches.length&&pause>0)await new Promise(resolve=>setTimeout(resolve,pause));
 }
}

// Local reference labels use the center of the hall pins in each town.
function towns(data){
 const groups=new Map();
 for(const c of data.congregations){
  const h=c.home,p=point(h?.point);
  if(!p||h.status==='review')continue;
  const match=h.address?.match(/,\s*([^,\d]+?)\s*,?\s+(CO|KS|NE|WY|SD|ND|UT|NM|Colorado)\b/i);
  if(!match||match[1].length>24)continue;
  const name=match[1].trim();
  if(!groups.has(name))groups.set(name,new Map());
  groups.get(name).set(coord(p),p);
 }
 const result=(data.centers||[]).filter(point).map(p=>({...point(p),name:p.id==='ccc'?'Denver · CCC':p.id==='dtc'?'DTC':p.name}));
 for(const [name,pins] of [...groups].sort((a,b)=>b[1].size-a[1].size)){
  if(/^Denver$/i.test(name))continue;
  const list=[...pins.values()];
  const mean=key=>list.reduce((sum,p)=>sum+p[key],0)/list.length;
  result.push({name,lat:mean('lat'),lng:mean('lng')});
 }
 return result;
}
