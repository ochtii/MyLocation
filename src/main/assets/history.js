let recentView,archiveView,archiveLayer,historyObserver,historyDot;
function openHistory(){
 el('tools').close();
 const dialog=el('history'),select=el('archiveYear'),slider=el('swipe');
 const where=map.getCenter(),inVienna=district(where.lat,where.lng).startsWith('Wien ');
 const inAT=district(where.lat,where.lng)!=='–';
 const start=inAT?where:L.latLng(48.2083,16.3731);
 dialog.showModal();
 const config={zoomControl:false,zoomAnimation:false,fadeAnimation:false,attributionControl:false,minZoom:8,maxZoom:19};
 recentView=L.map('recentMap',config).setView(start,Math.max(map.getZoom(),16));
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
 // Historical orthophotos from the Länder: Wien (WMTS), Salzburg (ArcGIS MapServer), Steiermark (ImageServer), Vorarlberg (WMS).
 for(const [state,list] of Object.entries(archiveSources)){
  const group=document.createElement('optgroup');group.label=state;
  for(const [key,label] of list)group.append(new Option(state+' · '+label,key));
  select.append(group);
 }
 const here=stateByDistrict[district(where.lat,where.lng)];
 select.value=archiveSources[here]?archiveSources[here][0][0]:'w1956';
 const sourceState=()=>Object.keys(archiveSources).find(k=>archiveSources[k].some(e=>e[0]===select.value));
 const info=()=>{
  const st=sourceState(),c=recentView.getCenter(),inside=stateByDistrict[district(c.lat,c.lng)]===st;
  set('archiveInfo',(!inside?'Archivbilder von '+st+' gibt es nur dort. Für deinen Ausschnitt ein anderes Land wählen (Wien, Salzburg, Steiermark, Vorarlberg haben freie Dienste). ':failed?'Bildlücken · anderes Jahr wählen. ':'')+
   'Links '+archiveCredit[st]+'. Rechts basemap.at · CC BY 4.0, Flugjahr je nach Ort. Regler zum Vergleichen verschieben.');
 };
 const load=()=>{
  if(archiveLayer)archiveLayer.remove();
  // The view stays where it is when the year changes.
  failed=false;
  archiveLayer=archiveTiles(select.value).on('tileerror',()=>{failed=true;info()}).addTo(archiveView);
  archiveLayer.on("loading load",loading);loading();info();
 };
 recentView.on('moveend',info);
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

const archiveSources={
 'Wien':[1938,1956,1976,1992,2014,2017,2019,2021].map(y=>['w'+y,String(y)]),
 'Salzburg':[['s167','1945'],['s162','1952–54'],['s157','1973'],['s149','1978'],['s132','1985'],['s124','1988'],['s119','1991'],['s103','1995'],['s67','1999'],['s54','2002–04'],['s46','2007–09'],['s33','2012'],['s17','2016'],['s5','2019']],
 'Steiermark':[['tSW_1994_2001','1994–2001 (s/w)'],['tFlug_2003_2007_RGB','2003–07'],['tFlug_2008_2011_RGB','2008–11'],['tFlug_2011_2013_RGB','2011–13'],['tFlug_2013_2015_RGB','2013–15'],['tFlug_2016_2018_RGB','2016–18']],
 'Vorarlberg':[['vsw193x_25cm','1930er'],['vsw195x_25cm','1950er'],['vsw196x_25cm','1960er'],['vsw197x_25cm','1970er'],['vpe198x_20cm','1980er'],['vpe199x_25cm','1990er'],['vpef2001_25cm','2001'],['vef2006_25cm','2006'],['vef2012_12cm','2012']]
};
const archiveCredit={'Wien':'Stadt Wien – data.wien.gv.at','Salzburg':'Land Salzburg – SAGIS, historische Orthofotos','Steiermark':'Land Steiermark – GIS-Steiermark, CC BY 4.0','Vorarlberg':'Land Vorarlberg – VoGIS'};
// Tiles for one archive entry; ArcGIS and WMS sources are requested per tile as Web-Mercator images.
function archiveTiles(key){
 const kind=key[0],id=key.slice(1);
 if(kind==='w')return L.tileLayer('https://maps.wien.gv.at/wmts/lb'+id+'/'+(id<2000?'grau':'farbe')+'/google3857/{z}/{y}/{x}.jpeg',{maxZoom:19,maxNativeZoom:19});
 const Box=L.TileLayer.extend({getTileUrl(c){
  const R=20037508.342789244,s=2*R/2**c.z,b=[-R+c.x*s,R-(c.y+1)*s,-R+(c.x+1)*s,R-c.y*s].map(v=>v.toFixed(1)).join(',');
  if(kind==='s')return 'https://service.salzburg.gv.at/arcgis/rest/services/HistOrthofotos_Land_Salzburg/MapServer/export?bbox='+b+'&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&transparent=false&layers=show:'+id+'&f=image';
  if(kind==='t')return 'https://gis.stmk.gv.at/image/rest/services/OGD_DOP/'+id+'/ImageServer/exportImage?bbox='+b+'&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&f=image';
  return 'https://vogis.cnv.at/mapserver/mapserv?map=i_luftbilder_r_wms.map&service=WMS&version=1.1.1&request=GetMap&styles=&layers='+id+'&srs=EPSG:3857&bbox='+b+'&width=256&height=256&format=image/jpeg';
 }});
 return new Box('',{maxZoom:19,minZoom:8});
}
