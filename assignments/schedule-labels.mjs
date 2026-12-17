// A service date is a calendar day. Keep the same label in every viewer's time zone.
const weekdayFormat=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'long'});
const monthDayFormat=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
export function serviceDay(date){
 const noon=new Date(date+'T12:00:00Z');
 return {weekday:weekdayFormat.format(noon),monthDay:monthDayFormat.format(noon)};
}

// A capacity flag applies to one team, even at a site with several groups.
export const capacityLegend='<strong>Over 70</strong> means the team could host 71 or more delegates with at least 142 publishers. '+
 '<strong>70 only</strong> means 140–141 publishers could host 70 delegates. '+
 'Estimates use two publishers per delegate and exclude on-call backups.';
