import {volunteerRole} from './volunteer-only.mjs?v=volunteers-1218c';
import {locationUse,locationUseSheet} from './location-use.mjs';
import {readPrivate,parseDirectory,rosterRows,rosterSheet,CONTACT_TYPE,scheduleView,scheduleIndex} from './roster-model.mjs?v=volunteers-1218c';
import {roleLabel,knownPublishers} from './publisher-planning.mjs';
import {workbookBytes} from './excel-export.mjs?v=assigned-travel-20261115-1';

export function mountRoster({root,esc,getData,getPlan,getShared,picker,onSchedule,read,save,authorized}){
 const $=q=>root.querySelector(q);
 root.innerHTML=`<details><summary><span>Congregation roster &amp; contacts</span> <small data-count></small></summary>
 <div class="roster-content">
 <p>Choose a name for hall details and service groups. You can compare schedules and export a roster here without changing your <a href="#dailyHosting">daily hosting plan</a>.</p>
 <div class="roster-tools"><label>Find a congregation<input type="search" placeholder="Name, number or language" autocomplete="off"></label>
 <label>Show<select><option value="">All congregations</option><option value="invited">Invited</option><option value="volunteer-only">Volunteer only</option><option value="scheduled">In this schedule</option><option value="waiting">Invited without a group</option><option value="missing">Publisher count pending</option></select></label>
 <label hidden data-schedules>Schedule to view<select data-source><option value="">Current planner</option></select></label>
 <button type="button" class="btn outline" data-export>Export full roster to Excel</button></div>
 <p data-open></p><p data-access role="status"></p>
 <details data-private hidden><summary>Update private contacts</summary>
 <p>Choose a tab-separated file or paste the workbook’s congregation rows from columns D through Q, without headings. This replaces private contacts and counts for the main account. It leaves the public roster and schedules unchanged.</p>
 <input type="file" aria-label="Choose contact file" accept=".tsv,.txt"><textarea rows="3" autocomplete="off" spellcheck="false" aria-label="Paste congregation records"></textarea>
 <button type="button" class="btn outline" data-preview>Check rows</button> <button type="button" class="btn primary" data-save hidden>Save private directory</button>
 <p role="status" data-import-note></p></details>
 <div class="roster-pager"><span data-results role="status"></span><button type="button" class="btn outline" data-prev>Previous</button><button type="button" class="btn outline" data-next>Next</button></div>
 <div class="roster-grid" data-list></div></div></details>
 <dialog aria-labelledby="roster-name"><form method="dialog"><button class="btn outline" autofocus>Close</button></form><div data-card></div></dialog>`;
 const box=$('details'),dialog=$('dialog'),card=$('[data-card]'),search=$('input[type=search]'),filter=$('select'),source=$('[data-source]');
 const file=$('input[type=file]'),paste=$('textarea'),note=$('[data-import-note]'),commit=$('[data-save]'),access=$('[data-access]');
 let choice="auto",lastOptions="",rows=[],plan,offset=0,owner='',serial=0,revision=null,contacts=new Map(),pending=null,active='',timer;
 const size=20,valid=()=>owner&&authorized(owner);
 const count=c=>knownPublishers(c)?c.publishers:'Pending';
 const dates=c=>c.groups.map(g=>g.date.slice(5).replace('-','/')).join(', ');
 function list(){
  const q=search.value.trim().toLowerCase(),f=filter.value;
  const shown=rows.filter(c=>(!q||[c.name,c.number,c.language,c.home?.address].some(s=>s?.toLowerCase().includes(q)))&&(
    !f||c.planningRole===f||(f==='scheduled'&&c.groups.length)||(f==='waiting'&&c.planningRole==='invited'&&!c.groups.length)||(f==='missing'&&!knownPublishers(c))));
  if(offset>=shown.length)offset=0;
  $('[data-results]').textContent=shown.length?(offset+1)+'–'+Math.min(offset+size,shown.length)+' of '+shown.length:'No results. Try a different name or filter.';
  $('[data-prev]').disabled=offset===0;
  $('[data-next]').disabled=offset+size>=shown.length;
  $('[data-list]').innerHTML=shown.slice(offset,offset+size).map(c=>`<button type="button" data-roster-id="${esc(c.id)}" class="${c.planningRole==='volunteer-only'?'backup':''}">
    <strong>${esc(c.name)}</strong><span>${esc([roleLabel(c),c.language,c.number?'#'+c.number:''].filter(Boolean).join(' · '))}</span>
    <span>${count(c)} publishers · ${esc(c.centerDrive||'Check route')}</span>
    ${c.groups.length?'<b>'+esc(dates(c))+'</b>':''}</button>`).join('');
 }
 function details(){
  const c=rows.find(c=>c.id===active);if(!c)return;
  const p=valid()?contacts.get(c.number):null;
  const pair=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+esc(v===''||v==null?'Not listed':v)+'</dd>';
  const mail=(k,v)=>!v?pair(k,v):'<dt>'+k+'</dt><dd><a href="mailto:'+esc(v)+'">'+esc(v)+'</a></dd>';
  card.innerHTML=`<small>${esc([roleLabel(c),c.language,c.number?'#'+c.number:''].filter(Boolean).join(' · '))}</small>
  <h2 id="roster-name">${esc(c.name)}</h2>
  <dl>${pair('Publishers',count(c))}${pair('Home hall',c.home?.address)}${pair('Drive from CCC',c.centerDrive||'Check route')}</dl>
  <section class="private-info"><h3>Congregation contacts</h3>
  ${p?'<dl>'+mail('Congregation',p.distribution)+mail('Coordinator',p.coordinator)+mail('Secretary',p.secretary)+pair('Circuit',p.circuit)+pair('Circuit overseer',p.overseer)+pair('Elders',p.elders)+pair('Ministerial servants',p.servants)+'</dl>':'<p>'+esc(!c.number?'No match in the workbook.':access.textContent)+'</p>'}</section>
  ${valid()?'<p><a class="btn outline" href="../contacts/?congregation='+encodeURIComponent(c.id)+'">Captain, assistant &amp; checklist</a></p>':''}
  <h3>Schedule · ${esc(plan?.name||'Daily hosting')}</h3>
  ${c.groups.map(g=>'<p><strong>'+esc(g.date+' · '+volunteerRole(g)+' · '+g.status)+'</strong><br>'+esc(g.place)+(g.partners?'<br>With '+esc(g.partnerLabels||g.partners):'')+'</p>').join('')||'<p>No groups in this plan.</p>'}`;
 }
 function refresh(){
  const data=getData(),shared=getShared(),current=getPlan();
  const options='<option value="auto">Automatic · open plan or latest proposal</option><option value="current">Current planner</option>'+shared.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.plan.name)+'</option>').join('');
  if(lastOptions!==options){
   lastOptions=options;
   source.innerHTML=options;
   picker.innerHTML=options+'<option value="map">Manual map only</option>';
  }
  if(!['auto','map','current'].includes(choice)&&!shared.some(r=>r.id===choice))choice='auto';
  source.value=choice==='map'?'current':choice;
  picker.value=choice;
  picker.parentElement.hidden=!shared.length&&!current?.slots?.length;
  $('[data-schedules]').hidden=!shared.length&&choice!=='map';
  plan=scheduleView(current,shared,source.value);
  rows=rosterRows(data,plan);
  onSchedule(choice==='map'?null:plan,choice==='map'?new Map():scheduleIndex(rows),choice);
  $('[data-count]').textContent=rows.length+' total · '+rows.filter(c=>c.planningRole==='volunteer-only').length+' volunteer only';
  $('[data-open]').textContent=(plan?.name||'Open plan')+' · '+rows.filter(c=>c.groups.length).length+' congregations in '+(plan?.slots?.length||0)+' groups';
  if(box.open)list();
  if(active)details();
 }
 function show(id){
  active=id;refresh();
  if(!rows.some(c=>c.id===id)){active='';return;}
  dialog.showModal();dialog.scrollTop=0;
 }
 dialog.addEventListener('close',()=>{card.replaceChildren();active='';});
 document.addEventListener('click',e=>{
  const button=e.target.closest('[data-roster-id]');if(button)show(button.dataset.rosterId);
 });
 source.onchange=picker.onchange=e=>{choice=e.target.value;offset=0;refresh();};
 box.addEventListener('toggle',()=>{if(box.open)refresh();});
 for(const el of [search,filter])el.addEventListener('input',()=>{offset=0;list();});
 $('[data-next]').onclick=()=>{offset+=size;list();};
 $('[data-prev]').onclick=()=>{offset=Math.max(0,offset-size);list();};
 $('[data-export]').onclick=()=>{
  refresh();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([workbookBytes([rosterSheet(rows),...(plan?.slots?.length?[locationUseSheet(locationUse(plan,getData().locations))]:[])])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download='Denver_2027_Congregation_Roster.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 };
 function clearImport(){file.value=paste.value=note.textContent='';pending=null;commit.hidden=true;}
 function preview(value){
  if(!valid()||revision===null)return;
  clearImport();
  try{
   pending=parseDirectory(value,getData().congregations);
   const total=pending.filter(p=>p.distribution).length;
   note.textContent=pending.length+' matches · '+total+' congregation emails · '+pending.filter(p=>p.coordinator).length+' coordinators · '+pending.filter(p=>p.secretary).length+' secretaries. '+(revision?'Saving replaces the existing private directory.':'Ready to save.');
   commit.hidden=false;
  }catch(e){note.textContent=e.message;}
 }
 file.onchange=async()=>{
  const f=file.files?.[0],token=serial;clearImport();if(!f)return;
  if(f.size>600000){note.textContent='Choose a text file under 600 KB.';return;}
  try{const value=await f.text();if(serial===token)preview(value);}catch{note.textContent='Unable to read the file.';}
 };
 paste.oninput=()=>{pending=null;commit.hidden=true;note.textContent='';};
 $('[data-preview]').onclick=()=>preview(paste.value);
 commit.onclick=async()=>{
  if(!pending||!valid()||revision===null)return;
  const token=serial;commit.disabled=true;note.textContent='Saving…';
  try{
   await save(owner,{rows:pending,recordType:CONTACT_TYPE,revision:revision+1,schemaVersion:1},revision);
   if(token===serial)await setOwner(owner,true);
  }catch{if(token===serial)note.textContent='Could not confirm the update. Reload and check the private directory before trying again.';}
  finally{commit.disabled=false;}
 };
 async function setOwner(uid,saved=false){
  if(owner!==uid)choice='auto';
  const token=++serial;owner=uid;contacts.clear();revision=null;clearImport();
  $('[data-private]').hidden=true;$('[data-private]').open=false;
  card.replaceChildren();if(dialog.open)dialog.close();active='';
  access.textContent='Sign in with the main account for private contacts. Excel excludes contacts and circuit details.';
  if(!valid())return;
  access.textContent='Checking private directory…';
  try{
   const raw=await read();
   if(token!==serial||!valid())return;
   const record=raw?readPrivate(raw):{rows:new Map(),revision:0};
   revision=record.revision;contacts=record.rows;
   access.textContent=(saved?'Saved and verified. ':'')+(revision?'Main account · '+[...contacts.values()].filter(p=>p.distribution).length+' congregation emails. Choose a name to view private details. Excel excludes contacts and circuit details.':'Main account · No private contacts saved yet.');
   $('[data-private]').hidden=false;
  }catch{if(token===serial)access.textContent='Private contacts are unavailable. Reload to try again.';}
  if(token===serial&&active)details();
 }
 setOwner('');refresh();
 return {setOwner,show,refresh:(follow=false)=>{if(follow)choice='auto';clearTimeout(timer);timer=setTimeout(refresh,100);}};
}
