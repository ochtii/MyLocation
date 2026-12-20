// One map menu (style, places, borders, layers) behind the filter button under the compass, and a
// legend that lists only what is visible right now with the same colours and line styles as the map.
function openMapMenu(){
 set('zoomAT',map.getZoom());
 const keys=el('mapPoiKeys');
 if(!keys.children.length)for(const [key,name] of Object.entries(amenities)){
  const b=document.createElement('button');b.textContent=name;b.className='poiList';b.dataset.key=key;
  b.onclick=()=>{if(poiKey===key){clearPoi();return}findPoi(key,true)};keys.append(b);
 }
 markPoiKey();
 el('navTilt').checked=navPref()==='3d';paintNavVoice();
 const radius=+el('poiRadius').value;
 set('mapPoiHint','Alle Treffer im Umkreis von '+radiusLabel(radius)+' um die Kartenmitte. Nochmal tippen blendet aus.');
 el('mapMenu').showModal();el('mapMenu').scrollTop=0;
}
function mapMenuBadge(){
 const n=activeAtlas.size+(poiKey?1:0);
 el('mapMenuCount').hidden=!n;set('mapMenuCount',String(n));
 el('mapPoiClear').hidden=!poiKey;
}
const styleNames={osm:['Standard · OpenStreetMap','Straßenkarte der OpenStreetMap-Mitwirkenden.'],sat:['Satellit / Luftbild','Bis Zoom 8 NASA Blue Marble, danach Luftbild von basemap.at (Österreich).'],
 hybrid:['Hybrid','Luftbild von basemap.at mit Straßen- und Ortsnamen.'],terrain:['Gelände','Schattiertes Relief mit Straßen, basemap.at.'],
 austria:['Österreich · Straßen','basemap.at Standardkarte.'],gray:['Österreich · Grau','basemap.at in Grautönen.']};
function legendSwatch(kind,color,extra){
 const c=document.createElement('canvas');c.width=72;c.height=36;c.className='legendSwatch';
 const g=c.getContext('2d');g.scale(2,2);g.lineCap='round';g.lineJoin='round';
 if(kind==='line'||kind==='dash'){
  g.strokeStyle=color;g.lineWidth=extra?.w||3;if(kind==='dash')g.setLineDash(extra?.dash||[5,3]);
  g.beginPath();g.moveTo(3,13);g.lineTo(14,6);g.lineTo(24,12);g.lineTo(33,5);g.stroke();
 }else if(kind==='halo'){
  g.strokeStyle='white';g.lineWidth=7;g.beginPath();g.moveTo(3,13);g.lineTo(14,6);g.lineTo(24,12);g.lineTo(33,5);g.stroke();
  g.strokeStyle=color;g.lineWidth=4;g.stroke();
 }else if(kind==='fill'){
  g.fillStyle=color;g.globalAlpha=extra?.a??.55;g.fillRect(3,3,30,12);g.globalAlpha=1;g.strokeStyle=extra?.edge||color;g.lineWidth=1.2;g.strokeRect(3,3,30,12);
 }else if(kind==='dot'){
  g.beginPath();g.arc(18,9,extra?.r||5,0,Math.PI*2);g.fillStyle=color;g.fill();g.lineWidth=2;g.strokeStyle=extra?.edge||'white';g.stroke();
 }else if(kind==='circle'){
  g.beginPath();g.arc(18,9,7,0,Math.PI*2);g.fillStyle=color;g.globalAlpha=.15;g.fill();g.globalAlpha=1;g.strokeStyle=color;g.lineWidth=1.5;if(extra?.dash)g.setLineDash(extra.dash);g.stroke();
 }else if(kind==='text'){
  g.fillStyle=color;g.font='bold '+(extra?.size||11)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(extra?.text||'12',18,9);
 }else if(kind==='pin'){
  g.fillStyle=color;g.beginPath();g.arc(18,7,5.5,Math.PI*.8,Math.PI*.2);g.lineTo(18,17);g.closePath();g.fill();g.fillStyle='white';g.beginPath();g.arc(18,7,2.2,0,Math.PI*2);g.fill();
 }else if(kind==='multi'){
  const w=30/color.length;color.forEach((col,i)=>{g.fillStyle=col;g.globalAlpha=extra?.a??.6;g.fillRect(3+i*w,3,w,12)});g.globalAlpha=1;
 }
 return c;
}
function openLegend(){
 const box=el('legendRows');box.textContent='';
 const section=t=>{const h=document.createElement('h3');h.textContent=t;box.append(h)};
 const row=(sw,title,note)=>{
  const r=document.createElement('div');r.className='legendRow';
  const tx=document.createElement('div'),b=document.createElement('b');b.textContent=title;tx.append(b);
  if(note){const s=document.createElement('small');s.textContent=note;tx.append(s)}
  r.append(sw,tx);box.append(r);
 };
 const style=el('mapStyle').value,z=Math.round(map.getZoom()),[styleName,styleNote]=styleNames[style]||[style,''];
 section('Karte');
 row(legendSwatch('fill',style==='sat'||style==='hybrid'?'#5b7046':'#f2efe9',{a:1,edge:'#999'}),styleName,styleNote+' Aktuell Zoom '+z+'.');
 if(point)row(legendSwatch('pin','#0b6b57'),live?'Dein Standort (live)':caption==='Auf Karte gewählt'?'Gewählter Punkt':'Dein Standort','Der Kreis zeigt die GPS-Ungenauigkeit.');
 const borders=el('districtBorders').checked,fills=el('districtFills').checked,states=el('states').checked;
 if(borders||fills||states)section('Grenzen & Farben');
 if(borders)row(legendSwatch('line','#213855',{w:2}),'Bezirksgrenzen','Politische Bezirke, in Wien die 23 Gemeindebezirke. Ab Zoom 13 mit Namen an der Grenze.');
 if(fills)row(legendSwatch('multi',['#e8a0a0','#a0c8e8','#b5e0a0','#e8d8a0'],{a:.6}),'Bezirksfarben','Jeder Bezirk eine Farbe, Nachbarn immer unterschiedlich. Die Farbe selbst hat keine Bedeutung.');
 if(states)row(legendSwatch('line','#702e67',{w:4}),'Bundeslandgrenzen','');
 const shown=k=>activeAtlas.has(k),need=k=>atlasOptions.find(o=>o[0]===k)[2],zl=k=>z<need(k)?' Erscheint erst ab Zoom '+need(k)+'.':'';
 if(activeAtlas.size)section('Kartenebenen');
 if(shown('nation'))row(legendSwatch('dash','#a22e63',{w:3,dash:[6,3]}),'Staatsgrenze','Österreichische Staatsgrenze.'+zl('nation'));
 if(shown('commune'))row(legendSwatch('dash','#285698',{w:2,dash:[4,3]}),'Gemeindegrenzen','Stand 1.1.2026, Statistik Austria.'+zl('commune'));
 if(shown('kg'))row(legendSwatch('line','#9c3994',{w:3}),'Katastralgemeinden','Grenze violett, Name und KG-Nummer in Violett.'+zl('kg'));
 if(shown('gst'))row(legendSwatch('line','#e45324',{w:1.5}),'Grundstücksgrenzen','BEV-Kataster, keine Vermessung.'+zl('gst'));
 if(shown('gnr'))row(legendSwatch('text','#99310c',{text:'123/4',size:10}),'Grundstücksnummern',zl('gnr').trim());
 if(shown('hnr'))row(legendSwatch('text','#173e69',{text:'17',size:12}),'Hausnummern','Aus den BEV-Beschriftungspunkten.'+zl('hnr'));
 if(shown('dem'))row(legendSwatch('line','#905627',{w:1.6}),'Höhenlinien','Je nach Zoom alle 100, 25 oder 10 m, dicke Linien mit Höhe in Metern.'+zl('dem'));
 if(shown('building'))row(legendSwatch('multi',['#3aa4aa','#3764b1','#7b2c92'],{a:.7}),'Gebäudehöhen','Türkis bis 20 m, blau 20–40 m, violett über 40 m (OpenStreetMap). Antippen misst per Laserscan.'+zl('building'));
 if(shown('zone'))row(legendSwatch('multi',['#d9534f','#5cb85c','#9e9e9e','#8e5ea2'],{a:.6}),'Flächenwidmung Wien','Rot Bauland, Grün Grünland, Grau Verkehr, Violett weitere Flächen. Antippen zeigt Widmung und Bauklasse.'+zl('zone'));
 if(shown('plan'))row(legendSwatch('fill','#c9b28a',{a:.8}),'Bebauungsplan Wien','Amtlicher Plan der Stadt Wien als Bild. Details im Wiener Auskunftssystem.'+zl('plan'));
 const extras=[];
 if(poiKey&&poiLayer)extras.push(()=>{row(legendSwatch('dot','#007965'),amenities[poiKey],'Treffer aus OpenStreetMap.');row(legendSwatch('circle','#007965',{dash:[3,3]}),'Suchumkreis',radiusLabel(+el('poiRadius').value)+' um die Kartenmitte bei der Suche.')});
 if(typeof routeData!=='undefined'&&routeData)extras.push(()=>{row(legendSwatch('line','#4b8cf5',{w:5}),'Route · '+routeModes[routeData.mode][1],'Ziel als roter Punkt. In der Navigation zeigt der blaue Pfeil deine Position und Richtung.')});
 if(flight&&map.hasLayer(flight))extras.push(()=>row(legendSwatch('line','#1463cd',{w:4}),'Tour','Aufgezeichneter Weg. Gelb: Position in der Timeline, orange Punkte: Pausen.'));
 if(routeLayer&&map.hasLayer(routeLayer))extras.push(()=>row(legendSwatch('dash','#c34c18',{w:3,dash:[6,4]}),'GPX-Track','Geladene GPX-Datei.'));
 if(tunnelLine&&map.hasLayer(tunnelLine))extras.push(()=>row(legendSwatch('dash','#ed7141',{w:4,dash:[4,5]}),'Tunnel-Schätzung','Weg ohne GPS, aus Sensoren geschätzt.'));
 if(measureLayer)extras.push(()=>row(legendSwatch('dash','#bb390c',{w:3,dash:[5,4]}),'Messung','Strecke oder Fläche.'));
 if(auctionLayer&&map.hasLayer(auctionLayer))extras.push(()=>{for(const [k,n] of Object.entries(groupNames))row(legendSwatch('dot',groupColors[k],{r:6}),'Versteigerung · '+n,'')});
 if(extras.length){section('Auf der Karte');extras.forEach(f=>f())}
 if(!activeAtlas.size&&!extras.length){const p=document.createElement('p');p.textContent='Keine zusätzlichen Ebenen oder Orte aktiv. Über das Filter-Symbol unter dem Kompass kannst du Ebenen, Orte und Grenzen einblenden.';box.append(p)}
 el('legendView').showModal();el('legendView').scrollTop=0;
}
addEventListener('load',()=>{try{mapMenuBadge()}catch(e){}});
