// Grundstücksbericht: parcel outline and area (BEV cadastre tiles), administration, terrain height
// and slope (laser-scan DTM), zoning (Vienna WFS, other states zoning.js), flood zones (BML INSPIRE WMS) and an aerial image.
const floodURL='https://inspire.lfrz.gv.at/000801/wms?';
let parcelJob=0, parcelReport=null;
const terrainHooks=new Map();
let terrainSeq=-1e6;
function terrainAt(lat,lon){
 return new Promise(resolve=>{
  const id=--terrainSeq,t=setTimeout(()=>done(),20000);
  const done=h=>{clearTimeout(t);terrainHooks.delete(id);resolve(Number.isFinite(h)?h:null)};
  terrainHooks.set(id,done);
  try{Native.terrain(id,0,lat,lon)}catch(e){done()}
 });
}
// Pieces of one parcel are split along vector tile borders; clip each piece to its tile and sum.
function clipToTile(ring,extent){
 let pts=ring.map(p=>[p.x,p.y]);
 const edges=[[0,(p)=>p[0]>=0],[0,(p)=>p[0]<=extent],[1,(p)=>p[1]>=0],[1,(p)=>p[1]<=extent]];
 const limits=[0,extent,0,extent];
 edges.forEach(([axis,keep],k)=>{
  const out=[];
  for(let i=0;i<pts.length;i++){
   const a=pts[i],b=pts[(i+1)%pts.length],ka=keep(a),kb=keep(b);
   if(ka)out.push(a);
   if(ka!==kb){const t=(limits[k]-a[axis])/(b[axis]-a[axis]);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}
  }
  pts=out;
 });
 return pts;
}
async function parcelShape(lat,lon){
 const z=16,cx=Math.floor((lon+180)/360*65536),cy=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*32768);
 const tiles=[];
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)tiles.push([cx+dx,cy+dy]);
 const loaded=await Promise.all(tiles.map(([x,y])=>download(bevURL+'tiles/kataster/16/'+x+'/'+y+'.pbf',true).then(d=>[x,y,d]).catch(()=>[x,y,null])));
 if(!loaded[4][2])throw Error('Kataster nicht erreichbar');
 const px=(lon+180)/360*65536,py=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*32768;
 const decoded=loaded.map(([x,y,d])=>[x,y,d?new Geo.VectorTile(new Geo.Pbf(bytes(d))).layers:null]);
 const centre=decoded[4][2];
 const props=key=>{
  const layer=centre[key];if(!layer)return {};
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),u=(px%1)*f.extent,v=(py%1)*f.extent;
   let hit=false;for(const ring of f.loadGeometry())if(inside(u,v,ring.map(p=>[p.x,p.y])))hit=!hit;
   if(hit)return f.properties;
  }
  return {};
 };
 const gst=props('gst'),kg=props('kg'),pg=props('pg');
 if(!gst.gnr)return {gst,kg,pg,pieces:[],area:null};
 const pieces=[];let area=0;
 const lat0=lat*Math.PI/180;
 for(const [x,y,layers] of decoded){
  const layer=layers?.gst;if(!layer)continue;
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),p=f.properties;
   if(p.gnr!==gst.gnr||String(p.kg)!==String(gst.kg))continue;
   for(const ring of f.loadGeometry()){
    const ll=q=>map.unproject([(x+q[0]/layer.extent)*256,(y+q[1]/layer.extent)*256],16);
    const clipped=clipToTile(ring,layer.extent).map(ll);
    if(clipped.length<3)continue;
    // Signed area in metres (local equirectangular), holes come out negative.
    let s=0;
    for(let k=0;k<clipped.length;k++){
     const a=clipped[k],b=clipped[(k+1)%clipped.length];
     s+=(a.lng*Math.cos(lat0)*111320)*(b.lat*110574)-(b.lng*Math.cos(lat0)*111320)*(a.lat*110574);
    }
    area+=s/2;
    // Outline without the synthetic tile-border edges.
    const paths=[];let path=[];
    for(let j=1;j<ring.length;j++){
     const a=ring[j-1],b=ring[j];
     if(['x','y'].some(k=>a[k]===b[k]&&(a[k]<=0||a[k]>=layer.extent))){path=[];continue}
     if(!path.length){path=[ll([a.x,a.y])];paths.push(path)}
     path.push(ll([b.x,b.y]));
    }
    pieces.push(...paths);
   }
  }
 }
 return {gst,kg,pg,pieces,area:Math.abs(area)};
}
async function zoningAt(lat,lon){
 if(!(lat>48.11&&lat<48.33&&lon>16.18&&lon<16.59))return null;
 const d=.0004,data=await jsonAt(zoneURL+[lon-d,lat-d,lon+d,lat+d].join(',')+',EPSG:4326');
 for(const f of data.features){
  for(const poly of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){
   let hit=false;for(const r of poly)if(inside(lon,lat,r))hit=!hit;
   if(hit)return [f.properties.WIDMUNGSKLASSE_TXT,f.properties.WIDMUNG].filter(Boolean).join(' · ')||'Gewidmet';
  }
 }
 return 'Keine Widmung gefunden';
}
let floodLayers=null;
async function floodLayerList(){
 if(floodLayers)return floodLayers;
 const xml=Geo.utf8(bytes(await download(floodURL+'service=WMS&version=1.3.0&request=GetCapabilities',true)));
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 const out=[];
 for(const layer of doc.getElementsByTagName('Layer')){
  const name=[...layer.children].find(c=>c.localName==='Name')?.textContent,title=[...layer.children].find(c=>c.localName==='Title')?.textContent||name;
  if(name)out.push({name,title});
 }
 // Flood areas HQ30/100/300 and the torrent and avalanche service's red and yellow hazard zones are rows.
 // The other layers only tell whether anything was computed or planned around the point: the
 // official flood areas exist only along stretches with significant flood risk (APSFR), hazard zone
 // plans only where a municipality's plan is digital.
 const wanted=[[/^Hochwasserueberflutungsflaechen HQ30$/,'Hochwasser HQ30 (häufig)','hq'],[/^Hochwasserueberflutungsflaechen HQ100$/,'Hochwasser HQ100','hq'],
  [/^Hochwasserueberflutungsflaechen HQ300$/,'Hochwasser HQ300 (selten)','hq'],[/^Rote Gefahrenzonen/,'Rote Gefahrenzone (WLV/BWV)','gz'],[/^Gelbe Gefahrenzonen/,'Gelbe Gefahrenzone (WLV/BWV)','gz'],
  [/^APSFR$/,null,'hq'],[/^Restrisikozonen/,null,'gz'],[/^Funktionsbereiche/,null,'gz']];
 floodLayers=wanted.map(([re,title,group])=>{const l=out.find(o=>re.test(o.name));return l&&{name:l.name,title,group}}).filter(Boolean);
 return floodLayers;
}
function decodeImage(data){
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src='data:image/png;base64,'+data});
}
// One transparent map per flood layer; the pixel at the parcel point says inside/outside.
// The service draws nothing closer than about 1:25 000, so the map is requested at ~9 m per pixel
// around the report image and the matching part is scaled onto it.
async function floodAt(lat,lon,box){
 const layers=await floodLayerList();
 if(!layers.length)return {rows:[],images:[]};
 const [s0,w0,n0,e0]=box,cLat=(s0+n0)/2,cLon=(w0+e0)/2,res=8e-5;
 const hLat=Math.max(.008,(n0-s0)/2),hLon=Math.max(.012,(e0-w0)/2);
 const s=cLat-hLat,n=cLat+hLat,w=cLon-hLon,e=cLon+hLon;
 const W=Math.min(1024,Math.round(2*hLon/(res*1.5))),H=Math.min(1024,Math.round(2*hLat/res));
 const mx=(e-w)/W*111320*Math.cos(lat*Math.PI/180),my=(n-s)/H*110574;
 // Radius that is fully inside the requested map, for the "nothing around" statement.
 const reach=Math.min(Math.min(lon-w,e-lon)*111320*Math.cos(lat*Math.PI/180),Math.min(lat-s,n-lat)*110574);
 const results=await Promise.all(layers.map(async l=>{
  try{
   const url=floodURL+'service=WMS&version=1.3.0&request=GetMap&format=image/png&transparent=true&styles=&crs=EPSG:4326&width='+W+'&height='+H+
    '&layers='+encodeURIComponent(l.name)+'&bbox='+[s,w,n,e].join(',');
   const img=await decodeImage(await download(url));
   const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,W,H);
   const px=(la,lo)=>[(lo-w)/(e-w)*W,(n-la)/(n-s)*H];
   const [x,y]=px(lat,lon).map(Math.floor);
   const data=ctx.getImageData(0,0,W,H).data;
   let hit=false,near=Infinity;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=Math.max(0,Math.min(W-1,x+dx)),yy=Math.max(0,Math.min(H-1,y+dy));if(data[(yy*W+xx)*4+3]>40)hit=true}
   // Distance to the nearest drawn pixel of this layer within the reach circle.
   if(!hit)for(let j=0;j<H;j++)for(let i=0;i<W;i++)if(data[(j*W+i)*4+3]>40){const d=Math.hypot((i-x)*mx,(j-y)*my);if(d<near)near=d}
   const [sx,sy]=px(n0,w0),[ex,ey]=px(s0,e0);
   return {title:l.title,group:l.group,hit,near:near<=reach?near:null,any:near<Infinity||hit,img:l.title?{img:c,sx,sy,sw:ex-sx,sh:ey-sy}:null};
  }catch(e){return {title:l.title,group:l.group,hit:null,near:null,any:false,img:null}}
 }));
 // A group counts as covered when any of its layers draws something around the point.
 const covered={};for(const r of results)if(r.any)covered[r.group]=true;
 const rows=results.filter(r=>r.title).map(r=>({title:r.title,hit:r.hit,near:r.near,group:r.group,covered:!!covered[r.group],reach:Math.round(reach/100)*100}));
 return {rows,images:results.map(r=>r.img).filter(Boolean)};
}
// Text for one flood row: inside, outside a computed area (with the distance to it), or nothing
// official around the point at all, which is not the same as safe.
function floodText(f){
 if(f.hit===null||f.hit===undefined)return 'nicht abrufbar';
 if(f.hit)return f.group==='gz'?'Ja, Punkt liegt in der Zone':'Ja, Punkt liegt in der Fläche';
 if(!f.covered)return f.group==='gz'?'Kein digitaler Gefahrenzonenplan im Umkreis von '+f.reach+' m':'Nicht untersucht · keine amtliche Berechnung im Umkreis von '+f.reach+' m';
 return f.near!=null?'Nein · nächste '+(f.group==='gz'?'Zone ':'Fläche ')+(f.near<1000?Math.max(10,Math.round(f.near/10)*10)+' m':(f.near/1000).toFixed(1).replace('.',',')+' km')+' entfernt'
  :'Nein · '+(f.group==='gz'?'Plan vorhanden':'berechnet')+', keine '+(f.group==='gz'?'Zone':'Fläche')+' im Umkreis von '+f.reach+' m';
}
async function slopeAt(lat,lon){
 const d=15,dLat=d/110574,dLon=d/(111320*Math.cos(lat*Math.PI/180));
 const [c,nn,ss,ee,ww]=await Promise.all([[lat,lon],[lat+dLat,lon],[lat-dLat,lon],[lat,lon+dLon],[lat,lon-dLon]].map(p=>terrainAt(...p)));
 if(c===null)return null;
 if([nn,ss,ee,ww].some(v=>v===null))return {height:c};
 const gx=(ee-ww)/(2*d),gy=(nn-ss)/(2*d),slope=Math.atan(Math.hypot(gx,gy))*180/Math.PI;
 const aspect=(Math.atan2(-gx,-gy)*180/Math.PI+360)%360;
 const dir=['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten'][Math.round(aspect/45)%8];
 return {height:c,slope,dir,percent:Math.tan(slope*Math.PI/180)*100};
}
// Aerial image (basemap.at orthophoto) with parcel outline and flood overlay, north up.
async function parcelImage(lat,lon,pieces){
 const w=1024,h=480,c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');ctx.fillStyle='#e3eeec';ctx.fillRect(0,0,w,h);
 const pts=pieces.flat().concat([L.latLng(lat,lon)]);
 const coords=pts.map(p=>map.project(p,19)),bounds=L.bounds(coords),size=bounds.getSize();
 const min=map.project([lat,lon],19);const span=Math.max(size.x,size.y*w/h,300);
 const scale=Math.min((w-140)/Math.max(size.x,1),(h-110)/Math.max(size.y,1),w/span);
 const zoom=Math.max(0,Math.min(19,Math.ceil(19+Math.log2(scale))));
 const origin=bounds.getCenter().subtract(L.point(w/2,h/2).divideBy(scale));
 const k=2**(19-zoom),tile=256*k*scale,offset=origin.divideBy(256*k);
 const images=[];
 for(let i=Math.floor(offset.x);i<offset.x+w/tile;i++)for(let j=Math.floor(offset.y);j<offset.y+h/tile;j++)
  images.push(new Promise(resolve=>{
   const img=new Image();img.crossOrigin='anonymous';
   img.onload=()=>resolve([img,(i-offset.x)*tile,(j-offset.y)*tile]);img.onerror=()=>resolve(null);
   img.src='https://maps.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/'+zoom+'/'+j+'/'+i+'.jpeg';
  }));
 const tiles=await Promise.race([Promise.all(images),new Promise(r=>setTimeout(()=>r([]),9000))]);
 const photo=tiles.length>0&&tiles.every(Boolean);
 if(photo)for(const [img,x,y] of tiles)ctx.drawImage(img,x,y,tile+1,tile+1);
 const toLL=(x,y)=>map.unproject(origin.add(L.point(x,y).divideBy(scale)),19);
 const nw=toLL(0,0),se=toLL(w,h);
 const box=[se.lat,nw.lng,nw.lat,se.lng];
 const draw=(path,color,width)=>{ctx.beginPath();path.forEach((p,i)=>{const q=map.project(p,19).subtract(origin).multiplyBy(scale);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)});ctx.lineJoin='round';ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()};
 return {canvas:c,ctx,box,photo,finish(flood){
  for(const f of flood){ctx.globalAlpha=.55;ctx.drawImage(f.img,f.sx,f.sy,f.sw,f.sh,0,0,w,h);ctx.globalAlpha=1}
  for(const p of pieces){draw(p,'white',8);draw(p,'#e4572e',4)}
  const q=map.project([lat,lon],19).subtract(origin).multiplyBy(scale);
  ctx.beginPath();ctx.arc(q.x,q.y,9,0,Math.PI*2);ctx.fillStyle='#073f38';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke();
 }};
}
// Postal address of the point: reuse the main screen's or the details' lookup, otherwise ask again.
async function parcelAddress(lat,lon){
 const same=j=>j&&j.y===lat&&j.x===lon;
 let job=[mapAddress,detailAddress].find(j=>same(j)&&j.lines?.length);
 if(!job){
  job=[mapAddress,detailAddress].find(j=>same(j)&&j.lines===null);
  if(!job){requestAddress(lat,lon,--detailId);job=detailAddress}
  for(let i=0;i<60&&job.lines===null;i++)await new Promise(r=>setTimeout(r,250));
 }
 return job.lines?.length?job.lines.join(', '):null;
}
// Average building-land price (Statistik Austria) for the municipality and district, times the parcel area.
function landPriceRows(r){
 if(typeof landPrices!=='object')return [];
 const gkz=mergedTowns[r.gkz]||r.gkz,town=landPrices.g[gkz],district=landPrices.b[r.bkz];
 const eur=v=>unit(v,' €/m²',0),out=[],year=landPrices.year;
 if(town)out.push(['Baugrundpreis Ø Gemeinde '+year,eur(town)+' · '+r.town]);
 if(district)out.push(['Baugrundpreis Ø Bezirk '+year,eur(district[1])]);
 const base=town||district?.[1];
 if(!base)out.push(['Baugrundpreis',String(r.bkz).startsWith('9')?'Für die inneren Wiener Bezirke veröffentlicht Statistik Austria keinen Wert (kaum unbebaute Grundstücke)':'Keine Daten für diesen Bezirk']);
 else if(r.area>20000)out.push(['Grober Grundwert','Nicht berechnet: über 2 ha, meist kein Bauland']);
 else if(r.area){
  const v=base*r.area,step=10**Math.max(2,Math.floor(Math.log10(v))-1);
  out.push(['Grober Grundwert als Bauland','ca. '+unit(Math.round(v/step)*step,' €',0)+' · Durchschnitt × Fläche, keine Bewertung']);
 }
 return out;
}
function parcelRows(r){
 const rows=[];
 const add=(k,v)=>{if(v!==undefined&&v!==null&&v!=='')rows.push([k,String(v)])};
 add('Adresse',r.address);
 add('Katastralgemeinde',r.kg?(r.kg+(r.kgNr?' ('+r.kgNr+')':'')):null);
 add('Grundstücksnummer',r.gnr);
 add('Fläche aus Katastergrenze',r.area?'≈ '+unit(r.area,' m²',0):r.loading?'wird berechnet …':'–');
 add('Gemeinde',r.town);add('Bezirk',r.district);add('Bundesland',r.state);add('Gerichtsbezirk',r.court);
 add('Flächenwidmung',r.zoning?r.zoning+(r.zoningSource?' · Quelle: '+r.zoningSource:''):r.loading?'wird geladen …':'Nicht abrufbar · Landesportal oder Gemeinde');
 if(r.flood)for(const f of r.flood)add(f.title,floodText(f));
 else add('Hochwasser',r.loading?'wird geladen …':'Daten nicht abrufbar');
 for(const [k,v] of landPriceRows(r))add(k,v);
 add('Geländehöhe',r.terrain?.height!=null?unit(r.terrain.height,' m ü. A.',1):r.loading?'wird geladen …':'–');
 if(r.terrain?.slope!=null)add('Hangneigung',unit(r.terrain.slope,'°',1)+' · '+unit(r.terrain.percent,' %',0)+' · fällt nach '+r.terrain.dir);
 add('Koordinaten',r.lat.toFixed(6)+', '+r.lon.toFixed(6));
 return rows;
}
function showParcel(r){
 const list=el('parcelRows');list.textContent='';
 for(const [k,v] of parcelRows(r))list.append(field(k,v));
 if(r.image){const img=el('parcelPhoto');img.src=r.image.canvas.toDataURL('image/jpeg',.85);img.hidden=false}
 el('parcelPdf').disabled=!!r.loading;
}
async function parcelReportOpen(){
 if(!point)return;
 const [lat,lon]=point,job=++parcelJob;
 const name=district(lat,lon);
 if(name==='–'){notice('Grundstücksbericht nur in Österreich.');return}
 const [id,city]=town(lat,lon);bordersAT();
 const court=courts.find(([n,r,b])=>b.contains([lat,lon])&&r.reduce((h,line)=>h!==inside(lon,lat,line),false));
 const r=parcelReport={lat,lon,loading:true,town:city,gkz:id,bkz:(districtCodes[name]||[])[0],district:name.replace(/^Wien /,'Wien · '),state:stateByDistrict[name],court:court?.[0],
  address:null};
 el('parcelPhoto').hidden=true;
 if(el('place').open)el('place').close();
 el('parcelView').showModal();el('parcelView').scrollTop=0;
 showParcel(r);
 const safe=p=>p.catch(()=>null);
 parcelAddress(lat,lon).then(a=>{if(job!==parcelJob||!a)return;r.address=a;showParcel(r)});
 const shape=await safe(parcelShape(lat,lon));
 if(job!==parcelJob)return;
 if(shape){if(shape.kg.gkz)r.gkz=String(shape.kg.gkz);r.kg=shape.kg.kg;r.kgNr=shape.kg.kg_nr||shape.gst.kg;r.gnr=shape.gst.gnr;r.area=shape.area;if(!r.town||r.town==='–')r.town=shape.pg.pg}
 showParcel(r);
 const image=await parcelImage(lat,lon,shape?.pieces||[]);
 const vienna=r.state==='Wien';
 const [zoning,flood,terrain]=await Promise.all([vienna?safe(zoningAt(lat,lon)):zoningLand(r.state,lat,lon).catch(()=>false),safe(floodAt(lat,lon,image.box)),safe(slopeAt(lat,lon))]);
 if(job!==parcelJob)return;
 image.finish(flood?.images||[]);
 const service=zoningServices[r.state];
 r.zoningSource=vienna?'Stadt Wien':service?.source||'';
 r.zoning=vienna?zoning??null:zoning===false?'Dienst des Landes gerade nicht erreichbar':zoning?.text??null;
 Object.assign(r,{flood:flood?.rows?.length?flood.rows:null,terrain,image,loading:false});
 showParcel(r);
}
function parcelPDF(){
 const r=parcelReport;if(!r||r.loading)return;
 const rows=parcelRows(r).map(([k,v])=>[k,v,'']);
 plansPDF([{kind:'Grundstücksbericht',title:r.gnr?'Grundstück '+r.gnr+(r.kg?' · KG '+r.kg:''):'Standort '+r.lat.toFixed(5)+', '+r.lon.toFixed(5),
  lines:[r.address,r.town+' · '+r.state,r.area?'Fläche aus der Katastergrenze ≈ '+unit(r.area,' m²',0)+' (nicht die Grundbuchsfläche)':'Kein Grundstück am Punkt gefunden'].filter(Boolean),
  image:atob(r.image.canvas.toDataURL('image/jpeg',.9).split(',')[1]),
  caption:(r.image.photo?'Luftbild © basemap.at':'Ohne Luftbild')+' · Kataster © BEV · Hochwasser © BML, blau · Norden oben',
  head:['Angabe','Wert',''],rows,dense:true,
  footer:'Zur Orientierung, keine amtliche Auskunft · Widmung und Gefahrenzonen bei Gemeinde und Land prüfen · Preise © Statistik Austria'}]);
}
