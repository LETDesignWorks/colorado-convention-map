import test from 'node:test';
import assert from 'node:assert/strict';
import * as turf from '@turf/turf';
import { territoryAllowsHouse, territoryUsesUploadedAddresses, enforceTerritoryAddressSources } from '../territories/territory-address-source.js';
import { boundaryMembership, fillBoundaryMembership } from '../territories/territory-membership.js';
import { assembleMeetingSession, workspaceTerritoryVersions, sessionContentStamp } from '../territories/meeting-session-model.js';
import { createMeetingSessionManager } from '../territories/meeting-session-service.js';
import { readPlanAddresses, readPlanTerritories, mergeTerritoryWork } from '../territories/saved-work-model.js';
import { combineChosenLocation, createLibraryManager } from '../territories/library-management-model.js';
import { collectSavedTerritories } from '../territories/saved-territories-model.js';

const clone = value => structuredClone(value);
const shape = turf.bboxPolygon([-105.02,39.57,-105,39.59]).geometry;
const home = (id, extra = {}) => ({ id, address: `${id} Example St`, lat:39.58, lng:-105.01,
  included:true, avoid:false, territoryId:null, source:'County assessor', ...extra });
const territory = (extra = {}) => ({ id:'t', name:'T-01', congregation:'A', addressSource:'uploaded',
  houseIds:[], geometry:clone(shape), ...extra });
const workspace = (houses = [], territories = [territory()]) => ({ hallId:'17', hallName:'Example meeting place',
  congregation:'A', sessionScope:'congregation', generation:1, editId:null, editing:false,
  houses, territories, boundary:clone(shape) });
const version = (houses, extra = {}) => ({ id:'v', key:'k', hallId:'17', congregation:'A',
  source:'plan', territory:territory(), houses, ...extra });
const ids = values => values.map(value => value.id).sort();

test('uploaded-only eligibility accepts upload evidence, including matched assessor rows', () => {
  const t = territory();
  assert.equal(territoryUsesUploadedAddresses(t),true);
  assert.equal(territoryAllowsHouse(t,home('official')),false);
  assert.equal(territoryAllowsHouse(t,home('manual',{source:'Manual map click',manualGap:true})),false);
  for (const evidence of [
    {bulkImported:true}, {bulkBatchId:'batch-a'}, {bulkBatchIds:['batch-a','batch-b']},
    {source:'Imported CSV'}, {source:'Imported GeoJSON'}, {classification:'imported'}
  ]) assert.equal(territoryAllowsHouse(t,home('uploaded',evidence)),true);
});

test('workset territories accept only their selected batch and preserve avoid warnings', () => {
  const t = territory({bulkBatchId:'batch-a'});
  assert.equal(territoryAllowsHouse(t,home('one',{bulkBatchId:'batch-a'})),true);
  assert.equal(territoryAllowsHouse(t,home('shared',{bulkBatchId:'batch-b',bulkBatchIds:['batch-b','batch-a']})),true);
  assert.equal(territoryAllowsHouse(t,home('other',{bulkBatchId:'batch-b'})),false);
  assert.equal(territoryAllowsHouse(t,home('unscoped',{bulkImported:true})),false);
  assert.equal(territoryAllowsHouse(t,home('avoid',{avoid:true,included:false})),true);
  assert.equal(territoryUsesUploadedAddresses({bulkBatchId:'batch-a'}),true);
});

test('legacy unrestricted territories continue to accept manually entered and official homes', () => {
  assert.equal(territoryUsesUploadedAddresses({id:'legacy'}),false);
  assert.equal(territoryAllowsHouse({id:'legacy'},home('official')),true);
  assert.equal(territoryAllowsHouse({id:'legacy'},home('manual',{source:'Manual map click'})),true);
});

test('boundary review separates background sources from eligible uploaded homes', () => {
  const w = workspace([
    home('assigned',{bulkImported:true,territoryId:'t'}), home('new-upload',{bulkImported:true}),
    home('official'), home('manual',{source:'Manual map click'}),
    home('other-upload',{bulkImported:true,territoryId:'other'}),
    home('avoid',{avoid:true,included:false}), home('excluded',{bulkImported:true,included:false})
  ],[territory(),territory({id:'other',name:'T-02'})]);
  const before=clone(w), result=boundaryMembership(w,'t',turf);
  assert.deepEqual(ids(result.assigned),['assigned']);
  assert.deepEqual(ids(result.unassigned),['new-upload']);
  assert.deepEqual(ids(result.conflicts),['other-upload']);
  assert.deepEqual(ids(result.sourceExcluded),['manual','official']);
  assert.deepEqual(ids(result.avoids),['avoid']); assert.deepEqual(ids(result.excluded),['excluded']);
  assert.deepEqual(w,before);
});

test('boundary fill adds uploaded homes without moving or deleting background rows', () => {
  const w = workspace([
    home('upload',{bulkImported:true}), home('official'), home('wrongly-assigned',{territoryId:'t'}),
    home('other-official',{territoryId:'other'}), home('avoid',{avoid:true,included:false})
  ],[territory(),territory({id:'other',name:'T-02',addressSource:undefined})]);
  const before=clone(w), {draft}=fillBoundaryMembership(w,'t',turf,{moveConflicts:true});
  assert.equal(draft.houses.length,w.houses.length);
  assert.deepEqual(draft.territories[0].houseIds,['upload']);
  assert.equal(draft.houses.find(h=>h.id==='official').territoryId,null);
  assert.equal(draft.houses.find(h=>h.id==='wrongly-assigned').territoryId,null);
  assert.equal(draft.houses.find(h=>h.id==='other-official').territoryId,'other');
  assert.equal(draft.houses.find(h=>h.id==='avoid').avoidTerritoryId,'t');
  assert.deepEqual(w,before);
});

test('boundary fill in a workset does not pull homes from another uploaded list', () => {
  const w=workspace([home('a',{bulkBatchId:'a'}),home('b',{bulkBatchId:'b'}),
    home('both',{bulkBatchIds:['a','b']}),home('official'),home('avoid',{avoid:true,included:false})],
    [territory({bulkBatchId:'a'})]);
  const {draft}=fillBoundaryMembership(w,'t',turf,{moveConflicts:true});
  assert.deepEqual(draft.territories[0].houseIds,['a','both']);
  assert.equal(draft.houses.find(h=>h.id==='b').territoryId,null);
  assert.equal(draft.houses.length,5);
});

test('draft enforcement releases stale assignments while keeping the complete address set', () => {
  const w=workspace([home('upload',{bulkImported:true,territoryId:'t'}),home('official',{territoryId:'t'}),
    home('unassigned'),home('other',{territoryId:'other'})],
    [territory({houseIds:['upload','official']}),{id:'other',houseIds:['other']}]);
  const result=enforceTerritoryAddressSources(clone(w));
  assert.equal(result.houses.length,4);
  assert.deepEqual(result.territories[0].houseIds,['upload']);
  assert.equal(result.houses[1].territoryId,null); assert.equal(result.houses[3].territoryId,'other');
  assert.equal(w.houses[1].territoryId,'t');
});

test('session assembly retains uploaded-only scope and keeps background records unassigned', () => {
  const w=workspace([home('existing')],[]), v=version([
    home('upload',{bulkImported:true}),home('official'),home('avoid',{avoid:true,included:false})
  ]);
  const before=clone({w,v}), result=assembleMeetingSession(w,[],{selected:v});
  assert.equal(result.territories[0].addressSource,'uploaded');
  assert.equal(result.houses.length,4);
  assert.deepEqual(result.territories[0].houseIds,[result.houses.find(h=>h.id==='upload').id]);
  assert.equal(result.houses.find(h=>h.id==='official').territoryId,null);
  assert.equal(result.houses.find(h=>h.id==='avoid').avoid,true);
  assert.deepEqual({w,v},before);
});

test('uploaded evidence survives a merge with an existing assessor representation', () => {
  const original=home('same'), w=workspace([original],[]);
  const v=version([home('upload',{address:original.address,source:'Imported CSV'})]);
  const result=assembleMeetingSession(w,[],{selected:v});
  assert.equal(result.houses.length,1);
  assert.equal(result.houses[0].bulkImported,true);
  assert.equal(result.houses[0].territoryId,'t');
  assert.deepEqual(result.territories[0].houseIds,[result.houses[0].id]);
});

test('session previews include eligible members and all relevant avoid warnings without mutating work', () => {
  const w=workspace([home('upload',{bulkImported:true,territoryId:'t'}),home('official',{territoryId:'t'}),
    home('avoid',{avoid:true,included:false})],[territory({houseIds:['upload','official']})]);
  const before=clone(w), [v]=workspaceTerritoryVersions(w,turf);
  assert.deepEqual(ids(v.houses),['avoid','upload']);
  assert.deepEqual(v.territory.houseIds,['upload']); assert.equal(v.territory.addressSource,'uploaded');
  assert.deepEqual(w,before);
});

test('complete saved-work loading preserves rows and the source restriction', () => {
  const houses=[home('upload',{bulkImported:true,territoryId:'t'}),home('official',{territoryId:'t'}),home('outside')];
  const plan={id:'p',houseCount:3,chunkIds:['c'],territoriesJson:JSON.stringify([territory({houseIds:['upload','official']})])};
  const records=new Map([['c',{planId:'p',housesJson:JSON.stringify(houses)}]]);
  const loaded=readPlanAddresses(plan,records);
  assert.equal(loaded.length,3); assert.equal(loaded[1].territoryId,null); assert.equal(loaded[0].territoryId,'t');
  assert.equal(readPlanTerritories(plan)[0].addressSource,'uploaded');
  assert.equal(JSON.parse(records.get('c').housesJson)[1].territoryId,'t');
});

test('single territory merging retains other work and prevents source expansion', () => {
  const base=[home('outside'),home('other',{territoryId:'other'})];
  const incoming=[home('upload',{bulkImported:true,territoryId:'t'}),home('official',{territoryId:'t'})];
  const result=mergeTerritoryWork(base,[{id:'other',houseIds:['other']}],incoming,[territory()], 't');
  assert.equal(result.houses.length,4);
  assert.deepEqual(result.territories.find(t=>t.id==='t').houseIds,['upload']);
  assert.equal(result.houses.find(h=>h.id==='official').territoryId,null);
  assert.equal(result.houses.find(h=>h.id==='other').territoryId,'other');
});

test('keeping and combining saved versions retain restricted membership without dropping background rows', async () => {
  const w=workspace([home('outside')],[]), v=version([home('upload',{bulkImported:true}),home('official'),home('avoid',{avoid:true,included:false})]);
  const before=clone(v), saves=[];
  const manager=createLibraryManager({isAdmin:()=>true,status:()=> 'ready',hall:()=>({id:'17',name:'Example'}),
    capture:()=>clone(w),records:()=>new Map(),saveSnapshot:async snapshot=>{saves.push(clone(snapshot));return 'saved';},writeChoice:async()=>({})});
  await manager.keep(v);
  assert.equal(saves[0].houses.length,3); assert.deepEqual(saves[0].territories[0].houseIds,['upload']);
  assert.equal(saves[0].houses.find(h=>h.id==='official').territoryId,null);
  const combined=combineChosenLocation(w,[v]);
  assert.equal(combined.houses.length,4); assert.deepEqual(combined.territories[0].houseIds,['upload']);
  assert.deepEqual(v,before);
});

test('saved plan and PDF previews cannot expose nonuploaded homes as restricted members', async () => {
  const t=territory({houseIds:['upload','official']}), houses=[home('upload',{bulkImported:true,territoryId:'t'}),
    home('official',{territoryId:'t'}),home('avoid',{avoid:true,included:false,avoidTerritoryId:'t'})];
  const snapshot={hall:{id:'17'},congregation:'A',territory:t,houses};
  const records=new Map([
    ['p',{id:'p',recordType:'territory-plan',hallId:'17',congregation:'A',houseCount:3,chunkIds:['c'],territories:[t]}],
    ['c',{id:'c',recordType:'territory-plan-chunk',planId:'p',houses}],
    ['pdf',{id:'pdf',recordType:'territory-pdf',hallId:'17',congregation:'A',territoryId:'t'}]
  ]);
  const before=clone({snapshot,records}), result=await collectSavedTerritories({records,hallId:'17',readSnapshot:async()=>snapshot});
  assert.equal(result.issues.length,0); assert.equal(result.groups[0].versions.length,2);
  for(const v of result.groups[0].versions) { assert.deepEqual(ids(v.houses),['avoid','upload']); assert.deepEqual(v.territory.houseIds,['upload']); }
  assert.deepEqual({snapshot,records},before);
});

test('official boundary scanning followed by save and reload keeps uploaded-only membership', async () => {
  let current=workspace([home('upload',{bulkImported:true,territoryId:'t'}),home('avoid',{avoid:true,included:false})]);
  current.territories[0].houseIds=['upload'];
  const saves=[], records=new Map();
  const host={turf,isAdmin:()=>true,status:()=> 'ready',capture:()=>clone(current),records:()=>records,
    hall:()=>({id:'17',name:'Example'}),confirm:()=>true,confirmVersion:()=>true,
    readSnapshot:async()=>{},askName:()=> 'Uploaded territories',
    scanTerritory:async()=>{current.houses.push(home('gis-new'));return {status:'complete'};},
    apply:(draft,stamp)=>{assert.equal(stamp,sessionContentStamp(current));current=clone(draft);},
    saveSnapshot:async(draft,options)=>{saves.push({draft:clone(draft),options});return 'saved';}
  };
  const manager=createMeetingSessionManager(host);
  const selected=workspaceTerritoryVersions(current,turf)[0];
  await manager.checkAddresses(selected,{scan:true});
  assert.equal(current.houses.length,3); assert.equal(current.houses.find(h=>h.id==='gis-new').territoryId,null);
  assert.deepEqual(current.territories[0].houseIds,['upload']);
  await manager.save();
  assert.equal(saves.length,1); assert.equal(saves[0].draft.territories[0].addressSource,'uploaded');
  const plan={id:'saved',houseCount:saves[0].draft.houses.length,chunkIds:['chunk'],territories:saves[0].draft.territories};
  const reopened=readPlanAddresses(plan,new Map([['chunk',{planId:'saved',houses:saves[0].draft.houses}]]));
  assert.equal(reopened.length,3); assert.equal(reopened.find(h=>h.id==='gis-new').territoryId,null);
  assert.equal(reopened.find(h=>h.id==='avoid').avoid,true);
});
