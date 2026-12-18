import {volunteerName} from './volunteer-only.mjs?v=volunteers-1218c';
import {assignmentStatus} from './hosting-model.mjs?v=volunteers-1218c';
import {railPick} from './rail-picks.mjs';
import {serviceDay} from './schedule-labels.mjs';

import {jointTravel} from './group-travel.mjs?v=group-1217d';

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
   const {members,trips,title,summary}=jointTravel(row);
   const list=(heading,values)=>[heading,...values.map((v,i)=>(title?(i+1)+'. ':'')+v)].filter(Boolean).join('\n');
   const names=list(title,members.map(person=>volunteerName(person)+(person.pending?' (turnout pending)':'')));
   const distances=list(summary,trips.map(t=>t.label+(t.minutes?' · '+t.minutes:'')));
   const where=[...meeting(report.plan,row),assignmentStatus(report.plan,row)].join('\n');
   rows.push([date,weekday,names,distances,where,row.delegates,estimate(row)]);
   heights.push(Math.min(409,8+16*Math.max(2,lines(names,32),lines(distances,27),lines(where,42))));
  }
 }
 return {kind:'simple-schedule',name:'Schedule',
  headers:['Date','Day','Congregation(s)','Congregation’s distance from the Convention Center','Meeting location and address','Delegate count','Can host 70?\nRoster estimate'],
  widths:[17,16,40,31,51,14,20],rows,heights};
}
