import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {mountWorkspace} from '../contacts/ui.mjs';
import {empty,standard,validatedUpdate,progress,change,readRecord,checklist,itemId} from '../contacts/model.mjs';

const html=readFileSync(new URL('../contacts/index.html',import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function open(t){
 const dom=new JSDOM(html,{url:'https://example.test/contacts/'}),doc=dom.window.document,root=doc.querySelector('#contacts');
 const records=new Map(),prompts=[];
 const state={allow:true,fail:false};
 const ui=mountWorkspace(root,{initialId:'one',confirm:q=>{prompts.push(q);return state.allow;},print:()=>{},
  save:async(key,rev,action)=>{
   if(state.fail)throw Error('Test write failed');
   const next=validatedUpdate(records.get(key),key,rev,action);
   records.set(key,next);return next;
  }});
 const rows=['one','two'].map((id,i)=>({id,name:'Group '+id,planningRole:i?'volunteer-only':'invited',groups:[]}));
 ui.setRows(rows,[{id:'auto',name:'Auto'}],'auto',()=>{},'');ui.sync(new Map(records),true);
 const $=s=>root.querySelector(s);
 const input=(s,value)=>{$(s).value=value;$(s).dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
 const click=async s=>{$(s).click();await tick();};
 t.after(()=>{ui.close();dom.window.close();});
 return {root,ui,records,state,prompts,$,click,input};
}
test('private record validation prevents stale edits, malformed data and copying contact details into the shared checklist',()=>{
 const one=validatedUpdate(null,'one',0,{type:'contacts',people:[{name:'One',mobile:'555-0100'},{name:'Two',email:'two@example.org'}],notes:'Private'});
 assert.equal(progress(one,empty('all')).contacts,2);
 assert.equal(standard.length,16);assert.equal(new Set(standard.map(t=>t.id)).size,standard.length);
 assert.throws(()=>validatedUpdate(one,'one',0,{type:'add',title:'Lost update'}),/another device/);
 assert.throws(()=>readRecord(one,'two'),/Unrecognized/);
 assert.throws(()=>change(one,{type:'contacts',people:[{}]}),/assistant/);
 assert.throws(()=>change(one,{type:'contacts',people:[{email:'error'},{}],notes:''}),/address/);
 assert.throws(()=>change(empty('all'),{type:'contacts',people:one.people}),/one congregation/);
 const common=change(empty('all'),{type:'add',title:' Review  parking '});
 assert.equal(itemId(common.items[0]),itemId('review parking'));
 assert.throws(()=>change(common,{type:'add',title:'review parking'}),/already/);
 assert.ok(!('people' in common)&&!('marks' in common)&&!('notes' in common));
});
test('a local item can be added to everyone while retaining separate answers and contact drafts',async t=>{
 const {records,$,input,click,prompts,state,ui}=open(t);
 assert.equal($('#progress').max,16);
 input('#p0name','Captain');input('#p0mobile','555-0101');input('#p1name','Assistant');input('#p1jwpub','second@example.org');input('#notes','Private');
 input('#newItem','Map <img src=x>');await click('#custom button');
 assert.equal($('#tasks img'),null);assert.equal(records.size,1);
 await click('.task:last-child input');
 assert.equal($('#notes').value,'Private');assert.equal(ui.pending(),true);
 await click('#saveContacts');assert.equal(ui.pending(),false);
 assert.equal(records.get('one').notes,'Private');assert.match($('#contactCount').textContent,/2 of 2/);
 state.allow=false;await click('[data-act=share]');assert.equal(records.has('all'),false);
 state.allow=true;await click('[data-act=share]');assert.match(prompts.at(-1),/all 2/);
 assert.equal($('#progress').max,17);assert.equal($('.task:last-child input').checked,true);
 await click('#directory [data-id=two]');assert.equal($('#notes').value,'');assert.equal($('#p0name').value,'');
 assert.equal($('.task:last-child input').checked,false);
 await click('.task:last-child [data-act=na]');assert.match($('#totals').textContent,/1 N\/A/);
 await click('.task:last-child [data-act=na]');assert.equal($('#progress').value,0);
 await click('.task:last-child [data-act=remove]');assert.equal($('#progress').max,16);
 await click('#directory [data-id=one]');assert.equal($('#progress').value,1);
 assert.equal($('#notes').value,'Private');
 assert.equal(checklist(records.get('one'),records.get('all')).at(-1).scope,'local');
 ui.close();assert.equal($('#notes'),null);assert.equal($('#directory'),null);
});
test('connection failures and remote changes do not overwrite edits or advertise a failed save',async t=>{
 const {ui,$,click,input,state,records}=open(t);
 ui.sync(null,false);assert.equal($('.task input').disabled,true);ui.sync(new Map(),true);
 state.fail=true;await click('.task input');assert.equal($('.task input').checked,false);
 assert.match($('#saveStatus').textContent,/failed/);assert.equal(records.size,0);
 state.fail=false;input('#newItem','Verify backup');input('#scope','all');await click('#custom button');
 assert.deepEqual(records.get('all').items,['Verify backup']);
 input('#notes','Draft');state.allow=false;await click('#directory [data-id=two]');
 assert.equal($('#congregation').textContent,'Group one');
 ui.sync(new Map([...records,['one',change(empty('one'),{type:'contacts',people:[{},{}],notes:'Other browser'})]]),true);
 assert.equal($('#notes').value,'Draft');assert.equal($('#saveContacts').disabled,true);
 state.allow=true;await click('#discard');assert.equal($('#notes').value,'Other browser');
});
