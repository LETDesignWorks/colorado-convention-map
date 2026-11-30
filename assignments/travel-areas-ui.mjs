import {AREA_MINUTES,AREA_ORIGINS,fetchTravelArea} from './travel-areas-model.mjs';
import {createRoutingKeyStore} from '../travel-routes/key-store.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountTravelAreas(root,{map,L=globalThis.L,request=fetchTravelArea,storage}={}){
 let device,session;try{device=storage||localStorage;session=sessionStorage;}catch{}
 const keys=createRoutingKeyStore({device,session}),saved=keys.read(),layers=new Map();let revision=0,controller=null;
 root.innerHTML=`<details><summary><strong>30 / 45 / 60 minute travel areas</strong></summary><p>Car-driving areas outward from each location. These follow roads, not circular distance radii. They are planning estimates; reverse-direction trips can differ.</p><div class="area-origins">${AREA_ORIGINS.map(o=>`<label><input type="checkbox" data-area-origin="${o.id}" ${o.id==='ccc'?'checked':''}><strong style="color:${o.color}">${o.name}</strong><small>${esc(o.address)}</small></label>`).join('')}</div><div class="button-row">${AREA_MINUTES.map(m=>`<label><input type="checkbox" data-area-minutes="${m}" checked> ${m} min</label>`).join('')}</div><p>Each location has its own color: solid = 30 min, dashed = 45 min, dotted = 60 min.</p><label>Departure timing<select data-area-timing><option value="baseline">Traffic off</option><option value="timed">Specific departure date and time</option></select></label><label data-area-time-label hidden>Departure in Denver time<input data-area-time type="datetime-local"></label><details><summary>TomTom routing key</summary><label>Key<input type="password" data-area-key autocomplete="off" value="${esc(saved.key)}"></label><label><input data-area-remember type="checkbox" ${saved.remember?'checked':''}> Remember on this device</label><p>The key is shared with Travel Routes on this browser. Your key needs TomTom Reachable Range access.</p></details><div class="button-row"><button type="button" class="btn primary" data-area-build>Calculate / refresh areas</button><button type="button" class="btn outline" data-area-hide>Hide all</button><button type="button" class="btn outline" data-area-fit>Fit shown areas</button></div><p data-area-status role="status"></p></details>`;
 const $=s=>root.querySelector(s),checked=selector=>[...root.querySelectorAll(selector+':checked')];
 function draw(){for(const [id,layer]of layers){const [origin,minutes]=id.split('|'),visible=$(`[data-area-origin="${origin}"]`).checked&&$(`[data-area-minutes="${minutes}"]`).checked;if(visible){if(!map.hasLayer(layer))layer.addTo(map);}else map.removeLayer(layer);}}
 function invalidate(){revision++;controller?.abort();for(const layer of layers.values())map.removeLayer(layer);layers.clear();$('[data-area-status]').textContent='Settings changed. Calculate areas again.';}
 root.addEventListener('change',e=>{if(e.target.matches('[data-area-origin],[data-area-minutes]')){draw();return;}if(e.target.matches('[data-area-timing]'))$('[data-area-time-label]').hidden=e.target.value!=='timed';invalidate();});
 root.addEventListener('input',e=>{if(e.target.matches('[data-area-key],[data-area-time]'))invalidate();});
 $('[data-area-hide]').onclick=()=>{root.querySelectorAll('[data-area-origin]').forEach(e=>e.checked=false);draw();};
 $('[data-area-fit]').onclick=()=>{const visible=[...layers.values()].filter(l=>map.hasLayer(l));if(visible.length)map.fitBounds(L.featureGroup(visible).getBounds(),{padding:[30,30]});};
 $('[data-area-build]').onclick=async()=>{
  invalidate();const token=revision,key=$('[data-area-key]').value.trim(),time=$('[data-area-timing]').value==='timed'?$('[data-area-time]').value:'';
  const origins=checked('[data-area-origin]').map(e=>AREA_ORIGINS.find(o=>o.id===e.dataset.areaOrigin)),minutes=checked('[data-area-minutes]').map(e=>Number(e.dataset.areaMinutes)).sort((a,b)=>b-a);
  if(!origins.length||!minutes.length){$('[data-area-status]').textContent='Select at least one location and time band.';return;}
  if(!key||$('[data-area-timing]').value==='timed'&&!time){$('[data-area-status]').textContent=!key?'Enter your TomTom key to calculate road-based areas.':'Enter a departure date and time.';return;}
  keys.save(key,$('[data-area-remember]').checked);controller=new AbortController();const signal=controller.signal;let done=0;const errors=[];
  for(const origin of origins)for(const min of minutes){if(token!==revision)return;$('[data-area-status]').textContent=`Calculating ${origin.name}: ${min} minutes (${done+1}/${origins.length*minutes.length})…`;
   try{const points=await request(origin,min,{key,time,signal:AbortSignal.any([signal,AbortSignal.timeout(25000)])});if(token!==revision)return;
    const layer=L.featureGroup();L.polygon(points,{color:origin.color,weight:min===30?3:2,dashArray:min===45?'9 6':min===60?'2 7':null,fillOpacity:.045,interactive:true}).bindTooltip(esc(`${origin.name} · up to ${min} min · ${time||'traffic off'}`)).addTo(layer);L.circleMarker([origin.lat,origin.lng],{radius:5,color:origin.color,fillOpacity:1}).bindTooltip(esc(origin.name)).addTo(layer);layers.set(origin.id+'|'+min,layer);draw();
   }catch(e){if(token!==revision)return;errors.push(origin.name+' '+min+' min: '+(e.name==='TimeoutError'?'Request timed out.':e.message));}done++;
  }
  $('[data-area-status]').textContent=`${layers.size} of ${done} areas calculated. Toggle locations or time bands to show/hide them. ${time?'Traffic estimate departing '+time.replace('T',' ')+' Denver time.':'Traffic off; no live congestion estimate.'} ${errors.join(' ')}`;
 };
 return {destroy(){invalidate();root.replaceChildren();}};
}
