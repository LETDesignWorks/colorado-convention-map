import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import lib from '../load-tests/vendor/pdf-lib.min.js';
import {assignmentsAt,guideMatches,fillGuide,prepareGuide} from '../assignments/rail-guide.mjs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {comparisonRows} from '../assignments/rail-overview.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const locations=JSON.parse(read('data/rtd-rail.json')).stations;
const groups=comparisonRows({stops:railDefaults,locations});
const station=railDefaults[0].id;
test('Potential PDF opens every individual guide from the overview and retains the two-page option',async t=>{
 const opts={kind:'rail-alternatives',groups,stops:railDefaults,signal:new AbortController().signal};
 const request=t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
 const detailed=await prepareGuide(opts);
 assert.equal(detailed.name,'Denver_2027_Potential_Station_Guide.pdf');
 assert.ok(read('rail-maps/index.html').toString().includes('href="'+detailed.name+'" download'));
 const pdf=await lib.PDFDocument.load(detailed.content);
 assert.equal(pdf.getPageCount(),14);
 const get=(object,key)=>object?.lookup(lib.PDFName.of(key));
 const links=i=>pdf.getPage(i).node.Annots().asArray().map(ref=>pdf.context.lookup(ref));
 const targets=i=>links(i).flatMap(link=>{
  const dest=get(link,'Dest');
  return dest?[pdf.getPages().findIndex(p=>p.ref===dest.get(0))]:[];
 });
 const cover=targets(0);
 assert.ok(cover.includes(1));
 for(let i=2;i<14;i++){
  assert.equal(cover.filter(x=>x===i).length,2,'the label and list row should both open page '+(i+1));
  assert.deepEqual(targets(i).sort(),[0,1]);
  const urls=links(i).map(l=>get(get(l,'A'),'URI')?.decodeText()||'');
  assert.ok(urls.some(url=>url.includes('/maps/dir/')));
  assert.ok(new Set(urls.filter(url=>url.includes('/maps/search/'))).size>=3);
 }
 const short=await prepareGuide({...opts,closeups:false});
 assert.equal(short.name,'Denver_2027_Potential_Stations.pdf');
 assert.equal((await lib.PDFDocument.load(short.content)).getPageCount(),2);
 const updated=structuredClone(groups);
 updated.alternatives[0].pin.lat+=.01;
 assert.equal(await prepareGuide({...opts,groups:updated}),null);
 const swapped=comparisonRows({stops:railDefaults.slice(1),locations});
 assert.equal(await prepareGuide({...opts,groups:swapped}),null);
 assert.equal(request.mock.callCount(),2);
});
const report={plan:{},days:[
 {date:'2027-05-26',rows:[{meetingPointId:station,congregation:{name:'South'},staffing:{helpers:[]},delegates:24}]},
 {date:'2027-05-24',rows:[{meetingPointId:station,congregation:{name:'West'},delegates:50,
  staffing:{helpers:[{name:'East'},{name:'North',reserve:true}]}}]}
]};
test('live hosts stay paired with dates, helpers and per-group counts, including after filtering',()=>{
 const atlas={sites:[]};
 const rows=assignmentsAt(report,atlas,station);
 assert.deepEqual(rows.map(r=>r.delegates),[50,24]);
 assert.equal(rows[0].names,'West  +  East  +  North (Volunteer-only)');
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
