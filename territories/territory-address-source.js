import { isUploadedAddress } from './address-visibility.js?v=congregation-organize-20261204-1';

const text = value => String(value ?? '').trim();

export function territoryUsesUploadedAddresses(territory) {
  return Boolean(text(territory?.bulkBatchId)) || text(territory?.addressSource).toLowerCase() === 'uploaded';
}

// Source restrictions apply to visitable membership. Avoid warnings are always
// available, including official records that were never part of an upload.
export function territoryAllowsHouse(territory, house) {
  if (!house) return false;
  if (house.avoid) return true;
  const batchId = text(territory?.bulkBatchId);
  if (batchId) {
    const batches = [house.bulkBatchId, ...(Array.isArray(house.bulkBatchIds) ? house.bulkBatchIds : [])];
    return batches.some(value => text(value) === batchId);
  }
  return text(territory?.addressSource).toLowerCase() !== 'uploaded' || isUploadedAddress(house);
}

// Mutate only the supplied draft. Callers that review saved records pass their
// own copy; source records and background address rows are never deleted.
export function enforceTerritoryAddressSources(workspace) {
  const territories = (workspace.territories || []).filter(territoryUsesUploadedAddresses);
  if (!territories.length) return workspace;
  const restricted = new Map(territories.map(territory => [text(territory.id), territory]));
  for (const house of workspace.houses || []) {
    const territory = restricted.get(text(house.territoryId));
    if (territory && !territoryAllowsHouse(territory, house)) house.territoryId = null;
    else if (territory && !house.avoid) house.bulkImported = true;
  }
  for (const territory of territories) territory.houseIds = (workspace.houses || [])
    .filter(house => !house.avoid && house.included !== false && text(house.territoryId) === text(territory.id) && territoryAllowsHouse(territory, house))
    .map(house => text(house.id));
  return workspace;
}
