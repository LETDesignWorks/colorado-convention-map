import {capacityGuide} from './delegate-capacity.mjs';
import {openPrintPreview} from './meeting-print.mjs?v=spots-1217b';
import {withBand} from './center-drives.mjs';
import {picks,railPick,proposedPool,routeLink} from './rail-picks.mjs';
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
export function scheduleSummary(report,label){
 const {rows,plan}=report;
 if(!rows.length&&!plan.proposal)return '';
 const pending=rows.filter(r=>!r.valid||r.staffing.helpers.some(h=>h.issue));
 const poolShort=rows.filter(r=>proposedPool(r)<r.staffing.combinedTarget);
 return `<section class="service-proposal"><h3>${plan.proposal?'Proposed schedule':'Hosting schedule'} · ${rows.length} groups · ${number(sum(rows))} delegate places</h3>
 <p>${pending.length} groups need a date, site or assignment check. ${poolShort.length} have fewer than 100 potential publishers before backups. Confirm 50 for service and 50 for hospitality per group. Roster counts are estimates.</p>
 <p>${capacitySummary(rows)}<br>${capacityGuide}</p>
 <div class="schedule-jump">${report.days.map(d=>`<button type="button" data-action="jump-day" data-date="${d.date}"><b>${label(d.date)}</b><span>${d.rows.length} groups</span>${number(sum(d.rows))} / ${d.forCongregations==null?'—':number(d.forCongregations)} FS<small>${d.rows.filter(r=>!r.valid||r.staffing.helpers.some(h=>h.issue)).length} to check</small></button>`).join('')}</div>
 <p>Choose a date to edit teams or locations. These totals include tentative groups. The coverage table below counts only eligible hosts at approved locations.</p>
 <button type="button" class="btn outline" data-action="print-plan">Print schedule / Save PDF</button> <button type="button" class="btn outline" data-action="schedule-xlsx">Download schedule in Excel</button></section>`;
}
export function railCards(plan,data){
 const stations=data.locations.filter(p=>p.locationType==='rail-station'&&p.busStatus!=='not-suitable').sort((a,b)=>a.name.localeCompare(b.name));
 const center=data.centers.find(p=>p.id==='ccc');
 return picks(plan).map((x,i)=>{
   const p=data.locations.find(v=>v.id===x.id);
   if(!p)return '<article>Waiting for rail station '+esc(x.id)+'</article>';
   const count=plan.slots.filter(s=>s.meetingPointId===x.id).length;
   return `<article><h4>★ ${i+1} · ${esc(p.name)}</h4><span>${center?distanceMiles(center,p).toFixed(1)+' mi from convention center · ':''}${count} group${count===1?'':'s'} · ${p.busStatus==='approved'?'Station approved':'Review station'}</span>
   <p><b>${esc(x.place)}</b><br>${esc(x.address)}</p><p>${esc(x.note)}</p>
   <button type="button" class="text-button" data-action="map" data-id="${esc(x.id)}">Show station</button> · <a href="${esc(routeLink(p,x))}" target="_blank" rel="noopener">Walking directions</a>
   <details data-stop="${i}"><summary>Change station or meeting spot</summary>
   <div class="station-impact">${esc(plan.name)} · ${count?(plan.proposal?'Updating moves the entire team for each date. ':'Move assigned teams first. ')+plan.slots.filter(s=>s.meetingPointId===x.id).map(s=>esc(s.date.slice(5).replace('-','/')+' '+(data.congregations?.find(c=>c.id===s.congregationId)?.name||s.congregationId))).join(' · '):'No groups here yet.'}</div>
   <label>Rail station<select data-pick="id">${stations.filter(s=>s.id===x.id||!picks(plan).some(stop=>stop.id===s.id)).map(s=>'<option value="'+esc(s.id)+'" '+(s.id===x.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')}</select></label>
   <a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(p.lat+','+p.lng)}" target="_blank" rel="noopener noreferrer" data-station-preview>View this station in Google Maps</a>
   <label>Meeting spot<input data-pick="place" maxlength="100" value="${esc(x.place)}"></label>
   <label>Address or cross streets<input data-pick="address" maxlength="150" value="${esc(x.address)}"></label>
   <label>Site check<input data-pick="note" maxlength="180" value="${esc(x.note)}"></label>
   <button type="button" data-action="apply-stop" class="btn primary">Update spot${count?' for '+count+(count===1?' group':' groups'):''}</button>
   <p role="status"></p></details></article>`;
 }).join('');
}
export function printSchedule(doc,report,label,data,options){
 openPrintPreview(doc,report,data,label,(day,site,summary,mode)=>schedulePages(report,label,day,site,summary,mode),options);
}

export function schedulePages(report,label,day,site,summary,mode='schedule'){
 const match=row=>(!site||row.meetingPointId===site) &&
  (mode==='over70'?row.capacity?.flag==='Over 70':mode==='atleast70'?Boolean(row.capacity?.flag):true);
 return report.days.filter(d=>(!day||day===d.date)&&d.rows.some(match)).map(d=>`<section><h1>Denver 2027 · ${[label(d.date),timing(d.date),report.plan.proposal?'Proposal':''].filter(Boolean).join(' · ')}</h1>
 <p class="schedule-count">${esc(summary)} · Full roster</p><p>${mode==='over70'?'Over 70 candidates only · ':mode==='atleast70'?'70+ candidates only · ':''}${d.rows.filter(match).length} groups · ${number(sum(d.rows.filter(match)))} FS places · ${number(d.smpw)} SMPW (all sites) · Confirm turnout and permissions. Target 50 ministry + 50 hospitality per group.</p>
 <p class="cap-guide">${capacitySummary(d.rows.filter(match))} · ${capacityGuide}</p>
 <table><thead><tr><th style="width:5%">#</th><th style="width:28%">Location / gathering spot</th><th>Lead / support</th><th style="width:7%">FS</th><th style="width:12%">Roster* / potential</th><th>Check</th></tr></thead><tbody>
 ${d.rows.map((r,i)=>{
   if(!match(r))return "";
   const x=railPick(report.plan,r.meetingPointId),usage=report.use?.byId.get(r.meetingPointId);
   const checks=[...(r.capacity?.flag&&r.capacity.check?['Review '+r.capacity.check+' limit.']:[]),...r.issues,...r.staffing.helpers.filter(h=>h.issue).map(h=>h.issue),...(x?['Confirm permission and walk.']:[])];
   return `<tr><td>${i+1}</td><td>${esc(r.point?.name||r.meetingPointId)}${x?' → '+esc(x.place):''}<small>${esc(x?.address||r.point?.address)}</small>${usage?.missing.length?'<small class="use-flag">Location used '+usage.used+' of '+report.use.dates.length+' days</small>':''}</td><td>${esc(withBand(r.congregation)||r.congregationId)}${r.staffing.helpers.map(h=>'<small>+ '+esc(withBand(h))+(h.reserve?' (backup)':'')+'</small>').join('')}</td><td>${r.delegates}</td><td>${r.capacity?.publishers??proposedPool(r)}${printCapacity(r.capacity)}</td><td>${esc([...new Set(checks)].join(' ')||'Confirm turnout')}</td></tr>`;
 }).join('')}</tbody></table><p>CCC drive bands use estimated road time from the Colorado Convention Center. * Lead and invited support for this group only. Confirm group capacity before increasing assignments.</p></section>`).join('');
}
