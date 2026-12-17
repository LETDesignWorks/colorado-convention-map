import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDirectory,readPrivate,rosterRows,rosterSheet,CONTACT_TYPE} from '../assignments/roster-model.mjs';
import {CONGREGATIONS} from '../assignments/congregations-data.mjs';
import {workbookBytes} from '../assignments/excel-export.mjs';

const c={id:'C1',name:'North',sourceName:'North (USA)',number:'100',language:'English',planningRole:'invited',publishers:104};
const line=['100','','North','English','Invited & Volunteer Congregation',5,2,104,'T01','Example Name','test@jwpub.org','second@jwpub.org','','test.group@jwpub.org'];
test('import only matched private fields with safe links, retain blanks and reject conflicting files',()=>{
 const rows=parseDirectory(line.join('\t'),[c]);
 const r=readPrivate({recordType:CONTACT_TYPE,schemaVersion:1,revision:2,rows}).rows.get('100');
 assert.equal(r.elders,5);assert.equal(r.distribution,line[13]);assert.equal(r.publishers,undefined);
 for(const [i,v] of [[0,'101'],[2,'East'],[7,'200'],[4,'Volunteer-Only Congregation'],[10,'a@jwpub.org?cc=test'],[11,'bad@other.com'],[5,'-1']]){
  const bad=[...line];bad[i]=v;assert.throws(()=>parseDirectory(bad.join('\t'),[c]));
 }
 assert.throws(()=>parseDirectory([line,line].map(a=>a.join('\t')).join('\n'),[c]));
 assert.throws(()=>parseDirectory(line.join('\t'),[c,{...c,number:'102'}]));
 assert.equal(parseDirectory([...line.slice(0,5),...Array(9).fill('')].join('\t'),[{...c,publisherCountNeedsReview:true}])[0].elders,null);
});
test('open plan joins lead, support and rail gathering place. Private fields never reach Excel',()=>{
 const rows=rosterRows({locations:[{id:'rail',name:'Station'}],congregations:[{...c,...parseDirectory(line.join('\t'),[c])[0]},{...c,id:'C2',name:'West',publisherCountNeedsReview:true}]},
  {slots:[{id:'S1',date:'2027-05-27',meetingPointId:'rail',congregationId:'C1',support:[{id:'C2'}]}],railStops:[{id:'rail',place:'Park'}]});
 assert.equal(rows[0].groups[0].role,'Lead');assert.equal(rows[1].groups[0].partners,'North');
 assert.equal(rows[1].groups[0].place,'Station → Park');assert.equal(rows[1].groups[0].role,'Support');
 const sheet=rosterSheet(rows);assert.equal(sheet.rows[1][4],'Pending');
 assert.doesNotMatch(Buffer.from(workbookBytes([sheet])).toString(),/jwpub|Example Name/);
 assert.doesNotMatch(JSON.stringify(CONGREGATIONS),/jwpub|coordinator|secretary|overseer/i);
});
