import {volunteerRole} from '../assignments/volunteer-only.mjs?v=volunteers-1218c';
import {roles,fields,empty,checklist,progress,reachable,itemId} from './model.mjs?v=1218a';
import {escapeHtml as esc} from '../assets/planning-common.mjs?v=suitability-20261115-1';

export function mountWorkspace(root,{save,initialId='',confirm,print}){
 const doc=root.ownerDocument;
 root.replaceChildren(doc.getElementById('workspace').content.cloneNode(true));
 const $=id=>root.querySelector('#'+id);
 let selected=initialId,rows=[],records=new Map(),ready=false,dirty=false,busy=false,editedAt=0,closed=false;
 let drafts=new Map(),timer;
 const record=key=>records.get(key)||empty(key);
 const current=()=>record(selected);
 const common=()=>record('all');
 const currentRow=()=>rows.find(r=>r.id===selected);
 const say=(text,error=false)=>{
   if(closed)return;
   clearTimeout(timer);$('saveStatus').textContent=text;$('saveStatus').classList.toggle('error',error);
   if(!error&&text&&!busy)timer=setTimeout(()=>{if(!closed)$('saveStatus').textContent='';},3500);
 };
 const stats=row=>progress(record(row.id),common());
 function list(){
   const q=$('search').value.trim().toLowerCase(),filter=$('filter').value;
   const visible=rows.filter(c=>[c.name,c.number,c.language].join(' ').toLowerCase().includes(q))
    .map(c=>({c,s:stats(c)})).filter(({c,s})=>({
      all:true,assigned:c.groups.length>0,missing:s.contacts<2,open:s.open>0,finished:!s.open,volunteer:c.planningRole==='volunteer-only'
    })[filter]);
   $('summary').textContent=visible.length+' of '+rows.length+' congregations';
   const top=$('directory').scrollTop;
   $('directory').innerHTML=visible.map(({c,s})=>'<button type="button" data-id="'+esc(c.id)+'" aria-current="'+(c.id===selected)+'">'+
     esc(c.name)+'<small>'+esc([c.language,c.planningRole==='volunteer-only'?'Volunteer only':'',c.groups[0]?.day].filter(Boolean).join(' · '))+
     '</small><small class="'+(!s.open&&s.contacts===2?'complete':'')+'">'+s.contacts+'/2 contacts · '+(s.open?s.open+' items open':'Checklist complete')+'</small></button>').join('')||'<p>No matches. Try a different name or filter.</p>';
   $('directory').scrollTop=top;
 }
 function heading(){
   const c=currentRow();if(!c)return;
   $('meta').textContent=[c.language,c.number?'#'+c.number:'',c.planningRole==='volunteer-only'?'Volunteer only':'Invited'].filter(Boolean).join(' · ');
   $('congregation').textContent=c.name;
   $('meetings').innerHTML=c.groups.map(g=>'<p><strong>'+esc([g.status,g.day].filter(Boolean).join(' · '))+'</strong> · '+esc(g.place)+
     '<small>'+esc([volunteerRole(g),g.delegates?g.delegates+' delegates in group':'',g.partners?'With '+(g.partnerLabels||g.partners):'',g.address].filter(Boolean).join(' · '))+'</small></p>').join('')||'No assignment in this view.';
 }
 function updateButtons(){
   const blocked=busy||!ready;
   root.querySelectorAll('#tasks button,#tasks input,#custom button').forEach(el=>el.disabled=blocked);
   root.querySelectorAll('#people input,#notes,#custom input,#scope,#discard,#directory button').forEach(el=>el.disabled=busy);
   $('saveContacts').disabled=blocked||!dirty||editedAt!==current().revision;
   $('discard').hidden=!dirty;
   $('contactState').classList.toggle('error',dirty&&editedAt!==current().revision);
   $('contactState').textContent=dirty?(editedAt!==current().revision?'Updated elsewhere. Copy your edits, then discard to reload.':'Unsaved contact changes'):'Private to the main account';
 }
 function renderContacts(){
   const r=current();editedAt=r.revision;dirty=false;
   $('people').innerHTML=r.people.map((p,i)=>{
     const links=[p.mobile?'<a href="tel:'+esc(p.mobile.replace(/[^\d+]/g,''))+'">Call</a>':'',
       ...['email','jwpub'].map(k=>p[k]?'<a href="mailto:'+esc(encodeURIComponent(p[k]).replace('%40','@'))+'">'+(k==='email'?'Personal email':'JWPub')+'</a>':'')].join('');
     return '<section class="person" aria-label="'+roles[i]+'"><h3><span>'+(i+1)+'</span>'+roles[i]+'</h3>'+
      fields.map(([key,label,type,max])=>'<label>'+label+'<input id="p'+i+key+'" type="'+type+'" maxlength="'+max+'" value="'+esc(p[key])+'" autocomplete="off" spellcheck="false"></label>').join('')+
      '<div class="quick-links">'+links+'</div></section>';
   }).join('');
   $('notes').value=r.notes;
   $('contactCount').textContent=r.people.filter(reachable).length+' of 2 with contact info';
   updateButtons();
 }
 function renderTasks(){
   const state=progress(current(),common()),items=checklist(current(),common());
   $('progress').max=state.total;$('progress').value=state.total-state.open;
   $('totals').textContent=state.done+' done · '+state.na+' N/A · '+state.open+' open';
   let group='';
   $('tasks').innerHTML=items.map((t,index)=>{
     if($('openOnly').checked&&t.state)return '';
     const head=t.section!==group?'<h3>'+esc(t.section)+'</h3>':'';
     group=t.section;
     return head+'<div class="task '+t.state+'" data-index="'+index+'"><div><label><input type="checkbox" data-act="mark" '+(t.state==='done'?'checked':'')+'>'+esc(t.title)+'</label>'+
      (t.hint&&$('guidance').checked?'<small>'+esc(t.hint)+'</small>':'')+
      (t.scope?'<div class="extra">'+(t.scope==='local'?'This congregation<button type="button" data-act="share">Add to all</button>':'All congregations')+
       '<button type="button" data-act="remove">'+(t.scope==='all'?'Remove from all':'Remove')+'</button></div>':'')+
      '</div><button type="button" class="outline" data-act="na" aria-label="Not applicable — '+esc(t.title)+'" aria-pressed="'+(t.state==='na')+'">N/A</button></div>';
   }).join('')||'<p class="hint">All items reviewed. Turn off “Show open items only” to review your answers.</p>';
   updateButtons();
 }
 function select(id){
   if(id===selected||busy)return;
   if(dirty&&!confirm('Discard unsaved contacts and notes for '+currentRow().name+'?'))return;
   drafts.set(selected,{text:$('newItem').value,scope:$('scope').value});
   selected=id;$('newItem').value=drafts.get(id)?.text||'';$('scope').value=drafts.get(id)?.scope||'local';
   $('itemStatus').textContent='';say('');heading();list();renderContacts();renderTasks();
   if(doc.defaultView.matchMedia?.('(max-width:760px)').matches)$('congregation').focus();
 }
 async function write(key,action,message){
   if(!ready||busy||closed)return false;
   const revision=record(key).revision,wasDirty=dirty;
   if(key===selected&&dirty&&editedAt!==revision){say('Review your unsaved contact changes first.',true);renderTasks();return false;}
   busy=true;updateButtons();say('Saving…');
   try{
     const saved=await save(key,revision,action);
     if(closed)return false;
     if(saved.revision>=record(key).revision)records.set(key,saved);
     if(action.type==='contacts')renderContacts();
     else if(key===selected&&wasDirty)editedAt=saved.revision;
     else if(!dirty&&editedAt!==current().revision)renderContacts();
     busy=false;say(message);return true;
   }catch(e){
     if(!closed)say(e.code?'Could not save. Check your connection and try again.':e.message,true);
     return false;
   }finally{
     busy=false;if(!closed){list();renderTasks();}
   }
 }
 $('search').oninput=$('filter').onchange=()=>{list();$('directory').scrollTop=0;};
 $('directory').onclick=e=>{const el=e.target.closest('button[data-id]');if(el)select(el.dataset.id);};
 $('peopleForm').oninput=()=>{dirty=true;updateButtons();root.querySelectorAll('.quick-links').forEach(el=>el.hidden=true);};
 $('discard').onclick=()=>{if(confirm('Discard these contact and note edits and reload the saved version?'))renderContacts();};
 $('peopleForm').onsubmit=async e=>{
   e.preventDefault();if(!dirty||$('saveContacts').disabled)return;
   const people=roles.map((_,i)=>Object.fromEntries(fields.map(([key])=>[key,$('p'+i+key).value])));
   await write(selected,{type:'contacts',people,notes:$('notes').value},'Contacts and notes saved.');
 };
 const confirmAll=title=>confirm('Add “'+title+'” to all '+rows.length+' congregations? Each congregation keeps its own answers. Only include wording meant for every congregation.');
 $('custom').onsubmit=async e=>{
   e.preventDefault();if(busy||!ready)return;
   const title=$('newItem').value.trim(),all=$('scope').value==='all';
   const note=$('itemStatus');note.textContent='';note.classList.remove('error');
   const existing=checklist(current(),common()).find(t=>itemId(t.title)===itemId(title));
   if(!title||existing&&!(all&&existing.scope==='local')){
     note.textContent=title?'Already on this checklist. Use Add to all beside a local item to share it.':'Enter an item.';
     note.classList.add('error');return;
   }
   if(all&&!confirmAll(title))return;
   if(await write(all?'all':selected,{type:'add',title},all?'Item added to all congregations.':'Item added to '+currentRow().name+'.')){
     $('newItem').value='';$('scope').value='local';$('openOnly').checked=false;renderTasks();
     note.textContent='Added under Additional items.';
   }
 };
 $('tasks').onclick=async e=>{
   const act=e.target.dataset.act;if(!act||busy||!ready)return;
   const index=Number(e.target.closest('.task').dataset.index);
   const t=checklist(current(),common())[index];if(!t)return;
   if(act==='share'){
     if(confirmAll(t.title))await write('all',{type:'add',title:t.title},'Added to all congregations. Existing answers kept.');
   }else if(act==='remove'){
     const all=t.scope==='all';
     if(confirm('Remove “'+t.title+'” from '+(all?'all congregations? Independently added copies will stay.':currentRow().name+'?')))
       await write(all?'all':selected,{type:'remove',id:t.id},'Checklist updated.');
   }else{
     const state=act==='na'?(t.state==='na'?'':'na'):(e.target.checked?'done':'');
     await write(selected,{type:'mark',id:t.id,state},'Checklist saved.');
     if(!closed)root.querySelector('[data-index="'+index+'"] [data-act="'+act+'"]')?.focus({preventScroll:true});
   }
 };
 $('guidance').onchange=$('openOnly').onchange=renderTasks;
 $('print').onclick=()=>{const open=$('openOnly').checked;$('openOnly').checked=false;renderTasks();try{print();}finally{$('openOnly').checked=open;renderTasks();}};
 return {
   setRows(next,options,choice,onChoice,message){
     if(closed)return;
     rows=next;$('schedule').innerHTML=options.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('');
     $('schedule').value=choice;$('schedule').onchange=e=>onChoice(e.target.value);
     $('scheduleStatus').textContent=message;
     if(!currentRow())selected=rows[0]?.id||'';
     heading();list();
     if(!$('people').children.length){renderContacts();renderTasks();}
   },
   sync(next,fresh){
     if(closed)return;
     ready=fresh;
     if(!fresh){say('Reconnecting. Changes cannot be saved yet.',true);updateButtons();return;}
     const before=current().revision;
     records=next;
     if(!dirty&&!busy&&before!==current().revision)renderContacts();
     if(!busy){say('');list();renderTasks();}
   },
   pending:()=>dirty||busy,
   close(){closed=true;clearTimeout(timer);drafts.clear();records.clear();rows=[];root.replaceChildren();}
 };
}
