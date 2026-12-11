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
