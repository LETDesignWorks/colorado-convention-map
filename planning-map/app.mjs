import {isVolunteer, volunteerName} from '../assignments/volunteer-only.mjs?v=volunteers-1218c';
import {tagMeetingIcon} from '../assets/meeting-suitability-model.mjs';
import {railMeetingPoints} from '../assets/rail-meeting-points.mjs';
import {landmarkIcon,sizeLandmarksForZoom} from '../assets/landmark-markers.mjs?v=landmark-size-20261115-1';
import {catalog,escapeHtml as esc,icon,mapBase,railLayers,HOTELS,ACTIVITY_POINTS,DTC_BOUNDARY,CENTERS} from '../assets/planning-common.mjs?v=suitability-20261115-1';
import {loadRail} from '../assets/rail-network.mjs';
import {CONGREGATIONS} from '../assignments/congregations-data.mjs';
import {HOME_POINTS} from '../assignments/home-points.mjs';
import {homeFor,groupHomes,validPoint} from '../assignments/location-model.mjs';
import {MODES} from '../travel-routes/model.mjs';
import {PRIVATE_LAYERS,permittedTypes,savedRoute,territoryShapes} from './model.mjs';
// Keep reference pins and controls available even if the shared service is offline.
let canView = () => false;
const $=id=>document.getElementById(id),map=mapBase('map'),layers=new Map(),records=new Map(),statusByLayer=new Map();
sizeLandmarksForZoom(map);
const definitions=[
 ['landmarks','Convention Center / DTC landmarks','#174c77',true],
 ['meetings','Meeting locations / bus status','#bd7825',true],
 ['congregations','Congregations · assigned ✓','#b42391',true],
 ['connections','Congregation assignments','#19834a',false],
 ['hotels','Hotels','#245bab',true],['activities','Activities / gatherings','#bd4d3e',true],
 ['stations','All rail stations','#654990',true],['railLines','Rail lines','#654990',false],
 ['railPreferences','Saved rail connections','#7354a3',false],
 ['smpw','SMPW locations','#007e78',false],
 ['territories','Saved territory boundaries','#9256aa',false],
 ['travel','Saved Travel / Field Service routes','#087f8c',false],
 ['activitiesRoutes','Delegate activity routes','#b97b23',false],
 ['multistop','Activity Planning routes','#ab4a45',false],
 ['dtc','DTC planning area','#526c7e',false]
];
let prefs={};try{
 const saved=JSON.parse(localStorage.getItem('denver2027.full-map.layers')||'{}');
 if (saved && typeof saved === 'object' && !Array.isArray(saved)) prefs=saved;
}catch{}
for(const [id,,,on] of definitions){const layer=L.featureGroup();layers.set(id,layer);if(prefs[id]??on)layer.addTo(map);}
if (window.matchMedia('(max-width: 760px)').matches) document.querySelector('.map-layer-panel').open = false;
let congregationResults = [];
let halls=[],locations=catalog(),rail=null,unsubs=[],accessRevision=0;
function message(text){$('mapStatus').textContent=text;}
// A requested overview follows late data until the user navigates the map.
let followOverview = false;
let fitting = false;
map.on('movestart zoomstart', () => { if (!fitting) followOverview = false; });

function fitVisible(onlyIfOutside = false) {
 const bounds = L.latLngBounds([]);
 for (const layer of layers.values()) {
  if (!map.hasLayer(layer)) continue;
  const extent = layer.getBounds();
  if (extent.isValid()) bounds.extend(extent);
 }
 if (!bounds.isValid() || (onlyIfOutside && map.getBounds().contains(bounds))) return;
 fitting = true;
 try {
  map.fitBounds(bounds, {padding:[38,38], maxZoom:15, animate:false});
 } finally { fitting = false; }
}

function updateLayerCount() {
 let enabled = 0, populated = 0, pins = 0, waiting = 0, restricted = 0;
 for (const [id, layer] of layers) {
  if (!map.hasLayer(layer)) continue;
  enabled++;
  const items = layer.getLayers();
  if (items.length) populated++;
  pins += items.filter(item => typeof item.getLatLng === 'function').length;
  const status = statusByLayer.get(id);
  if (status === 'Loading…') waiting++;
  if (status === 'Sign in / access') restricted++;
 }
 $('layerCount').textContent = enabled ? enabled + ' on' : 'All layers hidden';
 const parts = [];
 if (!enabled) parts.push('All layers are hidden.');
 else if (!populated) parts.push('No map items in the selected layers.');
 else {
  parts.push(populated + ' of ' + enabled + ' selected layers with data');
  if (pins) parts.push(pins + (pins === 1 ? ' pin' : ' pins'));
 }
 if ($('meeting').value && map.hasLayer(layers.get('congregations')) && !layers.get('congregations').getLayers().length) {
  parts.push('No congregation pins match this meeting location');
 }
 if (waiting) parts.push(waiting + ' loading');
 if (restricted) parts.push(restricted + (restricted === 1 ? ' needs access' : ' need access'));
 $('layerSummary').textContent = parts.join(' · ');
 $('restoreLayers').hidden = populated > 0;
 $('pinReview').hidden = !map.hasLayer(layers.get('congregations')) || !$('pinReview').textContent;
 if (followOverview) fitVisible(true);
}
function controls(){
 updateLayerCount();
 $('layers').innerHTML=definitions.map(([id,label,color])=>'<label><input type="checkbox" data-layer="'+id+'" '+(map.hasLayer(layers.get(id))?'checked':'')+'><span><i class="layer-dot" style="background:'+color+'"></i>'+esc(label)+'</span><small>'+esc(statusByLayer.get(id)||layers.get(id).getLayers().length)+'</small></label>').join('');
}
$('layers').onchange=e=>{const id=e.target.dataset.layer;if(!id)return;followOverview=false;const layer=layers.get(id);if(e.target.checked)layer.addTo(map);else map.removeLayer(layer);prefs[id]=e.target.checked;updateLayerCount();try{localStorage.setItem('denver2027.full-map.layers',JSON.stringify(prefs));}catch{}};
function pointMarker(p,layer,symbol,color,text=''){if(!validPoint(p.lat,p.lng))return;return L.marker([Number(p.lat),Number(p.lng)],{icon:tagMeetingIcon(landmarkIcon(p,{step:symbol,fallback:icon(symbol,color)}),p)}).addTo(layers.get(layer)).bindPopup('<b>'+esc(p.name||'Location')+'</b><br>'+esc(p.address||'')+text);}
function link(path,label){return '<br><a href="'+new URL('../'+path,import.meta.url).href+'">'+label+'</a>';}
// A wrong-hemisphere US pin can shrink the entire overview to a world map.
// Leave the original record available for review. Never infer a new address.
function reviewHome(congregation, home) {
 const p = home.point;
 if (p && congregation.sourceName?.includes('(USA)') && (p.lng >= 0 || p.lat <= 0)) {
  return {...home, point:null, wrongHemisphere:true};
 }
 return home;
}
function renderPublic(){
 for(const id of ['landmarks','meetings','congregations','connections','hotels','activities','railPreferences','smpw','dtc'])layers.get(id).clearLayers();
 locations=catalog(halls);const meetingPlaces=locations.filter(p=>p.group==='Field service / meeting places'),meetings=[...meetingPlaces,...railMeetingPoints(rail)];
 const filter=$('meeting').value;
 $('meeting').innerHTML='<option value="">All meeting locations</option>'+meetings.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===filter?' selected':'')+'>'+esc(p.name)+'</option>').join('');
 const assignments=new Map(halls.filter(p=>p.recordType==='congregation-assignment').map(p=>[String(p.congregationId),p]));
 const volunteers=new Map();
 for(const c of CONGREGATIONS.filter(isVolunteer)){
  const id=String(assignments.get(c.id)?.meetingPointId||'');
  if(!id)continue;
  if(!volunteers.has(id))volunteers.set(id,[]);
  volunteers.get(id).push(c.name);
 }
 const volunteerInfo=p=>{
  const names=volunteers.get(String(p.id));
  return names?'<br><b>Volunteer-only</b> · '+esc(names.join(', ')):'';
 };
 const statuses={'approved':'#0e9453','conditional':'#c39620','not-suitable':'#bc3530','inspection-scheduled':'#2866a0','not-reviewed':'#667085'};
 for(const p of meetingPlaces)pointMarker(p,'meetings',String(p.number||p.markerLabel||'M'),statuses[p.busStatus]||'#667085',volunteerInfo(p)+'<br>Bus: '+esc(p.busStatus||'not reviewed')+link('bus-access/#location-'+encodeURIComponent(p.id),'Review location')+link('travel-routes/?destination='+encodeURIComponent(p.id),'Plan travel here'));
 for(const p of HOTELS)pointMarker(p,'hotels','▣','#245bab',link('travel-routes/?origin='+encodeURIComponent(p.id),'Plan from this hotel'));
 for(const p of ACTIVITY_POINTS)pointMarker(p,'activities','★','#bd4d3e',link('travel-routes/?destination='+encodeURIComponent(p.id),'Plan travel here'));
 for(const p of CENTERS)pointMarker(p,'landmarks','','#174c77',link('travel-routes/?destination='+encodeURIComponent(p.id),'Plan travel here'));
 const profiles=new Map(halls.filter(p=>p.recordType==='congregation-address').map(p=>[String(p.congregationId),p]));
 const selected=CONGREGATIONS.filter(c=>(!filter||String(assignments.get(c.id)?.meetingPointId)===filter));
 const knownPoints = [...locations,...HOME_POINTS];
 const homes = new Map(CONGREGATIONS.map(c => [c.id,reviewHome(c, homeFor(c,profiles.get(c.id),knownPoints))]));
 const resolve = c => homes.get(c.id);
 const needsReview = selected.filter(c => resolve(c).wrongHemisphere);
 const review = $('pinReview');
 review.innerHTML = needsReview.map(c =>
  '<a href="assignments/?find=' + encodeURIComponent(c.name) + '#directory">' + esc(volunteerName(c)) + ' pin omitted · Review coordinates</a>'
 ).join('<br>');
 congregationResults = CONGREGATIONS.map(c => {
  const home = resolve(c);
  return {...home.point, name:c.name, address:home.address, group:isVolunteer(c)?'Volunteer-only congregation':'Congregation', congregationId:c.id, wrongHemisphere:home.wrongHemisphere};
 });
 if ($('search').value) searchLocations();
 let missing=0;for(const c of selected)if(!resolve(c).point)missing++;
 for(const home of groupHomes(selected,resolve)){
  const assigned=home.congregations.filter(c=>assignments.has(c.id)),color=assigned.length?'#b42391':'#7c3aed';
  const pin=icon(assigned.some(isVolunteer)?'V':'⌂',color,'congregation-pin');
  if(assigned.length)pin.options.html+='<b class="assigned-tick">✓'+(home.congregations.length>1?assigned.length+'/'+home.congregations.length:'')+'</b>';
  L.marker([home.lat,home.lng],{icon:pin}).addTo(layers.get('congregations')).bindPopup('<b>'+esc(home.address)+'</b><ul>'+home.congregations.map(c=>'<li>'+esc(volunteerName(c))+(assignments.has(c.id)?' <b>✓ Assigned</b> → '+esc(assignments.get(c.id).meetingPointName||'Meeting point'):' · Unassigned')+'</li>').join('')+'</ul>'+link('assignments/','View / edit assignments'));
  for(const c of assigned){const assignment=assignments.get(c.id),destination=meetings.find(p=>p.id===String(assignment.meetingPointId));if(destination&&validPoint(destination.lat,destination.lng))L.polyline([[home.lat,home.lng],[destination.lat,destination.lng]],{color:'#19834a',weight:2,opacity:.65}).addTo(layers.get('connections')).bindPopup(esc(volunteerName(c))+' → '+esc(destination.name)+'<br>Assignment connection, not a driving route');}
 }
 $('homeStatus').innerHTML=filter&&!selected.length?'No congregations assigned here. Choose Show all to clear this filter.':missing?missing+' congregation'+(missing===1?'':'s')+' need an address or map pin. '+link('assignments/','Add missing addresses'):'All congregations in this view have map pins.';
 for(const p of halls.filter(p=>p.recordType==='smpw-location'))pointMarker(p,'smpw','▤','#007e78',link('smpw/','Open SMPW'));
 for(const pref of halls.filter(p=>p.recordType==='south-dtc-rail-connection')){
  const a=HOTELS.find(p=>p.id===pref.hotelId),b=meetings.find(p=>p.id===String(pref.meetingPointId));
  const s=rail?.stations.find(p=>p.name.toLowerCase().replace(/station/g,'').trim()===String(pref.originStationName||'').toLowerCase().replace(/station/g,'').trim());
  const t=rail?.stations.find(p=>p.name.toLowerCase().replace(/station/g,'').trim()===String(pref.destinationStationName||'').toLowerCase().replace(/station/g,'').trim());
  const points=[a,s,t,b].filter(p=>p&&validPoint(p.lat,p.lng));if(points.length>1)L.polyline(points.map(p=>[p.lat,p.lng]),{color:'#7354a3',weight:3,dashArray:'6,7'}).addTo(layers.get('railPreferences')).bindPopup(esc(pref.hotelName)+' → '+esc(pref.meetingPointName)+'<br>Saved preference connection; open Travel Routes for timetable and walking directions.'+link('south-dtc-rail/','Open rail preference'));
 }
 if(DTC_BOUNDARY?.length)L.polygon(DTC_BOUNDARY,{color:'#526c7e',fillOpacity:.08,weight:2}).addTo(layers.get('dtc')).bindPopup('DTC planning reference area');
 renderPrivate();
}
function renderPrivate(){
 for(const id of Object.keys(PRIVATE_LAYERS))layers.get(id).clearLayers();
 for(const {layer,type} of permittedTypes(canView)){
  for(const record of records.get(type)||[]){
   if(record.deletedAt)continue;
   if(layer==='territories'){
    for(const shape of territoryShapes(record)){try{L.geoJSON(shape.geometry,{style:{color:'#9256aa',fillOpacity:.12,weight:2}}).addTo(layers.get(layer)).bindPopup('<b>'+esc(shape.name)+'</b>'+link('territories/?hall='+encodeURIComponent(record.hallId||''),'Open territory plan'));}catch{}}
   }else{
    const r=savedRoute(record),popup='<b>'+esc(r.name||'Saved route')+'</b>'+link(r.source+'/','Open planner');
    const points=r.points.filter(p=>validPoint(p.lat,p.lng));
    let hasPath=false;
    for(const leg of r.legs)for(const s of leg.segments||[]){if(!s.points?.length)continue;hasPath=true;const mode=MODES[s.mode]||MODES.bus;
     L.polyline(s.points,{color:s.color||mode.color,weight:4,opacity:.65,dashArray:s.estimated?'5,7':null}).addTo(layers.get(layer)).bindPopup(popup);
     const middle=s.points[Math.floor(s.points.length/2)];L.marker(middle,{icon:icon(mode.icon,mode.color,'transport-icon')}).addTo(layers.get(layer)).bindPopup(popup);
    }
    if(!hasPath&&points.length>1)L.polyline(points.map(p=>[p.lat,p.lng]),{color:'#087f8c',weight:3,dashArray:'5,8'}).addTo(layers.get(layer)).bindPopup(popup+'<br>Saved stop connection; recalculate in Travel Routes for the road path.');
    points.forEach((p,i)=>{const mode=MODES[p.mode]||MODES[r.legs[i]?.mode]||MODES[r.legs.at(-1)?.mode]||MODES.bus;pointMarker(p,layer,mode.icon,mode.color,popup);});
    for(const p of points.filter(p=>p.id==='encouraging-gathering'))pointMarker(p,'activities','★','#bd4d3e',popup);
   }
  }
 }
 controls();
}
$('meeting').onchange = () => {
 followOverview = false;
 renderPublic();
};
function revealMap() {
 const panel = document.querySelector('.map-layer-panel');
 if (window.matchMedia('(max-width: 760px)').matches && panel.open) {
  if (panel.contains(document.activeElement)) panel.querySelector('summary').focus({preventScroll:true});
  panel.open = false;
 }
 map.invalidateSize({animate:false});
 const card = document.querySelector('.map-card');
 const rect = $('map').getBoundingClientRect();
 if (rect.top < 0 || rect.bottom > window.innerHeight) card.scrollIntoView({block:'start'});
}
function overview() {
 map.closePopup();
 revealMap();
 followOverview = true;
 fitVisible();
}
$('fitVisible').onclick = overview;
$('denverView').onclick = () => {
 followOverview = false;
 map.closePopup();
 revealMap();
 map.setView([39.72,-104.99],10,{animate:false});
};
function setLayers(enabled) {
 followOverview = false;
 const clearFilter = enabled !== false && Boolean($('meeting').value);
 if (enabled !== false) {
  $('meeting').value = '';
  $('search').value = '';
  searchLocations();
 }
 map.closePopup();
 for (const [id,,,initial] of definitions) {
  const layer = layers.get(id);
  prefs[id] = enabled ?? initial;
  if (prefs[id]) layer.addTo(map);
  else map.removeLayer(layer);
 }
 try { localStorage.setItem('denver2027.full-map.layers',JSON.stringify(prefs)); } catch {}
 // Rebuild filtered source groups before measuring the visible bounds.
 if (clearFilter) renderPublic();
 else controls();
 if (enabled !== false) overview();
}
$('showAll').onclick = $('restoreLayers').onclick = () => setLayers(true);
$('hideAll').onclick = () => setLayers(false);
$('resetLayers').onclick = () => setLayers(null);
$('printMap').onclick=()=>window.print();
function searchLocations() {
 const query = $('search').value.trim().toLowerCase();
 const list = $('searchResults');
 list.replaceChildren();
 $('searchFeedback').textContent = query.length === 1 ? 'Type at least two characters.' : '';
 if (query.length < 2) return;
 const candidates = [...congregationResults, ...locations, ...(rail?.stations || [])];
 const matches = candidates.filter(p => (p.congregationId || validPoint(p.lat,p.lng)) &&
   [p.name,p.address].some(value => String(value || '').toLowerCase().includes(query)));
 matches.sort((a,b) => Number(String(b.name || '').toLowerCase().startsWith(query)) - Number(String(a.name || '').toLowerCase().startsWith(query)));
 $('searchFeedback').textContent = !matches.length ? 'No matches. Try part of a name or street.' :
   matches.length > 12 ? 'Showing the first 12 of ' + matches.length + ' matches.' :
   matches.length + (matches.length === 1 ? ' match' : ' matches');
 for (const p of matches.slice(0,12)) {
  const mapped = validPoint(p.lat,p.lng);
  const item = document.createElement(mapped ? 'button' : 'a');
  item.className = 'secondary';
  item.textContent = p.name || p.address || 'Location';
  const detail = document.createElement('small');
  detail.textContent = mapped ? [p.group || 'Rail station',p.address].filter(Boolean).join(' · ') : p.wrongHemisphere ? 'Pin outside the expected region · Review coordinates' : 'No map pin · Open congregation directory';
  item.append(detail);
  const directory = 'assignments/?find=' + encodeURIComponent(p.name) + '#directory';
  if (!mapped) item.href = new URL('../' + directory,import.meta.url).href;
  else item.onclick = () => {
   followOverview = false;
   map.setView([p.lat,p.lng],15);
   const popup = '<b>' + esc(p.name || 'Location') + '</b><br>' + esc(p.address || '') +
     (p.congregationId ? link(directory,'Open in Congregation Assignments') : '');
   L.popup().setLatLng([p.lat,p.lng]).setContent(popup).openOn(map);
   if (window.matchMedia('(max-width: 760px)').matches) $('map').scrollIntoView({block:'center'});
  };
  list.append(item);
 }
}
$('search').oninput = searchLocations;
$('search').onkeydown = event => {
 if (event.key === 'Enter' && !event.isComposing) $('searchResults').firstElementChild?.click();
};
for (const id of [...Object.keys(PRIVATE_LAYERS),'stations','railLines']) statusByLayer.set(id,'Loading…');
renderPublic();
loadRail().then(data=>{rail=data;const rendered=railLayers(data,map,{stations:false,lines:false});
 for(const [target,source] of [['stations','stations'],['railLines','lines']]){layers.get(target).clearLayers();rendered[source].eachLayer(l=>layers.get(target).addLayer(l));}
 statusByLayer.delete('stations');statusByLayer.delete('railLines');
 $('railReference').textContent=data.stations.length+' RTD stations · reference '+data.generatedAt.slice(0,10)+'. Rail lines show the published alignment; check current service before travel.';renderPublic();
}).catch(()=>{$('railReference').textContent='Rail reference did not load. Refresh the page to retry.';statusByLayer.set('stations','Unavailable');statusByLayer.set('railLines','Unavailable');controls();});

import('../assets/planning-cloud.mjs').then(cloud => {
 const {auth,observeSiteAccess,watchHalls,watchRecords} = cloud;
 canView = cloud.canView;
 watchHalls(list=>{halls=list;renderPublic();message('Shared meeting places, assignments and location updates are loaded. Toggle layers to build your view.');},()=>message('Shared location updates could not load. Showing reference locations; assignments may be unavailable.'));
 observeSiteAccess(auth,()=>{
  const token=++accessRevision;unsubs.forEach(f=>f());unsubs=[];records.clear();
  for(const [id,v]of Object.entries(PRIVATE_LAYERS))statusByLayer.set(id,canView(v.section)?'Loading…':'Sign in / access');
  renderPublic();const types=permittedTypes(canView);
  $('privateStatus').textContent=types.length?'Your permitted saved planning layers are available below.':'Sign in to show saved travel, activity and territory plans.';
  for(const {layer,type}of types)unsubs.push(watchRecords(type,list=>{if(token!==accessRevision)return;records.set(type,list);statusByLayer.delete(layer);renderPublic();},()=>{if(token!==accessRevision)return;records.delete(type);statusByLayer.set(layer,'Unavailable');renderPublic();}));
 });
}).catch(error => {
 console.warn('Shared planning layers unavailable',error);
 for (const id of Object.keys(PRIVATE_LAYERS)) statusByLayer.set(id,'Unavailable');
 $('privateStatus').textContent='Saved plans could not load. Reload the page to retry.';
 message('Showing reference locations only. Shared updates are unavailable.');
 controls();
});
