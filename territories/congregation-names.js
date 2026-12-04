// Readable defaults only. Congregation ownership is stored separately from names.
const clean = value => String(value ?? '').trim();
const key = value => clean(value).normalize('NFKC').replace(/\s+/g, ' ').toUpperCase();
const ascii = value => clean(value).normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();

function locationCode(hall) {
  const label = hall && typeof hall === 'object'
    ? hall.markerLabel || hall.number || hall.id : hall;
  const marker = ascii(label).replace(/[^A-Z0-9]/g, '');
  // Leave room for a congregation code within the existing 12-character input.
  return (marker.startsWith('KH') ? marker : `KH${marker}`).slice(0, 7);
}

function congregationCode(congregation) {
  const ignored = new Set(['THE', 'OF', 'AND', 'CONGREGATION']);
  // The hall list adds a city after a spaced dash. Keep language words because
  // English and Spanish congregations can share the same meeting location.
  const name = ascii(congregation).split(/\s+[-–—]\s+/)[0];
  const words = name.split(/[^A-Z0-9]+/).filter(word => word && !ignored.has(word));
  const joined = words.join('');
  if (joined === 'NORTHGLENN') return 'NG';
  if (joined === 'EASTLAKESPANISH') return 'ES';
  if (!words.length) return 'T';
  return words.length === 1 ? words[0].slice(0, 3) : words.slice(0, 4).map(word => word[0]).join('');
}

/** Suggest a new prefix without changing any saved territory or custom prefix. */
export function congregationTerritoryPrefix(hall, congregation) {
  return `${locationCode(hall)}-${congregationCode(congregation)}`;
}

/**
 * Find a free name in one congregation's current workspace. Explicitly foreign
 * owners do not consume its numbering; unlabeled legacy rows remain reserved.
 * When making several territories, include each newly named territory in the
 * next call's list so the same available number is not returned twice.
 */
export function nextAvailableTerritoryName(prefix, territories = [], { start = 1, congregation = '' } = {}) {
  const label = clean(prefix).toUpperCase() || 'T';
  const owner = key(congregation);
  const used = new Set((territories || []).filter(territory => {
    const territoryOwner = key(territory?.congregation);
    return !owner || !territoryOwner || territoryOwner === owner;
  }).map(territory => key(territory?.name)));
  const first = Math.floor(Number(start));
  let number = Number.isSafeInteger(first) && first > 0 ? first : 1;
  let name;
  do {
    name = `${label}-${String(number).padStart(2, '0')}`;
    number += 1;
  } while (used.has(key(name)));
  return name;
}
