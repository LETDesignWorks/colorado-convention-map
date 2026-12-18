import {railDetails,closeupPage,closeStyles} from './rail-closeups.mjs?v=volunteers-1218c';
import {assignmentsAt,prepareGuide} from './rail-guide.mjs?v=volunteers-1218c';
import {railParking,railPoints} from './rail-parking.mjs?v=field-service-1217c';
import {validParkingPoint} from './parking-model.mjs';
import {serviceDay} from './schedule-labels.mjs';
import {usagePages,usePrintStyles} from './location-use.mjs?v=rail-label-1217b';
import {atlasFor,escapeText as esc,gapPages,gapStyles,gapSummary,mapSheets,loadMeetingTimes,timeFor} from './meeting-atlas.mjs?v=volunteers-1218c';
import {mapPage,streetUrl,railPage} from './meeting-map-page.mjs?v=volunteers-1218c';
import {picks} from './rail-picks.mjs';

// Request a map extent only. No names, addresses, group data or dates are sent.
async function streetBackgrounds(sheets,signal){
 const ready=new Map(),queue=[...new Set(sheets.map(s=>streetUrl(s)).filter(Boolean))];
 const roads=new Map(sheets.filter(s=>s.detail).map(s=>[streetUrl(s),streetUrl(s,true)]));
 const limit=Date.now()+15000;
 async function load(){
  while(queue.length&&!signal.aborted&&Date.now()<limit){
   const url=queue.shift(),img=new Image();
   img.referrerPolicy='no-referrer';
   const request=src=>new Promise(resolve=>{
    const end=ok=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);img.onload=img.onerror=null;resolve(ok);};
    const cancel=()=>{img.removeAttribute('src');end(false);};
    const timer=setTimeout(cancel,Math.min(7000,limit-Date.now()));
    signal.addEventListener('abort',cancel,{once:true});
    img.onload=()=>end(img.naturalWidth===750&&img.naturalHeight===693);
    img.onerror=()=>end(false);img.src=src;
   });
   const loaded=await request(url);
   if(loaded||(!signal.aborted&&Date.now()<limit&&roads.has(url)&&await request(roads.get(url))))ready.set(url,img);
  }
 }
 await Promise.all(Array.from({length:5},load));
 return ready;
}

export function railOverview(stops,locations,atlas,day='',report=null){
 const items=stops.map(spot=>{
  const station=locations.find(p=>String(p.id)===spot.id),site=atlas.sites.find(s=>s.id===spot.id);
  const dates=[...new Set((site?.entries||[]).map(e=>e.date).filter(d=>d&&(!day||day===d)))];
  const assignments=report?assignmentsAt(report,atlas,spot.id,day).map(a=>a.status?{...a,names:a.status+' · '+a.names}:a):[];
  const days=dates.length?dates.sort().map(d=>{const {weekday,monthDay}=serviceDay(d);return weekday.slice(0,3)+' '+monthDay;}).join(', '):assignments.map(r=>r.when).join(', ')||'No meeting';
  const from=validParkingPoint(station)?{lat:+station.lat,lng:+station.lng}:null;
  return {spot,days,assignments,stationAddress:station?.address||'',points:railPoints(spot,station),parking:railParking(spot,station),name:(station?.name||spot.id)+(from?'':' · Pin needed'),from};
 });
 return {rail:true,site:{pin:null},items};
}

export const printStyles=gapStyles+usePrintStyles+closeStyles+`
@page{size:letter landscape;margin:.4in}
*{box-sizing:border-box}
body{font:10pt/1.3 Arial,sans-serif;color:#153652;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section+section{break-before:page}h1{margin:0 0 5pt;font-size:16pt;line-height:1.15}p{margin:0 0 7pt}
table{width:100%;border-collapse:collapse;table-layout:fixed}
tr{break-inside:avoid}td,th{padding:4pt;vertical-align:top;text-align:left;border-bottom:1px solid #cbd5df;overflow-wrap:anywhere}
th{background:#e5f2f5}small{display:block;color:#445564}
.atlas-sheet{break-inside:avoid}.atlas-sheet h1{margin-top:3pt;font-size:16pt;overflow-wrap:anywhere}
.atlas-address{font-size:10pt;color:#415b73;margin-bottom:4pt;overflow-wrap:anywhere}
.atlas-foot{padding-top:6pt;border-top:1pt solid #b0c5d4;font-size:8.6pt;line-height:1.5;color:#385369}
.cap-flag{display:block;width:max-content;max-width:100%;margin:2pt 0;padding:1pt 3pt;color:#07543d;background:#dff6e8;border:1pt solid currentColor;border-radius:3pt;font-size:9pt}
.cap-at{color:#764006;background:#fff3d9}.cap-guide{font-size:9pt;color:#164761}
.rail-layout{display:grid;grid-template-columns:43% minmax(0,1fr);gap:14pt;align-items:start;margin:5pt 0 8pt}
.union-times{margin-top:6pt;font-size:9.2pt;line-height:1.14;font-variant-numeric:tabular-nums}
.union-times caption{text-align:left;padding:3pt 5pt;color:white;background:#154465;font-weight:bold}
.union-times td,.union-times th{padding:2pt 4pt;border:0;background:none;vertical-align:middle}
.union-times th{width:48%;color:#154465}
.union-times tr:nth-child(odd){background:#eff5f6}
.union-times b{display:inline-block;min-width:14pt;color:#1657ab}
.union-note{font-size:8.4pt;line-height:1.16;margin-top:4pt;color:#385369}
@media print{
 .rail-layout{grid-template-columns:40% minmax(0,1fr);gap:11pt}
 .rail-layout .rail-entry{padding:4pt 0;line-height:1.16;font-size:9.25pt}
 .rail-layout .rail-entry h2{font-size:10.5pt;margin-bottom:2pt}
 .rail-sheet .atlas-foot{font-size:8.4pt;line-height:1.26;padding-top:4pt}
 .rail-closeup .close-layout{grid-template-columns:55% minmax(0,1fr)}
 .rail-closeup .stop-detail{padding:7pt 0}
}
.rail-sheet .map-kicker{color:#245784;font-weight:bold;font-size:9pt}
.rail-sheet p{font-size:9.5pt;color:#375770}
.rail-network{break-inside:avoid}
.rail-network>svg{display:block;width:100%;height:auto;margin:auto}
.rail-entry{padding:5pt 0 6pt;border-top:1px solid #b7cddc;break-inside:avoid;overflow-wrap:anywhere;line-height:1.24;font-size:9.6pt}
.rail-entry h2{margin:0 0 3pt;font-size:11pt;display:flex;align-items:center;gap:6pt}
.rail-num{display:inline-grid;place-items:center;flex:none;width:17pt;height:17pt;border-radius:50%;color:white;background:#1657ab;font-size:10pt}
.rail-dates{font-size:9pt;margin-left:auto;text-align:right;color:#194f80;max-width:55%}
.rail-line{display:grid;grid-template-columns:42pt minmax(0,1fr);align-items:baseline}
.rail-line b{font-size:9pt;color:#09634f}.rail-line a{color:#133e67;text-underline-offset:1.5pt;text-decoration-color:#8ba6bc}
.rail-lot{margin-top:2pt}.rail-lot b{color:#295584}.rail-caution{display:block;color:#8a410f;font-size:9pt}
@media screen and (max-width:820px){.rail-layout{grid-template-columns:1fr}.rail-layout svg{max-width:440px;margin:auto}}
.service-schedule thead{display:table-header-group}
.service-schedule th{background:#dbeaf1;color:#173c56;vertical-align:middle}
.service-schedule th:nth-child(4),.assigned-delegates{text-align:center}
.assigned-delegates{font-size:11pt;font-weight:bold;font-variant-numeric:tabular-nums}
.service-schedule .capacity-key{background:#f0f7f5;color:#234953;font-size:8.8pt;line-height:1.32}
.capacity-key strong,.atlas-foot .capacity-key strong{color:#07543d}
.joint-travel{display:flex;flex-wrap:wrap;gap:1pt 6pt;padding:3pt 4pt;margin:0 0 3pt;border-left:2pt solid #126157;background:#eef7f5;color:#134f4b;font-size:8.6pt}
.schedule-member{font-size:9.5pt;line-height:1.24}
.schedule-member+.schedule-member{margin-top:3pt}
.schedule-member small{font-size:8.5pt}
.service-weekday{display:inline-block;white-space:nowrap;padding:0 3pt;border-radius:3pt;background:#e8f1ff;color:#194d84;font-size:8.8pt;font-weight:bold}
.schedule-count{font-size:9pt;font-weight:bold;color:#873b1a}
@media screen{body{background:#e6edf1;padding:10px}body>section{margin:0 auto 12px;padding:3%;background:white;max-width:10.9in;box-shadow:0 1px 5px #163d5522}section:last-child{margin-bottom:0}}
`;

// Keep the selected-station packet on letter paper alongside its close-ups.
// The overview pairs and the standalone network use a full 11-by-17 sheet.
const largeRailStyles=`
@page{size:17in 11in;margin:.4in}
@media print{
 .rail-network>svg{max-width:15.65in}
 .rail-comparison .rc-kicker,.rc-foot{font-size:11pt}
 .rail-comparison h1{font-size:22pt}
 .rail-comparison p{font-size:12pt}
 .rc-list{font-size:11.4pt}
 .rc-row,.rc-group{padding:4.2pt}
 .rc-row b{min-width:22pt}
 .rc-dense .rc-row{font-size:10pt;padding-block:3pt}
}`;

export function openPrintPreview(doc,report,data,label,scheduleHtml,{maps=false,siteId='',useOnly=false,railOnly=false,selectedStops=null,railMode=''}={}){
 const atlas=atlasFor(report,data,label),{manual,sites,summary}=atlas;
 const stops=selectedStops||picks(report.plan||{});
 const dialog=doc.createElement('dialog');
 dialog.className='meeting-print';
 dialog.setAttribute('aria-labelledby','print-map-title');
 const option=(value,name)=>'<option value="'+esc(value)+'">'+esc(name)+'</option>';
 dialog.innerHTML=`<div class="mp-top"><div><h2 id="print-map-title">Print / Save PDF</h2>
 <p>${manual?'Manual assignments only · Weekdays as saved':esc(report.plan.name)}</p></div>
 <button type="button" data-close class="btn outline">Close</button></div>
 <div class="mp-controls">
 <label>Print content<select data-mode>
 ${manual?'':'<option value="schedule">Schedule</option><option value="use">Meeting location use</option><option value="both">Schedule + location maps</option><option value="over70">Over 70 delegates only</option><option value="atleast70">70 or more delegates</option>'}
 <option value="maps">Location maps only</option>${stops.length?'<option value="rail">Selected rail stations only</option>':''}
 <option value="rail-all">Selected + potential rail stations</option><option value="rail-alternatives">Potential rail stations only</option>
 <option value="rail-network">RTD rail network only</option>
 <option value="gaps">Unassigned congregations only</option></select></label>
 <label ${manual?'hidden':''}>Service date<select data-day><option value="">All service dates</option>
 ${(manual?[]:report.days.filter(d=>d.rows.length)).map(d=>option(d.date,label(d.date))).join('')}</select></label>
 <label>Meeting location<select data-site><option value="">All meeting locations</option>${sites.map(s=>option(s.id,s.name)).join('')}</select></label>
 <label data-style-label>Map style<select data-style><option value="street">Roads &amp; places</option><option value="simple">Simple pins</option></select></label>
 <label data-details-label hidden><input type="checkbox" data-closeups checked> Include station close-ups</label>
 <a data-download class="btn primary" hidden>Download PDF</a>
 <a data-open target="_blank" rel="noopener" class="btn outline" hidden>Open PDF ↗</a>
 <button type="button" data-print class="btn primary">Print / Save PDF</button></div>
 <div class="mp-info"><strong>${gapSummary(summary)}</strong><span data-message role="status"></span>
 <button type="button" data-retry class="text-button" hidden>Retry drive times</button></div>
 <iframe title="Print preview of congregation assignments"></iframe>
 <iframe title="Rail guide PDF" data-rail-pdf hidden></iframe>`;
 doc.body.append(dialog);
 const get=s=>dialog.querySelector(s),mode=get('[data-mode]'),when=get('[data-day]'),where=get('[data-site]'),frame=get('iframe');
 const message=get('[data-message]'),print=get('[data-print]'),retry=get('[data-retry]');
 const guideFrame=get('[data-rail-pdf]'),download=get('[data-download]'),open=get('[data-open]');
 let controller,guideUrl;
 function clearGuide(){
  if(!guideUrl)return;
  guideFrame.hidden=download.hidden=open.hidden=true;
  guideFrame.removeAttribute('src');
  download.removeAttribute('href');open.removeAttribute('href');
  frame.hidden=false;
  URL.revokeObjectURL(guideUrl);
  guideUrl=null;
 }
 function showGuide(result,note){
  guideUrl=URL.createObjectURL(new Blob([result.content],{type:'application/pdf'}));
  download.download=result.name;
  download.href=open.href=guideUrl;
  download.hidden=open.hidden=false;
  frame.hidden=true;
  const viewer=doc.defaultView.navigator.pdfViewerEnabled!==false;
  if(viewer)guideFrame.src=guideUrl+'#view=FitH';
  guideFrame.hidden=!viewer;
  print.hidden=!viewer;
  print.disabled=false;
  message.textContent=note+(viewer?'':' Use Download PDF to view and print this guide.');
 }
 const out=frame.contentDocument;
 const defaultTitle='Denver 2027 · '+(manual?'Manual assignments':'Service schedule');
 const style=out.createElement('style');style.textContent=printStyles;out.head.append(style);
 if(useOnly&&!manual)mode.value='use';
 if(maps||manual)mode.value=sites.length?'maps':'gaps';
 if(sites.some(s=>s.id===siteId))where.value=siteId;
 if(railOnly&&stops.length)mode.value='rail';
 const fullRailMap=kind=>['rail-all','rail-alternatives','rail-network'].includes(kind);
 if(fullRailMap(railMode))mode.value=railMode;
 function show(html){
  out.body.innerHTML=html;frame.contentWindow.scrollTo(0,0);
 }
 async function update(){
  controller?.abort();controller=new AbortController();clearGuide();print.hidden=false;
  const {signal}=controller,kind=mode.value,rail=kind==='rail',includeMaps=['both','maps','rail'].includes(kind),onlyGaps=kind==='gaps';
  const fullMap=fullRailMap(kind),networkOnly=kind==='rail-network';
  out.title=fullMap||rail?'Denver 2027 · '+mode.selectedOptions[0].textContent.replace(/ only$/,'')+(networkOnly?'':' + RTD network'):defaultTitle;
  get('[data-style-label]').hidden=!includeMaps;
  when.parentElement.hidden=manual||fullMap;
  where.parentElement.hidden=fullMap||rail;
  get('.mp-info strong').hidden=fullMap||rail;
  where.disabled=when.disabled=onlyGaps||kind==='use';retry.hidden=true;print.disabled=true;
  if(rail)where.disabled=true;
  const potential=kind==='rail-alternatives',closeups=get('[data-closeups]').checked;
  get('[data-details-label]').hidden=!rail&&!potential;
  get('[data-style] option[value="street"]').textContent=rail&&closeups?'Detailed station guide':'Roads & places';
  style.textContent=printStyles;
  let networkPage='',guideNote='';
  const networkNote='RTD network · 77 stations';
  if(rail||fullMap){
   message.textContent='Preparing rail maps…';
   show('');
   try{
    const [{railComparison,comparisonRows,comparisonStyles},{railNetworkSvg}]=await Promise.all([
     import('./rail-overview.mjs?v=volunteers-1218c'),import('./rail-network.mjs?v=volunteers-1218c')
    ]);
    if(signal.aborted)return;
    // All three packets share the same current selection and station codes.
    const options={stops,locations:data.locations,atlas};
    const groups=comparisonRows(options);
    if(rail&&when.value){
     for(const station of groups.selected){
      const entries=atlas.sites.find(s=>s.id===station.id)?.entries||[];
      station.volunteers=entries.some(e=>e.date===when.value&&(e.reserve||e.role==='Backup'));
     }
    }
    const detailed=rail&&closeups&&get('[data-style]').value==='street';
    if((fullMap||detailed)&&doc.defaultView?.URL?.createObjectURL){
     try{
      const guide=await prepareGuide({kind,stops,groups,report,atlas,day:when.value,signal,closeups});
      if(signal.aborted)return;
      if(guide){
       const note=rail?'6 selected stations · Page 2 · '+networkNote+' · 6 close-ups'+
         (!guide.hasMeetings?' · No assignments in this view.':manual?' · Manual assignments only.':''):
         networkOnly?networkNote:(kind==='rail-all'?'6 selected · ':'')+'12 potential stations · Page 2 · '+networkNote;
       showGuide(guide,note+(potential&&closeups?' · Pages 3–14 · Station maps, parking and suggested meeting places':''));
       return;
      }
      guideNote=' Using the current station list and map pins.';
     }catch(error){
      if(signal.aborted)return;
      clearGuide();
      guideNote=' Detailed PDF unavailable. Showing the printable map for this plan.';
     }
    }
    networkPage='<section class="rail-network" aria-label="RTD rail network">'+railNetworkSvg(groups)+'</section>';
    if(fullMap){
     style.textContent=printStyles+'\n'+comparisonStyles+largeRailStyles;
     const {html,note}=networkOnly
      ?{html:'',note:groups.selected.length+' selected · '+groups.alternatives.length+' potential stations'}
      :railComparison({...options,alternativesOnly:potential});
     let details=[];
     if(potential&&closeups&&groups.alternatives.length){
      const {potentialDetails,potentialStyles}=await import('./rail-potential.mjs?v=volunteers-1218c');
      if(signal.aborted)return;
      details=potentialDetails(groups);
      style.textContent+='\n'+potentialStyles;
     }
     show(html+networkPage+details.join(''));
     const bases=[...out.querySelectorAll('img.rail-base')];
     await Promise.all(bases.map(img=>img.decode().catch(()=>{})));
     if(signal.aborted)return;
     message.textContent=note+(networkOnly?' · ':' · Page 2 · ')+networkNote+
      (details.length?' · '+details.length+' close-ups with parking and meeting places':'')+
      (bases.some(img=>!img.naturalWidth)?' Street map unavailable. Check the station pins.':'')+guideNote;
     print.disabled=false;
     return;
    }
   }catch(error){
    if(!signal.aborted)throw error;
    return;
   }
  }
  if(kind==='use'){
   const html=usagePages(report.use);
   show(html||'<section>No locations to review.</section>');
   message.textContent=html?'Full schedule · '+report.use.summary:'No locations to review.';
   print.disabled=!html;return;
  }
  const sheets=rail?[railOverview(stops,data.locations,atlas,when.value,report)]:mapSheets(atlas,where.value,when.value);
  if(rail&&get('[data-closeups]').checked)sheets.push(...railDetails(sheets[0]));
  const list=!rail&&(summary.count||onlyGaps)?gapPages(summary,manual):'';
  if(!onlyGaps&&!sheets.length){
   const note='No assignments match. Choose another location or service date.';
   message.textContent=note;show('<section>'+note+'</section>');return;
  }
  const candidates=['over70','atleast70'].includes(kind);
  const schedule=kind==='both'||kind==='schedule'||candidates?scheduleHtml(when.value,where.value,gapSummary(summary),kind):'';
  if(candidates&&!schedule){
   const note='No groups meet this threshold for the selected date and location.';
   message.textContent=note;show('<section>'+note+'</section>');return;
  }
  const review=['schedule','both','maps'].includes(kind)&&!manual?usagePages(report.use,where.value):'';
  let backgrounds=new Map(),networkNumber;
  const render=()=>show(schedule+(includeMaps?sheets.map((s,i)=>{
   const street=backgrounds.get(streetUrl(s))?.src||'';
   if(s.detail)return closeupPage(s,street);
   if(!rail)return mapPage(s,atlas,i,sheets.length,street);
   const overview=railPage(s,atlas,street);
   // A long custom selection can require more than one overview sheet.
   networkNumber=1+(overview.match(/<section\b/g)||[]).length;
   return overview+networkPage;
  }).join(''):'')+review+list);
  render();
  let note='Unassigned names cover the full roster.';
  if(includeMaps){
   const progress=(i,n)=>{message.textContent='Checking drives from home halls to meeting pins… '+(n?i+' / '+n:'');};
   const roads=get('[data-style]').value==='street';
   message.textContent=roads?'Loading roads and places…':'Preparing pins…';
   const bg=roads?streetBackgrounds(sheets,signal):Promise.resolve(new Map());
   if(!rail)await loadMeetingTimes(sheets,{signal,progress});
   backgrounds=await bg;
   if(signal.aborted)return;
   const entries=sheets.flatMap(s=>s.items);
   const missing=entries.filter(e=>timeFor(e)===undefined);
   retry.hidden=!missing.some(e=>e.key);
   render();
   note=sheets.length+' map '+(sheets.length===1?'sheet':'sheets')+' · '+(missing.length?missing.length+' drives need a route or pin check.':'Drives are from home halls to meeting pins.');
   if(rail)note=stops.length+' selected stations · Page '+networkNumber+' · '+networkNote+(sheets.length>1?' · '+(sheets.length-1)+' close-ups · Approximate pins.':'');
   const fallback=roads?sheets.filter(s=>!backgrounds.has(streetUrl(s))).length:0;
   if(fallback)note+=' Background unavailable on '+fallback+' sheet(s). Showing simple pins.';
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }
  if(signal.aborted)return;
  message.textContent=note+guideNote;print.disabled=false;
 }
 function refresh(){update().catch(()=>{message.textContent='Could not prepare this preview. Close and try again.';print.disabled=true;});}
 for(const field of [mode,where,when,get('[data-style]'),get('[data-closeups]')])field.addEventListener('change',refresh);
 retry.addEventListener('click',refresh);
 print.addEventListener('click',()=>{
  const target=guideUrl?guideFrame:frame;
  try{target.contentWindow.focus();target.contentWindow.print();}
  catch{message.textContent=guideUrl?'Open the PDF in a new tab and use the PDF print button.':'Close and reopen the preview to print.';}
 });
 get('[data-close]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{controller?.abort();clearGuide();dialog.remove();},{once:true});
 dialog.showModal();refresh();mode.focus();
}
