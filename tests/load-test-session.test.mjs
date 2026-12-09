import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../load-test-tracker/app.mjs',import.meta.url),'utf8');
const block=source.slice(source.indexOf('let cloudInit=null'),source.indexOf('try{const saved=localStorage'));
function harness(initialPlan=null){
 const elements=new Map();const $=id=>{if(!elements.has(id))elements.set(id,{textContent:'',disabled:false,showModal(){},close(){}});return elements.get(id);};
 const state={messages:[],saved:0,rendered:0,loads:0,answer:true};
 const cloud={observe(fn){state.observe=fn;},load:async()=>{state.loads++;return state.result;},save:async()=>1,login:async()=>{},logout:async()=>{}};
 const context=vm.createContext({$,fakeCloud:cloud,plan:initialPlan,cloud:null,cloudUser:null,revision:null,cloudPlanId:'',completionUndo:null,clone:x=>JSON.parse(JSON.stringify(x)),validate:x=>JSON.parse(JSON.stringify(x)),saveLocal:()=>state.saved++,render:()=>state.rendered++,flash:(...m)=>state.messages.push(m),confirm:()=>state.answer,FormData:class{},str:()=>'',console});
 vm.runInContext(block.replace("import('./cloud.mjs?v=team-access-20261209-1')",'Promise.resolve(fakeCloud)'),context);
 state.result={plan:{id:'december-2026-load-test',updatedAt:'now'},revision:4};
 return {state,context,$,run:s=>vm.runInContext(s,context)};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const user={uid:'team',email:'test@example.com',emailVerified:true};
const access={user,ready:true,canView:true,canEdit:true};
{
 const h=harness();await h.run('ensureCloud()');h.state.observe(access);await tick();assert.equal(h.state.loads,1);assert.equal(h.context.plan.id,'december-2026-load-test');assert.equal(h.context.revision,4);assert.equal(h.$('cloud-save').disabled,false);
 h.state.observe(access);await tick();assert.equal(h.state.loads,1,'Do not repeatedly load on token events');
}
{
 const draft={id:'local',updatedAt:'draft'};const h=harness(draft);await h.run('ensureCloud()');h.state.observe(access);await tick();assert.equal(h.state.loads,0,'Keep existing browser draft');assert.equal(h.context.plan,draft);
 h.state.answer=false;await h.run('loadWebsiteCopy()');assert.equal(h.context.plan,draft,'Manual load cancellation keeps draft');
}
{
 const h=harness();await h.run('ensureCloud()');h.state.observe({...access,canEdit:false});await tick();assert.equal(h.$('cloud-save').disabled,true);assert.match(h.$('account-state').textContent,/View only/);assert.throws(()=>h.run('requireDraftEdit()'),/cannot edit/);
}
{
 const h=harness();await h.run('ensureCloud()');h.state.observe({...access,canView:false,canEdit:false});await tick();assert.equal(h.state.loads,0);assert.match(h.$('account-state').textContent,/not enabled/);assert.equal(h.$('cloud-load').disabled,true);
}
{
 const h=harness();h.state.result=null;await h.run('ensureCloud()');h.state.observe(access);await tick();assert.equal(h.context.plan,null);assert.match(h.state.messages[0][0],/No shared website copy/);
}
{
 const h=harness();let resolve;h.context.fakeCloud.load=()=>new Promise(r=>resolve=r);await h.run('ensureCloud()');h.state.observe(access);h.state.observe({user:null,canView:false,canEdit:false,ready:true});resolve(h.state.result);await tick();assert.equal(h.context.plan,null,'Ignore late reads after sign-out');
}
{
 const h=harness();let resolve;h.context.fakeCloud.load=()=>new Promise(r=>resolve=r);await h.run('ensureCloud()');h.state.observe(access);h.context.plan={id:'imported'};resolve(h.state.result);await tick();assert.equal(h.context.plan.id,'imported','Import during auto-load is preserved');
}
console.log('Passed: automatic load, session restoration, local draft retention, cancel, read-only access, denied access, missing copy, sign-out race, import race.');

