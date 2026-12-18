import './contacts.test.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages=['contacts/index.html','access/index.html','rail-maps/index.html','load-test-tracker/index.html','convention-center/index.html','travel-routes/index.html','index.html','activities/index.html','activity-planning/index.html','assignments/index.html','bus-access/index.html','full-map.html','map-fullscreen.html','load-tests/index.html','operating-plan/index.html','pdf-tools/index.html','route-planner/index.html','routes/index.html','rush-hour/index.html','smpw/index.html','south-dtc-rail/index.html','team/index.html','team/johnathan.html','team/michael.html','team/seth.html','territories/coffee-data-sources.html'];
const moduleSource='const PDF_BUILDER_URL="https://letdesignworks.github.io/colorado-convention-map/pdf-tools/"; const openPdfBuilderWindow=()=>{};\n'+read('assets/site-navigation.mjs').replace(/^import [^\r\n]*;\r?\n/gm,'').replaceAll('import.meta.url',JSON.stringify('https://letdesignworks.github.io/colorado-convention-map/assets/site-navigation.mjs')).replace(/export /g,'').replace(/if \(document.readyState === 'loading'\)[\s\S]*$/,'mountSiteNavigation();');
for(const page of pages)test('all tabs are present once on '+page,()=>{
 assert.match(read(page),/site-navigation\.mjs/);
 const dom=new JSDOM(read(page),{url:'https://letdesignworks.github.io/colorado-convention-map/'+page,runScripts:'outside-only'});
 const context=dom.getInternalVMContext();vm.runInContext(moduleSource,context);vm.runInContext('mountSiteNavigation()',context);
 const tabs=[...dom.window.document.querySelectorAll('[data-site-tab]')];
 assert.equal(tabs.length,11);assert.equal(new Set(tabs.map(a=>a.href)).size,11);
 assert(tabs.every(a=>!a.hidden));assert(!tabs.some(a=>/load-tests/.test(a.href)));
 assert.equal(dom.window.document.querySelectorAll('.convention-navigation').length,1);
 const retired = /\/(?:load-tests|load-test-tracker|team|convention-center|south-dtc-rail)\/?(?:index\.html)?$/;
 assert(![...dom.window.document.querySelectorAll('.convention-navigation a[href]')].some(a=>retired.test(new URL(a.href).pathname)));
 assert(tabs.some(a=>a.textContent==='Travel Routes'));assert(![...dom.window.document.querySelectorAll('.convention-navigation a')].some(a=>/Field Service Routes|Rush-hour Routes|Operating Plan|Delegate Activities/.test(a.textContent)));
 dom.window.close();
});
test('territory template navigation is mounted after the asynchronous body replacement',()=>{
 const dom=new JSDOM('<body>Loading…</body>',{url:'https://letdesignworks.github.io/colorado-convention-map/territories/',runScripts:'outside-only'});
 const context=dom.getInternalVMContext();vm.runInContext(moduleSource,context);
 dom.window.document.body.innerHTML=read('territories/template.html');vm.runInContext('mountSiteNavigation()',context);
 assert.equal(dom.window.document.querySelectorAll('[data-site-tab]').length,11);
 assert.match(read('assets/branding.js'),/mountSiteNavigation\(\)/);
 assert.match(read('territories/bootstrap.js'),/app-main\.js\?v=[a-z0-9-]+/);
 dom.window.close();
});
test('selected meeting context and page-specific controls survive navigation updates',()=>{
 const dom=new JSDOM('<header><nav class="actions"><a href="../activity-planning/?hall=14">Activity Planning</a><a href="../south-dtc-rail/?old=1">Rail</a><a href="../team/index.html">Team</a><button id="signOut">Sign out</button></nav></header>',{url:'https://letdesignworks.github.io/colorado-convention-map/territories/',runScripts:'outside-only'});
 const context=dom.getInternalVMContext();vm.runInContext(moduleSource,context);vm.runInContext('mountSiteNavigation()',context);
 assert.equal(new URL(dom.window.document.querySelector('[data-site-tab="activity-planning/"]').href).searchParams.get('hall'),'14');
 assert.equal(dom.window.document.querySelectorAll('#signOut').length,1);
 assert.equal(dom.window.document.querySelectorAll('nav a[href*="team/"],nav a[href*="south-dtc-rail/"]').length,0);
 dom.window.close();
});

test('the five main links stay visible and More sections restores keyboard focus on Escape',()=>{
 const dom=new JSDOM(read('assignments/index.html'),{url:'https://letdesignworks.github.io/colorado-convention-map/assignments/',runScripts:'outside-only'});
 const {document,KeyboardEvent}=dom.window;
 const context=dom.getInternalVMContext();
 vm.runInContext(moduleSource,context);
 vm.runInContext('mountSiteNavigation()',context);
 const nav=document.querySelector('.convention-navigation');
 assert.deepEqual([...nav.querySelectorAll(':scope > [data-site-tab]')].map(a=>a.dataset.siteTab),['home','assignments/','contacts/','territories/','travel-routes/']);
 assert.equal(nav.querySelector('[aria-current="page"]').dataset.siteTab,'assignments/');
 assert.equal(nav.querySelectorAll('.sections-toggle').length,1);
 const toggle=nav.querySelector('.sections-toggle'),panel=document.getElementById(toggle.getAttribute('aria-controls'));
 assert.equal(panel.querySelectorAll('a').length,6);
 assert(panel.hidden);
 toggle.click();
 assert(!panel.hidden);
 assert.equal(toggle.getAttribute('aria-expanded'),'true');
 const link=panel.querySelector('a');
 link.focus();
 link.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert(panel.hidden);
 assert.equal(toggle.getAttribute('aria-expanded'),'false');
 assert.equal(document.activeElement,toggle);
 assert.equal(nav.querySelector('#loginButton').closest('[hidden]'),null);
 dom.window.close();
});

test('territory shortcuts open minimized tools without changing saved preferences and filter saved work by hall or congregation',async()=>{
 const dom=new JSDOM(read('territories/template.html'),{url:'https://letdesignworks.github.io/colorado-convention-map/territories/',runScripts:'outside-only'});
 const {document,Event,HTMLElement,localStorage}=dom.window;
 HTMLElement.prototype.scrollIntoView=()=>{};
 vm.runInContext(read('territories/collapsible-menus.js'),dom.getInternalVMContext());
 const select=document.getElementById('territoryTool');
 const key='denver2027-territory-menu-state-v1';
 document.querySelector('.planner-menu-controls button').click();
 const minimized=localStorage.getItem(key);
 for(const selector of ['#savedTerritoriesCard','#savedWorkBackup','.grouping-card']){
  select.value=selector;
  select.dispatchEvent(new Event('change'));
  assert.equal(document.querySelector(selector).closest('.planner-menu-collapsed'),null);
  assert.equal(select.value,'');
 }
 assert(document.getElementById('savedWorkBackup').open);
 assert.equal(localStorage.getItem(key),minimized);
 document.querySelector('[data-tool=".saved-card"]').click();
 const list=document.getElementById('savedWorkList');
 list.innerHTML='<article class="saved-work-location"><h3>Hall 17</h3><div class="saved-work-plan">North</div><div class="saved-work-plan">East</div></article>';
 await new Promise(resolve=>setImmediate(resolve));
 const search=document.getElementById('findSavedWork');
 assert(!search.parentElement.hidden);
 for(const [query,count] of [['north',1],['Hall 17',2],['missing',0],['',2]]){
  search.value=query;
  search.dispatchEvent(new Event('input'));
  assert.equal(list.querySelectorAll('.saved-work-plan:not([hidden])').length,count);
  assert.equal(list.firstElementChild.hidden,!count);
 }
 assert.equal(list.querySelectorAll('.saved-work-plan').length,2);
 await new Promise(resolve=>setImmediate(resolve));
 dom.window.close();
});
