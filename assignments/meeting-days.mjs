import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {capacityLegend,serviceDay} from './schedule-labels.mjs';
import {panelUse} from './location-use.mjs';
import {capacityNote} from './delegate-capacity.mjs?v=teamtotals-20261217';
import {knownPublishers} from './publisher-planning.mjs';
import {railPick} from './rail-picks.mjs';

const fullDate = new Intl.DateTimeFormat('en-US', {weekday:'long',month:'long',day:'numeric',timeZone:'UTC'});
const label = d => fullDate.format(new Date(d+'T12:00:00Z'));
const fmt = n => n.toLocaleString('en-US');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function dailyTotals(title, groups) {
  const seen=new Set();
  let publishers=0, standby=0, missing=0, delegates=0, duplicates=false;
  for (const group of groups) {
    delegates+=group.delegates;
    for (const member of group.members) {
      if (seen.has(member.id)) { duplicates=true; continue; }
      seen.add(member.id);
      if (member.count==null) missing++;
      else if (member.reserve) standby+=member.count;
      else publishers+=member.count;
    }
  }
  return {title,groups,publishers,standby,missing,duplicates,delegates};
}

// Keep the selected schedule's dates separate from undated map assignments.
export function meetingDays(report, siteId, manual=[]) {
  const days=[], scheduled=new Set(), weekdays=new Map();
  for (const day of report?.days || []) {
    const groups=[];
    day.rows.forEach((r,i)=>{
      if (r.meetingPointId!==String(siteId)) return;
      const s=r.staffing;
      const people=[{id:r.congregationId,name:r.congregation?.name || r.congregationId,
        count:s.leadCount,role:'Lead',estimate:s.estimated,reserve:r.congregation?.planningRole==='volunteer-only'},
        ...s.helpers.map(h=>({id:h.id,name:h.name,count:h.publishers,role:h.reserve?'On call':'Support',reserve:h.reserve,issue:h.issue}))];
      for (const c of people) scheduled.add(c.id);
      groups.push({status:assignmentStatus(report.plan,r),number:i+1,delegates:r.delegates,members:people,capacity:r.capacity,review:!r.valid});
    });
    if (groups.length) days.push({...dailyTotals(label(day.date),groups),weekday:serviceDay(day.date).weekday});
  }
  for (const {c,weekdays:wd} of manual) {
    if (scheduled.has(c.id)) continue;
    for (const title of wd.length ? wd : ['Day not set']) {
      if (!weekdays.has(title)) weekdays.set(title,[]);
      weekdays.get(title).push({id:c.id,name:c.name,count:knownPublishers(c)?c.publishers:null,
        reserve:c.planningRole==='volunteer-only',role:c.planningRole==='volunteer-only'?'On call':'Manual',estimate:true});
    }
  }
  const extra=Array.from(weekdays,([title,members])=>dailyTotals(title,[{members,delegates:0}]));
  return {days,extra};
}

function dayMarkup(day) {
  const counts=(day.missing && !day.publishers ? 'Publisher count pending' :
    fmt(day.publishers)+' planned publisher'+(day.publishers===1?'':'s'));
  return '<section class="md-day"><h3>'+esc(day.title)+'</h3>'+
    '<div class="md-stats"><strong>'+counts+'</strong>'+
    (day.standby?'<strong class="team-reserve">+ '+fmt(day.standby)+' on call</strong>':'')+
    (day.delegates?'<span>Delegate count · '+fmt(day.delegates)+'</span>':'')+'</div>'+
    (day.missing?'<small>'+day.missing+' count(s) pending</small>':'')+
    (day.duplicates?'<small>Check duplicate assignments. Each congregation counted once.</small>':'')+
    day.groups.map(g=>'<div class="md-group">'+(g.number?'<div class="md-subhead">Group '+g.number+' · '+g.delegates+' delegates · '+g.status+(g.review?' · Needs review':'')+'</div>':'')+
      (g.capacity?.flag?'<p><strong>'+esc(capacityNote(g.capacity))+'</strong></p>':'')+
      '<ul>'+g.members.map(m=>'<li'+(m.reserve?' class="team-reserve"':'')+'><span>'+esc(m.name)+' · <strong>'+esc(day.weekday||day.title)+'</strong><small>'+
      (m.reserve?'<strong class="volunteer-label">Volunteer-only</strong> · ':'')+esc(m.role)+
      (m.estimate && m.count!=null?' · roster estimate':'')+(m.issue?' · '+esc(m.issue):'')+'</small></span><b>'+
      (m.count==null?'Pending':fmt(m.count))+'</b></li>').join('')+'</ul></div>').join('')+'</section>';
}

export function meetingPanel(location, report, manual, ready) {
  const {days,extra}=meetingDays(report,location.id,manual);
  const stop=report && railPick(report.plan,String(location.id));
  const place=[stop?.place, stop?.address||location.address].filter(Boolean).join(' · ');
  return '<header><div><span class="eyebrow">MEETING SCHEDULE</span><h2 id="meetingDayHeading">'+esc(location.name)+'</h2></div>'+
    '<button type="button" class="text-button" data-close-days>Close</button></header>'+
    (place?'<p>'+esc(place)+'</p>':'')+
    panelUse(report?.use?.byId.get(String(location.id)))+
    (report?'<p class="md-plan">'+esc(report.plan.name)+'</p>':'')+
    (!ready?'<p>Checking assignments…</p>':'')+
    (days.length || extra.length ? '<p>Planned counts include roster estimates and proposed partners. Confirm attendance and dates. On-call help is separate.</p>':
      ready?'<p>No congregations assigned here in this view.</p>':'')+
    (days.length?'<p class="md-capacity-key">'+capacityLegend+'</p>':'')+
    days.map(dayMarkup).join('')+
    (extra.length?'<h3>Manual assignments</h3><p>Weekday only. Listed separately from dated meetings.</p>'+extra.map(dayMarkup).join(''):'')+
    '<button type="button" class="btn outline md-back" data-close-days>Back to map</button>';
}
