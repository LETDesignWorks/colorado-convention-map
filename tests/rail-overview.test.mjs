import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railDefaults} from '../assignments/rail-picks.mjs';
import {comparisonMap,comparisonRows,railComparison} from '../assignments/rail-overview.mjs';

const stations=JSON.parse(readFileSync(new URL('../data/rtd-rail.json',import.meta.url))).stations;
const fixture=()=>({
  locations:stations.map(s=>({...s,locationType:'rail-station'})),
  stops:structuredClone(railDefaults),
  atlas:{sites:[{id:'rtd-176',entries:[{date:'2027-05-25'},{date:'2027-05-25'}]}]}
});
const ids=rows=>rows.map(row=>row.id).sort();

test('The overview matches the six selected stations and the twelve other meeting candidates',()=>{
  const options=fixture(),before=structuredClone(options);
  const {selected,alternatives}=comparisonRows(options);
  assert.deepEqual(ids(selected),ids(railDefaults));
  assert.deepEqual(ids(alternatives),[89,67,69,70,71,72,73,130,125,124,2,119].map(i=>'rtd-'+i).sort());
  const rows=[...selected,...alternatives];
  assert.equal(new Set(rows.map(r=>r.code)).size,18);
  assert.ok(selected.every(r=>r.used&&/^S\d+$/.test(r.code)));
  assert.ok(alternatives.every(r=>!r.used&&/^A\d+$/.test(r.code)));
  assert.ok(rows.every(r=>r.pin&&r.stationUrl&&r.meetingUrl));
  const map=comparisonMap(rows);
  assert.match(map.url,/rail-denver\.jpg/);
  assert.equal(map.missing,0);
  assert.equal((map.svg.match(/<text\b[^>]*>[SA]\d+\b/g)||[]).length,18);
  const all=railComparison(options),other=railComparison({...options,alternativesOnly:true});
  for(const output of [all,other]){
    assert.match(output.html,/<svg\b/);
    assert.match(output.html,/Wynkoop Plaza/);
    assert.match(output.html,/Sweetwater Park/);
    assert.doesNotMatch(output.html,/undefined|NaN|Infinity/);
  }
  for(const stop of railDefaults){
    assert.ok(all.html.includes(stop.place));
    assert.ok(!other.html.includes(stop.place));
  }
  assert.deepEqual(options,before);
});

test('Replacing a selection puts the original stop back among the alternatives and preserves the edited meeting venue',()=>{
  const options=fixture();
  options.stops[2]={id:'rtd-89',place:'Custom meeting point',address:'1701 Wynkoop St, Denver, CO'};
  const {selected,alternatives}=comparisonRows(options);
  assert.equal(selected.length,6);
  assert.equal(alternatives.length,12);
  assert.equal(selected.find(r=>r.id==='rtd-89').place,'Custom meeting point');
  assert.equal(alternatives.find(r=>r.id==='rtd-177').place,railDefaults[2].place);
  assert.ok(!alternatives.some(r=>r.id==='rtd-89'));
  assert.equal(new Set(ids([...selected,...alternatives])).size,18);
});

test('Scheduled rail stops outside the original eighteen appear alongside undated selections, with no duplicate groups',()=>{
  const options=fixture();
  const extra=stations.find(s=>s.name==='Alameda Station');
  options.atlas.sites.push({id:extra.id,name:extra.name,entries:[{date:'2027-05-26'}]},
    {id:'hall-1',name:'Hall',entries:[{date:'2027-05-27'}]});
  const {selected,alternatives}=comparisonRows(options);
  assert.deepEqual(ids(selected),[...ids(railDefaults),extra.id].sort());
  assert.equal(alternatives.length,12);
  assert.equal(selected.find(r=>r.id==='rtd-176').dates,'May 25');
  assert.equal(selected.find(r=>r.id===extra.id).dates,'May 26');
  assert.equal(selected.find(r=>r.id==='rtd-177').dates,'');
  const map=comparisonMap([...selected,...alternatives]);
  assert.match(map.url,/rail-region\.jpg/);
  assert.equal(map.missing,0);
  for(const row of [...selected,...alternatives])assert.ok(map.svg.includes('>'+row.code+'</text>'));
});

test('A missing station pin stays in the list without a fabricated marker or invalid SVG geometry',()=>{
  const options=fixture();
  options.locations=options.locations.filter(r=>r.id!=='rtd-177');
  const {selected,alternatives}=comparisonRows(options);
  const row=selected.find(r=>r.id==='rtd-177');
  assert.ok(row&&!row.pin);
  const map=comparisonMap([...selected,...alternatives]);
  assert.equal(map.missing,1);
  assert.doesNotMatch(map.svg,/NaN|undefined|Infinity/);
  assert.ok(railComparison(options).html.includes(railDefaults[2].place));
});

test('User-edited rail names and meeting places are escaped in the printed overview',()=>{
  const options=fixture();
  options.stops[0].place='<script>bad()</script> & park';
  options.locations.find(r=>r.id===options.stops[0].id).name='A <img src=x onerror=bad()> station';
  const {html}=railComparison(options);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.doesNotMatch(html,/<script>|<img src=x/);
});

test('Manual meeting records retain weekdays and an empty station selection leaves all candidates available',()=>{
  const options=fixture();
  options.stops=[];
  options.atlas.sites=[];
  assert.equal(comparisonRows(options).alternatives.length,18);
  options.atlas.sites.push({id:'rtd-89',entries:[{when:'Mon, Tue'},{when:'Mon, Tue'}]});
  const {selected,alternatives}=comparisonRows(options);
  assert.equal(selected.length,1);
  assert.equal(selected[0].dates,'Mon, Tue');
  assert.equal(selected[0].place,'Wynkoop Plaza');
  assert.equal(alternatives.length,17);
  assert.ok(!railComparison({...options,alternativesOnly:true}).html.includes('Wynkoop Plaza'));
});
