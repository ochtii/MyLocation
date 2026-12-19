// Barometric altimeter calibrated on the Austrian laser-scan terrain model, plus driving dynamics.
const FLOOR=3.0, HAND=1.0;
let baroAir=null, baroCal=null, baroJob=-1, baroGround=null, baroGroundAt=null;
const baroHeight=p=>baroCal&&Number.isFinite(p)?44330.8*(1-Math.pow(p/baroCal.qnh,0.190263)):null;
function loadBaro(){
 if(!window.Native)return;
 const q=Native.number('baroQnh',0);
 if(q>800000&&q<1200000)baroCal={qnh:q/1000,at:Native.number('baroTime',0)*60000,ground:Native.number('baroGround',0)/10,
  lat:Native.number('baroLat',0)/1e6,lon:Native.number('baroLon',0)/1e6,floor:Native.number('baroFloorSel',10)-10};
}
function baroSample(p){
 baroAir=baroAir===null?p:baroAir+.15*(p-baroAir);
 if(el('baroView').open)drawBaro();
}
// Survey owns terrainResult; negative ids belong to the altimeter.
const surveyTerrain=terrainResult;
terrainResult=function(id,index,h,year){
 if(terrainHooks.has(id))return terrainHooks.get(id)(h);
 if(id>=0)return surveyTerrain(id,index,h,year);
 if(id!==baroJob)return;
 clearTimeout(baroTimer);
 if(!Number.isFinite(h)){
  if(baroPending)notice('Geländehöhe nicht verfügbar · nur in Österreich und mit Internet');
  baroPending=null;el('baroCalibrate').disabled=false;drawBaro();return;
 }
 if(baroPending){
  const {lat,lon,floor,air}=baroPending;baroPending=null;
  const here=h+floor*FLOOR+HAND;
  const qnh=air/Math.pow(1-here/44330.8,5.255);
  baroCal={qnh,at:Date.now(),ground:h,lat,lon,floor};
  if(window.Native){
   Native.saveNumber('baroQnh',Math.round(qnh*1000));Native.saveNumber('baroTime',Math.floor(Date.now()/60000));
   Native.saveNumber('baroGround',Math.round(h*10));Native.saveNumber('baroLat',Math.round(lat*1e6));Native.saveNumber('baroLon',Math.round(lon*1e6));Native.saveNumber('baroFloorSel',floor+10);
  }
  notice('Höhenmesser geeicht · Gelände '+unit(h,' m'));
  el('baroCalibrate').disabled=false;
 }
 baroGround=h;
 drawBaro();
};
let baroPending=null, baroTimer;
function askTerrain(lat,lon){
 baroJob--;const id=baroJob;
 clearTimeout(baroTimer);baroTimer=setTimeout(()=>terrainResult(id,0),20000);
 try{Native.terrain(id,0,lat,lon)}catch(e){terrainResult(id,0)}
}
function openBaro(){
 el('tools').close();
 if(baroCal&&Number.isFinite(baroCal.floor)&&!el('baroView').dataset.floorSet){el('baroFloor').value=String(baroCal.floor);el('baroView').dataset.floorSet='1'}
 el('baroView').showModal();el('baroView').scrollTop=0;
 if(point&&(!baroGroundAt||map.distance(baroGroundAt,point)>30)){baroGroundAt=point.slice();baroGround=null;askTerrain(...point)}
 drawBaro();
}
function calibrateBaro(){
 if(!point){notice('Zuerst den Standort ermitteln.');return}
 if(!Number.isFinite(baroAir)){notice('Kein Luftdrucksensor oder noch kein Messwert.');return}
 baroPending={lat:point[0],lon:point[1],floor:Number(el('baroFloor').value),air:baroAir};
 el('baroCalibrate').disabled=true;baroGroundAt=point.slice();
 askTerrain(...point);
}
function floorName(n){return n===0?'Erdgeschoss':n<0?(-n)+'. Untergeschoss':n+'. Stock'}
function drawBaro(){
 const h=baroHeight(baroAir);
 set('baroAir',unit(baroAir,' hPa',2));
 set('baroAlt',h===null?'–':unit(h,' m',1));
 let ground=baroGround;
 // Without a fresh terrain height the calibration spot is used: no location yet, or still near it.
 const atCal=baroCal&&(!point||map.distance([baroCal.lat,baroCal.lon],point)<300);
 if(!Number.isFinite(ground)&&atCal)ground=baroCal.ground;
 const above=h!==null&&Number.isFinite(ground)?h-HAND-ground:null;
 set('baroAbove',above===null?'–':unit(above,' m',1));
 set('baroFloorNow',above===null?'–':floorName(Math.round(above/FLOOR)));
 set('baroGroundText',Number.isFinite(ground)?unit(ground,' m'):'–');
 let info='Noch nicht geeicht. Am besten im Freien beim Hauseingang eichen oder im Haus das aktuelle Stockwerk wählen.';
 if(baroCal){
  const age=(Date.now()-baroCal.at)/60000,when=new Date(baroCal.at);
  info='Geeicht '+(age<60?'vor '+Math.max(1,Math.round(age))+' min':'am '+when.toLocaleDateString('de-AT')+' um '+when.toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'}))+
   (Number.isFinite(baroCal.floor)?' im '+floorName(baroCal.floor):'')+' · bleibt gespeichert.'+
   (!point?' Ohne Standort wird der Ort der Eichung angenommen.':'')+
   (age>=180?' Wetteränderungen verschieben die Höhe um etwa 8 m pro hPa, nach ein paar Stunden neu eichen.':'');
 }
 set('baroInfo',info);
}

// Driving dynamics: horizontal acceleration from the phone (true north frame) projected on the GPS course.
let course=null, courseAt=0, gTrail=[], gPeak={acc:0,brake:0,left:0,right:0}, gNow=null, gDraw=0, motionOk=null;
let sprint={state:'idle'}, sprintBest={50:null,100:null}, sprintLast={50:null,100:null}, prevSpeed=null, braking=null, brakeLast=null;
function motionLive(on){
 try{motionOk=Native.motion(on)}catch(e){motionOk=false}
 if(on){gTrail=[];gNow=null}
}
function motionData(e,n,turn){
 if(!live)return;
 tunnelGyro(turn);
 const now=performance.now();
 if(course!==null&&now-courseAt<10000){
  const b=course*Math.PI/180;
  const long=(e*Math.sin(b)+n*Math.cos(b))/9.80665,lat=(e*Math.cos(b)-n*Math.sin(b))/9.80665;
  gNow={long,lat};
  if((dashboardSpeed||0)>5){
   gPeak.acc=Math.max(gPeak.acc,long);gPeak.brake=Math.max(gPeak.brake,-long);
   gPeak.right=Math.max(gPeak.right,lat);gPeak.left=Math.max(gPeak.left,-lat);
  }
  gTrail.push(gNow);if(gTrail.length>40)gTrail.shift();
 }else gNow={mag:Math.hypot(e,n)/9.80665};
 if(el('tour').open&&now-gDraw>90){gDraw=now;drawG()}
}
function motionFix(d){
 if(Number.isFinite(d.bearing)&&Number.isFinite(d.speed)&&d.speed>2){course=d.bearing;courseAt=performance.now()}
 const v=Number.isFinite(d.speed)?d.speed*3.6:null,t=d.time;
 if(v===null||d.mock){prevSpeed=null;sprint={state:'idle'};braking=null;return}
 const p=prevSpeed;
 if(p&&(t<=p.t||t-p.t>3000)){prevSpeed={t,v,pos:[d.lat,d.lon]};sprint={state:'idle'};braking=null;return}
 const cross=k=>p.t+(t-p.t)*(k-p.v)/(v-p.v);
 if(v<2)sprint={state:'armed'};
 else if(p&&sprint.state==='armed'&&p.v<2)sprint={state:'run',start:cross(2),marks:{}};
 if(p&&sprint.state==='run'){
  for(const k of [50,100])if(!sprint.marks[k]&&p.v<k&&v>=k){
   const s=(cross(k)-sprint.start)/1000;sprint.marks[k]=s;sprintLast[k]=s;
   if(!sprintBest[k]||s<sprintBest[k])sprintBest[k]=s;
   notice('0–'+k+' km/h in '+unit(s,' s',1));
  }
  if(sprint.marks[100]||v<p.v-4||t-sprint.start>60000)sprint={state:'done'};
 }
 if(p){
  if(!braking&&p.v>=20&&v<p.v-1)braking={from:p.v,t:p.t,dist:0};
  if(braking){
   braking.dist+=map.distance(p.pos,[d.lat,d.lon]);
   if(v>p.v+2)braking=null;
   else if(v<2){brakeLast={from:braking.from,dist:braking.dist,secs:(t-braking.t)/1000};braking=null}
  }
 }
 prevSpeed={t,v,pos:[d.lat,d.lon]};
}
function resetDynamics(){
 gPeak={acc:0,brake:0,left:0,right:0};sprintBest={50:null,100:null};sprintLast={50:null,100:null};brakeLast=null;gTrail=[];
 updateTour(true);
}
function drawG(){
 const ctx=canvas('gforce'),R=88,cx=160,cy=110,pi=Math.PI;
 for(const [r,label] of [[R/2,'0,5 g'],[R,'1 g']]){
  arc(ctx,cx,cy,r,0,pi*2,'#89aca5',1);
  ctx.fillStyle='#89aca5';ctx.font='11px Arial';ctx.fillText(label,cx+r*.72+12,cy-r*.72);
 }
 stroke(ctx,cx-R-8,cy,cx+R+8,cy,'#89aca5',1);stroke(ctx,cx,cy-R-8,cx,cy+R+8,'#89aca5',1);
 ctx.fillStyle=ink();ctx.font='12px Arial';
 ctx.fillText('Gas',cx,cy-R-14);ctx.fillText('Bremse',cx,cy+R+14);
 ctx.fillText('links',cx-R-28,cy);ctx.fillText('rechts',cx+R+30,cy);
 const pos=g=>[cx+Math.max(-1.2,Math.min(1.2,g.lat))*R,cy-Math.max(-1.2,Math.min(1.2,g.long))*R];
 gTrail.forEach((g,i)=>{const [x,y]=pos(g);ctx.globalAlpha=(i+1)/gTrail.length*.5;ctx.fillStyle='#00a581';ctx.beginPath();ctx.arc(x,y,3,0,pi*2);ctx.fill()});
 ctx.globalAlpha=1;
 if(live&&gNow&&'long' in gNow){
  const [x,y]=pos(gNow);ctx.fillStyle='#ed7141';ctx.beginPath();ctx.arc(x,y,9,0,pi*2);ctx.fill();
  ctx.fillStyle=ink();ctx.font='bold 16px Arial';ctx.fillText(unit(Math.hypot(gNow.long,gNow.lat),' g',2),cx,cy+R*.5+4);
 }else{
  ctx.fillStyle=ink();ctx.font='13px Arial';
  ctx.fillText(!live?'Nur während Live':motionOk===false?'Kein Beschleunigungssensor':'Warte auf Fahrtrichtung',cx,cy+R*.5+4);
 }
}
function dynamicsTiles(){
 const sec=v=>v?unit(v,' s',1):'–';
 set('sprint50',sec(sprintLast[50])+(sprintBest[50]?' · best '+sec(sprintBest[50]):''));
 set('sprint100',sec(sprintLast[100])+(sprintBest[100]?' · best '+sec(sprintBest[100]):''));
 set('brakeText',brakeLast?unit(brakeLast.from,' km/h',0)+' → 0 · '+unit(brakeLast.dist,' m',0)+' · '+unit(brakeLast.secs,' s',1):'–');
 const g=v=>v>0.005?v.toLocaleString('de-AT',{minimumFractionDigits:2,maximumFractionDigits:2}):'–';
 set('gLong',g(gPeak.acc)+' / '+g(gPeak.brake)+' g');
 set('gLat',g(gPeak.left)+' / '+g(gPeak.right)+' g');
 const h=baroHeight(baroAir);set('baroTour',h===null?'nicht geeicht':unit(h,' m',1));
 drawG();
}
loadBaro();
