import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountHostingPlanner} from '../assignments/hosting-ui.mjs';
import {SERVICE_DATES,defaultHostingPlan} from '../assignments/hosting-model.mjs';
const settle=()=>new Promise(r=>setTimeout(r,0));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const p=(id,lat)=>({id,name:id,lat,lng:-104.99,address:id+' Street',busStatus:'approved'});
const data=()=>({ready:true,centers:[p('ccc',39.74),p('dtc',39.62)],locations:[p('Central-hall',39.745),p('South-hall',39.621),{...p('Conditional-hall',39.74),busStatus:'conditional'}],congregations:[{id:'central',name:'Central Congregation',home:{address:'Central home',point:p('home',39.744),status:'mapped'}},{id:'south',name:'South Congregation',home:{address:'South home',point:p('home',39.622),status:'mapped'}},{id:'visiting',name:'Visiting Congregation',home:{address:'Far home',point:p('home',40.8),status:'mapped'}},{id:'missing',name:'Address Needed',home:{address:'',point:null,status:'missing'}}],assignments:[]});
function setup(extra={}){const dom=new JSDOM('<section id="host"></section>',{url:'https://planner.test'}),root=dom.window.document.getElementById('host'),saved=new Map();const ui=mountHostingPlanner(root,{storage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},saveShared:async()=>({id:'saved',revision:1}),deleteShared:async()=>{},exportExcel:()=>{},exportJson:()=>{},importJson:async()=>null,...extra});const source=data();ui.setData(source);const $=s=>root.querySelector(s),click=s=>$(s).click(),change=(s,v)=>{const el=$(s);el.value=v;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));},check=(s,v)=>{const el=$(s);el.checked=v;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));};const demand=(total=100,dtc=50)=>{change('[data-date="2027-05-23"] [data-day-field="total"]',String(total));change('[data-date="2027-05-23"] [data-day-field="dtc"]',String(dtc));};return {dom,root,ui,source,$,click,change,check,demand,saved};}
test('roster previews use independent copies and clear on access changes, connection notices clear on recovery',()=>{
 const a=setup();
 a.ui.setData({...a.source,ready:false});assert.match(a.$('[data-hp-status]').textContent,/Waiting/);
 a.ui.setData(a.source);assert.doesNotMatch(a.$('[data-hp-status]').textContent,/Waiting/);
 const record={id:'shared',plan:{...defaultHostingPlan(),name:'Preview'},revision:1};
 a.ui.setShared({items:[record],read:true,current:true,enabled:true});
 const [snapshot]=a.ui.getRosterPlans();assert.equal(snapshot.plan.name,'Preview');
 snapshot.plan.name='Modified';assert.equal(record.plan.name,'Preview');assert.notEqual(a.ui.getPlan().name,'Preview');
 a.ui.setShared({reset:true,read:false});assert.deepEqual(a.ui.getRosterPlans(),[]);
});
test('daily demand counts DTC within the total and does not turn blank totals into zero',()=>{
 const a=setup();assert.equal(a.ui.getReport().days[0].total,null);a.demand();assert.deepEqual(a.ui.getReport().days[0].demand,{ccc:50,dtc:50});a.change('[data-date="2027-05-23"] [data-day-field="dtc"]','120');assert.match(a.$('[data-hp-days]').textContent,/cannot exceed/);a.click('[data-action="suggest"]');assert.match(a.$('[data-hp-status]').textContent,/cannot exceed/);
});
test('editing daily counts keeps the adjacent input in place while updating coverage',()=>{
 const a=setup(),dtc=a.$('[data-date="2027-05-23"] [data-day-field="dtc"]');a.change('[data-date="2027-05-23"] [data-day-field="total"]','100');assert.equal(a.$('[data-date="2027-05-23"] [data-day-field="dtc"]'),dtc);a.change('[data-date="2027-05-23"] [data-day-field="dtc"]','50');assert.equal(a.ui.getReport().days[0].demand.dtc,50);assert.equal(a.ui.getReport().days[0].demand.ccc,50);
});
test('suggestions need review before applying, match both areas, and preserve all congregations',()=>{
 const a=setup();a.demand();a.click('[data-action="suggest"]');assert.equal(a.ui.getPlan().slots.length,0);assert.match(a.$('[data-hp-preview]').textContent,/review before adding/i);a.click('[data-action="accept"]');assert.equal(a.ui.getPlan().slots.length,2);assert.equal(a.ui.getReport().hostedCount,2);assert.match(a.$('[data-hp-congregations]').textContent,/Visiting Congregation/);assert.match(a.$('[data-hp-congregations]').textContent,/Address Needed/);
});
test('availability editor explicitly controls the dates a visiting congregation is in Denver',()=>{
 const a=setup();a.click('[data-action="profile"][data-id="visiting"]');a.check('[data-profile-date="2027-05-27"]',true);assert.deepEqual(a.ui.getPlan().profiles[0].dates,['2027-05-27']);a.change('[data-date="2027-05-27"] [data-day-field="total"]','50');a.change('[data-hp-day]','2027-05-27');a.click('[data-action="suggest"]');a.click('[data-action="accept"]');assert.equal(a.ui.getPlan().slots[0].congregationId,'visiting');a.check('[data-profile-date="2027-05-27"]',false);assert.match(a.$('[data-hp-slots]').textContent,/not available/);assert.equal(a.ui.getReport().hostedCount,0);
});
test('local confirmation and capacity controls preserve editable hosting assumptions',()=>{
 const a=setup();a.click('[data-action="profile"][data-id="central"]');assert.equal(a.ui.getReport().profiles.get('central').assumed,true);a.click('[data-action="confirm-dates"]');assert.equal(a.ui.getReport().profiles.get('central').assumed,false);a.change('[data-profile="capacity"]','30');assert.equal(a.ui.getReport().profiles.get('central').capacity,30);a.change('[data-setting="localMiles"]','1');assert.equal(a.ui.getPlan().localMiles,1);
});
test('manual choices include only approved venues and reject an unavailable visiting host',()=>{
 const a=setup();assert.doesNotMatch(a.$('[data-manual="meetingPointId"]').textContent,/Conditional/);a.change('[data-manual="congregationId"]','visiting');a.change('[data-manual="meetingPointId"]','Central-hall');a.change('[data-manual="delegates"]','20');a.click('[data-action="manual-save"]');assert.equal(a.ui.getPlan().slots.length,0);assert.match(a.$('[data-hp-status]').textContent,/not available/);
 a.change('[data-manual="congregationId"]','central');a.click('[data-action="manual-save"]');assert.equal(a.ui.getPlan().slots.length,1);assert.equal(a.ui.getPlan().slots[0].delegates,20);
});
test('a planned host can move to another approved venue or be removed without altering map assignments',()=>{
 const a=setup();a.demand(50,0);a.click('[data-action="suggest"]');a.click('[data-action="accept"]');const before=JSON.stringify(a.source.assignments);a.click('[data-action="edit-slot"]');a.change('[data-manual="meetingPointId"]','South-hall');a.click('[data-action="manual-save"]');assert.equal(a.ui.getPlan().slots[0].meetingPointId,'South-hall');a.click('[data-action="remove-slot"]');assert.equal(a.ui.getPlan().slots.length,0);assert.equal(JSON.stringify(a.source.assignments),before);
});
test('changed approval invalidates a preview and flags existing slots without erasing them',()=>{
 const a=setup();a.demand(50,0);a.click('[data-action="suggest"]');a.source.locations[0].busStatus='not-suitable';a.ui.setData(structuredClone(a.source));assert.equal(a.$('[data-action="accept"]'),null);
 a.source.locations[0].busStatus='approved';a.ui.setData(structuredClone(a.source));a.click('[data-action="suggest"]');a.click('[data-action="accept"]');a.source.locations[0].busStatus='conditional';a.ui.setData(structuredClone(a.source));assert.equal(a.ui.getPlan().slots.length,1);assert.equal(a.ui.getReport().hostedCount,0);assert.match(a.$('[data-hp-slots]').textContent,/not currently approved/);
});
test('data updates cannot leave stale suggestions applicable after approval changes',()=>{
 const a=setup();a.demand(50,0);a.click('[data-action="suggest"]');const next=structuredClone(a.source);next.locations[0].busStatus='conditional';a.ui.setData(next);assert.equal(a.$('[data-action="accept"]'),null);
});
test('device saves reload expected delegates, availability and slots with unsaved-draft confirmation',()=>{
 const a=setup();a.demand(50,0);a.click('[data-action="suggest"]');a.click('[data-action="accept"]');a.click('[data-action="save-device"]');a.change('[data-date="2027-05-23"] [data-day-field="total"]','75');a.click('[data-action="load-device"]');assert.equal(a.ui.getPlan().days[0].total,75);a.click('[data-action="confirm-load"]');assert.equal(a.ui.getPlan().days[0].total,50);assert.equal(a.ui.getPlan().slots.length,1);
});
test('shared revisions and save errors protect the current draft',async()=>{
 const calls=[],a=setup({saveShared:async(plan,ref)=>{calls.push(ref);throw Error('This shared plan changed elsewhere.');}});const plan=defaultHostingPlan();plan.name='Shared May plan';a.ui.setShared({items:[{id:'existing',revision:2,plan}],read:true,write:true,current:true,enabled:true});a.click('[data-action="load-shared"]');a.demand(50,0);a.click('[data-action="save-shared"]');await settle();assert.deepEqual(calls[0],{id:'existing',revision:2});assert.equal(a.ui.getPlan().days[0].total,50);assert.match(a.$('[data-hp-status]').textContent,/changed elsewhere/);assert.equal(a.$('[data-hp-editor]').disabled,false);
});
test('revoking access during a shared save clears the private plan and ignores late completion',async()=>{
 const pending=deferred(),a=setup({saveShared:()=>pending.promise});const plan=defaultHostingPlan();plan.name='Private May plan';a.ui.setShared({items:[{id:'existing',revision:1,plan}],read:true,write:true,current:true,enabled:true});a.click('[data-action="load-shared"]');a.click('[data-action="save-shared"]');a.ui.setShared({reset:true});pending.resolve({id:'existing',revision:2});await settle();assert.equal(a.root.textContent.includes('Private May plan'),false);assert.equal(a.$('[data-action="save-shared"]').disabled,true);assert.equal(a.$('[data-hp-editor]').disabled,false);
});
test('viewers can try local alternatives but cannot save shared plans or delete them',()=>{
 const a=setup();a.ui.setShared({items:[],read:true,write:false,current:true,enabled:true});a.demand();assert.equal(a.ui.getPlan().days[0].total,100);assert.equal(a.$('[data-action="save-shared"]').disabled,true);assert.equal(a.$('[data-action="delete"]'),null);
});
test('meeting capacity is editable and bulk clearing requires confirmation',()=>{
 const a=setup();a.demand(50,0);a.change('[data-meeting-limit="Central-hall"]','25');a.click('[data-action="suggest"]');a.click('[data-action="accept"]');assert.ok(a.ui.getPlan().slots.length);a.click('[data-action="clear-day"]');assert.ok(a.ui.getPlan().slots.length);a.click('[data-action="confirm-clear-day"]');assert.equal(a.ui.getPlan().slots.length,0);
});
test('Excel gets the full seven-day plan and map actions use the chosen real location',async()=>{
 let exported,mapped;const a=setup({exportExcel:(plan,data)=>{exported={plan,data};},showMeeting:id=>{mapped=id;}});a.demand();a.click('[data-action="excel"]');await settle();assert.equal(exported.plan.days.length,7);a.click('[data-action="map"][data-id="South-hall"]');assert.equal(mapped,'South-hall');
});
test('names and notes are rendered as text, not executable markup',()=>{
 const a=setup();a.source.congregations[0].name='<img src=x onerror=alert(1)>';a.ui.setData(structuredClone(a.source));a.click('[data-action="profile"][data-id="central"]');a.change('[data-profile="notes"]','</textarea><svg onload=alert(1)>');assert.equal(a.root.querySelector('img'),null);assert.equal(a.root.querySelector('svg'),null);
});
test('SMPW entries update host demand, invalidate old suggestions and survive a device save',()=>{
 const a=setup(),field=key=>'[data-date="2027-05-23"] [data-day-field="'+key+'"]';
 const row='[data-hp-days] tr[data-date="2027-05-23"] ';
 a.demand(100,40);a.click('[data-action="suggest"]');assert.ok(a.$('[data-action="accept"]'));
 a.change(field('smpw'),'30');a.change(field('smpwDtc'),'10');
 assert.equal(a.$('[data-action="accept"]'),null);
 assert.match(a.$(row+'[data-coverage="total"]').textContent,/70 still to assign/);
 assert.deepEqual(a.ui.getReport().days[0].demand,{ccc:40,dtc:30});
 a.click('[data-action="save-device"]');a.change(field('smpwDtc'),'');a.change(field('smpw'),'');
 assert.equal(a.ui.getReport().days[0].forCongregations,100);
 a.click('[data-action="load-device"]');a.click('[data-action="confirm-load"]');
 assert.equal(a.$(field('smpw')).value,'30');assert.equal(a.$(field('smpwDtc')).value,'10');
 a.click('[data-action="suggest"]');a.click('[data-action="accept"]');
 assert.match(a.$(row+'[data-coverage="total"]').textContent,/0 still to assign/);
 a.change(field('smpw'),'100');a.change(field('smpwDtc'),'40');a.click('[data-action="suggest"]');
 assert.match(a.$('[data-hp-preview]').textContent,/needs for this day are covered/);
});
const inputEvent=(a,selector,value)=>{const field=a.$(selector);field.value=value;field.dispatchEvent(new a.dom.window.Event('input',{bubbles:true}));};
const dayField=key=>'[data-date="2027-05-23"] [data-day-field="'+key+'"]';
const memory=()=>{const entries=new Map();return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};};
const access=(plan,revision=1)=>({read:true,write:true,current:true,enabled:true,items:[{id:'shared',revision,plan}]});
test('typing saves all daily counts before blur and restores zero, blank and the updated radius',()=>{
 const storage=memory(),a=setup({storage});
 inputEvent(a,dayField('total'),'120');inputEvent(a,dayField('dtc'),'20');inputEvent(a,dayField('smpw'),'30');inputEvent(a,dayField('smpwDtc'),'7');
 inputEvent(a,'[data-setting="localMiles"]','32');
 const b=setup({storage});assert.deepEqual(b.ui.getReport().days[0].demand,{ccc:77,dtc:13});
 assert.match(b.$('.hp-host-guide strong').textContent,/32 straight-line miles/);
 inputEvent(b,dayField('total'),'0');assert.equal(setup({storage}).ui.getPlan().days[0].total,0);
 inputEvent(b,dayField('total'),'');assert.equal(setup({storage}).ui.getPlan().days[0].total,null);
});
test('a personal draft never creates a shared plan automatically; storage errors stay visible',async()=>{
 let writes=0;const a=setup({autosaveDelay:0,saveShared:async()=>{writes++;}});a.ui.setShared(access(defaultHostingPlan()));
 inputEvent(a,dayField('total'),'75');await settle();assert.equal(writes,0);
 const blocked=setup({storage:{getItem:()=>null,setItem:()=>{throw Error('quota');}}});
 inputEvent(blocked,dayField('total'),'45');assert.match(blocked.$('[data-hp-save-note]').textContent,/could not save/);
});
test('a shared plan serializes writes and saves later typing using the returned revision',async()=>{
 const first=deferred(),calls=[];const a=setup({initialOwner:'alice',autosaveDelay:0,saveShared:async(p,r)=>{
  calls.push([p.days[0].total,r.revision]);return calls.length===1?first.promise:{id:'shared',revision:3};
 }});a.ui.setShared(access(defaultHostingPlan()));a.click('[data-action="load-shared"]');
 inputEvent(a,dayField('total'),'45');await settle();inputEvent(a,dayField('total'),'65');await settle();
 assert.deepEqual(calls,[[45,1]]);first.resolve({id:'shared',revision:2});await settle();await settle();
 assert.deepEqual(calls,[[45,1],[65,2]]);assert.match(a.$('[data-hp-save-note]').textContent,/up to date/);
});
test('returning resumes pending edits only for the same authorized shared plan and account',async()=>{
 const storage=memory(),a=setup({storage,initialOwner:'alice',autosaveDelay:60000}),original=defaultHostingPlan();a.ui.setShared(access(original));
 a.click('[data-action="load-shared"]');inputEvent(a,dayField('total'),'77');a.dom.window.close();
 const guest=setup({storage,initialOwner:'bob'});assert.equal(guest.ui.getPlan().days[0].total,null);
 const calls=[],b=setup({storage,initialOwner:'alice',autosaveDelay:0,saveShared:async(p,r)=>{calls.push([p.days[0].total,r.revision]);return {id:'shared',revision:2};}});
 assert.equal(b.ui.getPlan().days[0].total,null);b.ui.setShared(access(original));await settle();
 assert.deepEqual(calls,[[77,1]]);
 b.ui.setShared({reset:true,accountId:'bob'});assert.equal(b.ui.getPlan().days[0].total,null);
});
test('a newer shared revision keeps the returning local edit for recovery without overwriting a teammate',async()=>{
 const storage=memory(),initial=defaultHostingPlan(),a=setup({storage,initialOwner:'alice',autosaveDelay:60000});a.ui.setShared(access(initial));a.click('[data-action="load-shared"]');inputEvent(a,dayField('total'),'45');a.dom.window.close();
 const newer=structuredClone(initial);newer.days[0].total=80;let writes=0;
 const b=setup({storage,initialOwner:'alice',autosaveDelay:0,saveShared:async()=>{writes++;}});b.ui.setShared(access(newer,2));
 await settle();assert.equal(writes,0);assert.equal(b.ui.getPlan().days[0].total,45);assert.match(b.$('[data-hp-save-note]').textContent,/Another editor/);
});
test('a reload during a shared save reconciles its own acknowledged write and sends the final edit',async()=>{
 const storage=memory(),first=deferred(),original=defaultHostingPlan();
 const a=setup({storage,initialOwner:'alice',autosaveDelay:0,saveShared:()=>first.promise});a.ui.setShared(access(original));a.click('[data-action="load-shared"]');
 inputEvent(a,dayField('total'),'40');await settle();inputEvent(a,dayField('total'),'44');a.dom.window.close();
 const remote=structuredClone(original);remote.days[0].total=40;
 let sent;const b=setup({storage,initialOwner:'alice',autosaveDelay:0,saveShared:async(p,ref)=>{sent=[p.days[0].total,ref.revision];return {id:'shared',revision:3};}});
 b.ui.setShared(access(remote,2));await settle();assert.deepEqual(sent,[44,2]);
});
test('viewing a shared plan does not opt personal edits into a later automatic team save',async()=>{
 let writes=0;const a=setup({autosaveDelay:0,saveShared:async()=>{writes++;}}),permission=access(defaultHostingPlan());
 a.ui.setShared({...permission,write:false});a.click('[data-action="load-shared"]');inputEvent(a,dayField('total'),'42');
 a.ui.setShared(permission);await settle();assert.equal(writes,0);assert.equal(a.ui.getPlan().days[0].total,42);
});

test('manage publishers combines invited helpers and visiting volunteers, saves counts, and keeps one delegate group',()=>{
 const a=setup(),date=SERVICE_DATES[0];
 for(const c of a.source.congregations)Object.assign(c,{planningRole:'invited',publishers:35});
 a.source.congregations.find(c=>c.id==='visiting').planningRole='volunteer-only';
 a.ui.setData(a.source);a.demand(50,0);a.click('[data-action="suggest"]');a.click('[data-action="accept"]');
 a.click('[data-action="staff"]');
 const type=(selector,value)=>{const el=a.$(selector);el.value=value;el.dispatchEvent(new a.dom.window.Event('input',{bubbles:true}));};
 a.change('[data-support-choice]','visiting');type('[data-support-count]','15');
 assert.equal(a.$('[data-action="add-support"]').disabled,true);a.check('[data-support-date]',true);
 a.click('[data-action="add-support"]');assert.match(a.$('[data-staff-summary]').textContent,/Ministry target met/);
 assert.match(a.$('.hp-staff-list .hp-reserve').textContent,/Visiting Congregation/);
 a.change('[data-support-choice]','south');type('[data-support-count]','50');a.click('[data-action="add-support"]');
 assert.match(a.$('[data-staff-summary]').textContent,/Ministry and hospitality targets met/);
 type('[data-lead-count]','25');assert.match(a.$('[data-staff-summary]').textContent,/10 more needed/);
 const persisted=JSON.parse([...a.saved].find(([key])=>key.endsWith('.draft'))[1]).plan;
 assert.equal(persisted.slots[0].leadPublishers,25);assert.equal(persisted.slots[0].support.length,2);
 assert.equal(a.ui.getReport().days[0].planned.ccc,50);assert.deepEqual(a.ui.getPlan().profiles.find(p=>p.id==='visiting').dates,[date]);
 a.click('[data-action="close-staff"]');a.click('[data-action="edit-slot"]');a.click('[data-action="manual-save"]');
 assert.deepEqual(a.ui.getPlan().slots[0].support,persisted.slots[0].support);
 a.click('[data-action="staff"]');a.click('[data-action="remove-support"][data-id="visiting"]');
 assert.equal(a.ui.getPlan().slots[0].support.length,1);assert.match(a.$('[data-staff-summary]').textContent,/25 more needed/);
});

test('a location decision requires the open plan, edit rights and explicit confirmation',async()=>{
 const writes=[],a=setup({autosaveDelay:0,saveShared:async(plan,ref)=>{writes.push(plan);return {...ref,revision:2};}});
 const plan=defaultHostingPlan();plan.proposal=true;
 plan.slots=[{id:'group',date:SERVICE_DATES[0],hub:'ccc',congregationId:'central',delegates:50,meetingPointId:'Central-hall'}];
 const button='[data-action="location-decision"]';
 a.ui.setShared(access(plan));
 assert.throws(()=>a.ui.reviewLocation('group',{...plan,name:'Outdated'},'shared'),/preview/);
 a.click('[data-action="load-shared"]');
 assert.match(a.$(button).textContent,/Make official/i);
 let prompt='';a.dom.window.confirm=msg=>{prompt=msg;return false;};
 a.click(button);assert.match(prompt,/Central Congregation/);assert.match(prompt,/Central-hall/);
 assert.equal(writes.length,0);assert.ok(!a.ui.getPlan().slots[0].official);
 a.dom.window.confirm=()=>true;a.click(button);await settle();await settle();
 assert.equal(writes.length,1);assert.equal(writes[0].slots[0].official,true);
 assert.match(a.$(button).textContent,/proposed/i);
 a.click(button);await settle();await settle();
 assert.equal(a.ui.getPlan().slots[0].official,false);
 a.ui.setShared({...access(plan,2),write:false});
 assert.throws(()=>a.ui.reviewLocation('group'),/edit access/);
 a.dom.window.close();
});

test('confirmation can open the exact shared schedule behind a directory preview and protects other drafts',async()=>{
 const writes=[],a=setup({autosaveDelay:0,saveShared:async(plan,ref)=>{writes.push({plan,ref});return {...ref,revision:2};}});
 const plan=defaultHostingPlan();plan.proposal=true;
 plan.slots=[{id:'group',date:SERVICE_DATES[0],hub:'ccc',congregationId:'central',delegates:50,meetingPointId:'Central-hall'}];
 a.ui.setShared(access(plan));
 const preview=a.ui.getRosterPlans()[0].plan;
 a.dom.window.confirm=()=>false;
 assert.equal(a.ui.reviewLocation('group',preview,'auto'),'');
 assert.equal(a.ui.getPlan().slots.length,0);
 a.dom.window.confirm=msg=>msg.includes('shared schedule');
 assert.match(a.ui.reviewLocation('group',preview,'auto'),/official/);
 await settle();await settle();assert.equal(writes.length,1);
 assert.deepEqual(writes[0].ref,{id:'shared',revision:1});assert.equal(writes[0].plan.slots[0].official,true);
 assert.equal(preview.slots[0].official,undefined);
 a.dom.window.close();
 const b=setup();b.ui.setShared(access(plan));b.demand();
 assert.throws(()=>b.ui.reviewLocation('group',plan,'shared'),/preview/);
 assert.equal(b.ui.getPlan().slots.length,0);b.dom.window.close();
});

const group=(id,opts={})=>({id,date:SERVICE_DATES[0],hub:'ccc',congregationId:'central',delegates:50,meetingPointId:'Central-hall',...opts});
const bulk='[data-action="make-all-official"]';
function reviewDialog(a){
 const dialog=a.$('.location-review-dialog');
 // jsdom does not implement native modal opening and closing.
 dialog.showModal=()=>dialog.setAttribute('open','');
 dialog.close=()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new a.dom.window.Event('close'));};
 a.dom.window.confirm=()=>{throw Error('Bulk decisions require the in-page review.');};
 return dialog;
}
test('confirming 158 proposed groups from the directory prompts once and saves the selected plan once',async()=>{
 const writes=[],a=setup({autosaveDelay:0,saveShared:async(plan,ref)=>{writes.push({plan,ref});return {...ref,revision:2};}});
 const plan={...defaultHostingPlan(),proposal:true,slots:Array.from({length:158},(_,i)=>
   group('g'+i,{date:SERVICE_DATES[i%7],support:[{id:'south',publishers:10}]}))};
 a.ui.setShared(access(plan));
 const view=a.ui.getRosterPlans()[0].plan;
 const panel=a.$('[data-hp-location-review]');
 a.ui.updateLocationReview(panel,view);
 assert.match(a.$(bulk).textContent,/158/);
 const dialog=reviewDialog(a);
 a.ui.reviewProposedLocations(view,'auto');
 assert.ok(dialog.open);assert.match(dialog.textContent,/158 proposed locations official/);
 assert.match(dialog.textContent,/all service dates/);assert.ok(dialog.textContent.includes(plan.name));
 a.click('[data-review-cancel]');
 assert.ok(!dialog.open);
 assert.equal(a.ui.getPlan().slots.length,0);
 a.ui.reviewProposedLocations(view,'shared');
 assert.equal(writes.length,0);
 a.click('[data-review-commit]');
 await settle();await settle();
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0].ref,{id:'shared',revision:1});
 assert.deepEqual(writes[0].plan,{...plan,slots:plan.slots.map(s=>({...s,official:true}))});
 assert.equal(view.slots[0].official,undefined);
 assert.equal(a.$(bulk).hidden,true);
 assert.throws(()=>a.ui.reviewProposedLocations(),/no proposed/i);
 assert.throws(()=>a.ui.reviewProposedLocations(view,'shared'),/preview/);
 a.click('[data-return-all]');
 assert.match(dialog.textContent,/Return 158 official locations/);
 assert.equal(writes.length,1);
 a.click('[data-review-commit]');await settle();await settle();
 assert.equal(writes.length,2);assert.equal(writes[1].ref.revision,2);
 assert.ok(writes[1].plan.slots.every(s=>s.official===false));
 a.dom.window.close();
});
test('Daily hosting only confirms proposals at approved pinned locations and leaves the other statuses intact',async()=>{
 const a=setup();
 a.source.locations.push({...p('No-pin',39.74),lng:null});
 a.ui.setData(a.source);
 const plan={...defaultHostingPlan(),slots:[
   group('scheduled'),group('official',{official:true}),group('ready',{official:false,date:SERVICE_DATES[6]}),
   ...['Conditional-hall','No-pin','unknown'].map(id=>group(id,{official:false,meetingPointId:id}))
 ]};
 a.ui.setShared(access(plan));a.click('[data-action="load-shared"]');
 assert.match(a.$(bulk).textContent,/1 eligible location/);
 const dialog=reviewDialog(a);
 a.click(bulk);assert.match(dialog.textContent,/3 will stay proposed/);assert.deepEqual(a.ui.getPlan(),plan);
 a.click('[data-review-commit]');
 assert.deepEqual(a.ui.getPlan().slots.map(s=>s.official),[undefined,true,true,false,false,false]);
 assert.equal(a.$(bulk).hidden,true);
 assert.match(a.$('[data-hp-location-review] span').textContent,/3 locations still need approval or a map pin/);
 assert.throws(()=>a.ui.reviewProposedLocations(),/approval or a map pin/);
 a.dom.window.close();
});
test('bulk decisions protect view-only, stale, and unsaved plans and keep device-only edits local',async()=>{
 const plan={...defaultHostingPlan(),proposal:true,slots:[group('first')]};
 const a=setup({autosaveDelay:0,saveShared:async()=>{throw Error('Unexpected write');}});
 a.ui.setShared({...access(plan),write:false});
 a.ui.loadPlan(plan);
 assert.ok(a.$('[data-hp-location-review]').hidden);
 assert.throws(()=>a.ui.reviewProposedLocations(),/edit access/);
 a.ui.setShared(access(plan));
 a.ui.setData({...a.source,ready:false});
 assert.throws(()=>a.ui.reviewProposedLocations(),/edit access/);
 a.ui.setData(a.source);
 a.demand();
 assert.throws(()=>a.ui.reviewProposedLocations(plan,'shared'),/preview/);
 reviewDialog(a);
 a.click(bulk);a.click('[data-review-commit]');await settle();
 assert.equal(a.ui.getPlan().slots[0].official,true);
 assert.match(a.$('[data-hp-status]').textContent,/Save the shared plan/);
 assert.equal(a.ui.getRosterPlans()[0].plan.slots[0].official,undefined);
 a.dom.window.close();
});
test('a change in approval during the review prevents a stale confirmation',()=>{
 const a=setup(),plan={...defaultHostingPlan(),proposal:true,slots:[group('only')]};
 a.ui.setShared(access(plan));a.click('[data-action="load-shared"]');
 reviewDialog(a);a.click(bulk);
 a.source.locations[0].busStatus='conditional';a.ui.setData(a.source);
 a.click('[data-review-commit]');
 assert.deepEqual(a.ui.getPlan(),plan);
 assert.match(a.$('[data-hp-status]').textContent,/approvals changed/);
 a.dom.window.close();
});
