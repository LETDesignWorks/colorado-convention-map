import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {volunteerName} from '../assignments/volunteer-only.mjs';
const source=fs.readFileSync(new URL('../assignments/app-v3.mjs',import.meta.url),'utf8');
function fixture(){
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,disabled:false,hidden:false,textContent:''});return elements.get(id);};
 const congregations=[{id:'near',name:'Near',sourceName:'Near'},{id:'far',name:'Far',sourceName:'Far'},{id:'missing',name:'Missing',sourceName:'Missing'}],states=new Map([['near',{status:'within',allowed:true}],['far',{status:'over',allowed:false}],['missing',{status:'unknown',allowed:false}]]);
 const writes=[],messages=[];let admin=true,pending=null,fail=false;
 const els=Object.fromEntries(['assignmentDestination','selectionCount','assignSelectedButton','unassignSelectedButton','clearSelectionButton'].map(id=>[id,get(id)]));els.assignmentDestination.value='meeting';
 const ctx=vm.createContext({volunteerName,assignmentBusy:false,selectionRevision:0,approvedDestination:p=>p?.busStatus==='approved',isAdmin:()=>admin,isOwner:()=>admin,publicReady:true,locations:[{id:'meeting',name:'Meeting',locationType:'kingdom-hall',busStatus:'approved'},{id:'other',name:'Other',locationType:'rail-station',busStatus:'approved'}],els,CONGREGATIONS:congregations,selectedCongregations:new Set(['near','far']),revealedCongregations:new Set(),assignments:new Map(),driveState:c=>states.get(c.id),drives:{ensure:async()=>{if(pending)await pending;}},resolveHome:()=>({address:'123 Main St',point:{lat:39.7,lng:-105}}),document:{getElementById:get},renderServiceDays(){},renderStats(){},renderCongregationList:()=>ctx.renderSelectionControls(),renderAll:()=>ctx.renderSelectionControls(),openLogin(){},db:{},currentUser:{email:'editor@example.test'},doc:(_db,_collection,id)=>id,assignmentDocumentId:id=>'congregation-'+id,serverTimestamp:()=>123,markerLabel:p=>p.id,writeBatch:()=>{const staged=[];return {set:(id,data)=>staged.push({id,data}),commit:async()=>{if(fail)throw Error('Save failed');writes.push(...staged);}};},toast:message=>messages.push(message),friendlyError:error=>error.message});
 for(const [start,end]of [['let travelOverridePointId=','const availableMeetingPoints='],['async function requireEligible(','const els ='],['function renderSelectionControls()','function renderCongregationList()'],['async function assignSelected()','async function clearSelectedAssignments()'],['async function saveAssignment(','document.getElementById(\'retryDriveTimes\')']])vm.runInContext(source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))),ctx);
 return {ctx,get,congregations,states,writes,messages,admin:value=>admin=value,pending:value=>pending=value,fail:value=>fail=value};
}

test('all journey lengths and unknown travel estimates allow approved destinations',async()=>{
 const f=fixture();for(const c of f.congregations)await f.ctx.requireEligible([c],f.ctx.locations[0]);
 f.ctx.renderSelectionControls();assert.equal(f.get('mapAssignSelected').disabled,false);assert.equal(f.get('assignSelectedButton').disabled,false);
 f.ctx.selectedCongregations.add('missing');f.ctx.renderSelectionControls();assert.equal(f.get('mapAssignSelected').disabled,false);
 for(const status of ['conditional','not-suitable','not-reviewed']){f.ctx.locations[0].busStatus=status;await assert.rejects(f.ctx.requireEligible(f.congregations,f.ctx.locations[0]),/approved/);}
});
test('bulk and single assignments persist with no override',async()=>{
 const f=fixture();await f.ctx.assignSelected();assert.equal(f.writes.length,2);assert.equal(f.ctx.assignments.get('far').meetingPointId,'meeting');
 const g=fixture();await g.ctx.saveAssignment(g.congregations[2],'other');assert.equal(g.writes.length,1);assert.equal(g.writes[0].data.meetingPointType,'rail-station');
});
test('failed writes preserve selection and revoked access blocks saving',async()=>{
 const f=fixture();f.fail(true);await f.ctx.assignSelected();assert.equal(f.writes.length,0);assert.equal(f.ctx.selectedCongregations.size,2);
 const g=fixture();g.admin(false);await assert.rejects(g.ctx.saveAssignment(g.congregations[1],'meeting'));assert.equal(g.writes.length,0);
});
test('approval is checked again before committing a single assignment',async()=>{
 const f=fixture();const pending=f.ctx.saveAssignment(f.congregations[0],'meeting');f.ctx.locations[0].busStatus='not-suitable';await assert.rejects(pending,/approved/);assert.equal(f.writes.length,0);
});
