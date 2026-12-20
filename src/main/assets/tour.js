let trip=[], imported=[], flight, routeLayer, previous, km=0, peak=null, seconds=0, lastSampleTime=null, satellites=[], pressure=null, azimuth=null;
let dashboardSpeed=null, currentHeight=null;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// The tour comes from the native recorder (TourRecorder.java), which keeps running without the
// page. Lines: "t,lat,lon,elev,acc,speed", "-" starts a new segment.
let tourState=null,tourCount=0,viewing=null,pendingShown=false;
function tourRows(text,into=[]){
 if(!into.length)into.push([]);
 for(const line of text.split('\n')){
  if(!line||line[0]==='#')continue;
  if(line==='-'){if(into[into.length-1].length)into.push([]);continue}
  const f=line.split(',');if(f.length<6)continue;
  const p=[+f[1],+f[2]];if(!p.every(Number.isFinite))continue;
  into[into.length-1].push({p,t:+f[0],elev:f[3]===''?null:+f[3],acc:+f[4],speed:f[5]===''?null:+f[5]*3.6});
 }
 return into.filter(s=>s.length);
}
function drawFlight(){
 if(!flight)flight=L.polyline([],{color:'#1463cd',weight:5,opacity:.9,interactive:false}).addTo(map);
 flight.setLatLngs(trip.map(seg=>seg.map(r=>r.p)));
}
function headStats(head){
 const [start,end,dist,secs,max,mode]=head.split(',');
 return {start:+start,end:+end,km:+dist,seconds:+secs,peak:+max,mode};
}
function useStats(h){km=h.km;seconds=h.seconds;peak=h.peak||null}
function refreshTour(full=false){
 let st;try{st=JSON.parse(Device.tourStatus())}catch(e){return}
 tourState=st;
 if(st.recording){
  if(viewing!==null||pendingShown){viewing=null;pendingShown=false;full=true}
  if(full||st.points<tourCount){trip=[];tourCount=0}
  if(st.points>tourCount){
   const merged=tourRows(Device.tourPoints(tourCount),trip.length?trip:[]);
   trip=merged;tourCount=st.points;drawFlight();
  }
  km=st.km;seconds=st.seconds;peak=st.peak||null;
 }else if(st.pending&&viewing===null){
  if(!pendingShown||full){trip=tourRows(Device.tourPending());useStats(headStats(st.pending));pendingShown=true;tourCount=0;drawFlight()}
 }else if(pendingShown){pendingShown=false;tourCount=0;listTours()}
 renderTourControls();
 if(el('tour').open)updateTour(true);
}
function tourChanged(){refreshTour();if(el('tour').open)listTours()}
const dayTime=t=>new Date(t).toLocaleString('de-AT',{weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
const duration=s=>{const m=Math.round(s/60);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+' h'};
function renderTourControls(){
 const st=tourState;if(!st)return;
 el('tourAuto').checked=st.auto;
 const text=st.recording?'Tour läuft seit '+new Date(st.start).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})+' · '+unit(st.km,' km',2)+(!st.auto&&!st.screen?' · pausiert':'')+(st.auto&&!st.manual?' · endet nach 5 min Stillstand':'')
  :st.pending?'Tour beendet · noch nicht gespeichert'
  :st.auto?(st.state===2?'Bewegung erkannt · prüfe mit GPS …':'Wartet auf Bewegung · startet von selbst')
  :'Manuell · Tour starten, solange dieser Bildschirm offen ist';
 set('tourStatusText',text);
 const warn=[];
 if(st.auto&&!st.permission)warn.push('Standortzugriff fehlt.');
 if(st.auto&&st.permission&&!st.background)warn.push('Standort ist nicht auf „Immer zulassen“ gestellt. Im Hintergrund wird dann nichts aufgezeichnet.');
 if(st.auto&&!st.battery)warn.push('Akku-Optimierung ist aktiv. Android kann die Aufzeichnung dann beenden.');
 el('tourWarn').hidden=!warn.length;set('tourWarnText',warn.join(' '));
 el('tourStartBtn').hidden=st.recording;el('tourStopBtn').hidden=!st.recording;
 el('tourPendingBox').hidden=!st.pending||st.recording;
 el('deleteTrip').hidden=viewing===null;
 set('tripTitle',st.recording?'Tour läuft':viewing!==null?'Tour vom '+dayTime(+viewing):st.pending?'Tour beendet':'Tour');
}
function tourAutoClick(on){try{Device.tourAuto(on)}catch(e){}setTimeout(()=>refreshTour(),400)}
function tourStartClick(){
 if(tourState?.pending&&!confirm('Die beendete Tour ist noch nicht gespeichert und wird verworfen. Neue Tour starten?'))return;
 if(tourState?.pending)Device.tourDiscard();
 viewing=null;Device.tourStart();setTimeout(()=>refreshTour(true),400);
}
function tourSaveClick(){Device.tourSave();notice('Tour gespeichert');setTimeout(()=>{refreshTour(true);listTours()},300)}
function tourDiscardClick(){if(!confirm('Tour wirklich verwerfen?'))return;Device.tourDiscard();trip=[];km=seconds=0;peak=null;drawFlight();setTimeout(()=>refreshTour(true),300)}
function listTours(){
 let rows=[];try{rows=JSON.parse(Device.tours())}catch(e){}
 const box=el('tourList');box.textContent='';
 if(!rows.length){const p=document.createElement('p');p.textContent='Noch keine gespeicherten Touren.';box.append(p);return}
 for(const head of rows){
  const h=headStats(head),b=document.createElement('button');
  b.className='linkButton';
  b.textContent=dayTime(h.start)+' · '+unit(h.km,' km',1)+' · '+duration(h.seconds)+(h.mode==='auto'?' · automatisch':'');
  b.onclick=()=>showArchived(String(h.start),h);
  box.append(b);
 }
}
function showArchived(id,h){
 if(tourState?.recording){notice('Während einer laufenden Tour wird die aktuelle Tour angezeigt.');return}
 viewing=id;pendingShown=false;tourCount=0;
 trip=tourRows(Device.tourData(id));useStats(h);drawFlight();
 const all=trip.flat().map(r=>r.p);
 if(all.length)map.fitBounds(L.latLngBounds(all),{padding:[40,40],maxZoom:16});
 renderTourControls();updateTour(true);el('tour').scrollTop=0;
}
function tourDeleteClick(){
 if(viewing===null||!confirm('Diese Tour endgültig löschen?'))return;
 Device.tourDelete(viewing);viewing=null;trip=[];km=seconds=0;peak=null;drawFlight();
 setTimeout(()=>{refreshTour(true);listTours()},300);
}
function tourNotice(t){notice(t)}
// While the app is visible, the map line follows the running tour.
setInterval(()=>{if(document.visibilityState==='visible'&&window.Device&&Device.tourStatus&&(tourState?.recording||el('tour').open))refreshTour()},2000);
addEventListener('load',()=>{el('tour').addEventListener('close',()=>{try{Device.tourScreen(false)}catch(e){}});if(window.Device&&Device.tourStatus)refreshTour(true)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&window.Device&&Device.tourStatus)refreshTour()});
function canvas(id){
 const c=el(id),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
 ctx.lineWidth=2;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 14px Arial';
 return ctx;
}
function arc(ctx,x,y,r,a,b,color,width){
 ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function stroke(ctx,x,y,u,v,color,width){
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
const ink=()=>document.body.classList.contains('night')?'#e1f4ef':'#183e38';
function gauge(speed){
 const ctx=canvas('dial'),pi=Math.PI,base=.79*pi,span=1.42*pi;
 const limit=speed>180?Math.ceil(speed/60)*60:speed>60?180:60;
 arc(ctx,160,133,109,base,base+span,'#b3cfc5',11);
 if(Number.isFinite(speed))arc(ctx,160,133,109,base,base+speed/limit*span,'#00a581',11);
 for(let i=0;i<=30;i++){
  const a=base+i/30*span,x=Math.cos(a),y=Math.sin(a),l=i%5?95:89;
  stroke(ctx,160+x*l,133+y*l,160+x*100,133+y*100,ink(),i%5?1:2);
  if(i%5===0){ctx.fillStyle=ink();ctx.fillText(String(i*limit/30),160+76*x,133+76*y)}
 }
 if(Number.isFinite(speed)){
  const a=base+span*speed/limit;
  stroke(ctx,160,133,160+85*Math.cos(a),133+85*Math.sin(a),'#ed7141',4);
  arc(ctx,160,133,4,0,pi*2,'#ed7141',7);
 }
 ctx.fillStyle=ink();ctx.font='bold 30px Arial';ctx.fillText(Number.isFinite(speed)?speed.toFixed(1).replace('.',','):'–',160,163);
 ctx.font='14px Arial';ctx.fillText('km/h',160,189);
}
function radar(){
 const ctx=canvas('sky'),pi=Math.PI;
 for(let r of [43,86,129])arc(ctx,160,160,r,0,pi*2,'#89aca5',1);
 for(let i=0;i<4;i++){
  const x=Math.sin(pi*i/2),y=-Math.cos(pi*i/2);
  stroke(ctx,160,160,160+x*129,160+y*129,'#89aca5',1);
  ctx.fillStyle=ink();ctx.fillText('NOSW'[i],160+x*147,160+y*147);
 }
 const done=new Set();
 for(const [sys,id,used,cn,elev,az] of satellites.slice().sort((a,b)=>Number(b[2])-Number(a[2]))){
  const key=('?GSRJCEI'[sys]||'?')+id;
  if(done.has(key))continue;done.add(key);
  const a=az*pi/180,r=(90-elev)/90*129,x=160+r*Math.sin(a),y=160-r*Math.cos(a);
  ctx.fillStyle=used?'#007965':'#647184';ctx.beginPath();ctx.arc(x,y,12,0,pi*2);ctx.fill();
  ctx.fillStyle='white';ctx.font='bold 10px Arial';ctx.fillText(key,x,y);
 }
 el('sky').hidden=el('skyLabel').hidden=!done.size;
}
function profile(segments){
 const ctx=canvas('profile');
 let dist=0,lo=Infinity,hi=-Infinity,prev;
 const traces=[];
 for(const seg of segments){
  prev=null;let points=[];traces.push(points);
  for(const item of seg){
   if(prev)dist+=map.distance(prev,item.p);prev=item.p;
   if(!Number.isFinite(item.elev)){if(points.length){points=[];traces.push(points)}continue;}
   lo=Math.min(lo,item.elev);hi=Math.max(hi,item.elev);points.push([dist,item.elev]);
  }
 }
 if(!Number.isFinite(lo)){ctx.fillStyle=ink();ctx.fillText('Noch keine Höhenwerte',160,64);return;}
 const span=Math.max(hi-lo,1);
 ctx.fillStyle=ink();ctx.textAlign='left';ctx.font='12px Arial';
 ctx.fillText(Math.round(lo)+' – '+Math.round(hi)+' m',6,12);
 ctx.textAlign='right';ctx.fillText(unit(dist/1000,' km',2),314,12);
 for(const points of traces){
  ctx.beginPath();let last=-2;
  for(const [d,h] of points){
   const x=6+308*d/Math.max(1,dist),y=111-(h-lo)*80/span;
   if(x-last<.45)continue;
   if(last<0){ctx.moveTo(x,y);ctx.fillStyle='#00a581';ctx.fillRect(x-2,y-2,4,4)}
   else ctx.lineTo(x,y);
   last=x;
  }
  ctx.strokeStyle='#00a581';ctx.lineWidth=3;ctx.stroke();
 }
}
let lastDraw=0;
function updateTour(force=false){
 if(!el('tour').open||(!force&&performance.now()-lastDraw<500))return;
 lastDraw=performance.now();
 const lastRow=trip.length?trip[trip.length-1][trip[trip.length-1].length-1]:null;
 gauge(live?dashboardSpeed:tourState?.recording&&lastRow&&Date.now()-lastRow.t<5000?lastRow.speed:null);
 const tail=trip.length?trip[trip.length-1]:[];
 const total=seconds;
 set('distance',unit(km,' km',2));set('average',total?unit(km*3600/total,' km/h'):'–');
 set('maximum',unit(peak,' km/h'));set('elevation',unit(live?currentHeight:tail.length?tail[tail.length-1].elev:null,' m'));
 set('barometer',unit(pressure,' hPa'));set('direction',unit(azimuth,'°',0));
 profile(trip);el('saveTrip').disabled=!trip.length;el('replayTrip').disabled=trip.flat().length<2&&!imported.length;
 dynamicsTiles();
}
function exportGpx(){
 if(!trip.length)return;
 const segments=trip.map(seg=>'<trkseg>'+seg.map(r=>'<trkpt lat="'+r.p[0]+'" lon="'+r.p[1]+'">'+(Number.isFinite(r.elev)?'<ele>'+r.elev+'</ele>':'')+'<time>'+new Date(r.t).toISOString()+'</time></trkpt>').join('')+'</trkseg>').join('');
 Native.document('<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="MyLocation" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>MyLocation</name>'+segments+'</trk></gpx>');
}
function loadGpx(xml){
 try{
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error();
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.documentElement.localName!=='gpx'||doc.querySelector('parsererror'))throw Error();
  const nodes=(n,tag)=>Array.from(n.getElementsByTagNameNS('*',tag));
  let count=0,length=0;
  let groups=[...nodes(doc,'trkseg'),...nodes(doc,'rte')];
  if(!groups.length)groups=[doc.documentElement];
  const parts=groups.map(g=>{
   let prev;
   return nodes(g,g.localName==='rte'?'rtept':g.localName==='trkseg'?'trkpt':'wpt').map(n=>{
    const p=['lat','lon'].map(k=>parseFloat(n.getAttribute(k)));
    if(!p.every(Number.isFinite)||Math.abs(p[0])>90||Math.abs(p[1])>180||++count>50000)throw Error();
    if(prev&&g.localName!=='gpx')length+=map.distance(prev,p);prev=p;
    return {p,elev:parseFloat(nodes(n,'ele')[0]?.textContent),t:Date.parse(nodes(n,'time')[0]?.textContent)};
   });
  }).filter(s=>s.length);
  if(!count || (groups[0]===doc.documentElement && count>2000))throw Error();
  removeRoute();imported=parts;
  routeLayer=L.featureGroup().addTo(map);
  for(const s of parts){
   if(s.length===1||groups[0]===doc.documentElement){
    for(const r of s)L.circleMarker(r.p,{radius:5,color:'#bc4d13'}).addTo(routeLayer);
   }else L.polyline(s.map(r=>r.p),{color:'#c34c18',weight:4,dashArray:'8 5',interactive:false}).addTo(routeLayer);
  }
  const size=map.getSize(),frame=el("map");
  const side=Math.min(frame.clientWidth,frame.clientHeight)/Math.SQRT2;
  const padding=size.x>frame.clientWidth?[(size.x-side)/2+16,(size.y-side)/2+16]:[36,36];
  map.fitBounds(routeLayer.getBounds(),{padding,maxZoom:17});
  set('routeStats',count+' Punkte · '+unit(length/1000,' km',2));el('imported').hidden=false;
  el('tools').close();notice('GPX auf der Karte · orange');
 }catch(e){notice('Ungültige GPX-Datei oder mehr als 50.000 Punkte.')}
}
function removeRoute(){if(routeLayer)routeLayer.remove();imported=[];el('imported').hidden=true;}
