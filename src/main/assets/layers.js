const atlasOptions=[
 ['nation','Staatsgrenze',5],['commune','Gemeindegrenzen',10],['kg','Katastralgemeinden · Name & Nr.',16],
 ['gst','Grundstücksgrenzen',16],['gnr','Grundstücksnummern',18],['hnr','Hausnummern · auch auf Luftbildern',18],
 ['dem','Höhenlinien',11],['building','Gebäudehöhen',17],['zone','Flächenwidmung · Wien',16],['plan','Bebauungsplan · Wien',14]
];
let activeAtlas=new Set(),drawTimer,drawId=0,atlasLayer,planLayer,atlasCanvas;
function atlasLabel(group,ll,value,color='#143c35',size=11){
 const span=document.createElement('span');span.textContent=value;span.style.color=color;span.style.fontSize=size+'px';
 L.marker(ll,{interactive:false,keyboard:false,icon:L.divIcon({className:'mapNote',html:span,iconSize:[0,0]})}).addTo(group);
}
function atlasLine(group,pts,color,weight,dashArray){
 L.polyline(pts,{color,weight,dashArray,opacity:.88,interactive:false,renderer:atlasCanvas}).addTo(group);
}
function scheduleLayers(){
 clearTimeout(drawTimer);drawId++;
 if(activeAtlas.size||atlasLayer)drawTimer=setTimeout(renderAtlas,320);
}
function renderAtlas(){
 const id=drawId,z=Math.round(map.getZoom()),b=map.getBounds(),center=map.getCenter(),group=L.layerGroup();
 const enabled=k=>activeAtlas.has(k)&&z>=atlasOptions.find(o=>o[0]===k)[2];
 const vienna=b.intersects([[48.11,16.18],[48.33,16.59]]);
 if(!enabled('plan')||!vienna)planLayer.remove();else planLayer.addTo(map);
 if(!activeAtlas.size){atlasLayer?.remove();atlasLayer=null;return}

 const tasks=[];
 if(enabled('nation')){
  bordersAT();
  for(const [,r] of countries)atlasLine(group,r.map(([x,y])=>[y,x]),'#a22e63',3.3,'10 4');
 }
 if(enabled('commune')){
  town(center.lat,center.lng);
  for(const [,name,poly,x,y,u,v] of municipalities){
   if(!b.intersects([[y/1e5,x/1e5],[v/1e5,u/1e5]]))continue;
   for(const r of poly)atlasLine(group,townRing(r).map(([x,y])=>[y,x]),'#285698',1.7,'5 3');
  }
 }
 const at=b.intersects([[46.34,9.52],[49.03,17.17]]);
 if(at&&(enabled('kg')||enabled('gst')||enabled('gnr')||enabled('hnr'))){
  const labels=new Set();
  for(const [x,y] of visibleTiles(b,16)){
   if(enabled('hnr'))tasks.push(cadastre('symbole',x,y,group,b,enabled,labels));
   if(enabled('gst')||enabled('gnr')||enabled('kg'))tasks.push(cadastre('kataster',x,y,group,b,enabled,labels));
  }
 }
 if(enabled('dem')){
  const level=Math.min(z,14);
  for(const [x,y] of visibleTiles(b,level))tasks.push(contourTile(x,y,level,z,group));
 }
 if(enabled('zone')&&vienna)tasks.push(zoning(b,group));
 if(enabled('building')&&at)tasks.push(buildings(b,group));
 if(atlasLayer&&atlasLayer.signature!==Array.from(activeAtlas).join('/')+z){atlasLayer.remove();atlasLayer=null}
 group.signature=Array.from(activeAtlas).join('/')+z;
 function commit(){
  if(id!==drawId)return;
  atlasLayer?.remove();atlasLayer=group.addTo(map);
 }
 if(!tasks.length)return commit();
 Promise.allSettled(tasks).then(results=>{
  commit();
  if(id===drawId&&results.some(r=>r.status==='rejected'))notice('Einzelne Kartendaten fehlen. Unter Info → Dienste prüfen.');
 });
}
function visibleTiles(b,z){
 const nw=map.project(b.getNorthWest(),z).divideBy(256).floor(),se=map.project(b.getSouthEast(),z).divideBy(256).floor(),tiles=[];
 for(let y=nw.y;y<=se.y;y++)for(let x=nw.x;x<=se.x;x++)tiles.push([x,y]);
 return tiles.sort((a,b)=>Math.hypot(2*a[0]-nw.x-se.x,2*a[1]-nw.y-se.y)-Math.hypot(2*b[0]-nw.x-se.x,2*b[1]-nw.y-se.y)).slice(0,30);
}
async function cadastre(type,x,y,group,b,enabled,seen){
 const id=drawId;
 const data=await download(bevURL+'tiles/'+type+'/16/'+x+'/'+y+'.pbf',true);
 if(id!==drawId)return;
 const layers=new Geo.VectorTile(new Geo.Pbf(bytes(data))).layers;
 for(const k of ['gst','kg','gnr','hnr']){
  const layer=layers[k];if(!enabled(k)||!layer)continue;
  const ll=p=>map.unproject([(x+p.x/layer.extent)*256,(y+p.y/layer.extent)*256],16);
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),props=f.properties;
   if(k==='gst'||k==='kg'){
    for(const ring of f.loadGeometry()){
     const pts=ring.map(ll);
     if(!b.intersects(L.latLngBounds(pts)))continue;
     // Exclude synthetic edges created by clipping a polygon to a vector tile.
     const paths=[];let path=[];
     for(let j=1;j<ring.length;j++){
      const p=ring[j-1],q=ring[j];
      if(['x','y'].some(a=>p[a]===q[a]&&(p[a]<=0||p[a]>=layer.extent))){path=[];continue}
      if(!path.length){path=[pts[j-1]];paths.push(path)}
      path.push(pts[j]);
     }
     if(paths.length)atlasLine(group,paths,k==='kg'?'#9c3994':'#e45324',k==='kg'?2.6:1);
     if(k==='kg'&&!seen.has(props.kg_nr)){
      const rect=L.latLngBounds(pts),mid=L.latLngBounds([Math.max(rect.getSouth(),b.getSouth()),Math.max(rect.getWest(),b.getWest())],[Math.min(rect.getNorth(),b.getNorth()),Math.min(rect.getEast(),b.getEast())]).getCenter();
      if(inside(mid.lng,mid.lat,pts.map(p=>[p.lng,p.lat]))){
       seen.add(props.kg_nr);atlasLabel(group,mid,props.kg+' · '+props.kg_nr,'#763378',12);
      }
     }
    }
   }else{
    const p=f.loadGeometry()[0][0],pos=ll(p);
    if(p.x<0||p.y<0||p.x>=layer.extent||p.y>=layer.extent||!b.contains(pos))continue;
    atlasLabel(group,pos,props[k],k==='gnr'?'#99310c':'#173e69',k==='gnr'?10:12);
   }
  }
 }
}
async function zoning(b,group){
 const data=await jsonAt(zoneURL+b.toBBoxString()+',EPSG:4326');
 L.geoJSON(data,{renderer:atlasCanvas,interactive:false,style:f=>{
  const label=f.properties.WIDMUNGSKLASSE_TXT||'';
  const color=/Verkehr|Straße|Bahn/i.test(label)?'#596578':/Grün|Wald|Park|Garten|Landwirt|Erholung|Sport|Schutzgebiet/i.test(label)?'#128445':/Baugebiet|Wohngebiet|Industrie|Betrieb/i.test(label)?'#cd5531':'#997cb9';
  return {color,weight:1,fillOpacity:.32};
 }}).addTo(group);
 for(const f of data.features){
  const p=f.properties;
  for(const poly of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){
   const mid=L.polygon(L.GeoJSON.coordsToLatLngs(poly,1)).getBounds().getCenter();
   if(b.contains(mid)&&p.WIDMUNG)atlasLabel(group,mid,p.WIDMUNG,'#53364a',10);
  }
 }
}
async function buildings(b,group){
 const query='[out:json][timeout:16];way["building"]["height"]('+[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].join(',')+');out geom 500;';
 const data=await jsonAt(osmURL+encodeURIComponent(query));
 if(data.remark)throw Error();
 for(const w of data.elements){
  const h=parseFloat(w.tags.height);
  if(!w.geometry||!(h>0)||!/^\d+(\.\d+)?\s*m?$/.test(w.tags.height))continue;
  const poly=L.polygon(w.geometry.map(p=>[p.lat,p.lon]),{renderer:atlasCanvas,interactive:false,color:'#194a78',weight:1,fillOpacity:.55,fillColor:h>40?'#7b2c92':h>20?'#3764b1':'#3aa4aa'}).addTo(group);
  const mid=poly.getBounds().getCenter();if(b.contains(mid)&&inside(mid.lng,mid.lat,w.geometry.map(p=>[p.lon,p.lat])))atlasLabel(group,mid,h+' m');
 }
}
async function contourTile(x,y,level,z,group){
 const id=drawId;
 const data=await download(demURL+level+'/'+x+'/'+y+'.png',true);
 if(id!==drawId)return;
 const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
 const pixels=ctx.getImageData(0,0,256,256).data,values=new Float32Array(65536);
 for(let i=0;i<values.length;i++)values[i]=pixels[i*4]*256+pixels[i*4+1]+pixels[i*4+2]/256-32768;
 const step=z<13?100:z<15?25:10,labels=new Set(),paths=[[],[]];
 const ll=(a,b)=>map.unproject([256*x+a+.5,256*y+b+.5],level);
 const corners=[[0,0],[1,0],[1,1],[0,1]];
 const bounds=map.getBounds(),nw=map.project(bounds.getNorthWest(),level).floor(),se=map.project(bounds.getSouthEast(),level).ceil();
 const right=Math.min(255,se.x-256*x),bottom=Math.min(255,se.y-256*y);
 for(let j=Math.max(0,nw.y-256*y);j<bottom;j++)for(let i=Math.max(0,nw.x-256*x);i<right;i++){
  const n=j*256+i,h=[values[n],values[n+1],values[n+257],values[n+256]];
  const lo=Math.min(...h),hi=Math.max(...h);
  if(lo< -500||hi>9000)continue;
  for(let m=Math.ceil(lo/step)*step;m<hi;m+=step){
   let prev;
   for(let k=0;k<4;k++){
    const l=(k+1)%4;
    if((h[k]>m)===(h[l]>m))continue;
    const t=(m-h[k])/(h[l]-h[k]),[a,b]=corners[k],[c,d]=corners[l];
    const p=ll(i+a+t*(c-a),j+b+t*(d-b));
    if(prev){
     paths[+(m%(5*step)===0)].push([prev,p]);
     const cell=(i>>6)+','+(j>>6);
     if(!labels.has(cell)&&i%64>19&&i%64<46&&j%64>20&&j%64<46){
      atlasLabel(group,p,m+' m','#774928',10);labels.add(cell);
     }
     prev=null;
    }else prev=p;
   }
  }
 }
 paths.forEach((p,i)=>{if(p.length)atlasLine(group,p,'#905627',i?1.6:.8)});
}
function profileUrl(a,b,n){
 return terrainURL+'profilservice&beschriftung=MyLocation&CRS=4326&ueberhoehung=1&hintergrund=bmapgrau&stuetzpunktanzahl='+n+'&output=JSONDownload&startkoordinate='+a.lng+','+a.lat+'&zielkoordinate='+b.lng+','+b.lat;
}
async function terrainProfile(){
 const [a,b]=taps;if(!a||!b)return;
 atlasOpen('profileAT');
 const chart=el('graphAT'),info=el('graphInfo');chart.hidden=true;info.textContent='Geländeprofil wird geladen …';
 try{
  const result=await jsonAt(profileUrl(a,b,Math.max(2,Math.min(160,Math.round(a.distanceTo(b))))));
  if(taps[0]!==a||taps[1]!==b)return;
  const rows=result.stuetzpunkte,hs=rows.map(p=>p.hoeheDTM),dist=rows[rows.length-1]['horizontale distanz'];
  if(!(dist>0)||hs.some(h=>!Number.isFinite(h)||h<0||h>3900))throw Error();
  const min=Math.min(...hs),max=Math.max(...hs),ctx=chart.getContext('2d');
  ctx.clearRect(0,0,720,360);ctx.strokeStyle='#057566';ctx.lineWidth=4;ctx.beginPath();
  rows.forEach((p,i)=>ctx.lineTo(26+p['horizontale distanz']/dist*668,290-225*(hs[i]-min)/Math.max(.1,max-min)));
  ctx.stroke();ctx.lineTo(694,292);ctx.lineTo(26,292);ctx.fillStyle='#12967b30';ctx.fill();
  ctx.fillStyle='#123e39';ctx.font='25px sans-serif';ctx.fillText('A',20,335);ctx.fillText('B',680,335);
  ctx.fillText('Maximum '+max.toFixed(1)+' m',23,38);ctx.fillText('Minimum '+min.toFixed(1)+' m',420,38);
  chart.hidden=false;info.textContent=Math.round(dist)+' m · '+rows.length+' Messpunkte · Höhe über Adria\n'+result.datengrundlage+' · vertikal überhöht';
 }catch(e){info.textContent='Kein vollständiges Geländeprofil verfügbar.'}
}
function atlasAt(y,x){
 if(measuring||live||district(y,x)==='–')return;
 const meta=document.createElement('div'),pos=[y,x];
 if(activeAtlas.has('building')){
  const h=document.createElement('div');h.textContent='Laserscan …';meta.append(h);
  jsonAt(terrainURL+'hoehenservice&Koordinate='+x+','+y+'&CRS=4326').then(d=>{
   if(!Number.isFinite(d.deltaH))throw Error();
   h.textContent='Oberfläche ca. '+d.deltaH.toFixed(1)+' m über Gelände · '+d.flugjahr+' (auch Vegetation)';
  }).catch(()=>h.textContent='Keine Laserscan-Höhe');
 }
 if((activeAtlas.has('zone')||activeAtlas.has('plan'))&&district(y,x).startsWith('Wien ')){
  const w=document.createElement('div');w.textContent='Widmung …';meta.append(w);
  jsonAt(zoneURL+[x-.00001,y-.00001,x+.00001,y+.00001].join(',')+',EPSG:4326').then(d=>{
   const hits=d.features.filter(f=>(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).some(poly=>poly.reduce((v,r)=>v!==inside(x,y,r),false)));
   w.textContent=hits.map(f=>f.properties.WIDMUNG_TXT||f.properties.WIDMUNGSKLASSE_TXT).join(' · ')||'Kein Widmungseintrag';
  }).catch(()=>w.textContent='Widmung nicht verfügbar');
 }
 if(meta.children.length)L.popup({autoPan:false,offset:[0,-43]}).setLatLng(pos).setContent(meta).openOn(map);
}
function initAtlas(){
 atlasCanvas=L.canvas({padding:.15});
 planLayer=L.tileLayer(planURL+'{z}/{y}/{x}.jpeg',{bounds:[[48.11,16.18],[48.33,16.59]],minZoom:14,maxNativeZoom:19,maxZoom:22,opacity:.84,zIndex:4,attribution:'Stadt Wien · data.wien.gv.at'});
 for(const [key,name,z] of atlasOptions){
  const label=document.createElement('label'),check=document.createElement('input');
  check.type='checkbox';check.id='layer_'+key;
  check.onchange=()=>{
   if(check.checked)activeAtlas.add(key);else activeAtlas.delete(key);
   set('atlasLabel','Kartenebenen'+(activeAtlas.size?' · '+activeAtlas.size:''));
   scheduleLayers();
  };
  const threshold=document.createElement('small');threshold.textContent='Z'+z;
  label.append(name,threshold,check);el('layerRows').append(label);
 }
 for(const [key,name] of Object.entries(amenities)){
  const row=document.createElement('div');row.className='poiRow';
  choice(row,name,()=>findPoi(key));row.lastChild.dataset.key=key;row.lastChild.className='poiList';
  choice(row,'Alle auf Karte',()=>findPoi(key,true));row.lastChild.className='poiMap';row.lastChild.setAttribute('aria-label','Alle '+name+' im Umkreis auf der Karte zeigen');
  el('poiKeys').append(row);
 }
 el('poiRadius').value=storedNumber('poiRadius',2000);radiusChanged(false);
 el('poiRadius').oninput=()=>radiusChanged(false);el('poiRadius').onchange=()=>radiusChanged(true);
 el('addressAT').onsubmit=addressSearch;
 map.on('moveend',scheduleLayers);
 map.on('click',e=>{if(!boundary)atlasAt(e.latlng.lat,e.latlng.lng)});
}
