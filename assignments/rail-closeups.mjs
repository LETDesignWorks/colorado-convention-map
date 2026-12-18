import {chartLayout,railAssignmentInfo} from './meeting-map-page.mjs?v=volunteers-1218c';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';
import {escapeText as esc} from './meeting-atlas.mjs?v=volunteers-1218c';
import {mapSearch} from './rail-parking.mjs?v=field-service-1217c';

const label={S:'Station',M:'Meeting',P:'Parking'};
export const colors={S:'#174fa0',M:'#05654d',P:'#8c400a'};
const coords=p=>p.lat+','+p.lng;
const link=(url,text)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(text)+'</a>';
const walk=(a,b)=>'https://www.google.com/maps/dir/?api=1&travelmode=walking&origin='+encodeURIComponent(a)+'&destination='+encodeURIComponent(b);

export function railDetails(overview){
 return overview.items.map((entry,index)=>({
  rail:true,detail:true,index,entry,site:{pin:null},
  items:[{code:'S',from:entry.from},{code:'M',from:entry.points.meeting},{code:'P',from:entry.points.parking}]
 }));
}

// A leader runs from each exact projected pin to its label. Keep labels
// clear of the other pins, even when the parking lot borders the meeting spot.
export function closeupLayout(sheet){
 const layout=chartLayout(sheet,[]);
 if(!layout)return null;
 const pins=sheet.items.flatMap((item,i)=>item.from?[{...layout.homes[i],code:item.code}]:[]);
 const boxes=[];
 for(const p of pins){
  const inside=(x,y)=>x>48&&x<452&&y>22&&y<440&&
   !pins.some(q=>Math.abs(q.x-x)<51&&Math.abs(q.y-y)<23)&&
   !boxes.some(q=>Math.abs(q.x-x)<96&&Math.abs(q.y-y)<36);
  const sign=p.x<250?1:-1;
  const candidates=[];
  for(let dy=-150;dy<=150;dy+=30)for(let dx=-180;dx<=180;dx+=60){
   if(inside(p.x+dx*sign,p.y+dy))candidates.push({x:p.x+dx*sign,y:p.y+dy,d:Math.hypot(dx,dy)+Number(dx<0)});
  }
  const best=candidates.sort((a,b)=>a.d-b.d)[0];
  boxes.push({...best,pin:p});
 }
 return {boxes,scale:layout.scale};
}

export function areaMap(sheet,background){
 const layout=closeupLayout(sheet);
 if(!layout)return '<p>Map pins pending. Use the addresses to review these sites.</p>';
 const {boxes,scale}=layout;
 const step=[.01,.02,.05,.1,.25,.5,1,2,5,10,20,50].filter(n=>n*scale<=105).at(-1)||.01;
 const bar=step*scale;
 let base='<defs><pattern id="grid-'+sheet.index+'" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" stroke="#d9e7eb" fill="none"/></pattern></defs><rect width="500" height="462" fill="#f2f8fa"/><rect width="500" height="462" fill="url(#grid-'+sheet.index+')"/>';
 if(background)base='<image width="500" height="462" preserveAspectRatio="none" href="'+esc(background)+'"/>';
 const lines=boxes.map(({x,y,pin:p})=>`<path d="M${p.x} ${p.y}L${x} ${y}" stroke="white" stroke-width="5"/><path d="M${p.x} ${p.y}L${x} ${y}" stroke="${colors[p.code]}" stroke-width="2"/>`).join('');
 const marks=boxes.map(({x,y,pin:p})=>`<g data-rail-pin="${p.code}">
 <circle cx="${p.x}" cy="${p.y}" r="6.5" stroke="white" stroke-width="2.5" fill="${colors[p.code]}"/>
 <rect x="${x-44}" y="${y-14}" width="88" height="28" rx="6" fill="${colors[p.code]}" stroke="white" stroke-width="2"/>
 <text x="${x}" y="${y+4.5}" fill="white" font-size="12.5" font-weight="bold" text-anchor="middle">${p.code} · ${label[p.code]}</text></g>`).join('');
 const source=!background?'Pin positions only':background.includes('exportImage')?'USGS / USDA · The National Map':'USGS · The National Map';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 490" role="img" aria-label="${esc(sheet.entry.name)} · station, meeting and parking">
 ${base}${lines}${marks}
 <rect y="462" width="500" height="28" fill="#eaf1f5"/><path d="M10 472v8m0 -4h${bar}m0 -4v8" stroke="#193d58" stroke-width="2"/>
 <text x="${18+bar}" y="480" font-size="11">${step} mi</text><text x="489" y="480" font-size="11" text-anchor="end">${source} · North ↑</text></svg>`;
}

export function closeupPage(sheet,background=''){
 const {index,entry}=sheet,{spot,from,points,parking,name,stationAddress}=entry;
 const info=railAssignmentInfo(entry);
 const trip=unionTrip(spot.id);
 const destination=points.meeting?coords(points.meeting):spot.address;
 const item=(code,title,main,detail,note,action)=>`<div class="stop-detail" style="--pin:${colors[code]}">
 <h2><span>${code}</span>${title}</h2><strong>${main}</strong>${detail?'<div>'+esc(detail)+'</div>':''}
 ${note?'<p>'+esc(note)+'</p>':''}${action||''}</div>`;
 const pinMissing=!points.meeting||!points.parking;
 return `<section class="atlas-sheet rail-sheet rail-closeup">
 <div class="map-kicker">Denver 2027 · Selected rail stations · Station ${index+1}</div>
 <h1><span class="rail-num">${index+1}</span> ${esc(name)} <span class="stop-day">${esc(info.heading)}</span></h1>
 ${info.html}
 <div class="union-trip"><b>From Union Station · weekday AM estimate</b> &nbsp; ${esc(trip?.detail||'Check RTD for this station.')} &nbsp; ${link('https://app.rtd-denver.com/','Check May service')}</div>
 <div class="close-layout"><div>${areaMap(sheet,background)}</div><div>
 ${item('S','Light rail station',from?link(mapSearch(coords(from)),name):esc(name),stationAddress,'',from?link(walk(coords(from),destination),'Walk from station to meeting'):'')}
 ${item('M','Suggested field service meeting location',link(mapSearch(destination),spot.place),spot.address,points.meetingNote||(!points.meeting?'Meeting pin pending.':''),
 '')}
 ${item('P','Suggested parking',parking.search?esc(parking.label)+' · '+link(parking.url,'Find parking'):link(points.parking?mapSearch(coords(points.parking)):parking.url,parking.label),'',points.parkingNote||(!points.parking?'Parking pin pending.':''),
 (parking.warning?'<strong class="rail-caution">'+esc(parking.warning)+'</strong>':'')+(points.parking?link(walk(coords(points.parking),destination),'Walk from parking to meeting'):''))}
 </div></div><div class="atlas-foot">${pinMissing?'<strong>Missing pins</strong> · Use “Place map pins” in the station editor. ':''}<strong>Planning map</strong> · Pins are approximate. Check the walking route, accessibility, group permission and parking restrictions before service.</div></section>`;
}

export const closeStyles=`
.rail-meeting b{color:#09634f}.rail-meeting a,.stop-detail a{color:#154d7a;text-underline-offset:1.5pt;text-decoration-color:#94acbf}
.rail-closeup h1{display:flex;align-items:center;gap:7pt;margin-bottom:5pt}
.rail-hosts{color:#163d5d;line-height:1.2;overflow-wrap:anywhere;break-inside:avoid;font-weight:600}
.rail-entry .rail-hosts{font-size:9pt;margin-bottom:1pt}
.rail-closeup .rail-hosts{font-size:10.5pt;margin-bottom:4pt}
.union-trip{background:#eff5f6;border-left:3pt solid #00685c;padding:4pt 6pt;font-size:9.5pt;line-height:1.25;margin-bottom:7pt}
.union-trip b{color:#00685c}.union-trip a{color:#164f82;white-space:nowrap}
.rail-closeup .stop-day{margin-left:auto;font-size:11pt;color:#184e77;text-align:right}
.close-layout{display:grid;grid-template-columns:57% minmax(0,1fr);gap:16pt;margin-bottom:8pt}
.close-layout svg{display:block;width:100%;border:1px solid #bbcdd8;border-radius:6pt}
.stop-detail{break-inside:avoid;border-top:1px solid #bdd1da;padding:9pt 0;overflow-wrap:anywhere;font-size:10pt;line-height:1.35}
.stop-detail h2{display:flex;align-items:center;gap:6pt;font-size:11pt;color:var(--pin);margin:0 0 5pt}
.stop-detail h2 span{display:inline-grid;place-items:center;flex:none;background:var(--pin);color:white;height:18pt;width:18pt;border-radius:4pt}
.stop-detail p{margin:4pt 0}.stop-detail>a{display:inline-block;font-size:9pt;font-weight:bold;margin-top:4pt}
@media screen and (max-width:780px){.close-layout{grid-template-columns:1fr}.rail-closeup h1{flex-wrap:wrap}}
@media print{
 .rail-layout>div,.close-layout>div{min-width:0}
 .rail-sheet .rail-layout .rail-entry{padding:3pt 0;line-height:1.12}
 .rail-sheet .rail-layout .rail-entry h2{margin-bottom:1pt}
 .rail-sheet .rail-layout .rail-lot{margin-top:1pt}
 .rail-layout>div>svg{max-width:3.85in;margin:auto}
 .rail-closeup .close-layout svg{max-width:5.25in;margin:auto}
 .rail-closeup .close-layout .stop-detail{padding:5pt 0;line-height:1.22}
}
`;
