import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import lib from '../load-tests/vendor/pdf-lib.min.js';
import {assignmentsAt,guideMatches,fillGuide} from '../assignments/rail-guide.mjs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {comparisonRows} from '../assignments/rail-overview.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const locations=JSON.parse(read('data/rtd-rail.json')).stations;
const groups=comparisonRows({stops:railDefaults,locations});
const station=railDefaults[0].id;
const report={plan:{},days:[
 {date:'2027-05-26',rows:[{meetingPointId:station,congregation:{name:'South'},staffing:{helpers:[]},delegates:24}]},
 {date:'2027-05-24',rows:[{meetingPointId:station,congregation:{name:'West'},delegates:50,
  staffing:{helpers:[{name:'East'},{name:'North',reserve:true}]}}]}
]};
test('live hosts stay paired with dates, helpers and per-group counts, including after filtering',()=>{
 const atlas={sites:[]};
 const rows=assignmentsAt(report,atlas,station);
 assert.deepEqual(rows.map(r=>r.delegates),[50,24]);
 assert.equal(rows[0].names,'West  +  East  +  North (backup)');
 assert.equal(rows[0].when,'Mon, May 24');
 assert.deepEqual(assignmentsAt(report,atlas,station,'2027-05-26'),[rows[1]]);
 const manual=assignmentsAt({}, {sites:[{id:station,entries:[{when:'Tue',name:'Test'}]}]},station);
 assert.equal(manual[0].when,'Tue');
 assert.equal(manual[0].delegates,null);
});
test('the guide does not reuse default artwork after a change of venue, pin, parking or selection',()=>{
 assert.ok(guideMatches(railDefaults,groups));
 for(const edit of [{address:'New road'},{parking:'New lot'},{place:'Other park'},{meetingPin:'39,-105'},
  {parkingPin:'39,-105'},{note:'Updated access information'}]){
  const stops=structuredClone(railDefaults);Object.assign(stops[0],edit);
  assert.ok(!guideMatches(stops,groups));
 }
 assert.ok(!guideMatches([...railDefaults].reverse(),groups));
 assert.ok(!guideMatches(railDefaults,{...groups,selected:[...groups.selected,{id:'rtd-89'}]}));
});
test('the filled eight-page guide retains the map artwork, QR links and correct date-sorted destinations',async()=>{
 const bytes=new Uint8Array(read('rail-maps/selected-template.pdf'));
 const blank=await lib.PDFDocument.load(bytes);
 const rows=railDefaults.map(s=>assignmentsAt(report,{sites:[]},s.id));
 rows[1]=[{date:'2027-05-23',names:'Example',when:'Sun, May 23',delegates:23}];
 const pdf=await lib.PDFDocument.load(await fillGuide(lib,bytes,rows));
 assert.equal(pdf.getPageCount(),8);
 for(const [i,page] of pdf.getPages().entries()){
  assert.equal(page.getWidth(),i===1?1224:792);
  assert.equal(page.getHeight(),i===1?792:612);
  assert.equal(page.node.Annots().size(),blank.getPage(i).node.Annots().size()+(i===0?6:0));
 }
 const links=pdf.getPage(0).node.Annots();
 const goTo=i=>links.lookup(links.size()-6+i).get(lib.PDFName.of('Dest')).get(0);
 assert.equal(goTo(0),pdf.getPage(3).ref);
 assert.equal(goTo(1),pdf.getPage(2).ref);
});
