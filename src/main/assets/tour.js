let trip=[], imported=[], flight, routeLayer, previous, km=0, peak=null, seconds=0, lastSampleTime=null, satellites=[], pressure=null, azimuth=null;
let dashboardSpeed=null, currentHeight=null;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// The tour comes from the native recorder (TourRecorder.java), which keeps running without the
// page. Lines: "t,lat,lon,elev,acc,speed", "-" starts a new segment.
let tourState=null,tourCount=0,viewing=null,pendingShown=false,tourPauses=[];
// Lines "P,from,to" are pauses set by hand.
function tourRows(text,into=[]){
 if(!into.length){into.push([]);tourPauses=[]}
 for(const line of text.split('\n')){
  if(!line||line[0]==='#')continue;
  if(line==='-'){if(into[into.length-1].length)into.push([]);continue}
  const f=line.split(',');
  if(f[0]==='P'){tourPauses.push([+f[1],+f[2]]);if(into[into.length-1].length)into.push([]);continue}
  if(f.length<6)continue;
  const p=[+f[1],+f[2]];if(!p.every(Number.isFinite))continue;
  into[into.length-1].push({p,t:+f[0],elev:f[3]===''?null:+f[3],acc:+f[4],speed:f[5]===''?null:+f[5]*3.6,bear:f[6]===undefined||f[6]===''?null:+f[6]});
 }
 return into.filter(s=>s.length);
}
let tourMarks=null,tourCursor=null,analysis=null;
function drawFlight(){
 if(!flight)flight=L.polyline([],{color:'#1463cd',weight:5,opacity:.9,interactive:false}).addTo(map);
 flight.setLatLngs(trip.map(seg=>seg.map(r=>r.p)));
 analysis=analyzeTour();drawMarks();
}
// Pauses (by hand, or standing still at least the set time), and highlights: top speed, strongest
// acceleration and braking, strongest lateral force each side. Forces come from GPS speed and
// course change over a few seconds, so they do not depend on how the phone is mounted.
function analyzeTour(){
 const rows=trip.flat();if(rows.length<2)return null;
 const minPause=(tourState?.pauseMin||3)*60000;
 const pauses=tourPauses.map(([a,b])=>({a,b,manual:true,p:nearestRow(rows,a)?.p}));
 for(let i=1;i<rows.length;i++){
  const r0=rows[i-1],r1=rows[i];
  if(r1.t-r0.t>=minPause&&map.distance(r0.p,r1.p)<150&&!pauses.some(q=>q.a<r1.t&&q.b>r0.t))pauses.push({a:r0.t,b:r1.t,p:r0.p});
 }
 pauses.sort((x,y)=>x.a-y.a);
 const v=rows.map((r,i)=>Number.isFinite(r.speed)?r.speed/3.6:i?map.distance(rows[i-1].p,r.p)/Math.max(.5,(r.t-rows[i-1].t)/1000):0);
 const head=rows.map((r,i)=>Number.isFinite(r.bear)?r.bear:i?bearingOf(rows[i-1].p,r.p):null);
 let top=null,acc=null,brake=null,left=null,right=null;
 for(let i=0;i<rows.length;i++){
  if(top===null||v[i]>v[top])top=i;
  let k=i,j=i;
  while(k>0&&rows[i].t-rows[k-1].t<=2000)k--;
  while(j<rows.length-1&&rows[j+1].t-rows[i].t<=2000)j++;
  const dt=(rows[j].t-rows[k].t)/1000;
  if(j===k||dt<1.5||dt>6)continue;
  const lon=(v[j]-v[k])/dt/9.81;
  if(Math.abs(lon)<1.3){
   if(lon>0&&(acc===null||lon>acc.g))acc={i,g:lon};
   if(lon<0&&(brake===null||lon<brake.g))brake={i,g:lon};
  }
  if(v[i]>4&&head[j]!==null&&head[k]!==null&&v[k]>3&&v[j]>3){
   let d=head[j]-head[k];d=((d+540)%360)-180;
   const lat=v[i]*d*Math.PI/180/dt/9.81;
   if(Math.abs(lat)<1.3){
    if(lat>0&&(right===null||lat>right.g))right={i,g:lat};
    if(lat<0&&(left===null||lat<left.g))left={i,g:lat};
   }
  }
 }
 const events=[];
 if(top!==null&&v[top]>0)events.push({kind:'top',label:'Top-Speed',value:unit(v[top]*3.6,' km/h',0),row:rows[top],color:'#c2410c'});
 if(acc&&acc.g>.05)events.push({kind:'acc',label:'Max. Beschleunigung',value:unit(acc.g,' g',2),row:rows[acc.i],color:'#15803d'});
 if(brake&&brake.g<-.05)events.push({kind:'brake',label:'Max. Bremsung',value:unit(brake.g,' g',2),row:rows[brake.i],color:'#b91c1c'});
 if(left&&left.g<-.05)events.push({kind:'left',label:'Max. seitlich links',value:unit(-left.g,' g',2),row:rows[left.i],color:'#7c3aed'});
 if(right&&right.g>.05)events.push({kind:'right',label:'Max. seitlich rechts',value:unit(right.g,' g',2),row:rows[right.i],color:'#2563eb'});
 const t0=rows[0].t,t1=rows[rows.length-1].t,paused=pauses.reduce((s,q)=>s+Math.max(0,Math.min(q.b,t1)-Math.max(q.a,t0)),0);
 const gmax=Math.max(acc?.g||0,-(brake?.g||0),-(left?.g||0),right?.g||0);
 return {rows,v,pauses,events,t0,t1,total:(t1-t0)/1000,moving:Math.max(0,(t1-t0-paused)/1000),gmax};
}
function bearingOf(a,b){
 const y=Math.sin((b[1]-a[1])*Math.PI/180)*Math.cos(b[0]*Math.PI/180);
 const x=Math.cos(a[0]*Math.PI/180)*Math.sin(b[0]*Math.PI/180)-Math.sin(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.cos((b[1]-a[1])*Math.PI/180);
 return map.distance(a,b)<3?null:(Math.atan2(y,x)*180/Math.PI+360)%360;
}
function nearestRow(rows,t){let best=null;for(const r of rows)if(!best||Math.abs(r.t-t)<Math.abs(best.t-t))best=r;return best}
const clockShort=t=>new Date(t).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'});
function drawMarks(){
 if(tourMarks)tourMarks.clearLayers();else tourMarks=L.layerGroup().addTo(map);
 if(!analysis)return;
 for(const q of analysis.pauses)if(q.p)L.circleMarker(q.p,{radius:8,color:'#b45309',fillColor:'#f59e0b',fillOpacity:.9,weight:2})
  .bindTooltip('Pause '+Math.round((q.b-q.a)/60000)+' min · '+clockShort(q.a)+'–'+clockShort(q.b)).addTo(tourMarks);
 for(const e of analysis.events)L.circleMarker(e.row.p,{radius:7,color:'white',fillColor:e.color,fillOpacity:1,weight:2})
  .bindTooltip(e.label+' '+e.value+' · '+clockShort(e.row.t)).addTo(tourMarks);
}
function showOnMap(row,text){
 if(!row)return;
 if(!tourCursor)tourCursor=L.circleMarker(row.p,{radius:9,color:'#111827',weight:3,fillColor:'#fde047',fillOpacity:1}).addTo(map);
 tourCursor.setLatLng(row.p);
 map.setView(row.p,Math.max(map.getZoom(),15),{animate:false});
 set('timelineInfo',text);
}
function timeline(){
 const c=el('tourTimeline'),ctx=c.getContext('2d'),W=c.width,H=c.height;ctx.clearRect(0,0,W,H);
 const a=analysis;
 ctx.fillStyle=ink();ctx.font='12px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 if(!a){ctx.fillText('Noch keine Tourdaten',W/2,H/2);el('tourEvents').textContent='';return}
 const top=22,bottom=H-18,span=Math.max(1,a.t1-a.t0),X=t=>6+(W-12)*(t-a.t0)/span;
 for(const q of a.pauses){ctx.fillStyle='rgba(245,158,11,.28)';ctx.fillRect(X(q.a),top,Math.max(2,X(q.b)-X(q.a)),bottom-top)}
 const el2=a.rows.filter(r=>Number.isFinite(r.elev));
 if(el2.length>1){
  let lo=Infinity,hi=-Infinity;for(const r of el2){lo=Math.min(lo,r.elev);hi=Math.max(hi,r.elev)}
  const s=Math.max(10,hi-lo),Y=e=>bottom-(e-lo)/s*(bottom-top)*.8;
  ctx.beginPath();ctx.moveTo(X(el2[0].t),bottom);for(const r of el2)ctx.lineTo(X(r.t),Y(r.elev));ctx.lineTo(X(el2[el2.length-1].t),bottom);ctx.closePath();
  ctx.fillStyle='rgba(0,165,129,.22)';ctx.fill();
  ctx.fillStyle=ink();ctx.textAlign='left';ctx.fillText(Math.round(lo)+'–'+Math.round(hi)+' m',6,10);
 }
 const vmax=Math.max(1,...a.v);
 ctx.beginPath();let first=true,prevT=null;
 for(let i=0;i<a.rows.length;i++){
  const x=X(a.rows[i].t),y=bottom-a.v[i]/vmax*(bottom-top);
  if(first||a.rows[i].t-prevT>60000)ctx.moveTo(x,y);else ctx.lineTo(x,y);first=false;prevT=a.rows[i].t;
 }
 ctx.strokeStyle='#1463cd';ctx.lineWidth=1.6;ctx.stroke();
 ctx.fillStyle=ink();ctx.textAlign='right';ctx.fillText(unit(vmax*3.6,' km/h',0)+' max',W-6,10);
 for(const e of a.events){const x=X(e.row.t);ctx.fillStyle=e.color;ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x-5,top-8);ctx.lineTo(x+5,top-8);ctx.fill();ctx.fillRect(x-.5,top,1,bottom-top)}
 ctx.fillStyle=ink();ctx.textAlign='left';ctx.fillText(clockShort(a.t0),6,H-7);ctx.textAlign='right';ctx.fillText(clockShort(a.t1),W-6,H-7);
 const box=el('tourEvents');box.textContent='';
 const items=[...a.events.map(e=>({t:e.row.t,text:e.label+' · '+e.value+' · '+clockShort(e.row.t),row:e.row,color:e.color})),
  ...a.pauses.map(q=>({t:q.a,text:(q.manual?'Pause (manuell)':'Pause')+' · '+Math.round((q.b-q.a)/60000)+' min · '+clockShort(q.a)+'–'+clockShort(q.b),row:nearestRow(a.rows,q.a),color:'#f59e0b'}))].sort((x,y)=>x.t-y.t);
 for(const it of items){
  const b=document.createElement('button');b.className='linkButton';b.textContent=it.text;b.style.borderLeft='5px solid '+it.color;
  b.onclick=()=>{el('tour').close();showOnMap(it.row,it.text)};box.append(b);
 }
}
function timelineTap(ev){
 const a=analysis;if(!a)return;
 const c=el('tourTimeline'),r=c.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width*c.width;
 const t=a.t0+(x-6)/(c.width-12)*(a.t1-a.t0),row=nearestRow(a.rows,t);
 const i=a.rows.indexOf(row);
 showOnMap(row,clockShort(row.t)+' · '+unit(a.v[i]*3.6,' km/h',0)+(Number.isFinite(row.elev)?' · '+Math.round(row.elev)+' m':''));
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
 const text=st.recording?'Tour läuft seit '+new Date(st.start).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})+' · '+unit(st.km,' km',2)+(st.paused?' · Pause seit '+clockShort(st.pausedAt):!st.auto&&!st.screen?' · pausiert':'')+(st.auto&&!st.manual&&!st.paused?(st.noAutoStop?' · Auto-Stopp gesperrt':' · endet nach 15 min an einem Ort'):'')
  :st.pending?'Tour beendet · noch nicht gespeichert'
  :st.auto?(st.state===2?'Bewegung erkannt · prüfe mit GPS …':'Wartet auf Bewegung · startet von selbst')
  :'Manuell · Tour starten, solange dieser Bildschirm offen ist';
 set('tourStatusText',text);
 const warn=[];
 if(st.auto&&!st.permission)warn.push('Standortzugriff fehlt.');
 if(st.auto&&st.permission&&!st.background)warn.push('Standort ist nicht auf „Immer zulassen“ gestellt. Im Hintergrund wird dann nichts aufgezeichnet.');
 if(st.auto&&!st.steps)warn.push('Schrittsensor nicht erlaubt (Körperliche Aktivität). Start dann nur über GPS-Bewegung.');
 if(st.auto&&!st.battery)warn.push('Akku-Optimierung ist aktiv. Android kann die Aufzeichnung dann beenden.');
 el('tourWarn').hidden=!warn.length;set('tourWarnText',warn.join(' '));
 el('tourStartBtn').hidden=st.recording;el('tourStopBtn').hidden=!st.recording;
 el('tourPauseBtn').hidden=!st.recording;set('tourPauseBtn',st.paused?'Fortsetzen':'Pause');
 el('noAutoStopRow').hidden=!st.auto;el('noAutoStop').checked=!!st.noAutoStop;
 el('pauseMin').value=String(st.pauseMin||3);
 el('tourPendingBox').hidden=!st.pending||st.recording;
 el('deleteTrip').hidden=viewing===null;
 set('tripTitle',st.recording?'Tour läuft':viewing!==null?'Tour vom '+dayTime(+viewing):st.pending?'Tour beendet':'Tour');
}
function tourPauseClick(){if(tourState?.paused)Device.tourResume();else Device.tourPause();setTimeout(()=>refreshTour(true),400)}
function tourOption(k,v){try{Device.tourOption(k,v)}catch(e){}setTimeout(()=>refreshTour(true),300)}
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
addEventListener('load',()=>{el('tourTimeline').addEventListener('click',timelineTap);el('tour').addEventListener('close',()=>{try{Device.tourScreen(false)}catch(e){}});if(window.Device&&Device.tourStatus)refreshTour(true)});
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
 if(!analysis&&trip.flat().length>1)analysis=analyzeTour();
 if(analysis){
  set('tourTotal',duration(analysis.total));set('tourMoving',duration(analysis.moving));
  set('tourPauses',analysis.pauses.length?analysis.pauses.length+' · '+duration(analysis.total-analysis.moving):'keine');
  set('tourG',analysis.gmax?unit(analysis.gmax,' g',2):'–');
  if(analysis.moving>0)set('average',unit(km*3600/analysis.moving,' km/h'));
 }else for(const id of ['tourTotal','tourMoving','tourPauses','tourG'])set(id,'–');
 timeline();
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
