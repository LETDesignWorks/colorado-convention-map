// Full-bootstrap browser regression with a completely isolated Firebase store.
// No requests to live Firebase, assessor/GIS, or geocoding services are allowed.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { createRequire } from 'node:module';
import { verifyManualTerritoryDrawing } from './manual-territory-drawing-browser.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch {
  if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw Error('Install Playwright or set CODEX_PRIMARY_RUNTIME_NODE_MODULES.');
  ({ chromium } = createRequire(resolve(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright/package.json'))('playwright'));
}
const root = resolve(import.meta.dirname, '..');
const visibilityOnly = process.env.ADDRESS_CONTROLS_VISIBILITY_ONLY === '1';
const manualDrawingOnly = process.env.ADDRESS_CONTROLS_MANUAL_ONLY === '1';
const depsRoot = resolve(process.env.ADDRESS_CONTROLS_QA_DEPS || resolve(root,'node_modules'));
const browserAssets = new Map([
  ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','leaflet/dist/leaflet.js'],
  ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css','leaflet/dist/leaflet.css'],
  ['https://unpkg.com/leaflet-draw@1.0.4/dist/leaflet.draw.js','leaflet-draw/dist/leaflet.draw.js'],
  ['https://unpkg.com/leaflet-draw@1.0.4/dist/leaflet.draw.css','leaflet-draw/dist/leaflet.draw.css'],
  ['https://unpkg.com/@turf/turf@7.2.0/turf.min.js','@turf/turf/turf.min.js'],
  ['https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js','jspdf/dist/jspdf.umd.min.js']
]);
const output = resolve(process.env.ADDRESS_CONTROLS_QA_OUTPUT || resolve(root, 'tmp/address-controls-browser'));
await mkdir(output, { recursive: true });
const storeModule = `
const key = 'isolated-territory-address-controls-test';
const hall = {name:'Browser QA Meeting',address:'1 Example Plaza',lat:39.581,lng:-104.939,congregations:['Browser QA Congregation','Second QA Congregation'],markerLabel:'QA',customLocation:true};
let store = new Map(JSON.parse(localStorage.getItem(key) || 'null') || [['halls/qa-meeting',hall]]), listeners = [], failOrganizationPublish = false;
const clone = value => value == null ? value : structuredClone(value);
const documentSnapshot = ref => ({id:ref.id,metadata:{fromCache:false,hasPendingWrites:false},exists:()=>store.has(ref.path),data:()=>clone(store.get(ref.path))});
function snapshot(ref, previous = new Map()) {
  if (ref.path) return documentSnapshot(ref);
  const entries = [...store].filter(([path,data]) => path.startsWith(ref.name+'/') && (!ref.filters || ref.filters.every(f => f.op === 'in' ? f.value.includes(data[f.field]) : data[f.field] === f.value)));
  const now = new Map(entries.map(([path,data]) => [path,JSON.stringify(data)]));
  const docs = entries.map(([path]) => documentSnapshot({path,id:path.split('/').at(-1)}));
  const changes = entries.filter(([path,data]) => previous.get(path) !== JSON.stringify(data)).map(([path]) => ({type:previous.has(path)?'modified':'added',doc:documentSnapshot({path,id:path.split('/').at(-1)})}));
  for (const [path,data] of previous) if (!now.has(path)) changes.push({type:'removed',doc:{id:path.split('/').at(-1),data:()=>JSON.parse(data)}});
  return {docs,metadata:{fromCache:false,hasPendingWrites:false},forEach:callback=>docs.forEach(callback),docChanges:()=>changes,_now:now};
}
function emit(listener,initial=false) {const next=snapshot(listener.ref,listener.previous);listener.previous=next._now;if(!initial&&next.docChanges&&!next.docChanges().length)return;listener.callback(next);}
function notify() {localStorage.setItem(key,JSON.stringify([...store])); for(const listener of [...listeners]) emit(listener);}
const user = {uid:'jPTl6zfkjaTbbCJMI7A7xXE2BN93',email:'browser-qa@example.invalid',emailVerified:true};
export const initializeApp = () => ({}), getAuth = () => ({app:{},currentUser:user}), getFirestore = () => ({}), browserLocalPersistence = {};
export const getApp = () => ({}), getApps = () => [{}];
export const setPersistence = async () => {}, signInWithEmailAndPassword = async () => {}, signOut = async () => {}, sendPasswordResetEmail = async () => {};
export const onAuthStateChanged = (_auth,callback) => {queueMicrotask(()=>callback(user)); return ()=>{};};
export const onIdTokenChanged = onAuthStateChanged;
export const collection = (_db,name) => ({name});
export const doc = (...args) => {const name=args.length===1 ? args[0].name : args[1], id=args.length===1 ? crypto.randomUUID() : args[2]; return {id,path:name+'/'+id};};
export const where = (field,op,value) => ({field,op,value}), query = (ref,...filters) => ({...ref,filters});
export const onSnapshot = (ref,...args) => {const callback=args.find(arg=>typeof arg==='function'); const listener={ref,callback,previous:new Map()};listeners.push(listener);queueMicrotask(()=>emit(listener,true));return ()=>{listeners=listeners.filter(item=>item!==listener)};};
export const serverTimestamp = () => new Date().toISOString();
export const getDoc = async ref => documentSnapshot(ref), getDocFromServer = getDoc;
export const getDocsFromServer = async ref => snapshot(ref);
export const writeBatch = () => {const operations=[]; return {set(ref,data,options){operations.push({ref,data:clone(data),options});},delete(ref){operations.push({ref,remove:true});},async commit(){
  if(failOrganizationPublish && operations.some(op=>op.data?.congregationOrganization)){failOrganizationPublish=false;throw Error('QA simulated final organization publish failure');}
  for(const op of operations) {if(op.remove)store.delete(op.ref.path);else store.set(op.ref.path,op.options?.merge?{...store.get(op.ref.path),...op.data}:op.data);}notify();
}}};
export const setDoc = async (ref,data,options) => {const batch=writeBatch();batch.set(ref,data,options);await batch.commit();};
export const deleteDoc = async ref => {store.delete(ref.path);notify();};
export const runTransaction = async (_db,callback) => {const batch=writeBatch();const value=await callback({...batch,get:getDoc});await batch.commit();return value;};
window.__addressControlsIsolatedStore = {read:()=>clone([...store]),reset:()=>{store=new Map([['halls/qa-meeting',clone(hall)]]);notify();},
  seed:entries=>{for(const [path,data] of entries)store.set(path,clone(data));notify();},
  failNextOrganizationPublish:()=>{failOrganizationPublish=true;}};
`;
const testHooks = `
window.seedAddressControlsTest = data => {
  clearPlanWorkspace(false);
  restoreHallAndCongregation(data.hallId || 'qa-meeting',data.congregation || 'Browser QA Congregation');
  houses=structuredClone(data.houses); territories=structuredClone(data.territories);
  boundaryGeometry=structuredClone(data.geometry); boundaryPreservesAddresses=true;
  currentPlanId=null; meetingSessionScope=data.sessionScope || 'congregation'; els.planName.value='Address Controls Browser QA';
  boundaryGroup.clearLayers();
  if(boundaryGeometry)L.geoJSON(boundaryGeometry).addTo(boundaryGroup);
  recalculateTerritoryHouseIds(); rememberMeetingSessionBaseline();
  globalThis.__denverMeetingPlaceFlow?.reset();
  updateBoundaryUi(); renderAllPlanningData(); map.setView([39.5815,-104.939],16,{animate:false});
};
window.addressControlsTestState = () => ({
  houses:structuredClone(houses),territories:structuredClone(territories),
  markers:[...houseMarkers.keys()].sort(),directory:[...els.houseList.querySelectorAll('[data-house-id]')].map(row=>row.dataset.houseId).sort(),
  selected:[...selectedHouseIds],planId:currentPlanId,boundary:structuredClone(boundaryGeometry),
  congregation:selectedCongregation,sessionScope:meetingSessionScope,
  territoryPrefix:els.territoryPrefix.value,
  editingTerritory:activeTerritoryEditId,editLayerCount:territoryEditGroup?.getLayers().length || 0,
  removedTerritoryNames:[...sessionRemovedNames]
});
window.addUnsavedLegacyCaptureTest = row => {
  meetingSessionScope='meeting-place'; houses.push(structuredClone(row));
  globalThis.__denverMeetingPlaceFlow?.reset(); renderAllPlanningData();
};
`;
const server = createServer(async (req,res) => {
  try {
    let pathname = new URL(req.url,'http://localhost').pathname;
    if(pathname === '/__firebase-isolated.mjs'){res.setHeader('Content-Type','text/javascript');res.end(storeModule);return;}
    if(pathname.endsWith('/'))pathname += 'index.html';
    const path = resolve(root,'.'+pathname);
    if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
    let content = await readFile(path);
    if(pathname === '/territories/app-main.js')content=content.toString()+testHooks;
    res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'})[extname(path)]||'text/plain');
    res.end(content);
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
const context = await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:true});
const page = await context.newPage();
const pageErrors=[], blockedServices=[], dialogs=[];
let manualDrawingChecks=[];
page.on('pageerror',error=>pageErrors.push(error.message));
let acceptDialogs = true, promptAnswer = 'Address Controls Browser QA';
page.on('dialog',async dialog=>{dialogs.push(dialog.message());if(acceptDialogs)await dialog.accept(dialog.type()==='prompt'?promptAnswer:undefined);else await dialog.dismiss();});
await page.route('**/*',async route=>{
  const request=route.request(), url=new URL(request.url());
  if(url.origin===baseUrl)return route.continue();
  if(url.origin==='https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))return route.fulfill({contentType:'text/javascript',body:`export * from '${baseUrl}/__firebase-isolated.mjs';`});
  const asset=browserAssets.get(url.href);
  if(asset)return route.fulfill({contentType:asset.endsWith('.css')?'text/css':'text/javascript',body:await readFile(resolve(depsRoot,asset))});
  if(request.resourceType()==='image')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2O70AAAAASUVORK5CYII=','base64')});
  blockedServices.push(url.origin+url.pathname);
  return route.abort('blockedbyclient');
});
const geometry={type:'Polygon',coordinates:[[[-104.942,39.579],[-104.936,39.579],[-104.936,39.584],[-104.942,39.584],[-104.942,39.579]]]};
const home=(id,address,lat,lng,extra={})=>({id,address,baseAddress:address,lat,lng,included:true,avoid:false,territoryId:'qa-1',unit:'',unitCount:1,...extra});
const homes=[
  home('uploaded','100 Example Street, Example City, CO 80000',39.5800,-104.9400,{source:'Bulk address workset — Browser QA',bulkImported:true,bulkBatchIds:['qa-upload'],bulkBatchNames:['Browser QA'],bulkBatchId:'qa-upload',bulkBatchName:'Browser QA'}),
  home('automatic-copy','100 Example St, Example City, CO 80000',39.58001,-104.94001,{source:'County GIS address point'}),
  home('manual','102 Example St, Example City, CO 80000',39.5804,-104.9395,{source:'Manual missing address — Example geocoder',manualGap:true}),
  home('unknown','104 Example St, Example City, CO 80000',39.5808,-104.9390,{source:''}),
  home('avoid','106 Example St, Example City, CO 80000',39.5812,-104.9385,{source:'County GIS address point',avoid:true,included:false,territoryId:null,avoidTerritoryId:'qa-1'}),
  home('unit-1','108 Example St Apt 1, Example City, CO 80000',39.5815,-104.9380,{source:'Imported CSV / GeoJSON',unit:'1'}),
  home('unit-2','108 Example St Apt 2, Example City, CO 80000',39.5815,-104.9380,{source:'Imported CSV / GeoJSON',unit:'2'}),
  home('automatic-unique','110 Example St, Example City, CO 80000',39.5818,-104.9375,{source:'Colorado Public Parcel Situs Address'}),
  home('outside-copy','100 Example St, Example City, CO 80000',39.5900,-104.9400,{source:'County GIS address point',territoryId:null})
];
const fixture={houses:homes,geometry,territories:[{id:'qa-1',name:'Browser QA Territory',geometry,manualBoundary:true,colorIndex:0,houseIds:homes.filter(h=>h.territoryId==='qa-1').map(h=>h.id)}]};
const readState=()=>page.evaluate(()=>addressControlsTestState());
const waitRender=()=>page.waitForTimeout(180);
function assertSavedRows(actual,expected,message){
  assert.deepEqual(actual.map(row=>row.id).sort(),expected.map(row=>row.id).sort(),message);
  for(const row of expected){
    const loaded=actual.find(item=>item.id===row.id);
    // Loading adds standard defaults to sparse fixture rows. Every authored
    // value must survive, and the ID comparison above rejects extra rows.
    assert.deepEqual(Object.fromEntries(Object.keys(row).map(key=>[key,loaded[key]])),row,message);
  }
}
async function ready(){
  await page.waitForFunction(only=>window.__denverTerritoryPlannerAPI?.isAdmin() && window.seedAddressControlsTest && (only || window.__denverDuplicateReview?.scanBoundary) && document.getElementById('toggleAutomaticAddressesButton') && document.getElementById('hallAddressSaveButton') && __denverTerritoryPlannerAPI.getSavedRecordsStatus()==='ready',visibilityOnly,{timeout:45000});
}
async function assertSettledPrefixes(expected,{startup=false}={}){
  await page.waitForFunction(()=>document.getElementById('territoryWorkflowCard') && document.getElementById('bulkPrefix') && document.querySelector('.prefix-auto-note'));
  // Workflow and flexible-grouping enhancements schedule refreshes through
  // 3.5 seconds after initialization; assert after the last delayed writer.
  await page.waitForTimeout(startup?3700:250);
  const assertBoth=async phase=>{
    assert.equal(await page.locator('#territoryPrefix').inputValue(),expected,`Main prefix stays ${expected} ${phase}`);
    assert.equal(await page.locator('#bulkPrefix').inputValue(),expected,`Workset prefix stays ${expected} ${phase}`);
    for(const selector of ['#groupingMethod','#bulkMethod']){
      assert.equal(await page.locator(`${selector} option[value="radius"]`).count(),0,`Obsolete all-address radius grouping stays unavailable ${phase}`);
      assert.ok(['compact','street'].includes(await page.locator(selector).inputValue()),`Shared uploaded-aware grouping remains selected ${phase}`);
    }
    assert.equal(await page.locator('#automaticGroupingSource').inputValue(),'uploaded',`Delayed enhancements preserve the uploaded-only default ${phase}`);
  };
  await assertBoth('after initialization and selection settle');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('territory-planner:data')));
  await page.waitForTimeout(250);
  await assertBoth('after a subsequent planner data refresh');
}
async function assertEditHandlesReachable(label){
  // A visible toolbar alone does not prove editing works. Every real Leaflet
  // corner and midpoint must fit in the visible map and receive pointer input.
  await page.waitForFunction(()=>{
    const map=document.getElementById('map').getBoundingClientRect();
    const handles=[...document.querySelectorAll('.leaflet-editing-icon')];
    return handles.length>0 && handles.every(handle=>{
      const box=handle.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
      return box.left>=Math.max(0,map.left) && box.right<=Math.min(innerWidth,map.right)
        && box.top>=Math.max(0,map.top) && box.bottom<=Math.min(innerHeight,map.bottom)
        && handle.contains(document.elementFromPoint(x,y));
    });
  },null,{timeout:10000}).catch(async error=>{
    console.error(JSON.stringify({label,editingHandles:await page.locator('.leaflet-editing-icon').evaluateAll(handles=>handles.map(handle=>{
      const box=handle.getBoundingClientRect(),top=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
      return {x:box.left,y:box.top,width:box.width,height:box.height,receivesPointer:handle.contains(top),cover:top?.id||top?.className||top?.tagName||null};
    }))},null,2));
    throw error;
  });
  assert.equal(await page.locator('#territoryEditActions').isVisible(),true,label);
}
async function dragTopCorner(){
  const point=await page.locator('.leaflet-editing-icon').evaluateAll(handles=>handles
    .filter(handle=>Number(getComputedStyle(handle).opacity)>.9)
    .map(handle=>{const box=handle.getBoundingClientRect();return{x:box.left+box.width/2,y:box.top+box.height/2};})
    .sort((a,b)=>a.y-b.y||a.x-b.x)[0]);
  assert.ok(point,'A solid editable corner is available');
  await page.mouse.move(point.x,point.y);await page.mouse.down();
  await page.mouse.move(point.x+18,point.y+18,{steps:8});await page.mouse.up();
}
async function scan(){
  await page.locator('#scanBoundaryAddressesButton').click();
  await page.waitForFunction(()=>document.querySelector('#duplicateScanResults [data-duplicate-group]'));
}
async function remove(){
  await page.locator('#applyDuplicateCleanup').click();
  await page.waitForFunction(()=>!__denverTerritoryPlannerAPI.getHouses().some(h=>h.id==='automatic-copy'));
  await waitRender();
}
try{
  await page.goto(baseUrl+'/territories/?hall=qa-meeting',{waitUntil:'domcontentloaded'});await ready();
  if(manualDrawingOnly){
    manualDrawingChecks=await verifyManualTerritoryDrawing({page,ready,waitRender,readState,output,setPrompt:value=>{promptAnswer=value;}});
  }else{
  await page.evaluate(data=>seedAddressControlsTest(data),fixture);await waitRender();
  assert.equal(await page.locator('#toggleAutomaticAddressesButton').isVisible(),true,'The control stays above the map without expanding menus');
  assert.equal(await page.evaluate(()=>Boolean(document.getElementById('addressVisibilityToolbar').compareDocumentPosition(document.querySelector('.map-card')) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
  const original=await readState();
  assert.ok(original.markers.includes('automatic-copy'));
  await page.locator('#toggleAutomaticAddressesButton').click();await waitRender();
  let state=await readState();
  for(const id of ['uploaded','manual','unknown','avoid','unit-1','unit-2'])assert.ok(state.markers.includes(id),`${id} stays visible`);
  for(const id of ['automatic-copy','automatic-unique','outside-copy']){assert.ok(!state.markers.includes(id),`${id} marker is hidden`);assert.ok(!state.directory.includes(id),`${id} directory row is hidden`);}
  assert.deepEqual(state.houses,original.houses,'Hiding does not mutate any address or assignment');
  await page.evaluate(()=>{const map=__denverTerritoryPlannerAPI.getMap();map.setZoom(17,{animate:false});map.panBy([50,20],{animate:false});});await waitRender();
  state=await readState();assert.ok(!state.markers.includes('automatic-copy'),'Pan and zoom cannot bring hidden automatic markers back');
  await page.evaluate(()=>{__denverTerritoryPlannerAPI.getHouses().push({id:'later-gis',address:'112 Example St, Example City, CO 80000',lat:39.582,lng:-104.938,source:'County assessor',included:true,avoid:false,territoryId:null});__denverTerritoryPlannerAPI.render();});await waitRender();
  state=await readState();assert.ok(state.houses.some(h=>h.id==='later-gis'));assert.ok(!state.markers.includes('later-gis'));assert.ok(!state.directory.includes('later-gis'));
  await page.locator('#toggleAutomaticAddressesButton').click();await waitRender();state=await readState();assert.ok(state.markers.includes('automatic-copy'));assert.ok(state.markers.includes('later-gis'));assert.ok(state.directory.includes('later-gis'));
  await page.locator('#toggleAutomaticAddressesButton').click();await waitRender();
  if(!visibilityOnly){
  await scan();
  assert.equal(await page.locator('#applyDuplicateCleanup').isVisible(),true,'Scanning expands the review despite minimized menus');
  assert.equal(await page.locator('#duplicateScanResults [data-duplicate-group]').count(),1);
  assert.equal(await page.locator('[data-dup-keep]').first().inputValue(),'0','Uploaded copy is the default keeper');
  assert.equal((await readState()).houses.length,10,'Scanning is read-only');
  acceptDialogs=false;await page.locator('#applyDuplicateCleanup').click();await waitRender();assert.equal((await readState()).houses.length,10,'Cancel retains every address');acceptDialogs=true;
  await remove();state=await readState();assert.equal(state.houses.length,9);assert.ok(state.houses.some(h=>h.id==='outside-copy'),'An outside copy is not removed');assert.ok(state.houses.some(h=>h.id==='unit-1')&&state.houses.some(h=>h.id==='unit-2'));
  assert.equal(state.houses.find(h=>h.id==='avoid').avoid,true);
  assert.ok(state.territories[0].houseIds.includes('uploaded'));assert.ok(!state.territories[0].houseIds.includes('automatic-copy'));
  await page.locator('#undoBoundaryDuplicateCleanup').click();await waitRender();assert.ok((await readState()).houses.some(h=>h.id==='automatic-copy'),'Undo restores the removed copy');

  await scan();await remove();
  await page.evaluate(()=>{__denverTerritoryPlannerAPI.getHouses().find(h=>h.id==='manual').address='102 Corrected Example St, Example City, CO 80000';__denverTerritoryPlannerAPI.render();});await waitRender();
  // API guard is checked directly because the UI may proactively disable stale undo.
  const undoError=await page.evaluate(async()=>{try{await __denverTerritoryPlannerAPI.meetingSessionManager.undoBoundaryDuplicateCleanup();return '';}catch(error){return error.message;}});
  assert.match(undoError,/changed|cannot|again|undo/i);assert.equal((await readState()).houses.length,9);

  await page.screenshot({path:resolve(output,'desktop-cleanup.png'),fullPage:true});
  const saved=await page.evaluate(()=>__denverTerritoryPlannerAPI.meetingSessionManager.save('Address Controls Browser QA'));
  assert.ok(saved,'Complete work saves in the isolated store');
  const beforeReload=await readState();
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.waitForFunction(()=>__denverTerritoryPlannerAPI.getHouses().length>0,null,{timeout:15000});await waitRender();
  state=await readState();
  assert.equal(state.houses.length,beforeReload.houses.length,'Reload preserves cleaned address count');
  assert.ok(!state.houses.some(h=>h.id==='automatic-copy'),'Removed copy does not return after save/reopen');
  assert.ok(state.houses.some(h=>h.id==='outside-copy'));assert.equal(state.houses.find(h=>h.id==='avoid').avoid,true);
  assert.equal(await page.locator('#toggleAutomaticAddressesButton').textContent(),'Show automatically loaded addresses','Visibility preference survives reload');
  assert.ok(!state.directory.includes('later-gis'));assert.ok(state.directory.includes('uploaded'));

  // Exercise deletion through the actual saved-territory edit screen, including
  // the retained older plan and the real complete-session save/reopen path.
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  await page.locator('#showAllSavedTerritories').click();
  await page.locator('#savedTerritoriesList [data-saved-index]').filter({hasText:'Browser QA Territory'}).click();
  await page.locator('#editSavedTerritory').click();
  await page.locator('#deleteEditingTerritoryButton').waitFor({state:'visible'});
  const beforeDelete=await readState();
  assert.equal(beforeDelete.editingTerritory,'qa-1');assert.ok(beforeDelete.editLayerCount>0);
  await page.locator('#deleteEditingTerritoryButton').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(output,'desktop-delete-territory.png')});
  await page.setViewportSize({width:390,height:844});await waitRender();
  await page.locator('#deleteEditingTerritoryButton').scrollIntoViewIfNeeded();
  assert.ok(await page.locator('#deleteEditingTerritoryButton').evaluate(button=>{const bounds=button.getBoundingClientRect();return bounds.left>=0&&bounds.right<=innerWidth+1;}),'Delete Territory fits the mobile viewport');
  // The editing toast briefly overlays the map after opening the editor. Wait
  // for the real hit target instead of depending on the toast timer's phase.
  await page.waitForFunction(()=>{
    const button=document.getElementById('deleteEditingTerritoryButton');
    const box=button.getBoundingClientRect(), toolbar=document.getElementById('territoryEditActions').getBoundingClientRect();
    return box.top>=toolbar.top && box.bottom<=toolbar.bottom && button.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
  },null,{timeout:10000});
  await page.screenshot({path:resolve(output,'mobile-delete-territory.png')});
  acceptDialogs=false;await page.locator('#deleteEditingTerritoryButton').click();await waitRender();
  state=await readState();
  assert.deepEqual(state.houses,beforeDelete.houses,'Cancel preserves every address');
  assert.deepEqual(state.territories,beforeDelete.territories,'Cancel retains the territory');
  assert.equal(state.editingTerritory,'qa-1');assert.equal(state.editLayerCount,beforeDelete.editLayerCount);
  acceptDialogs=true;await page.locator('#deleteEditingTerritoryButton').click();await waitRender();
  state=await readState();
  assert.equal(state.territories.length,0);assert.equal(state.editingTerritory,null);assert.equal(state.editLayerCount,0);
  assert.equal(await page.locator('#territoryEditActions').isVisible(),false,'Deletion closes the boundary editor');
  const released=beforeDelete.houses.map(h=>({...h,...(h.territoryId==='qa-1'?{territoryId:null}:{}),...(h.avoidTerritoryId==='qa-1'?{avoidTerritoryId:null}:{})}));
  assert.deepEqual(state.houses,released,'Deletion retains all addresses and Do Not Visit flags');
  assert.ok(state.removedTerritoryNames.includes('BROWSER QA TERRITORY'));
  await page.locator('#showAllSavedTerritories').click();
  await page.waitForFunction(()=>!document.querySelector('#savedTerritoriesList [data-saved-index]') && document.getElementById('savedTerritoriesStatus').textContent.includes('SAVE YOUR WORK'));
  const beforeDeletionSave=(await readState()).planId;
  await page.locator('#saveChosenLocationSet').click();
  await page.waitForFunction(previous=>addressControlsTestState().planId && addressControlsTestState().planId!==previous,beforeDeletionSave);
  assert.equal((await readState()).territories.length,0,'Saving cannot restore the historical territory');
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.waitForFunction(()=>__denverTerritoryPlannerAPI.getHouses().length>0,null,{timeout:15000});await waitRender();
  state=await readState();assert.equal(state.territories.length,0,'Reopening keeps the territory deleted');
  assert.deepEqual(state.houses,released,'Reopening retains all released addresses and protection flags');
  assert.ok(state.removedTerritoryNames.includes('BROWSER QA TERRITORY'));
  await page.locator('#showAllSavedTerritories').click();
  await page.waitForFunction(()=>document.getElementById('savedTerritoriesStatus')?.textContent.includes('SAVE YOUR WORK'));
  assert.equal(await page.locator('#savedTerritoriesList [data-saved-index]').count(),0,'Historical library versions stay out of the deleted session');

  // Start the congregation checks with a fresh fake store. No real addresses,
  // records, GIS services, or geocoding requests are used by this browser test.
  await page.evaluate(()=>__addressControlsIsolatedStore.reset());
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption('Browser QA Congregation');
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  const csvHeader='TerritoryID,TerritoryNumber,Category,Number,Street,ApartmentNumber,Suburb,PostalCode,State,Notes';
  const csvRows=Array.from({length:326},(_,i)=>`qa-${Math.floor(i/22)},${Math.floor(i/22)+1},Residential,${1000+Math.floor(i/160)},Example ${String(i%160).padStart(3,'0')} Street,,Example City,80000,CO,`);
  const syntheticCsv=[csvHeader,...csvRows].join('\n');
  await page.locator('#bulkPaste').fill(syntheticCsv);
  await page.locator('#bulkRead').click();
  await page.waitForFunction(()=>document.getElementById('bulkPreview')?.textContent.includes('326 unique addresses ready'));
  assert.equal(await page.locator('#bulkImport').isDisabled(),false);
  assert.equal((await readState()).houses.length,0,'Reading the CSV only previews its addresses');
  await page.locator('#congregationSelect').selectOption('Second QA Congregation');await waitRender();
  assert.equal((await readState()).congregation,'Second QA Congregation');
  assert.equal(await page.locator('#bulkPreview').isVisible(),false,'A pending preview cannot move to another congregation');
  assert.equal(await page.locator('#bulkImport').isDisabled(),true);
  assert.equal(await page.locator('#bulkPaste').inputValue(),'');

  const firstCongregation='Browser QA Congregation',secondCongregation='Second QA Congregation';
  const firstHomes=[
    home('first-home','500 Shared Example Street, Example City, CO 80000',39.581,-104.939,{territoryId:'first-territory',source:'Imported CSV / GeoJSON'}),
    home('first-unassigned','502 First Example Street, Example City, CO 80000',39.5812,-104.939,{territoryId:null,source:'Imported CSV / GeoJSON'}),
    home('first-avoid','504 First Example Street, Example City, CO 80000',39.5814,-104.939,{territoryId:null,avoidTerritoryId:'first-territory',avoid:true,included:false,source:'Imported CSV / GeoJSON'})
  ];
  const firstFixture={congregation:firstCongregation,houses:firstHomes,geometry,territories:[{
    id:'first-territory',name:'T-01',congregation:firstCongregation,geometry,manualBoundary:true,colorIndex:0,houseIds:['first-home']
  }]};
  await page.evaluate(data=>seedAddressControlsTest(data),firstFixture);await waitRender();
  const firstSaved=await page.evaluate(()=>__denverTerritoryPlannerAPI.meetingSessionManager.save('First congregation work'));
  assert.ok(firstSaved);const firstSavedState=await readState();
  assert.equal(firstSavedState.sessionScope,'congregation');
  assert.equal(firstSavedState.congregation,firstCongregation);assert.equal(firstSavedState.territories.length,1);
  await page.locator('#congregationSelect').selectOption(secondCongregation);
  await page.waitForFunction(()=>addressControlsTestState().congregation==='Second QA Congregation');await waitRender();
  state=await readState();assert.equal(state.houses.length,0,'A new congregation starts with its own empty address set');assert.equal(state.territories.length,0);
  const secondHomes=[
    home('second-home','500 Shared Example Street, Example City, CO 80000',39.581,-104.939,{territoryId:'second-territory',source:'Imported CSV / GeoJSON'}),
    home('second-unassigned','502 Second Example Street, Example City, CO 80000',39.582,-104.938,{territoryId:null,source:'Imported CSV / GeoJSON'})
  ];
  const secondFixture={congregation:secondCongregation,houses:secondHomes,geometry,territories:[{
    id:'second-territory',name:'T-01',congregation:secondCongregation,geometry,manualBoundary:true,colorIndex:1,houseIds:['second-home']
  }]};
  await page.evaluate(data=>seedAddressControlsTest(data),secondFixture);await waitRender();
  const secondSaved=await page.evaluate(()=>__denverTerritoryPlannerAPI.meetingSessionManager.save('Second congregation work'));
  assert.ok(secondSaved);assert.notEqual(secondSaved,firstSaved);
  const secondSavedState=await readState();
  assert.equal(secondSavedState.sessionScope,'congregation');assert.equal(secondSavedState.territories.length,1);
  assert.deepEqual(secondSavedState.houses.map(h=>h.id).sort(),['second-home','second-unassigned']);
  assert.equal(secondSavedState.territories[0].name,'T-01','Both congregations may use the same territory number');

  await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,firstSaved);
  state=await readState();assert.equal(state.congregation,firstCongregation);
  assertSavedRows(state.houses,firstSavedState.houses,'First congregation addresses survive switching');assertSavedRows(state.territories,firstSavedState.territories,'First congregation territories survive switching');
  assert.equal(state.houses.find(h=>h.id==='first-avoid').avoid,true);
  await page.locator('#congregationSelect').selectOption(secondCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,secondSaved);
  state=await readState();assertSavedRows(state.houses,secondSavedState.houses,'Second congregation addresses survive switching');assertSavedRows(state.territories,secondSavedState.territories,'Second congregation territories survive switching');

  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption(secondCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,secondSaved);
  state=await readState();assert.equal(state.congregation,secondCongregation);
  assertSavedRows(state.houses,secondSavedState.houses,'Second congregation addresses survive a page reload');assert.equal(state.territories[0].id,'second-territory');
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  await page.locator('#showAllSavedTerritories').click();
  await page.waitForFunction(()=>document.querySelectorAll('#savedTerritoriesList [data-saved-index]').length===1);
  assert.equal(await page.locator('#savedCongregationView').inputValue(),'selected');
  await page.locator('#savedTerritoriesList [data-saved-index]').first().click();
  await page.waitForFunction(()=>!document.getElementById('scanSelectedDuplicates').disabled);
  assert.match(await page.locator('#duplicateAutoStatus').textContent(),/^T-01:/,'The selected congregation can check its own territory');
  await page.locator('#savedCongregationView').selectOption('all');
  await page.waitForFunction(()=>document.querySelectorAll('#savedTerritoriesList [data-saved-index]').length===2);
  assert.equal(await page.locator('#scanSelectedDuplicates').isDisabled(),true,'All-congregation view clears the previously selected duplicate checker');
  assert.equal(await page.locator('#duplicateScanResults').textContent(),'');
  assert.equal(await page.locator('#applyDuplicateCleanup').isVisible(),false);
  const headings=await page.locator('#savedTerritoriesList h3,#savedTerritoriesList h4,#savedTerritoriesList [role="heading"]').allTextContents();
  assert.ok(headings.some(text=>text.includes(firstCongregation)));assert.ok(headings.some(text=>text.includes(secondCongregation)));
  const beforeAllPreview=await readState();
  await page.locator('#savedTerritoriesList [data-saved-index]').first().click();
  assert.ok(await page.locator('#editSavedTerritory').count()===0 || await page.locator('#editSavedTerritory').isDisabled(),'The all-congregation view is read only');
  assert.equal(await page.locator('#scanSelectedDuplicates').isDisabled(),true,'Previewing another congregation does not select it for cleanup');
  assert.equal(await page.locator('#resolveTerritoryPdfDuplicates').isVisible(),false,'Read-only details do not expose duplicate cleanup');
  assert.deepEqual((await readState()).houses,beforeAllPreview.houses);
  await page.screenshot({path:resolve(output,'congregation-library.png'),fullPage:true});
  await page.locator('#savedCongregationView').selectOption('selected');

  // Saved preview cancellation keeps the current workspace. Opening the editor
  // hides the read-only map preview, so its overlay cannot cover drag handles.
  await page.locator('#savedTerritoriesList [data-saved-index]').first().click();
  assert.equal(await page.locator('#savedTerritoryDetail .saved-readonly-chip').textContent(),'Saved preview');
  const beforeEditPreview=await readState();
  acceptDialogs=false;await page.locator('#editSavedTerritory').click();
  await page.waitForFunction(()=>document.getElementById('savedTerritoryEditMessage')?.textContent.includes('No territory was opened'));
  assert.deepEqual(await readState(),beforeEditPreview,'Canceling the saved-version choice leaves the workspace untouched');
  assert.equal(await page.locator('#savedTerritoriesPanel').isVisible(),true,'Canceled editing retains the saved preview');
  acceptDialogs=true;await page.locator('#editSavedTerritory').click();
  await page.locator('#territoryEditActions').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.getElementById('savedTerritoriesPanel').hidden);
  await assertEditHandlesReachable('Saved-territory handles remain reachable');
  await page.locator('#cancelTerritoryBoundaryEditButton').click();

  // Include data authored after the saved preview, then edit the current copy.
  // Ordinary saving must retain notes, extension fields and unmapped rows too.
  await page.evaluate(()=>{
    const api=__denverTerritoryPlannerAPI;
    const existing=api.getHouses().find(h=>h.id==='second-home');
    existing.notes='Keep this note while editing the territory';
    existing.uploadReference={sheet:'Synthetic second congregation',row:7};
    api.getHouses().push({id:'second-unmapped',address:'700 Unmapped Example Street, Example City, CO 80000',
      lat:null,lng:'',territoryId:null,congregation:api.getSelectedCongregation(),included:true,avoid:false,
      source:'Imported CSV / GeoJSON',notes:'Awaiting a map match',uploadReference:{sheet:'Synthetic second congregation',row:8}});
    api.render();
  });await waitRender();
  // The current congregation has a discoverable edit list even with every
  // other planning panel minimized; no saved-map preview is required.
  await page.getByRole('button',{name:'Minimize all',exact:true}).click();
  assert.equal(await page.locator('#currentTerritoriesCard').getAttribute('hidden'),null);
  assert.equal(await page.locator('#currentTerritoriesCard .planner-menu-toggle').getAttribute('aria-expanded'),'false');
  await page.getByRole('button',{name:'Edit territories',exact:true}).click();
  assert.equal(await page.locator('#currentTerritoriesCard [data-territory-boundary]').count(),1);
  assert.equal(await page.locator('#currentTerritoriesCard [data-territory-boundary]').getAttribute('data-territory-boundary'),'second-territory','Only this congregation is offered for editing');
  const beforeCurrentEdit=await readState();
  await page.locator('#currentTerritoriesCard [data-territory-boundary]').click();
  await assertEditHandlesReachable('Desktop corners are not covered by the edit controls');
  await dragTopCorner();
  await page.locator('#cancelTerritoryBoundaryEditButton').click();
  assert.deepEqual((await readState()).houses,beforeCurrentEdit.houses,'Cancel preserves current addresses');
  assert.deepEqual((await readState()).territories,beforeCurrentEdit.territories,'Cancel discards the dragged boundary');

  await page.setViewportSize({width:390,height:844});await waitRender();
  await page.locator('#currentTerritoriesCard [data-territory-boundary]').click();
  await assertEditHandlesReachable('Mobile editor scrolls to the map and exposes all boundary handles');
  await page.screenshot({path:resolve(output,'mobile-current-territory-edit.png')});
  await dragTopCorner();
  await page.locator('#saveTerritoryBoundaryEditButton').click();
  await page.waitForFunction(()=>!addressControlsTestState().editingTerritory);
  const afterBoundaryEdit=await readState();
  assert.notDeepEqual(afterBoundaryEdit.territories[0].geometry,beforeCurrentEdit.territories[0].geometry,'Dragging and saving updates the boundary');
  assert.deepEqual(afterBoundaryEdit.houses.map(h=>h.id).sort(),beforeCurrentEdit.houses.map(h=>h.id).sort(),'Editing retains every current address');
  assert.ok(afterBoundaryEdit.houses.every(h=>h.congregation===secondCongregation),'Editing preserves congregation ownership');
  assert.equal(afterBoundaryEdit.territories[0].id,'second-territory');
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  promptAnswer='Edited second congregation';await page.locator('#savePlanButton').click();
  await page.waitForFunction(id=>addressControlsTestState().planId&&addressControlsTestState().planId!==id,secondSaved);
  const editedSecondState=await readState(),editedSecondPlan=editedSecondState.planId;
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption(secondCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,editedSecondPlan);
  assertSavedRows((await readState()).houses,editedSecondState.houses,'Edited addresses survive save/reload');
  assertSavedRows((await readState()).territories,editedSecondState.territories,'Edited geometry survives save/reload');
  const afterEditReload=await readState();
  assert.equal(afterEditReload.houses.find(h=>h.id==='second-home').notes,'Keep this note while editing the territory');
  assert.deepEqual(afterEditReload.houses.find(h=>h.id==='second-home').uploadReference,{sheet:'Synthetic second congregation',row:7});
  assert.equal(afterEditReload.houses.find(h=>h.id==='second-unmapped').lat,null);
  assert.equal(afterEditReload.houses.find(h=>h.id==='second-unmapped').lng,'');
  assert.equal(afterEditReload.houses.find(h=>h.id==='second-unmapped').notes,'Awaiting a map match');
  await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,firstSaved);
  assertSavedRows((await readState()).houses,firstSavedState.houses,'Editing another congregation preserves homes and do-not-call warnings');
  assertSavedRows((await readState()).territories,firstSavedState.territories,'Editing another congregation preserves its territory');
  await page.locator('#congregationSelect').selectOption(secondCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,editedSecondPlan);
  await page.setViewportSize({width:1440,height:1000});await waitRender();
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  promptAnswer='Address Controls Browser QA';

  promptAnswer='Third QA Congregation';
  await page.locator('#addCongregationButton').click();
  await page.waitForFunction(()=>addressControlsTestState().congregation==='Third QA Congregation');
  state=await readState();assert.equal(state.houses.length,0);assert.equal(state.territories.length,0);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.waitForFunction(()=>[...document.querySelectorAll('#congregationSelect option')].some(option=>option.value==='Third QA Congregation'));
  await page.locator('#congregationSelect').selectOption('Third QA Congregation');await waitRender();
  state=await readState();assert.equal(state.congregation,'Third QA Congregation');assert.equal(state.houses.length,0);assert.equal(state.territories.length,0);
  promptAnswer='Address Controls Browser QA';

  // Reproduce the legacy location-17 failure: an unscoped Eastlake save holds
  // its new uploads and earlier untagged Northglenn territories with shared IDs.
  // The store, homes, boundaries and congregation records below are all fake.
  await page.evaluate(()=>__addressControlsIsolatedStore.reset());
  const legacyNorth='Northglenn',legacyEast='Eastlake Spanish - Thornton';
  const northHomes=[
    home('legacy-north-home-1','600 Legacy Example St, Example City, CO 80000',39.5800,-104.9400,{territoryId:'legacy-north',source:'Imported CSV / GeoJSON',notes:'Keep this earlier Northglenn note'}),
    home('legacy-north-home-2','602 Legacy Example St Apt 2, Example City, CO 80000',39.5804,-104.9395,{territoryId:'legacy-north',source:'Imported CSV / GeoJSON',unit:'2'})
  ];
  const northAvoid=home('legacy-north-avoid','604 Legacy Example St, Example City, CO 80000',39.5808,-104.9390,
    {territoryId:null,avoidTerritoryId:null,avoid:true,included:false,congregation:legacyNorth,source:'Do not visit list',notes:'Keep protected for Northglenn'});
  const eastHomes=[
    home('legacy-east-home','700 New Example St, Example City, CO 80000',39.5812,-104.9385,{territoryId:'legacy-east',source:'Bulk address workset — New Eastlake upload',bulkImported:true,bulkBatchId:'eastlake-start-over',bulkBatchIds:['eastlake-start-over']}),
    home('legacy-east-unassigned','702 New Example St, Example City, CO 80000',39.5815,-104.9380,{territoryId:null,source:'Bulk address workset — New Eastlake upload',bulkImported:true,bulkBatchId:'eastlake-start-over',bulkBatchIds:['eastlake-start-over']})
  ];
  const northTerritory={id:'legacy-north',name:'Legacy Northglenn Territory',geometry,manualBoundary:true,colorIndex:0,houseIds:northHomes.map(h=>h.id)};
  const eastTerritory={id:'legacy-east',name:'Legacy Eastlake Territory',geometry,manualBoundary:true,colorIndex:1,houseIds:['legacy-east-home']};
  const legacyEntries=[['halls/17',{name:'Legacy Shared Meeting QA',address:'17 Example Plaza',lat:39.581,lng:-104.939,congregations:[legacyNorth,legacyEast],markerLabel:'17',customLocation:true}]];
  const seedLegacyPlan=(id,congregation,territoryRows,houseRows,updatedAt)=>{
    legacyEntries.push([`reviews/${id}`,{recordType:'territory-plan',hallId:'17',hallName:'Legacy Shared Meeting QA',congregation,saveKind:'work',
      planName:id,updatedAt,createdAt:updatedAt,territoryPrefix:'T',territories:territoryRows,territoryCount:territoryRows.length,
      houseCount:houseRows.length,chunkIds:[`${id}-chunk`],addressSetMode:true,boundary:geometry}]);
    legacyEntries.push([`reviews/${id}-chunk`,{recordType:'territory-plan-chunk',planId:id,chunkIndex:0,houses:houseRows}]);
  };
  seedLegacyPlan('legacy-north-earlier',legacyNorth,[northTerritory],[...northHomes,northAvoid],'2026-01-01T00:00:00.000Z');
  seedLegacyPlan('legacy-east-mixed',legacyEast,[northTerritory,eastTerritory],[...northHomes,...eastHomes],'2026-02-01T00:00:00.000Z');
  legacyEntries.push(['reviews/legacy-east-boundary',{recordType:'territory-boundary',hallId:'17',congregation:legacyEast,
    name:'Earlier Eastlake boundary',meetingPlaceBoundary:true,boundary:geometry,updatedAt:'2026-03-01T00:00:00.000Z'}]);
  await page.evaluate(entries=>__addressControlsIsolatedStore.seed(entries),legacyEntries);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('17');await page.locator('#congregationSelect').selectOption(legacyEast);
  await page.waitForFunction(()=>addressControlsTestState().planId==='legacy-east-mixed');
  state=await readState();assert.equal(state.territories.length,2);assert.equal(state.houses.length,4);
  await assertSettledPrefixes('KH17-ES',{startup:true});
  const unsavedLegacyHome=home('legacy-unsaved-unmapped','704 Pending Example St, Example City, CO 80000',null,'',
    {territoryId:null,source:'Imported CSV / GeoJSON',notes:'Unsaved shared-session note must survive recovery'});
  await page.evaluate(row=>addUnsavedLegacyCaptureTest(row),unsavedLegacyHome);
  await page.locator('#organizeCongregationsButton').click();
  await page.waitForFunction(()=>document.querySelectorAll('#congregationOrganizationRows [data-organization-group]').length===2);
  const oldNorthRow=page.locator('[data-organization-group]').filter({hasText:'Legacy Northglenn Territory'});
  await oldNorthRow.locator('[data-organization-select]').check();
  await page.locator('#congregationOrganizationDestination').selectOption(legacyNorth);
  await page.locator('#congregationOrganizationRename').check();
  await page.locator('#congregationOrganizationReviewMove').click();
  await page.locator('#congregationOrganizationPreview').waitFor({state:'visible'});
  assert.match(await page.locator('#congregationOrganizationPreviewContent').innerText(),/KH17-NG-01/);
  assert.equal((await readState()).territories.length,2,'Reviewing the separation does not modify current or saved work');
  const beforeFailedOrganization=await readState();
  const beforePublishedRecords=await page.evaluate(()=>__addressControlsIsolatedStore.read().filter(([,record])=>record.recordType!=='territory-plan-chunk'));
  await page.evaluate(()=>__addressControlsIsolatedStore.failNextOrganizationPublish());
  await page.locator('#congregationOrganizationSave').click();
  await page.waitForFunction(()=>document.getElementById('congregationOrganizationStatus').textContent.includes('QA simulated final organization publish failure'));
  assert.deepEqual(await readState(),beforeFailedOrganization,'A failed final publish keeps the complete unsaved legacy session unchanged');
  assert.deepEqual(await page.evaluate(()=>__addressControlsIsolatedStore.read().filter(([,record])=>record.recordType!=='territory-plan-chunk')),beforePublishedRecords,
    'Staging cannot publish partial workspaces, recovery plans, or keep choices before the final batch succeeds');
  await page.locator('#congregationOrganizationSave').click();
  await page.waitForFunction(()=>document.getElementById('congregationOrganizationStatus').textContent.includes('Territories saved under their congregation names'));
  state=await readState();assert.deepEqual(state.territories.map(t=>t.id),['legacy-east']);
  assert.deepEqual(state.houses.map(h=>h.id).sort(),eastHomes.map(h=>h.id).sort(),'Moving the earlier territory leaves Eastlake uploads in their original workspace');
  await page.locator('#congregationOrganizationResetCongregation').selectOption(legacyEast);
  await page.locator('#congregationOrganizationReviewReset').click();
  await page.locator('#congregationOrganizationPreview').waitFor({state:'visible'});
  assert.match(await page.locator('#congregationOrganizationPreviewContent').innerText(),/Legacy Eastlake Territory/);
  assert.doesNotMatch(await page.locator('#congregationOrganizationPreviewContent').innerText(),/Legacy Northglenn Territory/);
  await page.locator('#congregationOrganizationSave').click();
  await page.waitForFunction(()=>document.getElementById('congregationOrganizationStatus').textContent.includes('ready for a fresh address upload'));
  await page.screenshot({path:resolve(output,'legacy-congregation-reset.png'),fullPage:true});
  await page.locator('#congregationOrganizationClose').click();
  state=await readState();assert.equal(state.congregation,legacyEast);assert.equal(state.houses.length,0);assert.equal(state.territories.length,0);assert.equal(state.boundary,null);
  const eastResetPlan=state.planId;assert.ok(eastResetPlan && eastResetPlan!=='legacy-east-mixed');
  assert.equal(state.territoryPrefix,'KH17-ES');
  await assertSettledPrefixes('KH17-ES');
  await page.locator('#congregationSelect').selectOption(legacyNorth);
  await page.waitForFunction(()=>addressControlsTestState().territories.some(t=>t.name==='KH17-NG-01'));
  state=await readState();assert.equal(state.territoryPrefix,'KH17-NG');assert.equal(state.territories.length,1);
  await assertSettledPrefixes('KH17-NG');
  assert.deepEqual(state.houses.map(h=>h.id).sort(),[...northHomes,northAvoid].map(h=>h.id).sort());
  assert.equal(state.houses.find(h=>h.id==='legacy-north-home-1').notes,'Keep this earlier Northglenn note');
  assert.equal(state.houses.find(h=>h.id==='legacy-north-home-2').unit,'2');
  assert.equal(state.houses.find(h=>h.id==='legacy-north-avoid').avoid,true);assert.equal(state.houses.find(h=>h.id==='legacy-north-avoid').included,false);
  assert.ok(state.houses.every(h=>h.congregation===legacyNorth));
  const northSeparated=state;
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('17');await page.locator('#congregationSelect').selectOption(legacyEast);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,eastResetPlan);
  state=await readState();assert.equal(state.houses.length,0);assert.equal(state.territories.length,0);assert.equal(state.boundary,null,'An earlier approved boundary cannot undo the reset');
  await assertSettledPrefixes('KH17-ES',{startup:true});
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  promptAnswer='Eastlake empty restart';await page.locator('#savePlanButton').click();
  await page.waitForFunction(id=>addressControlsTestState().planId && addressControlsTestState().planId!==id,eastResetPlan);
  state=await readState();assert.equal(state.houses.length,0);assert.equal(state.territories.length,0);assert.equal(state.boundary,null,'Saving an empty restart cannot replay retired territories or a prior boundary');
  const savedEmptyPlan=state.planId;
  await page.locator('#showAllSavedTerritories').click();
  await page.waitForFunction(()=>document.getElementById('savedTerritoriesList').textContent.includes('No saved territories'));
  await page.locator('#savedCongregationView').selectOption('all');
  await page.waitForFunction(()=>document.querySelectorAll('#savedTerritoriesList [data-saved-index]').length===1);
  assert.match(await page.locator('#savedTerritoriesList').innerText(),/KH17-NG-01/);
  assert.doesNotMatch(await page.locator('#savedTerritoriesList').innerText(),/Legacy Eastlake Territory|Legacy Northglenn Territory/);
  await page.locator('#congregationSelect').selectOption(legacyNorth);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,northSeparated.planId);
  state=await readState();assertSavedRows(state.houses,northSeparated.houses,'Northglenn survives Eastlake reset, save and reload');
  assertSavedRows(state.territories,northSeparated.territories,'Northglenn territory naming and membership stay separate');
  await page.locator('#congregationSelect').selectOption(legacyEast);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,savedEmptyPlan);
  await page.locator('#territoryPrefix').fill('ES-CUSTOM');
  await assertSettledPrefixes('ES-CUSTOM');
  await page.locator('#bulkPrefix').fill('ES-SAVED');
  await assertSettledPrefixes('ES-SAVED');
  promptAnswer='Eastlake custom prefix';await page.locator('#savePlanButton').click();
  await page.waitForFunction(id=>addressControlsTestState().planId && addressControlsTestState().planId!==id,savedEmptyPlan);
  const customPrefixPlan=(await readState()).planId;
  await page.locator('#congregationSelect').selectOption(legacyNorth);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,northSeparated.planId);
  await assertSettledPrefixes('KH17-NG');
  await page.locator('#congregationSelect').selectOption(legacyEast);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,customPrefixPlan);
  await assertSettledPrefixes('ES-SAVED');
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('17');await page.locator('#congregationSelect').selectOption(legacyEast);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,customPrefixPlan);
  await assertSettledPrefixes('ES-SAVED',{startup:true});
  const recoveryId=await page.evaluate(owner=>__addressControlsIsolatedStore.read().find(([path,record])=>path.startsWith('reviews/') && record.organizationBackup && record.congregation===owner && record.territoryCount===2 && record.houseCount===5)?.[0].split('/').at(-1),legacyEast);
  assert.ok(recoveryId,'The full mixed legacy capture, including unsaved rows, has a recovery backup');
  assert.equal(await page.evaluate(id=>__denverTerritoryPlannerAPI.loadPlanRecord(id,{focus:false}),recoveryId),true);
  state=await readState();assert.equal(state.territories.length,2);assert.equal(state.houses.length,5,'Recovery copies remain available only when explicitly opened');
  assert.equal(state.sessionScope,'meeting-place','An explicitly opened mixed recovery keeps its original shared-workspace scope');
  const restoredUnsaved=state.houses.find(h=>h.id==='legacy-unsaved-unmapped');
  assert.equal(restoredUnsaved.notes,unsavedLegacyHome.notes);assert.equal(restoredUnsaved.lat,null);assert.equal(restoredUnsaved.lng,'',
    'Unmapped legacy rows retain their empty coordinates instead of being converted to zero');
  promptAnswer='Address Controls Browser QA';

  // Uploaded-only grouping: use two separate neighborhoods with other source
  // rows directly inside their future territory bounds. Everything is fake.
  await page.evaluate(()=>__addressControlsIsolatedStore.reset());
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  const uploadTag=(batchId='group-upload-a')=>({territoryId:null,source:'Bulk address workset — Grouping QA',bulkImported:true,bulkBatchId:batchId,bulkBatchIds:[batchId],bulkBatchName:batchId,bulkBatchNames:[batchId]});
  const groupingHomes=[
    ...Array.from({length:4},(_,i)=>home(`near-a-${i}`,`${200+i*2} Near Example St, Example City, CO 80000`,39.5800+(i%2)*.0007,-104.9400+Math.floor(i/2)*.0007,uploadTag())),
    ...Array.from({length:4},(_,i)=>home(`near-b-${i}`,`${300+i*2} Far Example St, Example City, CO 80000`,39.6200+(i%2)*.0007,-104.9400+Math.floor(i/2)*.0007,uploadTag())),
    home('other-upload-1','400 Adjacent Example St, Example City, CO 80000',39.5803,-104.9396,uploadTag('group-upload-b')),
    home('other-upload-2','402 Adjacent Example St, Example City, CO 80000',39.5806,-104.9398,{...uploadTag('group-upload-b'),source:'County GIS address point'}),
    home('nearby-gis-a','500 Nearby Example St, Example City, CO 80000',39.5802,-104.9398,{territoryId:null,source:'County GIS address point'}),
    home('nearby-gis-b','502 Nearby Example St, Example City, CO 80000',39.6202,-104.9398,{territoryId:null,source:'County assessor'}),
    home('nearby-manual','504 Nearby Example St, Example City, CO 80000',39.5804,-104.9397,{territoryId:null,source:'Manual missing address',manualGap:true}),
    home('upload-avoid','506 Nearby Example St, Example City, CO 80000',39.5805,-104.9396,{...uploadTag(),avoid:true,included:false}),
    home('upload-excluded','508 Nearby Example St, Example City, CO 80000',39.5801,-104.9399,{...uploadTag(),included:false})
  ];
  const groupingGeometry={type:'Polygon',coordinates:[[[-104.942,39.579],[-104.936,39.579],[-104.936,39.623],[-104.942,39.623],[-104.942,39.579]]]};
  const groupingFixture={congregation:firstCongregation,houses:groupingHomes,geometry:groupingGeometry,territories:[]};
  const uploadedIds=groupingHomes.filter(h=>h.bulkImported && h.included && !h.avoid).map(h=>h.id).sort();
  const batchIds=groupingHomes.filter(h=>h.bulkBatchId==='group-upload-a' && h.included && !h.avoid).map(h=>h.id).sort();
  const assignedIds=s=>s.territories.flatMap(t=>t.houseIds).sort();
  const assertNearbyGroups=s=>{
    for(const territory of s.territories){
      const members=s.houses.filter(h=>territory.houseIds.includes(h.id));
      assert.ok(members.length<=6,'The desired maximum is respected');
      assert.ok(Math.max(...members.map(h=>h.lat))-Math.min(...members.map(h=>h.lat))<.01,'A territory never joins the separated neighborhoods to fill its target');
    }
  };
  await page.evaluate(data=>seedAddressControlsTest(data),groupingFixture);await waitRender();
  assert.equal(await page.locator('#automaticGroupingSource').inputValue(),'uploaded','Automatic grouping starts with uploaded addresses only');
  assert.equal(await page.locator('#groupingMethod').inputValue(),'compact','Close groups are the default method');
  assert.equal(await page.locator('#bulkMethod').inputValue(),'compact','Prepared worksets use the same close-group default');
  await page.locator('#targetSize').selectOption('custom');await page.locator('#customTarget').fill('6');
  await page.locator('#autoGroupButton').click();await waitRender();
  state=await readState();
  assert.deepEqual(assignedIds(state),uploadedIds,'Only uploaded, included, non-avoid homes are grouped, exactly once');
  assert.equal(state.houses.length,groupingHomes.length,'Grouping retains background, excluded and avoid records');
  assert.ok(state.territories.every(t=>t.addressSource==='uploaded'));
  assertNearbyGroups(state);
  for(const id of ['nearby-gis-a','nearby-gis-b','nearby-manual','upload-avoid','upload-excluded'])assert.equal(state.houses.find(h=>h.id===id).territoryId,null);
  assert.equal(state.houses.find(h=>h.id==='upload-avoid').avoid,true);
  const groupedPlan=await page.evaluate(()=>__denverTerritoryPlannerAPI.meetingSessionManager.save('Uploaded proximity groups'));
  assert.ok(groupedPlan);state=await readState();assert.deepEqual(assignedIds(state),uploadedIds,'Saving cannot fill the uploaded territory with nearby GIS/manual homes');
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,groupedPlan);await waitRender();
  state=await readState();assert.deepEqual(assignedIds(state),uploadedIds,'Uploaded-only membership survives reopening');
  assert.ok(state.territories.every(t=>t.addressSource==='uploaded'));assertNearbyGroups(state);
  assert.equal(state.houses.length,groupingHomes.length);assert.equal(state.houses.find(h=>h.id==='upload-avoid').avoid,true);
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  assert.equal(await page.locator('#automaticGroupingSource').inputValue(),'uploaded');
  await page.locator('#autoGroupButton').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(output,'uploaded-proximity-groups.png'),fullPage:true});

  // A workset excludes other uploads as well as automatic/manual records.
  await page.evaluate(()=>__addressControlsIsolatedStore.reset());
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');
  await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  await page.evaluate(data=>seedAddressControlsTest(data),groupingFixture);await waitRender();
  await page.locator('#bulkBatch').selectOption('group-upload-a');
  await page.locator('#bulkTarget').fill('6');
  await page.locator('#bulkGroup').click();await waitRender();
  state=await readState();assert.deepEqual(assignedIds(state),batchIds,'Workset grouping includes only that uploaded list');
  assert.ok(state.territories.every(t=>t.addressSource==='uploaded' && t.bulkBatchId==='group-upload-a'));assertNearbyGroups(state);
  assert.equal(state.houses.length,groupingHomes.length);
  const batchPlan=await page.evaluate(()=>__denverTerritoryPlannerAPI.meetingSessionManager.save('One uploaded workset'));
  assert.ok(batchPlan);assert.deepEqual(assignedIds(await readState()),batchIds,'Saving does not add a nearby second workset');
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.locator('#hallSelect').selectOption('qa-meeting');await page.locator('#congregationSelect').selectOption(firstCongregation);
  await page.waitForFunction(id=>addressControlsTestState().planId===id,batchPlan);await waitRender();
  state=await readState();assert.deepEqual(assignedIds(state),batchIds);assert.ok(state.territories.every(t=>t.addressSource==='uploaded' && t.bulkBatchId==='group-upload-a'));

  // Loading and a new selection default back to uploaded-only. All sources
  // are included only after an explicit user selection of the all option.
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  await page.locator('#automaticGroupingSource').selectOption('all');
  await page.locator('#targetSize').selectOption('custom');await page.locator('#customTarget').fill('6');
  await page.locator('#autoGroupButton').click();await waitRender();
  state=await readState();
  assert.deepEqual(assignedIds(state),groupingHomes.filter(h=>h.included && !h.avoid).map(h=>h.id).sort(),'All included sources require the explicit all option');
  assert.equal(state.houses.find(h=>h.id==='upload-avoid').territoryId,null);assert.equal(state.houses.find(h=>h.id==='upload-excluded').territoryId,null);
  await page.evaluate(data=>seedAddressControlsTest(data),{...groupingFixture,houses:groupingHomes.filter(h=>['nearby-gis-a','nearby-gis-b','nearby-manual'].includes(h.id))});await waitRender();
  assert.equal(await page.locator('#automaticGroupingSource').inputValue(),'uploaded','Replacing a workspace resets the safe source selection');
  await page.locator('#autoGroupButton').click();await waitRender();
  assert.equal((await readState()).territories.length,0,'No uploaded homes does not silently fall back to assessor or manual sources');
  manualDrawingChecks=await verifyManualTerritoryDrawing({page,ready,waitRender,readState,output,setPrompt:value=>{promptAnswer=value;}});
  }
  }

  await page.setViewportSize({width:390,height:844});await waitRender();
  await page.locator('#addressVisibilityToolbar').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#toggleAutomaticAddressesButton').isVisible(),true);
  assert.equal(await page.locator('#scanBoundaryAddressesButton').isVisible(),true);
  assert.ok(await page.evaluate(()=>{const bounds=document.getElementById('addressVisibilityToolbar').getBoundingClientRect();return bounds.left>=0&&bounds.right<=innerWidth+1;}),'Toolbar fits mobile viewport');
  await page.screenshot({path:resolve(output,'mobile-toolbar.png')});
  assert.deepEqual(pageErrors,[],'No JavaScript errors in the full bootstrap');
  const summary={passed:true,visibilityOnly,manualDrawingOnly,checks:manualDrawingOnly?[...manualDrawingChecks,'mobile toolbar']:visibilityOnly?['above-map controls','automatic marker and directory visibility','uploaded/manual/unknown/avoid retained','pan/zoom persistence','later GIS rows hidden','mobile toolbar']:['above-map controls','automatic marker and directory visibility','uploaded/manual/unknown/avoid retained','pan/zoom persistence','later GIS rows hidden','boundary duplicate review','uploaded keeper','cancel','inside-only cleanup','distinct units','membership update','undo','stale undo guard','isolated save/reload','persisted hide preference','saved-territory edit deletion button','mobile deletion control','cancel deletion retains editor','confirmed deletion disposes handles','addresses and Do Not Visit preserved','deletion save/reopen','historical territory stays removed','326 split-column CSV addresses','pending upload clears on congregation switch','same territory name under two congregations','separate congregation address sets','congregation switch and reload','all-congregation grouped read-only view','all-view clears selected duplicate checker and hides cleanup','saved preview edit cancellation and overlay removal','current congregation edit list with minimized menus','desktop and mobile boundary handle hit targets','dragged boundary cancel','boundary drag save and reload','edit saves preserve notes extension fields and unmapped coordinates','editing preserves other congregation and avoid records','third congregation saved without addresses','legacy mixed congregation ownership repair','failed final organization publish leaves all source plans and current edits intact','unsaved shared legacy capture and unmapped coordinates retained in recovery','reviewed location-17 congregation naming','delayed workflow and workset prefix agreement at location 17','delayed enhancements preserve uploaded-only grouping without obsolete radius mode','custom prefixes from both controls survive data refresh switches save and reload','Eastlake reset keeps Northglenn homes units notes and do-not-call flags','empty reset and cleared boundary survive reload and save','retired history stays out of all-congregation map','recovery backups require explicit loading','uploaded-only automatic grouping default','nearby neighborhoods stay separate below target','background and avoid addresses retained','uploaded-only grouping save and reopen','selected-workset-only grouping','workset restriction save and reopen','explicit all-address grouping opt-in','no automatic fallback to other sources',...manualDrawingChecks,'mobile toolbar'],blockedServices,pageErrors,dialogs:dialogs.length};
  await writeFile(resolve(output,'result.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
}catch(error){
  await page.screenshot({path:resolve(output,'failure.png'),fullPage:true}).catch(()=>{});
  console.error(JSON.stringify({pageErrors,blockedServices,body:(await page.locator('body').innerText()).slice(-7000)},null,2));throw error;
}finally{await browser.close();await new Promise(done=>server.close(done));}
