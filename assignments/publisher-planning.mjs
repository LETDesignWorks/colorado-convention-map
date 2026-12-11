import {SERVICE_DAYS} from './service-days-model.mjs';

export const MINISTRY_PER_GROUP = 50;
export const HOSPITALITY_PER_GROUP = 50;

export function roleLabel(c) {
  if (c.planningRole === 'volunteer-only') return 'Volunteer only';
  if (c.planningRole === 'invited') return 'Invited';
  return 'Role unverified';
}

export function knownPublishers(c) {
  return !c.publisherCountNeedsReview && Number.isInteger(c.publishers) && c.publishers >= 0;
}

export function publisherLabel(c) {
  if (c.publisherCountNeedsReview) return c.publishers + ' publishers (verify count)';
  return knownPublishers(c) ? c.publishers + ' publishers' : 'Publisher count unknown';
}

export function publisherPool(records, groups = 1, backupLimit = null) {
  if (!Number.isSafeInteger(groups) || groups < 1 || groups > 1000) throw Error('Enter 1 to 1,000 delegate groups.');
  if (backupLimit !== null && (!Number.isSafeInteger(backupLimit) || backupLimit < 0)) throw Error('Enter a whole number of backup helpers, or leave it blank.');
  const primary = [], reserve = [], pending = [];
  let publishers = 0, reservePublishers = 0;
  for (const c of new Map(records.map(c => [c.id, c])).values()) {
    if (c.planningRole === 'volunteer-only') {
      reserve.push(c);
      if (knownPublishers(c)) reservePublishers += c.publishers;
    } else {
      primary.push(c);
      if (c.planningRole === 'invited' && knownPublishers(c)) publishers += c.publishers;
      else pending.push(c);
    }
  }
  const ministryTarget = groups * MINISTRY_PER_GROUP;
  const combinedTarget = ministryTarget + groups * HOSPITALITY_PER_GROUP;
  const backupUsed = Math.min(reservePublishers, backupLimit ?? reservePublishers, ministryTarget, Math.max(0, combinedTarget - publishers));
  return {primary, reserve, pending, publishers, reservePublishers, ministryTarget, combinedTarget, backupUsed,
    ministryGapWithBackup: Math.max(0, ministryTarget - publishers - backupUsed),
    combinedGapWithBackup: Math.max(0, combinedTarget - publishers - backupUsed),
    ministryGap: Math.max(0, ministryTarget - publishers), combinedGap: Math.max(0, combinedTarget - publishers)};
}

export function publisherMeetings(records) {
  const meetings = new Map();
  for (const c of records) {
    if (!c.meetingPointId) continue;
    for (const day of c.days.length ? new Set(c.days) : ['Day not set']) {
      const key = JSON.stringify([c.meetingPointId, day]);
      if (!meetings.has(key)) meetings.set(key, {name:c.meetingPointName, id:c.meetingPointId, day, records:[]});
      meetings.get(key).records.push(c);
    }
  }
  const order = [...SERVICE_DAYS, 'Day not set'];
  return [...meetings.values()].sort((a,b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id) || order.indexOf(a.day)-order.indexOf(b.day))
    .map(group => ({...group, ...publisherPool(group.records)}));
}
