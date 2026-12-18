import assert from 'node:assert/strict';
import test from 'node:test';
import {serviceDay} from '../assignments/schedule-labels.mjs';
import {defaultHostingPlan,dateLabel,hostingReport,SERVICE_DATES} from '../assignments/hosting-model.mjs';
import {schedulePages,scheduleSummary} from '../assignments/rail-ui.mjs';
import {mapPage} from '../assignments/meeting-map-page.mjs';
import {atlasFor,mapSheets} from '../assignments/meeting-atlas.mjs';
import {meetingPanel} from '../assignments/meeting-days.mjs';

const hall={id:'h',name:'Town Hall',lat:39.61,lng:-104.74,busStatus:'approved'};
const people=['Spring <Hill>','Park & Avenue','On call'].map((name,i)=>({
 id:'c'+i,name,publishers:100,planningRole:i===2?'volunteer-only':'invited',centerDrive:'≤75 min · 27 min'
}));
const data={congregations:people,locations:[hall]};
const plan={...defaultHostingPlan(),proposal:true,slots:SERVICE_DATES.map((date,i)=>({
 id:'group'+i,meetingPointId:'h',date,hub:'ccc',congregationId:'c0',delegates:50,
 support:[{id:'c1',publishers:93},{id:'c2',publishers:20}]
}))};
const report=hostingReport(plan,data);
const expected=['Sunday','Monday','Tuesday','Wednesday','Thursday','Monday','Tuesday'];
test('full weekday is stable over the convention break and for both Tuesdays',()=>{
 assert.deepEqual(SERVICE_DATES.map(d=>serviceDay(d).weekday),expected);
 assert.equal(serviceDay(SERVICE_DATES[2]).monthDay,'May 25');
 assert.equal(serviceDay(SERVICE_DATES[6]).monthDay,'Jun 1');
});
test('schedule prints five columns, dates each role and keeps capacity review in the planner',()=>{
 const prior=structuredClone(plan);
 for(const mode of ['schedule','both','over70','atleast70']){
  const html=schedulePages(report,dateLabel,'','h','Full roster',mode);
  const headers=[...html.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map(m=>m[1]);
  const columns=['#','Meeting location','Congregation','Delegate count','Publisher count / potential'];
  assert.deepEqual(headers,SERVICE_DATES.flatMap(()=>columns));
  assert.doesNotMatch(html,/Roster\*|\* Lead and invited support/);
  for(const date of SERVICE_DATES)assert.ok(html.includes(dateLabel(date)));
  assert.equal(html.match(/<th scope="col"/g)?.length,35);
  assert.doesNotMatch(html,/\bFS\b|>Check<|Review host|Confirm turnout<\/td>/);
  assert.equal(html.match(/<td class="assigned-delegates">50<\/td>/g)?.length,7);
  assert.equal(html.match(/193<strong[^>]*>Over 70<\/strong><small>Up to 96/g)?.length,7);
  assert.equal(html.match(/<strong>Over 70<\/strong> means/g)?.length,7);
  assert.equal(html.match(/27 min from CCC/g)?.length,21);
  assert.match(html,/Spring &lt;Hill&gt;/);assert.match(html,/Park &amp; Avenue/);
  assert.deepEqual([...html.matchAll(/class="service-weekday">(\w+)</g)].map(m=>m[1]),expected.flatMap(x=>[x,x,x]));
 }
 assert.equal(report.rows[0].capacity.check,'host + site');
 assert.deepEqual(plan,prior);
 assert.doesNotMatch(scheduleSummary(report,dateLabel),/\bFS\b/);
});
test('site map and panel identify weekdays and explain estimated capacity separately from assigned delegates',()=>{
 const atlas=atlasFor(report,data,dateLabel);
 const pages=mapSheets(atlas,'h');
 const html=pages.map((s,i)=>mapPage(s,atlas,i,pages.length)).join('');
 assert.equal(html.match(/at least 142 publishers/g)?.length,pages.length);
 assert.match(html,/Tuesday · Spring &lt;Hill&gt;/);
 assert.match(html,/Tuesday · Park &amp; Avenue/);
 assert.match(html,/Tuesday · On call/);
 assert.match(html,/May 25 · Group/);assert.match(html,/Jun 1 · Group/);
 const panel=meetingPanel(hall,report,[],true);
 assert.match(panel,/71 or more delegates/);
 assert.match(panel,/Delegate count · 50/);
 assert.match(panel,/Park &amp; Avenue · <strong>Wednesday<\/strong>/);
 assert.match(panel,/On call · <strong>Thursday<\/strong>/);
 assert.match(panel,/Review host \+ site limits/);
});
