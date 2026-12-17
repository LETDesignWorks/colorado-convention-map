import {withBand} from './center-drives.mjs';
import {picks,railPick,proposedPool,routeLink} from './rail-picks.mjs';
import {distanceMiles} from './location-model.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=rows=>rows.reduce((n,r)=>n+r.delegates,0);
const number=n=>n.toLocaleString('en-US');
export const timing=date=>({'2027-05-23':'Two SMPW shifts','2027-05-31':'Afternoon service','2027-06-01':'Morning service'})[date]||'';
export function scheduleSummary(report,label){
 const {rows,plan}=report;
 if(!rows.length&&!plan.proposal)return '';
 const pending=rows.filter(r=>!r.valid||r.staffing.helpers.some(h=>h.issue));
 const poolShort=rows.filter(r=>proposedPool(r)<r.staffing.combinedTarget);
 return `<section class="service-proposal"><h3>${plan.proposal?'Proposed schedule':'Hosting schedule'} · ${rows.length} groups · ${number(sum(rows))} delegate places</h3>
 <p>${pending.length} groups need a date, site or assignment check. ${poolShort.length} have fewer than 100 potential publishers before backups. Confirm 50 for service and 50 for hospitality per group. Roster counts are estimates.</p>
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
   return `<article><h4>★ ${i+1} · ${esc(p.name)}</h4><span>${center?distanceMiles(center,p).toFixed(1)+' mi from convention center · ':''}${count} groups · ${p.busStatus==='approved'?'Station approved':'Review station'}</span>
   <p><b>${esc(x.place)}</b><br>${esc(x.address)}</p><p>${esc(x.note)}</p>
   <button type="button" class="text-button" data-action="map" data-id="${esc(x.id)}">Show station</button> · <a href="${esc(routeLink(p,x))}" target="_blank" rel="noopener">Walking directions</a>
   <details data-stop="${i}"><summary>Change station or meeting spot</summary>
   <label>Rail station<select data-pick="id">${stations.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===x.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')}</select></label>
   <label>Meeting spot<input data-pick="place" maxlength="100" value="${esc(x.place)}"></label>
   <label>Address or cross streets<input data-pick="address" maxlength="150" value="${esc(x.address)}"></label>
   <label>Site check<input data-pick="note" maxlength="180" value="${esc(x.note)}"></label>
   <button type="button" data-action="apply-stop" class="btn primary">Update spot${count?' for '+count+' groups':''}</button>
   <p role="status"></p></details></article>`;
 }).join('');
}
export function printSchedule(doc,report,label){
 const frame=doc.createElement('iframe');
 frame.title='Printable hosting schedule';
 frame.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';
 doc.body.append(frame);
 const out=frame.contentDocument;
 out.title='Denver 2027 • Service schedule';
 const style=out.createElement('style');
 style.textContent='@page{size:letter landscape;margin:0.4in}body{font:10pt Arial;color:#153652;margin:0}section+section{break-before:page}h1{margin:0 0 6pt;font-size:16pt}p{margin:0 0 10pt}table{width:100%;border-collapse:collapse;table-layout:fixed}tr{break-inside:avoid}td,th{padding:5pt 4pt;vertical-align:top;text-align:left;border-bottom:1px solid #cbd5df;overflow-wrap:anywhere}th{background:#e5f2f5}small{display:block;color:#445564}';
 out.head.append(style);
 out.body.innerHTML=report.days.filter(d=>d.rows.length).map(d=>`<section><h1>Denver 2027 · ${label(d.date)} · ${timing(d.date)} ${report.plan.proposal?'· Proposal':''}</h1>
 <p>${d.rows.length} groups · ${number(sum(d.rows))} FS places · ${number(d.smpw)} SMPW · Confirm turnout and permissions. Target 50 ministry + 50 hospitality per group.</p>
 <table><thead><tr><th style="width:5%">#</th><th style="width:28%">Location / gathering spot</th><th>Lead / support</th><th style="width:7%">FS</th><th style="width:9%">Roster*</th><th>Check</th></tr></thead><tbody>
 ${d.rows.map((r,i)=>{
   const x=railPick(report.plan,r.meetingPointId);
   const checks=[...r.issues,...r.staffing.helpers.filter(h=>h.issue).map(h=>h.issue),...(x?['Confirm permission and walk.']:[])];
   return `<tr><td>${i+1}</td><td>${esc(r.point?.name||r.meetingPointId)}${x?' → '+esc(x.place):''}<small>${esc(x?.address||r.point?.address)}</small></td><td>${esc(withBand(r.congregation)||r.congregationId)}${r.staffing.helpers.map(h=>'<small>+ '+esc(withBand(h))+(h.reserve?' (backup)':'')+'</small>').join('')}</td><td>${r.delegates}</td><td>${proposedPool(r)}</td><td>${esc(checks.join(' ')||'Confirm turnout')}</td></tr>`;
 }).join('')}</tbody></table><p>CCC drive bands use estimated road time from the Colorado Convention Center. * Potential publishers including proposed helpers, excluding backups. Confirm availability separately.</p></section>`).join('');
 frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});
 frame.contentWindow.focus();frame.contentWindow.print();
}
