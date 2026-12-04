import {checkoutRoster} from './territory-checkout-model.js?v=checkout-20261023-51';
import { scanDuplicateAddresses, cleanDuplicateAddresses, duplicateSummary, duplicateReviewWorkspace } from './address-duplicates.js?v=territories-20261023-50';
import { scanBoundaryDuplicateAddresses, cleanBoundaryDuplicateAddresses, duplicateBoundaryGeometry, suppressRemovedAddresses } from './boundary-address-duplicates.js?v=congregation-organize-20261204-1';
import { withSessionTerritories, filterCongregationGroups, scopedLibraryRecords, filterCongregationSourceRecords, congregationKey, versionCongregation } from './meeting-session-model.js?v=congregation-organize-20261204-1';
import { boundaryMembership, fillBoundaryMembership } from './territory-membership.js?v=congregation-organize-20261204-1';
import { assembleMeetingSession, sessionContentStamp } from './meeting-session-model.js?v=congregation-organize-20261204-1';
import { collectSavedTerritories } from './saved-territories-model.js?v=congregation-organize-20261204-1';
import { groupTerritoriesByName } from './backup-merge-model.js?v=congregation-organize-20261204-1';
import { datedWorkName } from './library-management-model.js?v=congregation-organize-20261204-1';

export function createMeetingSessionManager(host) {
  let busy = false, duplicateTicket = null, duplicateSequence = 0, boundaryUndo = null;
  function libraryGroups(workspace, groups, records) {
    if (workspace.sessionScope !== 'congregation') return groupTerritoriesByName(groups, records, workspace.hallId);
    const filtered = filterCongregationGroups(groups, workspace.congregation);
    return groupTerritoriesByName(filtered, scopedLibraryRecords(records, filtered, workspace.congregation), workspace.hallId, new Map(), workspace.congregation);
  }
  function assertSelectedCongregation(workspace, version) {
    if (workspace.sessionScope === 'congregation' && version && congregationKey(versionCongregation(version)) !== congregationKey(workspace.congregation)) {
      throw Error('This territory belongs to another congregation. Select its congregation before opening it.');
    }
  }
  function sourceRecords(workspace, records) {
    return workspace.sessionScope === 'congregation' ? filterCongregationSourceRecords(records, workspace.congregation) : records;
  }
  function guard() {
    if (!host.isAdmin() || host.status() !== 'ready') throw new Error('Sign in and wait for saved records to finish loading. Your session has not been changed.');
  }
  function boundaryGuard() {
    if (!host.isAdmin()) throw new Error('Sign in as an administrator to review or remove duplicate addresses.');
    if (!host.capture().hallId) throw new Error('Select a meeting place first.');
  }
  async function prepare(selected = null) {
    guard();
    const workspace = host.capture(), stamp = sessionContentStamp(workspace);
    assertSelectedCongregation(workspace, selected);
    const records = host.records();
    const startingScope = host.context?.();
    const current = () => host.isAdmin() && (host.context ? JSON.stringify(startingScope) === JSON.stringify(host.context()) : stamp === sessionContentStamp(host.capture()));
    const library = await collectSavedTerritories({ records: sourceRecords(workspace, records), hallId: workspace.hallId, readSnapshot: host.readSnapshot, isCurrent: current });
    if (!current() || stamp !== sessionContentStamp(host.capture())) throw new Error('Your session changed while the saved territories were loading. Nothing was replaced; try again.');
    if (workspace.sessionScope === 'congregation' && library.issues.length) throw new Error('Some saved territory records for this congregation could not be read. Refresh the saved library before saving; existing work is unchanged.');
    const groups = libraryGroups(workspace, library.groups, records);
    const base = workspace.sessionScope === 'congregation' ? null : host.readBase?.(workspace) || null;
    const draft = assembleMeetingSession(workspace, groups, { base, selected });
    return { draft, stamp, groups, sourceVersionIds: groups.map(g => (g.versions.find(v => v.id === g.keptVersionId) || g.versions[0]).id) };
  }
  async function run(action) {
    if (busy) throw new Error('A session operation is already running.');
    busy = true; host.loading?.(true);
    try { await host.paint?.(); return await action(); }
    finally { busy = false; host.loading?.(false); }
  }

  // Read-only register: use library keep choices plus current edits, not every backup.
  async function registerSnapshot(options = {}) {
    return run(async () => {
      guard();
      const workspace = host.capture(), stamp = sessionContentStamp(workspace), records = host.records();
      if (!workspace.hallId) throw Error('Select a meeting place first.');
      if (workspace.editing) throw Error('Finish or cancel the current boundary edit before printing the register.');
      const hall = { ...host.hall() };
      const current = () => host.isAdmin() && stamp === sessionContentStamp(host.capture()) && duplicateRecordsUnchanged(records);
      const library = await collectSavedTerritories({records:sourceRecords(workspace, records), hallId:workspace.hallId, readSnapshot:host.readSnapshot, isCurrent:current});
      if (!current()) throw Error('The session or saved records changed while loading. Create the sheet again.');
      if (library.issues.length) throw Error('Some saved territory records could not be read. Refresh the saved territory library before printing a complete register.');
      const groups = withSessionTerritories(libraryGroups(workspace, library.groups, records), workspace, host.turf);
      return checkoutRoster(hall, groups, workspace.sessionScope === 'congregation' ? { ...options, congregation: workspace.congregation } : options);
    });
  }

  async function preflightDuplicates(draft) {
    const report = scanDuplicateAddresses(draft.houses, draft.territories);
    if (report.groups.some(g => g.confirmed && !g.safe)) throw new Error('The same address appears in multiple territories. Use Scan all territories for this meeting place, choose which territory keeps it, then SAVE YOUR WORK again.');
    let result = draft;
    if (report.safe) {
      if (!await host.confirm(`Found ${report.safe} repeated address record(s). Combine matching houses before saving? Separate apartment units, avoid/excluded status and source information will be kept. Cancel leaves the session unsaved and unchanged.`)) return null;
      result = cleanDuplicateAddresses(draft).draft;
    }
    const uncertain = scanDuplicateAddresses(result.houses,result.territories).groups;
    if (uncertain.length && !await host.confirm(`${uncertain.length} possible same-address group(s) have different or missing map locations, ZIP codes or unit information. They have NOT been combined. Save them as separate records for now? Cancel to review them with Scan all territories for this meeting place.`)) return null;
    return result;
  }
  function duplicateRecordsUnchanged(saved) {
    const now=host.records();
    return saved.size===now.size && [...saved].every(([id,value])=>now.get(id)===value);
  }
  async function reviewDuplicates(version = null) {
    return run(async () => {
      guard(); const workspace=host.capture(), stamp=sessionContentStamp(workspace), records=host.records();
      assertSelectedCongregation(workspace, version);
      if(workspace.editing) throw new Error('Finish or cancel the current boundary edit before reviewing duplicate addresses.');
      const current=()=>host.isAdmin() && stamp===sessionContentStamp(host.capture());
      const library=await collectSavedTerritories({records:sourceRecords(workspace,records),hallId:workspace.hallId,readSnapshot:host.readSnapshot,isCurrent:current});
      if(!current()||!duplicateRecordsUnchanged(records)) throw new Error('The session or saved records changed while scanning. Scan again; nothing was changed.');
      if(library.issues.length) throw new Error('Some saved territories could not be read. Refresh the saved library before doing a complete duplicate scan.');
      const groups=withSessionTerritories(libraryGroups(workspace,library.groups,records),workspace,host.turf)
        .map(group => ({ ...group, versions: group.versions.map(candidate => candidate.source === 'session' ? candidate : suppressRemovedAddresses(candidate, workspace.addressDuplicateRemovals)) }));
      const draft=duplicateReviewWorkspace(workspace,groups,{selected:version,base:workspace.sessionScope === 'congregation' ? null : suppressRemovedAddresses(host.readBase?.(workspace)||null,workspace.addressDuplicateRemovals)});
      // The legacy review builder produces a complete meeting-place draft. Its
      // input was congregation-filtered here, so retain that narrower scope.
      if (workspace.sessionScope === 'congregation') draft.sessionScope = 'congregation';
      const territoryId=version ? String(version.territory.id) : null;
      const report=scanDuplicateAddresses(draft.houses,draft.territories,territoryId);
      const token=++duplicateSequence;
      duplicateTicket={token,draft,stamp,records,territoryId};
      return {token,report,territories:draft.territories};
    });
  }
  async function reviewBoundaryDuplicates({ territoryId = null } = {}) {
    return run(async () => {
      boundaryGuard(); const workspace = host.capture();
      if (workspace.editing) throw new Error('Finish or cancel the current boundary edit before reviewing duplicate addresses.');
      const territory = territoryId == null ? null : workspace.territories.find(item => String(item.id) === String(territoryId));
      if (territoryId != null && !territory) throw new Error('The selected territory is no longer in the current session. Choose its boundary again.');
      const geometry = duplicateBoundaryGeometry(territory ? territory.geometry || territory.geometryJson : workspace.boundary);
      const report = scanBoundaryDuplicateAddresses(workspace, geometry, host.turf), token = ++duplicateSequence;
      duplicateTicket = { token, kind: 'boundary', draft: workspace, stamp: sessionContentStamp(workspace), geometry, territoryId: null };
      return { token, report, territories: workspace.territories, kind: 'boundary', boundaryLabel: territory?.name || 'Meeting-place boundary', scope: report.scope };
    });
  }
  function duplicateTicketCurrent(ticket) {
    return ticket.stamp === sessionContentStamp(host.capture()) && (ticket.kind === 'boundary' || duplicateRecordsUnchanged(ticket.records));
  }
  async function repairDuplicates(token, decisions = {}) {
    return run(async () => {
      const ticket=duplicateTicket;
      if(!ticket||ticket.token!==token) throw new Error('Scan the addresses again before applying cleanup.');
      if (ticket.kind === 'boundary') boundaryGuard(); else guard();
      if(!duplicateTicketCurrent(ticket)) throw new Error('The session or saved records changed after the preview. Scan again so no edits are overwritten.');
      const cleaned=ticket.kind === 'boundary' ? cleanBoundaryDuplicateAddresses(ticket.draft,ticket.geometry,host.turf,decisions) : cleanDuplicateAddresses(ticket.draft,{territoryId:ticket.territoryId,decisions});
      if(!cleaned.removed) { host.message?.('No duplicate groups were selected for cleanup. Nothing was changed.'); return null; }
      const chosenGroups=cleaned.report.groups.filter(g=>!decisions[g.key]?.separate && (g.safe || decisions[g.key]));
      const names=chosenGroups.map(g=>{const keep=g.entries.find(e=>e.index===Number(decisions[g.key]?.keepIndex??g.preferredIndex));return `${g.label} (${g.entries.length} copies) -> KEEP ${keep?.house.address || g.label}`;});
      const manual=chosenGroups.some(g=>!g.safe);
      const detail=`\n\n${names.slice(0,20).join('\n')}${names.length>20?`\n...and ${names.length-20} more reviewed groups`:''}${manual?'\n\nSome map positions or source details differ. Confirm these are the same homes. The KEEP address and its map position will be used; avoid/excluded restrictions are retained.':''}`;
      if(!await host.confirm(`Remove ${cleaned.removed} repeated address record(s) ${ticket.kind === 'boundary' ? 'inside the selected boundary' : 'from the reviewed meeting-place session'}, using the address locations and territory choices shown? Avoid/excluded status and separate units are preserved. This changes the editable session only; earlier saved plans and PDFs stay unchanged. Select SAVE YOUR WORK afterward.${detail}`)) return null;
      if(!host.isAdmin() || !duplicateTicketCurrent(ticket)) throw new Error('The session changed during confirmation. Scan again.');
      const before = ticket.kind === 'boundary' ? JSON.parse(JSON.stringify(ticket.draft)) : null;
      host.apply(cleaned.draft,ticket.stamp,null); duplicateTicket=null;
      boundaryUndo = before ? { before, stamp: sessionContentStamp(host.capture()), removed: cleaned.removed } : null;
      host.message?.(`Removed ${cleaned.removed} repeated address record(s). ${duplicateSummary(cleaned.remaining)} Select SAVE YOUR WORK to retain the cleaned complete session.`);
      return {removed:cleaned.removed,remaining:cleaned.remaining,undoAvailable:Boolean(boundaryUndo)};
    });
  }
  function canUndoBoundaryDuplicateCleanup() {
    return Boolean(boundaryUndo && host.isAdmin() && boundaryUndo.stamp === sessionContentStamp(host.capture()));
  }
  async function undoBoundaryDuplicateCleanup() {
    return run(async () => {
      boundaryGuard();
      if (!boundaryUndo) throw new Error('There is no boundary duplicate cleanup to undo.');
      if (!canUndoBoundaryDuplicateCleanup()) throw new Error('The session has changed since cleanup. Undo is unavailable so your newer edits are kept.');
      const undo = boundaryUndo;
      host.apply(undo.before, undo.stamp, null); boundaryUndo = null; duplicateTicket = null;
      host.message?.(`Restored ${undo.removed} address record(s) from the last boundary cleanup. Select SAVE YOUR WORK to retain this session.`);
      return { restored: undo.removed };
    });
  }

  async function save(name = null) {
    return run(async () => {
      guard();
      if (await host.finishEdit?.() === false) throw new Error('Finish the territory boundary edit first.');
      const prepared = await prepare();
      const checkedDraft = await preflightDuplicates(prepared.draft);
      if (!checkedDraft) return null;
      prepared.draft = checkedDraft;
      const title = prepared.draft.sessionScope === 'congregation' ? `${host.hall()?.name || 'Meeting place'} — ${prepared.draft.congregation}` : host.hall()?.name;
      const chosenName = name || await host.askName(datedWorkName(title), prepared.draft);
      if (chosenName == null || !String(chosenName).trim()) return null;
      if (prepared.stamp !== sessionContentStamp(host.capture())) throw new Error('The session changed before saving. Review it and save again.');
      const planId = await host.saveSnapshot(prepared.draft, { kind: 'work', sessionScope: prepared.draft.sessionScope,
        name: String(chosenName).trim(), sourceVersionIds: prepared.sourceVersionIds });
      if (!planId) throw new Error('The complete session was not confirmed saved. Keep this page open and try again.');
      const unchanged = host.isAdmin() && prepared.stamp === sessionContentStamp(host.capture());
      if (unchanged) host.apply(prepared.draft, prepared.stamp, planId);
      host.message?.(unchanged
        ? `Saved “${chosenName}”: ${prepared.draft.territories.length} territories and ${prepared.draft.houses.length.toLocaleString()} addresses, including avoid and unassigned addresses. Reopen this complete session in Return to your territories.`
        : `Saved “${chosenName}” as it was when saving began. Later edits remain on your map and have not been replaced; save again to retain them.`);
      return planId;
    });
  }
  async function edit(version) {
    return run(async () => {
      const prepared = await prepare(version);
      if (version.source !== 'session' && host.confirmVersion && !await host.confirmVersion(version)) return false;
      if (prepared.stamp !== sessionContentStamp(host.capture())) throw new Error('The session changed. Open the territory again.');
      host.apply(prepared.draft, prepared.stamp, null);
      host.editBoundary(String(version.territory.id));
      return true;
    });
  }
  async function keep(version) {
    return run(async () => {
      const prepared = await prepare(version);
      if (version.source !== 'session' && host.confirmVersion && !await host.confirmVersion(version)) return null;
      await host.keepVersion(version);
      if (host.isAdmin() && prepared.stamp === sessionContentStamp(host.capture())) host.apply(prepared.draft, prepared.stamp, null);
      host.message?.('This version is now in the meeting-place session. Use SAVE YOUR WORK to save it with all territories and addresses.');
      return true;
    });
  }

  async function checkAddresses(version, { scan = false } = {}) {
    return run(async () => {
      const prepared = await prepare(version);
      if (version.source !== 'session' && host.confirmVersion && !await host.confirmVersion(version)) return false;
      if (prepared.stamp !== sessionContentStamp(host.capture())) throw new Error('The session changed. Review the territory again.');
      const initial = boundaryMembership(prepared.draft, version.territory.id, host.turf);
      if (scan && !await host.confirm(`Search official assessor/GIS home addresses inside ${version.territory.name}? The meeting-place boundary, existing homes, and other territory assignments will not be replaced.`)) return false;
      host.apply(prepared.draft, prepared.stamp, null);
      let scanResult = null;
      if (scan) {
        scanResult = await host.scanTerritory(initial.geometry);
        if (!['complete', 'partial'].includes(scanResult?.status)) throw new Error('The GIS scan did not finish. Existing work is kept. Retry the territory search.');
      }
      const current = host.capture(), stamp = sessionContentStamp(current);
      if (String(current.hallId) !== String(version.hallId)) throw new Error('The meeting place changed. No assignments were changed.');
      assertSelectedCongregation(current, version);
      const review = boundaryMembership(current, version.territory.id, host.turf);
      const count = review.assigned.length + review.unassigned.length + review.conflicts.length;
      const summary = `${version.territory.name}: ${count} visitable loaded addresses inside the boundary. ${review.assigned.length} already assigned; ${review.unassigned.length} unassigned; ${review.conflicts.length} assigned to another territory. ${review.avoids.length} avoid and ${review.excluded.length} excluded addresses stay excluded.`;
      if (review.unassigned.length && !await host.confirm(`${summary}

Add the ${review.unassigned.length} unassigned homes to this territory? This does not move any homes from another territory.`)) {
        host.message?.('No assignments changed. Loaded addresses remain available in this session.'); return false;
      }
      const moveConflicts = review.conflicts.length ? await host.confirm(`${summary}

Move the ${review.conflicts.length} overlapping homes from their current territories into ${version.territory.name}? OK moves them; Cancel leaves the existing assignments unchanged.

${review.conflicts.slice(0, 8).map(h => h.address).join('\n')}`) : false;
      const releaseOutside = review.outsideAssigned.length ? await host.confirm(`${review.outsideAssigned.length} homes are assigned to ${version.territory.name} but lie outside its boundary. Return those homes to Unassigned? Their addresses will remain in the session. Cancel keeps their current assignments.`) : false;
      if (stamp !== sessionContentStamp(host.capture())) throw new Error('Your session changed during review. Run the boundary check again.');
      const filled = fillBoundaryMembership(current, version.territory.id, host.turf, { moveConflicts, releaseOutside });
      host.apply(filled.draft, stamp, null);
      const complete = boundaryMembership(filled.draft, version.territory.id, host.turf);
      host.message?.(`${version.territory.name}: ${complete.assigned.length} homes assigned inside the boundary; ${complete.conflicts.length} remain assigned elsewhere; ${complete.avoids.length} avoid addresses retained. ${scanResult?.status === 'partial' ? 'Some GIS requests failed; retry the search. ' : ''}Select SAVE YOUR WORK to retain the complete session.`);
      return filled;
    });
  }
  return { registerSnapshot, save, edit, keep, prepare, checkAddresses, reviewDuplicates, reviewBoundaryDuplicates, repairDuplicates, canUndoBoundaryDuplicateCleanup, undoBoundaryDuplicateCleanup, isBusy: () => busy };

}
