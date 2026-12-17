import test from 'node:test';
import assert from 'node:assert/strict';
import {publisherPool, publisherMeetings} from '../assignments/publisher-planning.mjs';
import {CONGREGATIONS} from '../assignments/congregations-data.mjs';
import {assignmentSheets,workbookBytes} from '../assignments/excel-export.mjs';

const c = (id,publishers,planningRole='invited') => ({id,name:id,publishers,planningRole});
const one = c('One',48), two = c('Two',56), standby = c('On call',89,'volunteer-only');
const pending = {...c('Review',112),publisherCountNeedsReview:true};
test('meeting pools combine invited congregations once and keep standby and unverified counts separate',()=>{
  let pool=publisherPool([one,one,standby,pending]);
  assert.deepEqual([pool.publishers,pool.reservePublishers,pool.ministryGap,pool.combinedGap,pool.pending.length],[48,89,2,52,1]);
  pool=publisherPool([one,two,standby],2);
  assert.deepEqual([pool.publishers,pool.ministryGap,pool.combinedGap],[104,0,96]);
  assert.deepEqual([50,99,100].map(n=>publisherPool([c('A',n)]).combinedGap),[50,1,0]);
  assert.throws(()=>publisherPool([one],0));
});
test('assigned or selected backup helps with ministry only, including a partial call-up',()=>{
  const base=c('Invited',40);
  const p=publisherPool([base,standby],1,20);
  assert.deepEqual([p.backupUsed,p.ministryGapWithBackup,p.combinedGapWithBackup],[20,0,40]);
  const onlyBackup=publisherPool([standby]);
  assert.deepEqual([onlyBackup.backupUsed,onlyBackup.ministryGapWithBackup,onlyBackup.combinedGapWithBackup],[50,0,50]);
  assert.equal(publisherPool([base,standby],1,0).combinedGapWithBackup,60);
  assert.equal(publisherPool([one,two,standby]).backupUsed,0);
  assert.throws(()=>publisherPool([standby],1,-2));
});
test('locations and days remain independent, including unknown days',()=>{
  const placed=(c,loc,days)=>({...c,meetingPointId:loc,meetingPointName:'Shared name',days});
  const meetings=publisherMeetings([placed(one,'A',['Monday','Tuesday']),placed(two,'A',['Monday']),placed(standby,'A',['Tuesday']),placed(one,'B',[]),placed(two,'',['Tuesday'])]);
  assert.deepEqual(meetings.map(m=>[m.id,m.day,m.publishers,m.reservePublishers]),[['A','Monday',104,0],['A','Tuesday',48,89],['B','Day not set',48,0]]);
});
test('workbook includes a colored reserve list, full-roster coverage and editable group formulas',()=>{
  const all=[one,two,standby,pending];
  const sheets=assignmentSheets({congregations:all,visible:[one],selected:new Set(),locations:[{id:'loc',name:'Hall'}],resolveHome:()=>({}),assignmentFor:()=>({meetingPointId:'loc'}),driveState:()=>({}),serviceDaysFor:()=>['Sunday'],sharedReady:true});
  const reserve=sheets.find(s=>s.name==='Volunteer only'), coverage=sheets.find(s=>s.name==='Publisher coverage');
  assert.deepEqual(reserve.rows.map(r=>r[0]),['On call']);assert.equal(coverage.rows[0][3],104);
  assert.deepEqual(coverage.rows[0].slice(7,10),['Review','On call',89]);
  assert.equal(coverage.rows[0][5].formula,'MAX(0,E2*50-D2)');assert.equal(coverage.rows[0][6].formula,'MAX(0,E2*100-D2)');
  assert.equal(coverage.rows[0][11].value,89);assert.equal(coverage.rows[0][12].formula,'MAX(0,MIN(J2,L2,E2*50,E2*100-D2))');
  assert.equal(coverage.rows[0][14].formula,'MAX(0,G2-M2)');
  assert.equal(sheets[0].rows[sheets[0].reserveRows[0]][2],'On call');
  const buffer=Buffer.from(workbookBytes(sheets)).toString('utf8');
  assert.match(buffer,/FFF0E8FF/);assert.match(buffer,/<c r="A2" s="10" t="inlineStr"><is><t xml:space="preserve">On call/);
});
test('published directory reconciles to source numbers and flags the retained congregation',()=>{
  assert.equal(CONGREGATIONS.filter(c=>c.number).length,274);
  assert.equal(CONGREGATIONS.filter(c=>c.planningRole==='volunteer-only').length,61);
  assert.equal(CONGREGATIONS.filter(c=>c.planningRole==='invited').length,213);
  for (const id of ['C030','N944983','N132803']) assert.equal(CONGREGATIONS.find(c=>c.id===id).planningRole,'volunteer-only');
  for (const id of ['N917039','N139337','N38224']) assert.equal(CONGREGATIONS.find(c=>c.id===id).planningRole,'invited');
  assert.equal(CONGREGATIONS.find(c=>c.id==='C084').publishers,undefined);
  assert.equal(CONGREGATIONS.find(c=>c.number==='902486').id,'C030');
  assert.equal(CONGREGATIONS.find(c=>c.number==='1045897').id,'C042');
  const pair=publisherPool(CONGREGATIONS.filter(c=>['28514','113225'].includes(c.number)));
  assert.equal(pair.publishers,122);assert.equal(pair.combinedGap,0);
});
