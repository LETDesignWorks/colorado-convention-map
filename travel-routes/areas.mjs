import {distanceMiles,validPoint} from '../assignments/location-model.mjs';
import {CENTERS} from '../assets/planning-common.mjs?v=suitability-20261115-1';

const center = id => CENTERS.find(p => p.id === id);
const downtown = center('ccc'), dtc = center('dtc');

export function closerCenter(point) {
  if (!validPoint(point.lat, point.lng)) return null;
  return distanceMiles(point, dtc) < distanceMiles(point, downtown) ? 'dtc' : 'ccc';
}

// A view of the catalog only. Keep the complete catalog for resolving saved
// stops, roster members, congregation addresses and rail transfers.
export function areaView(locations, area) {
  const origin = area === 'dtc' ? dtc : downtown;
  const all = area !== 'ccc' && area !== 'dtc';
  const inArea = point => all || closerCenter(point) === area;
  const choices = locations.filter(p =>
    (p.group !== 'Hotels' && p.group !== 'Field service / meeting places') || inArea(p)
  );
  return {choices, origin, inArea};
}
