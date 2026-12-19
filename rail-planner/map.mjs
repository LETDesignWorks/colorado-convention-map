export const colors={W:'#008c9e',E:'#7149a1',C:'#e88721',R:'#92a314',A:'#2392bf',B:'#4d8436',G:'#d5910e',N:'#a44c99',H:'#557caa',L:'#917443'}
const merc=(lat,lng)=>[(180+lng)/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2]
const point=s=>merc(s.lat,s.lng)
const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
function fitTo(rows,w,h){
 const pts=rows.map(point),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),dx=Math.max(...xs)-x,dy=Math.max(...ys)-y
 return {x:x+dx/2,y:y+dy/2,z:limit(Math.log2(Math.min((w-98)/dx,(h-126)/dy)/256),8,15),w,h}
}
const places=[
 [39.785,-104.97,'Denver',1],[39.692,-105.106,'Lakewood'],[39.70,-104.769,'Aurora'],[39.649,-105.061,'Englewood'],[39.611,-105.061,'Littleton'],[39.769,-105.222,'Golden'],[39.801,-105.101,'Arvada'],[39.57,-104.956,'Centennial'],[39.536,-104.919,'Lone Tree'],[39.543,-105.011,'Highlands Ranch'],[39.879,-104.913,'Thornton'],[39.836,-105.066,'Westminster'],[39.784,-104.845,'Central Park'],[39.506,-104.755,'Parker'],[39.664,-104.937,'University Hills'],[39.755,-105.094,'Wheat Ridge'],[39.617,-104.949,'Greenwood Village'],[39.851,-104.69,'Denver Airport'],[39.764,-104.982,'Five Points'],[39.715,-105.031,'Westwood'],[39.729,-104.957,'Congress Park'],[39.76,-105.044,'Highland'],[39.738,-105.003,'Auraria'],[39.74,-104.979,'Capitol Hill']]
const highways=[
[[39.95,-104.99],[39.87,-104.985],[39.80,-104.989],[39.777,-104.992],[39.757,-105.011],[39.742,-105.016],[39.723,-105.006],[39.719,-105.001],[39.706,-105.001],[39.70,-104.988],[39.691,-104.974],[39.687,-104.957],[39.681,-104.941],[39.65,-104.915],[39.629,-104.901],[39.598,-104.89],[39.571,-104.873],[39.528,-104.868],[39.46,-104.88]],
[[39.7,-105.36],[39.717,-105.22],[39.75,-105.18],[39.786,-105.146],[39.786,-105.109],[39.78,-105.06],[39.784,-105.02],[39.781,-105],[39.777,-104.97],[39.777,-104.928],[39.768,-104.888],[39.777,-104.811],[39.772,-104.78],[39.79,-104.59]],
[[39.649,-104.918],[39.644,-104.88],[39.663,-104.843],[39.681,-104.83],[39.711,-104.826],[39.74,-104.83],[39.769,-104.81]],
[[39.716,-105.23],[39.718,-105.134],[39.725,-105.125],[39.725,-105.014]],
[[39.709,-105.196],[39.64,-105.175],[39.59,-105.165],[39.561,-105.127],[39.559,-105.06],[39.566,-105.013],[39.566,-104.919],[39.557,-104.874],[39.563,-104.79],[39.613,-104.71],[39.717,-104.682]],
[[39.756,-105.174],[39.68,-105.081],[39.655,-105.073],[39.653,-105.024],[39.653,-104.913],[39.654,-104.66]],
[[39.72,-105.23],[39.74,-105.14],[39.74,-104.70]],
[[39.796,-105.053],[39.637,-105.053],[39.568,-105.052]],
[[39.639,-105.013],[39.744,-105.013],[39.905,-105.021]],
[[39.726,-105.012],[39.703,-104.967],[39.664,-104.89],[39.633,-104.831],[39.55,-104.769],[39.467,-104.76]]]
const parks=[
[[39.93,-105.40],[39.91,-105.23],[39.82,-105.24],[39.78,-105.215],[39.752,-105.231],[39.72,-105.215],[39.68,-105.22],[39.637,-105.189],[39.60,-105.185],[39.555,-105.14],[39.49,-105.126],[39.45,-105.169],[39.4,-105.4]],
[[39.668,-105.17],[39.667,-105.11],[39.647,-105.107],[39.636,-105.099],[39.632,-105.119],[39.648,-105.163]],
[[39.646,-104.887],[39.659,-104.84],[39.605,-104.807],[39.603,-104.848]],
[[39.57,-105.09],[39.567,-105.028],[39.507,-105.055],[39.50,-105.106]],
[[39.82,-104.90],[39.84,-104.88],[39.865,-104.787],[39.797,-104.787],[39.791,-104.88]],
[[39.747,-104.96],[39.751,-104.939],[39.744,-104.94],[39.743,-104.961]],
[[39.705,-104.974],[39.704,-104.965],[39.691,-104.965],[39.691,-104.974]],
[[39.716,-105.20],[39.716,-105.153],[39.691,-105.146],[39.694,-105.172]],
[[39.767,-105.058],[39.767,-105.039],[39.751,-105.039],[39.751,-105.058]]]
const lakes=[[[39.642,-104.866],[39.646,-104.846],[39.63,-104.829],[39.625,-104.841],[39.635,-104.857]],[[39.555,-105.075],[39.555,-105.052],[39.535,-105.07],[39.52,-105.074],[39.538,-105.081]],[[39.65,-105.129],[39.65,-105.103],[39.643,-105.117]],[[39.757,-105.055],[39.757,-105.041],[39.747,-105.041],[39.747,-105.054]]]
const river=[[39.45,-105.093],[39.55,-105.067],[39.579,-105.028],[39.599,-105.027],[39.621,-105.016],[39.664,-105.005],[39.692,-105.004],[39.721,-105.013],[39.742,-105.014],[39.758,-105.009],[39.786,-104.981],[39.824,-104.951],[39.87,-104.895],[39.95,-104.84]]
function project(cam,a,b){let [x,y]=merc(a,b),scale=256*2**cam.z;return [cam.w/2+(x-cam.x)*scale,cam.h/2+(y-cam.y)*scale]}
const coord=v=>Number(v.toFixed(2))
function tileLayer(cam){
 const z=Math.min(Math.round(cam.z),17),size=256*2**(cam.z-z),x0=cam.x*2**z-cam.w/2/size,y0=cam.y*2**z-cam.h/2/size
 let a=''
 for(let x=Math.floor(x0);x<x0+cam.w/size;x++)for(let y=Math.floor(y0);y<y0+cam.h/size;y++){
  a+='<img alt="" draggable="false" decoding="async" style="width:'+Math.ceil(size+0.5)+'px;height:'+Math.ceil(size+0.5)+'px;left:'+Math.round((x-x0)*size)+'px;top:'+Math.round((y-y0)*size)+'px" src="https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png">'
 }
 return a
}
const svg=(w,h,body,cls)=>'<svg class="'+cls+'" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg">'+body+'</svg>'
function draw(cam,rows,shapes,filter,print=false){
 const {w,h,z}=cam
 const xy=(a,b)=>project(cam,a,b).map(coord),path=arr=>'M'+arr.map(p=>xy(...p).join(',')).join('L')
 const pth=(arr,c,width,other='')=>'<path d="'+path(arr)+'" fill="none" stroke="'+c+'" stroke-width="'+width+'" '+other+'/>'
 const fill=(arr,c)=>'<path d="'+path(arr)+'Z" fill="'+c+'"/>'
 const txt=(x,y,t,size,color,weight=600)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-weight="'+weight+'" font-size="'+size+'" fill="'+color+'" stroke="#ffffff" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">'+t+'</text>'
 let under='<rect width="100%" height="100%" fill="#eef1f3"/>'+parks.map(a=>fill(a,'#d1e5d2')).join('')+lakes.map(a=>fill(a,'#a7d8ee')).join('')+pth(river,'#aed7e9',3.5)
 for(const line of highways)under+=pth(line,'#d7dee2',4)+pth(line,'#fff',2.5)
 let names='',tracks='',labels='',pins='',stems='',dots='',occupied=[]
 const rect=(x,y,rx,ry)=>({x,y,rx,ry}),over=(p,arr=occupied)=>arr.some(q=>Math.abs(p.x-q.x)<p.rx+q.rx&&Math.abs(p.y-q.y)<p.ry+q.ry)
 const stationXY=s=>xy(s.lat,s.lng)
 const visible=rows.filter(s=>{let [x,y]=stationXY(s);return x>-14&&x<w+14&&y>-14&&y<h+14})
 const running=new Set(rows.flatMap(s=>[...s.lines]).filter(l=>filter.line?filter.line===l:'CEWR'.includes(l)||filter.commuter||rows.some(s=>s.active&&s.commuter)))
 for(const [l,line] of Object.entries(shapes))if(running.has(l)){
  tracks+=pth(line,'#fff',6.6)+pth(line,colors[l],3.8)
 }
 if(rows.some(s=>s.pending)){
  for(const chain of [[58,67,69,71,73,74,75,57],[73,72,70,67]]){
   const arr=chain.map(n=>filter.base.find(s=>s.id==='rtd-'+n)).filter(Boolean).map(s=>[s.lat,s.lng])
   if(arr.length>1)tracks+=pth(arr,'#a37e4c',2.6,'stroke-dasharray="4 3"')
  }
 }
 const actual=visible.map(s=>rect(...stationXY(s),6.2,6.2))
 const dist=(x,y)=>Math.sqrt(x*x+y*y)
 const pinsFor=[]
 for(const s of [...visible].sort((a,b)=>Number(b.active)-Number(a.active)||a.name.localeCompare(b.name))){
  let [x,y]=stationXY(s),a=s.active,rad=a?15.5:6.4
  const special={178:[-40,-36],177:[-18,31],176:[8,-36],175:[53,40],60:[-26,-5],128:[32,0]}
  let offset=a&&z<12.5&&w>350&&visible.length>3?special[s.id.slice(4)]:null
  let tx=x,ty=y-(a?18:0)
  if(offset){tx=x+offset[0];ty=y+offset[1]}
  if(over(rect(tx,ty,rad,rad))||tx<rad||tx>w-rad||ty<rad||ty>h-rad){
   let best=Infinity
   for(let radius=0;radius<100;radius+=5)for(let theta=0;theta<6.28;theta+=0.29){
    const xx=x+Math.cos(theta)*radius,yy=y+Math.sin(theta)*radius
    if(xx<rad+2||xx>w-rad-2||yy<rad+2||yy>h-rad-2||over(rect(xx,yy,rad,rad)))continue
    let cost=dist(xx-(x+(offset?.[0]||0)),yy-(y+(offset?.[1]??(a?-18:0))))+radius*0.45
    if(cost<best){best=cost;tx=xx;ty=yy}
    if(best<radius*.45)break
   }
  }
  tx=coord(tx);ty=coord(ty)
  occupied.push(rect(tx,ty,rad,rad))
  const color=a?'#1155ad':s.pending?'#b46d1c':'#596d85'
  if(dist(x-tx,y-ty)>5)stems+='<path d="M'+x+','+y+' L'+tx+','+ty+'" stroke="'+color+'" stroke-width="'+(a?1.9:1.1)+'"/><circle cx="'+x+'" cy="'+y+'" r="'+(a?3.5:1.7)+'" fill="'+color+'"/>'
  let idx=filter.numbers.get(s.id)
  let content=a?'<circle class="core" r="14" fill="#135bb8" stroke="white" stroke-width="2.5"/><text y="4.7" fill="white" font-weight="750" font-size="13.5" text-anchor="middle">'+idx+'</text>':'<circle class="core" r="5" fill="'+(s.pending?'#ffe2aa':'#fff')+'" stroke="'+color+'" stroke-width="2.4"/>'+(s.pending?'<path d="M-2 0h4" stroke="'+color+'" stroke-width="1.6"/>':'')
  let tag='<g data-pin="'+s.id+'" transform="translate('+tx+','+ty+')" '+(print?'':'role="button" tabindex="0" aria-label="'+s.name.replaceAll('&','&amp;')+', '+(a?'selected':'alternative')+'"')+'><circle r="'+(a?16:9)+'" fill="transparent"/>'+content+'</g>'
  if(a)pins+=tag
  else dots+=tag
  pinsFor.push({s,tx,ty})
 }
 let blockers=occupied.concat(actual)
 for(let {s,tx,ty} of pinsFor)if(s.active||z>=12.3||rows.length===1){
  const t=s.name,half=t.length*3.6+5,side=s.id==="rtd-128"||s.id==="rtd-175"?1:s.id==="rtd-60"?-1:tx<w*.53?-1:1
  for(const [dx,dy] of [[side*(half+17),0],[-side*(half+17),0],[0,-27],[0,28],[side*(half+17),-13],[side*(half+17),13],[-side*(half+17),17]]){
   const p=rect(tx+dx,ty+dy,half,9)
   if(p.x<half||p.x>w-half||p.y<10||p.y>h-10||over(p,blockers))continue
   labels+=txt(p.x,p.y+4,t.replaceAll('&','&amp;'),s.active?13:12,s.active?'#0c3870':'#425870',s.active?720:550);blockers.push(p);break
  }
 }
 for(let [a,b,n,big] of places){
  const [x,y]=xy(a,b),p=rect(x,y,n.length*(big?6:4.4),10)
  if(x<p.rx||x>w-p.rx||y<10||y>h-10||over(p,blockers))continue
  names+=txt(x,y+4,n.toUpperCase(),big?18:11.5,big?'#506984':'#75899c',big?740:580);blockers.push(p)
 }
 for(const [l,a,b] of [['W',39.709,-105.154],['C',39.595,-105.023],['R',39.693,-104.816],['E',39.601,-104.876],['A',39.777,-104.756],['G',39.797,-105.112],['N',39.85,-104.947],['B',39.819,-105.024]]){
  if(!running.has(l))continue
  let [x,y]=xy(a,b)
  if(x<12||y<12||x>w-12||y>h-12||over(rect(x,y,10,10),occupied))continue
  labels+='<g transform="translate('+x+','+y+')"><rect x="-10" y="-10" width="20" height="20" fill="'+colors[l]+'" rx="5" stroke="white" stroke-width="1.5"/><text y="4.5" text-anchor="middle" font-weight="750" font-size="13" fill="white">'+l+'</text></g>'
 }
 const top=tracks+stems+labels+dots+pins
 return print?svg(w,h,under+names+top,'printed'):svg(w,h,under+names,'base')+'<div class="tiles">'+tileLayer(cam)+'</div>'+svg(w,h,top,'overlay')
}
export function printMap(rows,shapes,f){return draw(fitTo(rows,770,530),rows,shapes,f,true)}
export function initMap(root,base,shapes,onPick){
 let rows=base,cam=null,filter,drag=null,raf=0
 const frame=root.parentElement,tip=document.getElementById('tip')
 const fit=()=>{if(!root.clientWidth||!filter)return;cam=fitTo(rows.length?rows:base.filter(s=>!s.commuter),root.clientWidth,root.clientHeight);paint()}
 function paint(){
  if(!cam)return;tip.hidden=true
  root.innerHTML='<div class="canvas">'+draw(cam,rows,shapes,filter)+'</div>'
  root.querySelectorAll('img').forEach(i=>{const ready=()=>{i.style.opacity=1;const c=i.closest(".canvas");if(c&&Array.from(c.querySelectorAll("img")).every(im=>im.naturalWidth>0))c.classList.add("loaded")};i.onload=ready;if(i.complete&&i.naturalWidth)ready()})
 }
 new ResizeObserver(()=>{if(root.clientWidth&&cam&&(cam.w!==root.clientWidth||cam.h!==root.clientHeight))fit()}).observe(root)
 const zoom=(delta,x=cam.w/2,y=cam.h/2)=>{
  let k=256*2**cam.z;cam.z=limit(cam.z+delta,8,17);let diff=1/k-1/(256*2**cam.z)
  cam.x+=(x-cam.w/2)*diff;cam.y+=(y-cam.h/2)*diff;cancelAnimationFrame(raf);raf=requestAnimationFrame(paint)
 }
 document.getElementById('plus').onclick=()=>zoom(.75)
 document.getElementById('minus').onclick=()=>zoom(-.75)
 document.getElementById('fit').onclick=fit
 const expand=document.getElementById('expand')
 expand.onclick=()=>{const on=frame.classList.toggle('big');expand.setAttribute('aria-label',on?'Exit expanded map':'Expand map');expand.title=expand.getAttribute('aria-label');document.body.classList.toggle('noscroll',on)}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&frame.classList.contains('big')&&!document.querySelector('dialog[open]'))expand.click()})
 const pointers=new Map()
 root.onpointerdown=e=>{
  if(e.button!==0)return
  pointers.set(e.pointerId,[e.clientX,e.clientY]);root.setPointerCapture(e.pointerId)
  if(pointers.size===2){drag={dist:gap(),z:cam.z};return}
  drag={x:e.clientX,y:e.clientY,pin:e.target.closest('[data-pin]')?.dataset.pin};tip.hidden=true
 }
 function gap(){let [a,b]=[...pointers.values()];return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}
 root.onpointermove=e=>{
  if(!drag){
   const id=e.target.closest('[data-pin]')?.dataset.pin
   if(!id){tip.hidden=true;return}
   const box=root.getBoundingClientRect(),s=rows.find(t=>t.id===id)
   tip.textContent=s.name+' · '+(s.pending?'Rail suspended':s.lines.split('').join(' / '));tip.hidden=false
   tip.style.left=limit(e.clientX-box.left+12,4,box.width-tip.offsetWidth-5)+'px';tip.style.top=Math.max(4,e.clientY-box.top-52)+'px';return
  }
  if(!pointers.has(e.pointerId))return
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(drag.dist&&pointers.size===2){zoom(drag.z+Math.log2(gap()/drag.dist)-cam.z);return}
  if(drag.dist)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true
  if(drag.moved)root.firstElementChild.style.transform='translate('+dx+'px,'+dy+'px)'
 }
 root.onpointerleave=()=>tip.hidden=true
 root.onpointerup=root.onpointercancel=e=>{
  pointers.delete(e.pointerId)
  if(!drag)return
  if(drag.moved){const scale=256*2**cam.z;cam.x-=(e.clientX-drag.x)/scale;cam.y-=(e.clientY-drag.y)/scale;paint()}
  else if(drag.pin&&e.type==='pointerup')onPick(drag.pin)
  drag=null
 }
 root.onwheel=e=>{e.preventDefault();let r=root.getBoundingClientRect();zoom(e.deltaY>0?-.28:.28,e.clientX-r.left,e.clientY-r.top)}
 root.onkeydown=e=>{
  let pin=e.target.closest('[data-pin]')
  if(pin&&['Enter',' '].includes(e.key)){e.preventDefault();onPick(pin.dataset.pin);return}
  if(['+','=','-'].includes(e.key))zoom(e.key==='-'?-.7:.7)
  if(e.key.startsWith('Arrow')){e.preventDefault();let n=60/(256*2**cam.z);cam.x+=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0;cam.y+=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0;paint()}
 }
 return {update(items,f){rows=items;filter=f;fit()},highlight(id){for(let p of root.querySelectorAll('[data-pin]'))p.classList.toggle('hot',p.dataset.pin===id)},focus(s){cam={...fitTo([s],root.clientWidth,root.clientHeight),z:14};paint()}}
}
