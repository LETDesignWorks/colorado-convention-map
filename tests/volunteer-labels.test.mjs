import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignmentCheck,volunteerName,volunteerRole} from '../assignments/volunteer-only.mjs';
import {comparisonRows,railComparison} from '../assignments/rail-overview.mjs';
import {railNetworkSvg} from '../assignments/rail-network.mjs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {assignmentsAt} from '../assignments/rail-guide.mjs';

const byId=new Map([
 ['a',{name:'East',number:'101'}],['b',{name:'West',number:'102'}],
 ['v',{name:'North',number:'103',planningRole:'volunteer-only'}],
 ['other',{name:'Also East',number:'101'}]
]);
test('count repeats across dates and roles even for unconfirmed helpers, with stable congregation numbers',()=>{
 const plan={slots:[{date:'2027-05-24',congregationId:'a',support:[{id:'b'},{id:'v',pending:true}]}]};
 const check=()=>assignmentCheck(plan,byId);
 assert.equal(check(),'No repeats · 3 congregations · 1 volunteer-only');
 plan.slots.push({date:'2027-05-25',congregationId:'b',support:[{id:'v'}]});
 assert.equal(check(),'2 congregations repeat · 3 congregations · 1 volunteer-only');
 plan.slots[1].support=[];
 assert.equal(check(),'1 congregation repeats · 3 congregations · 1 volunteer-only');
 plan.slots[1]={date:'2027-05-24',congregationId:'other'};
 assert.match(check(),/^1 congregation repeats/);
 plan.slots.pop();
 assert.match(check(),/^No repeats/);
 plan.slots[0].support.push({id:'unknown'});
 assert.doesNotMatch(check(),/No repeats/);
 plan.slots=[];
 assert.equal(check(),'No congregations assigned');
});
test('a volunteer-only role is explicit across map and schedule display formats',()=>{
 for(const entry of [byId.get('v'),{name:'North',reserve:true},{name:'North',role:'Backup'}]){
  assert.equal(volunteerName(entry),'North (Volunteer-only)');
  assert.equal(volunteerRole(entry),'Volunteer-only');
 }
 assert.equal(volunteerName(null,'Missing'),'Missing');
 assert.equal(volunteerName(byId.get('a')),'East');
 assert.equal(volunteerRole({role:'Support'}),'Support');
});
test('only assigned volunteer stations are called out in manual, overview and network maps',()=>{
 const id=railDefaults[0].id;
 const atlas={sites:[{id,entries:[{name:'North',role:'Backup',when:'Thu'}]}]};
 const options={stops:railDefaults,atlas};
 const groups=comparisonRows(options);
 assert.equal(assignmentsAt(null,atlas,id)[0].names,'North (Volunteer-only)');
 assert.deepEqual(groups.selected.filter(s=>s.volunteers).map(s=>s.code),['S1']);
 assert.match(railComparison(options).html,/Volunteer-only/);
 assert.match(railNetworkSvg(groups),/Volunteer-only support\s+\/\s+S1</);
 assert.doesNotMatch(railNetworkSvg(comparisonRows({stops:railDefaults})),/Volunteer-only/);
});
