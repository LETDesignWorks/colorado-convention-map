import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {mapCounts,volunteerBadge,mapSchedule,destinations,showPair} from '../assignments/meeting-focus.mjs';
import {meetingPanel,meetingDays} from '../assignments/meeting-days.mjs';

const site={id:'a',name:'Main hall',lat:39.7,lng:-104.9};
const lead={id:'l',name:'East',planningRole:'invited'};
const reserve={id:'v',name:'West <A>',planningRole:'volunteer-only',publishers:9};
const ordinary={...reserve,id:'x',planningRole:'invited'};
const esc=value=>String(value).replaceAll('<','&lt;').replaceAll('>','&gt;');
const date='2027-05-25';

test('map partners follow the selected slot IDs and preserve names, roles and source data',()=>{
 const byId=new Map([lead,reserve,ordinary].map(c=>[c.id,c]));
 const slot={id:'first',congregationId:'l',support:[{id:'v'}]};
 const plan={slots:[slot,{...slot,id:'second',support:[{id:'x'}]}]};
 const group={date,meetingPointId:'a',group:'first',role:'Lead',partners:reserve.name};
 const backup={...group,role:'Backup',partners:lead.name};
 const index=new Map([['l',[group,{...group,group:'second'}]],['v',[backup]]]);
 const stops=mapSchedule(index,plan,byId);
 assert.equal(stops.get('l')[0].volunteerPartners,'Volunteer-only partner · West <A>');
 assert.equal(stops.get('l')[1].volunteerPartners,undefined);
 assert.equal(stops.get('v')[0].volunteerPartners,undefined);
 assert.equal(stops.get('v')[0].role,'Backup');
 assert.equal(group.volunteerPartners,undefined);
 assert.equal(group.partners,'West <A>');
 const panel={};
 showPair(panel,lead,null,destinations(stops.get('l'),null,[site]),esc);
 assert.match(panel.innerHTML,/Volunteer-only partner · West &lt;A&gt;/);
 assert.doesNotMatch(panel.innerHTML,/West <A>/);
 showPair(panel,reserve,null,destinations([], {meetingPointId:'a'},[site]),esc);
 assert.match(panel.innerHTML,/West &lt;A&gt; \(Volunteer-only\)/);
 assert.match(panel.innerHTML,/Manual assignment/);
});

test('live meeting pins count each roster ID once across manual records and dates, including paired and rail pins',()=>{
 const source=readFileSync(new URL('../assignments/app-v3.mjs',import.meta.url),'utf8');
 const assignments=new Map([['v',{meetingPointId:'a'}]]);
 const schedule=new Map([['v',[{meetingPointId:'a'},{meetingPointId:'a'}]],['l',[{meetingPointId:'a'}]]]);
 const map={};
 const context=vm.createContext({map,CONGREGATIONS:[lead,reserve,ordinary],
  assignmentFor:id=>assignments.get(id),scheduleFor:id=>schedule.get(id)||[],mapCounts,volunteerBadge,
  tagMeetingIcon:icon=>icon,L:{divIcon:options=>options},selectedMeetingPointId:'',escapeHtml:esc,markerLabel:p=>p.name});
 vm.runInContext(source.slice(source.indexOf('function assignedCongregationsAt('),source.indexOf('function initMap()')),context);
 const counts=()=>context.assignedCountAt('a');
 const pin=()=>context.meetingPointIcon(site,counts()).html;
 assert.equal(counts().label,'2 assigned · 1 volunteer-only');
 assert.match(pin(),/assignment-count">2/);
 assert.match(pin(),/volunteer-map-badge/);
 map.pairedSites=new Map([['a',1]]);
 assert.match(pin(),/M1[\s\S]*volunteer-map-badge/);
 map.railOnly=true;
 map.recommendedStops=[site];
 assert.match(pin(),/★ 1[\s\S]*volunteer-map-badge/);
 schedule.delete('v');
 assert.equal(counts().volunteers,1);
 assignments.clear();
 assert.equal(counts().label,'1 assigned');
 assert.doesNotMatch(pin(),/volunteer-map-badge/);
});

test('scheduled and manual side panels flag volunteer-only congregations separately from planned counts',()=>{
 const report={plan:{},days:[{date,rows:[{meetingPointId:'a',congregationId:'l',congregation:lead,
   delegates:20,valid:true,staffing:{leadCount:50,helpers:[{...reserve,reserve:true}]}}]}]};
 const manual=[{c:{...reserve,id:'m',name:'North'},weekdays:['Wednesday']}];
 const {days,extra}=meetingDays(report,'a',manual);
 assert.deepEqual([days[0].publishers,days[0].standby,extra[0].publishers,extra[0].standby],[50,9,0,9]);
 const html=meetingPanel(site,report,manual,true);
 assert.match(html,/West &lt;A&gt; · <strong>Tuesday<\/strong><small><strong class="volunteer-label">Volunteer-only/);
 assert.match(html,/North · <strong>Wednesday<\/strong><small><strong class="volunteer-label">Volunteer-only/);
 assert.equal(html.match(/Volunteer-only/g).length,2);
});
