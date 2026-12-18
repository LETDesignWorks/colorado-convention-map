import {knownPublishers} from './publisher-planning.mjs';
import {slotMembers, supportRestriction} from './hosting-staff.mjs?v=field-service-1217c';

export function staffingSummary(staff) {
  const ministry = staff.ministryGap ? staff.ministryGap + ' more needed for ministry' : 'Ministry target met';
  const hospitality = staff.combinedGap ? staff.combinedGap + ' more needed if hosting hospitality' : 'Ministry and hospitality targets met';
  return ministry + ' · ' + hospitality;
}

export function staffingPanel(row, plan, data, profiles, esc) {
  if (!row) return '';
  const staff = row.staffing, current = new Set(slotMembers(row));
  const options = {invited:[], 'volunteer-only':[]};
  for (const c of [...data.congregations].sort((a,b) => a.name.localeCompare(b.name))) {
    const profile = profiles.get(c.id);
    if (current.has(c.id) || supportRestriction(plan, row, c, profile)) continue;
    const info = knownPublishers(c) ? c.publishers + ' on roster' : 'roster count pending';
    options[c.planningRole].push('<option value="' + esc(c.id) + '">' + esc(c.name) + ' · ' + info +
      (profile.available.includes(row.date) ? '' : ' · confirm date') + '</option>');
  }
  const reserve = options['volunteer-only'];
  const helper = h => '<li class="' + (h.reserve ? 'hp-reserve' : '') + '"><div><strong>' + esc(h.name) + '</strong>' +
    (h.reserve ? ' · Volunteer-only ministry backup' : ' · Supporting congregation') + (h.issue ? '<p>' + esc(h.issue) + ' Its publishers are excluded from coverage.</p>' : '') +
    '</div><label>Expected publishers<input type="number" min="0" max="100000" step="1" data-staff-count="' + esc(h.id) + '" aria-label="Expected publishers from ' + esc(h.name) + '" value="' + (h.pending?'':h.publishers) + '" placeholder="Pending"></label>' +
    '<button type="button" class="text-button" data-action="remove-support" data-id="' + esc(h.id) + '">Remove</button></li>';
  const lead = row.congregation, estimate = lead && lead.planningRole !== 'unlisted' && knownPublishers(lead) ? lead.publishers : null;
  return '<div class="hp-staff-editor"><div class="hp-staff-heading"><h4 tabindex="-1">Publishers for ' + esc(lead?.name || row.congregationId) + '</h4><button type="button" class="text-button" data-action="close-staff">Close</button></div>' +
    '<p>' + esc(row.point?.name || row.meetingPointId) + ' · ' + row.delegates + ' delegates. Plan for 50 publishers for field ministry and 50 more if hospitality is needed.</p>' +
    '<p data-staff-summary role="status">' + esc(staffingSummary(staff)) + '</p>' +
    '<label>Expected publishers from the lead congregation<input type="number" min="0" max="100000" step="1" data-lead-count value="' + (row.leadPublishers ?? '') +
    '" placeholder="' + (estimate === null ? 'Enter expected turnout' : 'Roster estimate: ' + estimate) + '"></label>' +
    '<small>' + (estimate === null ? 'The roster count is pending.' : 'A blank field uses the roster estimate of ' + estimate + '.') + ' Enter the number who can help this group when you know it.</small>' +
    (staff.helpers.length ? '<ul class="hp-staff-list">' + staff.helpers.map(helper).join('') + '</ul>' : '') +
    '<div class="hp-staff-add"><label>Supporting congregation<select data-support-choice><option value="">Choose a congregation</option>' +
    '<optgroup label="Invited congregations">' + options.invited.join('') + '</optgroup><optgroup label="Volunteer-only ministry backup">' + reserve.join('') + '</optgroup></select></label>' +
    '<label>Publishers coming to help<input type="number" min="1" max="100000" step="1" data-support-count></label></div>' +
    '<label class="hp-support-date" hidden><input type="checkbox" data-support-date> I confirmed this congregation is available in Denver on this service date.</label>' +
    '<button type="button" class="btn primary" data-action="add-support" disabled>Add to this group</button>' +
    '<button type="button" class="btn outline" data-action="pending-support" hidden>Pair with turnout pending</button><p data-support-note role="status"></p></div>';
}
