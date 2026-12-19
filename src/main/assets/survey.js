let surveyMode='',terrainPair=[],heightJob=0,heightTimer,heightFailed=false;
let gpsPoint,gpsLayer,gpsTimer,gpsStatus,gpsFollow,invalidSurvey=false;
function resetSurveyUI(){
 el("segments").hidden=false;
 el('addCenter').hidden=surveyMode==='walk';
 el('surveyControls').hidden=surveyMode!=='walk';
 el('surveyInfo').hidden=!surveyMode;
 el('retryHeight').hidden=true;
 el('segments').textContent=surveyMode==='height'?'Profil / PDF':'Details / PDF';
 document.body.classList.toggle('walking',surveyMode==='walk');
}
function specialMeasure(mode){
 if(el('loc').disabled || (live&&!fix)){notice('Bitte zuerst die Standortsuche abwarten.');return}
 el('tools').close();surveyMode=mode;
 if(mode==='height')map.setMaxZoom(22);
 if(mode==='walk'){
  gpsStatus='Warte auf GPS …';gpsFollow=true;
  gpsLayer=L.layerGroup().addTo(map);
 }
 beginMeasure(mode==='walk');
 if(mode==='walk'){
  try{Survey.watch(true)}catch(e){surveyError('GPS nicht verfügbar')}
 }
}
function stopSurvey(){
 if(surveyMode==='height')map.setMaxZoom(19);
 if(gpsLayer){
  try{Survey.watch(false)}catch(e){}
  gpsLayer.remove();gpsLayer=null;gpsPoint=null;clearTimeout(gpsTimer);
 }
 clearTerrain();surveyMode='';resetSurveyUI();
}
function surveyError(msg){
 if(!gpsLayer)return;
 gpsPoint=null;gpsStatus=msg;updateSurvey(invalidSurvey);
}
function surveyPosition(d){
 if(!gpsLayer||!Number.isFinite(d.acc)||d.age>6000)return;
 const p=L.latLng(d.lat,d.lon);
 p.acc=d.acc;p.time=d.time;p.mock=d.mock;p.expiry=performance.now()+6000-d.age;
 gpsPoint=p;
 gpsStatus=(d.mock?'Simuliert':'GPS')+' ± '+unit(d.acc,' m')+(d.acc>10?' · ungenau':'');
 clearTimeout(gpsTimer);gpsTimer=setTimeout(()=>surveyError('GPS-Signal fehlt'),6000-d.age);
 if(gpsFollow)followSurvey();
 updateSurvey(invalidSurvey);
}
function followSurvey(){
 gpsFollow=true;
 if(gpsPoint)map.setView(gpsPoint,Math.max(18,map.getZoom()),{animate:false});
}
function captureGps(){
 if(!gpsPoint||performance.now()>=gpsPoint.expiry){surveyError('Warte auf neue GPS-Position …');return}
 if(taps.some(p=>p.equals(gpsPoint))){notice('Punkt bereits gesetzt. Gehe zur nächsten Ecke.');return}
 measureTap(gpsPoint);
}
function clearTerrain(){
 heightJob++;clearTimeout(heightTimer);terrainPair=[];heightFailed=false;
 el('retryHeight').hidden=true;
}
function requestTerrain(){
 clearTerrain();
 const id=heightJob;
 updateSurvey(false);
 heightTimer=setTimeout(()=>terrainResult(id,0),22000);
 taps.forEach((p,i)=>{
  try{Native.terrain(id,i,p.lat,p.lng)}catch(e){terrainResult(id,i)}
 });
}
function terrainResult(id,index,h,year){
 if(id!==heightJob||surveyMode!=='height'||heightFailed)return;
 if(!Number.isFinite(h)){
  heightFailed=true;el('retryHeight').hidden=false;
 }else terrainPair[index]={h,year};
 if(heightFailed||terrainPair[0]&&terrainPair[1])clearTimeout(heightTimer);
 updateSurvey(false);
}
function elevationText(){
 return terrainPair.map(({h,year},i)=>(i?'B':'A')+' '+unit(h,' m')+(year?' ('+year+')':'')).join(' · ');
}
function updateSurvey(invalid){
 el("profileBtn").hidden=surveyMode!=="height";
 invalidSurvey=invalid;
 const n=taps.length;
 el('pdfSave').disabled=invalid||areaMode&&n<3;
 if(surveyMode==='height'){
  const ready=terrainPair[0]&&terrainPair[1];
  el('addCenter').hidden=n===2;
  el('segments').disabled=!ready;
  el('segments').hidden=heightFailed;
  set('measureKind','Geländehöhe · Österreich'+(n===2?' · '+legs[0].text+' Luftlinie':''));
  const delta=ready?terrainPair[1].h-terrainPair[0].h:0;
  set('measureText',n<2?'Punkt '+(n?'B':'A')+' auf der Karte setzen':heightFailed?'Keine verlässlichen Höhendaten':!ready?'Höhen werden geladen …':
   delta===0?'A und B gleich hoch':'B liegt '+unit(Math.abs(delta),' m')+(delta>0?' höher':' tiefer')+' als A');
  set('surveyInfo',ready?elevationText()+'\nLaserscan · geoland.at · m über Adria · Näherung':
   'Beide Koordinaten gehen an den Höhenservice von geoland.at.');
  return;
 }
 el('segments').hidden=false;
 if(surveyMode!=='walk')return;
 gpsLayer.clearLayers();
 el('capture').disabled=!gpsPoint||taps.some(p=>p.equals(gpsPoint));
 const first=taps[0],last=taps[n-1];
 const preview=gpsPoint&&last&&!taps.some(p=>p.equals(gpsPoint));
 const points=preview?[...taps,gpsPoint]:taps;
 let area='';
 if(points.length>=3){
  const crosses=preview?crossesItself(points.map(p=>map.project(p))):invalid;
  area=crosses?'Kanten kreuzen sich':surfaceLabel(sphericalArea(points));
 }
 set('measureKind','GPS-Fläche · '+n+' fixiert · '+gpsStatus);
 set('measureText',!n?'Am ersten Eckpunkt GPS-Punkt drücken':(preview?'Vorschau · ':'')+(area||'Nächste Ecke ansteuern'));
 const edge=preview?map.distance(last,gpsPoint):n>1?map.distance(taps[n-2],last):null;
 set('surveyInfo',(edge===null?'':(preview?'Laufende Seite ':'Letzte Seite ')+distanceLabel(edge))+
   (n>=3?' · '+el('distanceSum').textContent+' fixiert':'')+
   (preview&&n>=3&&!invalid?'\nFixierte Fläche '+surfaceLabel(sphericalArea(taps)):''));
 if(!gpsPoint)return;
 const opts={interactive:false,color:'#0074c7',weight:2};
 L.circle(gpsPoint,{...opts,radius:gpsPoint.acc,fillOpacity:.07,weight:1}).addTo(gpsLayer);
 L.marker(gpsPoint,{interactive:false,keyboard:false,zIndexOffset:1600,icon:L.divIcon({className:'surveyDot',iconSize:[15,15]})}).addTo(gpsLayer);
 if(preview)L.polyline(n>1?[last,gpsPoint,first]:[last,gpsPoint],{...opts,dashArray:'5 5'}).addTo(gpsLayer);
}
function reportHeading(){
 if(surveyMode==='height')return el('measureText').textContent+'\n'+elevationText();
 if(areaMode)return invalidSurvey?'Kanten kreuzen sich':taps.length<3?'Mindestens drei Punkte setzen':
  'Fläche '+surfaceLabel(sphericalArea(taps))+(surveyMode==='walk'?' · nur fixierte Punkte':'');
 return 'Strecke · '+taps.length+' Punkte';
}
