// The 75-minute test is calculated on the unrounded CCC-to-hall route.
// For missing hall routes only, these cities are well beyond the boundary.
// City distances from Denver: Craig CO 198 mi, Williston ND 687 mi, Hot Springs SD 332 mi.
// https://www.travelmath.com/drive-distance/from/Denver,+CO/to/Craig,+CO
// https://www.travelmath.com/drive-distance/from/Williston,+ND/to/Denver,+CO
// https://www.travelmath.com/drive-distance/from/Hot+Springs,+SD/to/Denver,+CO
// Aspen Chamber gives an estimated drive of 3.5 hours from Denver.
// https://aspenchamber.org/plan-trip/get-to-aspen/by-car/
const distantCities=/^(?:Aspen|Westridge Spanish - Craig CO|Williston Spanish Group - ND|Hot Springs - SD)$/i;
export function trip(person){
 const [band,minutes]=String(person?.centerDrive||'').split(' · ');
 if(band==='≤75 min'||band==='Over 75 min'){
  return {band:band==='≤75 min'?'within':'over',label:band==='≤75 min'?'Within 75 min':band,minutes};
 }
 if(distantCities.test(person?.name||''))return {band:'over',label:'Over 75 min (city estimate)'};
 return {band:'unknown',label:'Check route'};
}

export function jointTravel(row){
 const members=[row.congregation||{name:row.congregationId},...row.staffing.helpers];
 const trips=members.map(trip),n=trips.length;
 if(n===1)return {members,trips,title:'',summary:''};
 const count=band=>trips.filter(t=>t.band===band).length;
 const within=count('within'),over=count('over'),missing=count('unknown');
 const all=n===2?'Both':'All '+n;
 const summary=within===n?all+' within 75 min':over===n?all+' over 75 min':
  [within&&within+' within 75 min',over&&over+' over 75 min',missing&&missing+' to verify'].filter(Boolean).join(' · ');
 return {members,trips,title:'Meeting together · '+n+' congregations',summary};
}
