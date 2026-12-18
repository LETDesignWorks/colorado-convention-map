import {isVolunteer, volunteerName, volunteerRole} from './volunteer-only.mjs?v=volunteers-1218c';
import {mapSearch} from './rail-parking.mjs';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';
import {capacityLegend,serviceDay} from './schedule-labels.mjs';
import {escapeText as esc,driveLabel,timeFor,gapSummary} from './meeting-atlas.mjs?v=volunteers-1218c';

const ink='#143a5c',blue='#1158aa';
const num=n=>Math.round(n*10)/10;
const dot=(x,y,r,fill,stroke='none',width=1)=>`<circle cx="${num(x)}" cy="${num(y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const text=(x,y,label,size=13,color=ink,extra='')=>`<text x="${num(x)}" y="${num(y)}" font-size="${size}" fill="${color}" ${extra}>${esc(label)}</text>`;
const line=(x,y,a,b,color,width=1,dash='')=>`<line x1="${num(x)}" y1="${num(y)}" x2="${num(a)}" y2="${num(b)}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash||'none'}"/>`;
const middle='font-weight="bold" text-anchor="middle"';
function numberPin(x,y,n,color){
 return dot(x,y,12,color,'white',2)+text(x,y+4.5,n,13,'white',middle);
}
function splitWords(value,max){
 const rows=[''];
 for(const word of value.split(/\s+/)){
  if((rows.at(-1)+' '+word).length>max&&rows.at(-1))rows.push('');
  rows[rows.length-1]=(rows.at(-1)+' '+word).trim();
 }
 return rows;
}
function badgeColor(entry){
 if(isVolunteer(entry))return '#743887';
 return entry.reason?'#606c75':driveLabel(timeFor(entry)).color;
}
// Match the street background exactly using Web Mercator. Pins
// always stay at their true positions. Only the numbered badges move.
export function chartLayout({site,items,detail},references){
 const pins=[site.pin,...items.map(e=>e.from)].filter(Boolean);
 if(!pins.length)return null;
 const extents=a=>[Math.min(...a),Math.max(...a)];
 const [west,east]=extents(pins.map(p=>p.lng)),[south,north]=extents(pins.map(p=>p.lat));
 const lat=(south+north)/2,lng=(west+east)/2,lonMiles=69.09*Math.cos(lat*Math.PI/180);
 const unit=6378137*Math.PI/180;
 const northing=v=>6378137*Math.asinh(Math.tan(Math.max(-85,Math.min(85,v))*Math.PI/180));
 const mid=(northing(north)+northing(south))/2;
 const metersPerPixel=detail
  ?Math.max(.14*unit/lonMiles/370,(east-west)*unit/370,(northing(north)-northing(south))/332)
  :Math.max(3*unit/lonMiles/392,(east-west)*unit/392,(northing(north)-northing(south))/368);
 const scale=unit/lonMiles/metersPerPixel;
 const project=p=>p&&({x:250+(p.lng-lng)*unit/metersPerPixel,y:234+(mid-northing(p.lat))/metersPerPixel});
 const bounds=[lng*unit-250*metersPerPixel,mid-228*metersPerPixel,lng*unit+250*metersPerPixel,mid+234*metersPerPixel];
 const center=project(site.pin),marks=[],blocks=[];
 const reserve=(x,y,w,h)=>blocks.push({x,y,w,h});
 const fits=(x,y,w,h)=>x>w&&x<500-w&&y>h&&y<460-h&&!blocks.some(b=>Math.abs(b.x-x)<w+b.w&&Math.abs(b.y-y)<h+b.h);
 reserve(468,32,25,32);
 if(center)reserve(center.x,center.y,22,22);
 const homes=items.map(e=>project(e.from));
 for(const p of homes)if(p)reserve(p.x,p.y,4,4);
 for(const p of homes){
  if(!p){marks.push(null);continue;}
  let pos;
  for(let r=22;r<=240&&!pos;r+=9)for(let i=0;i<24;i++){
   const angle=(i*7%24)*Math.PI/12,x=p.x+Math.cos(angle)*r,y=p.y+Math.sin(angle)*r;
   if(fits(x,y,15,15)){pos={x,y};break;}
  }
  if(pos)reserve(pos.x,pos.y,15,15);
  marks.push(pos);
 }
 const labels=[];
 for(const ref of references){
  const p=project(ref),width=ref.name.length*3.45+7;
  if(p.x<0||p.x>500||p.y<10||p.y>449||!fits(p.x,p.y,3,3))continue;
  for(const dir of [1,-1]){
   const x=p.x+dir*(width+3);
   if(!fits(x,p.y,width+6,14))continue;
   labels.push({...p,tx:x,name:ref.name});reserve(x,p.y,width+7,19);break;
  }
  if(labels.length>=12)break;
 }
 return {scale,center,homes,marks,labels,lat,lng,lonMiles,project,bounds};
}
export function streetUrl(sheet,roadFallback=false){
 const layout=chartLayout(sheet,[]);
 if(!layout)return '';
 const bbox=layout.bounds.map(n=>n.toFixed(1)).join(',');
 if(sheet.detail&&!roadFallback)return 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox='+bbox+'&bboxSR=3857&imageSR=3857&size=750,693&format=jpg&interpolation=RSP_BilinearInterpolation&f=image';
 return 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/export?bbox='+bbox+'&bboxSR=3857&imageSR=3857&size=750,693&format=jpg&f=image';
}
function geography(sheet,references,street=''){
 const layout=chartLayout(sheet,references);
 if(!layout)return text(250,238,'No verified pins for this location',16,ink,middle);
 const {center,scale,homes,marks,labels,lat,lng,lonMiles}=layout;
 const step=[.1,.25,.5,1,2,5,10,20,25,50,100,200,500,1000,2000].filter(d=>d*scale<=112).at(-1)||.1;
 const pixels=num(step*scale);
 let bg='<rect width="500" height="502" rx="10" fill="#f0f6f7"/>';
 for(let j=-8;j<=8;j++){
  const x=250+j*pixels,y=234+j*pixels;
  if(x>0&&x<500)bg+=line(x,0,x,462,'#dce8eb');
  if(y>0&&y<462)bg+=line(0,y,500,y,'#dce8eb');
 }
 if(center){
  for(let j=1;j<=7;j++)bg+=dot(center.x,center.y,num(j*pixels),'none','#c3dadd',1);
 }
 // Geographic context for the longer interstate assignments.
 if(500/scale>115){
  const x=lon=>layout.project({lng:lon,lat}).x,y=a=>layout.project({lat:a,lng}).y;
  for(const [a,b,c,d] of [[-109.05,37,-109.05,41],[-109.05,41,-102.05,41],[-102.05,41,-102.05,37],[-109.05,37,-102.05,37],[-104.05,41,-104.05,45],[-102.05,40,-95.4,40],[-104.05,43,-98.5,43]]){
   bg+=line(x(a),y(b),x(c),y(d),'#9bb0bc',1.6,'6 4');
  }
 }
 if(street)bg='<rect width="500" height="462" fill="#f4f7fc"/><image href="'+esc(street)+'" width="500" height="462" preserveAspectRatio="none" opacity=".8"/>';
 for(const p of homes)if(p&&center){
  bg+=line(p.x,p.y,center.x,center.y,'white',4)+line(p.x,p.y,center.x,center.y,'#3667ad',2,'6 4');
 }
 if(!street)for(const p of labels)bg+=dot(p.x,p.y,2.4,'#6b8491')+text(p.tx,p.y+4,p.name,12,'#476473','text-anchor="middle" stroke="#f0f6f7" paint-order="stroke" stroke-width="4"');
 let pins='';
 for(const [i,p] of homes.entries()){
  if(!p)continue;
  const color=sheet.rail?'#1657ab':badgeColor(sheet.items[i]),mark=marks[i];
  if(mark){
   bg+=line(p.x,p.y,mark.x,mark.y,color,1.7);
   pins+=numberPin(mark.x,mark.y,i+1,color);
  }
  pins+=dot(p.x,p.y,3.7,color,'white',1.3);
 }
 if(center)pins+=`<g transform="translate(${num(center.x)} ${num(center.y)})"><path d="M0 1Q-18 -18 -18 -28A18 18 0 1 1 18 -28Q18 -18 0 1Z" stroke="white" stroke-width="2.5" fill="#c43329"/>${text(0,-22,'M',16,'white',middle)}</g>`;
 return '<svg width="500" height="462" overflow="hidden">'+bg+pins+text(468,22,'N',12,ink,middle)+'<path d="M468 27l-8 23 8-5 8 5z" fill="'+ink+'"/></svg>'+
 '<rect y="462" width="500" height="40" fill="#e6eff2"/>'+line(18,481,18+pixels,481,ink,3)+line(18,475,18,484,ink,2)+line(18+pixels,475,18+pixels,484,ink,2)+text(27+pixels,485,step+' mi',12)+text(485,485,street?(sheet.rail?'USGS The National Map':'USGS The National Map · Links are not routes'):(sheet.rail?'Station pins · Check entrances':'Straight lines link halls to the meeting pin'),12,'#345470','text-anchor="end"');
}
function keyRow(entry,i,spacing){
 const drive=driveLabel(timeFor(entry)),color=badgeColor(entry);
 const day=entry.date?serviceDay(entry.date):null;
 const name=day?day.weekday+' · '+entry.name:entry.name;
 const top=i*spacing,lines=splitWords(name,34),small=lines.length>1;
 const status=[day?.monthDay||entry.when,entry.team,volunteerRole(entry),entry.assignment,entry.status?'Pending':''].filter(Boolean).join(' · ');
 const title=lines.map((part,k)=>text(38,top+18+k*16,part,small?14:15,ink,'font-weight="bold"')).join('');
 const details=splitWords(status,65);
 const flag=entry.capacity?.flag;
 const badge=flag?text(472,top+(small?52:39),flag+' · '+entry.capacity.max+' max',12.5,entry.capacity.max>70?'#07543d':'#834400','font-weight="bold" text-anchor="end"'):'';
 const note=details.map((part,k)=>text(38,top+(small?52:39)+k*14,part,flag&&part.length>42?11:12.5,isVolunteer(entry)?'#743887':'#405f72')).join('');
 return '<g><title>'+esc(volunteerName(entry)+' · '+entry.when)+'</title>'+line(0,top+spacing-3,475,top+spacing-3,'#d5e2e7')+numberPin(15,top+16,i+1,color)+title+note+badge+
 text(472,top+18,entry.reason||(entry.sameSite?'Same site · ≤75 min':drive.text),12.8,color,'font-weight="bold" text-anchor="end"')+'</g>';
}
export function mapPage(sheet,atlas,index,total,street=''){
 const {site,items}=sheet;
 const title=site.gathering?[site.name,site.gathering.place].join(' → '):site.name;
 const caption=site.gathering?'Gather at '+site.gathering.address+' · Drive measured to the station pin':site.address||'Address pending';
 const rows=items.map((e,i)=>keyRow(e,i,Math.min(80,500/items.length))).join('');
 const volunteers=items.filter(isVolunteer).length;
 const h=items.some(e=>!e.from)||!site.pin?'Pins needing review are listed only. ':'';
 return `<section class="atlas-sheet"><div class="map-kicker">Denver 2027 · ${atlas.manual?'Manual map · Weekdays only':'Field service · Meeting locations'} · Map ${index+1} / ${total}${volunteers?' · Volunteer-only assignments on this map · '+volunteers:''}</div>
 <h1>${esc(title)}</h1><p class="atlas-address">${esc(caption)}${site.use?.missing.length?' · <strong class="use-flag">'+esc(site.use.label)+' days · No meeting '+site.use.missing.map(d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10))).join(', ')+'</strong>':''}</p>
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 995 546" role="img" aria-label="${esc('Hall locations and meeting assignments for '+title)}" style="width:100%;display:block;font-family:Arial,sans-serif">
 ${text(0,19,'M   Meeting point     /     Numbered congregation halls',14,blue,'font-weight="bold"')}
 ${text(520,19,'Congregation and service day',14,ink,'font-weight="bold"')}
 ${text(992,19,'Drive to meeting',14,ink,'text-anchor="end" font-weight="bold"')}
 <g transform="translate(0 34)">${geography(sheet,atlas.references,street)}</g>
 <g transform="translate(520 34)">${rows}</g></svg>
 <div class="atlas-foot"><div class="capacity-key">${capacityLegend}</div>
 ${h}Drive times are OSRM estimates without traffic. Confirm turnout and venue limits before adding delegates.<br>
 <strong>${gapSummary(atlas.summary)} · Full roster</strong></div></section>`;
}

// Use the date above the hosts when a station has one service day. For
// repeat visits keep each date, host team and delegate count together.
export function railAssignmentInfo({assignments=[],days=''}){
 const rows=assignments.map(({when,date,names,delegates})=>{
  const d=!when&&date?serviceDay(date):null;
  const label=when||(d?d.weekday.slice(0,3)+', '+d.monthDay:'');
  const count=Number.isFinite(delegates)?delegates+' delegate'+(delegates===1?'':'s'):'';
  return {label,names:names||'',count};
 });
 const dates=[...new Set(rows.map(r=>r.label).filter(Boolean))];
 const heading=dates.length>1?dates.length+' service days':dates[0]||days;
 let lines=0;
 const html=rows.map(({label,names,count})=>{
  const prefix=dates.length>1?label:'';
  if(!prefix&&!names&&!count)return '';
  lines+=Math.ceil(([prefix,names,count].filter(Boolean).join(' / ').length)/68);
  return '<div class="rail-hosts">'+[prefix?'<b>'+esc(prefix)+'</b>':'',esc(names),count].filter(Boolean).join(' &nbsp;/&nbsp; ')+'</div>';
 }).join('');
 return {heading,html,lines};
}

// Keep station numbers consistent across pages. Very long custom addresses
// get additional room, and every page carries the full selected-station map.
function railGroups(items){
 const pages=[];
 let weight=0;
 for(const [index,item] of items.entries()){
  const {spot,parking,name}=item;
  const info=railAssignmentInfo(item);
  const lines=Math.ceil((name.length+info.heading.length)/48)+Math.ceil((spot.place.length+spot.address.length)/68)+Math.ceil(parking.label.length/70);
  const cost=1+Math.max(0,lines-3)*0.4+Math.max(0,info.lines-1)*0.2;
  if(!pages.length||weight+cost>6.01){pages.push([]);weight=0;}
  pages.at(-1).push({item,index,info});weight+=cost;
 }
 return pages;
}
function railRow({item,index,info}){
 const {spot,parking,name}=item;
 const link=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
 const lot=parking.search?esc(parking.label)+' · '+link(parking.url,'Find nearby parking'):link(parking.url,parking.label);
 return `<article class="rail-entry">
 <h2><span class="rail-num">${index+1}</span><span>${esc(name)}</span><span class="rail-dates">${esc(info.heading)}</span></h2>
 ${info.html}
 <div class="rail-meeting"><b>Suggested field service meeting location</b> · <strong>${esc(spot.place)}</strong><br>${link(mapSearch(spot.address),spot.address)}</div>
 <div class="rail-line rail-lot"><b>Parking</b><span>${lot}${parking.warning?'<strong class="rail-caution">'+esc(parking.warning)+'</strong>':''}</span></div>
 </article>`;
}
function unionTimes(page){
 const rows=page.map(({index,item})=>{
  const name=item.name.replace(/ Station$/,'').replace('Union Station Transit Center','Union Station');
  const trip=unionTrip(item.spot.id);
  return `<tr><th scope="row"><b>${index+1}</b>${esc(name)}</th><td>${esc(trip?.compact||'Check RTD')}</td></tr>`;
 });
 return `<table class="union-times"><caption>From Union Station · weekday morning estimates</caption>
 <tbody>${rows.join('')}</tbody></table>
 <div class="union-note">Times start at departure. ${page.some(({item})=>unionTrip(item.spot.id)?.mode==='bus')?'Bus + walk uses the 16th Street FreeRide. ':''}${page.some(({item})=>item.spot.id==='rtd-130')?'For Dayton, change at Belleview. ':''}Check May service with RTD.</div>`;
}
export function railPage(sheet,atlas,street=''){
 const pages=railGroups(sheet.items);
 const map=geography(sheet,atlas.references,street);
 return pages.map((page,i)=>`<section class="atlas-sheet rail-sheet">
 <div class="map-kicker">Denver 2027 · Field service${pages.length>1?' · '+(i+1)+' / '+pages.length:''}</div>
 <h1>Selected rail stations</h1>
 <p>Numbers mark stations. Select a meeting address or parking location to open Google Maps.</p>
 <div class="rail-layout">
 <div><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 502" style="width:100%;display:block;font-family:Arial,sans-serif" role="img" aria-label="Numbered rail stations">${map}</svg>
 ${unionTimes(page)}</div>
 <div class="rail-key">${page.map(railRow).join('')}</div></div>
 <div class="atlas-foot"><strong>Suggested locations only.</strong> Confirm the walking route, group permission, parking rules, fees and time limits before service. No spaces are reserved.</div>
 </section>`).join('');
}
