const bytes=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
let municipalities;
function town(y,x){
 if(!municipalities){
  municipalities=JSON.parse(Geo.utf8(Geo.unpack(bytes(townData)))).map(([id,name,poly])=>{
   let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
   for(const ring of poly){
    let u=0,v=0;
    for(let i=0;i<ring.length;i+=2){
     u+=ring[i];v+=ring[i+1];ring[i]=u;ring[i+1]=v;
     a=Math.min(a,u);b=Math.min(b,v);c=Math.max(c,u);d=Math.max(d,v);
    }
   }
   return [id,name,poly,a,b,c,d];
  });
  townData='';
 }
 x*=1e5;y*=1e5;
 for(const [id,name,poly,a,b,c,d] of municipalities){
  if(x<a||x>c||y<b||y>d)continue;
  let hit=false;
  for(const r of poly)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
   if((r[i+1]>y)!==(r[j+1]>y)&&x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])hit=!hit;
  }
  if(hit)return [id,name];
 }
 return ['–','–'];
}
const plates={'Schwechat':'SW','Klosterneuburg':'KG','Leoben':'LE','Bad Aussee':'BA / LI','Altaussee':'BA / LI','Grundlsee':'BA / LI','Bad Mitterndorf':'BA / LI'};
function registration(code,municipality,plate){
 if(code==='612' && /^(Aich|Gröbming|Haus|Michaelerberg-Pruggern|Mitterberg-Sankt Martin|Öblarn|Ramsau am Dachstein|Schladming|Sölk)$/.test(municipality))return 'GB';
 return plates[municipality]||plate||'–';
}
const stateNames={1:'Burgenland',2:'Kärnten',3:'Niederösterreich',4:'Oberösterreich',5:'Salzburg',6:'Steiermark',7:'Tirol',8:'Vorarlberg',9:'Wien'};
// Fusionen nach dem Grenzstand 2021: alte Kennzahl → neue Gemeinde
const mergedTowns={'62252':'62280','62267':'62280','70327':'70370','70330':'70370','70341':'70370'};
function townArea(id){
 const R=6371008.8,rad=Math.PI/180e5;let total=0;
 for(const [key,,poly] of municipalities){
  if((mergedTowns[key]||key)!==id)continue;
  poly.forEach((r,k)=>{
   let a=0;
   for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)a+=(r[i]-r[j])*rad*(2+Math.sin(r[j+1]*rad)+Math.sin(r[i+1]*rad));
   total+=(k?-1:1)*Math.abs(a*R*R/2);
  });
 }
 return total/1e6;
}
function townProfile(id){
 if(!id||id==='–')return [];
 const fmt=(v,d=0)=>v.toLocaleString('de-AT',{maximumFractionDigits:d,minimumFractionDigits:d});
 const merged=mergedTowns[id];if(merged)id=merged;
 const exact=typeof kgData==='object'?kgData.gem[id]?.[2]:null;
 const area=exact||townArea(id),out=[];
 const data=typeof townProfiles==='object'?townProfiles:null,row=data?.pop[id];
 if(merged&&row)out.push(field('Gemeindefusion','Seit 2021 Teil einer größeren Gemeinde · Kennzahl '+id+'. Die folgenden Werte gelten für die neue Gemeinde.'));
 if(row){
  const [now,old]=row,[year,oldYear]=data.year;
  const same=Object.entries(data.pop).filter(([k])=>k[0]===id[0]).map(([,v])=>v[0]).sort((a,b)=>b-a);
  const rank=same.indexOf(now)+1;
  out.push(field('Einwohner · Stand 1.1.'+year,fmt(now)+(same.length>1?'\nPlatz '+rank+' von '+same.length+' in '+stateNames[id[0]]:'')));
  if(old){
   const change=(now-old)/old*100;
   out.push(field('Entwicklung seit '+oldYear,(change>=0?'+':'−')+fmt(Math.abs(change),1)+' % · '+(now>=old?'+':'−')+fmt(Math.abs(now-old))+' Personen'));
  }
  if(area>0)out.push(field('Fläche · Dichte',fmt(area,area<10?2:1)+' km² · '+fmt(now/area)+' Einw./km²'));
 }else if(area>0)out.push(field('Fläche · aus vereinfachter Grenze','≈ '+fmt(area,area<10?2:1)+' km²'));
 return out;
}
function borderDistances(y,x,name){
 const nearest=new Map(),m=111195,scale=m*Math.cos(y*Math.PI/180);
 for(const [start,end,left,right] of districtEdges()){
  if(left!==name && right!==name)continue;
  const neighbor=left===name?right:left;
  const a=(start[0]-x)*scale,b=(start[1]-y)*m;
  const u=(end[0]-start[0])*scale,v=(end[1]-start[1])*m;
  const t=Math.max(0,Math.min(1,-(a*u+b*v)/(u*u+v*v)));
  const distance=Math.hypot(a+t*u,b+t*v);
  if(!nearest.has(neighbor)||distance<nearest.get(neighbor)[1]){
   const foot=[start[1]+t*(end[1]-start[1]),start[0]+t*(end[0]-start[0])];
   nearest.set(neighbor,[neighbor,distance,foot]);
  }
 }
 return [...nearest.values()].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0],'de'));
}
function neighborList(y,x,name){
 const box=document.createElement('div'),heading=document.createElement('small');box.className='neighborBox';
 heading.textContent='Bezirksgrenzen · für Luftlinie antippen';
 box.append(heading);
 const rows=borderDistances(y,x,name);
 for(const [neighbor,meters,foot] of rows){
  const row=document.createElement('button'),amount=document.createElement('strong');
  row.className='neighbor';
  amount.textContent=Math.round(meters).toLocaleString('de-AT')+' m';
  const label=document.createElement('span');label.className='nbName';label.textContent=neighbor.replace(/^Wien /,'');
  row.append(label,amount);
  row.onclick=()=>showBoundary([y,x],name,neighbor,meters,foot);
  box.append(row);
 }
 if(!rows.length)box.append('Keine gemeinsamen Bezirksgrenzen verfügbar.');
 return box;
}
function stateLines(){
 const edges=new Map(),lines=[];
 for(const [name,,rings] of areas)for(const ring of rings)for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],key=[a.join(','),b.join(',')].sort().join('|');
  const other=edges.get(key);
  if(other){
   if(other.state!==stateByDistrict[name])lines.push(other.line);
   edges.delete(key);
  }else edges.set(key,{state:stateByDistrict[name],line:[[a[1],a[0]],[b[1],b[0]]]});
 }
 for(const item of edges.values())lines.push(item.line);
 return L.polyline(lines,{weight:4.5,opacity:.88,color:'#702e67',interactive:false,renderer:L.canvas(),lineCap:'round'});
}
function dms(v,pos,neg){
 const n=Math.round(Math.abs(v)*360000);
 return Math.floor(n/360000)+'° '+Math.floor(n/6000)%60+'′ '+(n%6000/100).toFixed(2)+'″ '+(v<0?neg:pos);
}
function utm(lat,lon){
 if(lat>84||lat< -80)return '–';
 let zone=Math.min(60,Math.floor((lon+180)/6)+1);
 if(lat>=56&&lat<64&&lon>=3&&lon<12)zone=32;
 if(lat>=72&&lon>=0&&lon<42)zone=lon<9?31:lon<21?33:lon<33?35:37;
 const [e,n]=Geo.proj('EPSG:4326','+proj=utm +zone='+zone+(lat<0?' +south':'')+' +datum=WGS84 +units=m',[lon,lat]);
 return zone+(lat<0?'S':'N')+' · '+Math.round(e)+' E · '+Math.round(n)+' N';
}
function parcel(raw,lat,lon){
 const layers=new Geo.VectorTile(new Geo.Pbf(raw)).layers;
 const x=(lon+180)/360*65536,y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*32768;
 function find(key){
  const layer=layers[key];if(!layer)return {};
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),u=(x%1)*f.extent,v=(y%1)*f.extent;
   const [l,t,r,b]=f.bbox();
   if(u<l||u>r||v<t||v>b)continue;
   let match=false;
   for(const ring of f.loadGeometry())if(inside(u,v,ring.map(p=>[p.x,p.y])))match=!match;
   if(match)return f.properties;
  }
  return {};
 }
 const kg=find('kg'),gst=find('gst'),pg=find('pg');
 return {kg:kg.kg,nr:kg.kg_nr||gst.kg,gst:gst.gnr,gkz:kg.gkz,pg:pg.pg};
}
let selected,lookupId=0;
const requests=new Map();
function queryData(weather){
 const id=++lookupId,[lat,lon]=selected;
 const target=weather?'weatherInfo':'parcelInfo';
 el(weather?'retryWeather':'retryParcel').hidden=true;
 requests.set(id,{target,weather,lat,lon});
 set(target,'Wird geladen …');
 try{Native.fetch(id,weather,weather?+lat.toFixed(3):lat,weather?+lon.toFixed(3):lon)}
 catch(e){receivedData(id,null);return}
 setTimeout(()=>receivedData(id,null),23500);
}
function receivedData(id,data){
 const req=requests.get(id);if(!req)return;
 requests.delete(id);
 const {target,weather,lat,lon}=req;
 try{
  if(!data)throw Error();
  if(weather){
   const w=JSON.parse(Geo.utf8(bytes(data))).current,k=w.weather_code;
   if(!Number.isFinite(k)||!Number.isFinite(w.temperature_2m))throw Error();
   const label=k===0?'Klar':k<=2?'Leicht bewölkt':k===3?'Bedeckt':k<=48?'Nebel':k<=57?'Nieselregen':k<=67?'Regen':k<=77?'Schnee':k<=82?'Schauer':k<=86?'Schneeschauer':'Gewitter';
   set(target,unit(w.temperature_2m,' °C')+' · '+label+'\nWind '+unit(w.wind_speed_10m,' km/h')+' · Feuchte '+unit(w.relative_humidity_2m,' %')+'\nModellzeit '+clock(typeof w.time==='number'?w.time*1000:Date.parse(w.time+'Z')));
  }else{
   const r=parcel(bytes(data),lat,lon);
   if(!r.kg&&!r.nr&&!r.gst&&!r.pg){set(target,'Kein Katastereintrag für diesen Punkt gefunden.');return}
   set(target,'Katastralgemeinde: '+(r.kg||'–')+' ('+(r.nr||'–')+')\nGrundstück: '+(r.gst||'–')+'\nGemeinde: '+(r.pg||'–')+' · GKZ '+(r.gkz||'–'));
   if(r.nr&&typeof kgFacts==='function')kgFacts(r.nr,r.gkz);
  }
 }catch(e){
  set(target,weather?'Wetter derzeit nicht verfügbar.':'Abfrage fehlgeschlagen. Bitte erneut versuchen.');
  el(weather?'retryWeather':'retryParcel').hidden=false;
 }
}
function field(name,value,copy=false){
 const box=document.createElement('div'),label=document.createElement('small'),val=document.createElement('strong');
 label.textContent=name;val.textContent=value;box.append(label,val);
 if(copy){
  const b=document.createElement('button');b.textContent='Kopieren';b.className='inlineCopy';
  b.onclick=()=>{Device.copy(value);b.textContent='Kopiert';setTimeout(()=>b.textContent='Kopieren',1300)};
  box.prepend(b);
 }
 return box;
}
function heading(text){const h=document.createElement('h3');h.textContent=text;return h}
// Order: where am I (address, administration), the municipality, land register,
// weather and sun, borders and neighbours, coordinates, then links.
const placeBoxes={};
function locationDetails(){
 if(!point)return;
 selected=point.slice();requests.clear();
 const [y,x]=selected,name=district(y,x),[code,plate]=districtCodes[name]||[];
 const [id,city]=town(y,x);
 const noon=new Date();noon.setHours(12,0,0,0);
 const sun=Geo.sun.getTimes(noon,y,x);
 const hour=t=>isNaN(t)?'–':t.toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'});
 const list=el('placeFields');
 // The cadastre and weather boxes are reused: park them before the list is emptied, or the
 // next opening would no longer find them.
 placeBoxes.parcelBox??=el('parcelBox');placeBoxes.weatherBox??=el('weatherBox');
 let hold=el('placeHold');
 if(!hold){hold=document.createElement('div');hold.id='placeHold';hold.hidden=true;document.body.append(hold)}
 hold.append(placeBoxes.parcelBox,placeBoxes.weatherBox);
 list.textContent='';
 const address=document.createElement('div');address.id='detailAddress';
 const [court,nearest,countries]=code?localDetails(y,x,id):[];
 const state=stateByDistrict[name];
 const profile=townProfile(id);
 list.append(address,
  heading('Verwaltung'),
  ...(state?[field('Bundesland',state)]:[]),
  field(code?.startsWith('9')?'Wien · Gemeindebezirkskennzahl':'Bezirk · Kennzahl',name+' · '+(code||'–')),
  field('Kfz-Kennzeichen',registration(code,city,plate)),
  field('Gemeinde · Gemeindekennzahl',city+' · '+id),
  ...(court?[court]:[]));
 const facts=code?areaFacts(id,name,code):[];
 const kgBox=document.createElement('div');kgBox.id='kgFacts';kgBox.hidden=true;
 if(profile.length||facts.length)list.append(heading('Steckbrief'),...facts,
  ...(id==='90001'?[]:profile).map(f=>{const l=f.querySelector('small');if(l&&!/^Gemeindefusion/.test(l.textContent))l.textContent='Gemeinde '+city+' · '+l.textContent;return f}),kgBox);
 if(code)list.append(el('parcelBox'));
 list.append(heading('Wetter & Sonne'),el('weatherBox'),
  field('Sonnenaufgang / Untergang · Handyzeit',hour(sun.sunrise)+' / '+hour(sun.sunset)),
  heading('Grenzen & Nachbarn'),
  ...(nearest?[nearest]:[]),
  ...(code?townNeighbors(y,x,id):[]),
  neighborList(y,x,name),
  ...(countries?[countries]:[]),
  heading('Koordinaten'),
  field('Dezimalgrad',y.toFixed(6)+', '+x.toFixed(6),true),
  field('Grad, Minuten, Sekunden',dms(y,'N','S')+'\n'+dms(x,'E','W'),true),
  field('UTM · WGS 84',utm(y,x),true),
  ...(code?[regionalPortal(state)]:[]));

 set('parcelInfo','');
 el('parcelBox').hidden=!code;
 el('place').showModal();el('place').scrollTop=0;
 loadDetailAddress(y,x);
 queryData(true);
 if(code)queryData(false);
}

let boundary=null;
function showBoundary(start,from,to,meters,foot,kind='district'){
 el('place').close();
 if(el('tools').open)el('tools').close();
 map.stop();
 boundary={from,to,kind,center:map.getCenter(),zoom:map.getZoom(),layer:L.layerGroup().addTo(map)};
 set('boundaryBack',kind==='country'?'‹ Staaten':'‹ Bezirke');
 el('boundaryBar').hidden=false;
 document.body.classList.add('boundaryView');
 map.invalidateSize({animate:false});
 set('boundaryName',kind==='country'?'Staatsgrenze '+to:to.replace(/^Wien /,''));
 if(live)updateBoundary(point,true);
 else drawBoundary(start,meters,foot,true);
}
function drawBoundary(start,meters,foot,fit){
 const {layer}=boundary;
 layer.clearLayers();
 const pair=[start,foot],text='≈ '+(meters<10000?Math.round(meters).toLocaleString('de-AT')+' m':(meters/1000).toLocaleString('de-AT',{maximumFractionDigits:1})+' km');
 set('boundaryLength',text);
 const style={interactive:false,dashArray:'8 7',lineCap:'round'};
 L.polyline(pair,{...style,color:'white',weight:6}).addTo(layer);
 L.polyline(pair,{...style,color:'#bb390c',weight:3.5}).addTo(layer);
 L.marker(foot,{keyboard:false,interactive:false,zIndexOffset:2000,
  icon:L.divIcon({className:'measureDot boundaryEnd',iconSize:[12,12]})}).addTo(layer);
 // Average in projected space so the label sits on the rendered line.
 const a=map.project(start,19),b=map.project(foot,19);
 const mid=map.unproject(a.add(b).divideBy(2),19);
 const label=L.marker(mid,{keyboard:false,interactive:false,zIndexOffset:3000,
  icon:L.divIcon({className:'measureLabel boundaryLabel',iconSize:[0,0],html:'<span>'+text+'</span>'})}).addTo(layer);
 if(fit){
  const frame=el('map'),size=map.getSize();
  // Allow for rotation, the location pin and the controls on the right.
  const span=Math.max(60,Math.min(frame.clientWidth-128,frame.clientHeight-112));
  const zoom=Math.min(19,Math.floor(19+Math.log2(span/Math.max(1,a.distanceTo(b)))));
  map.setView(mid,zoom,{animate:false});
 }
 const separate=()=>label.getElement()?.classList.toggle('shortLine',map.latLngToLayerPoint(start).distanceTo(map.latLngToLayerPoint(foot))<130);
 if(boundary.separate)map.off('zoomend',boundary.separate);
 boundary.separate=separate;
 map.on('zoomend',separate);separate();
}
function updateBoundary(pos,fit=false){
 if(boundary.kind==='country'){
  const row=countryDistances(...pos).find(([id])=>id===boundary.to);
  if(row)drawBoundary(pos,row[1],row[2],fit);
  return;
 }
 const name=district(...pos);
 const row=borderDistances(...pos,name).find(([id])=>id===boundary.to);
 if(!row||name!==boundary.from){
  closeBoundary();notice('Bezirk gewechselt · Grenze neu auswählen');return;
 }
 drawBoundary(pos,row[1],row[2],fit);
}
function closeBoundary(){
 if(!boundary)return;
 const {layer,center,zoom,separate}=boundary;
 boundary=null;
 if(separate)map.off('zoomend',separate);
 layer.remove();el('boundaryBar').hidden=true;
 document.body.classList.remove('boundaryView');
 map.stop();map.invalidateSize({animate:false});
 map.setView(live&&follow?point:center,zoom,{animate:false});
}
