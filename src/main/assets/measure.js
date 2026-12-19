let measureLayer,measuring=false,taps=[],areaMode=false,legs=[];
function finishMeasure(){
 stopSurvey();
 measuring=false;taps=[];map.doubleClickZoom.enable();
 map.off("zoomend",drawMeasurement);
 if(measureLayer)measureLayer.remove();
 measureLayer=null;legs=[];
 el('measurement').hidden=true;
 if(document.body.classList.contains('measuring')){
  document.body.classList.remove('measuring');
  if(!document.body.classList.contains('fullmap'))el('details').scrollTop=0;
  map.invalidateSize();
 }
}
function beginMeasure(area=false){
 resetSurveyUI();
 if(live){follow=false;set('centerLive','Wieder folgen')}
 areaMode=area;measuring=true;taps=[];
 map.stop();map.doubleClickZoom.disable();
 measureLayer=L.layerGroup().addTo(map);
 el('measurement').hidden=false;document.body.classList.add('measuring');
 map.invalidateSize();map.on('zoomend',drawMeasurement);
 drawMeasurement();
}
function measureTap(p){
 if(surveyMode==="height"&&taps.length===2)return;
 if(!measuring)return;
 if(taps.length && p.equals(taps[taps.length-1]))return;
 if(areaMode && taps.some(q=>p.equals(q)))return;
 taps.push(p);drawMeasurement();if(surveyMode==="height"&&taps.length===2)requestTerrain();
}
function removeLastPoint(){
 taps.pop();clearTerrain();drawMeasurement();
}
function distanceLabel(m){
 return m>=1000?unit(m/1000,' km',3):unit(m,' m',m<10?2:1);
}
function surfaceLabel(a){
 return a>=1e6?unit(a/1e6,' km²',3):a>=1e4?unit(a/1e4,' ha',3)+' · '+unit(a,' m²',0):unit(a,' m²',2);
}
// Signed spherical triangle areas around the first vertex. Rotate that vertex
// to the pole so small triangles do not subtract nearly equal determinants.
function sphericalArea(points){
 const rad=Math.PI/180,base=points[0],lat=base.lat*rad;
 const vectors=points.map(p=>{
  const d=(p.lng-base.lng)*rad,c=Math.cos(p.lat*rad),k=2*c*Math.sin(d/2)**2;
  return [c*Math.sin(d),Math.sin((p.lat-base.lat)*rad)+Math.sin(lat)*k,
          Math.cos((p.lat-base.lat)*rad)-Math.cos(lat)*k];
 });
 let sum=0;
 for(let i=2;i<vectors.length;i++){
  const [x,y,z]=vectors[i-1],[u,v,w]=vectors[i];
  sum+=2*Math.atan2(x*v-y*u,(1+z)*(1+w)+x*u+y*v);
 }
 return Math.abs(sum)*L.CRS.Earth.R**2;
}
function crossesItself(points){
 const n=points.length;
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(i===0&&j===n-1)continue;
  {
   const a=points[i],b=points[(i+1)%n],c=points[j],d=points[(j+1)%n];
   if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||
      Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y))continue;
   const side=(p,q,r)=>Math.sign((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x));
   if(side(a,b,c)*side(a,b,d)<=0 && side(c,d,a)*side(c,d,b)<=0)return true;
  }
 }
 return false;
}
function drawMeasurement(){
 if(!measuring)return;
 measureLayer.clearLayers();legs=[];
 const n=taps.length,closed=areaMode&&n>=3;
 const projected=taps.map(p=>map.project(p)),invalid=closed&&crossesItself(projected);
 const shape=closed?L.polygon:L.polyline;
 const style={interactive:false,smoothFactor:0,color:'#bb390c',weight:3,dashArray:'7 6',fillOpacity:0};
 if(n>1){
  shape(taps,{...style,color:'white',opacity:.85,weight:5}).addTo(measureLayer);
  shape(taps,{...style,fillOpacity:(closed && !invalid) ? 0.17 : 0}).addTo(measureLayer);
 }
 const add=(p,className,size,html,zIndexOffset)=>L.marker(p,{
  interactive:false,keyboard:false,zIndexOffset,icon:L.divIcon({className,iconSize:[size,size],html})
 }).addTo(measureLayer);
 taps.forEach(p=>add(p,'measureDot',10,'',3000));
 if(surveyMode==='height')taps.forEach((p,i)=>add(p,'elevationPin',0,'<span>'+(i?'B':'A')+'</span>',3100));
 const labels=[];
 let total=0;
 for(let i=0;i<(closed?n:n-1);i++){
  const j=(i+1)%n,m=map.distance(taps[i],taps[j]),text=distanceLabel(m);
  total+=m;legs.push({from:i+1,to:j+1,text});
  const a=projected[i],b=projected[j],mid=a.add(b).divideBy(2),radius=text.length*3.5+10;
  // Circular clearance remains valid when the map rotates under upright labels.
  const delta=b.subtract(a),len=Math.hypot(delta.x,delta.y)||1;
  const normal=L.point(-delta.y/len,delta.x/len);
  for(const shift of [0,24,-24,36,-36]){
   const p=mid.add(normal.multiplyBy(shift));
   if(projected.some(q=>p.distanceTo(q)<radius+5) ||
      labels.some(l=>p.distanceTo(l.p)<radius+l.radius))continue;
   labels.push({p,radius});
   add(map.unproject(p),'measureLabel',0,'<span>'+text+'</span>',2000);
   break;
  }
 }
 el('undoPoint').disabled=!n;el('segments').disabled=!legs.length;
 const sum=distanceLabel(total);
 set('measureKind',(areaMode?'Fläche':'Strecke')+' · '+n+(n===1?' Punkt':' Punkte')+(closed?' · Umfang '+sum:''));
 set('measureText',!n?'Startpunkt antippen':n===1?'Nächsten Punkt antippen':
  !closed?(areaMode?'Noch ein Eckpunkt · ':'Gesamt ')+sum:
  invalid?'Kanten kreuzen sich':surfaceLabel(sphericalArea(taps)));
 set('distanceSum',(closed?'Umfang ':'Gesamt ')+sum);
 updateSurvey(invalid);
}
function showSegments(){
 el("reportHint").textContent=(live?"Speichern beendet die laufende Live-Tour. ":"")+"Nur gesetzte Punkte mit Koordinaten. Für die Karte wird in Österreich ein Luftbild von basemap.at geladen.";
 set("reportSummary",reportHeading());
 const list=el('segmentRows');list.textContent='';
 for(const leg of legs){
  const row=document.createElement('div'),value=document.createElement('strong');
  row.textContent=leg.from+' → '+leg.to;value.textContent=leg.text;
  row.append(value);list.append(row);
 }
 el('segmentView').showModal();el('segmentView').scrollTop=0;
}
