// Schematic derived from RTD's rail map and approved January 3, 2027
// changes. The T ends January 3. D/H/L are context, not operating trains.
// Station codes are supplied by the same lists as the geographic overview.
const navy='#16334c', muted='#405d70', white='#ffffff', pale='#d2e0e5';
const selectedColor='#00685c', potentialColor='#984208', inactive='#85939e';
const colors={W:'#009ba9', C:'#f58d35', E:'#582b85', R:'#b4c900',
  A:'#4bb6df', B:'#4a962a', G:'#f3af19', N:'#9f29af'};
const special=new Set(['A','C','R','G']);
const rtd='https://www.rtd-denver.com';
const nextRide='https://app.rtd-denver.com';
const clean=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// id, name, marker, label anchor. ID numbers match data/rtd-rail.json.
// A slash in the name separates intersections; | sets a second label line.
const stops=[
  [222,'Wheat Ridge|Ward Road',69,175,69,142,'middle'],
  [223,'Arvada Ridge',115,175,115,199,'middle'],
  [34,'Olde Town|Arvada',163,175,163,142,'middle'],
  [224,'60th / Sheridan|Arvada Gold Strike',216,175,216,199,'middle'],
  [225,'Clear Creek|Federal',263,175,255,142,'middle'],
  [228,'Westminster',297.5,111,280,115,'end'],
  [226,'Pecos Junction',294,229,275,233,'end',7],
  [227,'41st / Fox',294,249,275,253,'end',7],
  [256,'Eastlake / 124th',395,109,410,113],
  [255,'Northglenn / 112th',395,131,410,135],
  [254,'Thornton Crossroads / 104th',395,153,410,157],
  [253,'Original Thornton / 88th',395,175,410,179],
  [252,'Commerce City / 72nd',395,197,410,201],
  [251,'48th / Brighton · National Western Center',395,219,410,223],
  [89,'Union Station',294,275,271,280,'end',15],
  [236,'38th / Blake',444,275,444,260,'middle'],
  [218,'40th / Colorado',537,275,537,260,'middle'],
  [219,'Central Park',630,275,630,260,'middle'],
  [220,'Peoria',744,275,714,262,'middle',0,0,true],
  [7,'40th / Airport|Gateway Park',820,226,804,221,'end'],
  [237,'61st / Peña',820,174,804,178,'end'],
  [221,'Denver Airport',820,120,804,124,'end'],
  [87,'Ball Arena / Elitch Gardens',294,300,273,304,'end',14],
  [86,'Empower Field at Mile High',294,322,273,326,'end',14],
  [59,'Auraria West',294,344,273,348,'end',14],
  [175,'Decatur–Federal',183,378,169,382,'end'],
  [176,'Knox',183,410,169,414,'end'],
  [177,'Perry',183,442,169,446,'end'],
  [178,'Sheridan',183,474,169,478,'end'],
  [210,'Lamar',183,506,169,510,'end'],
  [179,'Lakewood–Wadsworth',183,538,169,542,'end'],
  [180,'Garrison',183,570,169,574,'end'],
  [181,'Oak',183,602,169,606,'end'],
  [182,'Federal Center',183,634,169,638,'end'],
  [183,'Red Rocks College',183,666,169,670,'end'],
  [184,'Jeffco Government|Center–Golden',183,698,169,694,'end'],
  [66,'10th / Osage',297.5,385,281,389,'end',7],
  [1,'Alameda',297.5,415,281,419,'end',7],
  [62,'I-25 / Broadway',297.5,445,281,449,'end',7],
  [61,'Evans',294,513,309,517],
  [60,'Englewood',294,560,309,564],
  [65,'Oxford / City of Sheridan',294,605,309,609],
  [63,'Littleton / Downtown',294,650,309,654],
  [64,'Littleton / Mineral',294,698,309,702],
  [128,'Louisiana / Pearl',385,484,345,468],
  [129,'University of Denver',465,484,465,508,'middle'],
  [127,'Colorado',535,484,535,468,'middle'],
  [126,'Yale',580,484,580,508,'middle'],
  [43,'Southmoor',623,484,624,468,'middle'],
  [235,'Fitzsimons',744,302,758,306],
  [232,'Colfax',744,326,758,330],
  [231,'13th Avenue',744,350,758,354],
  [230,'2nd / Abilene',744,374,758,378],
  [234,'Aurora Metro Center',744,398,758,402],
  [229,'Florida',744,422,758,426],
  [233,'Iliff',744,446,758,450],
  [32,'Nine Mile',744,470,758,474],
  [130,'Dayton',744,494,758,498],
  [125,'Belleview',653.5,544,670,548,'start',7],
  [124,'Orchard',653.5,565,670,569,'start',7],
  [2,'Arapahoe at Village Center',653.5,586,670,590,'start',7],
  [122,'Dry Creek',653.5,607,670,611,'start',7],
  [119,'County Line',653.5,628,670,632,'start',7],
  [121,'Lincoln',653.5,649,670,653,'start',7],
  [248,'Sky Ridge',653.5,670,670,674,'start',7],
  [249,'Lone Tree City Center',653.5,691,670,695,'start',7],
  [250,'RidgeGate Parkway',653.5,712,670,716,'start',7],
  [58,'Colfax at|Auraria',338,371,317,342],
  [67,'Theatre District / Convention Center',431,416,328,437],
  [70,'16th / Stout',477,389,464,393,'end'],
  [72,'18th / Stout',477,363,464,367,'end'],
  [69,'16th / California',552,389,565,393],
  [71,'18th / California',552,363,565,367],
  [73,'20th / Welton',539,311,525,316,'end'],
  [74,'25th / Welton',589,311,589,332,'middle'],
  [75,'27th / Welton',645,311,645,300,'middle'],
  [57,'30th / Downing',706,311,687,332,'middle']
];
// Only the original survey labels need additional inline space. Mark a
// new pick at its position so the name never shifts into adjacent text.
const surveyLabels=new Set([175,176,177,178,128,60,89,67,69,70,71,72,73,130,125,124,2,119]);
const closed=new Set([58,67,70,72,69,71,73,74,75,57]);

export function railNetworkSvg({selected=[],alternatives=[]}={}){
  const codes=new Map();
  for(const [list,tone] of [[selected,selectedColor],[alternatives,potentialColor]]){
    for(const row of list)codes.set(String(row.id),{tone,code:row.code});
  }
  const parts=[];
  const put=v=>parts.push(v);
  const box=(x,y,w,h,c,r=0,b='none',sw=1)=>put(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${b}" stroke-width="${sw}"/>`);
  const dot=(x,y,r,c,b='none',sw=1)=>put(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${b}" stroke-width="${sw}"/>`);
  const text=(x,y,msg,size=11,bold=false,c=navy,anchor='start')=>put(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${bold?'700':'400'}" fill="${c}">${clean(msg)}</text>`);
  const line=(points,c,w=5,dashed=false)=>put(`<polyline points="${points}" stroke="${colors[c]||c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" fill="none"${dashed?' stroke-dasharray="4 5"':''}/>`);
  const link=(url,draw)=>{put(`<a href="${clean(url)}" target="_blank" rel="noopener noreferrer">`);draw();put('</a>');};
  function train(x,y,s,r=10){
    const draw=()=>{
      dot(x,y,r,colors[s]||inactive,white,1.1);
      text(x,y+r*.392,s,r*1.14,true,special.has(s)?'#092739':white,'middle');
    };
    link(colors[s]?nextRide+'/route/'+s+'/schedule':rtd+'/railproject',draw);
  }
  const tag=(x,y,code,c)=>{
    box(x,y-13,25,17,c,4);
    text(x+12.5,y-.6,code,10.5,true,white,'middle');
  };
  put('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1224 792" role="img" aria-label="RTD rail network with all 77 stations. January 2027 service plan. Verify May service with RTD." font-family="Arial, sans-serif">');
  box(0,0,1224,792,white);
  box(26,24,24,5,selectedColor);box(53,24,10,5,'#e3913e');
  text(73,31,'DENVER 2027     /     FIELD SERVICE',10.6,true,selectedColor);
  text(26,65,'RTD rail network',29,true);
  text(282,63,'77 stations   /   Light rail and commuter rail',13,false,muted);
  text(1198,31,'MAY 24–27, 2027     /     PLANNING MAP',10.8,true,muted,'end');
  tag(664,63,'S',selectedColor);text(697,63,selected.length+' selected',12,true,selectedColor);
  tag(792,63,'A',potentialColor);text(825,63,alternatives.length+' potential',12,true,potentialColor);
  dot(933,59,4.7,white,navy,1.8);text(946,63,'Other stop',11.6,true);
  line('1032,59 1066,59',inactive,3,true);text(1076,63,'Suspended service',11.6,true,muted);
  box(26,84,852,650,'#f8fbfc',10,pale);
  // North, airport and west commuter routes, followed by the light rail.
  line('69,175 262,175 290.5,203.5 290.5,275','G');
  line('297.5,111 297.5,275','B');
  line('395,109 395,219 346,268 309,268 302,275','N');
  line('302,275 771,275 820,226 820,120','A');
  line('287,275 287,344 268,363 198,363 183,378 183,698','W');
  line('294,275 294,698','C');
  line('301,275 301,445 340,484 623,484 650,511 650,712','E');
  line('744,275 744,494 713,525 672,525 657,540 657,712','R');
  line('301,385 324,385 338,371 383,416 450,416 477,389 477,355 493,339 536,339 552,355 552,389 525,416 450,416',inactive,2.8,true);
  line('514,339 542,311 706,311',inactive,2.8,true);
  // The directions of suspended lines are listed in the key, rather than
  // implying an active downtown connection to Union Station.
  train(48,175,'G');train(316,111,'B');train(376,109,'N');train(839,120,'A');
  train(375,275,'A',9);train(357,257,'N',9);
  train(204,698,'W');train(205,363,'W',9);
  train(275,698,'C');train(294,479,'C',9.5);train(349,484,'E',9.5);
  train(628,712,'E');train(628,688,'R');
  train(744,254,'R');train(701,525,'R',9.5);
  train(389,416,'D',8.5);train(407,416,'H',8.5);train(704,290,'L',9);
  for(const [id,name,x,y,lx,ly,anchor='start',span=0,vertical=0,transfer=false] of stops){
    const key='rtd-'+id,mark=codes.get(key),suspended=closed.has(id);
    const color=mark?.tone||(suspended?muted:navy);
    put(`<g data-station="${key}">`);
    if(span||vertical)box(x-span/2-5.2,y-vertical/2-5.2,span+10.4,vertical+10.4,white,5.2,mark?.tone||navy,2);
    else dot(x,y,mark?5.5:transfer?5.7:4.35,white,mark?.tone||(suspended?inactive:navy),mark?2.8:1.7);
    if(mark)dot(x,y,2.45,color);
    const inline=mark&&surveyLabels.has(id);
    if(mark&&!inline){
      box(x-10.5,y-7,21,14,color,4,white,1);
      text(x,y+3,mark.code,9,true,white,'middle');
    }
    const rows=name.split('|'),sz=id===89?14:inline?11.75:11.1;
    // Keep horizontal labels on both sides of the trunk readable. The
    // moving S/A codes share a row with the station, never the line symbol.
    let tx=lx;
    if(inline){
      if(anchor==='middle'){
        text(lx,ly,mark.code+'  '+rows[0],sz,true,color,anchor);
      }else{
        const right=anchor==='end';
        tag(lx-(right?25:0),ly,mark.code,color);
        tx+=right?-31:31;
      }
    }
    rows.forEach((msg,i)=>{
      if(i===0&&inline&&anchor==='middle')return;
      text(tx,ly+i*12.2,msg,sz,!!inline||transfer||id===89,color,anchor);
    });
    put('</g>');
  }
  text(44,110,'NORTHWEST',10,true,muted);
  text(45,354,'WEST',10,true,muted);
  text(349,541,'SOUTHWEST',10,true,muted);
  text(782,541,'SOUTHEAST',10,true,muted);
  text(315,307,'DOWNTOWN',10,true,muted);
  text(44,724,'Schematic · not to scale',9.8,false,muted);
  box(493,561,133,98,'#eaf2f5',7);
  text(505,581,'AT BELLEVIEW',10,true);
  text(505,600,'For Dayton, change',10.8);
  text(505,615,'from E to R toward',10.8);
  text(505,630,'Peoria. Dayton is',10.8);
  text(505,645,'the next stop.',10.8);
  // This key stays valid if the user changes which stations are selected.
  const x=896;
  box(x,84,302,650,white,10,pale);
  box(x,84,302,66,navy,10);box(x,135,302,15,navy);
  text(x+16,111,'From Union Station',19,true,white);
  text(x+16,133,'January 3, 2027 service plan',12,false,'#e4eff5');
  function row(y,s,heading,l1,l2){
    train(x+27,y+1,s,13);
    text(x+50,y+3,heading,13.25,true);
    text(x+50,y+21,l1,11.7,false,muted);
    if(l2)text(x+50,y+37,l2,11.7,false,muted);
  }
  row(173,'W','Jeffco Government Center–Golden','Decatur–Federal, Knox, Perry','and Sheridan');
  row(231,'E','RidgeGate Parkway','Louisiana / Pearl, Belleview, Orchard,','Arapahoe and County Line');
  row(289,'C','Littleton–Mineral','Englewood during construction');
  line('912,326 1181,326',pale,1);
  text(912,348,'Transfers to the R Line',13.6,true);
  row(371,'R','RidgeGate Parkway to Peoria','Dayton, Belleview, Orchard, Arapahoe','at Village Center and County Line');
  line('912,424 1181,424',pale,1);
  text(912,447,'Commuter trains from Union',13.6,true);
  for(const [i,s,place] of [[0,'A','Denver Airport via Peoria'],[1,'B','Westminster'],[2,'G','Wheat Ridge / Ward Road'],[3,'N','Eastlake / 124th']]){
    train(922,468+i*23,s,9.8);text(944,472+i*23,place,11.8);
  }
  box(906,557,282,166,'#fff3e2',7);
  text(919,579,'Check service before May',14,true,potentialColor);
  text(919,598,'D, H and L are suspended in the January plan.',11.1);
  text(919,614,'If downtown service returns, check these lines.',11.1);
  text(919,635,'D',11.7,true,potentialColor);text(942,635,'Englewood and the downtown loop',11.25);
  text(919,652,'H',11.7,true,potentialColor);text(942,652,'Louisiana / Pearl, Dayton and the loop',11.25);
  text(919,669,'L',11.7,true,potentialColor);text(942,669,'Welton, Stout and California stops',11.25);
  text(919,691,'Recheck the C train to Englewood. The',11.1,true);
  text(919,707,'temporary T ends January 3, 2027.',11.1,true);
  line('26,747 1198,747',pale,1);
  text(26,766,'RTD sources',10.8,true,navy);
  for(const [x0,label,url] of [[111,'Rail map',rtd+'/system-map'],[190,'January changes',rtd+'/service-changes/final-january-27-service-changes'],[317,'Downtown project',rtd+'/railproject'],[445,'Next Ride',nextRide]]){
    link(url,()=>text(x0,766,label,10.8,true,'#12609a'));
  }
  text(1198,766,'Line letters link to RTD schedules or project updates. Confirm May service before travel.',10.8,false,muted,'end');
  put('</svg>');
  return parts.join('');
}
