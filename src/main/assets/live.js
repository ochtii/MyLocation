let gga, gsa;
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
 gga=gsa=null;set("quality","");set('speed','–');set('high','–');set('precision','–');set('ttff','–');
 set('readings','');satelliteData([]);
 set('status','Live · Warte auf Position …');
 el('searching').hidden=false;
 tick();heartbeat=setInterval(tick,1000);
 try{Device.tracking(true)}catch(e){endLive('Live-Modus nicht verfügbar')}
}
function endLive(message){
 if(!live)return;
 document.body.classList.remove('tracking');live=false;clearInterval(heartbeat);
 el('liveBar').hidden=true;el('startLive').hidden=false;
 el('loc').hidden=false;el('centerLive').hidden=true;
 if(el('gps').open)el('gps').close();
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
  const id=++seq;clearTimeout(timer);timer=setTimeout(()=>result(id,[]),12000);
  Device.address(point[0],point[1],id);
 }
}
function tick(){
 const age=fix?Math.floor((performance.now()-received+fix.age)/1000):0;
 const stale=age>10;
 if(gga && performance.now()-gga.at>6000)gga=null;
 if(gsa && performance.now()-gsa.at>6000)gsa=null;
 drawQuality();
 if(satTime && performance.now()-satTime>10000)satelliteData([]);
 const msg=!fix?(performance.now()-startedAt>15000?'Kein Signal · Suche läuft':'Suche läuft'):
   stale?'Letzte Position vor '+age+' s':(fix.mock?'Simuliert':fix.provider.toUpperCase())+' · '+clock(fix.time);
 set('fixStatus',msg);set('gpsStatus',msg);
 el('liveBar').classList.toggle('stale',stale);
 if(stale){set('speed','–');set('status',msg)}
 set('age',fix?age+' s':'–');
}
function centerLive(){
 follow=true;
 if(fix)map.setView(point,Math.max(map.getZoom(),fix.acc>500?12:16),{animate:false});
 set('centerLive','Zentrieren');
}
function liveFix(d){
 if(!live)return;
 const first=!fix;
 fix=d;received=performance.now();
 const pos=[d.lat,d.lon],now=performance.now();
 if(first){
  showFix(d.lat,d.lon,d.acc||0);
  flightUntil=now+1550;
  lastAddress=pos;lastLookup=now;
  set('centerLive','Zentrieren');
 }else{
  point=pos;marker.setLatLng(pos);
  if(circle)circle.setLatLng(pos).setRadius(d.acc||0);
  else if(d.acc)circle=L.circle(pos,{radius:d.acc,color:'#008367',weight:1,fillOpacity:.12}).addTo(map);
  if(follow && now>flightUntil)map.panTo(pos,{animate:false});
  const name=district(...pos);
  const moved=map.distance(lastAddress,pos);
  const changed=name!==el('district').textContent;
  set('district',name);set('state',stateByDistrict[name]||'–');
  set('coords',d.lat.toFixed(6)+', '+d.lon.toFixed(6));
  if(changed || moved>30){
   if(addressText || changed){
    ++seq;clearTimeout(timer);addressText='';el('copyAddress').hidden=true;
    set('street','Adresse wird gesucht …');set('zip','–');set('city','');
   }
  }
  if(now-lastLookup>=8000 && (moved>=20 || changed || (!addressText && now-lastLookup>=20000))){
   lastAddress=pos;lastLookup=now;
   const id=++seq;clearTimeout(timer);timer=setTimeout(()=>result(id,[]),12000);
   Device.address(d.lat,d.lon,id);
  }
 }
 el('share').disabled=false;
 const msl=d.msl??(gga && gga.height);
 const altitude=msl??d.alt;
 set('speed',unit(d.speed*3.6,' km/h'));set('high',unit(altitude,' m',0));
 set('precision',unit(d.acc,' m'));
 set('status','Live · '+(d.mock?'Simuliert':d.provider.toUpperCase())+' · '+clock(d.time));
 const heading=Number.isFinite(d.bearing)?' '+['N','NO','O','SO','S','SW','W','NW'][Math.round(d.bearing/45)%8]:'';
 const stats=[
 ['Breitengrad',d.lat.toFixed(7)+'°'],['Längengrad',d.lon.toFixed(7)+'°'],
 ['Horizontal ±',unit(d.acc,' m')],['Vertikal ±',unit(d.vertical,' m')],
 ['Höhe WGS 84',unit(d.alt,' m')],['Meereshöhe',unit(msl,' m')],
 ['Meereshöhe ±',unit(d.mslAcc,' m')],['Tempo',unit(d.speed*3.6,' km/h')],
 ['Geschwindigkeit',unit(d.speed,' m/s',2)],['Tempo ±',unit(d.speedAcc*3.6,' km/h')],
 ['Bewegungskurs',unit(d.bearing,'°')+heading],['Kurs ±',unit(d.bearingAcc,'°')],
 ['Quelle',d.provider.toUpperCase()],['Messzeit UTC',new Date(d.time).toISOString().slice(11,23)],
 ['Zeitunsicherheit',unit(d.uncertainty,' ns')],['Simuliert',d.mock?'Ja':'Nein']];
 const list=el('readings');
 for(let i=0;i<stats.length;i++){
  if(!list.children[i]){
   const item=document.createElement('div');item.append(document.createElement('small'),document.createElement('b'));list.append(item);
  }
  const item=list.children[i];item.firstChild.textContent=stats[i][0];item.lastChild.textContent=stats[i][1];
 }
 tick();
}
function firstFix(ms){if(live)set('ttff',unit(ms/1000,' s'))}
function satelliteData(rows){
 if(!live)return;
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

function nmeaData([type,a,b,c,d,e]){
 if(!live)return;
 const at=performance.now();
 if(type==='GGA'){
  gga=Number(a)>0?{at,quality:Number(a),count:Number(b),hdop:c,height:d?Number(d):null,geoid:e}:null;
 }else if(type==='GSA'){
  gsa=Number(a)>1?{at,mode:a,pdop:b,hdop:c,vdop:d}:null;
 }
 drawQuality();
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
