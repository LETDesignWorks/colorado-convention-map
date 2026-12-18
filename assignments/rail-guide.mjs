import {isVolunteer, volunteerName} from './volunteer-only.mjs?v=volunteers-1218c';
import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {railDefaults} from './rail-picks.mjs?v=field-service-1217c';
import {serviceDay} from './schedule-labels.mjs';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';

// The map artwork and QR destinations are specific to this revision of the
// six sites. Any changed site or pin must use the editable map renderer.
const stationNames=['Decatur–Federal','Knox','Perry','Sheridan','Louisiana / Pearl','Englewood'];
const stationPins=[[39.73733,-105.02407],[39.73568,-105.03281],[39.73483,-105.03990],
 [39.73515,-105.05292],[39.69284,-104.97822],[39.65545,-105.00001]];
// A1-A12 are printed on the overview, network and individual site maps.
const potentialPins=[
 [89,39.75491,-105.00348],[67,39.74388,-104.99648],[69,39.74497,-104.99233],
 [70,39.74606,-104.99291],[71,39.74660,-104.99029],[72,39.74794,-104.99050],
 [73,39.74806,-104.98674],[130,39.64312,-104.87768],[125,39.62769,-104.90457],
 [124,39.61338,-104.89608],[2,39.60031,-104.88857],[119,39.56182,-104.87229]
];
function potentialMatches(groups){
 // Edits to a selected stop's meeting notes do not change an unused station.
 return groups.selected.length===railDefaults.length &&
  groups.selected.every((s,i)=>s.id===railDefaults[i].id) &&
  groups.alternatives.length===potentialPins.length &&
  groups.alternatives.every(({id,pin},i)=>{
   const [number,lat,lng]=potentialPins[i];
   return id==='rtd-'+number && pin && Math.abs(pin.lat-lat)<.0002 && Math.abs(pin.lng-lng)<.0002;
  });
}
const key=s=>String(s??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
export function guideMatches(stops,groups){
 return stops.length===6 && groups.selected.length===6 && groups.alternatives.length===12 &&
 stops.every((s,i)=>{
  const original=railDefaults[i],chosen=groups.selected[i],pin=chosen.pin;
  return s.id===original.id && s.id===chosen.id && pin &&
   Math.abs(pin.lat-stationPins[i][0])<.0002 && Math.abs(pin.lng-stationPins[i][1])<.0002 &&
   key(s.place)===key(original.place) && key(s.address)===key(original.address) &&
   (!key(s.note)||key(s.note)===key(original.note)) &&
   ![s.parkingPin,s.meetingPin,s.parking].some(v=>key(v));
 });
}

const shortDate=date=>{
 const {weekday,monthDay}=serviceDay(date);
 return weekday.slice(0,3)+', '+monthDay;
};
const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
export function assignmentsAt(report,atlas,id,day=''){
 const people=atlas.sites.find(s=>s.id===id)?.entries||[];
 if(!report?.plan){
  return people.filter(e=>!day||e.date===day).map(e=>({
   date:e.date||'',when:e.date?shortDate(e.date):e.when||'Day not set',
   names:clean(volunteerName(e)),volunteers:isVolunteer(e),delegates:null
  }));
 }
 const names=new Map(people.map(e=>[e.id,e.name]));
 return report.days.flatMap(d=>day&&d.date!==day?[]:d.rows.filter(r=>r.meetingPointId===id).map(r=>{
  const host=clean(volunteerName(r.congregation,names.get(r.congregationId)||'Host pending'));
  const helpers=(r.staffing?.helpers||[]).map(h=>clean(volunteerName(h,names.get(h.id)||'Partner pending'))+
   (h.pending?' (pending)':''));
  return {date:d.date,when:shortDate(d.date),status:assignmentStatus(report.plan,r),
   volunteers:isVolunteer(r.congregation)||(r.staffing?.helpers||[]).some(isVolunteer),names:[host,...helpers].join('  +  '),
   delegates:Number.isFinite(r.delegates)?r.delegates:null};
 })).sort((a,b)=>a.date.localeCompare(b.date));
}

const filenames={
 rail:'Denver_2027_Selected_Rail_Stations.pdf',
 'rail-all':'Denver_2027_All_18_Stations.pdf',
 'rail-alternatives':'Denver_2027_Potential_Stations.pdf',
 'rail-network':'Denver_2027_RTD_Rail_Network.pdf'
};
function span(dates){
 if(!dates.length)return 'STATION GUIDE';
 const first=dates[0],last=dates.at(-1);
 const start=serviceDay(first).monthDay;
 const end=first.slice(0,7)===last.slice(0,7)?Number(last.slice(-2)):serviceDay(last).monthDay;
 return (start+(first===last?'':'–'+end)+', '+last.slice(0,4)).toUpperCase();
}
const fullDay=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});

// Use the actual print artwork rather than re-scaling a screen map. All
// fields, including names, are filled in memory after the static file loads.
export async function fillGuide(lib,bytes,rows,{kind='rail',day='',proposal=false,manual=false}={}){
 const {PDFDocument,StandardFonts,rgb,PDFName}=lib;
 const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
 const pages=pdf.getPages(),cover=pages[0];
 if(pages.length!==(kind==='rail'?8:2)||rows.length!==6)throw Error('Station artwork mismatch');
 const plain=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const teal=rgb(0,109/255,98/255),navy=rgb(20/255,47/255,73/255),slate=rgb(66/255,92/255,114/255);
 const text=(page,value,x,y,font,size,color,width,right=false)=>{
  const valueWidth=font.widthOfTextAtSize(value,size);
  size=Math.min(size,size*width/Math.max(1,valueWidth));
  if(size<8)throw Error('Use flexible layout for long assignment labels');
  page.drawText(value,{x:x-(right?font.widthOfTextAtSize(value,size):0),y,size,font,color});
 };
 if(kind==='rail-all'){
  for(const [i,list] of rows.entries()){
   const labels=[...new Set(list.map(row=>row.date?serviceDay(row.date).monthDay:row.when))];
   if(labels.length)text(cover,labels.join(', '),1194,652.1-28.4*i,bold,9,teal,31,true);
  }
  text(cover,'Date',1194,680,bold,10.5,rgb(1,1,1),34,true);
 }else{
  const entries=rows.flat(),dates=[...new Set(entries.map(e=>e.date).filter(Boolean))].sort();
  const counts=new Set(entries.map(e=>e.delegates));
  const summary=counts.size===1 && entries[0].delegates!=null ? entries[0].delegates+' delegates per group':'From Union Station';
  const count=entries.length,tag=manual?'MANUAL ASSIGNMENTS':count+' MEETING'+(count===1?'':'S');
  const states=new Set(entries.map(e=>e.status).filter(Boolean));
  const state=states.size>1?'MIXED STATUS':states.size?[...states][0].toUpperCase():proposal?'PROPOSAL':'';
  text(cover,(state?state+'    /    ':'')+tag+'     /     '+span(day?[day]:dates),766,582,bold,9.6,teal,440,true);
  text(cover,manual?'Service days':'Service dates',469,485,bold,14.8,navy,145);
  text(cover,summary,766,486,plain,9.4,slate,145,true);
  text(cover,manual?'Manual map':'Current assignments',671,17,plain,8.9,slate,152,true);
  const codes=rows.flatMap((list,i)=>list.some(e=>e.volunteers)?['S'+(i+1)]:[]);
  if(codes.length)text(pages[1],'Volunteer-only support   /   '+codes.join(', '),368,31,bold,11,teal,445);
  const order=rows.map((list,i)=>({list,i,sort:list[0]?.date||'z'})).sort((a,b)=>a.sort.localeCompare(b.sort));
  const rule=y=>cover.drawLine({start:{x:469,y},end:{x:766,y},thickness:.65,color:rgb(212/255,223/255,229/255)});
  order.forEach(({list,i},index)=>{
   const y=465-index*47,station=railDefaults[i],code='S'+(i+1),page=pages[i+2];
   const label=[...new Set(list.map(e=>e.when))].join(' / ')||(day?'No meeting this day':'No meeting listed');
   rule(y);
   cover.drawRectangle({x:471,y:y-31.5,width:26,height:19,color:teal});
   text(cover,code,484-bold.widthOfTextAtSize(code,10)/2,y-25.5,bold,10,rgb(1,1,1),25);
   text(cover,stationNames[i]+(list.some(e=>e.volunteers)?' · Volunteer-only':''),507,y-17,bold,11,navy,145);
   text(cover,label,764,y-17,bold,9.55,teal,107,true);
   text(cover,station.place,507,y-33,plain,9.7,slate,138);
   text(cover,unionTrip(station.id).compact,764,y-33,bold,9.6,navy,112,true);
   const link=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[469,y-46,765,y],Border:[0,0,0],
    Dest:[page.ref,PDFName.of('Fit')]});
   cover.node.addAnnot(pdf.context.register(link));
   const stamp=list.length===1&&list[0].date?fullDay.format(new Date(list[0].date+'T12:00:00Z')):label;
   const status=list.length===1?list[0].status:'';
   text(page,[code,status?.toUpperCase(),stamp.toUpperCase()].filter(Boolean).join('     /     '),766,582,bold,9.6,teal,455,true);
   const desc=list.map(e=>(list.length>1?[e.when,e.status].filter(Boolean).join(' · ')+' · ':'')+e.names+
     (e.delegates==null?'':'     /     '+e.delegates+' delegate'+(e.delegates===1?'':'s'))).join('     |     ');
   text(page,desc||(day?'No meeting on '+shortDate(day):'No assignment in this view'),26,529,plain,11.2,slate,740);
  });
  rule(183);
 }
 return pdf.save({useObjectStreams:false});
}

export async function prepareGuide({kind,stops,groups,report,atlas,day,signal,closeups=true}){
 const potential=kind==='rail-alternatives';
 if(!(potential?potentialMatches(groups):guideMatches(stops,groups)))return null;
 const name=potential&&closeups?'Denver_2027_Potential_Station_Guide.pdf':filenames[kind];
 if(!name)return null;
 const rows=potential?[]:stops.map(s=>assignmentsAt(report,atlas,s.id,kind==='rail'?day:''));
 // Use the flexible key for volunteer assignments so the overview never clips their labels.
 if(kind!=='rail'&&groups.selected.some(s=>s.volunteers))return null;
 const fill=kind==='rail'||(kind==='rail-all'&&rows.some(r=>r.length));
 const file=kind==='rail'?'selected-template.pdf':name;
 const src=new URL('../rail-maps/'+file,import.meta.url);
 const fetchBytes=async()=>{
  const res=await fetch(src,{signal,referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('Guide unavailable');
  return new Uint8Array(await res.arrayBuffer());
 };
 const [bytes]=await Promise.all([fetchBytes(),fill?import('../load-tests/vendor/pdf-lib.min.js'):null]);
 if(signal.aborted)return null;
 const content=fill?await fillGuide(globalThis.PDFLib,bytes,rows,{kind,day,manual:atlas.manual,proposal:atlas.proposal}):bytes;
 return {name,content,hasMeetings:rows.some(r=>r.length)};
}
