import {areaMap,colors,railDetails} from './rail-closeups.mjs?v=volunteers-1218c';
import {railDefaults} from './rail-picks.mjs?v=field-service-1217c';
import {railPoints,railParking,mapSearch} from './rail-parking.mjs?v=field-service-1217c';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';
import {escapeText as esc} from './meeting-atlas.mjs?v=volunteers-1218c';

// The survey page stays fixed when the current plan renumbers its alternatives.
// Each pair of pins is the proposed meeting area followed by the parking approach.
const survey={
 'rtd-89':[3,39.75320,-104.99950,39.75147,-105.00170,
  'Use the 18th Street side of the plaza by the historic station. Confirm the gathering permit.',
  'Paid garage at 1515 Wynkoop St, Denver.'],
 'rtd-67':[4,39.74304,-104.99926,39.74339,-104.99694,
  'Meet by the Dancers sculpture on the Arts Complex lawn. Check event conflicts and the crossing.',
  'Paid Convention Center garage. Enter from northbound Speer Blvd after Stout St.'],
 'rtd-69':[5,39.74730,-104.99680,39.74390,-104.99160,
  'Use the 15th Street end near Arapahoe. Choose just one 16th Street stop for this block.',
  'Paid Denver Pavilions garage at 1532 Welton St.'],
 'rtd-70':[6,39.74730,-104.99680,39.74390,-104.99160,
  'Walk toward Arapahoe and use the 15th Street end. Choose just one 16th Street stop for this block.',
  'Paid Denver Pavilions garage at 1532 Welton St.'],
 'rtd-71':[7,39.74970,-104.99370,39.74742,-104.99151,
  'Follow 18th Street to Arapahoe. Choose just one 18th Street stop for this block.',
  'Paid lot at 1735 Stout St, Denver.'],
 'rtd-72':[8,39.74970,-104.99370,39.74742,-104.99151,
  'Meet between 17th and 18th, clear of the dog park and courts. Use just one 18th Street stop.',
  'Paid lot at 1735 Stout St, Denver.'],
 'rtd-73':[9,39.74800,-104.98240,39.74909,-104.98587,
  'Scout the route to the fountain first. Confirm construction access and greeter positions.',
  'Paid garage at 2099 Welton St, Denver.'],
 'rtd-130':[10,39.63657,-104.87782,39.636183,-104.877183,
  'Use the north lawn near the picnic area off E Union Avenue. Keep sports fields and bike paths clear.',
  'Village Greens north lot. Use signed park spaces and avoid school spaces.',true],
 'rtd-125':[11,39.64119,-104.89408,39.63959,-104.89509,
  'Arrange pickup near Gate A, clear of the bus bay. The uncovered site is on the east side of the park.',
  'Rosamond Park lot on E Quincy Ave. Check construction and restrictions.',true],
 'rtd-124':[12,39.61228,-104.90693,39.61248,-104.90563,
  'Use the main entrance on S Quebec Street. Confirm the Center Pavilion reservation.',
  'Westlands Park visitor lot off S Quebec St. Use only during the park visit.',true],
 'rtd-2':[13,39.60180,-104.89410,39.60048,-104.89234,
  'Use the north entrance near the box office. Confirm the private rental before gathering.',
  "Fiddler's Green box office lot east of Marjorie Park. Check event restrictions."],
 'rtd-119':[14,39.55210,-104.88980,39.55260,-104.89153,
  'Arrange pickup on the station side of the bridge. Meet on the lawn by the park pavilion.',
  'Check signed street spaces along Mercury Dr. The pin marks the approach. Carpool if needed.',true]
};

function scoutingSite({id,pin}){
 const index=railDefaults.findIndex(s=>s.id===id);
 if(index!==-1){
  const spot=railDefaults[index],station={...pin,id,kind:'rail'};
  const points=railPoints(spot,station),lot=railParking(spot,station);
  return {file:'Selected_Rail_Stations',page:index+3,points,
   parking:[lot.label,lot.warning,points.parkingNote].filter(Boolean).join(' ')};
 }
 const [page,lat,lng,pLat,pLng,meetingNote,parking,drive]=survey[id];
 return {file:'Potential_Station_Guide',page,parking,drive,
  points:{meeting:{lat,lng},parking:{lat:pLat,lng:pLng},meetingNote}};
}
const coords=p=>p.lat+','+p.lng;
const link=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
const block=(code,title,main,note='')=>`<div class="stop-detail" style="--pin:${colors[code]}">
 <h2><span>${code}</span>${title}</h2><strong>${main}</strong>${note?'<p>'+esc(note)+'</p>':''}</div>`;

export function potentialDetails(groups){
 const items=groups.alternatives.map(row=>({...row,...scoutingSite(row),from:row.pin}));
 return railDetails({items}).map(sheet=>{
  const {id,name,code,from,points,stationUrl,meetingUrl,place,parking,drive,file,page}=sheet.entry;
  const guide=new URL('../rail-maps/Denver_2027_'+file+'.pdf#page='+page,import.meta.url);
  const where=p=>mapSearch(coords(p));
  const route=from&&points.meeting?'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(coords(from))+
   '&destination='+encodeURIComponent(coords(points.meeting))+'&travelmode='+(drive?'driving':'walking'):'';
  return `<section class="atlas-sheet rail-potential">
   <div class="map-kicker">Denver 2027 · Potential rail stations · Site for review</div>
   <h1>${esc(code)} · ${esc(name)}</h1>
   <div class="union-trip"><b>From Union Station · weekday morning estimate</b> &nbsp; ${esc(unionTrip(id)?.detail||'Check RTD service.')}</div>
   <div class="close-layout"><div>${areaMap(sheet)}</div><div>
    ${block('S','Light rail station',link(stationUrl,name),from?.address)}
    ${block('M','Suggested meeting location',link(points.meeting?where(points.meeting):meetingUrl,place),points.meetingNote)}
    ${block('P','Suggested parking',points.parking?link(where(points.parking),parking):esc(parking))}
    ${route?'<p>'+link(route,(drive?'Drive':'Walk')+' from station to meeting')+'</p>':''}
    ${link(guide,'Open detailed street map')}
   </div></div>
   <div class="atlas-foot">Pins are approximate. Confirm group permission, accessible routes, parking restrictions and RTD service before use.</div>
  </section>`;
 });
}

export const potentialStyles=`
.rail-potential .map-kicker{color:#984208;font-weight:700}
.rail-potential .close-layout{grid-template-columns:49% minmax(0,1fr)}
.rail-potential a{color:#164f82}
@media screen and (max-width:780px){.rail-potential .close-layout{grid-template-columns:1fr}}
@media print{
 .rail-potential h1{font-size:22pt}
 .rail-potential .close-layout svg{max-width:8.2in;margin:auto}
 .rail-potential .close-layout,.rail-potential .union-trip,.rail-potential .stop-detail{font-size:14pt}
 .rail-potential .stop-detail{padding:14pt 0}
 .rail-potential .stop-detail h2{font-size:16pt}
 .rail-potential .atlas-foot,.rail-potential .map-kicker{font-size:11pt}
}`;
