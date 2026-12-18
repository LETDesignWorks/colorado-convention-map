import {knownPublishers, publisherPool} from './publisher-planning.mjs';

export function slotMembers(slot) {
  return [slot.congregationId, ...(slot.support || []).map(member => member.id)];
}

export function otherGroupUses(plan, slot, id) {
  return plan.slots.some(other => other.id !== slot.id && other.date === slot.date && slotMembers(other).includes(id));
}

export function supportRestriction(plan, slot, congregation, profile) {
  if (!congregation) return 'Congregation is missing from the directory.';
  if (!['invited', 'volunteer-only'].includes(congregation.planningRole)) return 'Congregation role needs verification.';
  if (otherGroupUses(plan, slot, congregation.id)) return 'Already assigned to another group on this date.';
  if (plan.days.find(day => day.date === slot.date)?.policy === 'local-only' && profile?.kind !== 'local') return 'This day is set to local congregations only.';
  return '';
}

// Proposed partners can be listed before turnout is known. They contribute
// no publishers and this never confirms or edits their availability.
export function canPairPending(report,row,c){
  const profile=report.profiles.get(c?.id);
  return Boolean(report.plan.proposal && row && profile && c.planningRole==='invited' &&
    !report.listedDates.has(c.id) && (profile.assumed||profile.available.includes(row.date)) &&
    !supportRestriction(report.plan,row,c,profile));
}

export function pairPending(plan,report,slotId,c){
  const row=report.rows.find(r=>r.id===slotId),slot=plan.slots.find(s=>s.id===slotId);
  if(!slot||!canPairPending(report,row,c)||slot.date!==row.date||slot.meetingPointId!==row.meetingPointId||
     plan.slots.some(s=>slotMembers(s).includes(c.id)))throw Error('Check that the invited congregation is still unassigned and eligible for this date.');
  (slot.support??=[]).push({id:c.id,publishers:0,pending:true});
}

export function groupStaffing(plan, slot, byId, profiles) {
  const lead = byId.get(slot.congregationId);
  const estimate = lead && lead.planningRole !== 'unlisted' && knownPublishers(lead) ? lead.publishers : null;
  const leadCount = slot.leadPublishers ?? estimate;
  const helpers = (slot.support || []).map(member => {
    const c = byId.get(member.id), p = profiles.get(member.id);
    const issue = supportRestriction(plan, slot, c, p) || (!p?.available.includes(slot.date) ? 'Unavailable on this date.' : '');
    return {...member, name:c?.name || member.id, reserve:c?.planningRole === 'volunteer-only', issue};
  });
  const records = helpers.filter(member => !member.issue).map(member => ({
    id:member.id, planningRole:member.reserve ? 'volunteer-only' : 'invited', publishers:member.publishers
  }));
  if (lead && leadCount !== null) records.push({id:lead.id, planningRole:lead.planningRole === 'volunteer-only' ? 'volunteer-only' : 'invited', publishers:leadCount});
  const pool = publisherPool(records);
  return {helpers, leadCount, estimated:slot.leadPublishers == null, ministryGap:pool.ministryGapWithBackup, combinedGap:pool.combinedGapWithBackup,
    primary:pool.publishers, reserve:pool.reservePublishers, ministryTarget:pool.ministryTarget, combinedTarget:pool.combinedTarget};
}
