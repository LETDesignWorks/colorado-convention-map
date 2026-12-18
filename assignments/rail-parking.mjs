import {railDefaults,readRailPin} from './rail-picks.mjs?v=field-service-1217c';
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

// Approximate scouting points, checked against park layouts and aerial views.
// These identify areas within each site, never a reserved shelter or stall.
const areas={
 'rtd-175':[39.73663,-105.02379,39.73594,-105.02362,'Lawn northwest of the recreation center, clear of the trail.','South side of the recreation center on W Holden Pl. Check posted restrictions.'],
 'rtd-176':[39.73640,-105.03132,39.73641,-105.03180,'Pavilion area just east of the Knox Court lot.','Park lot at the east end of W 13th Ave.'],
 'rtd-177':[39.73444,-105.03899,39.73089,-105.04361,'Grass east of Perry St, south of the tracks. Keep the path clear.','East of Tennyson St, just south of W 9th Ave.'],
 'rtd-178':[39.73754,-105.05980,39.73813,-105.05942,'Picnic area south of the playground.','Use the park entrance on W 14th Ave near Eaton St.'],
 'rtd-128':[39.69337,-104.97280,39.70245,-104.96950,'Southwest corner of the park, inside the Downing and Louisiana entrance.','Parking by the recreation center is well north of the meeting spot. Allow time to walk.'],
 'rtd-60':[39.65533,-104.99926,39.65410,-104.99952,'Amphitheater plaza east of the station footbridge.','Garage southwest of the Civic Center. Check visitor access and any closures.']
};
export function railPoints(spot,station){
 const orig=railDefaults.find(d=>d.id===spot.id);
 const same=orig&&stationParkingInfo(station)?.id===spot.id&&key(spot.place)===key(orig.place)&&key(spot.address)===key(orig.address);
 const [mLat,mLng,pLat,pLng,mNote,pNote]=same&&areas[spot.id]||[];
 const meeting=readRailPin(spot.meetingPin)||readRailPin(spot.address);
 const parking=readRailPin(spot.parkingPin)||readRailPin(spot.parking);
 return {
  meeting:meeting||(mLat?{lat:mLat,lng:mLng}:null),
  parking:parking||(!spot.parking&&pLat?{lat:pLat,lng:pLng}:null),
  meetingNote:meeting?'':mNote||'',parkingNote:parking||spot.parking?'':pNote||''
 };
}

export const mapSearch=address=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address);
const key=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
export function railParking(spot,station){
 const custom=spot.parking?.trim();
 if(custom)return {label:custom,url:mapSearch(spot.parkingPin||custom)};
 if(readRailPin(spot.parkingPin))return {label:'Selected parking pin · '+spot.parkingPin,url:mapSearch(spot.parkingPin)};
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
