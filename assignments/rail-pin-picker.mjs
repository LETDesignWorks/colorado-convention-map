import {colors} from './rail-closeups.mjs?v=volunteers-1218c';
import {railPoints} from './rail-parking.mjs?v=field-service-1217c';
import {validParkingPoint} from './parking-model.mjs';

export function placeRailPins(form,locations){
 const doc=form.ownerDocument,L=doc.defaultView.L;
 const field=key=>form.querySelector('[data-pick="'+key+'"]');
 const spot=Object.fromEntries([...form.querySelectorAll('[data-pick]')].map(el=>[el.dataset.pick,el.value]));
 const station=locations.find(p=>p.id===spot.id);
 if(!L||!validParkingPoint(station))throw Error('Wait for the station map to load.');
 const defaults=railPoints({...spot,meetingPin:'',parkingPin:''},station);
 const points=railPoints(spot,station);
 const dialog=doc.createElement('dialog');
 dialog.className='meeting-print';
 dialog.style.cssText='width:780px;height:min(800px,92dvh);padding:16px;gap:9px';
 dialog.setAttribute('aria-label','Place map pins');
 dialog.innerHTML=`<h2></h2><p>Choose a pin, then click the map. The blue S marks the rail station.</p>
 <div><label><input type="radio" name="place" value="meeting" checked> M · Field service meeting</label>
 <label><input type="radio" name="place" value="parking"> P · Parking</label></div>
 <div data-map style="flex:1;min-height:245px"></div><p data-hint role="status"></p>
 <div><button type="button" data-reset class="text-button">Restore suggested pins</button>
 <button type="button" data-cancel class="btn outline">Cancel</button>
 <button type="button" data-apply class="btn primary">Use pins</button></div>`;
 const find=s=>dialog.querySelector(s);
 find('h2').textContent=station.name;
 doc.body.append(dialog);dialog.showModal();
 const map=L.map(find('[data-map]'),{scrollWheelZoom:true});
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
 const markers=L.layerGroup().addTo(map);
 const changes={};
 function draw(fit=false){
  markers.clearLayers();
  const coords=[];
  for(const [code,point] of [['S',station],['M',points.meeting],['P',points.parking]]){
   if(!point)continue;
   const at=[point.lat,point.lng];coords.push(at);
   L.marker(at,{interactive:false,icon:L.divIcon({className:'',iconSize:[28,28],html:'<b style="display:grid;place-items:center;height:28px;border-radius:50%;border:2px solid white;color:white;background:'+colors[code]+'">'+code+'</b>'})}).addTo(markers);
  }
  if(fit)map.fitBounds(coords,{maxZoom:17,padding:[36,36]});
  find('[data-hint]').textContent=[points.meeting?'Meeting pin set':'Meeting pin needed',points.parking?'Parking pin set':'Parking pin needed'].join(' · ');
 }
 map.on('click',e=>{
  const key=find('input:checked').value;
  points[key]=e.latlng;changes[key+'Pin']=e.latlng.lat.toFixed(6)+','+e.latlng.lng.toFixed(6);
  if(key==='meeting'&&!points.parking)find('[value="parking"]').checked=true;
  draw();
 });
 find('[data-reset]').onclick=()=>{Object.assign(points,defaults);changes.meetingPin='';changes.parkingPin='';draw(true);};
 find('[data-cancel]').onclick=()=>dialog.close();
 find('[data-apply]').onclick=()=>{
  for(const [k,v] of Object.entries(changes))field(k).value=v;
  form.querySelector('[role="status"]').textContent='Choose Update spot to save these pins with the plan.';
  dialog.close();
 };
 dialog.addEventListener('close',()=>{map.remove();dialog.remove();},{once:true});
 draw(true);
}
