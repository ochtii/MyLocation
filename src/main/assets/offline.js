// Offline maps: pick an area on a zoomed-out map, download basemap.at tiles (OfflineMaps.java) and the
// POIs of the area. Saved areas are green in the picker, carry their download date as a watermark on
// the map and are used by "In der Nähe" when Overpass can't be reached.
const offlineAT=L.latLngBounds([46.35,9.45],[49.05,17.2]);
const offlineLayers={map:['geolandbasemap/normal'],photo:['bmaporthofoto30cm/normal','bmapoverlay/normal']};
const offlineKB={'geolandbasemap/normal':14,'bmaporthofoto30cm/normal':38,'bmapoverlay/normal':5};
let offlineRegions=[],offlineBytes=0,offlineBusy=false,offlinePick=null,offlineShown=null,offlineMarks=null,offlineConfirm=null;
const offlineDate=t=>new Date(t).toLocaleDateString('de-AT',{day:'2-digit',month:'2-digit',year:'numeric'});
const offlineMB=b=>b>=1e9?(b/1e9).toLocaleString('de-AT',{maximumFractionDigits:2})+' GB':(b/1e6).toLocaleString('de-AT',{maximumFractionDigits:b<1e7?1:0})+' MB';
const offlineBounds=r=>L.latLngBounds([r.bbox[0],r.bbox[1]],[r.bbox[2],r.bbox[3]]);
function offlineTiles(b,minZ,maxZ){
 const tx=(lon,z)=>Math.floor((lon+180)/360*2**z),ty=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z)};
 let n=0;
 for(let z=minZ;z<=maxZ;z++)n+=(tx(b.getEast(),z)-tx(b.getWest(),z)+1)*(ty(b.getSouth(),z)-ty(b.getNorth(),z)+1);
 return n;
}
function offlineReload(){if(window.Offline)Offline.state();else offlineState({regions:[],bytes:0})}
function offlineState(s){
 if(!s)return;
 offlineRegions=s.regions||[];offlineBytes=s.bytes||0;offlineBusy=!!s.busy;
 offlineMarks?.redraw();
 if(offlinePick)offlineGreen();
 if(el('offlineView').open)offlineRender();
}
function openOffline(){
 el('tools').close();
 offlineRender();el('offlineView').showModal();
 offlineReload();
}
function offlineRender(){
 set('offlineTotal',offlineRegions.length?offlineMB(offlineBytes)+' belegt · '+offlineRegions.length+(offlineRegions.length===1?' Bereich':' Bereiche'):'Noch keine Offline-Karten gespeichert.');
 el('offlineNew').disabled=offlineBusy;
 const list=el('offlineList');list.textContent='';
 for(const r of offlineRegions.slice().reverse()){
  const row=document.createElement('div');row.className='offlineRow';
  const text=document.createElement('div'),name=document.createElement('strong'),info=document.createElement('small');
  name.textContent=r.name;
  info.textContent='Gespeichert '+offlineDate(r.date)+' · bis Zoom '+r.maxZ+' · '+(r.layers.some(l=>l.startsWith('bmaporthofoto'))?'Karte + Luftbild':'Karte')+' · '+offlineMB(r.bytes)+
   (r.pois>=0?' · '+r.pois.toLocaleString('de-AT')+' Orte':' · ohne Orte')+(r.missing?' · '+r.missing+' Kacheln fehlen':'');
  text.append(name,info);
  const show=document.createElement('button');show.textContent='Anzeigen';
  show.onclick=()=>{el('offlineView').close();map.fire('dragstart');map.fitBounds(offlineBounds(r),{animate:false});offlineHighlight(r)};
  const del=document.createElement('button');del.textContent='Löschen';del.className='offlineDelete';
  del.onclick=()=>{
   if(offlineConfirm!==r.id){offlineConfirm=r.id;del.textContent='Wirklich löschen?';setTimeout(()=>{if(offlineConfirm===r.id){offlineConfirm=null;del.textContent='Löschen'}},4000);return}
   offlineConfirm=null;del.disabled=true;del.textContent='Wird gelöscht …';Offline.delete(r.id);
  };
  const actions=document.createElement('div');actions.className='offlineActions';actions.append(show,del);
  row.append(text,actions);list.append(row);
 }
}
function offlineHighlight(r){
 offlineShown?.remove();
 offlineShown=L.rectangle(offlineBounds(r),{color:'#1f9d55',weight:2,fillOpacity:.08,interactive:false}).addTo(map);
 setTimeout(()=>{offlineShown?.remove();offlineShown=null},5000);
}
// Watermark: date of the download on every tile of a saved area.
function offlineWatermarks(){
 const Marks=L.GridLayer.extend({createTile(c){
  const tile=document.createElement('div');
  if(c.z<9)return tile;
  const size=this.getTileSize(),nw=map.unproject(c.scaleBy(size),c.z),se=map.unproject(c.add([1,1]).scaleBy(size),c.z);
  const b=L.latLngBounds(se,nw);
  const r=offlineRegions.filter(r=>c.z<=r.maxZ&&offlineBounds(r).intersects(b)).sort((p,q)=>q.date-p.date)[0];
  if(r){tile.className='offlineMark';tile.textContent='Offline · '+offlineDate(r.date)}
  return tile;
 }});
 offlineMarks=new Marks({zIndex:5,pane:'overlayPane'}).addTo(map);
}
// Picker: rectangle with two draggable corners on a zoomed-out map.
function beginOfflinePick(){
 el('offlineView').close();
 map.fire('dragstart');
 const c=offlineAT.contains(map.getCenter())?map.getCenter():offlineAT.getCenter();
 map.setView(c,Math.min(Math.max(map.getZoom()-3,8),10),{animate:false});
 const v=map.getBounds(),dy=(v.getNorth()-v.getSouth())*.22,dx=(v.getEast()-v.getWest())*.3;
 const group=L.layerGroup().addTo(map);
 const handle=ll=>L.marker(ll,{draggable:true,icon:L.divIcon({className:'offlineHandle',iconSize:[30,30],iconAnchor:[15,15]})}).addTo(group);
 offlinePick={group,green:L.layerGroup().addTo(group),a:handle([c.lat+dy,c.lng-dx]),b:handle([c.lat-dy,c.lng+dx])};
 offlinePick.rect=L.rectangle(L.latLngBounds(offlinePick.a.getLatLng(),offlinePick.b.getLatLng()),{color:'#f5a623',weight:3,fillOpacity:.12,dashArray:'8 6',interactive:false}).addTo(group);
 for(const m of [offlinePick.a,offlinePick.b])m.on('drag',offlineUpdate);
 offlineGreen();
 document.body.classList.add('offlinePicking');el('offlineBar').hidden=false;
 offlineUpdate();
}
function offlineGreen(){
 offlinePick.green.clearLayers();
 for(const r of offlineRegions)L.rectangle(offlineBounds(r),{color:'#1f9d55',weight:1,fillColor:'#2ecc71',fillOpacity:.35,interactive:false}).addTo(offlinePick.green)
  .bindTooltip(r.name+' · '+offlineDate(r.date),{permanent:false});
}
function offlineSelection(){
 const p=offlinePick;if(!p)return null;
 const raw=L.latLngBounds(p.a.getLatLng(),p.b.getLatLng());
 if(!raw.intersects(offlineAT))return null;
 return L.latLngBounds([Math.max(raw.getSouth(),offlineAT.getSouth()),Math.max(raw.getWest(),offlineAT.getWest())],
  [Math.min(raw.getNorth(),offlineAT.getNorth()),Math.min(raw.getEast(),offlineAT.getEast())]);
}
function offlineSpec(){
 const b=offlineSelection();if(!b)return null;
 const maxZ=+el('offlineZoom').value,layers=[...offlineLayers.map,...(el('offlinePhoto').checked?offlineLayers.photo:[])];
 const tiles=offlineTiles(b,5,maxZ);
 const kb=layers.reduce((s,l)=>s+offlineKB[l],0);
 return {b,maxZ,layers,tiles:tiles*layers.length,mb:tiles*kb/1000};
}
function offlineUpdate(){
 const p=offlinePick;if(!p)return;
 p.rect.setBounds(L.latLngBounds(p.a.getLatLng(),p.b.getLatLng()));
 const s=offlineSpec();
 if(!s){set('offlineInfo','Offline-Karten gibt es nur in Österreich (basemap.at). OpenStreetMap verbietet das Herunterladen von Kartenkacheln.');el('offlineGo').disabled=true;return}
 const km2=Math.round(s.b.getCenter().distanceTo([s.b.getNorth(),s.b.getCenter().lng])*2/1000*s.b.getCenter().distanceTo([s.b.getCenter().lat,s.b.getEast()])*2/1000);
 const big=s.tiles>150000;
 set('offlineInfo','≈ '+km2.toLocaleString('de-AT')+' km² · '+s.tiles.toLocaleString('de-AT')+' Kacheln · ≈ '+offlineMB(s.mb*1e6)+
  (big?'\nZu groß: Bereich verkleinern oder geringere Zoomstufe wählen.':'')+
  (offlineSelection()&&!offlineAT.contains(L.latLngBounds(p.a.getLatLng(),p.b.getLatLng()))?'\nNur der Teil in Österreich wird gespeichert.':''));
 el('offlineGo').disabled=big||offlineBusy;
}
function endOfflinePick(){
 offlinePick?.group.remove();offlinePick=null;
 document.body.classList.remove('offlinePicking');el('offlineBar').hidden=true;
}
function offlineName(b){
 const c=b.getCenter(),d=district(c.lat,c.lng),[,t]=town(c.lat,c.lng);
 return (t!=='–'?t:'Bereich')+(d!=='–'&&!d.startsWith('Wien')?' · Bezirk '+d:'');
}
function offlinePoiQuery(b){
 const box='('+[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(v=>v.toFixed(5)).join(',')+')';
 return '[out:json][timeout:180];(nwr["amenity"~"^(drinking_water|toilets|atm|bench)$"]'+box+';nwr["emergency"="defibrillator"]'+box+';nwr["parking"~"^(underground|multi-storey)$"]'+box+';);out center tags;';
}
function startOfflineDownload(){
 const s=offlineSpec();if(!s||!window.Offline)return;
 const spec={name:offlineName(s.b),bbox:[s.b.getSouth(),s.b.getWest(),s.b.getNorth(),s.b.getEast()],minZ:5,maxZ:s.maxZ,layers:s.layers,poiQuery:offlinePoiQuery(s.b)};
 if(!Offline.start(JSON.stringify(spec))){notice('Es läuft bereits ein Download.');return}
 offlineBusy=true;endOfflinePick();
 if(window.Device?.keepAwake)Device.keepAwake(true);
 el('offlineProgress').hidden=false;set('offlineProgressText','Download startet …');el('offlineBarFill').style.width='0';
 el('offlineView').showModal();offlineRender();
}
function offlineProgress(done,total,bytes,failed){
 el('offlineProgress').hidden=false;
 el('offlineBarFill').style.width=(done/total*100).toFixed(1)+'%';
 set('offlineProgressText','Kacheln '+done.toLocaleString('de-AT')+' von '+total.toLocaleString('de-AT')+' · '+offlineMB(bytes)+(failed?' · '+failed+' fehlgeschlagen':'')+(done===total?'\nOrte werden gespeichert …':''));
}
function offlineDone(region,error){
 offlineBusy=false;
 if(window.Device?.keepAwake)Device.keepAwake(false);
 el('offlineProgress').hidden=true;
 notice(error||('Offline-Karte „'+region.name+'“ gespeichert · '+offlineMB(region.bytes)));
 offlineReload();
}
// "In der Nähe" without network: POIs saved with the newest area that contains the point.
function offlinePoi(key,center,radius){
 const r=offlineRegions.filter(r=>r.pois>=0&&offlineBounds(r).contains(center)).sort((p,q)=>q.date-p.date)[0];
 if(!r||!window.Offline)return null;
 let all;try{all=JSON.parse(Offline.poi(r.id)||'[]')}catch(e){return null}
 const match=t=>key==='garage'?/^(underground|multi-storey)$/.test(t.parking||''):key==='defibrillator'?t.emergency==='defibrillator':t.amenity===key;
 const elements=all.filter(p=>match(p.tags||{})&&center.distanceTo(L.latLng(p.center||p))<=radius);
 return {elements,offline:offlineDate(r.date)};
}
