import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import * as turf from '@turf/turf';
import { workKey } from '../territories/saved-work-model.js';
import { chooseMeetingPlan, latestMeetingBoundary, createMeetingBoundaryFlow,
 homeFingerprint, mappedHome, outsideHomes } from '../territories/meeting-place-model.js';
const tick=()=>new Promise(resolve=>setTimeout(resolve,35));
test('selecting meeting places restores saved homes after records arrive, including earlier address sets',async()=>{
 const dom=new JSDOM('<body><div class="field"><select id="hallSelect"></select></div><input id="bulkFocus" type="checkbox" checked><input id="assessorBoundaryPadding" value="0.12"></body>');
 globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.turf=turf;
 const geometry=turf.bboxPolygon([-105.02,39.57,-105.01,39.58]).geometry;
 const makeHome=id=>({id,address:`${id} Test St`,lat:39.575,lng:-105.015});
 let hall={id:'21',name:'Hall21',lat:39.575,lng:-105.015},congregation='A',generation=0,homes=[],territories=[],boundary=null,ready='loading';
 const main={id:'work21',recordType:'territory-plan',saveKind:'work',hallId:'21',hallName:'Hall21',congregation:'A',updatedAt:1,houseCount:2};
 const legacy={id:'legacy22',recordType:'territory-plan',addressSetMode:true,hallId:'22',hallName:'Hall22',congregation:'A',updatedAt:1,houseCount:1};
 const records=new Map([[main.id,main],[legacy.id,legacy]]),loads=[],fits=[],loadOptions=[];
 const data=()=>window.dispatchEvent(new window.Event('territory-planner:data'));
 const map={fitBounds:bounds=>fits.push(bounds),removeLayer(){}};
 globalThis.L={latLngBounds:points=>points,geoJSON:()=>({addTo(){return this;}})};
 const api={getSavedRecords:()=>records,getSavedRecordsStatus:()=>ready,getSelectedHall:()=>hall,getSelectedCongregation:()=>congregation,
  getWorkspaceGeneration:()=>generation,isAdmin:()=>true,getHouses:()=>homes,getTerritories:()=>territories,getBoundaryGeometry:()=>boundary,
  getMap:()=>map,render:data,setMeetingSearchBoundary:g=>boundary=g,saveMeetingPlaceBoundary:()=>{},
  loadPlanRecord:(id,options)=>{loads.push(id);loadOptions.push(options);generation++;homes=id==='work21'?[makeHome('1'),makeHome('2')]:[makeHome('3')];territories=[{id:'T1'}];boundary=structuredClone(geometry);globalThis.__denverMeetingPlaceFlow?.reset();data();return true;}};
 globalThis.__denverTerritoryPlannerAPI=api;
 let scans=0;globalThis.__denverFullBoundaryAssessor={cancel(){},async run(){scans++;return{status:'complete'};}};
 await import('../territories/meeting-place-ui.js');await tick();assert.deepEqual(loads,[]);
 ready='ready';window.dispatchEvent(new window.Event('territory-planner:saved-records'));await tick();
 assert.deepEqual(loads,['work21']);assert.equal(homes.length,2);assert.equal(document.getElementById('bulkFocus').checked,false);
 assert.deepEqual(loadOptions,[{focus:false}]);assert.equal(fits.length,0,'Automatic restoration keeps the selected meeting-point view');
 assert.match(document.getElementById('meetingAddressStatus').textContent,/Loaded 2 addresses/);
 hall={...hall,id:'22',name:'Hall22'};generation++;homes=[];territories=[];boundary=null;data();await tick();
 assert.deepEqual(loads,['work21','legacy22']);assert.equal(homes.length,1);assert.match(document.getElementById('meetingAddressStatus').textContent,/latest earlier address set/);
 homes.push(makeHome('unsaved'));window.dispatchEvent(new window.Event('territory-planner:saved-records'));await tick();
 assert.equal(loads.length,2);assert.equal(homes.length,2);assert.equal(scans,0);
 document.getElementById('reloadMeetingAddresses').click();await tick();
 assert.deepEqual(loads,['work21','legacy22','legacy22']);assert.deepEqual(loadOptions.at(-1),{focus:true});
 assert.equal(fits.length,1,'An explicit Load saved addresses action still shows all loaded homes');
 assert.deepEqual(fits[0],[[39.575,-105.015]]);
 globalThis.__denverMeetingPlaceFlow.reset();dom.window.close();
});

test('opening the separate congregation workspace restores its saved work from a shared backup at the same hall and name',async()=>{
 const planner=fs.readFileSync(new URL('../territories/app-main.js',import.meta.url),'utf8');
 const switchStart=planner.indexOf('function switchCongregation(');
 assert.ok(switchStart>=0,'The production congregation switch must be available');
 const switchSource=planner.slice(switchStart,planner.indexOf('\n}',switchStart)+2);
 const flowSource=fs.readFileSync(new URL('../territories/meeting-place-ui.js',import.meta.url),'utf8');
 for(const flowReady of [true,false]){
  const dom=new JSDOM('<body><div class="field"><select id="hallSelect"></select></div><select id="congregationSelect"><option>Eastlake Spanish</option></select><input id="territoryPrefix"><input id="bulkFocus" type="checkbox" checked><input id="assessorBoundaryPadding" value="0.12"></body>');
  const geometry=turf.bboxPolygon([-105.02,39.57,-105.01,39.58]).geometry;
  const home=(id,congregation)=>({id,address:`${id} Example St`,lat:39.575,lng:-105.015,congregation});
  const east=home('east-home','Eastlake Spanish'),north=home('north-home','Northglenn');
  const records=new Map([
   ['east-current',{id:'east-current',recordType:'territory-plan',saveKind:'work',sessionScope:'congregation',hallId:'17',congregation:'Eastlake Spanish',updatedAt:1,houseCount:1}],
   ['north-current',{id:'north-current',recordType:'territory-plan',saveKind:'work',sessionScope:'congregation',hallId:'17',congregation:'Northglenn',updatedAt:2,houseCount:1}],
   ['shared-backup',{id:'shared-backup',recordType:'territory-plan',saveKind:'work',sessionScope:'meeting-place',hallId:'17',congregation:'Eastlake Spanish',updatedAt:3,houseCount:2}]
  ]);
  const before=JSON.stringify([...records]),loads=[],fits=[],confirmations=[];
  const data=()=>dom.window.dispatchEvent(new dom.window.Event('territory-planner:data'));
  const map={fitBounds:bounds=>fits.push(bounds),removeLayer(){}};
  const context=vm.createContext({
   document:dom.window.document,window:dom.window,turf,setTimeout,clearTimeout,
   L:{latLngBounds:points=>points,geoJSON:()=>({addTo(){return this;}})},
   selectedHall:{id:'17',name:'Shared meeting location',lat:39.575,lng:-105.015},
   selectedCongregation:'Eastlake Spanish',meetingSessionScope:'meeting-place',workspaceGeneration:1,
   houses:[east,north],territories:[{id:'east',congregation:'Eastlake Spanish'},{id:'north',congregation:'Northglenn'}],boundaryGeometry:geometry,
   els:{congregationSelect:dom.window.document.getElementById('congregationSelect'),territoryPrefix:dom.window.document.getElementById('territoryPrefix')},
   clean:value=>String(value??'').trim(),initialPrefix:()=> 'ES',focusMapPoint(){},updateSummary(){},emitPlannerDataChange:data,
   confirm:message=>{confirmations.push(message);return true;},
   clearPlanWorkspace(){context.houses=[];context.territories=[];context.boundaryGeometry=null;context.meetingSessionScope='congregation';context.workspaceGeneration++;data();},
   startLoading(){},stopLoading(){},paintBeforeWork:()=>Promise.resolve(),
   workKey,chooseMeetingPlan,latestMeetingBoundary,createMeetingBoundaryFlow,homeFingerprint,mappedHome,outsideHomes
  });
  context.__denverTerritoryPlannerAPI={
   getSavedRecords:()=>records,getSavedRecordsStatus:()=> 'ready',getSelectedHall:()=>context.selectedHall,
   getSelectedCongregation:()=>context.selectedCongregation,getWorkspaceGeneration:()=>context.workspaceGeneration,
   isAdmin:()=>true,getHouses:()=>context.houses,getTerritories:()=>context.territories,getBoundaryGeometry:()=>context.boundaryGeometry,
   getSessionWorkspace:()=>({sessionScope:context.meetingSessionScope}),getMap:()=>map,
   setMeetingSearchBoundary:geometry=>{context.boundaryGeometry=geometry;},saveMeetingPlaceBoundary(){},
   loadPlanRecord(id,options){
    loads.push({id,focus:options.focus});context.workspaceGeneration++;
    context.houses=id==='east-current'?[east]:id==='north-current'?[north]:[east,north];
    context.territories=[{id:'T1',congregation:records.get(id).congregation}];context.boundaryGeometry=structuredClone(geometry);
    context.meetingSessionScope=records.get(id).sessionScope;
    context.__denverMeetingPlaceFlow?.reset();data();return true;
   }
  };
  const initializeFlow=()=>vm.runInContext(flowSource.slice(flowSource.indexOf('let api, flow')),context);
  try{
   vm.runInContext(switchSource,context);
   if(flowReady){initializeFlow();await tick();assert.deepEqual(loads,[],'Opening the saved backup must not replace it automatically');}
   assert.equal(context.switchCongregation('Eastlake Spanish'),true);
   if(!flowReady)initializeFlow();
   await tick();
   assert.deepEqual(loads,[{id:'east-current',focus:false}],`Separate work must restore when flow ${flowReady?'is already initialized':'initializes after the switch'}`);
   assert.equal(context.selectedHall.id,'17');assert.equal(context.selectedCongregation,'Eastlake Spanish');
   assert.equal(context.meetingSessionScope,'congregation');assert.deepEqual(context.houses.map(home=>home.id),['east-home']);
   assert.equal(confirmations.length,1,'Clearing the loaded shared backup asks once before replacing it');
   assert.equal(fits.length,0,'Opening a separate workspace keeps the selected meeting-point view');
   assert.equal(JSON.stringify([...records]),before,'The shared backup and other congregation remain untouched');
  }finally{context.__denverMeetingPlaceFlow?.reset();dom.window.close();}
 }
});
