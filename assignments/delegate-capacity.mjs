import {knownPublishers} from './publisher-planning.mjs';

export const capacityGuide='Potential only. Two publishers per delegate. 140–141 cover 70, and 142 or more cover over 70. Excludes on-call backups. Confirm turnout and host and site limits before increasing assignments.';

export function capacityBand(publishers) {
  const max=Math.floor(publishers/2);
  return {publishers,max,flag:max>70?'Over 70':max===70?'70 only':''};
}

// Build once per report. A site can hold several independent groups on one day.
// Do not use its entire roster, its reserves or another group's assigned helpers.
export function capacityIndex(plan,byId) {
  const result=new Map(), totals=new Map(), used=new Map();
  const profiles=new Map((plan?.profiles||[]).map(p=>[p.id,p]));
  const limits=new Map((plan?.meetingLimits||[]).map(m=>[String(m.id),m.capacity]));
  const key=s=>s.date+'/'+s.meetingPointId;
  for(const s of plan?.slots||[]) {
    totals.set(key(s),(totals.get(key(s))||0)+s.delegates);
    for(const id of [s.congregationId,...(s.support||[]).map(h=>h.id)]) {
      const k=s.date+'/'+id;
      used.set(k,(used.get(k)||0)+1);
    }
  }
  for (const s of plan?.slots||[]) {
    const c=byId.get(s.congregationId);
    const dateOK=id=>!profiles.get(id)?.dates || profiles.get(id).dates.includes(s.date);
    const valid=id=>byId.get(id)?.planningRole==='invited' && used.get(s.date+'/'+id)===1 && dateOK(id);
    const lead=valid(s.congregationId) ? (s.leadPublishers ?? (knownPublishers(c)?c.publishers:null)) : null;
    const support=(s.support||[]).filter(h=>valid(h.id) && Number.isInteger(h.publishers) && h.publishers>0);
    const publishers=(lead??0)+support.reduce((n,h)=>n+h.publishers,0);
    const band=capacityBand(publishers);
    if(!valid(s.congregationId))band.flag='';
    const threshold=band.max>70?71:70;
    const siteLimit=limits.get(String(s.meetingPointId))??plan.meetingCapacity;
    const room=Math.max(0,siteLimit-(totals.get(key(s))-s.delegates));
    const host=profiles.get(s.congregationId)?.capacity??plan.hostCapacity;
    const check=[host<threshold?'host':'',room<threshold?'site':''].filter(Boolean).join(' + ');
    result.set(s,{...band,host,room,check,
      members:[s.congregationId,...support.map(h=>h.id)],
      basis:lead>=threshold*2?'Lead alone':'Combined team',
      partners:support.map(h=>byId.get(h.id).name+' ('+h.publishers+')').join(', ')});
  }
  return result;
}

export function capacityNote(x) {
  return x?.flag ? x.flag+' · Group estimate up to '+x.max+' delegates'+(x.check?' · Review '+x.check+(x.check.includes('+')?' limits':' limit'):'') : '';
}

export function capacityCell(x) {
  return x?.flag ? {value:x.flag,style:x.max>70?1:9} : '';
}

export function capacitySheets(report) {
  const rows=[];
  for(const day of report.days) day.rows.forEach((r,i)=>{
    const c=r.capacity;
    if(!c?.flag)return;
    rows.push([r.date,i+1,capacityCell(c),c.publishers,c.max,r.delegates,r.congregation.name,c.partners,
      c.basis,r.point?.name||r.meetingPointId,c.host,c.room,
      [c.check?'Review '+c.check+' limit.':'',!r.valid?'Check date and site.':'','Confirm turnout.'].filter(Boolean).join(' ')]);
  });
  return rows.length?[{name:'70+ candidates',headers:['Date','Group','Potential','Publishers excl. backups','Group potential at 2 publishers per delegate','Assigned delegates','Lead congregation','Invited partners (publishers)','Meets threshold with','Meeting location','Host limit','Site places for group*','Before increasing'],
    widths:[17,12,18,20,30,17,42,56,25,42,14,22,42],rows}]:[];
}

export function manualCapacity(record) {
  return record?.assigned && record.planningRole==='invited' && knownPublishers(record)
    ? capacityBand(record.publishers) : null;
}
