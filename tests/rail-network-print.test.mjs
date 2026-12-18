import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {openPrintPreview} from '../assignments/meeting-print.mjs';
import {atlasFor} from '../assignments/meeting-atlas.mjs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {comparisonRows} from '../assignments/rail-overview.mjs';
import {railNetworkSvg} from '../assignments/rail-network.mjs';

const locations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations;
const data={locations,congregations:[]};
test('The schematic shows each RTD station once and links only operating trains to schedules',()=>{
 const svg=railNetworkSvg(comparisonRows({stops:railDefaults,locations}));
 const markers=[...svg.matchAll(/data-station="(rtd-\d+)"/g)].map(m=>m[1]);
 assert.equal(markers.length,77);
 assert.deepEqual(markers.sort(),locations.map(s=>s.id).sort());
 const letters=[...svg.matchAll(/\/route\/([A-Z])\/schedule/g)].map(m=>m[1]);
 assert.deepEqual([...new Set(letters)].sort(),[...'ABCEGNRW']);
 assert.match(svg,/January 3, 2027 service plan/);
 assert.match(svg,/D, H and L are suspended/);
 assert.match(svg,/temporary T ends/);
 for(const [id,code] of [[175,'S1'],[60,'S6'],[89,'A1'],[119,'A12']]){
  const stop=svg.split('data-station="rtd-'+id+'"')[1].split('</g>')[0];
  assert.ok(stop.includes('>'+code+'</text>'));
 }
});
test('A new selection on the network replaces a coded station without exposing custom text',()=>{
 const stations=railDefaults.slice();
 stations[1]={id:'rtd-221',place:'<script>alert(1)</script>'};
 const svg=railNetworkSvg(comparisonRows({stops:stations,locations}));
 assert.match(svg,/data-station="rtd-221"[^]*?>S2<\/text>/);
 assert.ok(svg.split('data-station="rtd-176"')[1].split('</g>')[0].includes('>A13</text>'));
 assert.doesNotMatch(svg,/script>|NaN|undefined/);
});
const scheduled=()=>{
 const rows=railDefaults.map(({id},i)=>({
  meetingPointId:id,point:locations.find(s=>s.id===id),congregationId:String(i),valid:true,staffing:{helpers:[]}
 }));
 return {plan:{name:'Test plan',railStops:structuredClone(railDefaults)},days:[{date:'2027-05-24',rows}]};
};

// Exercise the actual preview controller, not a duplicate of its template.
function preview(kind,{report=scheduled(),stops=railDefaults}={}){
 const fields=new Map(),element=()=>({
  parentElement:{},listeners:{},setAttribute(){},focus(){},showModal(){},
  addEventListener(key,fn){this.listeners[key]=fn;},
  change(value){this.value=value;this.listeners.change();}
 });
 const field=key=>{
  if(!fields.has(key))fields.set(key,element());
  return fields.get(key);
 };
 const dialog={...element(),querySelector:field};
 const doc={body:{append(){}},createElement:()=>dialog};
 let style,printed=false;
 const page={
  head:{append(node){style=node;}},body:{},createElement:element,
  querySelectorAll(selector){
   assert.equal(selector,'img.rail-base');
   return page.body.innerHTML.includes('class="rail-base"')?[{naturalWidth:1200,decode:async()=>{}}]:[];
  }
 };
 const frame=field('iframe');
 frame.contentDocument=page;
 frame.contentWindow={scrollTo(){},focus(){},print(){printed=true;}};
 field('[data-style]').value='simple';
 field('[data-closeups]').checked=true;
 const mode=field('[data-mode]');
 Object.defineProperty(mode,'selectedOptions',{get(){return [{textContent:this.value}];}});
 openPrintPreview(doc,report,data,String,()=>'<section>Schedule</section>',{
  railOnly:kind==='rail',railMode:kind,selectedStops:stops
 });
 assert.match(dialog.innerHTML,/<option value="rail-network">RTD rail network only<\/option>/);
 assert.equal(mode.value,kind);
 const atlas=atlasFor(report,data,String);
 const expected=railNetworkSvg(comparisonRows({stops,locations,atlas}));
 const ready=async()=>{
  const print=field('[data-print]'),message=field('[data-message]');
  for(let i=0;i<400&&print.disabled;i++){
   if(message.textContent.startsWith('Could not prepare'))assert.fail(message.textContent);
   await delay(5);
  }
  assert.equal(print.disabled,false,message.textContent);
  const sections=page.body.innerHTML.match(/<section\b[\s\S]*?<\/section>/g)||[];
  const networks=sections.filter(s=>s.includes('class="rail-network"'));
  assert.equal(networks.length,1);
  assert.ok(networks[0].includes(expected),'the network uses all current station codes from this plan');
  assert.match(message.textContent,/RTD network · 77 stations/);
  assert.match(page.title,/RTD|rail-network/);
  return {sections,css:style.textContent,note:message.textContent};
 };
 return {ready,field,mode,page,print(){field('[data-print]').listeners.click();assert.ok(printed);}};
}

test('Combined and alternatives print the same full-size network as the second page',async()=>{
 const p=preview('rail-all');
 const all=await p.ready();
 assert.equal(all.sections.length,2);
 assert.match(all.sections[0],/Paco Sánchez Park/);
 assert.match(all.sections[0],/Wynkoop Plaza/);
 assert.match(all.sections[1],/class="rail-network"/);
 const ids=Array.from(all.sections[1].matchAll(/data-station="([^"]+)"/g),m=>m[1]);
 assert.equal(ids.length,77);
 assert.deepEqual(ids.sort(),locations.map(s=>s.id).sort());
 assert.match(all.css,/@page\{size:17in 11in/);
 assert.match(all.note,/6 selected · 12 potential stations/);
 assert.match(all.note,/Page 2 · RTD network/);
 p.mode.change('rail-alternatives');
 const other=await p.ready();
 assert.equal(other.sections.length,14);
 assert.doesNotMatch(other.sections[0],/Paco Sánchez Park/);
 assert.match(other.sections[0],/Wynkoop Plaza/);
 assert.equal(other.sections[1],all.sections[1]);
 assert.equal(p.field('[data-day]').parentElement.hidden,true);
 assert.equal(p.field('[data-details-label]').hidden,false);
 for(const [i,page] of other.sections.slice(2).entries()){
  assert.equal((page.match(/data-rail-pin=/g)||[]).length,3);
  assert.match(page,/Suggested meeting location/);
  assert.match(page,/Suggested parking/);
  assert.ok(page.includes('Potential_Station_Guide.pdf#page='+(3+i)+'"'));
 }
 const closeups=p.field('[data-closeups]');
 closeups.checked=false;
 closeups.listeners.change();
 const short=await p.ready();
 assert.deepEqual(short.sections,other.sections.slice(0,2));
 p.print();
});

test('Potential close-ups follow changed picks and only link to the matching reference sheets',async()=>{
 const stops=structuredClone(railDefaults);
 stops[1]={id:'rtd-89',place:'Private meeting',address:'Test address'};
 const report={records:[]};
 const p=preview('rail-alternatives',{report,stops});
 const {sections}=await p.ready();
 assert.equal(sections.length,14);
 assert.match(sections[2],/Sculpture Park/);
 assert.match(sections[2],/Potential_Station_Guide\.pdf#page=4"/);
 assert.match(sections.at(-1),/Knox/);
 assert.match(sections.at(-1),/Selected_Rail_Stations\.pdf#page=4"/);
 assert.doesNotMatch(sections.slice(2).join(''),/Wynkoop Plaza|Private meeting|Test address|undefined|NaN/);
});

test('Selected packet keeps page two before the six close-ups, including when switching print options',async()=>{
 const previous=globalThis.requestAnimationFrame;
 globalThis.requestAnimationFrame=fn=>setImmediate(fn);
 try{
  const p=preview('rail');
  const first=await p.ready();
  assert.equal(first.sections.length,8);
  assert.match(first.sections[0],/Selected rail stations/);
  assert.match(first.sections[1],/class="rail-network"/);
  assert.ok(first.sections.slice(2).every(s=>s.includes('rail-closeup')));
  assert.match(first.note,/6 close-ups/);
  assert.match(first.note,/Page 2 · RTD network/);
  assert.doesNotMatch(first.css,/17in 11in/);
  const closeups=p.field('[data-closeups]');
  closeups.checked=false;
  closeups.listeners.change();
  const brief=await p.ready();
  assert.equal(brief.sections.length,2);
  assert.equal(brief.sections[1],first.sections[1]);
  assert.doesNotMatch(brief.note,/close-ups/);
  p.mode.change('rail-network');
  const standalone=await p.ready();
  assert.deepEqual(standalone.sections,[brief.sections[1]]);
  assert.match(standalone.css,/17in 11in/);
  p.mode.change('rail');
  const back=await p.ready();
  assert.doesNotMatch(back.css,/17in 11in/);
  assert.equal(p.field('[data-details-label]').hidden,false);
  assert.equal(p.field('[data-day]').parentElement.hidden,false);
  const extra=[89,67,69,70].map(id=>({id:'rtd-'+id,place:'Park',address:'Denver, CO'}));
  const expanded=await preview('rail',{stops:[...railDefaults,...extra]}).ready();
  const networkIndex=expanded.sections.findIndex(s=>s.includes('class="rail-network"'));
  assert.ok(networkIndex>1);
  assert.ok(expanded.note.includes('Page '+(networkIndex+1)+' · RTD network'));
  assert.equal(expanded.sections.length,networkIndex+11);
 }finally{
  if(previous===undefined)delete globalThis.requestAnimationFrame;
  else globalThis.requestAnimationFrame=previous;
 }
});

test('Network alone reflects changed picks and manual assignments without listing private meeting details',async()=>{
 const stops=structuredClone(railDefaults);
 stops[2]={id:'rtd-89',place:'Private assembly point',address:'Test-only street address'};
 const report={records:[{assigned:true,id:'extra',meetingPointId:'rtd-1',days:['Monday']}]};
 const p=preview('rail-network',{report,stops});
 const {sections,note}=await p.ready();
 assert.equal(sections.length,1);
 assert.doesNotMatch(sections[0],/Private assembly point|Test-only street address|rail-comparison/);
 assert.match(note,/7 selected · 12 potential stations/);
 for(const key of ['[data-details-label]','[data-style-label]','.mp-info strong'])assert.equal(p.field(key).hidden,true);
 assert.equal(p.field('[data-site]').parentElement.hidden,true);
 p.print();
});

test('A late rail import cannot overwrite a different report or its page size',async()=>{
 const p=preview('rail-all');
 p.mode.change('schedule');
 await delay(10);
 assert.equal(p.page.body.innerHTML,'<section>Schedule</section>');
 assert.equal(p.field('[data-print]').disabled,false);
 assert.equal(p.field('[data-site]').parentElement.hidden,false);
});
