import {railPick} from './rail-picks.mjs';
import {serviceDay} from './schedule-labels.mjs';

// Reuse the home-hall band computed before rounding. Do not substitute a
// drive to the group's meeting site or a straight-line distance.
function drive(person){
 const band=person.centerDrive?.split(' · ')[0];
 if(band==='≤75 min')return 'Within 75 min';
 return band==='Over 75 min'?band:'Check route';
}
function estimate(row){
 if(row.capacity?.flag)return 'Yes';
 if(!row.congregation||row.staffing.leadCount==null||row.congregation.planningRole!=='invited')return 'Check roster';
 return 'No';
}
function meeting(plan,row){
 const spot=railPick(plan,row.meetingPointId);
 const name=row.point?.name||row.meetingPointId;
 if(spot)return [name+' · '+spot.place,spot.address];
 return [name,row.point?.address||'Address pending'];
}
function lines(value,width){
 return value.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/width)),0);
}

export function simpleScheduleSheet(report){
 const rows=[],heights=[];
 for(const day of report.days){
  const {weekday}=serviceDay(day.date);
  // Excel's 1900 date system. UTC avoids a one-day shift in Denver.
  const date=Date.parse(day.date+'T00:00:00Z')/86400000+25569;
  for(const row of day.rows){
   const team=[row.congregation||{name:row.congregationId},...row.staffing.helpers];
   const list=fn=>team.map((person,i)=>(team.length>1?(i+1)+'. ':'')+fn(person)).join('\n');
   const names=list(person=>person.name+(person.reserve?' (backup)':''));
   const where=meeting(report.plan,row).join('\n');
   rows.push([date,weekday,names,list(drive),where,row.delegates,estimate(row)]);
   heights.push(Math.min(409,8+16*Math.max(2,lines(names,32),lines(where,42))));
  }
 }
 return {kind:'simple-schedule',name:'Schedule',
  headers:['Date','Day','Congregation(s)','Drive from convention center','Meeting location and address','Delegate count','Can host 70?\nRoster estimate'],
  widths:[17,16,40,23,51,14,20],rows,heights};
}
