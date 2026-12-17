// Drive FROM the Colorado Convention Center to the current hall pin.
// Keep this independent of a congregation's assigned meeting site.
export function driveBand(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return 'Check route';
  return seconds<=4500?'≤75 min':'Over 75 min';
}
const key=p=>p&&Number(p.lat)>30&&Number(p.lat)<50&&Number(p.lng)<-90&&Number(p.lng)>-116
  ? Number(p.lng).toFixed(6)+','+Number(p.lat).toFixed(6):'';
const homeKey=home=>home?.status==='review'?'':key(home?.point);
export function centerRoutes(center,fetcher=globalThis.fetch){
  const times=new Map(),origin=key(center);
  let work=Promise.resolve();
  function ensure(homes,retry=false){
    const points=[...new Set(homes.map(homeKey).filter(Boolean))];
    work=work.then(async()=>{
      const needed=points.filter(k=>!times.has(k)||retry&&!times.get(k));
      if(!origin)return;
      for(let offset=0;offset<needed.length;offset+=65){
        const group=needed.slice(offset,offset+65);
        const url='https://router.project-osrm.org/table/v1/driving/'+[origin,...group].join(';')+
          '?sources=0&destinations='+group.map((_,i)=>i+1).join(';')+'&annotations=duration';
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),14000);
        try{
          const response=await fetcher(url,{signal:controller.signal});
          const data=await response.json();
          if(!response.ok||data.code!=='Ok'||data.durations?.[0]?.length!==group.length)throw Error('No routes');
          group.forEach((k,i)=>{
            const value=data.durations[0][i];
            const bad=data.sources?.[0]?.distance>1500||data.destinations?.[i]?.distance>1500||
              data.fallback_speed_cells?.some(([a,b])=>a===0&&b===i);
            times.set(k,!bad&&Number.isFinite(value)&&value>0?value:null);
          });
        }catch{for(const k of group)times.set(k,null);}
        finally{clearTimeout(timer);}
      }
    });
    return work;
  }
  function label(home){
    const seconds=times.get(homeKey(home));
    return driveBand(seconds)+(seconds?' · '+Math.ceil(seconds/60)+' min':'');
  }
  return {ensure,label};
}
export const withBand=c=>c?.centerDrive?c.name+' ('+c.centerDrive+' from CCC)':c?.name;
