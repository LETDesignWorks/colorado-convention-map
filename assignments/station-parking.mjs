import {stationParking,checkedOn} from '../data/rtd-station-parking.mjs';
import {isRailStation,validParkingPoint,metersBetween} from './parking-model.mjs';
export const RTD_FACILITIES_URL='https://app.rtd-denver.com/facilities';
const normalize=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function stationParkingInfo(station){
 if(!isRailStation(station)||!validParkingPoint(station))return null;
 // Require proximity as well as identity: a moved/custom pin must not inherit an unrelated count.
 const record=stationParking.find(r=>(r.id===String(station.id)||normalize(r.name)===normalize(station.name))&&metersBetween(station,r)<750);
 return record?{...record,checkedOn}:{spaces:null,source:RTD_FACILITIES_URL,checkedOn:null,note:''};
}
export function stationGoogleMapsUrl(station){
 if(!validParkingPoint(station))return '';
 const url=new URL('https://www.google.com/maps/search/');
 url.search=new URLSearchParams({api:'1',query:`${Number(station.lat)},${Number(station.lng)}`});return url.href;
}
