import {initMap,colors,printMap} from './map.mjs'
import {icon} from './icons.mjs'
import {dates,when,keys,rules,matches,forFilter,backup,restore,hosting,importHosting,csv} from './model.mjs'

const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const origin='https://letdesignworks.github.io/colorado-convention-map/'
const territory=location.pathname.includes('/colorado-convention-map/rail-planner/')
const site='https://denver-2027-rail-meetings.michael168331.chatgpt.site'
document.querySelectorAll('[data-go]').forEach(a=>a.href=origin+a.dataset.go)
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const data=await fetch('network.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>{$('notice').hidden=false;$('notice').textContent='Station data could not load. Check your connection and reload this page.';throw Error('Missing station data')})
const base=data.stations,roster=new Map(data.roster.map(([id,n,vol])=>[id,n+(vol?' (volunteer only)':'')]))
const name=id=>roster.get(id)||id,groups=m=>m.hosts.map(name).join(' + ')||'Host pending'
const historic=base.filter(s=>s.active).sort((a,b)=>a.code.localeCompare(b.code))
const storeKey='denver27.rail-planner.1', filters=['day','stop','line','status','cong']
const allLines=['C','E','R','W','H','L','A','B','G','N']
const map=initMap($('geo'),base,data.shapes,edit)
let rows=structuredClone(base),f,shown,view='map',browse=false,toastTimer,loadWarning='',savedRaw
const opt=(v,t,d)=>'<option value="'+esc(v)+'"'+(d===v?' selected':'')+'>'+esc(t)+'</option>'
const badges=s=>'<span class="badges">'+[...s.lines+s.pending].map(l=>'<span class="line" style="background:'+(s.pending?'#826337':l==='R'?'#74810a':l==='C'?'#c05d08':colors[l])+'">'+l+'</span>').join('')+'</span>'
const tag=s=>s.pending?'Rail suspended':s.commuter?'Commuter rail':'Light rail'
const ord=s=>s.code?.startsWith('S')?Number(s.code.slice(1)):s.code?20+Number(s.code.slice(1)):100
const sorter=(a,b)=>Number(b.active)-Number(a.active)||ord(a)-ord(b)||a.name.localeCompare(b.name)
const assignments=ss=>ss.flatMap(s=>s.meetings.map(m=>({s,m}))).sort((a,b)=>(a.m.date||'z').localeCompare(b.m.date||'z')||sorter(a.s,b.s))
const num=s=>s.active?'<span class="num">'+f.numbers.get(s.id)+'</span>':'<span class="num alt">'+icon('pin')+'</span>'
const link=(url,t)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>'
const mapURL=q=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q)
const option=(id,symbol,title,sub)=>'<button type="button" class="option" id="'+id+'">'+icon(symbol)+'<span><strong>'+esc(title)+'</strong>'+esc(sub)+'</span></button>'
const closeBtn='<button type="button" class="quiet" aria-label="Close" data-close>'+icon('close')+'</button>'
const head=title=>'<div class="dialogtop"><h2>'+title+'</h2>'+closeBtn+'</div>'
function popup(title,content){
 const d=$('menu');d.classList.remove('preview');d.innerHTML=head(esc(title))+'<div class="body">'+content+'</div>';if(!d.open)d.showModal();d.scrollTop=0
}
for(let d of [$('menu'),$('detail')])d.addEventListener('click',e=>{if(e.target.closest('[data-close]'))d.close()})
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4500)}
function status(text){$('stored').innerHTML=icon('check')+esc(text)}
try{
 savedRaw=localStorage.getItem(storeKey)
 if(savedRaw){rows=restore(JSON.parse(savedRaw),base);status('Saved on this device')}else status('Device draft')
}catch{loadWarning='The saved plan could not be read. Export a backup before leaving this page.'}
function use(next,message,clean=false){
 const safe=restore(backup(next),base)
 try{
  let last=localStorage.getItem(storeKey)
  if(last!==savedRaw&&last!=null&&!confirm('This plan changed in another tab. Replace that version with your edits?'))return false
  savedRaw=JSON.stringify(backup(safe));localStorage.setItem(storeKey,savedRaw);status('Saved on this device');loadWarning=''
 }catch{loadWarning='Storage unavailable. Export your backup before closing this tab.';status('Unsaved draft')}
 rows=safe
 if(clean)reset(false)
 setOptions();render();toast(message);return true
}
function fill(id,html){
 let v=$(id).value;$(id).innerHTML=html;$(id).value=v;if($(id).selectedIndex<0)$(id).selectedIndex=0
}
function setOptions(){
 let days=new Set(dates),hosts=new Set()
 rows.forEach(s=>s.meetings.forEach(m=>{if(m.date)days.add(m.date);m.hosts.forEach(id=>hosts.add(id))}))
 const byName=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})
 fill('day',opt('','All dates')+[...days].sort().map(d=>opt(d,when(d,true))).join(''))
 fill('stop',opt('','All stations')+rows.slice().sort(byName).map(s=>opt(s.id,s.name+(s.commuter?' · Commuter':''))).join(''))
 fill('line',opt('','All lines')+allLines.map(l=>opt(l,l+' Line'+('HL'.includes(l)?' · Suspended':'ABGN'.includes(l)?' · Commuter':''))).join(''))
 fill('cong',opt('','All congregations')+[...hosts].sort((a,b)=>name(a).localeCompare(name(b))).map(id=>opt(id,name(id))).join(''))
}
function reset(paint=true){filters.forEach(k=>$(k).value='');$('commuter').checked=false;browse=false;if(paint)render()}
$('clear').onclick=()=>reset()
for(const id of [...filters,'commuter'])$(id).onchange=()=>{
 if((id==='line'&&$('line').value&&'ABGN'.includes($('line').value))||(id==='stop'&&rows.find(s=>s.id===$('stop').value)?.commuter))$('commuter').checked=true
 if(id==='commuter'&&!$('commuter').checked){if('ABGN'.includes($('line').value))$('line').value='';if(rows.find(s=>s.id===$('stop').value)?.commuter)$('stop').value=''}
 browse=false;render()
}
function switchView(v){view=v;render()}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>switchView(b.dataset.view))
$('showList').onclick=()=>{browse=!browse;renderAside()}
function render(){
 f=Object.fromEntries(filters.map(id=>[id,$(id).value]));f.commuter=$('commuter').checked;f.base=base
 let numbers=new Map(),n=6
 for(const s of rows.filter(s=>s.active).sort(sorter))numbers.set(s.id,ord(s)<=6?ord(s):++n)
 f.numbers=numbers
 shown=rows.filter(s=>matches(s,f)).map(s=>forFilter(s,f)).sort(sorter)
 const picked=shown.filter(s=>s.active).length,other=shown.length-picked,suspended=shown.filter(s=>s.pending).length
 for(const id of filters)$(id).classList.toggle('used',!!f[id])
 $('count').textContent=shown.length+' station'+(shown.length===1?'':'s')
 $('legend').innerHTML='<span class="leg"><i class="dot sel"></i>Selected ('+picked+')</span><span class="leg"><i class="dot"></i>Alternative ('+other+')</span>'+(suspended?'<span class="leg"><i class="dot hold"></i>Suspended ('+suspended+')</span>':'')
 let warn=loadWarning||(!shown.length?'No stations match these filters. Reset the filters to see the network.':'')
 $('notice').hidden=!warn;$('notice').textContent=warn
 for(const t of ['map','table','schedule'])$(t+'View').hidden=view!==t
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)))
 $('hostsLink').hidden=!(territory&&!rows.some(s=>s.meetings.some(m=>m.hosts.length)))
 if(view==='map'){renderAside();map.update(shown,f)}
 else buildTable(view==='schedule')
 $('context').innerHTML='May 23 – June 1, 2027 · Proposed meetings · '+(territory&&!rows.some(s=>s.meetings.some(m=>m.hosts.length))?'Load host teams from <a href="'+origin+'assignments/#railMaps">Assignments</a> or '+link(site+'/#territory','private Sites')+'.':'Changes stay in this browser.')
}
function station(s,m){
 return '<button class="station" data-id="'+s.id+'">'+num(s)+'<span><span class="stName">'+esc(s.name)+'</span>'+badges(s)+'<span class="sub">'+esc(s.area||s.address)+'</span><small>'+(s.pending?'<span class="pending">Rail suspended · </span>':'')+esc(m?(m.hosts.length?groups(m):s.trip):s.active?'Date pending':s.spaces?s.spaces+' parking spaces':'No RTD parking')+'</small></span>'+icon('chevron')+'</button>'
}
function renderAside(){
 const chosen=shown.filter(s=>s.active),alt=shown.filter(s=>!s.active)
 const listAll=browse||!chosen.length||!alt.length
 $('asideTitle').textContent=chosen.length?(listAll&&alt.length?'Stations':'Selected stations'):'Alternatives'
 $('showList').hidden=!chosen.length||!alt.length
 $('showList').textContent=browse?'Selected only':'View all '+shown.length
 let html='',last='-'
 for(const {s,m} of assignments(chosen)){
  if(m.date!==last){last=m.date;html+='<div class="groupTitle">'+when(last,true)+'</div>'}
  html+=station(s,m)
 }
 let pending=chosen.filter(s=>!s.meetings.length)
 if(pending.length)html+='<div class="groupTitle">Date pending</div>'+pending.map(s=>station(s)).join('')
 if(listAll&&alt.length)html+='<div class="groupTitle">'+alt.length+' alternative'+(alt.length===1?'':'s')+'</div>'+alt.map(s=>station(s,s.meetings[0])).join('')
 $('stationList').innerHTML=html||blank();$('stationList').scrollTop=0
 $('stationList').querySelectorAll('[data-id]').forEach(b=>{b.onmouseenter=()=>map.highlight(b.dataset.id);b.onmouseleave=()=>map.highlight('')})
}
function blank(){return '<div class="blank">No matches for these filters.<br><button data-reset>Reset filters</button></div>'}
const cell=t=>'<td>'+t+'</td>'
const heading=a=>'<thead><tr>'+a.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead>'
const table=(h,body)=>'<div class="scroll"><table>'+heading(h)+'<tbody>'+body+'</tbody></table></div>'
const nameCell=s=>'<button class="quiet" data-id="'+s.id+'">'+esc(s.name)+'</button><small class="'+(s.active?'on':'')+'">'+(s.active?'Selected':'Alternative')+'</small>'
const meetingText=m=>when(m.date)+' · '+groups(m)
const parkingText=s=>(s.spaces?s.spaces+' spaces. ':'')+rules[s.rule]
function buildTable(schedule){
 const root=$(view+'View')
 let html=''
 if(schedule){
  const events=assignments(shown.filter(s=>s.active)),missing=shown.filter(s=>s.active&&!s.meetings.length)
  html='<div class="row"><h2>Selected meetings · '+events.length+'</h2><span class="small">'+events.reduce((a,b)=>a+b.m.delegates,0)+' delegate places · Proposed</span></div>'
  html+=events.length?table(['Station','Meeting date','Congregations','Meeting area','From Union Station','Delegates'],events.map(({s,m})=>'<tr>'+[nameCell(s),when(m.date,true),esc(groups(m)),esc(s.area||'To scout')+'<small>'+esc(s.street)+'</small>',esc(s.trip),m.delegates+' · '+m.hub.toUpperCase()].map(cell).join('')+'</tr>').join('')):'<p class="blank">No selected meetings in this view. Select a station on the map to add a meeting.</p>'
  if(missing.length)html+='<div class="row"><h3>Awaiting a date</h3>'+missing.map(s=>'<button data-id="'+s.id+'">'+esc(s.name)+'</button>').join('')+'</div>'
 }else{
  html='<div class="row"><h2>Station comparison</h2><span class="small">Choose a station to edit its details.</span></div>'
  html+=shown.length?table(['Station','RTD lines','Dates & congregations','Nearby meeting area','From Union Station','Driver parking','Station parking','Payment & requirements','Leader audibility','Notes'],shown.map(s=>'<tr>'+[nameCell(s),badges(s)+'<small>'+tag(s)+'</small>',s.meetings.map(m=>esc(meetingText(m))).join('<br>')||'Unassigned',esc(s.area||'To scout')+'<small>'+esc(s.street)+'</small>',esc(s.trip),esc(s.parking||'To verify'),esc(parkingText(s)),esc(s.payment||'Verify posted terms'),esc(s.sound||'To test'),esc(s.notes||'—')].map(cell).join('')+'</tr>').join('')):blank()
 }
 root.innerHTML=html
}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-id]')
 if(b)edit(b.dataset.id)
 if(e.target.closest('[data-reset]'))reset()
})
function groupEditor(m){
 const wrap=document.createElement('div');wrap.className='group'
 wrap.innerHTML='<div class="grid"><label>Meeting date<input type="date" min="2000-01-01" max="2099-12-31" name="date" value="'+esc(m.date)+'"></label><label>Pickup area<select name="hub">'+opt('ccc','Convention Center',m.hub)+opt('dtc','DTC',m.hub)+'</select></label><label>Delegates<input type="number" min="1" max="100000" required name="delegates" value="'+m.delegates+'"></label></div><div class="hosts"></div><div class="row"><button type="button" class="quiet addHost">'+icon('plus')+' Congregation</button><button type="button" class="quiet remove">Remove meeting</button></div>'
 function addHost(h=''){
  let label=document.createElement('div');label.className='row'
  label.innerHTML='<label>Congregation<input list="directory" name="host" maxlength="150" autocomplete="off" placeholder="Find or enter a congregation" value="'+esc(name(h))+'"></label><button type="button" aria-label="Remove congregation" class="quiet">'+icon('close')+'</button>'
  label.querySelector('button').onclick=()=>label.remove()
  wrap.querySelector('.hosts').append(label);return label.querySelector('input')
 }
 if(m.hosts.length)m.hosts.forEach(addHost);else addHost()
 wrap.querySelector('.addHost').onclick=()=>addHost().focus()
 wrap.querySelector('.remove').onclick=()=>wrap.remove()
 $('groups').append(wrap);return wrap
}
function edit(id){
 const s=rows.find(s=>s.id===id),d=$('detail')
 const field=(k,t,ph='',cap=1200)=>'<label>'+esc(t)+'<textarea rows="2" maxlength="'+cap+'" name="'+k+'" placeholder="'+esc(ph)+'">'+esc(s[k])+'</textarea></label>'
 const input=(k,t,max)=>'<label>'+t+'<input name="'+k+'" maxlength="'+max+'" value="'+esc(s[k])+'"></label>'
 d.innerHTML='<form id="edit">'+head(esc(s.name)+badges(s))+'<div class="body"><div><p>'+esc(s.address)+'</p><div class="row small"><span>'+link(s.url,'RTD station page')+' &nbsp; · &nbsp; '+link(mapURL(s.lat+','+s.lng),'Station map')+'</span><button type="button" class="quiet" id="locate">'+icon('fit')+' Locate on map</button></div></div>'+
 (s.pending?'<p class="warn">Rail service is suspended under the January plan. Confirm May service or a bus route before selecting this stop.</p>':'')+
 '<label>Station status<select name="active">'+opt('active','Selected · include on schedule',s.active?'active':'')+opt('alt','Alternative · keep for comparison',s.active?'':'alt')+'</select></label>'+
 '<div class="row"><h3>Meeting assignments</h3><button type="button" class="quiet" id="addDate">'+icon('plus')+' Add meeting</button></div><p class="small">The first congregation leads. Add one entry per meeting date. Alternatives retain draft details.</p><datalist id="directory">'+[...roster.values()].map(n=>opt(n,n)).join('')+'</datalist><div id="groups" style="display:grid;gap:12px"></div>'+
 '<hr><div class="row"><h3>Meeting area & parking</h3><span id="directions" class="small"></span></div><div class="grid">'+input('area','Nearby park or meeting area',100)+input('street','Address or cross streets',150)+'</div>'+field('parking','Parking options for drivers','Suggested lot, entrance or drop-off')+
 '<p class="small"><strong>Station parking · </strong>'+esc(parkingText(s))+' '+link('https://www.rtd-denver.com/how-to-ride/parking','RTD rules')+'</p>'+
 field('payment','Payment or parking requirements','Fees, hours, restrictions and permissions')+
 field('trip','Recommended lines & transfers from Union Station')+
 field('sound','How will the group hear the meeting leader?','Test sound at the back. Confirm permission for amplification or plan smaller groups.')+
 field('notes','Site visit notes','Accessibility, greeters, weather backup and permissions')+
 '<p class="small">Use the station for transit. Confirm permission for the meeting area and any sound equipment. Keep platforms clear. '+link('https://www.rtd-denver.com/open-records/reports-and-policies/use-of-rtd-facilities-policy','RTD facilities policy')+'</p><p id="err" class="err" role="alert"></p></div><div class="actions"><button type="button" class="quiet" id="onePrint">'+icon('print')+' Print station</button><button type="button" data-close>Cancel</button><button class="primary" type="submit">'+icon('save')+' Save changes</button></div></form>'
 const form=$('edit'),empty={date:f.day,hosts:[],delegates:50,hub:'ccc'}
 for(let item of s.meetings.length?s.meetings:[empty])groupEditor(item)
 $('addDate').onclick=()=>groupEditor(empty).querySelector('input').focus()
 $('locate').onclick=()=>{d.close();if(s.commuter)$('commuter').checked=true;if(!shown.some(r=>r.id===id)){reset(false);if(s.commuter)$('commuter').checked=true}switchView('map');map.focus(s);$('frame').scrollIntoView({block:'center'})}
 const directions=()=>{const q=form.elements.street.value.trim();$('directions').innerHTML=q?link('https://www.google.com/maps/dir/?api=1&origin='+s.lat+','+s.lng+'&destination='+encodeURIComponent(q)+'&travelmode=walking','Check walking route'):''}
 form.elements.street.oninput=directions;directions()
 function read(){
  const fields=new FormData(form),next={...s,active:fields.get('active')==='active'}
  for(const k of keys)next[k]=fields.get(k).trim()
  next.meetings=[...form.querySelectorAll('.group')].map(el=>{
   const read=k=>el.querySelector('[name='+k+']').value
   const hosts=[...el.querySelectorAll('[name=host]')].map(inp=>inp.value.trim()).filter(Boolean).map(v=>[...roster].find(([id,n])=>n.toLowerCase()===v.toLowerCase()||v===id)?.[0]||v)
   if(new Set(hosts).size!==hosts.length)throw Error('A congregation is listed twice in this meeting.')
   return {date:read('date'),hosts,delegates:+read('delegates'),hub:read('hub')}
  }).filter(m=>m.date||m.hosts.length)
  return next
 }
 function fail(e){$('err').textContent=e.message;$('err').scrollIntoView({block:'center'})}
 form.onsubmit=e=>{e.preventDefault();try{let next=read();if(use(rows.map(r=>r.id===id?next:r),'Saved '+s.name))d.close()}catch(e){fail(e)}}
 $('onePrint').onclick=()=>{try{if(form.reportValidity())printNow('detail',[read()])}catch(e){fail(e)}}
 d.showModal();d.scrollTop=0
}
function download(name,body,mime='application/json'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:mime}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000)
}
function confirmLoad(next,title){
 const active=next.filter(s=>s.active)
 popup(title,'<p>'+active.length+' selected stations · '+assignments(active).length+' proposed meetings. Replace only the rail planner draft in this browser? The shared Assignments schedule will stay unchanged.</p><div>'+active.map(s=>'<p><strong>'+esc(s.name)+'</strong> · '+(s.meetings.map(m=>esc(meetingText(m))).join(' / ')||'Date pending')+'</p>').join('')+'</div><div class="row"><button id="previous">Back up current draft</button><button class="primary" id="loadNext">Use this plan</button></div>')
 $('previous').onclick=()=>download('Denver_2027_Rail_Backup.json',JSON.stringify(backup(rows)))
 $('loadNext').onclick=()=>{if(use(next,'Rail plan loaded',true)){$('menu').close();switchView('map')}}
}
function error(message){popup('Check your plan','<p>'+esc(message)+'</p><button data-close>Close</button>')}
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;e.target.value=''
 try{if(file.size>1500000)throw Error('Choose a JSON backup smaller than 1.5 MB.')
  const raw=JSON.parse(await file.text());confirmLoad(raw.format?restore(raw,base):importHosting(raw,rows),'Import rail meetings')
 }catch(e){error(e.message)}
}
$('restore').onclick=()=>confirmLoad(structuredClone(base),'Restore the original six?')
$('hostsLink').onclick=()=>{popup('Load host congregations','<p>For the current schedule, open your plan on Congregation Assignments and choose <strong>Open plan in rail planner</strong> under Light rail maps.</p>'+link(origin+'assignments/#railMaps','Open Congregation Assignments')+'<p>For the original six teams, use the owner’s private Sites copy. You can also import a planner backup on this device.</p>'+link(site+'/#territory','Review the original teams in Sites')+'<button id="loadFromFile">Import plan</button>');$('loadFromFile').onclick=()=>{$('menu').close();$('file').click()}}
function moveToWebsite(){
 const diff=backup(rows).stations.map((s,i)=>{const orig=base[i];let v={id:s.id,active:s.active,meetings:s.meetings}
  for(const k of keys)if(s[k]!==orig[k])v[k]=s[k]
  return v
 }).filter(v=>v.active||v.meetings.length||Object.keys(v).length>3||historic.find(s=>s.id===v.id))
 const payload=encodeURIComponent(JSON.stringify(diff))
 if(payload.length>28000){error('This draft is large. Export the full backup, then choose Import plan on the territory website.');return}
 const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.href=origin+'rail-planner/#review='+payload;document.body.append(a);a.click();a.remove()
}
function readTransfer(){
 if(!territory){
   if(location.hash==='#territory')popup('Use the host teams on the territory website', '<p>Transfer this private plan to the territory planner in this browser. Review the meeting dates and congregations before saving there.</p><button id="handoff" class="primary">Review on territory website</button>')
   if($('handoff'))$('handoff').onclick=moveToWebsite
   return
 }
 const hash=location.hash
 if(!hash.startsWith('#review=')&&hash!=='#assignments')return
 history.replaceState(null,'',location.pathname)
 try{
  if(hash==='#assignments'){
   const content=sessionStorage.getItem('denver27.rail-transfer')
   sessionStorage.removeItem('denver27.rail-transfer')
   if(!content)throw Error('Open a schedule on Assignments and choose Open plan in rail planner.')
   confirmLoad(importHosting(JSON.parse(content),rows),'Review Assignments meetings');return
  }
  let patch=JSON.parse(decodeURIComponent(hash.slice(8)))
  if(!Array.isArray(patch)||patch.length>base.length||patch.some(t=>!base.find(s=>s.id===t.id)))throw Error('Use a valid rail planner transfer.')
  let next=backup(base);next.stations=next.stations.map(s=>({...s,...patch.find(v=>v.id===s.id)}))
  confirmLoad(restore(next,base),'Review transferred meetings')
 }catch(e){error(e.message)}
}
$('exports').onclick=()=>{
 popup('Export plan',option('exportCsv','table','Comparison CSV','All '+shown.length+' matching stations, including parking, transit and sound notes.')+
 option('exportSchedule','calendar','Selected meetings CSV','Selected stations matching the filters. One row per meeting.')+
 option('exportHosting','users','Assignments proposal · JSON','All selected stations, independent of filters. Import as a separate rail-only draft under Daily Hosting. The website limits parking to 150 characters and notes to 180.')+
 option('backup','download','Full planner backup · JSON','All 77 stations and every planning field. Use Import plan to reopen on another device.')+
 (!territory?option('transfer','map','Open on the territory website','Transfer your draft to the territory planner for review. Keep the transfer link private.'):'')+
 '<button id="upload" class="quiet">'+icon('upload')+' Import a rail or Daily Hosting backup</button><p class="small">The Assignments proposal keeps the first congregation as lead and marks helpers pending. Review counts before sharing. No shared records are changed by exporting.</p>')
 function sheet(list,filename){
  if(!list.length){error('No matching stations. Adjust the filters and try again.');return}
  download('Denver_2027_'+filename+'.csv',csv(list,name),'text/csv;charset=utf-8');$('menu').close()
 }
 $('exportCsv').onclick=()=>sheet(shown,'Rail_Comparison')
 $('exportSchedule').onclick=()=>sheet(shown.filter(s=>s.active),'Rail_Meetings')
 $('exportHosting').onclick=()=>{try{
  download('Denver_2027_Rail_Proposal.json',JSON.stringify(hosting(rows,roster),null,2))
  popup('Rail proposal ready','<p>In Congregation Assignments, choose <strong>Import backup</strong> under Daily Hosting and open Denver_2027_Rail_Proposal.json. This is a separate proposal containing only the rail groups. Keep your complete schedule as the main plan.</p>'+link(origin+'assignments/#dailyHosting','Open Congregation Assignments'))
 }catch(e){error(e.message)}}
 $('backup').onclick=()=>{download('Denver_2027_Rail_Backup.json',JSON.stringify(backup(rows)));$('menu').close()}
 if($('transfer'))$('transfer').onclick=moveToWebsite
 $('upload').onclick=()=>{$('menu').close();$('file').click()}
}
$('sources').onclick=()=>popup('RTD information',
 '<h3>Planning for May 2027</h3><p>Checked December 18, 2026. The January 3 service plan uses C, E, R and W. The temporary T ends in January. The downtown stops marked H or L have no confirmed May service here. Check the current timetable before giving directions.</p>'+
 '<p>Times from Union Station are weekday morning estimates from the Denver 2027 rail guide. Allow for the initial wait, walking and group boarding. The map uses RTD station coordinates and route geometry. Nearby pins may be offset for legibility.</p>'+
 '<div class="row">'+link('https://app.rtd-denver.com/facilities','Stations')+link('https://www.rtd-denver.com/service-changes/final-january-27-service-changes','January changes')+link('https://www.rtd-denver.com/railproject','Downtown work')+link('https://app.rtd-denver.com/','Next Ride')+'</div>'+
 '<h3>Drivers and meeting leaders</h3><p>RTD parking is for transit riders unless separately authorized. Capacity is a reference, not a vacancy count. Confirm posted fees, lot access and an accessible route to the gathering place.</p><p>Meet off the platform. A private gathering of more than five on RTD property requires a use permit. RTD does not issue platform permits. Check local park rules and sound permissions separately.</p>'+
 '<div class="row">'+link('https://www.rtd-denver.com/how-to-ride/parking','Parking rules')+link('https://www.rtd-denver.com/open-records/reports-and-policies/use-of-rtd-facilities-policy','Facilities policy')+link(origin+'rail-maps/','Rail guides')+'</div><hr><p class="small">The six proposed sites and twelve reviewed alternatives use the December 18 guides. Additional stops are for scouting. Edits save to this browser. Use the full backup to share a draft.</p>')
const printTitle=t=>'<div class="printHead"><div><div class="overline">DENVER 2027 · INTERNATIONAL CONVENTION · FIELD SERVICE</div><h1>'+esc(t)+'</h1></div><p>Proposed · '+(f.day?when(f.day,true):'2027')+'</p></div>'
function printContent(kind,list){
 if(!list.length)return '<p>No matching stations. Reset filters to print.</p>'
 let out=''
 const chosen=list.filter(s=>s.active),alt=list.filter(s=>!s.active)
 const pfilter={...f,commuter:list.some(s=>s.commuter),numbers:new Map(f.numbers)}
 for(let s of chosen)if(!pfilter.numbers.has(s.id))pfilter.numbers.set(s.id,Math.max(6,...pfilter.numbers.values())+1)
 if(['map','packet'].includes(kind)){
  const key=chosen.length?chosen:list
  out+='<div class="sheet">'+printTitle('Light rail meeting map')+'<div class="printGeo"><div>'+printMap(list,data.shapes,pfilter)+'<p class="pfoot">RTD stations and routes · Approximate map · Nearby pins offset for clarity · Confirm service and meeting permission.</p></div><div><h2>'+chosen.length+' selected · '+alt.length+' alternatives</h2><span class="dot sel"></span> Selected &nbsp; <span class="dot"></span> Alternative &nbsp; <span class="dot hold"></span> Suspended'
  out+=key.slice(0,6).map(s=>'<div class="keyRow"><span class="num '+(s.active?'':'alt')+'">'+(s.active?pfilter.numbers.get(s.id):'•')+'</span><div><strong>'+esc(s.name)+'</strong> '+badges(s)+'<br>'+esc(s.area||s.address)+'<br>'+esc(s.meetings.length?meetingText(s.meetings[0])+(s.meetings.length>1?' + '+(s.meetings.length-1)+' more':''):'Unassigned')+'</div></div>').join('')
  if(key.length>6)out+='<p>See station index on the next page.</p>'
  out+='</div></div></div>'
  if(key.length>6)out+='<div class="sheet">'+printTitle('Station index')+'<table>'+heading(['Station','Lines','Meeting area','Dates and hosts'])+'<tbody>'+key.map(s=>'<tr>'+[(s.active?pfilter.numbers.get(s.id)+' · ':'')+s.name,s.lines||'Suspended',s.area||s.address,s.meetings.map(meetingText).join(' / ')||'Unassigned'].map(t=>cell(esc(t))).join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 if(['packet','detail','compare'].includes(kind)){
  let set=kind==='packet'?chosen:list
  if(set.length)out+='<div class="sheet">'+printTitle(kind==='compare'?'Station comparison':'Meeting assignments')+'<table>'+heading(['Station & status','Meetings & hosts','Meeting area','From Union Station','Driver parking & payment','Station parking','Leader audibility & site notes'])+'<tbody>'+set.map(s=>'<tr>'+[(s.active?pfilter.numbers.get(s.id)+' · ':'')+s.name+'\n'+(s.active?'Selected':'Alternative')+' · '+(s.lines||'Rail suspended')+'\n'+s.address,s.meetings.map(m=>meetingText(m)+'\n'+m.delegates+' delegates · '+m.hub.toUpperCase()).join('\n')||'Unassigned',[s.area||'To scout',s.street].join('\n'),s.trip,[s.parking||'Verify options',s.payment].join('\n'),parkingText(s),[s.sound||'Test audibility',s.notes].join('\n')].map(t=>cell(esc(t))).join('')+'</tr>').join('')+'</tbody></table><p class="pfoot">RTD January 2027 planning baseline. Check May service and posted parking rules. Confirm site permission and amplification. Keep groups off platforms.</p></div>'
 }
 return out
}
let printChoice
function printNow(kind,list){
 if(!list.length){error('No stations to print. Adjust the filters.');return}
 const html=printContent(kind,list)
 popup('Print preview','<div class="previewScroll"><div class="sample">'+html+'</div></div><div class="row"><span class="small">Letter · Landscape</span><button id="doPrint" class="primary">'+icon('print')+' Print / Save PDF</button></div>')
 $('menu').classList.add('preview')
 $('doPrint').onclick=()=>{printChoice={kind,list};$('paper').innerHTML=html;window.print()}
}
window.onbeforeprint=()=>{if(!printChoice)$('paper').innerHTML=printContent(view==='map'?'map':view==='table'?'compare':'detail',view==='schedule'?shown.filter(s=>s.active):shown)}
$('menu').addEventListener('close',()=>{printChoice=null})
window.onafterprint=()=>{printChoice=null;$('paper').replaceChildren()}
$('print').onclick=()=>{
 popup('Print or save as PDF',option('printMap','map','Overview map','Map and numbered station key for the current filters.')+option('printPacket','print','Map and selected meetings','Overview plus times, hosts, parking and sound notes for selected meetings.')+option('printCompare','table','Station comparison','Print logistics for every matching station.')+'<p class="small">Uses the current filters and fits the map to all matching stations. Choose landscape and Save as PDF in the print window.</p>')
 $('printMap').onclick=()=>printNow('map',shown)
 $('printPacket').onclick=()=>printNow('packet',shown)
 $('printCompare').onclick=()=>printNow('compare',shown)
}
setOptions();render();readTransfer()
