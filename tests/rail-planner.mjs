import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {backup,restore,hosting,importHosting,matches,forFilter,csv} from '../rail-planner/model.mjs'
import {printMap} from '../rail-planner/map.mjs'
import {cleanHostingPlan} from '../assignments/hosting-model.mjs'
import {railDefaults} from '../assignments/rail-picks.mjs'
const {stations,roster,shapes}=JSON.parse(readFileSync(new URL('../rail-planner/network.json',import.meta.url)))
const catalog=new Map(roster),active=stations.filter(s=>s.active),light=stations.filter(s=>matches(s,{})),alt=stations.filter(s=>matches(s,{status:'alt'}))
assert.equal(new Set(stations.map(s=>s.id)).size,77)
assert.equal(light.length,57)
assert.equal(alt.length,51)
assert.equal(light.filter(s=>s.pending).length,10)
assert.equal(active.length,6)
assert.equal(stations.filter(s=>s.code).length,18)
assert.deepEqual(active.map(s=>s.id).sort(),railDefaults.map(s=>s.id).sort())
assert.equal(active.filter(s=>matches(s,{day:'2027-05-25'})).length,2)
assert.equal(active.filter(s=>matches(s,{line:'W'})).length,4)
assert.equal(active.filter(s=>matches(s,{day:'2027-05-25',line:'E'})).length,1)
assert.equal(active.reduce((n,s)=>n+s.meetings[0].delegates,0),300)
assert.ok(stations.every(s=>s.name&&s.lat>39&&s.lat<40&&s.lng>-106&&s.lng< -104&&s.url.startsWith('https://app.rtd-denver.com/')&&s.trip))
const png=printMap(light,shapes,{base:stations,numbers:new Map(active.map((s,i)=>[s.id,i+1]))})
assert.equal((png.match(/data-pin=/g)||[]).length,57)
assert.ok(!/NaN|Infinity|undefined/.test(png))
const p=structuredClone(stations)
const hosts=roster.map(r=>r[0])
for(const [i,s] of p.filter(s=>s.active).entries())if(!s.meetings[0].hosts.length)s.meetings[0].hosts=[hosts[i],hosts[i+6]]
const ready=cleanHostingPlan(hosting(p,catalog))
assert.equal(ready.slots.length,6)
assert.ok(ready.slots.every(s=>s.official===false&&s.delegates===50))
assert.deepEqual(ready.railStops.map(s=>s.id),railDefaults.map(s=>s.id))
assert.equal(ready.days.reduce((n,d)=>n+d.total,0),300)
const back=importHosting(ready,stations)
for(const s of back.filter(s=>s.active))assert.deepEqual(s.meetings,p.find(t=>t.id===s.id).meetings)
const first=back.find(s=>s.active),meeting=first.meetings[0]
first.meetings.push({...meeting,date:'2027-05-31',hosts:[hosts[20]]})
assert.equal(matches(first,{day:meeting.date,cong:hosts[20]}),false)
assert.equal(forFilter(first,{cong:hosts[20]}).meetings.length,1)
first.notes='=FOREIGN()'
assert.ok(csv([first],v=>v).includes("'=FOREIGN()"))
const copied=restore(backup(back),stations)
assert.deepEqual(copied,back)
assert.throws(()=>restore(backup(back.slice(1)),stations))
const sample=backup(back);sample.stations[0].meetings=[{date:'2027-02-31',hosts:[],delegates:50,hub:'ccc'}]
assert.throws(()=>restore(sample,stations))
first.active=false
assert.equal(cleanHostingPlan(hosting(back,catalog)).slots.length,5)
assert.equal(restore(backup(back),stations).find(s=>s.id===first.id).meetings.length,2)
console.log('Verified 77 stations, 57 map pins, service flags, original six, 300 places, date/line/team filters, calendar, official status, CSV, backup validation and actual Daily Hosting round trip.')
