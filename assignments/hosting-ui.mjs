import {isVolunteer, volunteerName} from './volunteer-only.mjs?v=volunteers-1218c';
import {placeRailPins} from './rail-pin-picker.mjs?v=volunteers-1218c';
import {serviceDay} from './schedule-labels.mjs';
import {railMoves,moveMeetings} from './meeting-spots.mjs?v=volunteers-1218c';
import {capacityNote} from './delegate-capacity.mjs?v=teamtotals-20261217';
import {teamOptions, pairingPanel, addTeamChoices, returnToReserve, reserveSummary} from './meeting-teams.mjs?v=invited-20261217a';
import {pasteSchedule} from './roster-paste.mjs?v=volunteers-1218c';
import {picks,railPick,changePick,proposedPool} from './rail-picks.mjs?v=field-service-1217c';
import {scheduleSummary,railCards,printSchedule,timing} from './rail-ui.mjs?v=volunteers-1218c';
import {withBand} from './center-drives.mjs';
import {staffingPanel, staffingSummary} from './hosting-staff-ui.mjs?v=field-service-1217c';
import {slotMembers, supportRestriction, otherGroupUses, canPairPending, pairPending} from './hosting-staff.mjs?v=field-service-1217c';
import {assignmentStatus,keepLocationDecisions,setLocationDecision,SERVICE_DATES,POLICIES,dateLabel,hostingDates,defaultHostingPlan,cleanHostingPlan,hostingReport,suggestHosting,isApprovedMeeting,meetingCapacity} from './hosting-model.mjs?v=volunteers-1218c';
import {mountMeetingListToggle} from './meeting-list-toggle.mjs?v=display-controls-20261122-1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import {hostingDraftStore} from './hosting-drafts.mjs?v=volunteers-1218c';
const uid=()=>crypto.randomUUID();
export function mountHostingPlanner(root,{storage,initialOwner='',autosaveDelay=650,saveShared,deleteShared,exportExcel,exportJson,importJson,showMeeting=()=>{},showCongregation=()=>{},onPicks=()=>{},onRosterChange=()=>{},focusRail=()=>{},retryRoutes=()=>{}}={}){
 let plan=defaultHostingPlan(),data={congregations:[],locations:[],centers:[],assignments:[],ready:false},selectedDay=SERVICE_DATES[0],profileId='',preview=null,report=null,active=null,records=[],canRead=false,canWrite=false,fresh=false,supported=false,busy=false,generation=0,deleteId='',dirty=false;
 let staffingId='';
 let owner=initialOwner,drafts=hostingDraftStore(storage,owner),resumeId='',timer=null,writing=null,sharedError='',localMessage='',savedLocally=false,editedHere=false,editingShared=false;
 const clock=root.ownerDocument.defaultView;
 root.classList.add('hosting-planner');
 root.innerHTML=`<div class="hp-heading"><div><span class="eyebrow">MAY 23–27 + MAY 31–JUNE 1, 2027</span><h2>Daily field service hosting</h2><p>Convention: May 28–30. Plan who hosts delegates each day, with separate demand for DTC and the rest of Denver.</p></div><a class="btn outline" href="../travel-routes/">Check travel routes</a></div>
 <div class="hp-note hp-host-guide"><p><strong>Local congregations have a Kingdom Hall within <span data-hp-radius>25</span> straight-line miles of the Colorado Convention Center. The planner assumes they can host on all service dates until you change their availability.</strong></p><p><strong>Visiting congregations have a Kingdom Hall beyond that radius. Enter the dates they will be in Denver so the planner can suggest them as hosts.</strong></p><p>Plan the early service days around nearby congregations. As convention weekend approaches, give traveling congregations priority on the dates they confirm they will be in Denver.</p><p>“First” sets which hosts the planner tries first. “Local only” limits suggestions to local hosts. You can change an individual congregation’s classification under Congregation availability &amp; hosting coverage.</p></div>
 <fieldset data-hp-editor><legend class="sr-only">Daily hosting plan</legend><div class="hp-grid"><label>Plan name<input data-setting="name" maxlength="140"></label><label>Default delegates per host congregation<input data-setting="hostCapacity" type="number" min="0" max="100000"></label><label>Default delegates per meeting point / day<input data-setting="meetingCapacity" type="number" min="0" max="100000"></label><label>Local radius from Convention Center · miles<input data-setting="localMiles" type="number" min="1" max="200" step="any"></label></div>
 <div data-open-proposal></div>
 <div class="decision-line" data-hp-location-review hidden>
   <button type="button" class="btn primary" data-action="make-all-official"></button>
   <button type="button" class="btn outline" data-return-all data-action="return-all-proposed" hidden></button>
   <span role="status"></span>
 </div>
 <div data-proposal></div><div data-hp-site-use></div><div data-rail-moves></div><div data-reserve-summary></div><div data-team-choices></div><p data-team-message role="status"></p>
 <details id="railSpots" class="hp-details"><summary>★ Selected light rail stations · Meeting spots and parking</summary>
 <p>Open the shared plan to edit it for the team. Use Change station to edit the meeting spot or add a parking address for the PDF. Stars mark stations. Check the walk to each gathering spot, step-free access, parking, group size, reservations and train service before approval. Stagger train departures. Distances from the center are straight-line miles.</p>
 <button class="btn outline" type="button" data-action="rail-overview">Show selected stations only</button>
 <button class="btn outline" type="button" data-action="print-rail">Selected rail stations / PDF</button>
 <button class="btn outline" type="button" data-action="print-rail-all">Selected + potential stations / PDF</button>
 <button class="btn outline" type="button" data-action="print-rail-alternatives">Potential stations only / PDF</button>
 <button class="btn outline" type="button" data-action="print-rail-network">RTD rail network / PDF</button>
 <a href="https://app.rtd-denver.com/en-US/facilities" target="_blank" rel="noopener">RTD stations</a> · <a href="https://denvergov.org/files/assets/public/v/1/parks-and-recreation/documents/rentals-amp-permits/2027_parkclosures.pdf" target="_blank" rel="noopener">Denver park closures</a>
 <div class="rail-cards" data-picks></div></details>
 <p class="intro-copy">The 75-minute label estimates the drive from the Colorado Convention Center (CCC) to the home hall without live traffic. Exactly 75 minutes is in the shorter band. <span data-route-stats></span> <button type="button" class="text-button" data-action="retry-routes">Retry missing routes</button></p>
 <div data-hp-summary class="hp-metrics"></div><div class="hp-collapsible-heading"><h3 id="expectedDelegatesTitle">Expected delegates by service day</h3><button type="button" class="btn outline" data-hp-days-toggle aria-controls="expectedDelegatesDetails" aria-expanded="true">Minimize</button></div><div class="hp-draft-bar"><p data-hp-save-note role="status" aria-live="polite"></p><button type="button" class="btn primary" data-action="save-shared">Save shared hosting plan</button></div><div id="expectedDelegatesDetails" role="region" aria-labelledby="expectedDelegatesTitle"><p class="intro-copy">Enter the total for the day, including delegates going out in SMPW. Under SMPW, enter how many will go and how many of those are from DTC. The remaining delegates need congregation hosts.</p><div class="hp-table" data-hp-days></div></div>
 <div class="hp-day-heading"><h3 data-hp-day-title></h3><label>Work on service date<select data-hp-day>${SERVICE_DATES.map(date=>'<option value="'+date+'">'+dateLabel(date)+(date>'2027-05-30'?' · after convention':'')+'</option>').join('')}</select></label></div>
 <div class="hp-actions"><button type="button" class="btn primary" data-action="suggest">Suggest hosts for this day</button><button type="button" class="btn outline" data-action="clear-day">Clear this day’s hosting slots</button></div><div data-hp-preview></div><div data-hp-slots></div><div data-hp-staff></div>
 <details class="hp-details"><summary>Add or change a hosting slot manually</summary><p class="intro-copy">Choose an available host and approved venue. In a proposal, you can also review a tentative station or a visiting host awaiting dates. To move a group, choose Edit in its row.</p><input type="hidden" data-manual="id"><div class="hp-grid"><label>Host congregation<select data-manual="congregationId"></select></label><label>Meeting for service<select data-manual="meetingPointId"></select></label><label>Delegate pickup area<select data-manual="hub"><option value="ccc">Convention Center / other Denver hotels</option><option value="dtc">DTC hotels / center</option></select></label><label>Delegates<input data-manual="delegates" type="number" min="1" max="100000" value="50"></label></div><button type="button" class="btn primary" data-action="manual-save">Add hosting slot</button><button type="button" class="btn outline" data-action="manual-cancel" hidden>Cancel edit</button><p data-hp-manual-note></p></details>
 <details class="hp-details" data-hp-availability><summary>Congregation availability &amp; hosting coverage</summary><p class="intro-copy">Every congregation stays in this directory, including those already assigned on the map. A missing hosting slot does not exclude a congregation from field ministry.</p><div class="hp-grid"><label>Search congregations<input data-hp-search type="search" placeholder="Congregation or home address"></label><label>Show<select data-hp-filter><option value="all">All congregations</option><option value="unplanned">Not yet scheduled</option><option value="available">Available on selected day</option><option value="visiting">Visiting / farther-away congregations</option><option value="unknown">Need address or classification</option></select></label></div><div data-hp-profile></div><div class="hp-table" data-hp-congregations></div></details>
 <details class="hp-details"><summary>Approved meeting locations &amp; daily capacities</summary><p class="intro-copy">Only locations marked Approved / Suitable can receive new assignments. Conditional, unsuitable and unreviewed locations are excluded. Review approval on the map. A shared meeting-point capacity prevents two host congregations or pickup areas from filling the same space twice.</p><div class="hp-table" data-hp-meetings></div></details></fieldset>
 <p class="hp-status" data-hp-status role="status" aria-live="polite"></p><div class="hp-actions"><button type="button" class="btn outline" data-action="save-copy" hidden>Save as new shared plan</button><button type="button" class="btn outline" data-action="save-device">Save device checkpoint</button><button type="button" class="btn outline" data-action="load-device">Load device checkpoint</button><button type="button" class="btn outline" data-action="excel">Full planning workbook</button><button type="button" class="btn outline" data-action="json">Export backup</button><button type="button" class="btn outline" data-action="import">Import backup</button></div><details class="hp-details"><summary>Paste a schedule from Excel</summary>
 <p>Create a separate proposal from the open plan’s daily totals, in groups of 50. Copy the four import columns without headings. Use days 1–7 in date order, meeting IDs or AH, DCC and R1–R6, then lead ID and optional partner ID. The two large venues allow five groups apiece. Only Wednesday and Thursday allow visiting hosts. Review the draft before saving.</p>
 <label>Schedule rows<textarea data-plan-rows rows="5" maxlength="160000" style="width:100%" placeholder="Day   Venue   Lead   Partner"></textarea></label>
 <button type="button" class="btn outline" data-action="paste-schedule">Open as new proposal</button><p data-paste-status role="status"></p></details><p data-hp-access class="intro-copy"></p><div data-hp-saved></div><div data-hp-confirm></div>`;
 root.insertAdjacentHTML('beforeend',`<dialog class="location-review-dialog" aria-labelledby="locationReviewTitle">
   <h3 id="locationReviewTitle"></h3><div data-review-details></div>
   <div class="hp-actions"><button type="button" class="btn outline" data-review-cancel autofocus>Cancel</button>
   <button type="button" class="btn primary" data-review-commit></button></div></dialog>`);
 const waiting='Waiting for current meeting approvals and congregation addresses.';
 const $=s=>root.querySelector(s),say=s=>{$('[data-hp-status]').textContent=s;};
 mountMeetingListToggle($('[data-hp-days-toggle]'),$('#expectedDelegatesDetails'),{storage,key:'denver2027.assignments.expected-delegates',expandedLabel:'Minimize',collapsedLabel:'Expand'});
 const textCount=n=>n===null?'Not entered':n;
 const locationOptions=()=>'<option value="">Choose an approved meeting point</option>'+report.approved.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+(plan.proposal?data.locations.filter(p=>railPick(plan,p.id)&&!isApprovedMeeting(p)&&p.busStatus!=='not-suitable').map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · tentative</option>').join(''):'');
 function controls(){
  $('[data-hp-editor]').disabled=busy;
  updateLocationReview($('[data-hp-location-review]'),plan);
  root.querySelectorAll('[data-action="location-decision"]').forEach(button=>{
    button.hidden=!canWrite;
    button.disabled=busy||!data.ready||(active&&(!fresh||!supported||!editingShared));
  });
  $('[data-action="save-shared"]').disabled=busy||Boolean(writing)||!canWrite||!fresh||!supported||!data.ready;
  $('[data-action="save-copy"]').hidden=!active;$('[data-action="save-copy"]').disabled=$('[data-action="save-shared"]').disabled;
  for(const action of ['save-device','load-device','json','import'])$('[data-action="'+action+'"]').disabled=busy;
  $('[data-action="excel"]').disabled=busy||!data.ready||!report;
  $('[data-action="save-shared"]').textContent=active?'Save shared changes now':'Save shared hosting plan';
  const deviceText=localMessage||(savedLocally?'Saved on this device.':'This browser automatically saves your draft as you type.');
  const sharedText=sharedError?'Team save needs attention. '+sharedError:writing?'Saving to the team…':active?(dirty?(canWrite && editingShared?'Team update pending.':'Personal changes are on this device.'):'Shared plan is up to date.'):resumeId?'Waiting to reopen your shared plan.':(canWrite?'Use Save shared hosting plan to share this draft.':'Sign in with edit access to share this draft.');
  const note=deviceText+' '+sharedText;
  if($('[data-hp-save-note]').textContent!==note)$('[data-hp-save-note]').textContent=note;
  $('[data-hp-access]').innerHTML=!canRead?'Sign in with Congregation Assignments access to load shared hosting plans.':!supported?'Your main login can save now. Other logins need the updated hosting-plan permissions. <a href="../access/#hostingSetup">Enable hosting plans for other logins</a>.':!fresh?'Connecting to current shared hosting plans…':canWrite?'Shared saves use Congregation Assignments edit access.':'Shared plans are view-only for your login. You can try changes and save a device draft.';
  $('[data-hp-saved]').querySelectorAll('button').forEach(b=>{b.disabled=busy||(b.dataset.action==='delete'&&(!canWrite||!fresh));});
 }
 function updateDayCoverage(row,day){
  const cell=key=>row.querySelector('[data-coverage="'+key+'"]');
  cell('total').innerHTML='<strong>'+textCount(day.forCongregations)+'</strong><small>'+(day.stillToAssign===null?'Awaiting valid counts':day.stillToAssign+' still to assign')+'</small>';
  for(const hub of ['ccc','dtc']){
   cell(hub).innerHTML=day.planned[hub]+' / '+textCount(day.demand[hub])+'<small>'+(day.shortfall[hub]===null?'Awaiting valid counts':day.shortfall[hub]+' still needed')+(day.excess[hub]?' · '+day.excess[hub]+' extra planned':'')+'</small>';
  }
  cell('notes').innerHTML=esc(day.issues.join(' '))+(day.rows.some(r=>!r.valid)?' Review flagged hosting slots.':'')+'<small>'+day.hosts+' host congregations'+(day.backups?' · '+day.backups+' volunteer-only backup':'')+'</small>';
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
 function staffCell(row){
  const s=row.staffing, count=s.leadCount===null?'Lead publisher count pending':s.leadCount+(s.estimated?' on lead roster (estimate)':' expected from lead');
  const team=s.helpers.map(h=>'<small class="'+(h.reserve?'hp-reserve':'')+'">'+(isVolunteer(h)?'<b>Volunteer-only</b> · ':'')+esc(withBand(h))+' · <b>'+serviceDay(row.date).weekday+'</b> · '+h.publishers+(h.reserve?' ministry backup':' supporting publishers')+(h.issue?' · '+esc(h.issue)+' <button class="text-button" type="button" data-action="profile" data-id="'+esc(h.id)+'">Review partner dates</button>':'')+'</small>').join('');
  return '<div class="hp-staff-cell"><strong>'+esc(plan.proposal?proposedPool(row)+' potential publishers · '+Math.max(0,100-proposedPool(row))+' short before backups':staffingSummary(s))+'</strong>'+(row.capacity?.flag?'<small><b>'+esc(capacityNote(row.capacity))+'</b></small>':'')+'<small>'+count+'</small>'+team+'</div>';
 }
 function decisionMarkup(row){
   return '<div class="decision-line"><strong class="decision-badge'+(row.official?' official':'')+'">'+assignmentStatus(plan,row)+'</strong> '+
     '<button type="button" class="text-button" data-action="location-decision" data-id="'+esc(row.id)+'" '+(!canWrite?'hidden':'')+'>'+
     (row.official?'Return to proposed':'Make official')+'</button></div>';
 }
 // Count dated groups once, even when several congregations share a stop.
 function proposedLocations(scope){
   const approved=new Set(data.locations.filter(isApprovedMeeting).map(p=>String(p.id)));
   const proposed=scope.slots.filter(slot=>assignmentStatus(scope,slot)==='Proposed');
   const eligible=proposed.filter(slot=>approved.has(slot.meetingPointId));
   return {eligible,skipped:proposed.length-eligible.length};
 }
 function pendingNotice(skipped){
   return skipped?skipped+(skipped===1?' location still needs':' locations still need')+' approval or a map pin.':'';
 }
 function updateLocationReview(container,scope){
   container.hidden=!canWrite||!scope?.slots?.length||!data.ready;
   if(container.hidden)return;
   const {eligible,skipped}=proposedLocations(scope),count=eligible.length;
   const official=scope.slots.filter(s=>s.official).length;
   container.hidden=!count&&!skipped&&!official;
   const button=container.querySelector('button');
   button.hidden=!count;
   const locked=busy||Boolean(active&&(!fresh||!supported||!editingShared));
   button.disabled=!count||locked;
   const undo=container.querySelector('[data-return-all]');
   undo.hidden=!official;
   undo.disabled=!official||locked;
   undo.textContent='Return all official locations to proposed ('+official+')';
   button.textContent=skipped?'Make '+count+' eligible '+(count===1?'location':'locations')+' official':'Make all proposed locations official ('+count+')';
   container.querySelector('span').textContent=pendingNotice(skipped);
 }
 function decisionTarget(view,choice){
   if(!canWrite||busy||!data.ready||active&&(!fresh||!supported||!editingShared))
     throw Error('Open the plan with current Congregation Assignments edit access.');
   if(sharedError)throw Error('Resolve the shared save warning in Daily hosting before confirming a location.');
   const previewError='This is a preview. In Daily hosting, open this shared plan to edit it first.';
   if(!view)throw Error(previewError);
   const named=!['auto','current','map',''].includes(choice);
   const same=JSON.stringify(view)===JSON.stringify(plan);
   let target=null;
   if(!same||named&&choice!==active?.id){
     if(!canRead||!fresh||!supported||dirty||writing||pendingLoad||(!named&&!(choice==='auto'&&!plan.slots.length)))
       throw Error(previewError);
     const matches=records.filter(r=>(named?r.id===choice:r.plan.proposal)&&JSON.stringify(view)===JSON.stringify(r.plan));
     if(matches.length!==1||matches[0].id===active?.id)throw Error(previewError);
     target=matches[0];
     // Never overwrite an unsynced edit saved on this device for the target.
     let saved;
     try{saved=drafts.read(target.id);}catch{throw Error(previewError);}
     if(saved?.dirty&&JSON.stringify(saved.plan)!==JSON.stringify(target.plan))throw Error(previewError);
   }
   return target;
 }
 function reviewLocation(id,view=plan,choice='current'){
   const target=decisionTarget(view,choice),scope=target?.plan||plan;
   const row=(target?hostingReport(scope,data):report).rows.find(r=>r.id===id);
   if(!row)throw Error('Reopen the dated group and try again.');
   const official=!row.official;
   const next=structuredClone(scope);
   setLocationDecision(next,id,official,data.locations);
   const destination=[row.point?.name||row.meetingPointId,railPick(scope,row.meetingPointId)?.place].filter(Boolean).join(' · ');
   const members=slotMembers(row).map(cid=>volunteerName(data.congregations.find(c=>c.id===cid),cid)).join(', ');
   return confirmDecisions(target,next,[
     official?'Make this meeting location official?':'Return this location to Proposed?',
     dateLabel(row.date)+' · '+destination,members,
     row.issues.length?'Review separately — '+row.issues.join(' '):''],
     official?'Location marked official.':'Location returned to proposed.');
 }
 function reviewProposedLocations(view=plan,choice='current',revert=false,notify=say){
   const target=decisionTarget(view,choice),scope=target?.plan||plan;
   const {eligible,skipped}=revert?{eligible:scope.slots.filter(s=>s.official),skipped:0}:proposedLocations(scope);
   const count=eligible.length;
   if(revert&&!count)throw Error('There are no official locations in this plan.');
   if(!count)throw Error(pendingNotice(skipped)||'There are no proposed locations in this plan.');
   const rows=(target?hostingReport(scope,data):report).rows;
   const flagged=revert?0:rows.filter(r=>assignmentStatus(scope,r)==='Proposed'&&isApprovedMeeting(r.point)&&r.issues.length).length;
   const noun=count===1?'location':'locations';
   const dialog=$('.location-review-dialog'),commit=$('[data-review-commit]');
   const before=JSON.stringify(view),ref=JSON.stringify(active),token=generation;
   $('#locationReviewTitle').textContent=revert?'Return '+count+' official '+noun+' to proposed?':'Make '+count+' proposed '+noun+' official?';
   $('[data-review-details]').innerHTML=[scope.name,
     'This applies to all service dates, including groups hidden by filters. Dates, teams and meeting points will stay the same.',
     skipped?skipped+' will stay proposed pending approval or a map pin.':'',
     flagged?'Other planning warnings will remain for '+flagged+(flagged===1?' group.':' groups.'):'',
     saveDestination(target)].filter(Boolean).map(s=>'<p>'+esc(s)+'</p>').join('');
   commit.textContent=revert?'Return '+count+' to proposed':'Make '+count+' official';
   $('[data-review-cancel]').onclick=()=>dialog.close();
   dialog.onclose=()=>{if(!dialog.open)commit.onclick=null;};
   commit.onclick=()=>{
     if(!dialog.open)return;
     dialog.close();
     try{
       const current=decisionTarget(view,choice);
       if(token!==generation||ref!==JSON.stringify(active)||current?.id!==target?.id||current?.revision!==target?.revision||
          before!==JSON.stringify(current?.plan||plan)||(!revert&&proposedLocations(scope).eligible.length!==count))
         throw Error('The plan or approvals changed. Review the locations again.');
       const next=structuredClone(scope);
       for(const slot of eligible)setLocationDecision(next,slot.id,!revert,data.locations);
       const result=count+' '+noun+(revert?' returned to proposed.':' marked official.')+(skipped?' '+skipped+' left proposed.':'');
       notify(applyDecisions(current,next,result));
     }catch(error){notify(error.message,true);}
   };
   dialog.showModal();
 }
 function saveDestination(target){
   return target?'This opens the selected shared schedule in Daily hosting and saves this change.':active?'This change will autosave to the shared schedule.':'This changes the device draft. Save the shared plan for others to see it.';
 }
 function confirmDecisions(target,next,details,result){
   const prompt=[...details,'Plan · '+next.name,saveDestination(target)];
   if(!clock.confirm(prompt.filter(Boolean).join('\n\n')))return '';
   return applyDecisions(target,next,result);
 }
 function applyDecisions(target,next,result){
   if(target)openPlan(next,{id:target.id,revision:target.revision});
   else plan=cleanHostingPlan(next);
   markEdited();render();onRosterChange(true);
   const message=result+
     (active?' Check the shared save status.':' Save the shared plan to share this change.');
   say(message);return message;
 }
 function slotTable(rows,suggestion=false){return '<div class="hp-table"><table><thead><tr><th>Congregation</th><th>Meeting for service</th><th>Pickup area</th><th>Delegate count</th><th>Notes</th><th>Actions</th></tr></thead><tbody>'+rows.map(r=>{
  const c=data.congregations.find(c=>c.id===r.congregationId),p=data.locations.find(p=>String(p.id)===r.meetingPointId),spot=railPick(plan,r.meetingPointId),prof=report.profiles.get(r.congregationId);return `<tr class="${r.issues?.length?'hp-warning':''}"><th>${(isVolunteer(c)?'<b>Volunteer-only</b> · ':'')+esc(withBand(c)||r.congregationId)} · ${serviceDay(r.date||selectedDay).weekday}${suggestion?'':'<small><button type="button" class="text-button" data-action="staff" data-id="'+esc(r.id)+'">Add congregation or backup</button></small>'}</th><td>${esc(p?.name||r.meetingPointId)}<small>${spot?esc(spot.place)+' · ':''}${esc(spot?.address||p?.address||'Location missing')}</small>${suggestion?'':decisionMarkup(r)}</td><td>${r.hub==='dtc'?'DTC hotels / center':'Convention Center / Denver'}</td><td>${r.delegates}</td><td>${r.staffing?staffCell(r):''}${esc(r.reason||r.issues?.join(' ')||'Planned')}${prof?.assumed?(prof.kind==='local'?'<small>Local availability assumed — confirm dates.</small>':'<small>Confirm host dates before counting.</small>'):''}${suggestion?'':'<button type="button" class="text-button" data-action="profile" data-id="'+esc(r.congregationId)+'">Review dates</button>'}</td><td>${p?'<button type="button" class="text-button" data-action="map" data-id="'+esc(p.id)+'">Show on map</button>':''}${suggestion?'':`<button type="button" class="text-button" data-action="edit-slot" data-id="${esc(r.id)}">Edit</button><button type="button" class="text-button" data-action="remove-slot" data-id="${esc(r.id)}">Remove</button>`}</td></tr>`;
 }).join('')+'</tbody></table></div>';}
 let cardsMarkup='',movesMarkup='',teamMarkup='', reserveMarkup='', includeReserves=false;
 function renderDay(redrawStaff=true){
  const moves=$('[data-rail-moves]'),nextMoves=railMoves(report,data);
  if(moves&&movesMarkup!==nextMoves){moves.innerHTML=nextMoves;movesMarkup=nextMoves;}
  const review=$('[data-team-choices]');
  const nextReserve=reserveSummary(report,data);
  if(nextReserve!==reserveMarkup){
   $('[data-reserve-summary]').innerHTML=nextReserve;
   reserveMarkup=nextReserve;
  }
  const nextMarkup=pairingPanel(teamOptions(report,data,includeReserves));
  if(nextMarkup!==teamMarkup){
   const expanded=review.querySelector('details')?.open;
   teamMarkup=nextMarkup;
   review.innerHTML=nextMarkup;
   if(expanded && review.firstElementChild)review.firstElementChild.open=true;
   $('[data-team-message]').textContent='';
  }
  $('[data-proposal]').innerHTML=scheduleSummary(report,dateLabel);
  $('[data-hp-site-use]').innerHTML=report.rows.length && data.ready?'<p><b>Meeting locations · '+esc(report.use.summary)+'</b> <button type="button" class="text-button" data-action="print-use">Review dates / PDF</button></p>':'';
  onRosterChange();
  $('[data-hp-day]').value=selectedDay;$('[data-hp-day-title]').textContent='Hosting plan · '+dateLabel(selectedDay)+(timing(selectedDay)?' · '+timing(selectedDay):'');
  const day=report.days.find(day=>day.date===selectedDay),rows=day.rows;
  $('[data-hp-slots]').innerHTML=rows.length?slotTable(rows):day.forCongregations===0 && !day.issues.length?'<p class="hp-empty">No congregation hosting slots are needed for this day.</p>':'<p class="hp-empty">No hosting slots for this day yet. Enter demand, then review suggestions or add a host manually.</p>';
  if(redrawStaff){
   const row=rows.find(row=>row.id===staffingId);
   if(!row)staffingId='';
   $('[data-hp-staff]').innerHTML=staffingPanel(row,plan,data,report.profiles,esc);
  }
  $('[data-hp-preview]').innerHTML=preview?'<div class="hp-preview"><h4>Suggested additions — review before adding</h4><p>'+preview.slots.length+' host congregations · Remaining unmet demand: '+preview.remaining.ccc+' Denver, '+preview.remaining.dtc+' DTC.</p>'+slotTable(preview.slots,true)+(preview.slots.length?'<button type="button" class="btn primary" data-action="accept">Add these suggestions to the day</button>':preview.remaining.ccc+preview.remaining.dtc===0?'<p>All congregation hosting needs for this day are covered.</p>':'<p>More availability or capacity is needed. Review the congregation dates and approved meeting-point capacities.</p>')+' <button type="button" class="btn outline" data-action="dismiss">Dismiss suggestions</button></div>':'';
 }
 function renderAvailability(){
  if(!report)return;const q=$('[data-hp-search]').value.trim().toLowerCase(),filter=$('[data-hp-filter]').value,unplanned=new Set(data.congregations.filter(c=>!report.listedDates.has(c.id)).map(c=>c.id));
  const congregations=data.congregations.filter(c=>{const p=report.profiles.get(c.id);return (!q||(c.name+' '+(c.home?.address||'')).toLowerCase().includes(q))&&(filter==='all'||filter==='unplanned'&&unplanned.has(c.id)||filter==='available'&&p.available.includes(selectedDay)||filter==='visiting'&&p.kind==='visiting'||filter==='unknown'&&p.kind==='unknown');});
  $('[data-hp-congregations]').innerHTML='<p>'+congregations.length+' congregations shown</p><table><thead><tr><th>Congregation</th><th>Host type / distance from Convention Center</th><th>Available dates</th><th>Hosting or support dates</th><th>Actions</th></tr></thead><tbody>'+congregations.map(c=>{const p=report.profiles.get(c.id),dates=hostingDates(report,c.id,dateLabel);return `<tr><th>${(isVolunteer(c)?'<b>Volunteer-only</b> · ':'')+esc(withBand(c))}<small>${esc(c.home?.address||'Address needed')}</small></th><td>${p.kind==='unknown'?'Needs address or classification':p.kind==='local'?'Local':'Visiting / farther away'}<small>${p.fromCenter===null?'Distance unknown':p.fromCenter.toFixed(1)+' straight-line miles'}</small></td><td>${p.available.map(dateLabel).join(', ')||'Enter available dates'}<small>${p.assumed?(p.kind==='local'?'Assumed — confirm':'Availability not entered'):'Dates entered'}</small></td><td>${dates.join(', ')||'Not yet scheduled'}</td><td><button type="button" class="text-button" data-action="profile" data-id="${esc(c.id)}">Edit availability</button><button type="button" class="text-button" data-action="congregation" data-id="${esc(c.id)}">Address / map</button></td></tr>`;}).join('')+'</tbody></table>';
 }
 function renderProfile(){
  const c=data.congregations.find(c=>c.id===profileId);if(!c){$('[data-hp-profile]').replaceChildren();return;}const p=report.profiles.get(c.id);
  $('[data-hp-profile]').innerHTML=`<div class="hp-profile"><h4>${esc(c.name)}</h4><div class="hp-grid"><label>Local or visiting congregation<select data-profile="kind"><option value="auto" ${p.setting==='auto'?'selected':''}>Classify by home distance</option><option value="local" ${p.setting==='local'?'selected':''}>Local congregation</option><option value="visiting" ${p.setting==='visiting'?'selected':''}>Visiting congregation / staying in Denver</option></select></label><label>Delegates this congregation can host per day<input data-profile="capacity" type="number" min="0" max="100000" placeholder="Default: ${plan.hostCapacity}" value="${p.capacity}"></label></div><p>Dates available to host in Denver:</p><div class="hp-dates">${SERVICE_DATES.map(date=>`<label><input data-profile-date="${date}" type="checkbox" ${p.available.includes(date)?'checked':''}>${dateLabel(date)}</label>`).join('')}</div><div class="hp-actions"><button type="button" class="btn outline" data-action="all-dates">Available all service dates</button><button type="button" class="btn outline" data-action="no-dates">Clear availability</button><button type="button" class="btn outline" data-action="confirm-dates">Confirm displayed dates</button></div><label>Availability / hosting notes<textarea data-profile="notes" maxlength="500" rows="2">${esc(p.notes)}</textarea></label><p class="intro-copy">${p.assumed?'Displayed local dates are assumptions until confirmed. Visiting congregations need their dates entered.':'These dates were entered by the planner.'}</p><button type="button" class="text-button" data-action="close-profile">Close availability editor</button></div>`;
 }
 function renderMeetings(){const center=id=>data.centers.find(p=>p.id===id);$('[data-hp-meetings]').innerHTML=report.approved.length?'<table><thead><tr><th>Approved meeting point</th><th>Address</th><th>Daily delegate capacity</th><th>Map</th></tr></thead><tbody>'+report.approved.map(p=>`<tr><th>${esc(p.name)}</th><td>${esc(p.address||'')}</td><td><input type="number" min="0" max="100000" aria-label="Daily capacity ${esc(p.name)}" data-meeting-limit="${esc(p.id)}" value="${meetingCapacity(plan,String(p.id))}"></td><td><button type="button" class="text-button" data-action="map" data-id="${esc(p.id)}">Show on map</button></td></tr>`).join('')+'</tbody></table>':'<p>No approved meeting points are available. Review suitability on the map first.</p>';}
 function render(){
  try{report=hostingReport(plan,data);}catch(error){say(error.message);controls();return;}
  $('[data-hp-radius]').textContent=plan.localMiles;
  for(const field of ['name','localMiles','hostCapacity','meetingCapacity'])$('[data-setting="'+field+'"]').value=plan[field];
  $('[data-hp-summary]').innerHTML=`<div><strong>${report.totalCongregations}</strong>congregations involved</div><div><strong>${report.hostedCount}</strong>eligible to host or help in scheduled groups</div><div><strong>${report.unplanned.length}</strong>pending or not yet scheduled</div><div><strong>${report.approved.length}</strong>approved meeting points</div>`;
  const legacy=(data.assignments||[]).filter(a=>!isApprovedMeeting(data.locations.find(p=>String(p.id)===String(a.meetingPointId))));
  let warning=root.querySelector('[data-hp-legacy]');if(!warning){warning=root.ownerDocument.createElement('p');warning.dataset.hpLegacy='';warning.className='hp-approval-warning';$('[data-hp-summary]').after(warning);}warning.hidden=!legacy.length;warning.textContent=legacy.length+' existing map assignment'+(legacy.length===1?' points':'s point')+' to locations that are not approved. Review these meeting points below. Daily hosting suggestions use approved locations only.';
  onPicks(picks(plan));
  const cards=railCards(plan,data);
  if(cards!==cardsMarkup){$('[data-picks]').innerHTML=cards;cardsMarkup=cards;}
  $('[data-route-stats]').textContent=data.congregations.filter(c=>c.centerDrive?.includes('min')).length+' of '+data.congregations.length+' routed.';
  renderDays();renderDay();renderAvailability();renderProfile();renderMeetings();
  const oldCong=$('[data-manual="congregationId"]').value,oldPoint=$('[data-manual="meetingPointId"]').value;
  $('[data-manual="congregationId"]').innerHTML='<option value="">Choose a congregation</option>'+data.congregations.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');$('[data-manual="congregationId"]').value=oldCong;
  $('[data-manual="meetingPointId"]').innerHTML=locationOptions();$('[data-manual="meetingPointId"]').value=oldPoint;
  controls();
 }
 function refreshNumbers(){
  report=hostingReport(plan,data);preview=null;$('[data-hp-radius]').textContent=plan.localMiles;
  const metricValues=[report.totalCongregations,report.hostedCount,report.unplanned.length,report.approved.length];$('[data-hp-summary]').querySelectorAll('strong').forEach((node,i)=>node.textContent=metricValues[i]);
  for(const day of report.days){const row=$('[data-hp-days] tr[data-date="'+day.date+'"]');if(row)updateDayCoverage(row,day);}
  renderDay();
  // Update derived values without removing the next field while a blur/change fires.
  for(const input of root.querySelectorAll('[data-meeting-limit]'))input.value=meetingCapacity(plan,input.dataset.meetingLimit);
  const profile=report.profiles.get(profileId);if(profile){const capacity=$('[data-profile="capacity"]');if(capacity)capacity.value=profile.capacity;root.querySelectorAll('[data-profile-date]').forEach(input=>input.checked=profile.available.includes(input.dataset.profileDate));}
  const body=$('[data-hp-congregations] tbody');if(body){for(const row of body.rows){const c=data.congregations.find(c=>c.id===row.querySelector('[data-action="profile"]')?.dataset.id);if(!c)continue;const p=report.profiles.get(c.id);row.cells[1].innerHTML=(p.kind==='unknown'?'Needs address or classification':p.kind==='local'?'Local':'Visiting / farther away')+'<small>'+(p.fromCenter===null?'Distance unknown':p.fromCenter.toFixed(1)+' straight-line miles')+'</small>';row.cells[2].innerHTML=(p.available.map(dateLabel).join(', ')||'Enter available dates')+'<small>'+(p.assumed?(p.kind==='local'?'Assumed — confirm':'Availability not entered'):'Dates entered')+'</small>';row.cells[3].textContent=hostingDates(report,c.id,dateLabel).join(', ')||'Not yet scheduled';}}
  controls();
 }
 function remember(){
  try{drafts.write(plan,active,dirty,editingShared,writing?.snapshot);savedLocally=true;localMessage='';}
  catch{savedLocally=false;localMessage='This browser could not save your draft. Export a backup before leaving.';}
 }
 function stopSync(){clock.clearTimeout(timer);timer=null;writing=null;sharedError='';}
 function canSync(){return active && editingShared && dirty && canWrite && fresh && supported && data.ready && !busy && !writing;}
 function schedule(restart=false){
  if(restart){clock.clearTimeout(timer);timer=null;}
  if(!canSync()||sharedError||timer!==null)return;
  timer=clock.setTimeout(()=>{timer=null;void syncShared();},autosaveDelay);
 }
 async function syncShared(){
  clock.clearTimeout(timer);timer=null;
  if(!canSync()||sharedError)return;
  const ref={...active},snapshot=plan,job={snapshot};writing=job;remember();controls();
  try{
   const saved=await saveShared(snapshot,ref);
   if(writing!==job)return;
   active=saved;dirty=plan!==snapshot;job.snapshot=null;remember();
  }catch(error){if(writing===job)sharedError=error.message||'Try Save shared changes now.';}
  finally{if(writing===job){writing=null;controls();schedule();}}
 }
 function markEdited(){editedHere=true;resumeId='';dirty=true;preview=null;remember();schedule(true);}
 function change(editPlan,keepFields=false){
  const next=structuredClone(plan);editPlan(next);plan=keepLocationDecisions(plan,cleanHostingPlan(next));markEdited();
  if(keepFields)refreshNumbers();else render();
 }
 function editProfile(next){let p=next.profiles.find(p=>p.id===profileId);if(!p){p={id:profileId,kind:'auto',dates:null,capacity:null,notes:''};next.profiles.push(p);}return p;}
 const isEditableField=el=>el.dataset.setting||el.dataset.dayField||el.dataset.profile||el.dataset.meetingLimit;
 function applyField(el){
  if(el.validity?.badInput)throw Error('Enter a valid number.');
  const next=structuredClone(plan),key=el.dataset.dayField;
  if(key){
   const day=next.days.find(d=>d.date===el.closest('[data-date]').dataset.date);
   day[key]=el.value==='' && ['dtc','smpw','smpwDtc'].includes(key)?0:el.value;
  }else if(el.dataset.setting)next[el.dataset.setting]=el.value;
  else if(el.dataset.profile)editProfile(next)[el.dataset.profile]=el.value;
  else if(el.dataset.meetingLimit){
   const prior=next.meetingLimits.find(x=>x.id===el.dataset.meetingLimit);
   next.meetingLimits=next.meetingLimits.filter(x=>x.id!==el.dataset.meetingLimit);
   next.meetingLimits.push({...prior,id:el.dataset.meetingLimit,capacity:el.value});
  }
  const updated=cleanHostingPlan(next);
  if(JSON.stringify(updated)===JSON.stringify(plan))return false;
  plan=updated;markEdited();return true;
 }
 function supportSelection(){
  const choice=$('[data-support-choice]');if(!choice)return;
  const c=data.congregations.find(c=>c.id===choice.value);
  const confirmDate=$('[data-support-date]'),needsDate=c && !report.profiles.get(c.id).available.includes(selectedDay);
  confirmDate.closest('label').hidden=!needsDate;
  const count=$('[data-support-count]').valueAsNumber;
  const pending=canPairPending(report,report.rows.find(r=>r.id===staffingId),c)&&!$('[data-support-count]').value;
  $('[data-action="pending-support"]').hidden=!pending;
  $('[data-action="add-support"]').disabled=!data.ready || !c || !Number.isInteger(count) || count<1 || count>100000 || (needsDate && !confirmDate.checked);
  $('[data-support-note]').textContent=c?.planningRole==='volunteer-only'?'These volunteers count toward the field ministry target only.':pending?'Pair now without confirming the date or adding to the publisher count.':'';
 }
 root.addEventListener('input',event=>{
  const el=event.target;
  if(el.matches('[data-pick="place"],[data-pick="address"],[data-pick="parking"]')){
   const form=el.closest('[data-stop]');
   if(el.dataset.pick!=='parking')form.querySelector('[data-pick="meetingPin"]').value='';
   form.querySelector('[data-pick="parkingPin"]').value='';
   form.querySelector('[role="status"]').textContent='Use Place map pins to locate custom spots for the PDF.';
   return;
  }
  if(el.matches('[data-support-count]')){supportSelection();return;}
  if(busy||!el.matches('[data-lead-count],[data-staff-count]'))return;
  const isLead=el.hasAttribute('data-lead-count');
  if(!el.validity.valid||(!isLead && el.value==='')){
   $('[data-staff-summary]').textContent='Enter a whole number from 0 to 100,000. The previous count is still saved.';return;
  }
  const updated=structuredClone(plan),slot=updated.slots.find(s=>s.id===staffingId);
  if(!slot)return;
  if(isLead)slot.leadPublishers=el.value===''?null:el.valueAsNumber;
  else {const helper=slot.support.find(h=>h.id===el.dataset.staffCount);helper.publishers=el.valueAsNumber;delete helper.pending;}
  plan=cleanHostingPlan(updated);markEdited();report=hostingReport(plan,data);renderDay(false);
  $('[data-staff-summary]').textContent=staffingSummary(report.rows.find(r=>r.id===staffingId).staffing);controls();
 });
 root.addEventListener('input',event=>{
  const el=event.target;if(busy||el.tagName==='SELECT'||!isEditableField(el))return;
  try{
   if(!applyField(el))return;
   if(el.dataset.dayField){
    report=hostingReport(plan,data);const row=el.closest('[data-date]');
    updateDayCoverage(row,report.days.find(d=>d.date===row.dataset.date));renderDay();
   }
   if(el.dataset.setting==='localMiles')$('[data-hp-radius]').textContent=plan.localMiles;
   controls();
  }catch(error){$('[data-hp-save-note]').textContent=error.message+' The last valid entry is kept.';}
 });
 root.addEventListener('change',event=>{const el=event.target;if(busy)return;try{
  if(el.dataset.railMove){
   const count=[...root.querySelectorAll('[data-rail-move]')].filter(s=>s.value).length;
   $('[data-move-count]').textContent=count+' selected · Apply to update this plan.';
   return;
  }
  if(el.dataset.pick==='id'){
    const form=el.closest('[data-stop]'),existing=picks(plan).find(s=>s.id===el.value);
    const point=data.locations.find(p=>p.id===el.value),link=form.querySelector('[data-station-preview]');
    if(link&&point)link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.lat+','+point.lng);
    form.querySelector('p').textContent=existing?'':'Enter a gathering spot and address for the new station before updating.';
    for(const input of form.querySelectorAll('input[data-pick]'))input.value=existing?.[input.dataset.pick]||'';
    return;
  }
  if(el.matches('[data-support-choice],[data-support-date]')){
   if(el.matches('[data-support-choice]'))$('[data-support-date]').checked=false;
   supportSelection();
  }else if(isEditableField(el)){applyField(el);if(el.tagName==='SELECT')render();else refreshNumbers();}
  else if(el.matches('[data-hp-day]')){selectedDay=el.value;preview=null;resetManual();renderDays();renderDay();renderAvailability();}
  else if(el.matches('[data-hp-filter]'))renderAvailability();
  else if(el.dataset.profileDate)change(p=>{const profile=editProfile(p);profile.dates=profile.dates??[...report.profiles.get(profileId).available];profile.dates=el.checked?[...new Set([...profile.dates,el.dataset.profileDate])]:profile.dates.filter(d=>d!==el.dataset.profileDate);});
 }catch(error){render();say(error.message+' The previous value was kept.');}});
 $('[data-hp-search]').addEventListener('input',renderAvailability);
 function resetManual(){for(const field of ['id','congregationId','meetingPointId'])$('[data-manual="'+field+'"]').value='';$('[data-manual="delegates"]').value=plan.hostCapacity;$('[data-action="manual-save"]').textContent='Add hosting slot';$('[data-action="manual-cancel"]').hidden=true;$('[data-hp-manual-note]').textContent='';}
 function openPlan(value,reference=null,pending=false){
  includeReserves=false;cardsMarkup=movesMarkup=null;
  stopSync();staffingId='';plan=cleanHostingPlan(value);active=reference;editingShared=Boolean(reference && canWrite);dirty=pending;resumeId='';profileId='';preview=null;pendingLoad=null;resetManual();render();
 }
 function load(value,reference=null){
  const switching=reference && reference.id!==active?.id;
  openPlan(value,reference);onRosterChange(true);
  if(switching && canRead && fresh){resumeId=reference.id;reconcileShared();}
  remember();controls();say('Hosting plan loaded.');
 }
 function restoreDevice(){
  savedLocally=false;localMessage='';resumeId='';editedHere=false;
  try{
   const saved=drafts.read();openPlan(saved?.plan||defaultHostingPlan());
   savedLocally=Boolean(saved);resumeId=drafts.lastShared();
  }catch{openPlan(defaultHostingPlan());localMessage='The device draft could not be opened. A saved checkpoint or backup can be loaded below.';}
  controls();
 }
 function reconcileShared(){
  if(!canRead||!fresh||busy||writing)return;
  const id=resumeId||active?.id;if(!id)return;
  const record=records.find(r=>r.id===id);
  if(!record){if(active){openPlan(defaultHostingPlan());resumeId=id;}if(resumeId)localMessage='The previously opened shared plan is unavailable.';return;}
  if(resumeId){
   let saved;try{saved=drafts.read(id);}catch{localMessage='The device copy could not be read.';}
   const pending=saved?.dirty && Number.isInteger(saved.revision) && JSON.stringify(saved.plan)!==JSON.stringify(record.plan);
   const acknowledged=saved?.sent && saved.revision+1===record.revision && JSON.stringify(saved.sent)===JSON.stringify(record.plan);
   openPlan(pending?saved.plan:record.plan,{id,revision:pending && !acknowledged?saved.revision:record.revision},Boolean(pending));
   if(pending && saved.editing===false)editingShared=false;
   remember();
  }
  if(record.revision>active.revision){
   if(dirty && JSON.stringify(record.plan)!==JSON.stringify(plan)){
    sharedError='Another editor updated this plan. Load the latest shared plan or save your edits as a new shared plan.';
   }else{openPlan(record.plan,{id,revision:record.revision});remember();}
  }
  schedule();
 }
 function savedList(){
  $('[data-open-proposal]').innerHTML=canRead?records.filter(r=>r.plan.proposal).map(r=>'<button type="button" class="btn outline" data-action="load-shared" data-id="'+esc(r.id)+'">'+(canWrite?'Open proposal to edit':'View proposal')+' · '+esc(r.plan.name)+'</button>').join(''):'';
  $('[data-hp-saved]').innerHTML=canRead?records.map(r=>`<div class="hp-saved-row"><span><strong>${esc(r.plan.name)}</strong><small>${r.plan.slots.length} hosting slots</small></span><button type="button" class="btn outline" data-action="load-shared" data-id="${esc(r.id)}">${canWrite?'Open to edit':'View plan'}</button>${canWrite?'<button type="button" class="text-button" data-action="delete" data-id="'+esc(r.id)+'">Delete</button>':''}</div>`).join(''):'';controls();
 }
 function confirmAction(label,action,id=''){deleteId=id;$('[data-hp-confirm]').innerHTML='<div class="hp-warning hp-confirm"><p>'+esc(label)+'</p><button class="btn primary" type="button" data-action="'+action+'">Confirm</button> <button class="btn outline" type="button" data-action="cancel-confirm">Cancel</button></div>';}
 let pendingLoad=null;
 root.addEventListener('click',async event=>{const el=event.target.closest('button[data-action]');if(!el||el.disabled||busy)return;const action=el.dataset.action;try{
  if(action==='make-all-official'){reviewProposedLocations();return;}
  if(action==='return-all-proposed'){reviewProposedLocations(plan,'current',true);return;}
  if(action==='location-decision'){reviewLocation(el.dataset.id);return;}
  if(action==='day'){selectedDay=el.dataset.date;preview=null;resetManual();renderDays();renderDay();renderAvailability();return;}
  if(action==='move-stations'){
   const items=[...root.querySelectorAll('[data-rail-move]')].filter(s=>s.value).map(s=>({id:s.dataset.railMove,from:s.dataset.from,to:s.value}));
   try{
    change(next=>moveMeetings(next,data,items));resetManual();
    say(items.length+' rail meetings moved to halls. Dates and teams stayed together.');
   }catch(error){$('[data-move-count]').textContent=error.message;}
   return;
  }
  if(action==='return-reserves'){
   let removed=0;
   includeReserves=false;
   change(next=>{removed=returnToReserve(next,data);});
   $('[data-team-message]').textContent=removed+' volunteer-only assignments returned to reserve. All invited teams were kept.';
   return;
  }
  if(action==='toggle-reserve-options'){
   includeReserves=!includeReserves;renderDay();
   $('[data-action="toggle-reserve-options"]')?.focus();return;
  }
  if(action==='add-small-teams'){
   const message=$('[data-team-message]');
   if(!data.ready||!plan.proposal){message.textContent=waiting;return;}
   const selected=[...root.querySelectorAll('[data-team-id]')]
    .filter(el=>el.tagName==='SELECT'?el.value:el.checked)
    .map(el=>({id:el.dataset.teamId,slotId:el.value,publishers:Number(el.dataset.publishers)}));
   const {choices}=teamOptions(hostingReport(plan,data),data,includeReserves);
   try{
    change(next=>addTeamChoices(next,choices,selected));
    message.textContent=selected.length+' pairings added. Confirm dates and turnout with each congregation.';
    $('[data-team-choices] summary')?.focus();
   }catch(error){message.textContent=error.message;}
   return;
  }
  if(action==='team-edit'){
   const slot=plan.slots.find(s=>s.id===el.dataset.id);
   if(!slot)return;
   selectedDay=slot.date;staffingId=slot.id;preview=null;resetManual();
   renderDays();renderDay();renderAvailability();$('[data-hp-staff] h4')?.focus();return;
  }
  if(action==='staff'){
   staffingId=el.dataset.id;renderDay();$('[data-hp-staff] h4')?.focus();return;
  }
  if(action==='close-staff'){
   const id=staffingId;staffingId='';renderDay();$('[data-action="staff"][data-id="'+id+'"]')?.focus();return;
  }
  if(action==='remove-support'){
   change(p=>{const s=p.slots.find(s=>s.id===staffingId);s.support=s.support.filter(h=>h.id!==el.dataset.id);});return;
  }
  if(action==='pending-support'){
   if(!data.ready)throw Error(waiting);
   const id=$('[data-support-choice]').value,c=data.congregations.find(c=>c.id===id);
   change(next=>pairPending(next,report,staffingId,c));
   $('[data-support-note]').textContent=c.name+' paired. Confirm availability and turnout before counting publishers.';return;
  }
  if(action==='add-support'){
   if(!data.ready)throw Error('Wait for current congregation data.');
   const row=report.rows.find(r=>r.id===staffingId),id=$('[data-support-choice]').value,c=data.congregations.find(c=>c.id===id),profile=report.profiles.get(id);
   const issue=supportRestriction(plan,row,c,profile);
   if(issue||slotMembers(row).includes(id))throw Error(issue||'This congregation is already in the group.');
   const publishers=$('[data-support-count]').valueAsNumber;
   if(!Number.isInteger(publishers)||publishers<1||publishers>100000)throw Error('Enter the number of publishers coming to help.');
   const needsDate=!profile.available.includes(row.date);
   if(needsDate&&!$('[data-support-date]').checked)throw Error('Confirm this congregation is available on the selected date.');
   change(p=>{
    if(needsDate){
     let entry=p.profiles.find(p=>p.id===id);
     if(!entry){entry={id,kind:'auto',dates:[],capacity:null,notes:''};p.profiles.push(entry);}
     entry.dates=[...profile.available,row.date];
    }
    const slot=p.slots.find(s=>s.id===row.id);(slot.support??=[]).push({id,publishers});
   });
   $('[data-support-note]').textContent=c.name+' added to this group.';return;
  }
  if(action==='suggest'){if(!data.ready)throw Error('Wait for current congregation and location data.');preview=suggestHosting(plan,data,selectedDay);renderDay();say('Review the suggested hosts and meeting points. Nothing is added until you accept.');return;}
  if(action==='accept'){if(!data.ready)throw Error('Current location data is required.');if(!preview)return;change(p=>{p.slots.push(...preview.slots.map(s=>({...s,id:uid(),official:false})));});return;}
  if(action==='dismiss'){preview=null;renderDay();return;}
  if(action==='paste-schedule'){
   const msg=$('[data-paste-status]'),box=$('[data-plan-rows]');
   if(dirty||writing){msg.textContent='Save your current edits before opening a new proposal.';return;}
   try{
     const draft=pasteSchedule(box.value,plan,data);
     load(draft);box.value='';msg.textContent='New proposal opened. Check the schedule and save it as a shared plan when ready.';
     $('[data-proposal]').scrollIntoView?.({block:'start'});
   }catch(error){msg.textContent=error.message;}
   return;
  }
  if(action==='rail-overview'){focusRail();return;}
  if(['print-rail-all','print-rail-alternatives','print-rail-network'].includes(action)){
   if(!data.ready)throw Error(waiting);
   printSchedule(root.ownerDocument,report,dateLabel,data,{railMode:action.slice('print-'.length)});return;
  }
  if(action==='print-rail'){
   if(!data.ready)throw Error(waiting);
   if(!picks(plan).length)throw Error('Select a station before printing.');
   printSchedule(root.ownerDocument,report,dateLabel,data,{railOnly:true});return;
  }
  if(action==='retry-routes'){el.disabled=true;try{await retryRoutes();}finally{el.disabled=false;}return;}
  if(action==='rail-pins'){placeRailPins(el.closest('[data-stop]'),data.locations);return;}
  if(action==='apply-stop'){
   const form=el.closest('[data-stop]'),index=Number(form.dataset.stop);
   const item=Object.fromEntries([...form.querySelectorAll('[data-pick]')].map(input=>[input.dataset.pick,input.value]));
   try{
    if(!data.ready)throw Error(waiting);
    cardsMarkup=null;
    change(p=>changePick(p,index,item,data));
    $('[data-stop="'+index+'"]').closest('article').querySelector('summary').focus();
    say('Meeting spot updated in this plan. Check group travel and site approval.');
   }catch(error){form.querySelector('p').textContent=error.message;}
   return;
  }
  if(action==='print-use'){if(!data.ready)throw Error(waiting);printSchedule(root.ownerDocument,report,dateLabel,data,{useOnly:true});return;}
  if(action==='print-plan'){if(!data.ready)throw Error(waiting);printSchedule(root.ownerDocument,report,dateLabel,data);return;}
  if(action==='jump-day'){
   selectedDay=el.dataset.date;preview=null;resetManual();renderDays();renderDay();renderAvailability();
   $('[data-hp-day-title]').scrollIntoView?.({block:'start'});return;
  }
  if(action==='map'){showMeeting(el.dataset.id);return;}
  if(action==='congregation'){showCongregation(el.dataset.id);return;}
  if(action==='profile'){$('[data-hp-availability]').open=true;profileId=el.dataset.id;renderProfile();$('[data-hp-profile]').scrollIntoView?.({block:'nearest',behavior:'smooth'});return;}
  if(action==='close-profile'){profileId='';renderProfile();return;}
  if(['all-dates','no-dates','confirm-dates'].includes(action)){change(p=>{editProfile(p).dates=action==='all-dates'?[...SERVICE_DATES]:action==='no-dates'?[]:[...report.profiles.get(profileId).available];});return;}
  if(action==='edit-slot'){const slot=plan.slots.find(s=>s.id===el.dataset.id);if(!slot)return;for(const field of ['id','congregationId','meetingPointId','hub','delegates'])$('[data-manual="'+field+'"]').value=slot[field];$('[data-action="manual-save"]').textContent='Update hosting slot';$('[data-action="manual-cancel"]').hidden=false;const details=$('[data-manual="id"]').closest('details');details.open=true;details.scrollIntoView?.({block:'nearest',behavior:'smooth'});$('[data-hp-manual-note]').textContent=isApprovedMeeting(data.locations.find(p=>String(p.id)===slot.meetingPointId))?'':plan.proposal?'Tentative station. This group stays flagged until approved.':'The previous meeting point is no longer approved. Choose an approved replacement.';return;}
  if(action==='manual-cancel'){resetManual();return;}
  if(action==='manual-save'){
   if(!data.ready)throw Error('Wait for current location data.');const slot={id:$('[data-manual="id"]').value||uid(),date:selectedDay};for(const field of ['congregationId','meetingPointId','hub','delegates'])slot[field]=$('[data-manual="'+field+'"]').value;
   const original=plan.slots.find(s=>s.id===slot.id);
   if(original?.support?.some(h=>h.id===slot.congregationId)||otherGroupUses(plan,slot,slot.congregationId))throw Error('This congregation is already assigned to a group on this date.');
   if(!original)slot.official=false;
   if(original?.support)slot.support=original.support;
   if(original && original.congregationId===slot.congregationId)slot.leadPublishers=original.leadPublishers;
   const candidate=cleanHostingPlan({...plan,slots:original?plan.slots.map(s=>s.id===slot.id?slot:s):[...plan.slots,slot]}),check=hostingReport(candidate,data),row=check.rows.find(r=>r.id===slot.id);const tentative=plan.proposal && row.congregation?.planningRole==='invited' && row.issues.every(issue=>
     (issue.startsWith('Meeting point is not')&&row.point&&railPick(plan,row.meetingPointId)&&row.point.busStatus!=='not-suitable')||
     (issue.startsWith('Confirm the visiting')&&row.profile?.assumed&&row.profile.kind==='visiting'&&['2027-05-26','2027-05-27'].includes(row.date)));
   if(!row.valid&&!tentative)throw Error(row.issues.join(' '));plan=keepLocationDecisions(plan,candidate);markEdited();resetManual();render();say('Hosting slot updated.');return;
  }
  if(action==='remove-slot'){change(p=>{p.slots=p.slots.filter(s=>s.id!==el.dataset.id);});return;}
  if(action==='clear-day'){confirmAction('Remove all hosting slots for '+dateLabel(selectedDay)+' from this draft?','confirm-clear-day',selectedDay);return;}
  if(action==='confirm-clear-day'){change(p=>{p.slots=p.slots.filter(s=>s.date!==deleteId);});$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='cancel-confirm'){pendingLoad=null;deleteId='';$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='save-device'){drafts.checkpoint(plan);if(!active)dirty=false;remember();controls();say('Device checkpoint saved.');return;}
  if(action==='json'){await exportJson(cleanHostingPlan(plan));return;}
  if(['excel','schedule-xlsx','full-xlsx'].includes(action)){if(!data.ready)throw Error('Wait for current location data.');await exportExcel(plan,action!=='schedule-xlsx',el);return;}
  if(action==='load-device'||action==='load-shared'||action==='import'){
   let next;if(action==='load-device'){const saved=drafts.readCheckpoint();if(!saved)throw Error('No manual checkpoint has been saved on this device.');next={plan:saved,ref:null};}
   if(action==='load-shared'){const saved=records.find(r=>r.id===el.dataset.id);if(!saved||!canRead)return;next={plan:saved.plan,ref:{id:saved.id,revision:saved.revision}};}
   if(action==='import'){const raw=await importJson();if(!raw)return;next={plan:cleanHostingPlan(raw),ref:null};}
   if(dirty){
    if(active && !sharedError && active.id!==next.ref?.id)void syncShared();
    pendingLoad=next;confirmAction('Open this plan in place of your current draft?','confirm-load');
   }else load(next.plan,next.ref);return;
  }
  if(action==='confirm-load'){if(pendingLoad){load(pendingLoad.plan,pendingLoad.ref);pendingLoad=null;}$('[data-hp-confirm]').replaceChildren();return;}
  if(action==='save-shared'||action==='save-copy'){
   $('[data-paste-status]').textContent='';
   if(!canWrite||!fresh||!supported||!data.ready)throw Error('Current shared data and Congregation Assignments edit access are required.');
   stopSync();const token=++generation,snapshot=cleanHostingPlan(plan);busy=true;controls();say('Saving shared hosting plan…');try{const saved=await saveShared(snapshot,action==='save-copy'?null:active);if(token!==generation)return;active=saved;editingShared=true;dirty=false;resumeId='';remember();say('Shared hosting plan saved.');}catch(error){if(token===generation)sharedError=error.message;throw error;}finally{if(token===generation){busy=false;controls();}}return;
  }
  if(action==='delete'){confirmAction('Delete this shared hosting plan?','confirm-delete',el.dataset.id);return;}
  if(action==='confirm-delete'){
   if(!canWrite||!fresh)return;const r=records.find(r=>r.id===deleteId);if(!r)return;const token=++generation;busy=true;controls();try{await deleteShared({id:r.id,revision:r.revision});if(token!==generation)return;if(active?.id===r.id){stopSync();active=null;remember();}$('[data-hp-confirm]').replaceChildren();say('Shared plan deleted. Your open draft is still available.');}finally{if(token===generation){busy=false;controls();}}return;
  }
 }catch(error){say(error.message||'This action could not be completed.');}});
 restoreDevice();say('Enter daily delegate estimates, review congregation availability, then suggest hosts.');
 const flush=()=>{if(timer!==null)void syncShared();};
 clock.addEventListener('pagehide',flush);
 root.ownerDocument.addEventListener('visibilitychange',()=>{if(root.ownerDocument.hidden)flush();});
 return {reviewLocation,reviewProposedLocations,updateLocationReview,getPlan:()=>structuredClone(plan),getReport:()=>report,loadPlan:load,
  getRosterPlans:()=>canRead&&fresh?records.map(({id,plan,updated})=>({id,updated,plan:structuredClone(plan)})):[],
  applyScenarioPlan(value){if(busy)throw Error('Wait for the current save to finish.');openPlan(value);onRosterChange(true);markEdited();controls();say('Scenario opened as a new device draft.');},
  setData(next){const changed=JSON.stringify(next)!==JSON.stringify(data);data=structuredClone(next);if(changed){preview=null;render();schedule();if(!data.ready)say(waiting);else if($('[data-hp-status]').textContent===waiting)say('');}},
  setShared({items=[],read=false,write=false,current=false,enabled=false,reset=false,note='',accountId=owner}={}){
   if(reset||accountId!==owner||(!read&&canRead)){
    if($('.location-review-dialog').open)$('.location-review-dialog').close();
    generation++;busy=false;stopSync();pendingLoad=null;$('[data-hp-confirm]').replaceChildren();
    if(accountId!==owner){
     const guestEdit=!owner && editedHere && !active ? plan : null;
     owner=accountId;drafts=hostingDraftStore(storage,owner);restoreDevice();
     if(guestEdit&&!savedLocally&&!resumeId){openPlan(guestEdit);remember();}
    }else if(active){const id=active.id;openPlan(defaultHostingPlan());resumeId=id;say('Shared plan closed while access is checked.');}
   }
   const reconnected=!fresh && current;
   records=items;canRead=read;canWrite=write;fresh=current;supported=enabled;
   if(reconnected)sharedError='';reconcileShared();savedList();onRosterChange();if(note)say(note);
  }
 };
}
