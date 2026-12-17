import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultHostingPlan} from '../assignments/hosting-model.mjs';
import {moveMeetings,optionsFor,backupMarkup,suggestions} from '../assignments/meeting-spots.mjs';
import {changePick} from '../assignments/rail-picks.mjs';
import {railOverview} from '../assignments/meeting-print.mjs';
import {chartLayout,railPage,streetUrl} from '../assignments/meeting-map-page.mjs';

function fixture(){
 const plan=defaultHostingPlan();
 const [a,b]=plan.days.slice(1,3).map(d=>d.date);
 const pt=(id,name,lat,extra={})=>({id,name,address:'1 Test Ave',lat,lng:-105,busStatus:'approved',...extra});
 const locations=[pt('a','Near <A>',39.8),pt('b','West',39.5),pt('c','Pending',39.7,{busStatus:'unknown'}),pt('d','No pin',null),
  ...[1,2,3].map(n=>pt('rtd-'+n,'Station '+n,39+n/10,{locationType:'rail-station'}))];
 const c={id:'x',name:'First',language:'English',planningRole:'invited',home:{point:locations[0]}};
 plan.proposal=true;
 plan.railStops=[1,2].map(n=>({id:'rtd-'+n,place:'Park '+n,address:'Road '+n}));
 plan.slots=[1,2].map(n=>({id:'s'+n,date:a,congregationId:n===1?'x':'y',support:[{id:'p'+n,publishers:22}],delegates:50,meetingPointId:'rtd-'+n}));
 const data={locations,ready:true,congregations:[c]};
 return {a,b,c,plan,data,moves:[1,2].map(n=>({id:'s'+n,from:'rtd-'+n,to:'a'}))};
}
test('Rail moves preserve the whole group and reject an overbooked batch without partial writes',()=>{
 const {plan,data,moves}=fixture(),prior=structuredClone(plan);
 assert.throws(()=>moveMeetings(plan,data,moves),/remaining space/);
 assert.deepEqual(plan,prior);
 assert.throws(()=>moveMeetings(plan,data,[{...moves[0],to:'c'}]));
 moves[1].to='b';moveMeetings(plan,data,moves);
 prior.slots[0].meetingPointId='a';prior.slots[1].meetingPointId='b';
 assert.deepEqual(plan,prior);
 assert.throws(()=>moveMeetings(plan,data,moves));
});
test('Backup halls and alternatives respect dates, exclusions, pins and daily group limits',()=>{
 const {plan,data,moves,a,b,c}=fixture();
 plan.meetingLimits=[{id:'a',groups:1,capacity:250}];
 moveMeetings(plan,data,moves.slice(0,1));
 assert.deepEqual(optionsFor(plan,data.locations,c.home.point,[a,b]).map(r=>[r.id,r.open]),[['a',[b]],['b',[a,b]]]);
 assert.doesNotMatch(backupMarkup(plan,data,a),/Near|Pending|Station|No pin/);
 assert.match(backupMarkup(plan,data,b),/Near &lt;A&gt;/);
 const options=suggestions({plan,data,c,former:'b',days:['Monday']});
 assert.doesNotMatch(options,/West|May 25|May 24/);
 assert.match(options,/May 31/);
 assert.match(suggestions({plan:null,data,c:{...c,home:null}}),/No verified home pin/);
 const reserve={id:'backup',planningRole:'volunteer-only',language:'English'};
 assert.match(suggestions({plan,data,c:reserve}),/Possible groups to support[\s\S]*First/);
 assert.equal(plan.slots.some(s=>s.support.some(h=>h.id==='backup')),false);
});
test('Station replacement keeps partners, prevents duplicates and changes the selected-only overview',()=>{
 const {plan,data}=fixture();
 const station={...plan.railStops[0],id:'rtd-3',place:'New park'};
 assert.throws(()=>changePick(plan,0,plan.railStops[1],data));
 changePick(plan,0,station,data);
 assert.equal(plan.slots[0].meetingPointId,'rtd-3');
 assert.equal(plan.slots[0].support[0].publishers,22);
 const atlas={references:[],sites:[]},sheet=railOverview(plan.railStops,data.locations,atlas);
 const svg=railPage(sheet,atlas);
 assert.match(svg,/Station 3/);assert.match(svg,/Station 2/);
 assert.doesNotMatch(svg,/Station 1|Near|West|NaN|Infinity/);
 const url=streetUrl(sheet);
 assert.match(url,/bboxSR=3857/);assert.doesNotMatch(url,/First|Station|Park|2027/);
 const layout=chartLayout(sheet,[]);
 for(const p of layout.homes)assert.ok(p.x>0&&p.x<500&&p.y>0&&p.y<462);
 assert.match(railPage(sheet,atlas,url),/USGS The National Map/);
 assert.doesNotMatch(svg,/<image/);
});
