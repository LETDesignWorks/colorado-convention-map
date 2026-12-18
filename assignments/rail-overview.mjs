import {isVolunteer} from './volunteer-only.mjs?v=volunteers-1218c';
import {railDefaults} from './rail-picks.mjs';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';
import {escapeText as esc} from './meeting-atlas.mjs?v=volunteers-1218c';
import {validParkingPoint} from './parking-model.mjs';
import {serviceDay} from './schedule-labels.mjs';

// Keep the survey independent of the current picks. A replaced station stays
// available as an alternative. No comparison entry creates a hosting slot.
const survey = [
  ["rtd-89","Wynkoop Plaza","1701 Wynkoop St, Denver, CO"],
  ["rtd-67","Sculpture Park, Dancers","Speer Blvd & Champa St, Denver, CO"],
  ["rtd-69","Skyline Park, Block 1","15th St & Arapahoe St, Denver, CO"],
  ["rtd-70","Skyline Park, Block 1","15th St & Arapahoe St, Denver, CO"],
  ["rtd-71","Skyline Park, Block 3","18th St & Arapahoe St, Denver, CO"],
  ["rtd-72","Skyline Park, Block 3","18th St & Arapahoe St, Denver, CO"],
  ["rtd-73","Benedict Fountain Park","401 E 20th Ave, Denver, CO"],
  ["rtd-130","Village Greens Park, picnic area","9501 E Union Ave, Greenwood Village, CO"],
  ["rtd-125","Rosamond Park, Site 2","8051 E Quincy Ave, Denver, CO"],
  ["rtd-124","Westlands Park, Center Pavilion","5701 S Quebec St, Greenwood Village, CO"],
  ["rtd-2","Marjorie Park, Croquet Grounds","6331 S Fiddler's Green Cir, Greenwood Village, CO"],
  ["rtd-119","Sweetwater Park, pavilion lawn","13170 Mercury Dr, Lone Tree, CO"]
].map(([id,place,address])=>({id,place,address}));

// Label positions in the 656 × 644 overview. The pins are projected separately
// from the site's RTD coordinates. The last flag refers to the downtown inset.
const labels = new Map([
  ['rtd-175',["Decatur–Federal",237,175,158,0]],
  ['rtd-176',["Knox",154,62,86,0]],
  ['rtd-177',["Perry",99,170,87,0]],
  ['rtd-178',["Sheridan",66,92,109,0]],
  ['rtd-128',["Louisiana / Pearl",376,211,168,0]],
  ['rtd-60',["Englewood",303,294,138,0]],
  ['rtd-89',["Union Station",141,388,145,1]],
  ['rtd-67',["Theatre District",96,597,148,1]],
  ['rtd-69',["16th & California",252,598,150,1]],
  ['rtd-70',["16th & Stout",99,535,128,1]],
  ['rtd-71',["18th & California",98,496,146,1]],
  ['rtd-72',["18th & Stout",110,442,130,1]],
  ['rtd-73',["20th & Welton",253,441,148,1]],
  ['rtd-130',["Dayton",538,341,105,0]],
  ['rtd-125',["Belleview",516,394,128,0]],
  ['rtd-124',["Orchard",529,437,124,0]],
  ['rtd-2',["Arapahoe",549,483,138,0]],
  ['rtd-119',["County Line",567,548,146,0]]
]);
const green='#00685c',orange='#984208';
const maps=value=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(value);
const link=(url,text)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
function datesFor(site){
  const dates=new Set(),manual=new Set();
  for(const item of site?.entries||[]){
    if(item.date) dates.add(item.date);
    else if(item.when) manual.add(item.when);
  }
  return [...dates].sort().map(d=>serviceDay(d).monthDay).concat([...manual]).join(', ');
}

export function comparisonRows({stops=[],locations=[],atlas={}}){
  const points=new Map(locations.map(p=>[String(p.id),p]));
  const sites=new Map((atlas.sites||[]).map(s=>[String(s.id),s]));
  const catalog=new Map([...survey,...railDefaults].map(s=>[s.id,s]));
  const chosen=new Map(stops.map(s=>[String(s.id),s]));
  // Include rail meetings already assigned in a loaded schedule or manual plan.
  for(const [id,s] of sites){
    if(!s.entries?.length||chosen.has(id)||!id.startsWith('rtd-')) continue;
    chosen.set(id,s.gathering||catalog.get(id)||{id,place:'Check meeting place'});
  }
  const build=(spot,used,index)=>{
    const id=String(spot.id),station=points.get(id),site=sites.get(id);
    const pin=validParkingPoint(station)?station:validParkingPoint(site?.pin)?site.pin:null;
    const name=(station?.name||site?.name||labels.get(id)?.[0]||id).replace(/ Station$/,'').replace('Union Station Transit Center','Union Station');
    const short=name==='Union'?'Union Station':name;
    return {id,used,code:(used?'S':'A')+(index+1),name:short,place:spot.place||'Meeting place pending',
      dates:used?datesFor(site):'',volunteers:used&&(site?.entries||[]).some(isVolunteer),pin,stationUrl:maps(pin?pin.lat+','+pin.lng:short+' Station, Denver CO'),
      meetingUrl:maps(spot.meetingPin||[spot.place,spot.address].filter(Boolean).join(', '))};
  };
  const selected=[...chosen.values()].map((s,i)=>build(s,true,i));
  const alternatives=[...catalog.values()].filter(s=>!chosen.has(s.id)).map((s,i)=>build(s,false,i));
  return {selected,alternatives};
}

// Local printed map backgrounds use OpenStreetMap and the site's November
// 2026 RTD rail shapes. Each extent is defined in Web Mercator tile pixels.
function project(pin,regional=false,inset=false){
  const [z,lon,lat,width]=regional?[11,-104.937,39.723,902]:[12,-104.949,39.657,972];
  const pixels=256*2**(inset?16:z);
  const x=v=>(Number(v)+180)*pixels/360;
  const y=v=>(1-Math.asinh(Math.tan(v*Math.PI/180))/Math.PI)*pixels/2;
  if(inset)return [175+(x(pin.lng)-13652*256-609)*320/1190,488.5+(y(pin.lat)-24868*256-518)*320/1190];
  return [328+(x(pin.lng)-x(lon))*656/width,322+(y(pin.lat)-y(lat))*656/width];
}
function inFrame([x,y]){return x>=3&&x<=653&&y>=3&&y<=641;}
const round=v=>Math.round(v*10)/10;
const dot=(x,y,col,r=5)=>`<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${col}" stroke="white" stroke-width="${r>3?2:0.8}"/>`;
const leader=(x,y,u,v,col)=>`<line x1="${round(x)}" y1="${round(y)}" x2="${u}" y2="${v}" stroke="${col}" stroke-width="${col==='white'?4:1.8}"/>`;
function badge(x,y,w,label,col){
  return `<rect x="${x-w/2}" y="${y-13}" width="${w}" height="26" rx="5" fill="${col}" stroke="white" stroke-width="1.6"/><text x="${x}" y="${y+4.8}" fill="white" font-size="13.8" font-weight="bold" text-anchor="middle">${esc(label)}</text>`;
}

// A selection outside the original 18 uses the full regional frame. Give
// every code a separate label, leaving the geographic pins in place.
function placeCode([x,y],obstacles){
  for(let r=28;r<640;r+=13){
    for(let i=0;i<40;i++){
      const a=i*Math.PI/20,u=Math.round(x+r*Math.cos(a)),v=Math.round(y+r*Math.sin(a));
      if(u<24||u>632||v<19||v>624||obstacles.some(([a,b])=>Math.abs(a-u)<46&&Math.abs(b-v)<30))continue;
      obstacles.push([u,v]);return [u,v];
    }
  }
  return null;
}
export function comparisonMap(rows){
  const regional=rows.some(r=>!labels.has(r.id)||r.pin&&!inFrame(project(r.pin)));
  const url=new URL(regional?'./rail-region.jpg':'./rail-denver.jpg',import.meta.url).href;
  const pins=rows.filter(r=>r.pin).map(r=>({...r,point:project(r.pin,regional),label:labels.get(r.id)})).filter(r=>inFrame(r.point));
  const obstacles=pins.map(r=>r.point).concat([[635,22],[29,627],[84,627]]);
  let lines='',dots='',tags='',downtown=false;
  for(const r of pins){
    const col=r.used?green:orange;
    let [x,y]=r.point,anchor;
    if(regional){
      const loc=placeCode([x,y],obstacles);
      if(!loc)continue;
      anchor=[...loc,42,r.code];
    }else{
      const [name,u,v,width,inset]=r.label;
      if(inset){
        downtown=true;dots+=dot(x,y,col,2.5);
        [x,y]=project(r.pin,false,true);
      }
      anchor=[u,v,width,r.code+'  '+name];
    }
    const [u,v,w,label]=anchor;
    lines+=leader(x,y,u,v,'white')+leader(x,y,u,v,col);
    dots+=dot(x,y,col,regional?3:5);
    tags+=badge(u,v,w,label,col);
  }
  if(downtown){
    lines+=leader(256,91,366,73,'white')+leader(256,91,366,73,'#163954');
    tags+=badge(366,73,189,'Downtown • see inset','#163954');
  }
  return {url,svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 656 644" role="img" aria-label="Station locations and map codes" font-family="Arial,sans-serif">${lines}${dots}${tags}</svg>`,missing:rows.length-pins.length};
}
function key(rows,used){
  if(!rows.length)return '';
  const title=used?'Selected stations':'Potential stations';
  return `<div class="rc-list ${used?'rc-sel':'rc-alt'}">
    <div class="rc-group"><b>${title} · ${rows.length}</b><span>From Union Station</span><span>Meeting place</span>${used?'<span>Date</span>':''}</div>
    ${rows.map(r=>`<div class="rc-row">
      <span><b>${r.code}</b> ${link(r.stationUrl,r.name)}${r.volunteers?'<b> · Volunteer-only</b>':''}${!r.pin?' (pin needed)':''}</span>
      <span class="rc-trip">${esc(unionTrip(r.id)?.compact||'Check RTD')}</span>
      <span>${link(r.meetingUrl,r.place)}</span>
      ${used?`<span>${esc(r.dates||'No date')}</span>`:''}
    </div>`).join('')}
  </div>`;
}

export function railComparison(options){
  const {selected,alternatives}=comparisonRows(options);
  const only=options.alternativesOnly,shown=only?[]:selected;
  const rows=[...shown,...alternatives];
  const {url,svg,missing}=comparisonMap(rows);
  const note=(only?'':selected.length+' selected · ')+alternatives.length+' potential stations'+(missing?' · '+missing+' pins need review.':'');
  const html=`<section class="rail-comparison${rows.length>19?' rc-dense':''}">
    <div class="rc-kicker">Denver 2027 · Field service</div>
    <h1>${only?'Potential rail stations only':'Selected and potential rail stations'}</h1>
    <p>Weekday morning estimates start at departure from Union Station. Allow extra time to reach the meeting. Select a station or meeting place to open its map.</p>
    <div class="rc-body"><div class="rc-figure">
      <img class="rail-base" alt="" src="${esc(url)}">${svg}
    </div><div>${key(shown,true)}${key(alternatives,false)}</div></div>
    <div class="rc-foot">${missing?`<b>${missing} map pins need review.</b> `:''}
    ${rows.some(r=>r.id==='rtd-130')?'<b>Dayton</b> · Change at Belleview to the R train toward Peoria. The estimate includes the transfer. ':''}
    ${rows.some(r=>unionTrip(r.id)?.mode==='bus')?'<b>Bus + walk</b> · Use the 16th Street FreeRide while downtown trains are suspended. ':''}
    Confirm permission, parking and ${link('https://app.rtd-denver.com/','May service')} before use.
    ${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors · openstreetmap.org/copyright')} · ${link('https://www.rtd-denver.com/system-map','RTD')}</div>
  </section>`;
  return {html,note};
}

export const comparisonStyles=`
.rail-comparison{color:#142f49}
.rail-comparison .rc-kicker{font-weight:bold;text-transform:uppercase;letter-spacing:1pt;font-size:8.5pt;color:#00685c}
.rail-comparison h1{margin:3pt 0 5pt}
.rail-comparison p{font-size:9pt}
.rc-body{display:grid;grid-template-columns:51% minmax(0,1fr);gap:11pt;align-items:start}
.rc-figure{position:relative;background:#eef4f5;aspect-ratio:656/644;break-inside:avoid}
.rc-figure svg,.rc-figure img{position:absolute;width:100%;height:100%;inset:0;display:block}
.rail-comparison a{color:inherit;text-underline-offset:1.6pt;text-decoration-color:#91a7ad}
.rc-list{--tone:#984208;margin-bottom:6pt;font-size:8.6pt;line-height:1.18}
.rc-sel{--tone:#00685c}
.rc-row,.rc-group{display:grid;grid-template-columns:35% 31% 34%;align-items:center;padding:3pt 4pt;break-inside:avoid}
.rc-sel .rc-row,.rc-sel .rc-group{grid-template-columns:32% 26% 29% 13%}
.rc-trip{font-weight:bold;color:#204766;font-variant-numeric:tabular-nums}
.rc-group{background:var(--tone);color:white;font-weight:bold;padding:4pt}
.rc-row span{overflow-wrap:anywhere;padding-right:3pt}
.rc-row b{color:var(--tone);display:inline-block;min-width:16pt}
.rc-row:nth-child(even){background:#eff5f6}
.rc-dense .rc-row{padding-block:1.8pt;font-size:8pt}
.rc-foot{font-size:8pt;border-top:1px solid #cbd5df;padding-top:5pt;margin-top:7pt;color:#415b70}
@media screen and (max-width:750px){.rc-body{display:block}.rc-figure{margin-bottom:8pt}}
`;
