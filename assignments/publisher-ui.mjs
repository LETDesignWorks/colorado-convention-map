import {publisherMeetings, publisherPool, publisherLabel, roleLabel} from './publisher-planning.mjs?v=backup-20261210';

export function mountPublisherPlanning(root, roster, esc) {
  const sorted = [...roster].sort((a,b) => a.name.localeCompare(b.name));
  const options = sorted.filter(c => c.planningRole !== 'volunteer-only');
  const reserves = sorted.filter(c => c.planningRole === 'volunteer-only');
  const selected = new Set();
  const option = c => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(publisherLabel(c))}</option>`;
  root.innerHTML = `<h2>Publisher coverage</h2>
    <p>Plan for 50 publishers in field ministry per delegate group. Allow 50 more when the group also needs hospitality. These figures use congregation publisher counts. Confirm attendance with each congregation.</p>
    <details open><summary>Coverage by meeting location and service day</summary><div data-meetings></div></details>
    <details><summary>Try a combination</summary><p>Compare congregations before saving an assignment.</p>
      <div class="publisher-picker"><label>Congregation<select data-choice><option value="">Choose a congregation</option><optgroup label="Primary congregations">${options.map(option).join('')}</optgroup><optgroup label="Volunteer only · add as backup">${reserves.map(option).join('')}</optgroup></select></label>
      <button class="btn outline" data-add type="button">Add to comparison</button>
      <label>Delegate groups<input data-groups type="number" value="1" min="1" max="1000" step="1"></label><label data-backup-label hidden>Backup helpers available<input data-backup type="number" min="0" step="1" placeholder="All selected"></label></div>
      <ul data-chosen></ul><p data-result role="status"></p></details>
    <details class="reserve-section"><summary>Volunteer only · on call (${reserves.length})</summary>
    <p>To plan for backup, assign a volunteer-only congregation to the meeting location and choose its service day. The coverage row then shows how many backup publishers could help with ministry. Hospitality still draws from the primary congregations.</p>
    <ul>${reserves.map(c => `<li>${esc(c.name)} · ${esc(publisherLabel(c))}</li>`).join('')}</ul></details>`;
  const $ = selector => root.querySelector(selector);
  function preview() {
    const list = sorted.filter(c => selected.has(c.id));
    const hasBackup = list.some(c => c.planningRole === 'volunteer-only');
    $('[data-backup-label]').hidden = !hasBackup;
    if (!hasBackup) $('[data-backup]').value = '';
    $('[data-chosen]').innerHTML = list.map(c => `<li class="${c.planningRole === 'volunteer-only' ? 'reserve-tag' : ''}">${c.planningRole === 'volunteer-only' ? 'Backup · ' : ''}${esc(c.name)} · ${esc(publisherLabel(c))} <button class="text-button" type="button" data-remove="${esc(c.id)}" aria-label="Remove ${esc(c.name)} from comparison">Remove</button></li>`).join('');
    $('[data-add]').disabled = !$('[data-choice]').value || selected.has($('[data-choice]').value);
    const groups = $('[data-groups]').valueAsNumber;
    const status = $('[data-result]');
    if (!Number.isInteger(groups) || groups < 1 || groups > 1000) {status.textContent = 'Enter 1 to 1,000 delegate groups.'; return;}
    if (!list.length) {status.textContent = 'Choose congregations to compare their combined publisher count.'; return;}
    const input = $('[data-backup]');
    const limit = input.value === '' && !input.validity.badInput ? null : input.valueAsNumber;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) {status.textContent = 'Enter a whole number of backup helpers, or leave it blank.'; return;}
    const p = publisherPool(list, groups, limit);
    const ministryGap = p.ministryGapWithBackup, combinedGap = p.combinedGapWithBackup;
    status.textContent = p.publishers + ' known publishers' + (hasBackup ? ' in the primary congregations. ' + p.backupUsed + ' backup publishers applied to field ministry. ' : '. ') +
      (ministryGap ? ministryGap + ' more needed for ministry.' : 'Ministry target met.') + ' ' +
      (combinedGap ? combinedGap + ' more needed to cover ministry and hospitality together.' : 'Ministry and hospitality targets both met.') +
      (p.pending.length ? ' Awaiting verification for ' + p.pending.map(c => c.name).join(', ') + '.' : '');
  }
  root.addEventListener('click', event => {
    if (event.target.closest('[data-add]') && $('[data-choice]').value) {
      selected.add($('[data-choice]').value); $('[data-choice]').value = ''; preview();
    }
    const remove = event.target.closest('[data-remove]');
    if (remove) {selected.delete(remove.dataset.remove); preview();}
  });
  $('[data-choice]').addEventListener('change', preview);
  $('[data-groups]').addEventListener('input', preview);
  $('[data-backup]').addEventListener('input', preview);
  preview();
  return function update(report, available) {
    const target = $('[data-meetings]');
    if (!available) {target.textContent = 'Waiting for saved assignments and service days.'; return;}
    const rows = publisherMeetings(report.records);
    if (!rows.length) {target.textContent = report.sharedReady ? 'Assign a congregation to a meeting location to see its coverage here.' : 'No meeting assignments in the cached data. Reconnect to load the current plan.'; return;}
    const gap = n => n ? n + ' more needed' : 'Target met';
    const member = c => esc(c.name) + ' · ' + esc(publisherLabel(c));
    target.innerHTML = (report.sharedReady ? '' : '<p>Showing cached assignments. Reconnect to refresh.</p>') +
      '<p>Each row compares the assigned congregations with one delegate group. Use the comparison below for multiple groups. Congregations awaiting a service day appear separately.</p>' +
      '<div class="publisher-scroll"><table><thead><tr><th>Meeting location / day</th><th>Congregations</th><th>Known publishers</th><th>Ministry · 50</th><th>With hospitality · 100</th><th>If assigned backups help</th></tr></thead><tbody>' +
      rows.map(row => `<tr><th scope="row">${esc(row.name)}<small>${esc(row.day)}</small></th><td>${row.primary.map(member).join('<br>')}${row.reserve.length ? '<div class="reserve-tag">On call: ' + row.reserve.map(member).join('<br>') + '</div>' : ''}</td><td><strong>${row.publishers}</strong>${row.pending.length ? '<small>Partial count</small>' : ''}</td><td>${gap(row.ministryGap)}</td><td>${gap(row.combinedGap)}</td><td>${row.reserve.length ? row.backupUsed + ' for ministry<small>Ministry: ' + gap(row.ministryGapWithBackup) + '</small><small>With hospitality: ' + gap(row.combinedGapWithBackup) + '</small>' : 'No backup assigned'}</td></tr>`).join('') + '</tbody></table></div>';
  };
}
