import {supportRestriction} from './hosting-staff.mjs';
import {knownPublishers, MINISTRY_PER_GROUP, HOSPITALITY_PER_GROUP} from './publisher-planning.mjs';
import {distanceMiles, validPoint} from './location-model.mjs';

const target = MINISTRY_PER_GROUP + HOSPITALITY_PER_GROUP;
const midweek = new Set(['2027-05-26', '2027-05-27']);
const reserve = c => c.planningRole === 'volunteer-only';
const pin = c => c.home?.status !== 'review' && c.home?.point;
const hasPin = p => p && validPoint(p.lat, p.lng);
const gap = row => Math.min(MINISTRY_PER_GROUP, target - row.staffing.leadCount);
const language = c => c.language && c.language !== 'Unconfirmed' && c.language;
const dateText = new Intl.DateTimeFormat('en-US', {weekday:'long', month:'short', day:'numeric', timeZone:'UTC'});
const dayLabel = d => dateText.format(new Date(d + 'T12:00:00Z'));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function eligible(report, row, c) {
  const p = report.profiles.get(c.id);
  if (!p || !p.capacity || !language(c) || c.language !== row.congregation.language) return false;
  if (supportRestriction(report.plan, row, c, p)) return false;
  // Never override an entered date restriction or infer a visiting team's arrival.
  return p.available.includes(row.date) || (p.assumed && midweek.has(row.date));
}

function rank(report, row, c, n) {
  const p = report.profiles.get(c.id);
  const from = pin(c), to = row.point;
  const distance = hasPin(from) && hasPin(to) ? distanceMiles(from, to) : 10000;
  return [Number(p.assumed), Number(c.publishers < n), Math.max(0, n - c.publishers),
    distance, Math.abs(c.publishers - n * 2)];
}

function compare(a,b) {
  for (let i=0; i<a.length; i++) if (a[i] !== b[i]) return a[i]-b[i];
  return 0;
}

// Make suggestions only. The planner saves changes through its regular edit action.
export function teamOptions(report, data, includeReserves=false) {
  const hosts = [], choices = [];
  if (!report.plan.proposal || !data.ready) return {hosts, choices};
  const assigned = new Set((data.assignments || []).map(a => a.congregationId));
  const free = data.congregations.filter(c => !assigned.has(c.id) && !report.listedDates.has(c.id) &&
    knownPublishers(c) && c.publishers > 0);
  for (const r of report.rows) {
    const s = r.staffing;
    if (r.congregation?.planningRole !== 'invited' || !r.point || s.leadCount == null ||
        s.leadCount >= target || r.congregation.publisherCountNeedsReview ||
        (!r.profile.assumed && !r.profile.available.includes(r.date))) continue;
    hosts.push(r);
  }
  const pool = includeReserves ? free.filter(reserve) : [];
  const needs = hosts.filter(r => !r.staffing.helpers.some(h => h.reserve && h.publishers > 0));
  const candidates = new Map(needs.map(r => [r.id, pool.filter(c => eligible(report,r,c))]));
  // Prioritize hosts with few options and the largest shortfalls. Use each reserve once.
  needs.sort((a,b) => candidates.get(a.id).length - candidates.get(b.id).length ||
    b.staffing.combinedGap - a.staffing.combinedGap || gap(b) - gap(a));
  const used = new Set();
  for (const row of needs) {
    const n = gap(row);
    const best = candidates.get(row.id).filter(c => !used.has(c.id))
      .map(c => ({c, rank:rank(report,row,c,n)}))
      .sort((a,b) => compare(a.rank,b.rank) || a.c.name.localeCompare(b.c.name))[0]?.c;
    if (!best) continue;
    used.add(best.id);
    choices.push({c:best, row, publishers:Math.min(n,best.publishers)});
  }
  choices.sort((a,b) => hosts.indexOf(a.row)-hosts.indexOf(b.row));
  // An unplaced invited partner requires an explicit choice when home pins are missing.
  for (const c of free.filter(c => c.planningRole === 'invited' && c.publishers < target)) {
    const options = hosts.filter(r => eligible(report,r,c)).map(row => {
      const a=pin(c), b=pin(row.congregation);
      return {row, miles:hasPin(a) && hasPin(b) ? distanceMiles(a,b) : Infinity};
    }).sort((a,b) => a.miles - b.miles);
    if (options.length) choices.push({c, publishers:c.publishers, options,
      row:Number.isFinite(options[0].miles) ? options[0].row : null});
  }
  return {hosts, choices, includeReserves};
}

export function addTeamChoices(plan, choices, selected) {
  if (!plan.proposal || !selected.length) throw Error('Choose at least one pairing for this proposal.');
  const taken=new Set(plan.slots.flatMap(s=>[s.congregationId,...(s.support||[]).map(h=>h.id)]));
  const edits=selected.map(({id,slotId,publishers}) => {
    const item=choices.find(x=>x.c.id===id);
    const slot=plan.slots.find(s=>s.id===slotId);
    const row=item?.options ? item.options.find(x=>x.row.id===slotId)?.row : item?.row;
    if (!slot || !row || row.id!==slotId || taken.has(id) || item.publishers!==publishers ||
        slot.date!==row.date || slot.meetingPointId!==row.meetingPointId || slot.congregationId!==row.congregationId)
      throw Error('The schedule changed. Review the pairings again.');
    taken.add(id);
    return {slot,id,publishers};
  });
  for (const {slot,id,publishers} of edits) (slot.support ??= []).push({id,publishers});
}

const destination = row => dayLabel(row.date)+' · '+row.point.name+' · '+row.congregation.name;
export function pairingPanel({hosts,choices,includeReserves=false}) {
  if (!hosts.length) return '';
  const current = hosts.filter(r => r.staffing.helpers.some(h => h.reserve && h.publishers>0));
  const standby = choices.filter(x=>reserve(x.c)).length;
  const met = hosts.filter(r=>r.capacity?.publishers>=target).length;
  const showBackups=includeReserves||current.length>0;
  const base = '<details class="hp-details team-review"><summary>Small host congregations · '+met+' of '+hosts.length+
    ' reach '+target+' estimated publishers with invited partners'+(current.length?' · '+current.length+' of '+hosts.length+
    ' have ministry backup':'')+(standby?' · '+standby+' suggested':'')+'</summary>'+
    '<p>Each lead has fewer than '+target+' publishers. Only invited publishers count toward the target. Confirm dates and turnout with each team.</p>'+
    '<button class="text-button" type="button" data-action="toggle-reserve-options">'+(includeReserves?'Hide volunteer-only suggestions':'Show optional volunteer-only suggestions')+'</button>';
  const list = hosts.map(row=>{
    const team=row.staffing.helpers;
    const backups=team.filter(h=>h.reserve && h.publishers>0);
    const item=choices.find(x=>x.row===row && reserve(x.c));
    return '<tr><th scope="row">'+esc(row.congregation.name)+' · '+row.staffing.leadCount+'<small>'+esc(dayLabel(row.date))+' · '+esc(row.point.name)+'</small></th><td>'+
      (team.filter(h=>!h.reserve).map(h=>esc(h.name)+' · '+h.publishers).join('<br>')||'No partner')+'</td><td><strong>'+row.capacity.publishers+'</strong> planned</td>'+(showBackups?'<td>'+
      (backups.length?backups.map(h=>'<span class="team-reserve">'+esc(h.name)+' · '+h.publishers+' on call</span>'+(h.issue?'<small>'+esc(h.issue)+'</small>':'')).join('<br>'):
       item?'<label class="team-option"><input type="checkbox" data-team-id="'+esc(item.c.id)+'" value="'+esc(row.id)+'" data-publishers="'+item.publishers+'"><span>'+esc(item.c.name)+' · up to '+item.publishers+'</span></label>':'No eligible match')+
      '</td>':'')+'<td><button type="button" class="text-button" data-action="team-edit" data-id="'+esc(row.id)+'">Edit team</button></td></tr>';
  }).join('');
  const invited = choices.filter(x=>x.options).map(({c,options,row,publishers})=>
    '<label>Invited partner · '+esc(c.name)+' · '+publishers+' publishers<select data-team-id="'+esc(c.id)+'" data-publishers="'+publishers+'"><option value="">Leave unassigned</option>'+
    options.map(x=>'<option value="'+esc(x.row.id)+'"'+(x.row===row?' selected':'')+'>'+esc(destination(x.row))+'</option>').join('')+'</select></label>').join('');
  return base+(choices.length?'<p>Review the same-language matches below. Adding them keeps the current meetings and leaves availability unchanged. On-call requests are capped at 50 per group.</p>':'')+
    invited+'<div class="hp-table"><table><thead><tr><th>Lead and meeting</th><th>Invited support</th><th>Publishers</th>'+(showBackups?'<th>Volunteer-only backup</th>':'')+'<th>Change</th></tr></thead><tbody>'+list+'</tbody></table></div>'+
    (choices.length?'<button class="btn primary" type="button" data-action="add-small-teams">Add selected pairings to proposal</button>':'')+'</details>';
}


// Remove only volunteer-only support records. Do not change the directory,
// availability, lead, meeting site, delegate count or invited partner amounts.
export function returnToReserve(plan,data) {
  if(!data.ready || !plan.proposal)throw Error('Open a proposal and wait for the directory.');
  const ids=new Set(data.congregations.filter(reserve).map(c=>c.id));
  if(plan.slots.some(s=>ids.has(s.congregationId)))throw Error('Replace volunteer-only leads before moving helpers to reserve.');
  let removed=0;
  for(const slot of plan.slots){
    if(!slot.support)continue;
    const keep=slot.support.filter(h=>!ids.has(h.id));
    removed+=slot.support.length-keep.length;
    if(keep.length)slot.support=keep;
    else delete slot.support;
  }
  return removed;
}

export function reserveSummary(report,data) {
  if(!data.ready||!report.plan.proposal||!report.rows.length)return '';
  const reserves=data.congregations.filter(reserve);
  if(!reserves.length)return '';
  const assigned=reserves.filter(c=>report.listedDates.has(c.id));
  const summary='<strong>Volunteer-only congregations · '+(reserves.length-assigned.length)+' in reserve · '+assigned.length+' scheduled</strong>';
  if(!assigned.length)return '<p>'+summary+'</p>';
  const leads=report.rows.some(r=>r.congregation?.planningRole==='volunteer-only');
  return '<details class="hp-details"><summary>'+summary+'</summary><p>'+
    assigned.map(c=>esc(c.name)).join(' · ')+'</p>'+
    (leads?'<p>Replace volunteer-only leads first.</p>':
    '<p>This removes volunteer-only helpers from every date in this proposal. Invited teams, dates, meeting places and delegate counts stay in place.</p>'+
    '<button type="button" class="btn outline" data-action="return-reserves">Return all volunteer-only helpers to reserve</button>')+'</details>';
}
