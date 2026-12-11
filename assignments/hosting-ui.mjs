import {SERVICE_DATES,POLICIES,dateLabel,defaultHostingPlan,cleanHostingPlan,hostingReport,suggestHosting,isApprovedMeeting,meetingCapacity} from './hosting-model.mjs?v=smpw-20261211';
import {mountMeetingListToggle} from './meeting-list-toggle.mjs?v=display-controls-20261122-1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey='denver2027.dailyHosting.v1';
const uid=()=>crypto.randomUUID();
export function mountHostingPlanner(root,{storage,saveShared,deleteShared,exportExcel,exportJson,importJson,showMeeting=()=>{},showCongregation=()=>{}}={}){
 let plan=defaultHostingPlan(),data={congregations:[],locations:[],centers:[],assignments:[],ready:false},selectedDay=SERVICE_DATES[0],profileId='',preview=null,report=null,active=null,records=[],canRead=false,canWrite=false,fresh=false,supported=false,busy=false,generation=0,deleteId='',dirty=false;
 root.classList.add('hosting-planner');
 root.innerHTML=`<div class="hp-heading"><div><span class="eyebrow">MAY 23–27 + MAY 31–JUNE 1, 2027</span><h2>Daily field service hosting</h2><p>Convention: May 28–30. Plan who hosts delegates each day, with separate demand for DTC and the rest of Denver.</p></div><a class="btn outline" href="../travel-routes/">Check travel routes</a></div>
 <p class="hp-note">All congregations remain involved in the ministry. This schedule tracks hosting delegates on specific dates. Your existing meeting-point assignments and weekday records remain available below.</p>
 <fieldset data-hp-editor><legend class="sr-only">Daily hosting plan</legend><div class="hp-grid"><label>Plan name<input data-setting="name" maxlength="140"></label><label>Default delegates per host congregation<input data-setting="hostCapacity" type="number" min="0" max="100000"></label><label>Default delegates per meeting point / day<input data-setting="meetingCapacity" type="number" min="0" max="100000"></label><label>Local radius from Convention Center · miles<input data-setting="localMiles" type="number" min="1" max="200" step="any"></label></div>
 <p class="intro-copy">Local classification starts with straight-line distance and can be changed per congregation. Local availability is assumed until you confirm dates. Enter visiting congregations’ available dates in Denver. Suggestions are planning estimates, not driving-time calculations.</p>
 <div data-hp-summary class="hp-metrics"></div><div class="hp-collapsible-heading"><h3 id="expectedDelegatesTitle">Expected delegates by service day</h3><button type="button" class="btn outline" data-hp-days-toggle aria-controls="expectedDelegatesDetails" aria-expanded="true">Minimize</button></div><div id="expectedDelegatesDetails" role="region" aria-labelledby="expectedDelegatesTitle"><p class="intro-copy">Enter the total for the day, including delegates going out in SMPW. Under SMPW, enter how many will go and how many of those are from DTC. The remaining delegates need congregation hosts.</p><div class="hp-table" data-hp-days></div></div>
 <div class="hp-day-heading"><h3 data-hp-day-title></h3><label>Work on service date<select data-hp-day>${SERVICE_DATES.map(date=>'<option value="'+date+'">'+dateLabel(date)+(date>'2027-05-30'?' · after convention':'')+'</option>').join('')}</select></label></div>
 <div class="hp-actions"><button type="button" class="btn primary" data-action="suggest">Suggest hosts for this day</button><button type="button" class="btn outline" data-action="clear-day">Clear this day’s hosting slots</button></div><div data-hp-preview></div><div data-hp-slots></div>
 <details class="hp-details"><summary>Add or change a hosting slot manually</summary><p class="intro-copy">Choose a congregation that is available on the selected date and a currently approved meeting point. To move a slot, choose Edit in its row.</p><input type="hidden" data-manual="id"><div class="hp-grid"><label>Host congregation<select data-manual="congregationId"></select></label><label>Meeting for service · approved only<select data-manual="meetingPointId"></select></label><label>Delegate pickup area<select data-manual="hub"><option value="ccc">Convention Center / other Denver hotels</option><option value="dtc">DTC hotels / center</option></select></label><label>Delegates<input data-manual="delegates" type="number" min="1" max="100000" value="50"></label></div><button type="button" class="btn primary" data-action="manual-save">Add hosting slot</button><button type="button" class="btn outline" data-action="manual-cancel" hidden>Cancel edit</button><p data-hp-manual-note></p></details>
 <details class="hp-details" data-hp-availability><summary>Congregation availability &amp; hosting coverage</summary><p class="intro-copy">Every congregation stays in this directory, including those already assigned on the map. A missing hosting slot does not exclude a congregation from field ministry.</p><div class="hp-grid"><label>Search congregations<input data-hp-search type="search" placeholder="Congregation or home address"></label><label>Show<select data-hp-filter><option value="all">All congregations</option><option value="unplanned">Not yet scheduled to host</option><option value="available">Available on selected day</option><option value="visiting">Visiting / farther-away congregations</option><option value="unknown">Need address or classification</option></select></label></div><div data-hp-profile></div><div class="hp-table" data-hp-congregations></div></details>
 <details class="hp-details"><summary>Approved meeting locations &amp; daily capacities</summary><p class="intro-copy">Only locations marked Approved / Suitable can receive new assignments. Conditional, unsuitable and unreviewed locations are excluded. Review approval on the map. A shared meeting-point capacity prevents two host congregations or pickup areas from filling the same space twice.</p><div class="hp-table" data-hp-meetings></div></details></fieldset>
 <p class="hp-status" data-hp-status role="status" aria-live="polite"></p><div class="hp-actions"><button type="button" class="btn primary" data-action="save-shared">Save shared hosting plan</button><button type="button" class="btn outline" data-action="save-copy" hidden>Save as new shared plan</button><button type="button" class="btn outline" data-action="save-device">Save on this device</button><button type="button" class="btn outline" data-action="load-device">Load device plan</button><button type="button" class="btn outline" data-action="excel">Export hosting Excel</button><button type="button" class="btn outline" data-action="json">Export backup</button><button type="button" class="btn outline" data-action="import">Import backup</button></div><p data-hp-save-note class="intro-copy"></p><p data-hp-access class="intro-copy"></p><div data-hp-saved></div><div data-hp-confirm></div>`;
 const $=s=>root.querySelector(s),say=s=>{$('[data-hp-status]').textContent=s;};
 mountMeetingListToggle($('[data-hp-days-toggle]'),$('#expectedDelegatesDetails'),{storage,key:'denver2027.assignments.expected-delegates',expandedLabel:'Minimize',collapsedLabel:'Expand'});
 const textCount=n=>n===null?'Not entered':n;
 const locationOptions=()=>'<option value="">Choose an approved meeting point</option>'+report.approved.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
 function controls(){
  $('[data-hp-editor]').disabled=busy;
  $('[data-action="save-shared"]').disabled=busy||!canWrite||!fresh||!supported||!data.ready;
  $('[data-action="save-copy"]').hidden=!active;$('[data-action="save-copy"]').disabled=$('[data-action="save-shared"]').disabled;
  for(const action of ['save-device','load-device','json','import'])$('[data-action="'+action+'"]').disabled=busy;
  $('[data-action="excel"]').disabled=busy||!data.ready||!report;
  $('[data-hp-save-note]').textContent=(active?'Editing a shared hosting plan. ':'Device draft. ')+(dirty?'Changes have not been saved.':'')+' Save before leaving this page.';
  $('[data-hp-access]').innerHTML=!canRead?'Sign in with Congregation Assignments access to load shared hosting plans.':!supported?'Your main login can save now. Other logins need the updated hosting-plan permissions. <a href="../access/#hostingSetup">Enable hosting plans for other logins</a>.':!fresh?'Connecting to current shared hosting plans…':canWrite?'Shared saves use Congregation Assignments edit access.':'Shared plans are view-only for your login. You can try changes and save a device draft.';
  $('[data-hp-saved]').querySelectorAll('button').forEach(b=>{b.disabled=busy||(b.dataset.action==='delete'&&(!canWrite||!fresh));});
 }
 function updateDayCoverage(row,day){
  const cell=key=>row.querySelector('[data-coverage="'+key+'"]');
  cell('total').innerHTML='<strong>'+textCount(day.forCongregations)+'</strong><small>'+(day.stillToAssign===null?'Awaiting valid counts':day.stillToAssign+' still to assign')+'</small>';
  for(const hub of ['ccc','dtc']){
   cell(hub).innerHTML=day.planned[hub]+' / '+textCount(day.demand[hub])+'<small>'+(day.shortfall[hub]===null?'Awaiting valid counts':day.shortfall[hub]+' still needed')+(day.excess[hub]?' · '+day.excess[hub]+' extra planned':'')+'</small>';
  }
  cell('notes').innerHTML=esc(day.issues.join(' '))+(day.rows.some(r=>!r.valid)?' Review flagged hosting slots.':'')+'<small>'+day.hosts+' host congregations</small>';
 }
 function renderDays(){
  const numberInput=(day,key,label)=>`<input type="number" min="0" max="100000" step="1" data-day-field="${key}" aria-label="${label} ${dateLabel(day.date)}" ${key==='total'?'placeholder="Not entered"':''} value="${day[key]??''}">`;
  $('[data-hp-days]').innerHTML='<table><thead><tr><th>Service day</th><th>Total delegates</th><th>Of these, DTC</th><th>SMPW delegates</th><th>For congregations</th><th>Hosting preference</th><th>Planned / needed · Denver</th><th>Planned / needed · DTC</th><th>Notes</th></tr></thead><tbody>'+report.days.map(d=>
   `<tr data-date="${d.date}" class="${d.date===selectedDay?'hp-active':''}">
    <th><button type="button" class="text-button" data-action="day" data-date="${d.date}">${dateLabel(d.date)}</button><small>${d.date>'2027-05-30'?'After convention':'Before convention'}</small></th>
    <td>${numberInput(d,'total','Total delegates')}</td><td>${numberInput(d,'dtc','DTC delegates')}</td>
    <td>${numberInput(d,'smpw','SMPW delegates')}<label><small>Of these, from DTC</small>${numberInput(d,'smpwDtc','SMPW delegates from DTC')}</label></td>
    <td data-coverage="total"></td><td><select aria-label="Hosting preference ${dateLabel(d.date)}" data-day-field="policy">${Object.entries(POLICIES).map(([key,label])=>'<option value="'+key+'" '+(d.policy===key?'selected':'')+'>'+label+'</option>').join('')}</select></td>
    <td data-coverage="ccc"></td><td data-coverage="dtc"></td><td data-coverage="notes"></td></tr>`).join('')+'</tbody></table>';
  for(const day of report.days)updateDayCoverage($('[data-hp-days] tr[data-date="'+day.date+'"]'),day);
 }
 function slotTable(rows,suggestion=false){return '<div class="hp-table"><table><thead><tr><th>Congregation</th><th>Meeting for service</th><th>Pickup area</th><th>Delegates</th><th>Notes</th><th>Actions</th></tr></thead><tbody>'+rows.map(r=>{
  const c=data.congregations.find(c=>c.id===r.congregationId),p=data.locations.find(p=>String(p.id)===r.meetingPointId),prof=report.profiles.get(r.congregationId);return `<tr class="${r.issues?.length?'hp-warning':''}"><th>${esc(c?.name||r.congregationId)}</th><td>${esc(p?.name||r.meetingPointId)}<small>${esc(p?.address||'Location missing')}</small></td><td>${r.hub==='dtc'?'DTC hotels / center':'Convention Center / Denver'}</td><td>${r.delegates}</td><td>${esc(r.reason||r.issues?.join(' ')||'Planned')}${prof?.assumed?'<small>Local availability assumed — confirm dates.</small>':''}</td><td>${p?'<button type="button" class="text-button" data-action="map" data-id="'+esc(p.id)+'">Show on map</button>':''}${suggestion?'':`<button type="button" class="text-button" data-action="edit-slot" data-id="${esc(r.id)}">Edit</button><button type="button" class="text-button" data-action="remove-slot" data-id="${esc(r.id)}">Remove</button>`}</td></tr>`;
 }).join('')+'</tbody></table></div>';}
 function renderDay(){
  $('[data-hp-day]').value=selectedDay;$('[data-hp-day-title]').textContent='Hosting plan · '+dateLabel(selectedDay);
  const day=report.days.find(day=>day.date===selectedDay),rows=day.rows;
  $('[data-hp-slots]').innerHTML=rows.length?slotTable(rows):day.forCongregations===0 && !day.issues.length?'<p class="hp-empty">No congregation hosting slots are needed for this day.</p>':'<p class="hp-empty">No hosting slots for this day yet. Enter demand, then review suggestions or add a host manually.</p>';
  $('[data-hp-preview]').innerHTML=preview?'<div class="hp-preview"><h4>Suggested additions — review before adding</h4><p>'+preview.slots.length+' host congregations · Remaining unmet demand: '+preview.remaining.ccc+' Denver, '+preview.remaining.dtc+' DTC.</p>'+slotTable(preview.slots,true)+(preview.slots.length?'<button type="button" class="btn primary" data-action="accept">Add these suggestions to the day</button>':preview.remaining.ccc+preview.remaining.dtc===0?'<p>All congregation hosting needs for this day are covered.</p>':'<p>More availability or capacity is needed. Review the congregation dates and approved meeting-point capacities.</p>')+' <button type="button" class="btn outline" data-action="dismiss">Dismiss suggestions</button></div>':'';
 }
 function renderAvailability(){
  if(!report)return;const q=$('[data-hp-search]').value.trim().toLowerCase(),filter=$('[data-hp-filter]').value,unplanned=new Set(report.unplanned.map(c=>c.id));
  const congregations=data.congregations.filter(c=>{const p=report.profiles.get(c.id);return (!q||(c.name+' '+(c.home?.address||'')).toLowerCase().includes(q))&&(filter==='all'||filter==='unplanned'&&unplanned.has(c.id)||filter==='available'&&p.available.includes(selectedDay)||filter==='visiting'&&p.kind==='visiting'||filter==='unknown'&&p.kind==='unknown');});
  $('[data-hp-congregations]').innerHTML='<p>'+congregations.length+' congregations shown</p><table><thead><tr><th>Congregation</th><th>Host type / distance from Convention Center</th><th>Available dates</th><th>Hosting dates planned</th><th>Actions</th></tr></thead><tbody>'+congregations.map(c=>{const p=report.profiles.get(c.id),dates=report.rows.filter(r=>r.valid&&r.congregationId===c.id).map(r=>dateLabel(r.date));return `<tr><th>${esc(c.name)}<small>${esc(c.home?.address||'Address needed')}</small></th><td>${p.kind==='unknown'?'Needs address or classification':p.kind==='local'?'Local':'Visiting / farther away'}<small>${p.fromCenter===null?'Distance unknown':p.fromCenter.toFixed(1)+' straight-line miles'}</small></td><td>${p.available.map(dateLabel).join(', ')||'Enter available dates'}<small>${p.assumed?(p.kind==='local'?'Assumed — confirm':'Availability not entered'):'Dates entered'}</small></td><td>${dates.join(', ')||'Not yet scheduled to host'}</td><td><button type="button" class="text-button" data-action="profile" data-id="${esc(c.id)}">Edit availability</button><button type="button" class="text-button" data-action="congregation" data-id="${esc(c.id)}">Address / map</button></td></tr>`;}).join('')+'</tbody></table>';
 }
 function renderProfile(){
  const c=data.congregations.find(c=>c.id===profileId);if(!c){$('[data-hp-profile]').replaceChildren();return;}const p=report.profiles.get(c.id);
  $('[data-hp-profile]').innerHTML=`<div class="hp-profile"><h4>${esc(c.name)}</h4><div class="hp-grid"><label>Local or visiting congregation<select data-profile="kind"><option value="auto" ${p.setting==='auto'?'selected':''}>Classify by home distance</option><option value="local" ${p.setting==='local'?'selected':''}>Local congregation</option><option value="visiting" ${p.setting==='visiting'?'selected':''}>Visiting congregation / staying in Denver</option></select></label><label>Delegates this congregation can host per day<input data-profile="capacity" type="number" min="0" max="100000" placeholder="Default: ${plan.hostCapacity}" value="${p.capacity}"></label></div><p>Dates available to host in Denver:</p><div class="hp-dates">${SERVICE_DATES.map(date=>`<label><input data-profile-date="${date}" type="checkbox" ${p.available.includes(date)?'checked':''}>${dateLabel(date)}</label>`).join('')}</div><div class="hp-actions"><button type="button" class="btn outline" data-action="all-dates">Available all service dates</button><button type="button" class="btn outline" data-action="no-dates">Clear availability</button><button type="button" class="btn outline" data-action="confirm-dates">Confirm displayed dates</button></div><label>Availability / hosting notes<textarea data-profile="notes" maxlength="500" rows="2">${esc(p.notes)}</textarea></label><p class="intro-copy">${p.assumed?'Displayed local dates are assumptions until confirmed. Visiting congregations need their dates entered.':'These dates were entered by the planner.'}</p><button type="button" class="text-button" data-action="close-profile">Close availability editor</button></div>`;
 }
 function renderMeetings(){const center=id=>data.centers.find(p=>p.id===id);$('[data-hp-meetings]').innerHTML=report.approved.length?'<table><thead><tr><th>Approved meeting point</th><th>Address</th><th>Daily delegate capacity</th><th>Map</th></tr></thead><tbody>'+report.approved.map(p=>`<tr><th>${esc(p.name)}</th><td>${esc(p.address||'')}</td><td><input type="number" min="0" max="100000" aria-label="Daily capacity ${esc(p.name)}" data-meeting-limit="${esc(p.id)}" value="${meetingCapacity(plan,String(p.id))}"></td><td><button type="button" class="text-button" data-action="map" data-id="${esc(p.id)}">Show on map</button></td></tr>`).join('')+'</tbody></table>':'<p>No approved meeting points are available. Review suitability on the map first.</p>';}
 function render(){
  try{report=hostingReport(plan,data);}catch(error){say(error.message);controls();return;}
  for(const field of ['name','localMiles','hostCapacity','meetingCapacity'])$('[data-setting="'+field+'"]').value=plan[field];
  $('[data-hp-summary]').innerHTML=`<div><strong>${report.totalCongregations}</strong>congregations involved</div><div><strong>${report.hostedCount}</strong>scheduled to host</div><div><strong>${report.unplanned.length}</strong>not yet scheduled to host</div><div><strong>${report.approved.length}</strong>approved meeting points</div>`;
  const legacy=(data.assignments||[]).filter(a=>!isApprovedMeeting(data.locations.find(p=>String(p.id)===String(a.meetingPointId))));
  let warning=root.querySelector('[data-hp-legacy]');if(!warning){warning=root.ownerDocument.createElement('p');warning.dataset.hpLegacy='';warning.className='hp-approval-warning';$('[data-hp-summary]').after(warning);}warning.hidden=!legacy.length;warning.textContent=legacy.length+' existing map assignment'+(legacy.length===1?' points':'s point')+' to locations that are not approved. Review these meeting points below. Daily hosting suggestions use approved locations only.';
  renderDays();renderDay();renderAvailability();renderProfile();renderMeetings();
  const oldCong=$('[data-manual="congregationId"]').value,oldPoint=$('[data-manual="meetingPointId"]').value;
  $('[data-manual="congregationId"]').innerHTML='<option value="">Choose a congregation</option>'+data.congregations.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');$('[data-manual="congregationId"]').value=oldCong;
  $('[data-manual="meetingPointId"]').innerHTML=locationOptions();$('[data-manual="meetingPointId"]').value=oldPoint;
  controls();
 }
 function refreshNumbers(){
  report=hostingReport(plan,data);preview=null;
  const metricValues=[report.totalCongregations,report.hostedCount,report.unplanned.length,report.approved.length];$('[data-hp-summary]').querySelectorAll('strong').forEach((node,i)=>node.textContent=metricValues[i]);
  for(const day of report.days){const row=$('[data-hp-days] tr[data-date="'+day.date+'"]');if(row)updateDayCoverage(row,day);}
  renderDay();
  // Update derived values without removing the next field while a blur/change fires.
  for(const input of root.querySelectorAll('[data-meeting-limit]'))input.value=meetingCapacity(plan,input.dataset.meetingLimit);
  const profile=report.profiles.get(profileId);if(profile){const capacity=$('[data-profile="capacity"]');if(capacity)capacity.value=profile.capacity;root.querySelectorAll('[data-profile-date]').forEach(input=>input.checked=profile.available.includes(input.dataset.profileDate));}
  const body=$('[data-hp-congregations] tbody');if(body){for(const row of body.rows){const c=data.congregations.find(c=>c.id===row.querySelector('[data-action="profile"]')?.dataset.id);if(!c)continue;const p=report.profiles.get(c.id);row.cells[1].innerHTML=(p.kind==='unknown'?'Needs address or classification':p.kind==='local'?'Local':'Visiting / farther away')+'<small>'+(p.fromCenter===null?'Distance unknown':p.fromCenter.toFixed(1)+' straight-line miles')+'</small>';row.cells[2].innerHTML=(p.available.map(dateLabel).join(', ')||'Enter available dates')+'<small>'+(p.assumed?(p.kind==='local'?'Assumed — confirm':'Availability not entered'):'Dates entered')+'</small>';row.cells[3].textContent=report.rows.filter(r=>r.valid&&r.congregationId===c.id).map(r=>dateLabel(r.date)).join(', ')||'Not yet scheduled to host';}}
  controls();
 }
 function change(editPlan,keepFields=false){const next=structuredClone(plan);editPlan(next);plan=cleanHostingPlan(next);dirty=true;preview=null;if(keepFields)refreshNumbers();else render();say('Draft updated. Save when you are ready.');}
 function editProfile(next){let p=next.profiles.find(p=>p.id===profileId);if(!p){p={id:profileId,kind:'auto',dates:null,capacity:null,notes:''};next.profiles.push(p);}return p;}
 root.addEventListener('change',event=>{const el=event.target;if(busy)return;try{
  if(el.dataset.setting)change(p=>{p[el.dataset.setting]=el.value;},true);
  else if(el.dataset.dayField)change(p=>{const day=p.days.find(d=>d.date===el.closest('[data-date]').dataset.date);const key=el.dataset.dayField;
   if(el.validity?.badInput)throw Error('Enter a whole number of delegates.');
   day[key]=(key==='smpw'||key==='smpwDtc') && el.value===''?0:el.value;},el.tagName!=='SELECT');
  else if(el.matches('[data-hp-day]')){selectedDay=el.value;preview=null;resetManual();renderDays();renderDay();renderAvailability();}
  else if(el.matches('[data-hp-filter]'))renderAvailability();
  else if(el.dataset.profile)change(p=>{editProfile(p)[el.dataset.profile]=el.value;},el.tagName!=='SELECT');
  else if(el.dataset.profileDate)change(p=>{const profile=editProfile(p);profile.dates=profile.dates??[...report.profiles.get(profileId).available];profile.dates=el.checked?[...new Set([...profile.dates,el.dataset.profileDate])]:profile.dates.filter(d=>d!==el.dataset.profileDate);});
  else if(el.dataset.meetingLimit)change(p=>{p.meetingLimits=p.meetingLimits.filter(x=>x.id!==el.dataset.meetingLimit);p.meetingLimits.push({id:el.dataset.meetingLimit,capacity:el.value});},true);
 }catch(error){render();say(error.message+' The previous value was kept.');}});
 $('[data-hp-search]').addEventListener('input',renderAvailability);
 function resetManual(){for(const field of ['id','congregationId','meetingPointId'])$('[data-manual="'+field+'"]').value='';$('[data-manual="delegates"]').value=plan.hostCapacity;$('[data-action="manual-save"]').textContent='Add hosting slot';$('[data-action="manual-cancel"]').hidden=true;$('[data-hp-manual-note]').textContent='';}
 function load(value,reference=null){plan=cleanHostingPlan(value);active=reference;profileId='';preview=null;dirty=false;resetManual();render();say('Hosting plan loaded. Approval, availability and capacity checks use current location data.');}
 function savedList(){
  $('[data-hp-saved]').innerHTML=canRead?records.map(r=>`<div class="hp-saved-row"><span><strong>${esc(r.plan.name)}</strong><small>${r.plan.slots.length} hosting slots</small></span><button type="button" class="btn outline" data-action="load-shared" data-id="${esc(r.id)}">Load</button>${canWrite?'<button type="button" class="text-button" data-action="delete" data-id="'+esc(r.id)+'">Delete</button>':''}</div>`).join(''):'';controls();
 }
 function confirmAction(label,action,id=''){deleteId=id;$('[data-hp-confirm]').innerHTML='<div class="hp-warning hp-confirm"><p>'+esc(label)+'</p><button class="btn primary" type="button" data-action="'+action+'">Confirm</button> <button class="btn outline" type="button" data-action="cancel-confirm">Cancel</button></div>';}
 let pendingLoad=null;
 root.addEventListener('click',async event=>{const el=event.target.closest('button[data-action]');if(!el||el.disabled||busy)return;const action=el.dataset.action;try{
  if(action==='day'){selectedDay=el.dataset.date;preview=null;resetManual();renderDays();renderDay();renderAvailability();return;}
  if(action==='suggest'){if(!data.ready)throw Error('Wait for current congregation and location data.');preview=suggestHosting(plan,data,selectedDay);renderDay();say('Review the suggested hosts and meeting points. Nothing is added until you accept.');return;}
  if(action==='accept'){if(!data.ready)throw Error('Current location data is required.');if(!preview)return;change(p=>{p.slots.push(...preview.slots.map(s=>({...s,id:uid()})));});return;}
  if(action==='dismiss'){preview=null;renderDay();return;}
  if(action==='map'){showMeeting(el.dataset.id);return;}
  if(action==='congregation'){showCongregation(el.dataset.id);return;}
  if(action==='profile'){profileId=el.dataset.id;renderProfile();$('[data-hp-profile]').scrollIntoView?.({block:'nearest',behavior:'smooth'});return;}
  if(action==='close-profile'){profileId='';renderProfile();return;}
  if(['all-dates','no-dates','confirm-dates'].includes(action)){change(p=>{editProfile(p).dates=action==='all-dates'?[...SERVICE_DATES]:action==='no-dates'?[]:[...report.profiles.get(profileId).available];});return;}
  if(action==='edit-slot'){const slot=plan.slots.find(s=>s.id===el.dataset.id);if(!slot)return;for(const field of ['id','congregationId','meetingPointId','hub','delegates'])$('[data-manual="'+field+'"]').value=slot[field];$('[data-action="manual-save"]').textContent='Update hosting slot';$('[data-action="manual-cancel"]').hidden=false;const details=$('[data-manual="id"]').closest('details');details.open=true;details.scrollIntoView?.({block:'nearest',behavior:'smooth'});$('[data-hp-manual-note]').textContent=isApprovedMeeting(data.locations.find(p=>String(p.id)===slot.meetingPointId))?'':'The previous meeting point is no longer approved. Choose an approved replacement.';return;}
  if(action==='manual-cancel'){resetManual();return;}
  if(action==='manual-save'){
   if(!data.ready)throw Error('Wait for current location data.');const slot={id:$('[data-manual="id"]').value||uid(),date:selectedDay};for(const field of ['congregationId','meetingPointId','hub','delegates'])slot[field]=$('[data-manual="'+field+'"]').value;
   const candidate=cleanHostingPlan({...plan,slots:[...plan.slots.filter(s=>s.id!==slot.id),slot]}),check=hostingReport(candidate,data),row=check.rows.find(r=>r.id===slot.id);if(!row.valid)throw Error(row.issues.join(' '));plan=candidate;dirty=true;preview=null;resetManual();render();say('Hosting slot updated. Save when ready.');return;
  }
  if(action==='remove-slot'){change(p=>{p.slots=p.slots.filter(s=>s.id!==el.dataset.id);});return;}
  if(action==='clear-day'){confirmAction('Remove all hosting slots for '+dateLabel(selectedDay)+' from this draft?','confirm-clear-day',selectedDay);return;}
  if(action==='confirm-clear-day'){change(p=>{p.slots=p.slots.filter(s=>s.date!==deleteId);});$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='cancel-confirm'){pendingLoad=null;deleteId='';$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='save-device'){if(!storage)throw Error('Device storage is unavailable. Use Export backup.');storage.setItem(storageKey,JSON.stringify(cleanHostingPlan(plan)));dirty=false;controls();say('Hosting plan saved on this device.');return;}
  if(action==='json'){await exportJson(cleanHostingPlan(plan));return;}
  if(action==='excel'){if(!data.ready)throw Error('Wait for current location data.');await exportExcel(plan,data);return;}
  if(action==='load-device'||action==='load-shared'||action==='import'){
   let next;if(action==='load-device'){const raw=storage?.getItem(storageKey);if(!raw)throw Error('No daily hosting plan is saved on this device.');next={plan:cleanHostingPlan(JSON.parse(raw)),ref:null};}
   if(action==='load-shared'){const saved=records.find(r=>r.id===el.dataset.id);if(!saved||!canRead)return;next={plan:saved.plan,ref:{id:saved.id,revision:saved.revision}};}
   if(action==='import'){const raw=await importJson();if(!raw)return;next={plan:cleanHostingPlan(raw),ref:null};}
   if(dirty){pendingLoad=next;confirmAction('Replace your current unsaved draft with this plan?','confirm-load');}else load(next.plan,next.ref);return;
  }
  if(action==='confirm-load'){if(pendingLoad){load(pendingLoad.plan,pendingLoad.ref);pendingLoad=null;}$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='save-shared'||action==='save-copy'){
   if(!canWrite||!fresh||!supported||!data.ready)throw Error('Current shared data and Congregation Assignments edit access are required.');
   const token=++generation,snapshot=cleanHostingPlan(plan);busy=true;controls();say('Saving shared hosting plan…');try{const saved=await saveShared(snapshot,action==='save-copy'?null:active);if(token!==generation)return;active=saved;dirty=false;say('Shared hosting plan saved.');}finally{if(token===generation){busy=false;controls();}}return;
  }
  if(action==='delete'){confirmAction('Delete this shared hosting plan?','confirm-delete',el.dataset.id);return;}
  if(action==='confirm-delete'){
   if(!canWrite||!fresh)return;const r=records.find(r=>r.id===deleteId);if(!r)return;const token=++generation;busy=true;controls();try{await deleteShared({id:r.id,revision:r.revision});if(token!==generation)return;if(active?.id===r.id)active=null;$('[data-hp-confirm]').replaceChildren();say('Shared plan deleted. Your open draft is still available.');}finally{if(token===generation){busy=false;controls();}}return;
  }
 }catch(error){say(error.message||'This action could not be completed.');}});
 render();say('Enter daily delegate estimates, review congregation availability, then suggest hosts.');
 return {getPlan:()=>structuredClone(plan),getReport:()=>report,loadPlan:load,
  applyScenarioPlan(value){if(busy)throw Error('Wait for the current save to finish.');plan=cleanHostingPlan(value);active=null;profileId='';preview=null;dirty=true;pendingLoad=null;resetManual();render();say('Scenario opened as a new hosting draft. Review and save when ready.');},
  setData(next){const changed=JSON.stringify(next)!==JSON.stringify(data);data=structuredClone(next);if(changed){preview=null;render();if(!data.ready)say('Waiting for current meeting approvals and congregation addresses.');}},
  setShared({items=[],read=false,write=false,current=false,enabled=false,reset=false,note=''}={}){
   if(reset||(!read&&canRead)){generation++;busy=false;pendingLoad=null;$('[data-hp-confirm]').replaceChildren();if(active){plan=defaultHostingPlan();active=null;dirty=false;profileId='';preview=null;resetManual();render();say('Shared plan closed because your access changed.');}}
   records=items;canRead=read;canWrite=write;fresh=current;supported=enabled;savedList();if(note)say(note);
  }
 };
}
