// Routes to a place (POIs in "In der Nähe"): walking, cycling or driving via the FOSSGIS OSRM servers
// (routing.openstreetmap.de, OpenStreetMap data), German turn instructions built from the maneuvers,
// a 3D view through the replay and a simple turn-by-turn navigation on top of the live mode.
const routeURL='https://routing.openstreetmap.de/routed-';
const routeModes={foot:['foot','Zu Fuß','Losgehen'],bike:['bike','Rad','Losfahren'],car:['car','Auto','Losfahren']};
let routeTarget=null,routeMode='foot',routeData=null,routeLayer2=null,routeJob=0,lastGpsFix=null,replayRoute=null;
let nav=null,routeOpt='fast',routeMini=null,routeMiniLayer=null;
try{routeMode=localStorage.getItem('routeMode')||'foot';routeOpt=localStorage.getItem('routeOpt')||'fast'}catch(e){}

// Popup content for a place with a route button.
function routePopup(text,ll,name){
 const box=document.createElement('div'),label=document.createElement('span'),b=document.createElement('button');
 label.textContent=text;b.textContent='Route hierher';b.className='popupRoute';
 b.onclick=()=>{map.closePopup();openRoute(L.latLng(ll),name)};
 box.append(label,document.createElement('br'),b);return box;
}
function openRoute(ll,name){
 routeTarget={ll,name:name||'Ziel'};
 set('routeTarget',routeTarget.name);
 el('routeView').showModal();el('routeView').scrollTop=0;
 markRouteMode();calcRoute();
}
function markRouteMode(){
 for(const b of el('routeModes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===routeMode));
 for(const b of el('routeOpts').children)b.setAttribute('aria-pressed',String(b.dataset.opt===routeOpt));
}
function setRouteOpt(o){routeOpt=o;try{localStorage.setItem('routeOpt',o)}catch(e){}markRouteMode();calcRoute()}
function setRouteMode(m){routeMode=m;try{localStorage.setItem('routeMode',m)}catch(e){}markRouteMode();calcRoute()}
// Start: the live position, a GPS fix of the last two minutes, or a fresh fix.
async function routeStart(){
 if(live&&fix)return [fix.lat,fix.lon];
 if(lastGpsFix&&Date.now()-lastGpsFix.at<120000)return lastGpsFix.p;
 const before=lastGpsFix?.at||0;
 set('routeSummary','Standort wird ermittelt …');
 locate();
 for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));if(lastGpsFix&&lastGpsFix.at>before)return lastGpsFix.p}
 return null;
}
async function fetchRoute(from,to,mode){
 const url=routeURL+routeModes[mode][0]+'/route/v1/driving/'+from[1].toFixed(6)+','+from[0].toFixed(6)+';'+to.lng.toFixed(6)+','+to.lat.toFixed(6)+
  '?overview=full&geometries=geojson&steps=true&annotations=duration,distance'+(routeOpt==='short'?'&alternatives=3':'');
 const d=await jsonAt(url);
 if(d.code!=='Ok'||!d.routes?.length)throw Error(d.message||'Keine Route gefunden');
 // OSRM optimises for time; "Kürzeste" picks the shortest of the alternatives it offers.
 const r=routeOpt==='short'?d.routes.reduce((a,b)=>b.distance<a.distance?b:a):d.routes[0],coords=r.geometry.coordinates.map(c=>[c[1],c[0]]);
 // Cumulative distance along the line, and the distance at which each step starts.
 const cum=[0];for(let i=1;i<coords.length;i++)cum.push(cum[i-1]+map.distance(coords[i-1],coords[i]));
 const ann=r.legs[0].annotation||{};
 const times=[0];for(let i=0;i<(ann.duration||[]).length;i++)times.push(times[i]+ann.duration[i]);
 let at=0;const steps=r.legs[0].steps.map(s=>{const o={...s,start:at,text:stepText(s,mode)};at+=s.distance;return o});
 // Scale step starts onto the line length, both are measured slightly differently.
 const k=cum[cum.length-1]/Math.max(1,at);steps.forEach(s=>s.start*=k);
 return {mode,from:[from[0],from[1]],coords,cum,times:times.length===coords.length?times:null,steps,distance:r.distance,duration:r.duration,to:[to.lat,to.lng]};
}
async function calcRoute(){
 const job=++routeJob;
 el('routeNav').disabled=el('route3d').disabled=true;
 set('routeSummary','Route wird berechnet …');
 try{
  const from=await routeStart();
  if(job!==routeJob)return;
  if(!from){set('routeSummary','Kein Standort. Bitte GPS einschalten und erneut versuchen.');return}
  const r=await fetchRoute(from,routeTarget.ll,routeMode);
  if(job!==routeJob)return;
  routeData=r;drawRoute(r,true);routePreview(r);
  set('routeSummary',routeModes[routeMode][1]+' · '+unit(r.distance/1000,' km',r.distance<10000?2:1)+' · '+routeTime(r.duration)+' · Ankunft ca. '+clockShort(Date.now()+r.duration*1000));
  el('routeNav').disabled=el('route3d').disabled=false;
 }catch(e){if(job===routeJob)set('routeSummary','Route nicht verfügbar: '+(e.message||'Dienst nicht erreichbar'))}
}
// Walking routes are dotted, cycling and driving routes a solid line with a darker edge.
// Walking routes are big blue dots with a white rim, cycling and driving a solid line with a darker edge.
// Grey dots join the own position and the target to the routable network (OSRM snaps to the nearest way).
function routeLines(r,group,scale=1){
 const dots=(w,gap,color)=>({color,weight:w*scale,opacity:1,dashArray:'0.1 '+Math.round(gap*scale),lineCap:'round',interactive:false});
 const lines=r.mode==='foot'?[L.polyline(r.coords,dots(16,22,'#ffffff')),L.polyline(r.coords,dots(11,22,'#1a73e8'))]
  :[L.polyline(r.coords,{color:'#1557b0',weight:11*scale,opacity:.95,interactive:false}),L.polyline(r.coords,{color:'#4b8cf5',weight:7*scale,opacity:1,interactive:false})];
 const link=(a,b)=>[L.polyline([a,b],dots(10,15,'#ffffff')),L.polyline([a,b],dots(6,15,'#5f6368'))];
 group.startLink=r.from?link(r.from,r.coords[0]):[];
 group.endLink=link(r.coords[r.coords.length-1],r.to);
 for(const l of [...group.startLink,...group.endLink,...lines])l.addTo(group);
 group.lines=lines;
 L.circleMarker(r.to,{radius:8*scale,color:'#fff',weight:3,fillColor:'#d93025',fillOpacity:1,interactive:false}).addTo(group);
}
function drawRoute(r,fit){
 if(routeLayer2)routeLayer2.remove();
 routeLayer2=L.layerGroup().addTo(map);routeLines(r,routeLayer2);
 if(fit)map.fitBounds(L.latLngBounds(r.coords),{padding:[40,40],maxZoom:17});
}
function clearRoute(){if(routeLayer2)routeLayer2.remove();routeLayer2=null;routeData=null}
// Overview of the whole route from above in the planner.
function routePreview(r){
 const box=el('routePreview');
 if(!routeMini){
  routeMini=L.map(box,{zoomControl:false,attributionControl:false,dragging:false,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,tap:false,zoomSnap:.25});
  routeMini.tiles=null;
 }
 const mid=L.latLngBounds(r.coords).getCenter(),austria=district(mid.lat,mid.lng)!=='–';
 const url=austria?'https://maps.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png':'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
 if(routeMini.tiles?._url!==url){if(routeMini.tiles)routeMini.tiles.remove();routeMini.tiles=L.tileLayer(url,{maxZoom:19}).addTo(routeMini)}
 if(routeMiniLayer)routeMiniLayer.remove();
 routeMiniLayer=L.layerGroup().addTo(routeMini);routeLines(r,routeMiniLayer,.75);
 L.circleMarker(r.coords[0],{radius:6,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1,interactive:false}).addTo(routeMiniLayer);
 routeMini.invalidateSize({animate:false});
 routeMini.fitBounds(L.latLngBounds(r.coords),{padding:[22,22],maxZoom:18,animate:false});
}
const routeTime=s=>s<3600?Math.max(1,Math.round(s/60))+' min':Math.floor(s/3600)+' h '+String(Math.round(s%3600/60)).padStart(2,'0')+' min';
const distText=m=>m<1000?(m<100?Math.round(m/5)*5:Math.round(m/10)*10)+' m':unit(m/1000,' km',1);
function arrow(m){
 if(m.type==='arrive')return '⚑';if(m.type==='depart')return '●';
 if(m.type==='roundabout'||m.type==='rotary'||m.type==='roundabout turn')return '⟳';
 return {'uturn':'↶','sharp left':'↰','left':'←','slight left':'↖','straight':'↑','slight right':'↗','right':'→','sharp right':'↱'}[m.modifier]||'↑';
}
function stepText(s,mode){
 const m=s.maneuver,name=s.name||s.ref||'',on=name?' auf '+name:'',into=name?' in '+name:'';
 const dir={left:'links',right:'rechts','slight left':'leicht links','slight right':'leicht rechts','sharp left':'scharf links','sharp right':'scharf rechts',straight:'geradeaus',uturn:'wenden'}[m.modifier]||'';
 const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
 switch(m.type){
  case 'depart':return routeModes[mode][2]+(name?' auf '+name:'')+(m.bearing_after!=null?' Richtung '+['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'][Math.round(m.bearing_after/45)%8]:'');
  case 'arrive':return 'Ziel erreicht'+(m.modifier==='left'?', es liegt links':m.modifier==='right'?', es liegt rechts':'');
  case 'roundabout':case 'rotary':return 'Im Kreisverkehr die '+(m.exit||1)+'. Ausfahrt nehmen'+into;
  case 'exit roundabout':case 'exit rotary':return 'Kreisverkehr verlassen'+into;
  case 'roundabout turn':return 'Am Kreisverkehr '+dir+' abbiegen'+into;
  case 'fork':return 'An der Gabelung '+(dir&&dir!=='geradeaus'?dir+' halten':'geradeaus weiter')+on;
  case 'on ramp':return 'Auffahrt'+(dir&&dir!=='geradeaus'?' '+dir:'')+' nehmen'+into;
  case 'off ramp':return 'Ausfahrt'+(dir&&dir!=='geradeaus'?' '+dir:'')+' nehmen'+into;
  case 'merge':return cap(dir&&dir!=='geradeaus'?dir+' einordnen':'Einfädeln')+on;
  case 'new name':case 'continue':return m.modifier==='uturn'?'Wenden'+on:'Weiter'+(dir&&dir!=='geradeaus'?' '+dir:'')+on;
  case 'end of road':return 'Am Straßenende '+(dir||'weiter')+(dir&&dir!=='geradeaus'&&dir!=='wenden'?' abbiegen':'')+into;
  default:
   if(m.modifier==='uturn')return 'Wenden'+on;
   if(!dir||dir==='geradeaus')return 'Geradeaus weiter'+on;
   return cap(dir)+' abbiegen'+into;
 }
}
// 3D: the replay flies along the route at the planned speed.
function route3d(){
 if(!routeData)return;
 const r=routeData,t0=Date.now();
 replayRoute=r.coords.map((p,i)=>({p,t:t0+(r.times?r.times[i]:r.cum[i]/(r.distance/Math.max(1,r.duration)))*1000,elev:null,speed:null}));
 openReplay();
}

// ---- Navigation ----
function startNavigation(){
 if(!routeData)return;
 nav={route:routeData,index:0,off:0,said:new Set(),rerouting:false,lastReroute:0,target:routeTarget,ownLive:!live};
 el('routeView').close();
 if(routeData.mode==='foot')map.setMaxZoom(21);
 for(const id of ['navBar','navBottom','navSpeed'])el(id).hidden=false;document.body.classList.add('navigating');
 paintNavVoice();map.invalidateSize({animate:false});
 try{Device.keepAwake(true)}catch(e){}
 // Map collapses to full screen, view as chosen last time (3D: tilted, route direction up).
 nav.sheetWas=window.sheetClosed?sheetClosed():true;if(window.setSheet)setSheet(true);
 setNavView(navPref());
 set('navText','Warte auf GPS …');set('navDist','');set('navArrow','●');set('navRest','');set('navEta',routeTime(routeData.duration));el('navNext').hidden=true;
 if(!live)startLive();
 speak(routeData.steps[0]?.text||'Route gestartet');
 if(live&&fix)navUpdate(fix);
}
function stopNavigation(message){
 if(!nav)return;
 if(window.setSheet&&nav.sheetWas===false)setSheet(false);
 const ownLive=nav.ownLive;
 if(map.getMaxZoom()>19)map.setMaxZoom(19);
 nav=null;for(const id of ['navBar','navBottom','navSpeed','navRecenter'])el(id).hidden=true;document.body.classList.remove('navigating');clearRoute();
 if(navMarker){navMarker.remove();navMarker=null}map.invalidateSize({animate:false});
 try{Device.keepAwake(false)}catch(e){}
 navView=null;navCourse=null;navNorth=false;navFree=false;el('map').classList.remove('tilt');resizeRotation();updateRotation();paintRotation();
 // Live mode ends with the navigation only if the navigation started it.
 if(ownLive&&live)stopLive();
 if(message)notice(message);
}
let navMarker=null;
const navPref=()=>{try{return localStorage.getItem('navView')||'3d'}catch(e){return '3d'}};
function navTiltChanged(on){try{localStorage.setItem('navView',on?'3d':'2d')}catch(e){}if(nav)setNavView(on?'3d':'2d')}
function setNavVoice(on){if(window.Native)Native.save('navVoice',on);paintNavVoice()}
function toggleNavVoice(){const on=!option('navVoice',true);setNavVoice(on);notice(on?'Sprachansagen an':'Sprachansagen aus')}
function paintNavVoice(){const on=option('navVoice',true);el('navMute').setAttribute('aria-pressed',String(on));el('navWaves').style.display=on?'':'none';el('navMuted').style.display=on?'none':'';el('navVoiceMenu').checked=on}
// Walking gets a closer view (sidewalks, crossings), the map itself zooms up to 22.
const navZoom=()=>nav?.route.mode==='foot'?(navView==='3d'?20:19):(navView==='3d'?18:17);
function navRecenter(){navFree=false;paintRotation();updateRotation();centerLive();if(nav&&fix)map.setView([fix.lat,fix.lon],navZoom(),{animate:false});el('navRecenter').hidden=true}
function setNavView(v){
 navView=v;el('map').classList.toggle('tilt',v==='3d');
 resizeRotation();
 if(fix)map.setView([fix.lat,fix.lon],navZoom(),{animate:false});
 updateRotation();paintRotation();
}
// Walking: a light beam shows where the phone points (compass), independent of the route direction.
function navCone(){
 const b=navMarker?.getElement()?.querySelector('b');if(!b)return;
 b.hidden=!Number.isFinite(azimuth);if(!b.hidden)b.style.transform='rotate('+Math.round(azimuth)+'deg)';
}
function speak(t){try{if(window.Device&&Device.speak&&option('navVoice',true))Device.speak(t)}catch(e){}}
// Nearest point on the route line from the current index onwards (and a little back).
function project(r,pos,from){
 let best={d:Infinity,i:from,along:r.cum[from]||0};
 const lo=Math.max(0,from-20),hi=Math.min(r.coords.length-1,from+400);
 const P=map.project(pos,17);
 for(let i=lo;i<hi;i++){
  const A=map.project(r.coords[i],17),B=map.project(r.coords[i+1],17);
  const dx=B.x-A.x,dy=B.y-A.y,len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,((P.x-A.x)*dx+(P.y-A.y)*dy)/len)):0;
  const Q=L.point(A.x+t*dx,A.y+t*dy),ll=map.unproject(Q,17),d=map.distance(pos,ll);
  if(d<best.d)best={d,i,ll,along:r.cum[i]+t*(r.cum[i+1]-r.cum[i])};
 }
 return best;
}
function navUpdate(d){
 if(!nav||!Number.isFinite(d.lat))return;
 const r=nav.route,pos=[d.lat,d.lon];
 if(!nav.zoomed){nav.zoomed=true;map.setView(pos,navZoom(),{animate:false})}
 const pr=project(r,pos,nav.index);
 const limit=r.mode==='car'?60:35;
 if(pr.d>limit&&(d.acc||99)<40){nav.off++;}else{nav.off=0;nav.index=pr.i;}
 if(!nav.off){const a=r.coords[pr.i],b=r.coords[Math.min(r.coords.length-1,pr.i+1)];if(a!==b){const y=Math.sin((b[1]-a[1])*Math.PI/180)*Math.cos(b[0]*Math.PI/180),x=Math.cos(a[0]*Math.PI/180)*Math.sin(b[0]*Math.PI/180)-Math.sin(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.cos((b[1]-a[1])*Math.PI/180);navCourse=(Math.atan2(y,x)*180/Math.PI+360)%360;updateRotation()}}
 else if(Number.isFinite(d.bearing)&&(d.speed||0)>1.5){navCourse=d.bearing;updateRotation()}
 if(nav.off>=3&&!nav.rerouting&&Date.now()-nav.lastReroute>15000){reroute(pos);return}
 // The line starts where you are: the walked part disappears, a grey link leads from you onto the route.
 if(routeLayer2?.lines&&pr.ll){
  const rest=[pr.ll,...r.coords.slice(pr.i+1)];routeLayer2.lines.forEach(l=>l.setLatLngs(rest));
  routeLayer2.startLink.forEach(l=>l.setLatLngs(pr.d>4?[pos,pr.ll]:[]));
 }
 const total=r.cum[r.cum.length-1],left=Math.max(0,total-pr.along);
 const toEnd=map.distance(pos,r.to);
 if(toEnd<25||(left<20&&pr.d<limit)){speak('Ziel erreicht');stopNavigation('Ziel erreicht');return}
 let k=r.steps.findIndex(s=>s.start>pr.along+3);
 if(k<0)k=r.steps.length-1;
 const s=r.steps[k],dist=Math.max(0,s.start-pr.along);
 set('navArrow',arrow(s.maneuver));set('navText',s.text);set('navDist',distText(dist));
 const n2=r.steps[k+1];el('navNext').hidden=!n2||n2.start-s.start>300||s.maneuver.type==='arrive';
 if(n2){set('navNextArrow',arrow(n2.maneuver));set('navNextText',n2.maneuver.type==='arrive'?'Ziel':n2.name||n2.text)}
 set('navSpeedVal',Number.isFinite(d.speed)?Math.round(d.speed*3.6):'–');el('navRecenter').hidden=follow;
 // Own position as a direction arrow pointing along the route.
 // Walking: blue dot with a view beam; cycling and driving: chevron pointing along the route.
 const foot=r.mode==='foot';
 if(navMarker&&navMarker.foot!==foot){navMarker.remove();navMarker=null}
 if(!navMarker){
  const icon=foot?L.divIcon({className:'',html:'<div class="navDot"><b hidden></b><i></i></div>',iconSize:[170,170],iconAnchor:[85,85]})
   :L.divIcon({className:'',html:'<div class="navChevron"></div>',iconSize:[34,34],iconAnchor:[17,17]});
  navMarker=L.marker(pos,{interactive:false,keyboard:false,zIndexOffset:1000,icon}).addTo(map);navMarker.foot=foot;
 }else navMarker.setLatLng(pos);
 if(foot)navCone();else{const e=navMarker.getElement()?.firstChild;if(e)e.style.transform='rotate('+Math.round(navCourse||0)+'deg)'}
 const speed=Number.isFinite(d.speed)&&d.speed>1?d.speed:r.distance/Math.max(1,r.duration);
 set('navEta',routeTime(left/speed));set('navRest',unit(left/1000,' km',left<10000?1:0)+' · '+clockShort(Date.now()+left/speed*1000));
 const marks=r.mode==='car'?[[600,400],[200,120],[40,0]]:[[150,90],[30,0]];
 marks.forEach(([hi,lo],j)=>{
  const key=k+':'+j;
  if(dist<=hi&&dist>lo-1&&!nav.said.has(key)){nav.said.add(key);speak((j<marks.length-1?'In '+distText(dist)+' ':'Jetzt ')+s.text.charAt(0).toLowerCase()+s.text.slice(1))}
 });
}
async function reroute(pos){
 nav.rerouting=true;nav.lastReroute=Date.now();set('navText','Neue Route wird berechnet …');speak('Neue Route');
 try{
  const r=await fetchRoute(pos,L.latLng(nav.route.to),nav.route.mode);
  if(!nav)return;
  nav.route=r;nav.index=0;nav.off=0;nav.said=new Set();routeData=r;drawRoute(r,false);
  if(fix)navUpdate(fix);
 }catch(e){if(nav)set('navText','Neuberechnung fehlgeschlagen')}
 if(nav)nav.rerouting=false;
}
addEventListener('load',()=>{
 el('replayView').addEventListener('close',()=>{replayRoute=null});
 // Closing the planner without navigating removes the route from the map.
 el('routeView').addEventListener('close',()=>{if(!nav&&!el('replayView').open){routeJob++;clearRoute()}});
});
