const atlasPending=new Map(),atlasCache=new Map();
let atlasSequence=0;
function atlasResult(id,data){
 const cb=atlasPending.get(id);if(cb)cb(data);
}
function download(url,cache=false){
 if(cache&&atlasCache.has(url))return atlasCache.get(url);
 const task=new Promise((resolve,reject)=>{
  const id=++atlasSequence,t=setTimeout(()=>atlasResult(id,null),32000);
  atlasPending.set(id,data=>{
   clearTimeout(t);atlasPending.delete(id);
   if(data)resolve(data);else{atlasCache.delete(url);reject(Error('Dienst nicht erreichbar'))}
  });
  try{Native.atlas(id,url)}catch(e){atlasResult(id,null)}
 });
 if(cache){if(atlasCache.size>=26)atlasCache.delete(atlasCache.keys().next().value);atlasCache.set(url,task)}
 return task;
}
async function jsonAt(url){return JSON.parse(Geo.utf8(bytes(await download(url))))}
const bevURL='https://kataster.bev.gv.at/',addressURL=bevURL+'at.gv.bev.kataster/api/all/?term=',
 terrainURL='https://voibos.rechenraum.com/voibos/voibos?name=',
 demURL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/',
 zoneURL='https://data.wien.gv.at/daten/geo?service=WFS&version=1.0.0&request=GetFeature&typeName=ogdwien:GENFLWIDMUNGOGD&srsName=EPSG:4326&outputFormat=json&bbox=',
 planURL='https://maps.wien.gv.at/wmts/flwbplmzk/rot/google3857/',
 osmURL='https://overpass.openstreetmap.fr/api/interpreter?data=';
function unpackRing(r){
 let x=0,y=0;const points=[];
 for(let i=0;i<r.length;i+=2)points.push([(x+=r[i])/1e5,(y+=r[i+1])/1e5]);
 return points;
}
let courts,countries;
function bordersAT(){
 if(courts)return;
 const [data,lines]=JSON.parse(Geo.utf8(Geo.unpack(bytes(jurisdictions))));
 jurisdictions='';
 courts=data.map(([id,name,r])=>{
  const poly=r.map(unpackRing);
  return [name,poly,L.latLngBounds(poly[0].map(([x,y])=>[y,x]))];
 });
 countries=lines.map(([name,r])=>[name,unpackRing(r)]);
}
function nearestLine(y,x,lines){
 let min=Infinity,other='',scale=Math.cos(y*Math.PI/180);
 for(const [name,r] of lines)for(let i=1;i<r.length;i++){
  const [a,b]=r[i-1],[c,d]=r[i],u=(c-a)*scale,v=d-b,p=(a-x)*scale,q=b-y;
  const t=Math.max(0,Math.min(1,-(u*p+v*q)/(u*u+v*v||1)));
  const dist=(p+u*t)**2+(q+v*t)**2;
  if(dist<min){min=dist;other=name}
 }
 return other?other+' · '+Math.round(Math.sqrt(min)*111195).toLocaleString('de-AT')+' m':'–';
}
function localDetails(y,x,id){
 bordersAT();
 const found=courts.find(([name,r,b])=>b.contains([y,x])&&r.reduce((h,line)=>h!==inside(x,y,line),false));
 const lines=[];
 for(const [key,name,poly,a,b,c,d] of municipalities){
  if(key===id||a>x*1e5+60000||c<x*1e5-60000||b>y*1e5+40000||d<y*1e5-40000)continue;
  for(const r of poly)lines.push([name,townRing(r)]);
 }
 return [field('Gerichtsbezirk',found?.[0]||'–'),field('Nächste andere Gemeinde · Luftlinie',nearestLine(y,x,lines)),countryList(y,x)];
}
function countryDistances(y,x){
 bordersAT();
 const best=new Map(),scale=Math.cos(y*Math.PI/180);
 for(const [name,r] of countries)for(let i=1;i<r.length;i++){
  const [a,b]=r[i-1],[c,d]=r[i],u=(c-a)*scale,v=d-b,p=(a-x)*scale,q=b-y;
  const t=Math.max(0,Math.min(1,-(u*p+v*q)/(u*u+v*v||1)));
  const dist=Math.sqrt((p+u*t)**2+(q+v*t)**2)*111195;
  if(!best.has(name)||dist<best.get(name)[1])best.set(name,[name,dist,[b+t*(d-b),a+t*(c-a)]]);
 }
 return [...best.values()].sort((a,b)=>a[1]-b[1]);
}
function countryList(y,x){
 const box=document.createElement('div'),heading=document.createElement('small');
 heading.textContent='Staatsgrenzen · Luftlinie, für Linie antippen';box.append(heading);
 for(const [name,meters,foot] of countryDistances(y,x)){
  const row=document.createElement('button'),amount=document.createElement('strong'),arrow=document.createElement('span');
  row.className='neighbor';
  amount.textContent=meters<10000?Math.round(meters).toLocaleString('de-AT')+' m':(meters/1000).toLocaleString('de-AT',{maximumFractionDigits:1})+' km';
  arrow.textContent='→';row.append(amount,arrow,name);
  row.onclick=()=>showBoundary([y,x],null,name,meters,foot,'country');
  box.append(row);
 }
 return box;
}
function townRing(r){
 const a=[];for(let i=0;i<r.length;i+=2)a.push([r[i]/1e5,r[i+1]/1e5]);
 a.push(a[0]);return a;
}
function atlasOpen(id){el(id).showModal();el(id).scrollTop=0}
function jumpAtlas(lat,lon,title){
 for(const id of ['lookup','near','tools'])el(id).close();
 map.setView([lat,lon],18);
 if(!live&&!el('loc').disabled)showFix(lat,lon,null);
 else {if(live)map.fire('dragstart');L.popup().setLatLng([lat,lon]).setContent(document.createTextNode(title)).openOn(map)}
}
function choice(box,name,cb){
 const b=document.createElement('button');b.textContent=name;b.onclick=cb;box.append(b);
}
async function addressSearch(e){
 e.preventDefault();
 const q=el('queryAT').value.trim(),box=el('matches');
 if(q.length<3)return;
 box.textContent='Suche im BEV-Adressregister …';el('searchAT').disabled=true;
 try{
  const result=await jsonAt(addressURL+encodeURIComponent(q)+'&layers=ADR');
  box.textContent='';
  for(const f of result.data.features){
   const [x,y]=f.geometry.coordinates,n=f.properties.name;
   if(Number.isFinite(x)&&Number.isFinite(y))choice(box,n,()=>jumpAtlas(y,x,n));
  }
  if(!box.children.length)box.textContent='Kein Treffer. Straße, Hausnummer und Ort eingeben.';
 }catch(e){box.textContent='Adresssuche nicht erreichbar. Bitte erneut versuchen.'}
 finally{el('searchAT').disabled=false}
}
const amenities={drinking_water:'Trinkbrunnen',toilets:'WC',defibrillator:'Defi',atm:'Bankomat',bench:'Sitzbank',garage:'Parkgarage'};
let poiLayer,poiJob=0,poiKey=null,poiAll=[];
const storedNumber=(key,fallback)=>window.Native&&Native.number?Native.number(key,fallback):fallback;
function radiusLabel(m){return m>=1000?(m/1000).toLocaleString('de-AT',{maximumFractionDigits:1})+' km':m+' m'}
function radiusChanged(final){
 const r=+el('poiRadius').value;set('poiRadiusText',radiusLabel(r));
 if(final){if(window.Native&&Native.saveNumber)Native.saveNumber('poiRadius',r);if(poiKey)findPoi(poiKey)}
}
function clearPoi(){poiJob++;poiKey=null;poiAll=[];poiLayer?.remove();el('nearRows').textContent='';el('clearPoi').hidden=true;el('showAllPoi').hidden=true;markPoiKey()}
function markPoiKey(){for(const b of el('poiKeys').querySelectorAll('.poiList'))b.setAttribute('aria-pressed',String(b.dataset.key===poiKey))}
function showAllPoi(){
 if(!poiAll.length)return;
 for(const id of ['near','tools'])el(id).close();
 map.fire('dragstart');
 const bounds=L.latLngBounds(poiAll.concat([map.getCenter()]));
 map.fitBounds(bounds,{padding:[36,36],maxZoom:18,animate:false});
 notice(poiAll.length+' Treffer auf der Karte');
}
async function findPoi(key,onMap=false){
 clearPoi();poiKey=key;markPoiKey();
 const token=poiJob,box=el('nearRows'),center=map.getCenter();
 const selector=key==='garage'?'["parking"~"^(underground|multi-storey)$"]':key==='defibrillator'?'["emergency"="defibrillator"]':'["amenity"="'+key+'"]';
 const radius=+el('poiRadius').value;
 box.textContent=amenities[key]+' wird gesucht …';
 if(onMap)notice(amenities[key]+' werden gesucht …');
 try{
  const query='[out:json][timeout:20];nwr'+selector+'(around:'+radius+','+center.lat.toFixed(4)+','+center.lng.toFixed(4)+');out center 800;';
  const data=await jsonAt(osmURL+encodeURIComponent(query));
  if(token!==poiJob)return;
  if(data.remark)throw Error();
  const all=data.elements.map(p=>{const ll=L.latLng(p.center||p);return [center.distanceTo(ll),ll,p.tags||{}]}).sort((a,b)=>a[0]-b[0]);
  const rows=all.slice(0,40);
  box.textContent=amenities[key]+' · '+radiusLabel(radius)+' um Kartenmitte · '+(all.length?(all.length>=800?'mindestens ':'')+all.length+' Treffer'+(all.length>rows.length?', Liste zeigt die nächsten '+rows.length:''):'keine Einträge');
  poiLayer=L.layerGroup().addTo(map);
  L.circle(center,{radius,color:'#007965',weight:2,dashArray:'6 6',fill:false,interactive:false}).addTo(poiLayer);el('clearPoi').hidden=!all.length;
  poiAll=all.map(r=>r[1]);
  el('showAllPoi').hidden=!all.length;
  set('showAllPoi','Alle '+all.length+' auf der Karte anzeigen');
  const pins=all.map(([d,ll,t])=>{
   const name=Math.round(d).toLocaleString('de-AT')+' m · '+(t.name||t.operator||amenities[key])+(t['defibrillator:location']?' · '+t['defibrillator:location']:'')+(t.opening_hours?' · '+t.opening_hours:'');
   const label=document.createElement('span');label.textContent=name;
   return [name,ll,L.circleMarker(ll,{radius:6,color:'#fff',weight:2,fillColor:'#007965',fillOpacity:1,bubblingMouseEvents:false}).bindPopup(label).addTo(poiLayer)];
  });
  if(onMap&&all.length){showAllPoi();return}
  for(const [name,ll,pin] of pins.slice(0,40))
   choice(box,name,()=>{el('near').close();el('tools').close();map.fire('dragstart');map.setView(ll,18);pin.openPopup()});
 }catch(e){if(token===poiJob)box.textContent='Umgebungssuche fehlgeschlagen. Später erneut versuchen.'}
}
function regionalPortal(state){
 const urls={
  'Burgenland':'https://geodaten.bgld.gv.at/',
  'Kärnten':'https://kagis.ktn.gv.at/',
  'Niederösterreich':'https://www.noe.gv.at/Land-Zukunft/Karten-Geoinformation.html',
  'Oberösterreich':'https://www.doris.at/',
  'Salzburg':'https://www.salzburg.gv.at/themen/salzburg/geodaten',
  'Steiermark':'https://www.landesentwicklung.steiermark.at/cms/ziel/141976122/DE/',
  'Tirol':'https://www.tirol.gv.at/sicherheit/geoinformationen-karten/',
  'Vorarlberg':'https://www.vorarlberg.at/lvg',
  'Wien':'https://www.wien.gv.at/stadtplanung/flaechenwidmung-auskunftssystem'
 };
 const box=document.createElement('div'),link=document.createElement('a');
 link.textContent=state==='Wien'?'Bebauungsvorschriften · Stadt Wien':('Geoportal · '+(state||'Österreich'));
 link.href=urls[state]||'https://www.geoland.at/';box.append(link);return box;
}
