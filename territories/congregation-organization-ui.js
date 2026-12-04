import { buildCongregationOrganization } from './congregation-organization-model.js?v=congregation-organize-20261204-1';
import { congregationTerritoryPrefix, nextAvailableTerritoryName } from './congregation-names.js?v=congregation-organize-20261204-1';

const text = value => String(value ?? '').trim();
const key = value => text(value).normalize('NFKC').replace(/\s+/g, ' ').toLocaleUpperCase('en-US');
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const owner = version => text(version?.territory?.congregation || version?.congregation);
const count = value => Number(value || 0).toLocaleString();
const savedDate = version => Number(version?.time) > 0 ? new Date(Number(version.time)).toLocaleString() : 'Saved time unavailable';
const isLocation17 = hall => text(hall?.id) === '17' || text(hall?.number) === '17';

/** Load, review, then explicitly commit congregation changes through the host. */
export function createCongregationOrganizer(host) {
  const trigger = document.getElementById('organizeCongregationsButton');
  let dialog, review, proposal, busy = false;
  const selected = new Set(), choices = new Map();
  const element = id => dialog?.querySelector(`#${id}`);
  const groupVersions = index => [...(review?.groups?.[index]?.versions || [])]
    .sort((a, b) => Number(b.time || 0) - Number(a.time || 0) || text(b.id).localeCompare(text(a.id)));
  const chosen = index => groupVersions(index).find(version => version.id === choices.get(index)) || groupVersions(index)[0];
  const usable = version => version && !version.error && text(version.territory?.id) && owner(version);
  const visible = index => {
    const filter = element('congregationOrganizationFilter')?.value || '';
    return !filter || key(owner(chosen(index))) === key(filter);
  };

  function status(message = '', error = false) {
    const target = element('congregationOrganizationStatus');
    target.textContent = message; target.dataset.error = String(error);
    target.setAttribute('role', error ? 'alert' : 'status');
  }
  function setBusy(value) {
    busy = value;
    element('congregationOrganizationFields').disabled = value;
    element('congregationOrganizationClose').disabled = value;
    element('congregationOrganizationSave').disabled = value;
    element('congregationOrganizationCancelReview').disabled = value;
    dialog.setAttribute('aria-busy', String(value));
  }
  function report(error) {
    const message = error?.message || String(error);
    status(message, true); host.message?.(message, true);
  }
  function congregationNames() {
    const names = new Map();
    for (const value of [...(review.names || []), review.congregation,
      ...(review.workspaces || []).map(workspace => workspace.congregation), ...(review.versions || []).map(owner)]) {
      if (text(value) && !names.has(key(value))) names.set(key(value), text(value));
    }
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }
  function options(names, placeholder = '') {
    return (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') + names.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
  }
  function updateSelectedCount() {
    const hidden = [...selected].filter(index => !visible(index)).length;
    element('congregationOrganizationSelectedCount').textContent = `${count(selected.size)} selected${hidden ? ` (${count(hidden)} hidden by the filter)` : ''}`;
    element('congregationOrganizationReviewMove').disabled = busy || !selected.size;
  }
  function addressList(version) {
    const houses = version?.houses || [];
    return `<details class="organization-addresses"><summary>View all ${count(houses.length)} addresses</summary>${houses.length ? `<ol>${houses.map(house => `<li><span>${esc(house.address || house.baseAddress || 'Address unavailable')}${text(house.unit) ? ` <small>Unit ${esc(house.unit)}</small>` : ''}</span>${house.avoid ? '<strong>Do not call</strong>' : house.included === false ? '<small>Excluded</small>' : ''}</li>`).join('')}</ol>` : '<p>No addresses in this saved version.</p>'}</details>`;
  }
  function renderRows() {
    const rows = (review.groups || []).map((group, index) => {
      if (!visible(index)) return '';
      const version = chosen(index), versions = groupVersions(index);
      if (!version) return '';
      const avoid = (version.houses || []).filter(house => house.avoid).length;
      const stamp = savedDate(version);
      return `<article class="organization-territory" data-organization-group="${index}">
        <label class="organization-pick"><input type="checkbox" data-organization-select="${index}" ${selected.has(index) ? 'checked' : ''} ${usable(version) ? '' : 'disabled'}><span><strong>${esc(version.territory?.name || 'Unnamed territory')}</strong><small>Recorded under ${esc(owner(version) || 'Unknown congregation')}</small></span></label>
        <div class="organization-version"><label for="organizationVersion${index}">Saved version</label><select id="organizationVersion${index}" data-organization-version="${index}">${versions.map((item, position) => `<option value="${esc(item.id)}" ${item.id === version.id ? 'selected' : ''}>${position === 0 ? 'Newest — ' : ''}${esc(item.sourceName || item.source || 'Saved work')} • ${esc(owner(item) || 'Unknown congregation')} • ${esc(savedDate(item))} • ${count(item.houses?.length)} addresses${item.error ? ' • unavailable' : ''}</option>`).join('')}</select><small>${esc(stamp)} • ${count(version.houses?.length)} addresses${avoid ? ` • ${count(avoid)} do not call` : ''}</small></div>
        ${version.error ? `<p class="organization-error">${esc(version.error)}</p>` : !owner(version) ? '<p class="organization-error">This territory needs a source congregation before it can be moved.</p>' : ''}
        ${addressList(version)}
      </article>`;
    }).join('');
    element('congregationOrganizationRows').innerHTML = rows || '<p class="organization-empty">No saved territories match this filter. You can still start a congregation fresh below.</p>';
    updateSelectedCount();
  }
  function renderLoaded() {
    const names = congregationNames();
    element('congregationOrganizationHeading').textContent = `${review.hall.number || review.hall.id} — ${review.hall.name || 'Meeting location'}`;
    element('congregationOrganizationFilter').innerHTML = options(names, 'All congregations');
    element('congregationOrganizationDestination').innerHTML = options(names, 'Choose the destination congregation');
    element('congregationOrganizationResetCongregation').innerHTML = options(names);
    const current = names.find(name => key(name) === key(review.congregation));
    if (current) element('congregationOrganizationResetCongregation').value = current;
    element('congregationOrganizationNotice').innerHTML = isLocation17(review.hall)
      ? '<strong>Keep the earlier Northglenn territories first.</strong> If they are currently listed under Eastlake Spanish, select those territories below and move them to Northglenn. After saving that separation, you can start Eastlake Spanish fresh. Open each address list to identify the right territories.'
      : '<strong>Separate the territories before starting a congregation fresh.</strong> Move territories to the congregation they belong to first. Open each address list to identify the right territories, then review the destination before saving.';
    element('congregationOrganizationRename').checked = false;
    element('congregationOrganizationEdit').hidden = false;
    element('congregationOrganizationPreview').hidden = true;
    element('congregationOrganizationBody').hidden = false;
    renderRows();
  }
  async function reload() {
    if (busy) return;
    ensureDialog(); setBusy(true); status('Loading saved territories and congregation workspaces…');
    proposal = null; selected.clear(); choices.clear();
    element('congregationOrganizationBody').hidden = true;
    let loaded = false;
    try {
      review = await host.load();
      if (!review?.hall?.id || !Array.isArray(review.workspaces) || !Array.isArray(review.versions)) throw Error('The congregation review could not be loaded. Close this window and try again.');
      renderLoaded(); status('Choose the earlier territories that belong to another congregation, then review the move.');
      loaded = true;
    } catch (error) { report(error); }
    finally { setBusy(false); updateSelectedCount(); }
    return loaded;
  }
  function preview(result, kind) {
    proposal = { result, kind };
    const moves = result.organization.moves || [], resets = result.organization.resets || [];
    const content = [];
    if (kind === 'move') {
      content.push(`<h3>Review ${count(moves.length)} territor${moves.length === 1 ? 'y' : 'ies'}</h3><p>Each selected territory and its addresses will be saved under the destination congregation shown here.</p><div class="organization-table-scroll"><table><thead><tr><th>Current territory</th><th>Recorded under</th><th>Destination</th><th>Saved name</th></tr></thead><tbody>${moves.map(move => `<tr><td>${esc(move.fromName)}</td><td>${esc(move.fromCongregation)}</td><td>${esc(move.congregation)}</td><td>${esc(move.name)}</td></tr>`).join('')}</tbody></table></div>`);
    } else {
      const name = resets[0]?.congregation || '';
      const original = review.workspaces.find(workspace => key(workspace.congregation) === key(name));
      const retained = result.drafts.find(workspace => key(workspace.congregation) === key(name));
      const reviewedIds = new Set(resets[0]?.versionIds || []), territoryNames = new Map(), territoryIds = new Set();
      for (const territory of [...(original?.territories || []), ...review.versions.filter(version => reviewedIds.has(version.id)).map(version => version.territory)]) {
        territoryIds.add(text(territory.id));
        territoryNames.set(JSON.stringify([text(territory.id), text(territory.name)]), text(territory.name) || 'Unnamed territory');
      }
      const reminder = isLocation17(review.hall) && key(name).includes('EASTLAKE')
        ? 'Move any older Northglenn territories to Northglenn before saving this reset.'
        : 'Move any territories that belong to another congregation before saving this reset.';
      content.push(`<h3>Start ${esc(name)} fresh?</h3><p>This clears <strong>${count(result.summary.removedAddresses)} unique visitable addresses</strong> and <strong>${count(territoryIds.size)} territories</strong> represented in this congregation’s current work and reviewed earlier saved copies. Excluded addresses and the congregation boundary are also cleared from the workspace. Earlier territory copies will leave the active saved-territory list.</p><p><strong>${count(retained?.houses?.filter(house => house.avoid).length)} do-not-call addresses will stay protected.</strong> ${reminder}</p>${territoryNames.size ? `<details class="organization-addresses" open><summary>Territory names included in this reset</summary><ul>${[...territoryNames.values()].map(value => `<li>${esc(value)}</li>`).join('')}</ul></details>` : '<p>No current or earlier saved territories are included; only this congregation’s address workspace will be cleared.</p>'}`);
    }
    content.push(`<h4>Workspaces after saving</h4><div class="organization-table-scroll"><table><thead><tr><th>Congregation</th><th>Territories</th><th>Addresses</th><th>Do not call</th></tr></thead><tbody>${result.drafts.map(draft => `<tr><td>${esc(draft.congregation)}</td><td>${count(draft.territories.length)}</td><td>${count(draft.houses.length)}</td><td>${count(draft.houses.filter(house => house.avoid).length)}</td></tr>`).join('')}</tbody></table></div><p class="organization-backup-note">Recovery backups of the affected workspaces are saved with this change. Existing names are kept unless you selected renaming.</p>`);
    element('congregationOrganizationPreviewContent').innerHTML = content.join('');
    element('congregationOrganizationSave').textContent = kind === 'move' ? 'Save separation' : 'Start fresh';
    element('congregationOrganizationEdit').hidden = true;
    element('congregationOrganizationPreview').hidden = false;
    status('Review the destination, names, and counts before saving.');
    element('congregationOrganizationCancelReview').focus();
  }
  function reviewMove() {
    try {
      const destination = text(element('congregationOrganizationDestination').value);
      if (!selected.size) throw Error('Select at least one territory to move.');
      if (!destination) throw Error('Choose the congregation these territories belong to.');
      const chosenVersions = [...selected].map(index => ({ index, version: chosen(index) }));
      const movingIds = new Set(chosenVersions.map(({ version }) => text(version.territory?.id)));
      const target = review.workspaces.find(workspace => key(workspace.congregation) === key(destination));
      const reserved = (target?.territories || []).filter(territory => !movingIds.has(text(territory.id))).map(territory => ({ ...territory }));
      const rename = element('congregationOrganizationRename').checked;
      const prefix = congregationTerritoryPrefix(review.hall, destination);
      const moves = chosenVersions.map(({ index, version }) => {
        const move = { versionId: version.id, relatedVersionIds: groupVersions(index).map(item => item.id), congregation: destination };
        if (rename) {
          move.name = nextAvailableTerritoryName(prefix, reserved, { congregation: destination });
          reserved.push({ name: move.name, congregation: destination });
        }
        return move;
      });
      const result = buildCongregationOrganization({ ...review, hallId: review.hall.id,
        operationId: globalThis.crypto.randomUUID(), moves, resets: [] });
      preview(result, 'move');
    } catch (error) { report(error); }
  }
  function reviewReset() {
    try {
      const congregation = text(element('congregationOrganizationResetCongregation').value);
      if (!congregation) throw Error('Choose the congregation to start fresh.');
      const versionIds = review.versions.filter(version => key(owner(version)) === key(congregation)).map(version => version.id);
      const result = buildCongregationOrganization({ ...review, hallId: review.hall.id,
        operationId: globalThis.crypto.randomUUID(), moves: [], resets: [{ congregation, versionIds }] });
      preview(result, 'reset');
    } catch (error) { report(error); }
  }
  async function save() {
    if (!proposal || busy) return;
    setBusy(true); status('Saving the reviewed changes and recovery backups…');
    try {
      const current = proposal;
      await host.save(current.result, review);
      const message = current.kind === 'move' ? 'Territories saved under their congregation names.' : 'The congregation is ready for a fresh address upload. Do-not-call addresses were kept.';
      proposal = null; host.message?.(message, false);
      setBusy(false); const loaded = await reload();
      if (loaded) status(message);
    } catch (error) { report(error); }
    finally { setBusy(false); }
  }
  function close() {
    if (busy || !dialog?.open) return;
    dialog.close(); trigger?.focus();
  }
  async function open() {
    ensureDialog();
    if (busy) return;
    if (!dialog.open) dialog.showModal();
    await reload();
  }
  function ensureDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog'); dialog.id = 'congregationOrganizerDialog'; dialog.className = 'congregation-organizer';
    dialog.setAttribute('aria-labelledby', 'congregationOrganizationTitle');
    dialog.innerHTML = `<header class="organization-header"><div><h2 id="congregationOrganizationTitle">Organize territories by congregation</h2><p id="congregationOrganizationHeading"></p></div><button type="button" class="btn outline" id="congregationOrganizationClose" aria-label="Close congregation organizer">Close</button></header>
      <p id="congregationOrganizationStatus" role="status" aria-live="polite"></p>
      <div id="congregationOrganizationBody" hidden><div class="organization-notice" id="congregationOrganizationNotice"></div>
      <div id="congregationOrganizationEdit"><fieldset id="congregationOrganizationFields"><section><h3>1. Move territories to their congregation</h3><div class="organization-toolbar"><label>Show territories recorded under<select id="congregationOrganizationFilter"></select></label><div><button type="button" class="btn outline" id="congregationOrganizationSelectShown">Select all shown</button><button type="button" class="btn outline" id="congregationOrganizationClearSelection">Clear selection</button><span id="congregationOrganizationSelectedCount" aria-live="polite"></span></div></div><div id="congregationOrganizationRows"></div>
      <div class="organization-destination"><label>Destination congregation<select id="congregationOrganizationDestination"></select></label><label class="organization-check"><input type="checkbox" id="congregationOrganizationRename"> Rename selected territories using the destination congregation prefix</label><small>Leave renaming unchecked to keep the earlier territory names.</small><button type="button" class="btn primary" id="congregationOrganizationReviewMove">Review separation</button></div></section>
      <section class="organization-reset"><h3>2. Start one congregation fresh</h3><p>After saving the older territories under their congregation, clear the new address uploads and territories you want to redo. Do-not-call addresses remain protected.</p><label>Congregation to start fresh<select id="congregationOrganizationResetCongregation"></select></label><button type="button" class="btn outline" id="congregationOrganizationReviewReset">Review start fresh</button></section></fieldset></div>
      <section id="congregationOrganizationPreview" hidden><div id="congregationOrganizationPreviewContent"></div><div class="organization-actions"><button type="button" class="btn outline" id="congregationOrganizationCancelReview">Back to selection</button><button type="button" class="btn save" id="congregationOrganizationSave">Save separation</button></div></section></div>`;
    const style = document.createElement('style');
    style.textContent = `.congregation-organizer{box-sizing:border-box;width:min(980px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;border:1px solid #bdcbd8;border-radius:16px;padding:22px;color:#17364c;background:#fff;box-shadow:0 20px 70px #08233455}.congregation-organizer::backdrop{background:#0b2334aa}.congregation-organizer [hidden]{display:none!important}.organization-header,.organization-actions{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.organization-header h2{margin:0;font-size:21px}.organization-header p{margin:5px 0 0}.congregation-organizer h3{font-size:17px;margin:20px 0 10px}.congregation-organizer h4{font-size:15px;margin:20px 0 10px}.congregation-organizer p,.congregation-organizer label,.congregation-organizer small{line-height:1.45}.congregation-organizer label{display:block;font-weight:600}.congregation-organizer select{display:block;width:100%;box-sizing:border-box;min-height:38px;padding:7px;border:1px solid #b9c9d6;border-radius:7px;background:#fff;margin-top:5px;color:inherit}.congregation-organizer fieldset{border:0;padding:0;margin:0;min-width:0}.organization-notice{padding:12px 14px;border:1px solid #dfca92;background:#fffae9;border-radius:9px;line-height:1.5}.organization-notice strong{display:block}.organization-toolbar{display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin:12px 0}.organization-toolbar>label{flex:1;min-width:210px}.organization-toolbar>div{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.organization-toolbar .btn{font-size:12px}.organization-territory{border:1px solid #d1dde6;border-radius:10px;padding:13px;margin:10px 0;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}.organization-pick{display:flex!important;gap:10px;align-items:flex-start}.organization-pick input,.organization-check input{width:18px;height:18px;flex:none;margin-top:3px}.organization-pick strong,.organization-pick small,.organization-version small{display:block}.organization-pick small,.organization-version small{font-size:12px;font-weight:400;color:#536879}.organization-version label{font-size:12px}.organization-addresses,.organization-error{grid-column:1/-1}.organization-addresses summary{cursor:pointer;color:#275f85;font-weight:600;font-size:13px;padding:5px 0}.organization-addresses ol{max-height:280px;overflow:auto;margin:7px 0;padding-left:28px}.organization-addresses li{font-size:13px;padding:5px 3px}.organization-addresses li strong{margin-left:10px;color:#a52736;font-size:12px}.organization-addresses li small{margin-left:6px}.organization-destination{display:grid;gap:10px;padding:14px;border-radius:10px;background:#edf5fb;margin-top:16px}.organization-check{display:flex!important;gap:8px;align-items:flex-start}.organization-destination>.btn{justify-self:start}.organization-reset{margin-top:23px;border-top:1px solid #d1dde6;padding-top:2px}.organization-reset select{max-width:430px;margin-bottom:12px}.organization-table-scroll{overflow-x:auto}.congregation-organizer table{border-collapse:collapse;width:100%;font-size:13px;text-align:left}.congregation-organizer th,.congregation-organizer td{padding:10px 8px;border-bottom:1px solid #d5e0e8;vertical-align:top}.congregation-organizer th{background:#eef4f8}.organization-backup-note{font-size:13px;color:#506576}.organization-actions{margin-top:20px;justify-content:flex-end}#congregationOrganizationStatus{font-size:13px;min-height:18px}#congregationOrganizationStatus[data-error=true],.organization-error{color:#a12736}#congregationOrganizationSelectedCount{font-size:12px}.organization-empty{padding:15px;background:#f5f8fa;border-radius:9px}@media(max-width:600px){.congregation-organizer{padding:15px}.organization-header h2{font-size:18px}.organization-territory{grid-template-columns:1fr}.organization-toolbar>div{width:100%}.organization-actions{flex-wrap:wrap}.organization-actions .btn{flex:1}.organization-header>.btn{font-size:12px}}`;
    document.head.appendChild(style); document.body.appendChild(dialog);
    element('congregationOrganizationClose').addEventListener('click', close);
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => { proposal = null; trigger?.focus(); });
    dialog.addEventListener('change', event => {
      const target = event.target;
      if (target.dataset.organizationSelect != null) {
        const index = Number(target.dataset.organizationSelect);
        target.checked ? selected.add(index) : selected.delete(index); updateSelectedCount();
      } else if (target.dataset.organizationVersion != null) {
        const index = Number(target.dataset.organizationVersion); choices.set(index, target.value);
        if (!usable(chosen(index))) selected.delete(index);
        renderRows(); element(`organizationVersion${index}`)?.focus();
      } else if (target.id === 'congregationOrganizationFilter') renderRows();
    });
    element('congregationOrganizationSelectShown').addEventListener('click', () => {
      (review.groups || []).forEach((group, index) => { if (visible(index) && usable(chosen(index))) selected.add(index); }); renderRows();
    });
    element('congregationOrganizationClearSelection').addEventListener('click', () => { selected.clear(); renderRows(); });
    element('congregationOrganizationReviewMove').addEventListener('click', reviewMove);
    element('congregationOrganizationReviewReset').addEventListener('click', reviewReset);
    element('congregationOrganizationCancelReview').addEventListener('click', () => {
      proposal = null; element('congregationOrganizationPreview').hidden = true; element('congregationOrganizationEdit').hidden = false; status('Adjust the selection, destination, or naming before reviewing again.');
    });
    element('congregationOrganizationSave').addEventListener('click', save);
  }
  trigger?.addEventListener('click', open);
  return Object.freeze({ open, close, reload });
}
