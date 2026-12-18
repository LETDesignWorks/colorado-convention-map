import {isVolunteer, volunteerName} from './volunteer-only.mjs?v=volunteers-1218c';
import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {unionTrip} from './rail-journeys.mjs?v=rail-1218c';
import {jointTravel,trip} from './group-travel.mjs?v=group-1217d';
import {railPrintLabel} from './location-use.mjs?v=rail-label-1217b';
import {isRailStation} from './parking-model.mjs';
import {railParking} from './rail-parking.mjs?v=field-service-1217c';
import {capacityLegend,serviceDay} from './schedule-labels.mjs';
import {openPrintPreview} from './meeting-print.mjs?v=volunteers-1218c';
import {picks,railPick,proposedPool,routeLink} from './rail-picks.mjs?v=field-service-1217c';
import {distanceMiles} from './location-model.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=rows=>rows.reduce((n,r)=>n+r.delegates,0);
const number=n=>n.toLocaleString('en-US');
export const timing=date=>({'2027-05-23':'Two SMPW shifts','2027-05-31':'Afternoon service','2027-06-01':'Morning service'})[date]||'';
function capacitySummary(rows){
 const over=rows.filter(r=>r.capacity?.flag==='Over 70').length;
 const at=rows.filter(r=>r.capacity?.flag==='70 only').length;
 return '<strong>Delegate potential · '+over+' over 70 · '+at+' at 70 only</strong>';
}
function printCapacity(x){
 if(!x?.flag)return '';
 return '<strong class="cap-flag'+(x.max===70?' cap-at':'')+'">'+x.flag+'</strong><small>Up to '+x.max+'</small>';
}
function scheduleStatus(plan,rows){
 const counts=new Map();
 for(const row of rows){
   const state=assignmentStatus(plan,row);
   counts.set(state,(counts.get(state)||0)+1);
 }
 if(!counts.size)return plan.proposal?'Proposed schedule':'Hosting schedule';
 if(counts.size===1)return counts.has('Scheduled')?'Hosting schedule':counts.keys().next().value+' schedule';
 return [...counts].map(([state,count])=>count+' '+state.toLowerCase()).join(' · ');
}
function volunteerCount(rows){
 const ids=new Set();
 for(const row of rows){
  if(isVolunteer(row.congregation))ids.add(row.congregationId);
  for(const h of row.staffing.helpers)if(isVolunteer(h))ids.add(h.id);
 }
 return ids.size?' · '+ids.size+' volunteer-only':'';
}
export function scheduleSummary(report,label){
 const {rows,plan}=report;
 if(!rows.length&&!plan.proposal)return '';
 const pending=rows.filter(r=>!r.valid||r.staffing.helpers.some(h=>h.issue));
 const poolShort=rows.filter(r=>proposedPool(r)<r.staffing.combinedTarget);
 return `<section class="service-proposal"><h3>${scheduleStatus(plan,rows)} · ${rows.length} groups · ${number(sum(rows))} delegate places</h3>
 <p><strong>${esc(report.assignmentCheck)}</strong><br>All service dates and roles, including support and volunteer-only backups.</p>
 <p>${pending.length} groups need a date, site or assignment check. ${poolShort.length} have fewer than 100 potential publishers before backups. Confirm 50 for service and 50 for hospitality per group. Roster counts are estimates.</p>
 <p>${capacitySummary(rows)}<br>${capacityLegend}</p>
 <div class="schedule-jump">${report.days.map(d=>`<button type="button" data-action="jump-day" data-date="${d.date}"><b>${label(d.date)}</b><span>${d.rows.length} groups${volunteerCount(d.rows)}</span>Delegate count <b>${number(sum(d.rows))} / ${d.forCongregations==null?'—':number(d.forCongregations)}</b><small>${d.rows.filter(r=>!r.valid||r.staffing.helpers.some(h=>h.issue)).length} to check</small></button>`).join('')}</div>
 <p>Choose a date to edit teams or locations. These totals include tentative groups. The coverage table below counts only eligible hosts at approved locations.</p>
 <button type="button" class="btn outline" data-action="print-plan">Print schedule / Save PDF</button> <button type="button" class="btn outline" data-action="schedule-xlsx">Simple schedule Excel</button> <button type="button" class="text-button" data-action="full-xlsx">Full planning workbook</button></section>`;
}
export function railCards(plan,data){
 const stations=data.locations.filter(p=>p.locationType==='rail-station'&&p.busStatus!=='not-suitable').sort((a,b)=>a.name.localeCompare(b.name));
 const center=data.centers.find(p=>p.id==='ccc');
 return picks(plan).map((x,i)=>{
   const p=data.locations.find(v=>v.id===x.id);
   if(!p)return '<article>Waiting for rail station '+esc(x.id)+'</article>';
   const count=plan.slots.filter(s=>s.meetingPointId===x.id).length;
   const fromUnion=unionTrip(p.id);
   const lot=railParking(x,p);
   const parking=lot.search?esc(lot.label)+' · <a href="'+esc(lot.url)+'" target="_blank" rel="noopener noreferrer">Find parking</a>':
     '<a href="'+esc(lot.url)+'" target="_blank" rel="noopener noreferrer">'+esc(lot.label)+'</a>';
   return `<article><h4>★ ${i+1} · ${esc(p.name)}</h4><span>${center?distanceMiles(center,p).toFixed(1)+' mi from convention center · ':''}${count} group${count===1?'':'s'} · ${p.busStatus==='approved'?'Station approved':'Review station'}</span>
   ${fromUnion?'<p><b>From Union Station · weekday AM estimate</b><br>'+esc(fromUnion.detail)+' <a href="https://app.rtd-denver.com/" target="_blank" rel="noopener noreferrer">Check May service</a></p>':''}
   <p><b>Suggested field service meeting location</b><br>${esc(x.place)} · ${esc(x.address)}</p>
   <p><b>Suggested parking</b><br>${parking}${lot.warning?'<br><strong>'+esc(lot.warning)+'</strong>':''}</p><p>${esc(x.note)}</p>
   <button type="button" class="text-button" data-action="map" data-id="${esc(x.id)}">Show station</button> · <a href="${esc(routeLink(p,x))}" target="_blank" rel="noopener">Walking directions</a>
   <details data-stop="${i}"><summary>Change station, meeting spot or parking</summary>
   <div class="station-impact">${esc(plan.name)} · ${count?(plan.proposal?'Updating moves the entire team for each date. ':'Move assigned teams first. ')+plan.slots.filter(s=>s.meetingPointId===x.id).map(s=>esc(s.date.slice(5).replace('-','/')+' '+[s.congregationId,...(s.support||[]).map(h=>h.id)].map(id=>volunteerName(data.congregations?.find(c=>c.id===id),id)).join(' + '))).join(' · '):'No groups here yet.'}</div>
   <label>Rail station<select data-pick="id">${stations.filter(s=>s.id===x.id||!picks(plan).some(stop=>stop.id===s.id)).map(s=>'<option value="'+esc(s.id)+'" '+(s.id===x.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')}</select></label>
   <a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(p.lat+','+p.lng)}" target="_blank" rel="noopener noreferrer" data-station-preview>View this station in Google Maps</a>
   <label>Meeting spot<input data-pick="place" maxlength="100" value="${esc(x.place)}"></label>
   <label>Address or cross streets<input data-pick="address" maxlength="150" value="${esc(x.address)}"></label>
   <label>Parking lot and address (optional)<input data-pick="parking" maxlength="150" placeholder="Leave blank for automatic suggestions" value="${esc(x.parking)}"></label>
   <input type="hidden" data-pick="meetingPin" value="${esc(x.meetingPin)}"><input type="hidden" data-pick="parkingPin" value="${esc(x.parkingPin)}">
   <button type="button" data-action="rail-pins" class="btn outline">Place map pins</button>
   <label>Site check<input data-pick="note" maxlength="180" value="${esc(x.note)}"></label>
   <button type="button" data-action="apply-stop" class="btn primary">Update spot${count?' for '+count+(count===1?' group':' groups'):''}</button>
   <p role="status"></p></details></article>`;
 }).join('');
}
export function printSchedule(doc,report,label,data,options){
 openPrintPreview(doc,report,data,label,(day,site,summary,mode)=>schedulePages(report,label,day,site,summary,mode),options);
}

function printMember(person,fallback,weekday,support=false){
 const name=esc(person?.name||fallback);
 const travel=trip(person);
 const drive='<small>'+esc(travel.label+(travel.minutes?' · '+travel.minutes:'')+' from CCC')+(person?.pending?' · <strong>Turnout pending</strong>':'')+'</small>';
 return '<div class="schedule-member">'+(support?'+ '+name:'<strong>'+name+'</strong>')+
   (isVolunteer(person)?' <strong class="hp-reserve">Volunteer-only</strong>':'')+' <span class="service-weekday">'+weekday+'</span>'+drive+'</div>';
}

export function schedulePages(report,label,day,site,summary,mode='schedule'){
 const match=row=>(!site||row.meetingPointId===site) &&
  (mode==='over70'?row.capacity?.flag==='Over 70':mode==='atleast70'?Boolean(row.capacity?.flag):true);
 return report.days.filter(d=>(!day||day===d.date)&&d.rows.some(match)).map(d=>`<section><h1>Denver 2027 · ${[label(d.date),timing(d.date),scheduleStatus(report.plan,d.rows.filter(match))].filter(Boolean).join(' · ')}</h1>
 <p class="schedule-count">${esc(summary)} · Full roster · ${esc(report.assignmentCheck)}</p><p>${mode==='over70'?'Over 70 candidates only · ':mode==='atleast70'?'70+ candidates only · ':''}${d.rows.filter(match).length} groups${volunteerCount(d.rows.filter(match))} · Delegate count ${number(sum(d.rows.filter(match)))} · ${number(d.smpw)} SMPW (all sites) · Target 50 ministry + 50 hospitality per group.</p>
 <p class="cap-guide">${capacitySummary(d.rows.filter(match))} · Confirm turnout and venue limits before adding delegates.</p>
 <table class="service-schedule"><thead>
 <tr><th scope="col" style="width:5%">#</th><th scope="col" style="width:29%">Meeting location</th><th scope="col" style="width:38%">Congregation</th><th scope="col" style="width:12%">Delegate count</th><th scope="col" style="width:16%">Publisher count / potential</th></tr>
 <tr><td colspan="5" class="capacity-key">${capacityLegend}</td></tr></thead><tbody>
 ${d.rows.map((r,i)=>{
   if(!match(r))return "";
   const x=railPick(report.plan,r.meetingPointId),usage=report.use?.byId.get(r.meetingPointId);
   const rail=x||isRailStation(r.point);
   const team=jointTravel(r);
   const together=team.title?'<div class="joint-travel"><strong>'+esc(team.title)+'</strong><span>'+esc(team.summary)+'</span></div>':'';
   const {weekday}=serviceDay(d.date);
   return `<tr><td>${i+1}</td><td><strong>${esc(assignmentStatus(report.plan,r))}</strong> · ${esc(r.point?.name||r.meetingPointId)}${rail?railPrintLabel:''}${x?' · '+esc(x.place):''}<small>${esc(x?.address||r.point?.address)}</small>${usage?.missing.length?'<small class="use-flag">Location used '+usage.used+' of '+report.use.dates.length+' days</small>':''}</td><td>${together}${printMember(r.congregation,r.congregationId,weekday)}${r.staffing.helpers.map(h=>printMember(h,h.id,weekday,true)).join('')}</td><td class="assigned-delegates">${r.delegates}</td><td>${r.capacity?.publishers??proposedPool(r)}${printCapacity(r.capacity)}</td></tr>`;
 }).join('')}</tbody></table><p>CCC drive bands use estimated road time from the Colorado Convention Center. Publisher counts include only the lead congregation and invited support for each group. Confirm permission and walking access at rail stations.</p></section>`).join('');
}
