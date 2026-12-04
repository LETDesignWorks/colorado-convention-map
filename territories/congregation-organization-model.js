// Pure, reviewed changes to congregation ownership. Storage commits the returned
// snapshots and manifest together; source plans and PDF archives stay unchanged.
import { nameKey, addressKey, clone } from './backup-merge-model.js?v=congregation-organize-20261204-1';
import { territoryAllowsHouse, enforceTerritoryAddressSources } from './territory-address-source.js?v=congregation-organize-20261204-1';

const text = value => String(value ?? '').trim();
const owner = version => text(version?.territory?.congregation || version?.congregation);
const values = records => records instanceof Map ? [...records.values()] : Array.from(records || []);
const ids = list => [...new Set((list || []).map(text).filter(Boolean))];
const territoryKeys = territory => [nameKey(territory.name), `ID:${text(territory.id)}`].filter(Boolean);

export function retiredCongregationVersionIds(records, hallId) {
  const retired = new Set();
  for (const record of values(records)) {
    if (record.deletedAt || record.recordType !== 'territory-plan' || text(record.hallId) !== text(hallId)) continue;
    const organization = record.congregationOrganization;
    if (organization?.schemaVersion !== 1 || !Array.isArray(organization.retiredVersionIds)) continue;
    for (const versionId of organization.retiredVersionIds) if (text(versionId)) retired.add(text(versionId));
  }
  return retired;
}

export function filterOrganizedTerritoryGroups(groups, records, hallId) {
  const retired = retiredCongregationVersionIds(records, hallId);
  function filter(items) {
    return (items || []).flatMap(group => {
      const versions = (group.versions || []).filter(version => !retired.has(text(version.id)));
      if (!versions.length) return [];
      const kept = versions.some(version => version.id === group.keptVersionId);
      return [{ ...group, versions, key: versions[0].key || group.key,
        keptVersionId: kept ? group.keptVersionId : '', nameChoiceSaved: kept && Boolean(group.nameChoiceSaved),
        ...(group.alternatives ? { alternatives: filter(group.alternatives) } : {}) }];
    });
  }
  return filter(groups);
}

function validateRows(workspace) {
  if (!Array.isArray(workspace.houses) || !Array.isArray(workspace.territories)) throw Error('A congregation workspace is missing its addresses or territories.');
  for (const field of ['houses', 'territories']) {
    const seen = new Set();
    for (const item of workspace[field]) {
      const id = text(item?.id);
      if (!id || seen.has(id)) throw Error(`A congregation workspace has missing or repeated ${field === 'houses' ? 'address' : 'territory'} IDs. Resolve these before organizing.`);
      seen.add(id);
    }
  }
}

function addRemoved(draft, territories) {
  draft.removedTerritoryNames = ids([...(draft.removedTerritoryNames || []), ...territories.flatMap(territoryKeys)]);
}

function associated(house, territory) {
  const tid = text(territory.id);
  if (house.avoid) return text(house.avoidTerritoryId || house.territoryId) === tid;
  return text(house.territoryId) ? text(house.territoryId) === tid : (territory.houseIds || []).map(text).includes(text(house.id));
}

function detach(draft, territoryId) {
  const territory = draft.territories.find(item => text(item.id) === territoryId);
  if (!territory) return [];
  const members = draft.houses.filter(house => associated(house, territory)).map(clone);
  draft.territories = draft.territories.filter(item => text(item.id) !== territoryId);
  draft.houses = draft.houses.filter(house => !associated(house, territory) ||
    (house.avoid && (!text(house.congregation) || nameKey(house.congregation) === nameKey(draft.congregation))));
  for (const house of draft.houses) {
    if (text(house.territoryId) === territoryId) house.territoryId = null;
    if (text(house.avoidTerritoryId) === territoryId) house.avoidTerritoryId = null;
  }
  addRemoved(draft, [territory]);
  return members;
}

function coordinates(house) {
  return house.lat != null && house.lng != null && text(house.lat) && text(house.lng) &&
    Number.isFinite(Number(house.lat)) && Number.isFinite(Number(house.lng))
    ? [Number(house.lat), Number(house.lng)] : null;
}

// Preserve rows, units and IDs; this operation does not run duplicate cleanup.
// The same ID may occur in its current workspace and its saved version. Those
// copies must identify the same home, and their most protective flags survive.
function appendHouses(target, incoming, congregation) {
  const byId = new Map(target.map(house => [text(house.id), house]));
  for (const original of incoming) {
    const house = { ...clone(original), id: text(original.id), congregation };
    if (!house.id || !text(house.address || house.baseAddress)) throw Error('A selected territory contains an incomplete address. Repair it before organizing.');
    const existing = byId.get(house.id);
    if (!existing) { target.push(house); byId.set(house.id, house); continue; }
    const before = coordinates(existing), after = coordinates(house);
    if (addressKey(existing) !== addressKey(house) || (before && after && (before[0] !== after[0] || before[1] !== after[1]))) {
      throw Error(`Address ID ${house.id} identifies different homes or map points. Resolve this conflict before organizing.`);
    }
    const existingTerritory = text(existing.territoryId), incomingTerritory = text(house.territoryId);
    if (!existing.avoid && !house.avoid && existingTerritory && incomingTerritory && existingTerritory !== incomingTerritory) {
      throw Error(`An address is assigned to two territories in ${congregation}. Resolve its territory assignment before organizing.`);
    }
    for (const [field, value] of Object.entries(house)) if (existing[field] === undefined && value !== undefined) existing[field] = clone(value);
    if (!before && after) { existing.lat = house.lat; existing.lng = house.lng; }
    const batches = new Map();
    for (const row of [existing, house]) {
      const rowIds = ids([row.bulkBatchId, ...(row.bulkBatchIds || [])]);
      rowIds.forEach((id, index) => batches.set(id, row.bulkBatchNames?.[index] || row.bulkBatchName || batches.get(id) || 'Imported addresses'));
    }
    if (batches.size) {
      existing.bulkBatchIds = [...batches.keys()]; existing.bulkBatchNames = [...batches.values()];
      existing.bulkBatchId = existing.bulkBatchIds[0]; existing.bulkBatchName = existing.bulkBatchNames[0];
    }
    existing.bulkImported = Boolean(existing.bulkImported || house.bulkImported);
    existing.manualGap = Boolean(existing.manualGap || house.manualGap);
    existing.supplemental = Boolean(existing.supplemental || house.supplemental);
    existing.avoid = Boolean(existing.avoid || house.avoid);
    existing.included = !existing.avoid && existing.included !== false && house.included !== false;
    existing.residential = existing.residential !== false && house.residential !== false;
    existing.avoidSource = ids([existing.avoidSource, house.avoidSource]).join(' | ');
    existing.territoryId = existing.avoid ? null : (existingTerritory || incomingTerritory || null);
    existing.avoidTerritoryId = existing.avoid ? (text(existing.avoidTerritoryId) || text(house.avoidTerritoryId) || existingTerritory || incomingTerritory || null) : null;
    existing.congregation = congregation;
  }
}

function assertOwnWorkspace(draft) {
  const foreign = [...draft.territories, ...draft.houses].find(item => text(item.congregation) && nameKey(item.congregation) !== nameKey(draft.congregation));
  if (foreign) throw Error(`The ${draft.congregation} workspace still contains another congregation's work. Select those territories explicitly before organizing or starting over.`);
}

/**
 * Each affected source and destination must be supplied in workspaces (an empty
 * workspace is valid when a congregation has never saved one). versions is the
 * reviewed catalogue, including current session versions when applicable.
 *
 * moves: [{versionId, relatedVersionIds, congregation, name?}]
 * resets: [{congregation, versionIds}] -- exact reviewed history, never a cutoff.
 *
 * Commit every returned draft and congregationOrganization: organization in one
 * final manifest batch after staging chunks. Save backups as ordinary archives.
 */
export function buildCongregationOrganization({ hallId, operationId, workspaces = [], versions = [], moves = [], resets = [] } = {}) {
  hallId = text(hallId); operationId = text(operationId);
  if (!hallId || !operationId) throw Error('A meeting location and organization operation ID are required.');
  if (!moves.length && !resets.length) throw Error('Select territories to move or a congregation to start over.');
  const originals = new Map(), drafts = new Map(), affected = new Set(), catalogue = new Map(), retired = new Set();
  for (const workspace of values(workspaces)) {
    if (text(workspace.hallId) !== hallId) throw Error('A workspace belongs to another meeting location.');
    const key = nameKey(workspace.congregation);
    if (!key || originals.has(key)) throw Error('Each congregation must have exactly one workspace in this review.');
    validateRows(workspace); originals.set(key, workspace); drafts.set(key, clone(workspace));
  }
  for (const version of versions) {
    const versionId = text(version.id);
    if (!versionId || catalogue.has(versionId)) throw Error('The reviewed territory catalogue has missing or repeated version IDs.');
    catalogue.set(versionId, version);
  }
  const workspaceFor = congregation => {
    const key = nameKey(congregation), draft = drafts.get(key);
    if (!key || !draft) throw Error(`Load the ${text(congregation) || 'source congregation'} workspace before organizing its territories.`);
    affected.add(key); return draft;
  };
  const versionFor = versionId => {
    const version = catalogue.get(text(versionId));
    if (!version) throw Error('A requested territory version is no longer in the review. Refresh and choose it again.');
    if (text(version.hallId) !== hallId) throw Error('A selected territory belongs to another meeting location.');
    if (version.error || !version.territory || !text(version.territory.id) || !Array.isArray(version.houses)) throw Error('A selected territory version is incomplete. Repair or reload it before organizing.');
    if (!owner(version)) throw Error('A selected legacy territory has no source congregation. Identify its source workspace before organizing.');
    return version;
  };
  const usedTerritories = new Set(), movedTerritoryIds = new Set(), preparedMoves = [], auditMoves = [];
  for (const move of moves) {
    const version = versionFor(move.versionId), tid = text(version.territory.id), target = workspaceFor(move.congregation);
    if (movedTerritoryIds.has(tid)) throw Error('A territory has more than one destination. Choose one congregation for it.');
    movedTerritoryIds.add(tid);
    const related = ids([version.id, ...(move.relatedVersionIds || [])]).map(versionFor);
    if (related.some(item => text(item.territory.id) !== tid)) throw Error('Related versions must describe the same territory ID. Select unrelated territories separately.');
    if (related.some(item => usedTerritories.has(text(item.id)))) throw Error('A territory version has more than one destination. Choose one congregation for it.');
    related.forEach(item => { usedTerritories.add(text(item.id)); retired.add(text(item.id)); });
    const sourceOwners = new Set(related.map(item => nameKey(owner(item))));
    const sourcesByKey = new Map(related.map(item => [nameKey(owner(item)), workspaceFor(owner(item))]));
    // Some old saved workspaces contain an explicitly owned territory under a
    // different container. Remove that selected territory from its actual
    // container too, while leaving every unselected foreign territory intact.
    for (const source of drafts.values()) {
      const current = source.territories.find(item => text(item.id) === tid);
      if (current && sourceOwners.has(nameKey(current.congregation || source.congregation))) {
        sourcesByKey.set(nameKey(source.congregation), workspaceFor(source.congregation));
      }
    }
    const sources = [...sourcesByKey.values()];
    const name = text(move.name == null ? version.territory.name : move.name);
    if (!name) throw Error('Give each moved territory a name.');
    preparedMoves.push({ version, target, sources, name });
    auditMoves.push({ versionId: text(version.id), relatedVersionIds: related.map(item => text(item.id)), territoryId: tid,
      fromCongregation: owner(version), congregation: target.congregation, fromName: text(version.territory.name), name });
  }
  const preparedResets = [], resetKeys = new Set();
  for (const reset of resets) {
    const draft = workspaceFor(reset.congregation), key = nameKey(draft.congregation);
    if (resetKeys.has(key)) throw Error('Review each congregation reset once.');
    if (!Array.isArray(reset.versionIds)) throw Error('Starting over requires an explicit reviewed list of saved territory versions.');
    if (preparedMoves.some(move => nameKey(move.target.congregation) === key)) throw Error('Move territories into a congregation and start it over in separate operations.');
    const reviewed = ids(reset.versionIds).map(versionFor);
    if (reviewed.some(version => nameKey(owner(version)) !== key)) throw Error('The reset includes another congregation’s territory. Move or review that territory separately.');
    reviewed.forEach(version => retired.add(text(version.id)));
    resetKeys.add(key); preparedResets.push({ draft, reviewed });
  }

  // Detach all explicitly selected source territories before adding any, so
  // reviewed swaps do not depend on the order the checkboxes were selected.
  for (const move of preparedMoves) {
    const tid = text(move.version.territory.id);
    move.detached = move.sources.flatMap(source => {
      addRemoved(source, [move.version.territory]);
      return detach(source, tid);
    });
  }
  const removedAddresses = new Set();
  for (const { draft, reviewed } of preparedResets) {
    assertOwnWorkspace(draft);
    for (const house of [...draft.houses, ...reviewed.flatMap(version => version.houses)]) {
      if (!house.avoid && house.included !== false) removedAddresses.add(JSON.stringify([nameKey(draft.congregation), addressKey(house)]));
    }
    addRemoved(draft, [...draft.territories, ...reviewed.map(version => version.territory)]);
    const retained = draft.houses.filter(house => house.avoid).map(house => ({ ...house, included: false, territoryId: null, avoidTerritoryId: null }));
    appendHouses(retained, reviewed.flatMap(version => version.houses.filter(house => house.avoid)).map(house => ({ ...house, included: false, territoryId: null, avoidTerritoryId: null })), draft.congregation);
    draft.houses = retained; draft.territories = []; draft.boundary = null;
    draft.addressDuplicateRemovals = [];
  }
  for (const move of preparedMoves) {
    const { version, target, name } = move, tid = text(version.territory.id);
    if (target.territories.some(item => text(item.id) === tid)) throw Error(`Territory ID ${tid} is already used in ${target.congregation}. Resolve this conflict before moving it.`);
    if (target.territories.some(item => nameKey(item.name) === nameKey(name))) throw Error(`${target.congregation} already has a territory named ${name}. Choose a different name.`);
    const territory = { ...clone(version.territory), id: tid, name, congregation: target.congregation };
    const savedMembers = version.houses.map(original => {
      const house = { ...clone(original), congregation: target.congregation };
      house.territoryId = !house.avoid && house.included !== false && territoryAllowsHouse(territory, house) ? tid : null;
      house.avoidTerritoryId = house.avoid ? tid : null;
      if (house.avoid) house.included = false;
      return house;
    });
    // Addresses found only in the current source survive as unassigned rows.
    // The reviewed version alone determines visitable territory membership.
    const memberIds = new Set(savedMembers.map(house => text(house.id)));
    // Current rows come first so their notes, units, source details and other
    // edits survive. Saved copies still contribute DNC/excluded flags and batch
    // provenance, and conflicting address identities stop the operation.
    const incoming = move.detached.map(original => ({ ...original, congregation: target.congregation,
      territoryId: !original.avoid && memberIds.has(text(original.id)) && territoryAllowsHouse(territory, original) ? tid : null,
      avoidTerritoryId: original.avoid ? tid : null }));
    incoming.push(...savedMembers);
    appendHouses(target.houses, incoming, target.congregation);
    target.territories.push(territory);
  }
  const output = [];
  for (const key of affected) {
    const draft = drafts.get(key);
    assertOwnWorkspace(draft);
    for (const item of [...draft.houses, ...draft.territories]) item.congregation = draft.congregation;
    draft.sessionScope = 'congregation'; draft.editing = false; draft.editId = null;
    draft.activeTerritoryEditId = null;
    draft.dirtyTerritoryIds = draft.territories.map(territory => text(territory.id));
    enforceTerritoryAddressSources(draft);
    for (const territory of draft.territories) territory.houseIds = draft.houses.filter(house => !house.avoid && house.included !== false &&
      text(house.territoryId) === text(territory.id) && territoryAllowsHouse(territory, house)).map(house => text(house.id));
    const live = new Set(draft.territories.flatMap(territoryKeys));
    draft.removedTerritoryNames = ids(draft.removedTerritoryNames).filter(key => !live.has(key));
    output.push(draft);
  }
  const organization = { schemaVersion: 1, operationId, retiredVersionIds: [...retired], moves: auditMoves,
    resets: preparedResets.map(({ draft, reviewed }) => ({ congregation: draft.congregation, versionIds: reviewed.map(version => text(version.id)) })) };
  return { drafts: output, backups: [...affected].map(key => clone(originals.get(key))), organization,
    summary: { movedTerritories: preparedMoves.length, resetCongregations: preparedResets.length,
      retiredVersions: retired.size, removedAddresses: removedAddresses.size, preservedAvoids: output.reduce((sum, draft) => sum + draft.houses.filter(house => house.avoid).length, 0),
      congregations: output.map(draft => ({ congregation: draft.congregation, territories: draft.territories.length, addresses: draft.houses.length })) } };
}
