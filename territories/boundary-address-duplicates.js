import { duplicateAddressIdentity, scanDuplicateAddresses, cleanDuplicateAddresses } from './address-duplicates.js?v=territories-20261023-50';
import { isUploadedAddress } from './address-visibility.js?v=congregation-organize-20261204-1';

const clone = value => JSON.parse(JSON.stringify(value));
const string = value => String(value ?? '');
const rawAddress = house => string(house.address || house.baseAddress).normalize('NFKC').trim().toUpperCase().replace(/\s+/g, ' ');
const coordinate = value => value == null || string(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);

// This identifies a removed source row, not every home with the same address.
// Freshly uploaded/current rows are never filtered by this history.
export function duplicateRemovalFingerprint(house) {
  return JSON.stringify([string(house.id), duplicateAddressIdentity(house)?.key || rawAddress(house), coordinate(house.lat), coordinate(house.lng), Boolean(house.avoid), house.included !== false, house.residential !== false]);
}

export function suppressRemovedAddresses(snapshot, removals = []) {
  if (!snapshot || !removals.length) return snapshot;
  const removed = new Set(removals), result = clone(snapshot);
  const houses = result.houses || [];
  result.houses = houses.filter(house => !removed.has(duplicateRemovalFingerprint(house)));
  const keptIds = new Set(result.houses.map(house => string(house.id)));
  const removedIds = new Set(houses.filter(house => !keptIds.has(string(house.id))).map(house => string(house.id)));
  for (const territory of result.territories || []) territory.houseIds = (territory.houseIds || []).filter(id => !removedIds.has(string(id)));
  if (result.territory) result.territory.houseIds = (result.territory.houseIds || []).filter(id => !removedIds.has(string(id)));
  return result;
}

export function duplicateBoundaryGeometry(value) {
  let geometry = value;
  if (typeof geometry === 'string') {
    try { geometry = JSON.parse(geometry); } catch { throw new Error('The selected boundary could not be read. Draw or load it again.'); }
  }
  if (geometry?.type === 'Feature') geometry = geometry.geometry;
  if (!['Polygon', 'MultiPolygon'].includes(geometry?.type)) throw new Error('Draw or load the boundary you want to check first.');
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || !polygons.length || polygons.some(polygon => !Array.isArray(polygon) || !polygon.length || polygon.some(ring =>
    !Array.isArray(ring) || ring.length < 4 || ring.some(point => !Array.isArray(point) || point.length < 2 || point.slice(0, 2).some(value => coordinate(value) == null) || Math.abs(Number(point[0])) > 180 || Math.abs(Number(point[1])) > 90)
    || Number(ring[0][0]) !== Number(ring.at(-1)[0]) || Number(ring[0][1]) !== Number(ring.at(-1)[1])
  ))) throw new Error('The selected boundary is incomplete. Finish drawing it before checking addresses.');
  const normalized = polygons.map(polygon => polygon.map(ring => ring.map(point => point.map(Number))));
  return { ...clone(geometry), coordinates: geometry.type === 'Polygon' ? normalized[0] : normalized };
}

function addressScope(workspace, geometry, turf) {
  if (!Array.isArray(workspace.houses) || !Array.isArray(workspace.territories)) throw new Error('The current address set is incomplete.');
  if (!turf?.booleanPointInPolygon || !turf?.point || !turf?.feature) throw new Error('The map boundary checker is not ready. Refresh and try again.');
  const boundary = duplicateBoundaryGeometry(geometry), feature = turf.feature(boundary);
  const indexes = [], houses = []; let outside = 0, unmapped = 0;
  workspace.houses.forEach((house, index) => {
    const lat = coordinate(house.lat), lng = coordinate(house.lng);
    if (lat == null || lng == null || Math.abs(lat) > 85.051129 || Math.abs(lng) > 180 || (Math.abs(lat) < 1 && Math.abs(lng) < 1)) { unmapped++; return; }
    let inside;
    try { inside = turf.booleanPointInPolygon(turf.point([lng, lat]), feature); }
    catch { throw new Error('The selected boundary could not be checked. Finish or redraw it before scanning.'); }
    if (inside) { indexes.push(index); houses.push(house); } else outside++;
  });
  return { boundary, indexes, houses, inside: houses.length, outside, unmapped };
}

function scopedReport(workspace, scope) {
  const report = scanDuplicateAddresses(scope.houses, workspace.territories);
  for (const group of report.groups) {
    // Preserve the complete directional spelling, then favor the user's upload.
    const directional = group.entries.some(entry => entry.identity.directionKey);
    const uploaded = group.entries.find(entry => isUploadedAddress(entry.house) && (!directional || entry.identity.directionKey));
    group.preferredIndex = scope.indexes[uploaded?.index ?? group.preferredIndex];
    group.entries = group.entries.map(entry => ({ ...entry, index: scope.indexes[entry.index] }));
  }
  report.scope = { inside: scope.inside, outside: scope.outside, unmapped: scope.unmapped, total: workspace.houses.length };
  return report;
}

export function scanBoundaryDuplicateAddresses(workspace, geometry, turf) {
  return scopedReport(workspace, addressScope(workspace, geometry, turf));
}

export function cleanBoundaryDuplicateAddresses(workspace, geometry, turf, decisions = {}) {
  const scope = addressScope(workspace, geometry, turf), report = scopedReport(workspace, scope);
  const localIndex = new Map(scope.indexes.map((index, local) => [index, local]));
  const identities = new Map(), outsideIds = new Set();
  workspace.houses.forEach((house, index) => {
    const id = string(house.id), identity = duplicateAddressIdentity(house)?.key || rawAddress(house);
    if (!id) throw new Error('An address is missing its ID. Reload or repair it before cleanup.');
    if (identities.has(id) && identities.get(id) !== identity) throw new Error('Different addresses share an ID. Reload or repair the set before cleanup.');
    identities.set(id, identity);
    if (!localIndex.has(index)) outsideIds.add(id);
  });
  const scopedChoices = {}, removedIndexes = new Set(), affectedIds = new Set(), remap = new Map();
  for (const group of report.groups) {
    const choice = decisions[group.key];
    if (choice?.separate || (!group.safe && !choice)) { scopedChoices[group.key] = { separate: true }; continue; }
    const keepIndex = Number(choice?.keepIndex ?? group.preferredIndex);
    const keep = group.entries.find(entry => entry.index === keepIndex);
    if (!keep) throw new Error('The chosen address changed. Scan again.');
    if (group.entries.some(entry => outsideIds.has(string(entry.house.id)))) throw new Error('A repeated address shares its record ID with an address outside the boundary. Reload or repair those records before cleanup so outside assignments stay intact.');
    scopedChoices[group.key] = { ...(choice || {}), keepIndex: localIndex.get(keepIndex) };
    for (const entry of group.entries) {
      affectedIds.add(string(entry.house.id)); remap.set(string(entry.house.id), string(keep.house.id));
      if (entry.index !== keepIndex) removedIndexes.add(entry.index);
    }
  }
  // The existing cleaner validates units, conflicting directions and assignment
  // decisions. Its array indexes are translated explicitly to the bounded set.
  const cleaned = cleanDuplicateAddresses({ ...workspace, houses: scope.houses }, { decisions: scopedChoices });
  const draft = clone(workspace), replacements = new Map();
  let resultIndex = 0;
  for (const index of scope.indexes) if (!removedIndexes.has(index)) replacements.set(index, cleaned.draft.houses[resultIndex++]);
  draft.houses = draft.houses.flatMap((house, index) => removedIndexes.has(index) ? [] : [replacements.has(index) ? clone(replacements.get(index)) : house]);
  const byId = new Map(draft.houses.map(house => [string(house.id), house]));
  // Only affected membership links change. Outside rows and unrelated territory
  // fields retain their existing values, including order and restrictive flags.
  for (const territory of draft.territories) {
    if (!(territory.houseIds || []).some(id => affectedIds.has(string(id))) && !draft.houses.some(house => affectedIds.has(string(house.id)) && string(house.territoryId) === string(territory.id))) continue;
    const ids = (territory.houseIds || []).map(id => remap.get(string(id)) || id).filter(id => {
      if (!affectedIds.has(string(id))) return true;
      const house = byId.get(string(id));
      return house && !house.avoid && house.included !== false && string(house.territoryId) === string(territory.id);
    });
    for (const house of draft.houses) if (affectedIds.has(string(house.id)) && !house.avoid && house.included !== false && string(house.territoryId) === string(territory.id)) ids.push(house.id);
    territory.houseIds = [...new Map(ids.map(id => [string(id), id])).values()];
  }
  const retainedFingerprints = new Set(draft.houses.map(duplicateRemovalFingerprint));
  draft.addressDuplicateRemovals = [...new Set([...(workspace.addressDuplicateRemovals || []), ...[...removedIndexes].map(index => duplicateRemovalFingerprint(workspace.houses[index])).filter(value => !retainedFingerprints.has(value))])];
  return { draft, removed: cleaned.removed, report, remaining: scanBoundaryDuplicateAddresses(draft, scope.boundary, turf) };
}
