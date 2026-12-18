import {collection,query,where,onSnapshot,doc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {auth,db,observeSiteAccess,watchHalls} from '../assets/planning-cloud.mjs';
import {isOwner} from '../assets/site-access.mjs?v=access-20261114-1';
import {CONGREGATIONS} from '../assignments/congregations-data.mjs?v=roster-20261217a';
import {effectiveLanguage} from '../assignments/congregation-language.mjs?v=20261217a';
import {HOSTING_TYPE,readHostingRecord,dateLabel} from '../assignments/hosting-model.mjs?v=volunteers-1218c';
import {hostingDraftStore} from '../assignments/hosting-drafts.mjs?v=volunteers-1218c';
import {rosterRows,scheduleView} from '../assignments/roster-model.mjs?v=volunteers-1218c';
import {catalog} from '../assets/planning-common.mjs?v=suitability-20261115-1';
import {loadRail} from '../assets/rail-network.mjs';
import {railMeetingPoints} from '../assets/rail-meeting-points.mjs';
import {mountWorkspace} from './ui.mjs?v=volunteers-1218c';
import {TYPE,docId,readRecord,validatedUpdate} from './model.mjs?v=1218a';

const root=document.getElementById('contacts');
const ids=new Set(CONGREGATIONS.map(c=>c.id));
const initialId=new URLSearchParams(location.search).get('congregation');
let serial=0,cleanup=[],workspace,activeUid='';
function reset(){
  serial++;
  cleanup.splice(0).forEach(stop=>stop());
  activeUid='';workspace?.close();workspace=null;root.replaceChildren();
}
function locked(title,description,retry=false){
  reset();
  const card=document.createElement('section');card.className='card lock';
  const h=document.createElement('h2'),p=document.createElement('p'),a=document.createElement('a');
  h.textContent=title;p.textContent=description;
  a.href=retry?'./':'../access/';a.textContent=retry?'Try again':'Sign in with the main account';
  card.append(h,p,a);root.append(card);
}
window.addEventListener('beforeunload',e=>{if(workspace?.pending()){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
observeSiteAccess(auth,user=>{
  if(!user||!isOwner(user)){
    locked('Private congregation records','Only the main account can view contacts, follow-up notes and checklist progress. After signing in, open Congregation Contacts.');return;
  }
  if(activeUid===user.uid)return;
  reset();activeUid=user.uid;
  const token=serial;
  const allowed=()=>token===serial&&isOwner(auth.currentUser)&&auth.currentUser?.uid===user.uid;
  let fresh=false,halls=[],shared=[],stations=[],choice='auto',lastId='',planProblem='',mapProblem='';
  try{lastId=hostingDraftStore(localStorage,user.uid).lastShared();}catch{}
  root.textContent='Loading the private directory…';
  function updateContext(){
    if(!allowed()||!workspace)return;
    if(!['auto','map'].includes(choice)&&!shared.some(p=>p.id===choice))choice='auto';
    const last=shared.find(p=>p.id===lastId)?.plan;
    const plan=scheduleView(last,shared,choice);
    const byId=new Map(plan?.slots.map(s=>[s.id,s]));
    const overrides=new Map(halls.filter(h=>h.recordType==='congregation-language').map(h=>[h.congregationId,h]));
    const manual=new Map(halls.filter(h=>h.recordType==='congregation-assignment'&&h.assigned!==false&&h.meetingPointId).map(h=>[h.congregationId,h]));
    const congregations=CONGREGATIONS.map(c=>({...c,language:effectiveLanguage(c,overrides.get(c.id))}));
    const rows=rosterRows({congregations,locations:[...catalog(halls),...stations]},plan);
    for(const c of rows){
      c.groups=c.groups.map(g=>({...g,day:dateLabel(g.date),delegates:byId.get(g.group)?.delegates}));
      const m=manual.get(c.id);
      if(!plan&&m)c.groups.push({status:'Manual map',place:m.meetingPointName||m.meetingPointId,address:m.meetingPointAddress});
    }
    const options=[{id:'auto',name:'Automatic · '+(plan&&choice==='auto'?plan.name:'Last open or latest proposal')},
      {id:'map',name:'Manual map only'},...shared.map(r=>({id:r.id,name:r.plan.name}))];
    workspace.setRows(rows,options,choice,id=>{choice=id;updateContext();},[planProblem,mapProblem].filter(Boolean).join(' '));
  }
  async function save(key,revision,action){
    const check=()=>{if(!allowed()||!fresh||(!ids.has(key)&&key!=='all'))throw Error('Reconnect with the main account before saving.');};
    check();
    const ref=doc(db,'reviews',docId(key));
    return runTransaction(db,async tx=>{
      check();const snapshot=await tx.get(ref);check();
      const next=validatedUpdate(snapshot.data(),key,revision,action);
      tx.set(ref,{...next,updatedAt:serverTimestamp()});
      return next;
    });
  }
  const subscribe=(type,callback,fail)=>onSnapshot(query(collection(db,'reviews'),where('recordType','==',type)),{includeMetadataChanges:true},snap=>{
    if(!allowed()||snap.metadata.hasPendingWrites)return;
    callback(snap);
  },()=>{if(allowed())fail();});
  function unavailable(){
    locked('Private directory unavailable','The latest records could not be verified. Check your connection and main account access before trying again.',true);
  }
  cleanup.push(subscribe(TYPE,snap=>{
    fresh=!snap.metadata.fromCache;
    if(!fresh){
      if(workspace)workspace.sync(null,false);
      else root.textContent='Waiting for a connection to verify private contacts…';
      return;
    }
    const records=new Map();
    try{
      for(const d of snap.docs){
        const raw=d.data(),key=raw.key;
        if(d.id!==docId(key))throw Error('Record ID mismatch.');
        if(key==='all'||ids.has(key))records.set(key,readRecord(raw,key));
      }
    }catch{unavailable();return;}
    if(!workspace){
      workspace=mountWorkspace(root,{initialId,save,confirm:message=>window.confirm(message),print:()=>window.print()});
      updateContext();
    }
    workspace.sync(records,true);
  },unavailable));
  // These sources are read-only. Only private contact records are ever written.
  cleanup.push(subscribe(HOSTING_TYPE,snap=>{
    if(snap.metadata.fromCache)return;
    shared=snap.docs.map(d=>{
      const r=d.data(),entry=readHostingRecord({...r,id:d.id});
      return entry&&{...entry,updated:r.updatedAt?.toMillis?.()||0};
    }).filter(Boolean).sort((a,b)=>b.updated-a.updated);
    updateContext();
  },()=>{planProblem='Shared schedules unavailable. Showing manual assignments.';updateContext();}));
  cleanup.push(watchHalls(list=>{if(allowed()){halls=list;updateContext();}},
    ()=>{if(allowed()){mapProblem='Map updates unavailable.';updateContext();}}));
  loadRail().then(data=>{if(allowed()){stations=railMeetingPoints(data);updateContext();}}).catch(()=>{});
});
