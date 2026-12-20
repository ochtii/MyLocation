let gga, gsa, rmc, lastSource;
function acceptLocation(d){
 if(!live || d.age>10000)return;
 const priority={gps:3,fused:2,network:1};
 if(lastSource){
  const before=priority[lastSource.provider]||0, next=priority[d.provider]||0;
  const delta=d.elapsed-lastSource.elapsed;
  // Providers timestamp independently. A later network callback must not hide a fresh GPS fix.
  if(next<before && delta<10000)return;
  if(next===before && delta<=0)return;
  if(next>before && delta< -5000)return;
 }
 lastSource=d;
 liveFix(d);
}
let live=false, fix=null, lastAddress=null, lastLookup=0, follow=true;
let flightUntil=0, heartbeat, received, satTime, startedAt;
const unit=(v,u,n=1)=>Number.isFinite(v)?v.toLocaleString('de-AT',{maximumFractionDigits:n})+u:'–';
const clock=t=>new Date(t).toLocaleTimeString('de-AT',{hour12:false});
function startLive(){
 if(live||el('loc').disabled)return;
 document.body.classList.add('tracking');live=true;fix=null;lastAddress=null;follow=true;startedAt=performance.now();
 el('liveBar').hidden=false;el('startLive').hidden=true;
 el('loc').hidden=true;el('centerLive').hidden=false;
 el('share').disabled=true;
 gga=gsa=rmc=lastSource=null;set("quality","");set('speed','–');set('high','–');set('precision','–');set('ttff','–');
 set('readings','');satelliteData([]);
 set('sourceHint','');set('status','Live · Warte auf Position …');
 el('searching').hidden=false;
 tick();heartbeat=setInterval(tick,1000);
 motionLive(true);
 try{Device.tracking(true)}catch(e){endLive('Live-Modus nicht verfügbar')}
}
function endLive(message){
 if(!live)return;
 document.body.classList.remove('tracking');live=false;clearInterval(heartbeat);
 motionLive(false);endTunnel();
 if(window.stopNavigation)stopNavigation();
 el('liveBar').hidden=true;el('startLive').hidden=false;
 el('loc').hidden=false;el('centerLive').hidden=true;
 if(el('gps').open)el('gps').close();
 if(el('tour').open)updateTour(true);
 searching(false);
 if(point)el('share').disabled=false;
 set('status',message || (fix?'Live beendet · '+clock(fix.time):'Live beendet'));
 fix=null;lastAddress=null;
}
function stopLive(){
 Device.tracking(false);
 const refresh=fix && lastAddress && map.distance(point,lastAddress)>20;
 endLive();
 if(refresh){
  requestAddress(point[0],point[1],++seq);
 }
}
function tick(){
 const age=fix?Math.floor((performance.now()-received+fix.age)/1000):0;
 const stale=age>10;
 if(gga && performance.now()-gga.at>5000)gga=null;
 if(rmc && performance.now()-rmc.at>5000)rmc=null;
 if(gsa && performance.now()-gsa.at>6000)gsa=null;
 drawQuality();
 if(satTime && performance.now()-satTime>10000)satelliteData([]);
 const msg=!fix?(performance.now()-startedAt>15000?'Kein Signal · Suche läuft':'Suche läuft'):
   stale?'Letzte Position vor '+age+' s':(fix.mock?'Simuliert':fix.provider.toUpperCase())+' · '+clock(fix.time);
 set('fixStatus',msg);set('gpsStatus',msg);
 el('liveBar').classList.toggle('stale',stale);
 if(stale){set('speed','–');set('status',msg)}
 set('age',fix?age+' s':'–');
 renderReadings(stale);
 tunnelTick();
 liveNotice();

}
let noticeAt=0;
// Text for the ongoing notification while the tour runs in the background.
function liveNotice(){
 if(!fix||!window.Device||!Device.liveNotice||performance.now()-noticeAt<5000)return;
 noticeAt=performance.now();
 const mins=Math.round(seconds/60);
 const parts=[unit(km,' km',2),Math.floor(mins/60)+':'+String(mins%60).padStart(2,'0')+' h'];
 if(Number.isFinite(dashboardSpeed))parts.push(unit(dashboardSpeed,' km/h',0));
 const name=el('district').textContent;if(name&&name!=='–')parts.push(name);
 try{Device.liveNotice(parts.join(' · '))}catch(e){}
}
function centerLive(){
 follow=true;
 if(fix)map.setView(point,Math.max(map.getZoom(),fix.acc>500?12:16),{animate:false});
 set('centerLive','Zentrieren');
}
function liveFix(d){
 if(!live||!tunnelFix(d))return;
 const first=!fix;
 motionFix(d);fix=d;received=performance.now();
 if(window.navUpdate)navUpdate(d);
 const pos=[d.lat,d.lon],now=performance.now();
 if(first){
  showFix(d.lat,d.lon,d.acc||0);
  flightUntil=now+1550;
  lastAddress=pos;lastLookup=now;
  set('centerLive','Zentrieren');
 }else{
  point=pos;marker.setLatLng(pos);refreshExtras(true);
  if(circle)circle.setLatLng(pos).setRadius(d.acc||0);
  else if(d.acc)circle=L.circle(pos,{radius:d.acc,color:'#008367',weight:1,fillOpacity:.12}).addTo(map);
  if(boundary)updateBoundary(pos);
  else if(follow && now>flightUntil)map.panTo(pos,{animate:false});
  const name=district(...pos),abroad=name==='–'?abroadAt(...pos):null;
  const moved=map.distance(lastAddress,pos);
  const changed=(abroad?abroadDistrictText(abroad):name)!==el('district').textContent;
  if(abroad)abroadApply(abroad);
  else{abroadApply(null);set('district',name);set('state',stateByDistrict[name]||'–')}
  set('coords',d.lat.toFixed(6)+', '+d.lon.toFixed(6));
  if(changed || moved>30){
   if(addressText || changed){
    ++seq;addressText='';el('copyAddress').hidden=true;
    set('street','Adresse wird gesucht …');set('zip','–');set('city','');
   }
  }
  if(now-lastLookup>=8000 && (moved>=20 || changed || (!addressText && now-lastLookup>=20000))){
   lastAddress=pos;lastLookup=now;
   requestAddress(d.lat,d.lon,++seq);
  }
 }
 el('share').disabled=false;
 set('status','Live · '+(d.mock?'Simuliert':d.provider.toUpperCase())+' · '+clock(d.time));
 tick();
}
function renderReadings(stale){
 const d=fix||{};
 const now=performance.now();
 const ok=n=>n && now-n.at<5000 && !d.mock;
 const h=ok(gga)?gga.height:null;
 const geoid=ok(gga)&&gga.geoid!==''?Number(gga.geoid):NaN;
 const msl=(!stale?d.msl:null)??h;
 const ellipsoid=(!stale?d.alt:null)??(Number.isFinite(h)&&Number.isFinite(geoid)?h+geoid:null);
 const speed=(!stale?d.speed:null)??(ok(rmc)?rmc.speed:null);
 const bearing=(!stale?d.bearing:null)??(ok(rmc)?rmc.course:null);
 const nmea=(Number.isFinite(h)&&(stale||!Number.isFinite(d.msl))) ||
   (ok(rmc)&&((Number.isFinite(speed)&&(stale||!Number.isFinite(d.speed))) ||
   (Number.isFinite(bearing)&&(stale||!Number.isFinite(d.bearing)))));
 const hint=[];
 if(!fix || stale || d.provider==='network')hint.push('Noch keine aktuelle GPS-Position. Die Satellitenliste bezieht sich auf den letzten Satellitenfix.');
 if(nmea)hint.push('Ergänzende Messwerte aus GPS-Nachrichten (NMEA).');
 if(!Number.isFinite(bearing))hint.push('Ein Bewegungskurs fehlt häufig im Stand.');
 set('sourceHint',hint.join(' '));
 dashboardSpeed=Number.isFinite(speed)?speed*3.6:null;
 currentHeight=msl??ellipsoid;
 updateTour();
 set('speed',Number.isFinite(speed)?unit(speed*3.6,' km/h'):'–');
 set('high',unit(msl??ellipsoid,' m',0));
 set('precision',unit(!stale?d.acc:null,' m'));
 const heading=Number.isFinite(bearing)?' '+['N','NO','O','SO','S','SW','W','NW'][Math.round(bearing/45)%8]:'';
 const coord=v=>Number.isFinite(v)?v.toFixed(7)+'°':'–';
 const stats=[
 ['Breitengrad',coord(d.lat)],['Längengrad',coord(d.lon)],
 ['Horizontal ±',unit(d.acc,' m')],['Vertikal ±',unit(d.vertical,' m')],
 ['Höhe WGS 84',unit(ellipsoid,' m')],['Meereshöhe',unit(msl,' m')],
 ['Meereshöhe ±',unit(d.mslAcc,' m')],['Tempo',Number.isFinite(speed)?unit(speed*3.6,' km/h'):'–'],
 ['Geschwindigkeit',unit(speed,' m/s',2)],['Tempo ±',unit(d.speedAcc*3.6,' km/h')],
 ['Bewegungskurs',unit(bearing,'°')+heading],['Kurs ±',unit(d.bearingAcc,'°')],
 ['Positionsquelle',fix?d.provider.toUpperCase():'–'],['Messzeit UTC',fix?new Date(d.time).toISOString().slice(11,23):'–'],
 ['Zeitunsicherheit',unit(d.uncertainty,' ns')],['Simuliert',!fix?'–':d.mock?'Ja':'Nein']];
 const list=el('readings');
 for(let i=0;i<stats.length;i++){
  if(!list.children[i]){
   const item=document.createElement('div');item.append(document.createElement('small'),document.createElement('b'));list.append(item);
  }
  const item=list.children[i];item.firstChild.textContent=stats[i][0];item.lastChild.textContent=stats[i][1];
 }
}
function firstFix(ms){if(live)set('ttff',unit(ms/1000,' s'))}
function satelliteData(rows){
 if(!live)return;
 satellites=rows;if(el('gps').open)radar();
 satTime=rows.length?performance.now():0;
 const systems=['GNSS','GPS','SBAS','GLONASS','QZSS','BeiDou','Galileo','NavIC'];
 const used=new Set(),seen=new Set();
 const table=el('satRows');table.textContent='';
 for(const [system,id,active,cn,elev,az,freq,alm,eph,base] of rows){
  const key=(systems[system]||'GNSS')+' '+id;
  seen.add(key);if(active)used.add(key);
  const tr=table.insertRow();if(active)tr.className='used';
  for(const v of [key,active?'Ja':'Nein',cn,elev+'°',az+'°',freq??'–',base??'–',alm?'Ja':'Nein',eph?'Ja':'Nein'])tr.insertCell().textContent=v;
 }
 set('satCount',rows.length?used.size+' / '+seen.size+' genutzt':'Keine Satellitendaten');
}

function nmeaData([type,a,b,c,d,e],timestamp){
 if(!live)return;
 const at=performance.now();
 if(timestamp>1e12 && Math.abs(Date.now()-timestamp)>5000)return;
 if(type==='RMC'){
  const speed=a!=='' && Number(a)>=0?Number(a)*1852/3600:null;
  const course=b!=='' && Number(b)>=0 && Number(b)<360?Number(b):null;
  rmc={at,speed,course};
 }else if(type==='GGA'){
  gga=Number(a)>0?{at,quality:Number(a),count:Number(b),hdop:c,height:d?Number(d):null,geoid:e}:null;
 }else if(type==='GSA'){
  gsa=Number(a)>1?{at,mode:a,pdop:b,hdop:c,vdop:d}:null;
 }
 tick();
}
function drawQuality(){
 const parts=[];
 if(gsa)parts.push(gsa.mode+'D');
 if(gga){
  const quality=['','GPS','DGPS','PPS','RTK fix','RTK float','Geschätzt','Manuell','Simulation'];
  parts.push(quality[gga.quality]||'GNSS',gga.count+' Satelliten (GGA)');
  if(gga.geoid)parts.push('Geoidabstand '+gga.geoid+' m');
 }
 if(gsa && gsa.pdop)parts.push('PDOP '+gsa.pdop);
 const hdop=(gsa&&gsa.hdop)||(gga&&gga.hdop);
 if(hdop)parts.push('HDOP '+hdop);
 if(gsa && gsa.vdop)parts.push('VDOP '+gsa.vdop);
 set('quality',parts.join(' · '));
}
