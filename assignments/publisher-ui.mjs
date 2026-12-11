import {publisherMeetings, publisherPool, publisherLabel, roleLabel} from './publisher-planning.mjs';

export function mountPublisherPlanning(root, roster, esc) {
  const sorted = [...roster].sort((a,b) => a.name.localeCompare(b.name));
  const options = sorted.filter(c => c.planningRole !== 'volunteer-only');
  const reserves = sorted.filter(c => c.planningRole === 'volunteer-only');
  const selected = new Set();
  root.innerHTML = `<h2>Publisher coverage</h2>
    <p>Plan for 50 publishers in field ministry per delegate group. Allow 50 more when the group also needs hospitality. These figures use congregation publisher counts. Confirm attendance with each congregation.</p>
    <details open><summary>Coverage by meeting location and service day</summary><div data-meetings></div></details>
    <details><summary>Try a combination</summary><p>Compare congregations before saving an assignment.</p>
      <div class="publisher-picker"><label>Congregation<select data-choice><option value="">Choose a congregation</option>${options.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(publisherLabel(c))}</option>`).join('')}</select></label>
      <button class="btn outline" data-add type="button">Add to comparison</button>
      <label>Delegate groups<input data-groups type="number" value="1" min="1" max="1000" step="1"></label></div>
      <ul data-chosen></ul><p data-result role="status"></p></details>
    <details class="reserve-section"><summary>Volunteer only · on call (${reserves.length})</summary>
    <p>These congregations can help with field ministry when requested. Their publishers are listed separately from meeting coverage.</p>
    <ul>${reserves.map(c => `<li>${esc(c.name)} · ${esc(publisherLabel(c))}</li>`).join('')}</ul></details>`;
  const $ = selector => root.querySelector(selector);
  function preview() {
    const list = options.filter(c => selected.has(c.id));
    $('[data-chosen]').innerHTML = list.map(c => `<li>${esc(c.name)} · ${esc(publisherLabel(c))} <button class="text-button" type="button" data-remove="${esc(c.id)}" aria-label="Remove ${esc(c.name)} from comparison">Remove</button></li>`).join('');
    $('[data-add]').disabled = !$('[data-choice]').value || selected.has($('[data-choice]').value);
    const groups = $('[data-groups]').valueAsNumber;
    const status = $('[data-result]');
    if (!Number.isInteger(groups) || groups < 1 || groups > 1000) {status.textContent = 'Enter 1 to 1,000 delegate groups.'; return;}
    if (!list.length) {status.textContent = 'Choose congregations to compare their combined publisher count.'; return;}
    const p = publisherPool(list, groups);
    status.textContent = p.publishers + ' known publishers. ' +
      (p.ministryGap ? p.ministryGap + ' more needed for ministry.' : 'Ministry target met.') + ' ' +
      (p.combinedGap ? p.combinedGap + ' more needed to cover ministry and hospitality together.' : 'Ministry and hospitality targets both met.') +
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
      '<div class="publisher-scroll"><table><thead><tr><th>Meeting location / day</th><th>Congregations</th><th>Known publishers</th><th>Ministry · 50</th><th>With hospitality · 100</th></tr></thead><tbody>' +
      rows.map(row => `<tr><th scope="row">${esc(row.name)}<small>${esc(row.day)}</small></th><td>${row.primary.map(member).join('<br>')}${row.reserve.length ? '<div class="reserve-tag">On call: ' + row.reserve.map(member).join('<br>') + '</div>' : ''}</td><td><strong>${row.publishers}</strong>${row.pending.length ? '<small>Partial count</small>' : ''}</td><td>${gap(row.ministryGap)}</td><td>${gap(row.combinedGap)}</td></tr>`).join('') + '</tbody></table></div>';
  };
}
