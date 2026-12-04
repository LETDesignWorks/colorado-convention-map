import { groupNearbyHomes } from './proximity-grouping.js?v=congregation-organize-20261204-1';
import { rowsFromGrid, rowsFromText } from './bulk-address-parser.js?v=congregation-organize-20261204-1';
import { congregationTerritoryPrefix, nextAvailableTerritoryName } from './congregation-names.js?v=congregation-organize-20261204-2';

const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const GEOCODE_LIMIT = 5;
const el = {};
let api, map, pending = [], unresolved = [], activeBatchId = '', manualDrawer = null;
let autoWorksetName = '', worksetNameManuallyEdited = false;
let activeContextKey = '', pendingContextKey = '', readSequence = 0;
let activePrefixSource = '', activePrefixPlanId = '';
let manualPrefixContext = '', manualPrefixValue = '';

const clean = value => String(value ?? '').trim();
const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const slug = value => clean(value).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'') || 'workset';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function toast(message, error=false){ api?.toast?.(message,error); }
function requireAdmin(){ if(api?.isAdmin?.()) return true; api?.requireAdmin?.(); return false; }
function selectedContext(){return{hall:api?.getSelectedHall?.()||null,congregation:clean(api?.getSelectedCongregation?.())};}
function contextKey(context=selectedContext()){return JSON.stringify([String(context.hall?.id||''),clean(context.congregation).replace(/\s+/g,' ').toLowerCase()]);}
function contextReady(){const context=selectedContext();return Boolean(context.hall&&context.congregation);}
function requireContext(){const context=selectedContext();if(!context.hall||!context.congregation){toast('Select the Kingdom Hall and congregation in Area Setup before importing the CSV address list.',true);return null;}return context;}
function useBoundary(){return el.mode?.value==='boundary';}
function suggestedWorksetName(context=selectedContext()){return [clean(context.hall?.name||context.hall?.markerLabel||context.hall?.number||''),context.congregation].filter(Boolean).join(' — ');}
function legacyPrefixes(context){
  // Recognize old generated defaults only; never change saved territory names.
  const ignored=new Set(['THE','OF','AND','SPANISH','ENGLISH','CONGREGATION','DENVER','COLORADO','CO','USA']);
  const words=clean(context.congregation).replace(/\([^)]*\)/g,'').split(/[^A-Za-z0-9]+/).filter(Boolean).filter(word=>!ignored.has(word.toUpperCase()));
  const initials=length=>words.slice(0,length).map(word=>word[0].toUpperCase()).join('')||'T';
  let marker=clean(context.hall?.markerLabel||context.hall?.number||'KH').toUpperCase().replace(/[^A-Z0-9]+/g,'');
  if(/^\d+$/.test(marker))marker=`K${marker}`;
  return ['T',initials(3),`${marker||'KH'}-${initials(2)}`.slice(0,12).replace(/-+$/g,'')];
}
function suggestedPrefix(context=selectedContext()){
  const current=clean(api?.getTerritoryPrefix?.()).toUpperCase(),fallback=congregationTerritoryPrefix(context.hall,context.congregation);
  // Saved prefixes have no provenance flag distinguishing a custom choice from
  // an older automatic default. Preserve them; reviewed organization creates
  // fresh prefixes explicitly when the user separates congregation work.
  if(current&&api?.getCurrentPlanId?.())return current;
  if(current&&manualPrefixContext===contextKey(context)&&manualPrefixValue===current)return current;
  return !current||legacyPrefixes(context).includes(current)?fallback:current;
}
function refreshPrefix(context,nextKey){
  if(!el.prefix)return;
  const current=clean(api?.getTerritoryPrefix?.()).toUpperCase(),planId=String(api?.getCurrentPlanId?.()||'');
  const changedContext=Boolean(activeContextKey&&nextKey!==activeContextKey);
  let source=suggestedPrefix(context);
  if(changedContext&&(!planId||planId===activePrefixPlanId))source=congregationTerritoryPrefix(context.hall,context.congregation);
  if(current&&source!==current)api?.setTerritoryPrefix?.(source);
  if(nextKey!==activeContextKey||source!==activePrefixSource||planId!==activePrefixPlanId||!clean(el.prefix.value))el.prefix.value=source;
  activePrefixSource=source;activePrefixPlanId=planId;
}
function updatePrefix(){
  manualPrefixContext=contextKey();manualPrefixValue=clean(el.prefix.value).toUpperCase();
  api?.setTerritoryPrefix?.(manualPrefixValue);
  activePrefixSource=suggestedPrefix();
  const main=globalThis.document?.getElementById?.('territoryPrefix');
  if(main&&manualPrefixValue)main.dispatchEvent(new Event('input',{bubbles:true}));
}
function recordMainPrefixEdit(){
  manualPrefixContext=contextKey();manualPrefixValue=clean(api?.getTerritoryPrefix?.()).toUpperCase();refreshContext();
}
function refreshContext(){
  const context=selectedContext(), nextKey=contextKey(context), suggested=suggestedWorksetName(context);
  if(activeContextKey&&activeContextKey!==nextKey){
    readSequence++; pending=[]; unresolved=[]; pendingContextKey=''; activeBatchId='';
    manualDrawer?.disable(); manualDrawer=null;
    if(el.file)el.file.value='';if(el.paste)el.paste.value='';
    if(el.preview){el.preview.hidden=true;el.preview.innerHTML='';}
    if(el.import)el.import.disabled=true;
    if(el.progress)el.progress.hidden=true;
    if(el.unresolved)el.unresolved.hidden=true;
    if(el.focus)el.focus.checked=false;
    worksetNameManuallyEdited=false;
    if(el.message)setMessage('Meeting place or congregation changed. Read the address list for this congregation before importing.');
  }
  refreshPrefix(context,nextKey);
  activeContextKey=nextKey;
  if(el.context)el.context.textContent=contextReady()?`Addresses will be mapped under ${context.hall.markerLabel||context.hall.number||'KH'} — ${context.hall.name||'Kingdom Hall'} • ${context.congregation}.`:'Select a Kingdom Hall and congregation in Area Setup before importing.';
  if(el.name&&suggested){const current=clean(el.name.value);if(!worksetNameManuallyEdited||!current||current===autoWorksetName){el.name.value=suggested;el.name.dataset.autoWorksetName='true';autoWorksetName=suggested;worksetNameManuallyEdited=false;}}
  if(el.read)el.read.disabled=!api?.isAdmin?.()||!contextReady();
}
function id(prefix){ return api?.uniqueId?.(prefix) || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function ids(h){ const values=Array.isArray(h?.bulkBatchIds)?h.bulkBatchIds.map(String).filter(Boolean):[]; return values.length?[...new Set(values)]:h?.bulkBatchId?[String(h.bulkBatchId)]:[]; }
function names(h){ const values=Array.isArray(h?.bulkBatchNames)?h.bulkBatchNames.map(clean).filter(Boolean):[]; return values.length?values:h?.bulkBatchName?[clean(h.bulkBatchName)]:[]; }
function inBatch(h,batchId){ return ids(h).includes(String(batchId)); }
function tag(h,batchId,batchName){ const a=ids(h), b=names(h), index=a.indexOf(batchId); if(index<0){a.push(batchId);b.push(batchName);}else if(!b[index])b[index]=batchName; h.bulkBatchIds=a;h.bulkBatchNames=b;h.bulkBatchId=a[0]||'';h.bulkBatchName=b[0]||''; }
function batches(){
  const map=new Map();
  for(const h of api.getHouses()) ids(h).forEach((batchId,index)=>{
    if(!map.has(batchId)) map.set(batchId,{id:batchId,name:names(h)[index]||'Imported addresses',total:0,included:0,assigned:0});
    const b=map.get(batchId); b.total++; if(h.included!==false&&!h.avoid&&usableCoordinates(h.lat,h.lng))b.included++; if(h.territoryId)b.assigned++;
  });
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
}
function batch(){ return batches().find(item=>item.id===activeBatchId); }
function batchHouses(eligible=true,batchId=activeBatchId){ return api.getHouses().filter(h=>inBatch(h,batchId)&&(!eligible||(h.included!==false&&!h.avoid&&usableCoordinates(h.lat,h.lng)))); }
function setMessage(message,state='waiting'){ el.message.textContent=message; el.message.dataset.state=state; }
function progress(done,total){ el.progress.hidden=false; el.progressBar.style.width=`${total?done/total*100:0}%`; el.progressText.textContent=`${done.toLocaleString()} of ${total.toLocaleString()} addresses`; }
function usableCoordinates(lat,lng){
  const y=Number(lat),x=Number(lng);
  return Number.isFinite(y)&&Number.isFinite(x)&&y>=-90&&y<=90&&x>=-180&&x<=180&&!(Math.abs(y)<1&&Math.abs(x)<1);
}
function invalidBatchHouses(){return batchHouses(false).filter(h=>!usableCoordinates(h.lat,h.lng));}
async function loadXlsx(){ if(globalThis.XLSX)return globalThis.XLSX; await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=XLSX_URL;s.onload=resolve;s.onerror=()=>reject(new Error('Excel reader could not load. Use CSV or TXT.'));document.head.appendChild(s);});return globalThis.XLSX; }
async function rowsFromFile(file,defaults){ if(!file)return[]; if(/\.xlsx?$/i.test(file.name)){const XLSX=await loadXlsx();const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});return rowsFromGrid(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''}),defaults);}return rowsFromText(await file.text(),defaults); }
function key(address){ return api.normalizeAddressKey?.(address,true)||clean(address).toUpperCase().replace(/[^A-Z0-9]+/g,' ').replace(/\s+/g,' ').trim(); }
function dedupe(rows){ const seen=new Set();return rows.filter(row=>{const k=key(row.address);if(!k||seen.has(k))return false;seen.add(k);return true;}); }
function indexHouses(){const map=new Map();for(const h of api.getHouses())for(const address of clean(h.unit)?[h.address]:[h.address,h.baseAddress])if(address&&!map.has(key(address)))map.set(key(address),h);return map;}
function census(address){return new Promise((resolve,reject)=>{const cb=`__bulk_${Date.now()}_${Math.random().toString(36).slice(2)}`,s=document.createElement('script');let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);s.remove();try{delete window[cb];}catch{}};const timer=setTimeout(()=>{finish();reject(new Error('Timed out'));},15000);window[cb]=data=>{const match=data?.result?.addressMatches?.[0],c=match?.coordinates;finish();c?resolve({lat:Number(c.y),lng:Number(c.x),matchedAddress:match.matchedAddress||address}):reject(new Error('No match'));};s.onerror=()=>{finish();reject(new Error('Service unavailable'));};const url=new URL('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress');url.searchParams.set('address',address);url.searchParams.set('benchmark','Public_AR_Current');url.searchParams.set('format','jsonp');url.searchParams.set('callback',cb);s.src=url;document.head.appendChild(s);});}
async function pool(items,worker,onDone){let cursor=0,done=0;const results=new Array(items.length);async function run(){while(true){const i=cursor++;if(i>=items.length)return;try{results[i]=await worker(items[i]);}catch(error){results[i]={error};}onDone(++done);}}await Promise.all(Array.from({length:Math.min(GEOCODE_LIMIT,items.length||1)},run));return results;}
function addRow(row,resolved,batchId,batchName,index){
  const lat=Number(resolved.lat??row.lat),lng=Number(resolved.lng??row.lng);
  if(!usableCoordinates(lat,lng))return'No usable coordinates';
  if(useBoundary()){
    if(!api.getBoundaryGeometry?.())return'No congregation boundary';
    if(!api.pointInsideBoundary?.({lat,lng}))return'Outside current boundary';
  }
  let h=index.get(key(row.address));
  if(h){
    const needsRepair=!usableCoordinates(h.lat,h.lng);
    if(needsRepair){
      h.lat=lat;
      h.lng=lng;
      h.address=clean(row.unit?row.address:(resolved.matchedAddress||row.address))||h.address;
      h.baseAddress=h.baseAddress||row.baseAddress||row.address;
      h.unit=clean(row.unit||h.unit);
      h.congregation=h.congregation||selectedContext().congregation;
      h.source=`Bulk address workset — ${batchName}`;
      h.classification=h.classification||'Imported address workset';
      h.bulkImported=true;
      h.supplemental=true;
      tag(h,batchId,batchName);
      index.set(key(h.address),h);
      return'repaired';
    }
    tag(h,batchId,batchName);
    return'matched';
  }
  const record={id:id('bulk-address'),address:clean(row.unit?row.address:(resolved.matchedAddress||row.address)),baseAddress:row.baseAddress||row.address,lat,lng,unit:clean(row.unit),congregation:selectedContext().congregation,source:`Bulk address workset — ${batchName}`,classification:'Imported address workset',residential:true,unitCount:1,included:true,avoid:false,territoryId:null,supplemental:true,bulkImported:true,bulkBatchIds:[batchId],bulkBatchNames:[batchName],bulkBatchId:batchId,bulkBatchName:batchName,bulkSourceRow:row.row};
  if(!api.addHouseRecord(record))return'Duplicate address';
  index.set(key(row.address),record);
  index.set(key(record.address),record);
  return'added';
}
async function readList(){
  if(!requireAdmin()||!requireContext())return;
  refreshContext();
  if(useBoundary()&&!api.getBoundaryGeometry?.())return toast('Draw or load a congregation boundary, or choose CSV address-only map.',true);
  const defaults={city:clean(el.city.value),state:clean(el.state.value)||'CO',zip:clean(el.zip.value)};
  const file=el.file.files?.[0],text=clean(el.paste.value);
  if(!file&&!text)return toast('Choose a file or paste addresses.',true);
  const sequence=++readSequence,requestContext=contextKey();
  const current=()=>sequence===readSequence&&requestContext===contextKey()&&api.isAdmin();
  pending=[];pendingContextKey='';el.preview.hidden=true;el.import.disabled=true;el.read.disabled=true;
  try{
    let rows=[];
    if(file)rows.push(...await rowsFromFile(file,defaults));
    if(text)rows.push(...rowsFromText(text,defaults));
    if(!current())return;
    const addressRows=rows.filter(row=>clean(row.address)),missing=rows.length-addressRows.length;
    pending=dedupe(addressRows);pendingContextKey=requestContext;
    const duplicates=addressRows.length-pending.length;
    el.preview.hidden=!pending.length;
    el.preview.innerHTML=pending.length?`<strong>${pending.length.toLocaleString()} unique addresses ready</strong><small>${rows.length.toLocaleString()} rows read; ${duplicates.toLocaleString()} duplicate entries removed.${missing?` ${missing.toLocaleString()} rows have no street address.`:''}</small><small>${pending.filter(row=>usableCoordinates(row.lat,row.lng)).length.toLocaleString()} include coordinates; the rest will match loaded addresses or be geocoded.</small>`:'';
    el.import.disabled=!pending.length||!api.isAdmin();
    if(!clean(el.name.value)){el.name.value=suggestedWorksetName()||(file?.name||'Prepared address list').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ');autoWorksetName=el.name.value;worksetNameManuallyEdited=false;}
    setMessage(`${pending.length.toLocaleString()} unique addresses are ready to import for ${selectedContext().congregation}.${missing?` ${missing.toLocaleString()} rows without a street address need review.`:''}`,missing?'warning':'success');
  }catch(error){if(current())setMessage(error.message,'error');}
  finally{if(sequence===readSequence)el.read.disabled=!api.isAdmin()||!contextReady();}
}
async function importList(){
  if(!requireAdmin()||!requireContext()||!pending.length)return;
  if(pendingContextKey!==contextKey()){refreshContext();return toast('Read the address list again for the selected congregation before importing.',true);}
  if(useBoundary()&&!api.getBoundaryGeometry?.())return toast('Draw or load a congregation boundary, or choose CSV address-only map.',true);
  const requestGeneration=api.getWorkspaceGeneration?.(),requestContext=contextKey(),sequence=readSequence;
  const current=()=>sequence===readSequence&&requestContext===contextKey()&&requestGeneration===api.getWorkspaceGeneration?.()&&api.isAdmin();
  const importRows=[...pending];
  const batchName=clean(el.name.value)||'Prepared address list';
  const batchId=`bulk-${slug(batchName)}-${Date.now().toString(36)}`;
  const index=indexHouses(),geocode=[];
  let added=0,matched=0,repaired=0;
  unresolved=[];
  el.import.disabled=true;
  progress(0,importRows.length);
  const countStatus=status=>{
    if(status==='added')added++;
    else if(status==='matched')matched++;
    else if(status==='repaired')repaired++;
    return ['added','matched','repaired'].includes(status);
  };
  for(const row of importRows){
    const existing=index.get(key(row.address));
    if(existing&&usableCoordinates(existing.lat,existing.lng)){
      tag(existing,batchId,batchName);
      matched++;
    }else if(usableCoordinates(row.lat,row.lng)){
      const status=addRow(row,row,batchId,batchName,index);
      if(!countStatus(status))unresolved.push({...row,reason:status});
    }else geocode.push(row);
  }
  const handled=importRows.length-geocode.length;
  const results=await pool(geocode,async row=>{if(!current())return {row,error:new Error('Import context changed')};try{return {row,resolved:await census(row.address)};}catch(error){return {row,error};}},done=>{if(current())progress(handled+done,importRows.length);});
  if(!current()){if(sequence===readSequence)el.progress.hidden=true;refresh();return;}
  for(const result of results){
    if(result?.resolved){
      const status=addRow(result.row,result.resolved,batchId,batchName,index);
      if(!countStatus(status))unresolved.push({...result.row,reason:status});
    }else unresolved.push({...result?.row,reason:result?.error?.message||'No match'});
  }
  activeBatchId=batchId;
  const groupingSource=document.getElementById('automaticGroupingSource');if(groupingSource)groupingSource.value='uploaded';
  api.recalculateTerritoryHouseIds?.();
  api.render();
  refresh();
  el.batch.value=batchId;
  el.focus.checked=true;
  focus();
  zoom();
  el.progress.hidden=true;
  pending=[];pendingContextKey='';
  el.preview.hidden=true;
  el.file.value='';
  el.paste.value='';
  el.import.disabled=true;
  updateUnresolved();
  const ready=added+matched+repaired;
  const repairNote=repaired?` ${repaired} previously misplaced location${repaired===1?' was':'s were'} repaired.`:'';
  setMessage(`${ready.toLocaleString()} addresses are ready in “${batchName}” (${added} new, ${matched} matched, ${repaired} repaired).${unresolved.length?` ${unresolved.length} unresolved.`:''}${repairNote}`,unresolved.length?'warning':'success');
  toast(`${batchName} is mapped and ready for territory grouping.${repaired?` ${repaired} location${repaired===1?' was':'s were'} repaired.`:''}`);
}
function updateUnresolved(){el.unresolved.hidden=!unresolved.length;if(!unresolved.length)return;el.unresolvedCount.textContent=`${unresolved.length.toLocaleString()} unresolved addresses`;el.unresolvedList.innerHTML=unresolved.slice(0,6).map(r=>`<li>${esc(r.address)}<small>${esc(r.reason||'No match')}</small></li>`).join('');}
function downloadUnresolved(){if(!unresolved.length)return;const text=['address,reason',...unresolved.map(r=>`"${r.address.replace(/"/g,'""')}","${String(r.reason||'').replace(/"/g,'""')}"`)].join('\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='unresolved-addresses.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
function removeBatchTerritories(batchId){const territories=api.getTerritories(),replaced=territories.filter(t=>t.bulkBatchId===batchId),removed=new Set(replaced.map(t=>t.id));api.rememberRemovedTerritories?.(replaced);api.getHouses().forEach(h=>{if(removed.has(h.territoryId))h.territoryId=null;});for(let i=territories.length-1;i>=0;i--)if(removed.has(territories[i].id))territories.splice(i,1);}
function groupBatch(){
  if(!requireAdmin())return;
  if(api.getSessionWorkspace?.()?.editing)return toast('Finish or cancel the current boundary edit before creating automatic territories.',true);
  const b=batch(),houses=batchHouses();
  const broken=invalidBatchHouses().filter(h=>h.included!==false&&!h.avoid);
  if(!b)return toast('Select an uploaded address workset first.',true);
  if(broken.length)return toast(`${broken.length.toLocaleString()} address location${broken.length===1?' needs':'s need'} repair before territories can be created. Select Repair Mapped Locations.`,true);
  if(!houses.length)return toast('Select a workset with mapped included addresses.',true);
  const context=selectedContext(),target=Math.max(1,Math.min(200,Number(el.target.value)||40)),prefix=clean(el.prefix.value).toUpperCase()||suggestedPrefix(context);
  if(!confirm(`Create nearby territories using only the ${houses.length.toLocaleString()} uploaded addresses in “${b.name}”, up to ${target} homes each? Existing territories from this workset will be replaced. Separated neighborhoods may form smaller territories.`))return;
  let groups;
  try{groups=groupNearbyHomes(houses,target,{method:el.method.value==='street'?'street':'compact'});}
  catch(error){return toast(`Territories could not be grouped: ${error.message}`,true);}
  removeBatchTerritories(b.id);
  const territories=api.getTerritories();
  for(const group of groups){
    const name=nextAvailableTerritoryName(prefix,territories,{congregation:context.congregation});
    const t={id:id('territory'),name,colorIndex:territories.length%12,houseIds:group.map(h=>h.id),geometry:null,manualBoundary:false,addressSource:'uploaded',congregation:context.congregation,bulkBatchId:b.id,bulkBatchName:b.name};
    territories.push(t);group.forEach(h=>h.territoryId=t.id);
  }
  api.recalculateTerritoryHouseIds();api.render();focus();
  toast(`${groups.length} nearby territories created from this uploaded workset only. Select SAVE YOUR WORK to retain them.`);
  setMessage(`${groups.length} territories created from ${houses.length.toLocaleString()} uploaded addresses. Smaller groups keep separated neighborhoods together.`,'success');
}
function geometry(drawer){let points=drawer?._poly?.getLatLngs?.();while(Array.isArray(points)&&points.length===1&&Array.isArray(points[0]))points=points[0];if(!Array.isArray(points)||points.length<3)return null;const c=points.map(p=>[p.lng,p.lat]);c.push([...c[0]]);return{type:'Polygon',coordinates:[c]};}
function inside(geo,batchId=activeBatchId){if(!geo)return[];const feature=turf.feature(geo);return batchHouses(true,batchId).filter(h=>{try{return turf.booleanPointInPolygon(turf.point([h.lng,h.lat]),feature);}catch{return false;}});}
function manualBatch(){
  if(!requireAdmin())return;
  if(manualDrawer||api.getSessionWorkspace?.()?.editing)return toast('Finish or cancel the current drawing or boundary edit before drawing another territory.',true);
  const b=batch();
  if(!b)return toast('Select a workset first.',true);
  const context=selectedContext(),prefix=clean(el.prefix.value).toUpperCase()||suggestedPrefix(context);
  const suggestion=nextAvailableTerritoryName(prefix,api.getTerritories(),{congregation:context.congregation});
  const name=clean(prompt('Territory name:',suggestion));
  if(!name)return;
  const requestContext=contextKey(),requestGeneration=api.getWorkspaceGeneration?.();
  manualDrawer=new L.Draw.Polygon(map,{allowIntersection:false,showArea:true,shapeOptions:{color:'#6b4ec9',weight:3,fillOpacity:.15}});
  const count=document.getElementById('bulkWorksetCount');count.hidden=false;
  const onVertex=()=>{const n=inside(geometry(manualDrawer),b.id).length;count.textContent=`${n.toLocaleString()} workset addresses inside`;};
  const onCreated=event=>{
    cleanup();
    if(requestContext!==contextKey()||requestGeneration!==api.getWorkspaceGeneration?.()||!api.isAdmin())return;
    const selected=inside(event.layer.toGeoJSON().geometry,b.id);
    if(!selected.length)return toast('No workset addresses were inside that boundary.',true);
    if(selected.some(h=>h.territoryId)&&!confirm('Some addresses already belong to another territory. Move them into this one?'))return;
    const territories=api.getTerritories(),t={id:id('territory'),name,colorIndex:territories.length%12,houseIds:selected.map(h=>h.id),geometry:event.layer.toGeoJSON().geometry,manualBoundary:true,addressSource:'uploaded',congregation:context.congregation,bulkBatchId:b.id,bulkBatchName:b.name};
    territories.push(t);selected.forEach(h=>h.territoryId=t.id);api.recalculateTerritoryHouseIds();api.render();focus();
    toast(`${name} created with ${selected.length} workset addresses.`);
  };
  const cleanup=()=>{map.off('draw:drawvertex',onVertex);map.off('draw:created',onCreated);map.off('draw:drawstop',cleanup);count.hidden=true;manualDrawer=null;};
  map.on('draw:drawvertex',onVertex);map.on('draw:created',onCreated);map.on('draw:drawstop',cleanup);
  onVertex();manualDrawer.enable();toast(`Draw around addresses from “${b.name}.”`);
}
async function repairBatchLocations(){
  if(!requireAdmin())return;
  const b=batch(),broken=invalidBatchHouses();
  if(!b)return toast('Select an address workset first.',true);
  if(!broken.length)return toast('All addresses in this workset already have usable map locations.');
  if(!confirm(`Repair ${broken.length.toLocaleString()} misplaced or unmapped address location${broken.length===1?'':'s'} in “${b.name}”? The addresses will be located again and the map will return to the neighborhood.`))return;
  const requestContext=contextKey(),requestGeneration=api.getWorkspaceGeneration?.();
  const current=()=>requestContext===contextKey()&&requestGeneration===api.getWorkspaceGeneration?.()&&api.isAdmin();
  el.repair.disabled=true;
  el.repair.textContent='Repairing Locations…';
  unresolved=[];
  progress(0,broken.length);
  try{
    const results=await pool(broken,async house=>{if(!current())return {house,error:new Error('Import context changed')};try{return {house,resolved:await census(house.baseAddress||house.address)};}catch(error){return {house,error};}},done=>{if(current())progress(done,broken.length);});
    if(!current())return;
    let repaired=0;
    for(const result of results){
      const house=result?.house;
      const resolved=result?.resolved;
      if(house&&resolved&&usableCoordinates(resolved.lat,resolved.lng)){
        house.lat=Number(resolved.lat);
        house.lng=Number(resolved.lng);
        house.address=clean(house.unit?house.address:(resolved.matchedAddress||house.address));
        house.source=`Repaired address location — ${b.name}`;
        house.bulkImported=true;
        house.supplemental=true;
        repaired++;
      }else if(house){
        unresolved.push({address:house.baseAddress||house.address,reason:result?.error?.message||'No address match'});
      }
    }
    api.recalculateTerritoryHouseIds?.();
    api.render();
    refresh();
    focus();
    zoom();
    updateUnresolved();
    setMessage(`${repaired.toLocaleString()} address location${repaired===1?' was':'s were'} repaired and placed in the neighborhood.${unresolved.length?` ${unresolved.length} could not be located and are listed below.`:' Select Save Address Set to Selected Hall to retain the repair.'}`,unresolved.length?'warning':'success');
    toast(`${repaired.toLocaleString()} address location${repaired===1?' repaired':'s repaired'}. ${unresolved.length?`${unresolved.length} still need review.`:'The map and territory PDFs are ready to use.'}`);
  }finally{
    el.progress.hidden=true;
    el.repair.textContent='Repair Mapped Locations';
    refresh();
  }
}
function refresh(){
  refreshContext();
  const list=batches(),previous=activeBatchId||el.batch.value;
  el.batch.innerHTML=list.length?list.map(b=>`<option value="${esc(b.id)}">${esc(b.name)} — ${b.total.toLocaleString()}</option>`).join(''):'<option value="">Import a workset first</option>';
  el.batch.value=list.some(b=>b.id===previous)?previous:list[0]?.id||'';
  activeBatchId=el.batch.value;
  const b=batch(),broken=b?invalidBatchHouses().length:0;
  el.stats.textContent=b?`${b.total.toLocaleString()} addresses • ${b.included.toLocaleString()} mapped and included • ${b.assigned.toLocaleString()} assigned${broken?` • ${broken.toLocaleString()} need location repair`:''}`:'No workset selected.';
  [el.group,el.manual,el.remove].forEach(x=>x.disabled=!b||!api.isAdmin());
  el.repair.disabled=!b||!api.isAdmin()||!broken;
  el.focus.disabled=!b;
  el.note.textContent=b?broken?`Repair the ${broken.toLocaleString()} misplaced address location${broken===1?'':'s'} before grouping or printing territories.`:`Only the ${b.included.toLocaleString()} mapped included addresses in “${b.name}” will be grouped.`:'Import or select a workset.';
}
function focus(){if(!el.focus.checked||!activeBatchId)return;const byId=new Map(api.getHouses().map(h=>[String(h.id),h]));api.getHouseMarkers()?.forEach((marker,id)=>{if(!inBatch(byId.get(String(id)),activeBatchId))marker.setStyle({opacity:.03,fillOpacity:.015,weight:.2});else marker.bringToFront?.();});api.getTerritoryLayers()?.forEach((layer,id)=>{const t=api.getTerritories().find(x=>String(x.id)===String(id));if(t?.bulkBatchId!==activeBatchId)layer.setStyle?.({opacity:.08,fillOpacity:.01});});}
function resetFocus(){api.render();}
function zoom(){const points=batchHouses().filter(h=>usableCoordinates(h.lat,h.lng)).map(h=>[Number(h.lat),Number(h.lng)]);if(points.length)map.fitBounds(L.latLngBounds(points),{padding:[40,40],maxZoom:17});}
function removeBatch(){if(!requireAdmin())return;const b=batch();if(!b||!confirm(`Remove “${b.name}” and its workset territories?`))return;removeBatchTerritories(b.id);const houses=api.getHouses();for(let i=houses.length-1;i>=0;i--){const h=houses[i];if(!inBatch(h,b.id))continue;const index=ids(h).indexOf(b.id),nextIds=ids(h),nextNames=names(h);nextIds.splice(index,1);nextNames.splice(index,1);h.bulkBatchIds=nextIds;h.bulkBatchNames=nextNames;h.bulkBatchId=nextIds[0]||'';h.bulkBatchName=nextNames[0]||'';if(h.bulkImported&&!nextIds.length)houses.splice(i,1);}activeBatchId='';el.focus.checked=false;api.recalculateTerritoryHouseIds();api.render();refresh();toast('Workset removed. Save the territory plan to retain the change.');}
function inject(){const group=document.querySelector('.grouping-card');if(!group||document.getElementById('bulkAddressCard'))return;const card=document.createElement('section');card.id='bulkAddressCard';card.className='card bulk-address-card';card.innerHTML=`<div class="card-heading"><div><span class="eyebrow">3B — PRE-DONE ADDRESS LISTS</span><h2>Import and group a prepared address list</h2></div><span class="private-chip">Administrator only</span></div><p class="section-copy">Upload a CSV address list and map the homes under the selected Kingdom Hall and congregation. An outer congregation boundary is optional. Automatic creation uses only this uploaded list and groups nearby homes, up to your chosen size. Separated neighborhoods may form smaller territories. You can also draw territories manually.</p><div class="two-col"><div class="field"><label>Workset name</label><input id="bulkName" placeholder="Prepared 1,000 addresses"></div><div class="field"><label>File</label><input id="bulkFile" type="file" accept=".csv,.txt,.dat,.xls,.xlsx"></div></div><div class="three-col bulk-defaults"><div class="field"><label>Default city</label><input id="bulkCity"></div><div class="field"><label>State</label><input id="bulkState" value="CO"></div><div class="field"><label>Default ZIP</label><input id="bulkZip"></div></div><div class="field"><label>Paste addresses or CSV</label><textarea id="bulkPaste" placeholder="One full address per line"></textarea></div><div class="field bulk-map-mode"><label for="bulkImportMode">CSV mapping option</label><select id="bulkImportMode"><option value="no-boundary" selected>Map CSV addresses without an outer boundary</option><option value="boundary">Keep only addresses inside the current congregation boundary</option></select><small id="bulkContext">Select a Kingdom Hall and congregation in Area Setup before importing.</small></div><div class="button-grid"><button id="bulkRead" class="btn primary admin-control">Read Address List</button><button id="bulkImport" class="btn save admin-control" disabled>Match & Add Workset</button></div><div id="bulkPreview" class="bulk-preview" hidden></div><div id="bulkProgress" class="bulk-progress" hidden><div><span id="bulkProgressBar"></span></div><small id="bulkProgressText"></small></div><small id="bulkMessage" class="bulk-message" data-state="waiting">Choose a file or paste addresses.</small><div id="bulkUnresolved" class="bulk-unresolved" hidden><strong id="bulkUnresolvedCount"></strong><ul id="bulkUnresolvedList"></ul><button id="bulkDownload" class="btn outline">Download Unresolved CSV</button></div><hr><div class="field"><label>Address workset</label><select id="bulkBatch"></select><small id="bulkStats"></small></div><label class="check-row"><input id="bulkFocus" type="checkbox"> Dim all other addresses and territories</label><div class="three-col bulk-build"><div class="field"><label>Homes per territory</label><input id="bulkTarget" type="number" value="40" min="1" max="200"></div><div class="field"><label>Prefix</label><input id="bulkPrefix" maxlength="12" placeholder="KH17-ES"></div><div class="field"><label>Method</label><select id="bulkMethod"><option value="compact" selected>Nearby homes (recommended)</option><option value="street">Nearby street blocks</option></select></div></div><div class="button-grid"><button id="bulkRepair" class="btn outline admin-control" disabled>Repair Mapped Locations</button><button id="bulkGroup" class="btn primary admin-control" disabled>Create Territories from Workset</button><button id="bulkManual" class="btn save admin-control" disabled>Draw Manual Territory</button><button id="bulkRemove" class="btn danger admin-control" disabled>Remove Workset</button></div><small id="bulkNote"></small>`;group.before(card);const count=document.createElement('div');count.id='bulkWorksetCount';count.className='bulk-workset-count';count.hidden=true;document.querySelector('.map-card')?.appendChild(count);const style=document.createElement('style');style.textContent=`.bulk-address-card{border-color:#b8ccdf;background:linear-gradient(145deg,#fff,#f3f8fc)}.bulk-address-card [hidden]{display:none!important}.bulk-address-card textarea{min-height:110px}.three-col{display:grid;grid-template-columns:1.4fr .6fr .8fr;gap:8px}.bulk-preview,.bulk-message,.bulk-unresolved{display:block;margin:8px 0;padding:9px;border:1px solid #cbd9e4;border-radius:10px;background:#f8fafc;font-size:10px}.bulk-preview strong,.bulk-preview small{display:block}.bulk-message[data-state=success]{background:#effaf4;color:#176345}.bulk-message[data-state=warning]{background:#fff7df;color:#765600}.bulk-message[data-state=error]{background:#fff1f0;color:#922f28}.bulk-progress>div{height:9px;background:#dde7ee;border-radius:99px;overflow:hidden}.bulk-progress span{display:block;height:100%;width:0;background:#16865e}.bulk-progress small{font-size:9px}.bulk-unresolved ul{max-height:120px;overflow:auto;padding-left:18px}.bulk-unresolved li{font-size:9px}.bulk-unresolved li small{display:block;color:#8b6c68}.bulk-workset-count{position:absolute;z-index:950;left:50%;bottom:90px;transform:translateX(-50%);padding:10px 15px;background:#5b359e;color:#fff;border-radius:12px;font-weight:900;box-shadow:0 6px 20px #001c3a66}.bulk-address-card hr{border:0;border-top:1px solid #d9e3eb;margin:13px 0}@media(max-width:650px){.three-col{grid-template-columns:1fr}.bulk-workset-count{bottom:135px}}@media print{.bulk-address-card,.bulk-workset-count{display:none!important}}`;document.head.appendChild(style);}
function bind(){Object.assign(el,{name:document.getElementById('bulkName'),file:document.getElementById('bulkFile'),city:document.getElementById('bulkCity'),state:document.getElementById('bulkState'),zip:document.getElementById('bulkZip'),paste:document.getElementById('bulkPaste'),mode:document.getElementById('bulkImportMode'),context:document.getElementById('bulkContext'),read:document.getElementById('bulkRead'),import:document.getElementById('bulkImport'),preview:document.getElementById('bulkPreview'),progress:document.getElementById('bulkProgress'),progressBar:document.getElementById('bulkProgressBar'),progressText:document.getElementById('bulkProgressText'),message:document.getElementById('bulkMessage'),unresolved:document.getElementById('bulkUnresolved'),unresolvedCount:document.getElementById('bulkUnresolvedCount'),unresolvedList:document.getElementById('bulkUnresolvedList'),download:document.getElementById('bulkDownload'),batch:document.getElementById('bulkBatch'),stats:document.getElementById('bulkStats'),focus:document.getElementById('bulkFocus'),target:document.getElementById('bulkTarget'),prefix:document.getElementById('bulkPrefix'),method:document.getElementById('bulkMethod'),repair:document.getElementById('bulkRepair'),group:document.getElementById('bulkGroup'),manual:document.getElementById('bulkManual'),remove:document.getElementById('bulkRemove'),note:document.getElementById('bulkNote')});}
function wire(){
  el.name.addEventListener('input',()=>{worksetNameManuallyEdited=clean(el.name.value)!==autoWorksetName;el.name.dataset.autoWorksetName=worksetNameManuallyEdited?'false':'true';});
  el.prefix.addEventListener('input',updatePrefix);
  const mainPrefix=document.getElementById('territoryPrefix');
  mainPrefix?.addEventListener('input',recordMainPrefixEdit);mainPrefix?.addEventListener('change',refreshContext);
  el.read.onclick=readList;el.import.onclick=importList;el.mode.onchange=refreshContext;el.download.onclick=downloadUnresolved;
  el.batch.onchange=()=>{activeBatchId=el.batch.value;refresh();if(el.focus.checked){resetFocus();setTimeout(()=>{focus();zoom();},0);}};
  el.focus.onchange=()=>el.focus.checked?(focus(),zoom()):resetFocus();
  el.repair.onclick=repairBatchLocations;el.group.onclick=groupBatch;el.manual.onclick=manualBatch;el.remove.onclick=removeBatch;
  window.addEventListener('territory-planner:data',()=>{refresh();if(el.focus.checked)setTimeout(focus,0);});
}
async function init(){for(let i=0;i<300;i++){api=globalThis.__denverTerritoryPlannerAPI;if(api?.addHouseRecord)break;await wait(50);}if(!api?.addHouseRecord)return;map=api.getMap();inject();bind();wire();const congregation=clean(api.getSelectedCongregation());if(congregation)el.name.placeholder=`${congregation} prepared address list`;refresh();updateUnresolved();}
init();
