function serviceTests(){
 const wmts='https://maps.wien.gv.at/wmts/',base='https://maps.wien.gv.at/basemap/',nasa='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/',weather='https://api.open-meteo.com/v1/';
 const sample='/google3857/16/22724/35748.';
 const checks=[
  ['Android · Adressauflösung','geocoder',s=>s==='T0s='],
  ['BEV · Adresssuche',addressURL+'Stephansplatz%201%20Wien&layers=ADR',d=>d.data.features.length],
  ['Open-Meteo · Wetter',weather+'forecast?latitude=48.208&longitude=16.373&current=temperature_2m',d=>Number.isFinite(d.current.temperature_2m)],
  ['Open-Meteo · Höhen',weather+'elevation?latitude=48.208&longitude=16.373',d=>Number.isFinite(d.elevation[0])],
  ['geoland · Laserscan',terrainURL+'hoehenservice&Koordinate=16.3731,48.2083&CRS=4326',d=>Number.isFinite(d.hoeheDTM)],
  ['geoland · Profil',profileUrl({lng:16.3731,lat:48.2083},{lng:16.376,lat:48.209},8),d=>d.stuetzpunkte.length],
  ['OSM France · Umgebung & Gebäude',osmURL+encodeURIComponent('[out:json][timeout:8];node(around:50,48.2083,16.3731);out ids 1;'),d=>!d.remark&&Array.isArray(d.elements)],
  ['Wien · Widmung',zoneURL+'16.372,48.207,16.375,48.21,EPSG:4326',d=>d.features.length],
  // Zoning of the other states, tested at a built-up point in each capital.
  ...[['Niederösterreich',48.2047,15.6256],['Oberösterreich',48.3064,14.2858],['Steiermark',47.0707,15.4395],['Kärnten',46.6247,14.3053],
   ['Salzburg',47.8095,13.055],['Tirol',47.2654,11.3928],['Vorarlberg',47.5031,9.7471],['Burgenland',47.8456,16.5233]]
   .map(([state,lat,lon])=>[state+' · Widmung',()=>zoningLand(state,lat,lon).then(z=>z&&!/^Keine/.test(z.text))]),
  ['Justiz · Ediktsdatei',edictBase+'suchedi?SearchView&subf=eex&SearchOrder=4&SearchMax=1&retfields=&ftquery=&query='+encodeURIComponent('([BL]=(0))'),'html'],
  ['BEV · Kataster',bevURL+'tiles/kataster/16/35748/22724.pbf','gst'],
  ['BEV · Hausnummern',bevURL+'tiles/symbole/16/35748/22724.pbf','hnr'],
  ['OpenStreetMap · Karte','https://tile.openstreetmap.org/16/35748/22724.png'],
  ['Basemap · Österreich',base+'geolandbasemap/normal'+sample+'png'],
  ['Basemap · Grau',base+'bmapgrau/normal'+sample+'png'],
  ['Basemap · Luftbilder',base+'bmaporthofoto30cm/normal'+sample+'jpeg'],
  ['Basemap · Beschriftung',base+'bmapoverlay/normal'+sample+'png'],
  ['Basemap · Relief',base+'bmapgelaende/grau'+sample+'jpeg'],
  ['AWS · Höhenlinien',demURL+'13/4468/2840.png'],
  ['Wien · Bebauungsplan',planURL+'16/22724/35748.jpeg'],
  ['Wien · Luftbildarchiv',wmts+'lb2021/farbe'+sample+'jpeg'],
  ['NASA · Blue Marble',nasa+'BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/8/88/139.jpeg'],
  ['Salzburg · Luftbildarchiv',archiveTiles('s162').getTileUrl({z:17,x:70289,y:45665})],
  ['Steiermark · Luftbildarchiv',archiveTiles('tSW_1994_2001').getTileUrl({z:17,x:71157,y:46063})],
  ['Vorarlberg · Luftbildarchiv',archiveTiles('vsw195x_25cm').getTileUrl({z:17,x:69084,y:45831})]
 ];
 return checks;
}
let testing=false;
async function checkServices(){
 if(testing)return;
 testing=true;el('retest').disabled=true;
 const box=el('testResults');box.textContent='';
 function row(name,status){
  const line=document.createElement('div'),result=document.createElement('b');
  result.textContent=status;line.append(name,result);box.append(line);return result;
 }
 const list=serviceTests().map(([name,url,check])=>[row(name,'Wartet'),url,check]);
 for(const name of ['GPS','Netzwerkstandort','Fused','Kompass','Barometer','Kamera','ARCore']){
  const val=window.Native?.localService?.(name)||'Unbekannt';
  row(name,({SUPPORTED_INSTALLED:'Installiert',SUPPORTED_NOT_INSTALLED:'Nicht installiert',SUPPORTED_APK_TOO_OLD:'Update nötig',UNSUPPORTED_DEVICE_NOT_CAPABLE:'Nicht unterstützt'})[val]||(/UNKNOWN/.test(val)?'Unklar':val));
 }
 row('Gemeinden, Bezirke & Gerichte','Lokal');
 const total=list.length;let good=0,done=0;
 set('testInfo','Test mit festen Beispielorten …');
 async function worker(){
  while(list.length&&el('services').open){
   const [label,url,check]=list.shift();label.textContent='Prüfe …';
   try{
    const raw=typeof url==='function'?null:await download(url);
    const ok=typeof url==='function'?await url():check==='html'?/alldoc\/|treffer/.test(edictText(raw)):url==='geocoder'?check(raw):!check?/^(iVBORw0KGgo|\/9j\/)/.test(raw):
     typeof check==='string'?new Geo.VectorTile(new Geo.Pbf(bytes(raw))).layers[check]?.length:check(JSON.parse(Geo.utf8(bytes(raw))));
    if(!ok)throw Error();
    label.textContent='Erreichbar';label.className='online';good++;
   }catch(e){label.textContent='Test fehlgeschlagen';label.className='failed'}
   set('testInfo',++done+' von '+total+' geprüft · '+good+' erreichbar');
  }
 }
 await Promise.all([worker(),worker(),worker()]);
 el('testInfo').append(' · '+new Date().toLocaleTimeString('de-AT'));
 testing=false;el('retest').disabled=false;
}
