import {cleanHostingPlan} from './hosting-model.mjs?v=field-service-1217c';

const prefix='denver2027.dailyHosting.autosave.v1.';
export function hostingDraftStore(storage,owner=''){
 const scope=prefix+(owner?'user.'+encodeURIComponent(owner):'device');
 const key=id=>scope+(id?'.shared.'+encodeURIComponent(id):'.draft');
 return {
  lastShared(){return storage?.getItem(scope+'.open')||'';},
  read(id=''){
   const raw=storage?.getItem(key(id));
   if(!raw)return null;
   const saved=JSON.parse(raw);
   return {plan:cleanHostingPlan(saved.plan),revision:saved.revision,dirty:saved.dirty===true,editing:saved.editing,sent:saved.sent};
  },
  write(plan,ref,dirty,editing=false,sent=null){
   if(!storage)throw Error('Device storage is unavailable.');
   storage.setItem(key(ref?.id),JSON.stringify({plan,revision:ref?.revision??null,dirty,editing,sent}));
   storage.setItem(scope+'.open',ref?.id||'');
  },
  checkpoint(plan){
   if(!storage)throw Error('Device storage is unavailable.');
   storage.setItem(scope+'.checkpoint',JSON.stringify(plan));
  },
  readCheckpoint(){
   // The original Save on this device button used one device-wide checkpoint.
   const raw=storage?.getItem(scope+'.checkpoint')||storage?.getItem('denver2027.dailyHosting.v1');
   return raw?cleanHostingPlan(JSON.parse(raw)):null;
  }
 };
}
