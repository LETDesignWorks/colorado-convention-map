import {railDefaults} from './rail-picks.mjs?v=rail-parking-1217a';
import {stationParkingInfo} from './station-parking.mjs';
import {parkingSearchUrl,validParkingPoint} from './parking-model.mjs';

// Suggested visitor lots to scout, keyed to the original gathering places.
// A lot on a city map does not establish group permission or all-day parking.
const lots={
 // https://www.denvergov.org/content/dam/denvergov/Portals/747/documents/ParkArt/ParkArt_Rude%20Park.pdf
 'rtd-175':['Rude Rec Center south lot','2855 W Holden Pl, Denver, CO'],
 // https://denverarchitecture.org/event/landscape-architecture-series-paco-sanchez-park/
 'rtd-176':['Paco Sánchez Park lot','N Knox Ct & W 13th Ave, Denver, CO'],
 // https://www.denvergov.org/content/dam/denvergov/Portals/747/documents/ParkArt/ParkArt_Martinez%20%28Joseph%20P%29%20Park.pdf
 'rtd-177':['Martinez Park lot','885 Tennyson St, Denver, CO','Off-site · Get permission first'],
 // https://www.lakewoodco.gov/Local-Government/Departments/Community-Resources/Parks-Forestry-and-Open-Space/A-to-Z-Park-List/Mountair-Park
 'rtd-178':['Mountair Park lot','5620 W 14th Ave, Lakewood, CO'],
 // https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Parks-Recreation/Urban-Parks-Trails
 'rtd-128':['Wash Park Rec Center lot','S Franklin St & E Kentucky Ave, Denver, CO'],
 // https://www.englewoodco.gov/government/projects/civic_center_parking_garage_repairs.php
 'rtd-60':['Civic Center garage','1000 Englewood Pkwy, Englewood, CO']
};

export const mapSearch=address=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address);
const key=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
export function railParking(spot,station){
 const custom=spot.parking?.trim();
 if(custom)return {label:custom,url:mapSearch(custom)};
 const original=railDefaults.find(d=>d.id===spot.id);
 const info=stationParkingInfo(station);
 if(original&&info?.id===spot.id&&key(spot.place)===key(original.place)&&key(spot.address)===key(original.address)){
  const [name,address,warning]=lots[spot.id]||[];
  if(address)return {label:name+' · '+address,url:mapSearch(address),warning};
 }
 if(info?.spaces>0){
  const label='RTD Park-n-Ride · '+(station.address||station.name);
  return {label,url:mapSearch('RTD Park-n-Ride '+station.name+' '+(station.address||'Colorado')),warning:'Check rider rules and entrance'};
 }
 return {label:info?.spaces===0?'No RTD lot listed':'Lot unverified',
  url:validParkingPoint(station)?parkingSearchUrl(station):mapSearch('parking near '+spot.address),search:true};
}
