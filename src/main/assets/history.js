let recentView,archiveView,archiveLayer,historyObserver,historyDot;
function openHistory(){
 el('tools').close();
 const dialog=el('history'),select=el('archiveYear'),slider=el('swipe');
 const where=map.getCenter(),inVienna=district(where.lat,where.lng).startsWith('Wien ');
 const inAT=district(where.lat,where.lng)!=='–';
 const start=inAT?where:L.latLng(48.2083,16.3731);
 dialog.showModal();
 const config={zoomControl:false,zoomAnimation:false,fadeAnimation:false,attributionControl:false,minZoom:8,maxZoom:19};
 recentView=L.map('recentMap',config).setView(start,Math.max(map.getZoom(),inVienna||!inAT?16:11));
 archiveView=L.map('archiveMap',{...config,zoomControl:false,interactive:false,dragging:false,touchZoom:false,keyboard:false});
 let failed=false;
 const loading=()=>{el("historyLoading").hidden=!(recent.isLoading()||archiveLayer?.isLoading())};
 const recent=L.tileLayer('https://maps.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg',{maxZoom:19}).addTo(recentView);
 recent.on("loading load",loading);
 const sync=()=>archiveView.setView(recentView.getCenter(),recentView.getZoom(),{animate:false});
 sync();recentView.on('move zoom',sync);
 const split=()=>{
  el('archiveMap').style.clipPath='inset(0 '+(100-slider.value)+'% 0 0)';
  el('divider').style.left=slider.value+'%';
 };
 slider.value=50;slider.oninput=split;split();
 select.textContent='';
 for(const year of [1938,1956,1976,1992,2014,2017,2019,2021])select.add(new Option('Wien · '+year,'w'+year));
 for(const year of [1984,1999,2000])select.add(new Option('Landsat · '+year,'s'+year));
 select.value=inVienna||!inAT?'w1956':'s2000';
 const info=()=>{
  const vienna=select.value.startsWith('w');
  set('archiveInfo',(failed?(select.value.startsWith('w')?'Wiener Archivbilder gibt es nur für Wien, hier ggf. Landsat wählen. ':'Bildlücken · anderes Jahr wählen. '):'')+
   (vienna?'Links Wien · Stadt Wien – data.wien.gv.at.':'Links NASA GIBS · Landsat WELD, Jahresmosaik ab Dezember. Grobes Raster, teils Lücken.')+
   ' Rechts basemap.at · CC BY 4.0, Flugjahr je nach Ort. Regler zum Vergleichen verschieben.');
 };
 const load=()=>{
  if(archiveLayer)archiveLayer.remove();
  const year=select.value.slice(1),vienna=select.value.startsWith('w');
  const url=vienna?'https://maps.wien.gv.at/wmts/lb'+year+'/'+(year<2000?'grau':'farbe')+'/google3857/{z}/{y}/{x}.jpeg':
   'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/'+year+'-12-01/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg';
  // The view stays where it is when the year changes; outside Vienna the Vienna images simply stay empty.
  const center=recentView.getCenter();
  failed=vienna&&!district(center.lat,center.lng).startsWith('Wien ');info();
  archiveLayer=L.tileLayer(url,{maxZoom:19,maxNativeZoom:vienna?19:12})
   .on('tileerror',()=>{failed=true;info()}).addTo(archiveView);
  archiveLayer.on("loading load",loading);loading();
 };
 select.onchange=load;load();
 recent.on('tileerror',()=>{failed=true;info()});
 historyObserver=new ResizeObserver(()=>{recentView.invalidateSize();archiveView.invalidateSize();sync()});
 historyObserver.observe(el('compareFrame'));
 dialog.addEventListener('close',()=>{
  historyObserver.disconnect();recentView.remove();archiveView.remove();
  recentView=archiveView=archiveLayer=historyDot=null;
 },{once:true});
}
// Jump both images to the own position (live fix, a recent GPS fix or a fresh one) and mark it.
async function historyLocate(){
 const b=el('historyLocate');let p=null;
 if(live&&fix)p=[fix.lat,fix.lon];
 else if(lastGpsFix&&Date.now()-lastGpsFix.at<120000)p=lastGpsFix.p;
 else{
  const before=lastGpsFix?.at||0;b.disabled=true;notice('Standort wird ermittelt …');locate();
  for(let i=0;i<60&&recentView;i++){await new Promise(r=>setTimeout(r,500));if(lastGpsFix&&lastGpsFix.at>before){p=lastGpsFix.p;break}}
  b.disabled=false;
 }
 if(!recentView)return;
 if(!p){notice('Kein Standort. Bitte GPS einschalten.');return}
 recentView.setView(p,Math.max(recentView.getZoom(),17),{animate:false});
 if(historyDot)historyDot.forEach(m=>m.setLatLng(p));
 else historyDot=[recentView,archiveView].map(v=>L.circleMarker(p,{radius:7,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1,interactive:false}).addTo(v));
}
