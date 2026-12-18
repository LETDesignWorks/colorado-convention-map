import {picks} from './rail-picks.mjs';
import {isRailStation} from './parking-model.mjs';

export const railPrintLabel='<br><strong class="rail-print-label">LIGHT RAIL</strong>';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateFmt=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
const label=date=>dateFmt.format(new Date(date+'T12:00:00Z')).replace(',','');
const dateList=dates=>dates.map(label).join(' · ');
const shortDate=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10));

// Dates come from the full plan, including both Mondays and both Tuesdays.
// A scheduled slot is use even when its host or site still needs review.
export function locationUse(plan,locations=[]) {
  if(!plan?.days?.length)return null;
  const dates=Array.from(new Set(plan.days.map(day=>day.date))).sort();
  const points=new Map(locations.map(p=>[String(p.id),p]));
  const rail=new Map(picks(plan).map(s=>[String(s.id),s]));
  const groups=new Map();
  for(const slot of plan.slots||[]){
    if(!slot.meetingPointId||!dates.includes(slot.date))continue;
    const id=String(slot.meetingPointId);
    if(!groups.has(id))groups.set(id,new Map());
    const counts=groups.get(id);
    counts.set(slot.date,(counts.get(slot.date)||0)+1);
  }
  const ids=new Set(groups.keys());
  for(const [id,p] of points){
    if(p.busStatus==='approved'||(rail.has(id)&&(plan.proposal||plan.railStops)))ids.add(id);
  }
  for(const s of plan.railStops||[])ids.add(String(s.id));
  const rows=Array.from(ids,id=>{
    const point=points.get(id),stop=rail.get(id);
    const counts=dates.map(d=>groups.get(id)?.get(d)||0);
    const missing=dates.filter((d,i)=>!counts[i]);
    const used=dates.length-missing.length;
    const kind=used===0?'unused':missing.length?'partial':'full';
    const status=kind==='unused'?'Unused':kind==='partial'?'Some days':'All days';
    const name=point?.name||stop?.place||id;
    const address=stop?.address||point?.address||'';
    const approved=point?.busStatus==='approved';
    return {id,name,address,rail:!!stop||isRailStation(point),point:!!point,approved,counts,missing,used,kind,status,

      total:counts.reduce((a,b)=>a+b,0),label:status+' · '+used+'/'+dates.length,
      open:missing.length?dateList(missing):'None'};
  }).sort((a,b)=>a.used-b.used||a.name.localeCompare(b.name,'en',{numeric:true})||a.id.localeCompare(b.id));
  const count=kind=>rows.filter(r=>r.kind===kind).length;
  const unused=count('unused'),partial=count('partial'),full=count('full');
  return {name:plan.name,dates,rows,byId:new Map(rows.map(r=>[r.id,r])),unused,partial,full,
    summary:unused+' unused · '+partial+' used some days · '+full+' used all '+dates.length+' days'};
}

export function locationUseSheet(use) {
  return {name:'Location use',headers:['Meeting location','Use across service dates','Days used','Days without meetings',
    ...use.dates.map(label),'Total meetings','Dates without meetings','Location status','Address','Schedule'],
    widths:[46,25,14,22,...use.dates.map(()=>17),17,66,26,52,55],
    rows:use.rows.map(x=>[x.name,{value:x.status,style:x.kind==='unused'?1:x.kind==='partial'?9:8},
      x.used,x.missing.length,...x.counts.map(n=>n||{value:0,style:9}),x.total,x.open,
      x.approved?'Approved':'Check approval',x.address,use.name])};
}

export function useTag(row){
  return row?'<span class="use-tag use-'+row.kind+'">'+esc(row.label)+'</span>':'';
}

export function panelUse(row){
  return row?'<div class="use-panel">'+useTag(row)+(row.missing.length?'<p><b>No meeting planned</b><br>'+esc(row.open)+'</p>':'')+'</div>':'';
}

const guide='Each number counts meetings on that date, including tentative groups. A dash means no meeting is scheduled. Confirm availability before assigning a group.';
const scope='Includes approved locations, selected rail stops and every scheduled site.';
function heading(use){
  return '<thead><tr><th scope="col">Meeting location</th><th scope="col">Days used</th>'+
   use.dates.map(d=>'<th scope="col">'+label(d).split(' ')[0]+'<br>'+shortDate(d)+'</th>').join('')+'</tr></thead>';
}
function line(x,web){
  const name=web&&x.point?'<button type="button" data-use-site="'+esc(x.id)+'" class="text-button">'+esc(x.name)+'</button>':esc(x.name);
  return '<tr class="use-'+x.kind+'"><th scope="row">'+name+(!web&&x.rail?railPrintLabel:'')+
    (!x.approved?' <span class="use-review">* Check approval</span>':'')+
    (web&&x.address?'<small>'+esc(x.address)+'</small>':'')+'</th><td>'+useTag(x)+'</td>'+
    x.counts.map(n=>'<td'+(n?'':' class="use-empty"')+'>'+(n||'—')+'</td>').join('')+'</tr>';
}

export function usagePages(use,siteId=''){
  if(!use)return '';
  const rows=use.rows.filter(x=>!siteId||x.id===siteId);
  const pages=[],size=Math.ceil(rows.length/Math.ceil(rows.length/17))||1;
  for(let i=0;i<rows.length;i+=size)pages.push(
   '<section class="use-sheet"><div class="map-kicker">DENVER 2027 · '+esc(use.name)+' · '+(1+i/size)+' / '+Math.ceil(rows.length/size)+'</div>'+
   '<h1>Meeting location use</h1><p><strong>Full schedule · '+esc(use.summary)+'</strong></p>'+
   '<p>'+guide+'</p><table class="use-grid">'+heading(use)+'<tbody>'+rows.slice(i,i+size).map(x=>line(x,false)).join('')+
   '</tbody></table><p>'+scope+'</p></section>');
  return pages.join('');
}

export const usePrintStyles=`
.rail-print-label{display:inline-block;margin-top:2pt;padding:1pt 4pt;border:1pt solid currentColor;border-radius:3pt;color:#273989;background:#e8ecff;font:700 8.5pt/1.18 Arial,sans-serif;letter-spacing:.5pt;white-space:nowrap}
.use-sheet{font-size:9pt}.use-sheet h1{margin-top:3pt}
.use-grid{margin:6pt 0;font-variant-numeric:tabular-nums}
.use-grid th,.use-grid td{font-size:9pt;line-height:1.17;vertical-align:middle;text-align:center;padding:4pt 2pt}
.use-grid thead th{color:#fff;background:#184869}
.use-grid th:first-child{width:35%;text-align:left;padding-left:5pt}
.use-grid thead th:nth-child(2){width:18%}
.use-grid tbody th{background:white;color:#153652;text-align:left}
.use-review{color:#854716;font-weight:400;font-size:8pt}
.use-grid .use-empty,.use-partial .use-tag{background:#fff1d4;color:#734404}
.use-unused .use-tag,.use-unused .use-empty{background:#fbe5e2;color:#8b261e}
.use-full .use-tag{background:#dff4ec;color:#135941}
.use-grid .use-tag{display:block;font-weight:700;padding:2pt}
.use-flag{color:#814300;font-weight:bold;font-size:8.5pt}
`;

export function renderUse(root,use){
  if(!root)return;
  if(!use){
    root.innerHTML='<h2>Meeting location use</h2><p>Choose a daily schedule in the congregation directory to compare dates.</p>';
    return;
  }
  const only=root.querySelector('[data-use-filter]')?.value||'all';
  const date=root.querySelector('[data-use-date]')?.value||'';
  root.innerHTML='<header><div><span class="eyebrow">DAILY HOSTING · '+esc(use.name)+'</span>'+
   '<h2>Meeting location use</h2></div><div class="use-actions"><button type="button" class="btn outline" data-use-print>Print location use / PDF</button>'+
   '<button type="button" class="btn outline" data-use-excel>Full planning workbook</button></div></header>'+
   '<div class="use-summary"><strong class="use-tag use-unused">'+use.unused+' unused</strong><strong class="use-tag use-partial">'+
   use.partial+' used some days</strong><strong class="use-tag use-full">'+use.full+' used all '+use.dates.length+' days</strong></div>'+
   '<p>'+guide+' Select a location to see its groups on the map.</p>'+
   '<div class="use-controls"><label>Show <select data-use-filter><option value="all">All locations</option>'+
   '<option value="gaps">Missing one or more days</option><option value="unused">Unused</option><option value="partial">Some days</option>'+
   '<option value="full">All days</option></select></label><label>No meeting on <select data-use-date><option value="">Any date</option>'+
   use.dates.map(d=>'<option value="'+esc(d)+'">'+label(d)+'</option>').join('')+'</select></label><span role="status"></span></div>'+
   '<div class="use-scroll" tabindex="0" role="region" aria-label="Meetings by location and service date"><table class="use-grid">'+heading(use)+
   '<tbody></tbody></table></div><p>'+scope+' The PDF and Excel buttons above include the full schedule.</p>';
  const filter=root.querySelector('[data-use-filter]'),day=root.querySelector('[data-use-date]');
  filter.value=only;
  day.value=use.dates.includes(date)?date:'';
  function update(){
    const rows=use.rows.filter(x=>(filter.value==='all'||filter.value===x.kind||(filter.value==='gaps'&&x.missing.length))&&
      (!day.value||x.missing.includes(day.value)));
    root.querySelector('[role="status"]').textContent=rows.length+' of '+use.rows.length+' locations';
    root.querySelector('tbody').innerHTML=rows.map(x=>line(x,true)).join('')||
      '<tr><td colspan="'+(use.dates.length+2)+'">No locations match these filters.</td></tr>';
    root.querySelector('.use-scroll').scrollTop=0;
  }
  filter.onchange=day.onchange=update;
  update();
}
