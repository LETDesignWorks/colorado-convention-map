// Station IDs, not S/A codes, identify each destination when picks change.
// Mon–Thu, roughly 7–8:30 a.m., based on RTD's January 3, 2027 timetable
// https://app.rtd-denver.com/en-US/schedules/upcoming. Downtown uses RTD FreeRide
// time to the nearest cross street plus the walk to the station area.
const destinations={W:'Jeffco Government Center–Golden',E:'RidgeGate Parkway',C:'Littleton–Mineral'};
function direct(line,min){
  const minutes=min+' min';
  return {mode:'rail',line,minutes,change:'Direct',compact:line+' · '+minutes+' · Direct',
    detail:minutes+' direct on the '+line+' Line toward '+destinations[line]+'.'};
}
function downtown(range,street){
  const minutes=range+' min';
  return {mode:'bus',line:'FreeRide',minutes,street,change:'No train',
    compact:'Bus + walk · '+minutes,
    detail:minutes+' on the FreeRide bus to '+street+', then walk. No train.'};
}
const trips=new Map([
  [175,direct('W',11)],[176,direct('W',13)],[177,direct('W',14)],[178,direct('W',17)],
  [128,direct('E',21)],[60,direct('C',24)],
  [89,{mode:'origin',line:'Origin',minutes:'0 min',change:'Start here',compact:'0 min · Start here',
    detail:'0 min. Start at Union Station. No train needed.'}],
  [67,downtown('17–20','Stout')],[69,downtown('11–13','California')],
  [70,downtown('10–12','Stout')],[71,downtown('15–17','California')],
  [72,downtown('14–16','Stout')],[73,downtown('19–22','Welton')],
  [130,{mode:'rail',line:'E to R',minutes:'56 min',change:'Change at Belleview',
    compact:'E to R · 56 min · 1 change',detail:'56 min including the wait. At Belleview, change from E to R toward Peoria.'}],
  [125,direct('E',36)],[124,direct('E',38)],[2,direct('E',41)],[119,direct('E',47)]
]);
export function unionTrip(id){
  if(!/^rtd-\d+$/.test(id))return null;
  return trips.get(Number(id.slice(4)))||null;
}
