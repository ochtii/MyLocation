let ownPoint=false,compass,stateLayer,noticeTimer;
const option=(key,defaultValue)=>window.Native?Native.option(key,defaultValue):defaultValue;
function notice(message){
 const n=el('notice');(overlays[overlays.length-1]||document.body).append(n);
 n.textContent=message;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,3200);
}
function widgetLocate(){
 closeBoundary();
 if(live)centerLive();
 else if(!el('loc').disabled){finishMeasure();locate()}
}
function instrument(angle,air){
 if(Number.isFinite(air)){pressure=air;baroSample(air)}
 if(Number.isFinite(angle))azimuth=angle;
 if(Number.isFinite(angle))updateRotation();
 if(el("compassView").open && Number.isFinite(angle))drawCompass();
 set('pressureText',unit(pressure,' hPa'));
 set('angle',unit(azimuth,'°',0));
 if(azimuth!==null){
  if(ownPoint && !compass && el("directionToggle").checked)refreshExtras(true);
  el('north').style.transform='rotate('+(-azimuth)+'deg)';
  if(compass?.getElement())compass.getElement().firstChild.style.transform='rotate('+azimuth+'deg)';
 }
}
function refreshExtras(isDevice){
 if(!point)return;
 el('placeBtn').hidden=false;
 ownPoint=isDevice;
 if(compass&&!isDevice){compass.remove();compass=null;}
 if(isDevice){
  if(window.Native)Native.district(district(...point),...point);
  if(azimuth!==null && el('directionToggle').checked){
   if(compass){compass.setLatLng(point);return}
   compass=L.marker(point,{interactive:false,keyboard:false,zIndexOffset:-500,icon:L.divIcon({
    className:'coneWrap',iconSize:[100,100],iconAnchor:[50,50],
    html:'<div class="cone" style="transform:rotate('+azimuth+'deg)"></div>'
   })}).addTo(map);
  }
 }
}
function openTools(){
 el("startRange").disabled=live;el("rangeWarning").hidden=!live;
 el("startRoom").disabled=live;el("roomWarning").hidden=!live;
 if(measuring)finishMeasure();
 for(const id of ['showQR','takePhoto','openPlace','parcelTool'])el(id).disabled=!point || (live&&!fix);
 el('loadTrack').disabled=live;
 el('tools').showModal();el('tools').scrollTop=0;
}
function showTour(){
 el('tour').showModal();el('tour').scrollTop=0;
 el('gpsLink').hidden=!live;
 try{Device.tourScreen(true)}catch(e){}
 refreshTour(true);listTours();
}
function openGps(){
 el('gps').showModal();el('gps').scrollTop=0;radar();
}
function showQR(){
 const [y,x]=point.map(v=>v.toFixed(6));
 const link='https://www.openstreetmap.org/?mlat='+y+'&mlon='+x+'#map=17/'+y+'/'+x;
 const q=Geo.qr(0,'M');q.addData(link);q.make();
 const c=el('qrCode'),size=q.getModuleCount();c.width=c.height=(size+8)*12;
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#101e21';
 for(let i=0;i<size;i++)for(let j=0;j<size;j++)if(q.isDark(i,j))ctx.fillRect((j+4)*12,(i+4)*12,12,12);
 set('qrText',y+', '+x);el('qrDialog').showModal();
}
function shoot(){
 if(!point)return;
 const note=['MyLocation  ·  '+new Date().toLocaleString('de-AT'),el('coords').textContent,!ownPoint?'Kartenpunkt':live&&fix?'Messung '+clock(fix.time)+' · ± '+unit(fix.acc,' m'):caption,addressText];
 if(el('district').textContent!=='–')note.push(el('district').textContent+' · '+el('state').textContent);
 if(live&&fix&&Number.isFinite(currentHeight))note.push('Höhe '+unit(currentHeight,' m'));
 el('tools').close();Native.camera(note.filter(v=>v).join('\n'));
}
const overlays=[];
function closeOverlay(){
 while(overlays.length){
  const d=overlays.pop();if(d.open){d.close();return true}
 }
 if(boundary){closeBoundary();return true}
 if(measuring){finishMeasure();return true}
 return false;
}
// Version from the installed package, so the info never shows a stale number.
function showVersion(){
 let v=null;try{v=JSON.parse(Native.version())}catch(e){}
 if(!v||!v.name)return;
 set('appTitle','MyLocation · '+v.name);set('infoVersion',' · Version '+v.name);
 set('appVersion','Version '+v.name+' · Build '+v.code+(v.updated?' · installiert '+new Date(v.updated).toLocaleDateString('de-AT'):''));
}
function initTools(){
 const setup=(id,key,fallback,apply)=>{
  const box=el(id);box.checked=option(key,fallback);
  box.onchange=()=>{if(window.Native)Native.save(key,box.checked);apply(box.checked)};
  apply(box.checked);
 };
 setup('theme','dark',matchMedia('(prefers-color-scheme: dark)').matches,()=>{if(el('material'))systemTheme()});
 setup('material','material',true,()=>systemTheme());
 setup('wake','awake',true,()=>{});
 setup('directionToggle','compass',true,on=>{el('bearingBtn').hidden=!on;if(!on&&compass){compass.remove();compass=null}else if(on&&ownPoint)refreshExtras(true)});
 setup('states','states',true,on=>{
  if(on){if(!stateLayer)stateLayer=stateLines();stateLayer.addTo(map);stateLayer.bringToFront()}
  else if(stateLayer)stateLayer.remove();
 });
 const ctrl=L.control({position:'topright'});
 ctrl.onAdd=()=>{
  const b=el('orientationControls');L.DomEvent.disableClickPropagation(b);return b;
 };
 ctrl.addTo(map);
 for(const d of document.querySelectorAll('dialog')){
  const show=d.showModal.bind(d);
  d.showModal=()=>{show();overlays.push(d)};
  d.addEventListener('close',()=>{const i=overlays.lastIndexOf(d);if(i>=0)overlays.splice(i,1)});
  d.addEventListener('close',()=>{if(d.contains(el('notice')))document.body.append(el('notice'))});
 }
 if(window.Native&&Native.fromWidget())widgetLocate();
}

function openCompass(){
 el('compassView').showModal();
 drawCompass();
}
function drawCompass(){
 const ctx=el('rose').getContext('2d');
 const valid=Number.isFinite(azimuth);
 const heading=valid?Math.round(azimuth+360)%360:0;
 const index=Math.round(heading/45)%8;
 const names=['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'];
 set('degrees',valid?heading+'°':'–');
 set('cardinal',valid?names[index]:'Kein Messwert');
 set('compassHint',valid?'Halte das Handy flach. Die Spitze oben zeigt deine Blickrichtung.':'Noch keine Sensordaten. Halte das Handy flach. Für die Anzeige wird ein Rotationssensor benötigt.');
 const dark=document.body.classList.contains('night');
 const accent=dark?'#83ead0':'#006e59',red=dark?'#ff8b76':'#dc4931';
 ctx.save();ctx.scale(2,2);ctx.translate(160,160);
 ctx.clearRect(-160,-160,320,320);
 const ring=(radius,color)=>{ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()};
 ring(146,dark?'#203c3d':'#edf6f3');
 ring(80,dark?'#14282a':'white');
 if(valid){
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<360;i+=5){
   const angle=(i-heading)*Math.PI/180,x=Math.sin(angle),y=-Math.cos(angle);
   const major=i%45===0;
   stroke(ctx,x*139,y*139,x*(major?120:130),y*(major?120:130),i===0?red:major?accent:'#8da7a3',major?3:1.3);
   if(major){
    ctx.fillStyle=i===0?red:ink();
    ctx.font=i%90===0?'bold 21px Arial':'bold 13px Arial';
    ctx.fillText(['N','NO','O','SO','S','SW','W','NW'][i/45],x*101,y*101);
   }
  }
  ctx.beginPath();ctx.moveTo(-9,-156);ctx.lineTo(9,-156);ctx.lineTo(0,-137);ctx.closePath();
  ctx.fillStyle=accent;ctx.fill();
 }
 ctx.restore();
}

// Keep controls outside the rotating scene. Leaflet still projects north-up.
let updateRotation=()=>{},paintRotation=()=>{},navView=null,navCourse=null,navNorth=false;
function initRotation(map){
 const frame=el('map'),surface=map.getContainer(),pane=map.getPane('mapPane');
 frame.append(map.getContainer().querySelector('.leaflet-control-container'));
 const scene=document.createElement('div');
 scene.style.cssText='position:absolute;left:0;top:0;width:0;height:0';
 pane.before(scene);scene.append(pane);
 const button=el('rotateMap');
 let enabled=option('rotateMap',false),degrees=0,expanded=false,frameId=0;
 const fingers=new Set();
 function resize(){
  // A square covering the diagonal keeps tiles and vector layers in all corners.
  const w=frame.clientWidth,h=frame.clientHeight,d=Math.ceil(Math.hypot(w,h));
  const x=expanded?Math.ceil((d-w)/2):0,y=expanded?Math.ceil((d-h)/2):0;
  surface.style.inset=(-y)+'px '+(-x)+'px';
  scene.style.transformOrigin=(w/2+x)+'px '+(h/2+y)+'px';
  map.invalidateSize({animate:false,pan:true});
 }
 function tick(){
  frameId=0;
  if(fingers.size)return;
    // Navigation ignores the compass: the map follows the route direction (or stays north up).
  const navOn=!!navView,heading=navOn?navCourse:azimuth;
  const active=(navOn?!navNorth:enabled) && Number.isFinite(heading);
  if(active!==expanded){expanded=active;paintMode();resize()}
  const delta=((heading-degrees+540)%360)-180;
  if(!active)degrees=0;
  else if(Math.abs(delta)<0.2)degrees=heading;
  else{
   degrees=(degrees+delta*0.4+360)%360;
   frameId=requestAnimationFrame(tick);
  }
  scene.style.transform='rotate('+(-degrees)+'deg)';
  surface.style.setProperty('--upright',degrees+'deg');
 }
 updateRotation=()=>{if(!frameId&&(enabled||expanded||navView))frameId=requestAnimationFrame(tick)};
 function paintMode(){
  if(navView){button.setAttribute('aria-pressed',String(!navNorth));set('orientationLabel',navNorth?'Nord':'Route');return}
  button.setAttribute('aria-pressed',String(enabled));
  set('orientationLabel',enabled?(Number.isFinite(azimuth)?'Auto':'Warte…'):'Nord');
 }
 paintMode();paintRotation=paintMode;
 button.onclick=()=>{
  if(navView){navNorth=!navNorth;paintMode();updateRotation();notice(navNorth?'Norden oben.':'Karte folgt der Route.');return}
  enabled=!enabled;
  if(window.Native)Native.save('rotateMap',enabled);
  paintMode();updateRotation();
  notice(!enabled?'Norden ist oben.':Number.isFinite(azimuth)?'Karte dreht sich mit deiner Blickrichtung.':'Warte auf Kompassdaten. Bis dahin bleibt Norden oben.');
 };
 surface.addEventListener('pointerdown',e=>fingers.add(e.pointerId),true);
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>{
  if(fingers.delete(e.pointerId))updateRotation();
 },true);
 window.addEventListener('blur',()=>{fingers.clear();updateRotation()});
 // Invert the visual rotation for taps, pinch gestures and drag vectors.
 function inverse(v){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return L.point(c*v.x-s*v.y,s*v.x+c*v.y);
 }
 const original=map.mouseEventToContainerPoint.bind(map);
 map.mouseEventToContainerPoint=e=>{
  const p=original(e),center=map.getSize().divideBy(2);
  return degrees?center.add(inverse(p.subtract(center))):p;
 };
 const drag=map.dragging._draggable;
 drag.on('predrag',()=>{
  if(degrees)drag._newPos=drag._startPos.add(inverse(drag._newPos.subtract(drag._startPos)));
 });
 if(window.ResizeObserver)new ResizeObserver(resize).observe(frame);
 window.addEventListener('resize',resize);
 updateRotation();
}
