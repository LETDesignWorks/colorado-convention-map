export const dates=['2027-05-23','2027-05-24','2027-05-25','2027-05-26','2027-05-27','2027-05-31','2027-06-01']
export const when=(date,long=false)=>date?new Intl.DateTimeFormat('en-US',{weekday:long?'long':'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):'Date pending'
export const rules={
 none:'No RTD parking. Arrange authorized off-site parking.',
 free24:'RTD riders can park free for the first 24 hours. Verify longer stays.',
 paid:'RTD riders only. In-district vehicles park free for 24 hours, then $2/day. Out-of-district vehicles pay $4/day from arrival. Pay by plate before boarding.',
 aurora:'Aurora garage. Follow posted city fees and pay by plate before leaving.',
 airport:'Airport-managed lot. Check current rates with Denver International Airport.',
 arvada:'City garage. Confirm current transit validation and rates with Arvada.'
}
rules['paid-noovernight']=rules.paid+' No overnight parking.'
export const keys=['area','street','parking','payment','trip','notes','sound']
export function matches(s,f){
 return (f.commuter||!s.commuter||s.active)&&(!f.stop||f.stop===s.id)&&(!f.line||(s.lines+s.pending).includes(f.line))&&(!f.status||s.active===(f.status==='active'))&&
 (!f.day&&!f.cong||s.meetings.some(m=>(!f.day||f.day===m.date)&&(!f.cong||m.hosts.includes(f.cong))))
}
export const forFilter=(s,f)=>({...s,meetings:s.meetings.filter(m=>(!f.day||m.date===f.day)&&(!f.cong||m.hosts.includes(f.cong)))})
export function backup(rows){
 return {format:'denver-2027-rail-v1',stations:rows.map(s=>({id:s.id,active:s.active,meetings:s.meetings,...Object.fromEntries(keys.map(k=>[k,s[k]]))}))}
}
function assert(test,msg='This plan has an invalid field. Check the file and try again.'){if(!test)throw Error(msg)}
function dateOK(d){return d===''||typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&!isNaN(+new Date(d))&&new Date(d).toISOString().startsWith(d)}
export function restore(raw,all){
 assert(raw?.format==='denver-2027-rail-v1'&&Array.isArray(raw.stations)&&raw.stations.length===all.length,'Choose a complete rail planner backup.')
 const seen=new Set()
 return all.map(base=>{
  let s=raw.stations.find(r=>r.id===base.id)
  assert(s&&!seen.has(s.id)&&typeof s.active==='boolean'&&Array.isArray(s.meetings)&&s.meetings.length<101)
  seen.add(s.id)
  let row={...base,active:s.active}
  for(let k of keys){assert(typeof s[k]==='string'&&s[k].length<=2500);row[k]=s[k]}
  row.meetings=s.meetings.map(({date,hosts,delegates,hub})=>{
   assert(dateOK(date)&&Array.isArray(hosts)&&hosts.length<=275&&hosts.every(v=>typeof v==='string'&&v.trim()&&v.length<=150)&&new Set(hosts).size===hosts.length)
   assert(Number.isInteger(delegates)&&delegates>=1&&delegates<=100000&&['ccc','dtc'].includes(hub))
   return {date,hosts,delegates,hub}
  })
  return row
 })
}
export function importHosting(raw,rows){
 assert(raw?.version===1&&Array.isArray(raw.slots)&&Array.isArray(raw.days),'Choose a rail planner file or a Daily Hosting backup.')
 const picks=raw.railStops??[], slots=raw.slots.filter(s=>typeof s.meetingPointId==='string'&&s.meetingPointId.startsWith('rtd-'))
 const ids=new Set([...picks.map(p=>p.id),...slots.map(s=>s.meetingPointId)])
 assert(ids.size&&[...ids].every(id=>rows.some(s=>s.id===id)),'The file has no matching RTD meeting points.')
 const next=rows.map(s=>{
  const p=picks.find(p=>p.id===s.id)
  const meetings=slots.filter(m=>m.meetingPointId===s.id).map(m=>({date:m.date,hosts:[m.congregationId,...(m.support||[]).map(h=>h.id)],delegates:m.delegates,hub:m.hub}))
  const changed=p&&(p.place!==s.area||p.address!==s.street)
  return {...s,active:ids.has(s.id),meetings,area:p?.place??s.area,street:p?.address??s.street,parking:p?.parking??(changed?'':s.parking),notes:p?.note??(changed?'':s.notes),payment:changed?'':s.payment,sound:changed?'':s.sound}
 })
 return restore(backup(next),rows)
}
export function hosting(rows,roster){
 const selected=rows.filter(s=>s.active).sort((a,b)=>(a.code?.startsWith('S')?Number(a.code.slice(1)):11)-(b.code?.startsWith('S')?Number(b.code.slice(1)):11))
 assert(selected.length&&selected.length<=10,'Assignments accepts 1–10 selected rail locations. Use the CSV for a larger list.')
 const slots=[],railStops=[]
 for(const s of selected){
  assert(s.area.trim()&&s.street.trim()&&s.meetings.length,'Add a meeting area, address and assignment for '+s.name+'.')
  assert(s.area.length<=100&&s.street.length<=150,'Shorten the area or address for '+s.name+' to fit the Assignments form.')
  railStops.push({id:s.id,place:s.area,address:s.street,parking:s.parking.slice(0,150),note:[s.notes,s.sound,s.payment].filter(Boolean).join(' ').slice(0,180)})
  for(const m of s.meetings){
   assert(dates.includes(m.date),'Choose a convention service date for '+s.name+'.')
   assert(m.hosts.length&&m.hosts.every(id=>roster.has(id)),'Select directory congregations for '+s.name+' before sending to Assignments.')
   slots.push({id:'rail-'+s.id+'-'+(slots.length+1),meetingPointId:s.id,congregationId:m.hosts[0],support:m.hosts.slice(1).map(id=>({id,publishers:0,pending:true})),date:m.date,delegates:m.delegates,hub:m.hub,official:false})
  }
 }
 return {version:1,proposal:true,name:'Denver 2027 • Rail meetings only • Proposed',localMiles:25,meetingCapacity:50,hostCapacity:50,meetingLimits:[],profiles:[],railStops,slots,days:dates.map(date=>{
  const list=slots.filter(m=>m.date===date),sum=arr=>arr.reduce((n,m)=>n+m.delegates,0)
  return {date,total:sum(list),dtc:sum(list.filter(m=>m.hub==='dtc')),smpw:0,smpwDtc:0,policy:'local-first'}
 })}
}
export function csv(rows,name){
 const data=[['Station ID','Station','Status','Service','RTD lines','Date','Congregations','Congregation IDs','Delegates','Hub','Meeting area','Address','Parking options','Station spaces','Parking policy','Payment or requirements','Route from Union','Leader audibility','Notes','RTD page','Latitude','Longitude']]
 for(const s of rows)for(const m of s.meetings.length?s.meetings:[null])data.push([s.id,s.name,s.active?'Selected':'Alternative',s.pending?'Suspended':s.commuter?'Commuter':'Light rail',[...s.lines+s.pending].join(' / '),m?.date,m?.hosts.map(name).join(' + '),m?.hosts.join(' | '),m?.delegates,m?.hub.toUpperCase(),s.area,s.street,s.parking,s.spaces,rules[s.rule],s.payment,s.trip,s.sound,s.notes,s.url,s.lat,s.lng])
 return '\uFEFF'+data.map(line=>line.map(v=>'"'+(typeof v==='string'&&/^[\s]*[=+@-]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
}
