import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {AREA_ORIGINS,rangeRequest,rangeBoundary,fetchTravelArea} from '../assignments/travel-areas-model.mjs';
import {participationPayload,participationId,assignmentResetRecords} from '../assignments/participation-model.mjs';
test('road areas use each origin and precise time budgets with Denver departure time',()=>{
 for(const o of AREA_ORIGINS)for(const m of [30,45,60]){const u=new URL(rangeRequest(o,m,{key:'test',time:'2027-05-23T08:00'}));assert.equal(u.searchParams.get('timeBudgetInSec'),String(m*60));assert.equal(u.searchParams.get('departAt'),'2027-05-23T14:00:00.000Z');assert(u.pathname.includes(o.lat+','+o.lng));}
 assert.throws(()=>rangeRequest(AREA_ORIGINS[0],30,{}),/key/);assert.throws(()=>rangeRequest(AREA_ORIGINS[0],80,{key:'test'}));
 assert.equal(new URL(rangeRequest(AREA_ORIGINS[0],30,{key:'test'})).searchParams.get('traffic'),'false');
});
test('routing rejects unusable geometry and describes restricted API access without leaking a key',async()=>{
 const data={reachableRange:{boundary:[{latitude:39,longitude:-104},{latitude:40,longitude:-104},{latitude:39,longitude:-105}]}};
 assert.deepEqual(rangeBoundary(data),[[39,-104],[40,-104],[39,-105]]);assert.throws(()=>rangeBoundary({}));
 await assert.rejects(fetchTravelArea(AREA_ORIGINS[0],30,{key:'secret'},async()=>({ok:false,status:403})),e=>/Reachable Range/.test(e.message)&&!e.message.includes('secret'));
});
test('attendance supports separate dates, zero people, and validates dates, counts and times',()=>{
 const c={id:'C001',name:'First'},entry={date:'2027-05-23',count:0,arrival:'08:30'};
 assert.equal(participationPayload(c,entry).count,0);assert.notEqual(participationId(c.id,entry.date),participationId(c.id,'2027-05-24'));
 for(const change of [{date:'2027-02-30'},{count:''},{count:-1},{count:1.5},{arrival:'25:00'}])assert.throws(()=>participationPayload(c,{...entry,...change}));
 assert.throws(()=>assignmentResetRecords([{data:{recordType:'congregation-address'}}]));
});
const source=fs.readFileSync(new URL('../assignments/app-v3.mjs',import.meta.url),'utf8');
function resetFixture({confirm=true,changed=false}={}){
 const records=[{id:'congregation-c1',data:{recordType:'congregation-assignment',meetingPointId:'1'}},{id:'congregation-c2',data:{recordType:'congregation-assignment',meetingPointId:'2'}}],deleted=[],output={},events=[];
 const snapshot={docs:records.map(r=>({id:r.id,data:()=>r.data}))};let reads=0;
 const ctx=vm.createContext({assignmentBusy:false,isOwner:()=>true,publicReady:true,currentUser:{uid:'owner'},document:{getElementById:()=>output,createElement:()=>({click:()=>events.push('backup'),remove(){}}),body:{append(){}}},URL:{createObjectURL:()=>'',revokeObjectURL(){}},Blob,Date,setTimeout(){},confirm:()=>{events.push('confirm');return confirm;},db:{},query:()=>'',collection:()=>'',where:()=>'',getDocsFromServer:async()=>++reads===1?snapshot:{empty:true},assignmentResetRecords,doc:(_db,_col,id)=>id,runTransaction:async(_db,cb)=>cb({get:async id=>({exists:()=>true,data:()=>({...records.find(r=>r.id===id).data,...(changed?{meetingPointId:'changed'}:{})})}),delete:id=>deleted.push(id)}),assignments:new Map(),selectedCongregations:new Set(),revealedCongregations:new Set(),exitSelection(){},renderSelectionControls(){},renderAll(){},friendlyError:e=>e.message});
 vm.runInContext(source.slice(source.indexOf('async function resetAllAssignments(){')),ctx);return {ctx,deleted,events,output};
}
test('reset backs up before confirmation and deletes only the captured assignment documents',async()=>{
 const f=resetFixture();await f.ctx.resetAllAssignments();assert.deepEqual(f.events,['backup','confirm']);assert.deepEqual(f.deleted,['congregation-c1','congregation-c2']);assert.match(f.output.textContent,/2 assignments cleared/);
});
test('cancelled reset and concurrent edits never delete records',async()=>{
 for(const options of [{confirm:false},{changed:true}]){const f=resetFixture(options);await f.ctx.resetAllAssignments();assert.equal(f.deleted.length,0);}
});

test('Unassign all is visible in the main toolbar and uses the existing shared reset',()=>{
 const html=fs.readFileSync(new URL('../assignments/index.html',import.meta.url),'utf8');
 const toolbar=html.match(/<section class="toolbar">([\s\S]*?)<\/section>/)[1];
 assert.match(toolbar,/<button [^>]*id="resetAllAssignments"[^>]*>Unassign all<\/button>/);
 assert.equal(html.match(/id="resetAllAssignments"/g)?.length,1);
 assert.match(source,/getElementById\('resetAllAssignments'\)\.addEventListener\('click',resetAllAssignments\)/);
});
test('the global reset requires the main account and fresh shared data',async()=>{
 for(const access of [{isOwner:()=>false},{publicReady:false}]){
  const f=resetFixture();Object.assign(f.ctx,access);await f.ctx.resetAllAssignments();
  assert.deepEqual(f.events,[]);assert.deepEqual(f.deleted,[]);
 }
});
