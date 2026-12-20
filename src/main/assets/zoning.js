// Flächenwidmung for every federal state. Vienna has its own WFS (zoningAt in parcel.js); the other
// states publish WMS services (GetFeatureInfo at the point) and Tyrol an ArcGIS feature service.
// Layers are picked from GetCapabilities by name or title, the answer is read as JSON, XML, GML,
// HTML or plain text, whatever the server offers.
const zoningServices={
 'Niederösterreich':{url:'https://sdi.noe.gv.at/at.gv.noe.geoserver/OGD/wms?',pick:/RRU_WI_HUELLE|widmung/i,source:'Land NÖ, Widmungsumhüllende'},
 'Oberösterreich':{url:'https://ags.doris.at/arcgis/services/INSPIRE/MapServer/WMSServer?',pick:/widmung.*fl(ä|ae)ch|widmungen|zoning|planned/i,source:'Land OÖ, DORIS'},
 'Steiermark':{url:'https://gis.stmk.gv.at/arcgis/services/OGD/flaewi/MapServer/WMSServer?',pick:/^widmung.?stammplan$|^widmung/i,source:'Land Steiermark, GIS-Steiermark'},
 'Kärnten':{url:'https://gis.ktn.gv.at/arcgis/services/INSPIRE/INSPIRE/MapServer/WmsServer?',pick:/planned.?land.?use|zoning|widmung|landnutzung/i,source:'Land Kärnten, KAGIS'},
 'Salzburg':{url:'https://service.salzburg.gv.at/arcgis/services/Inspire/Bodennutzung_Inspire_Land_Salzburg/MapServer/WMSServer?',pick:/zoning|widmung|planned|geplant/i,source:'Land Salzburg, SAGIS'},
 'Tirol':{rest:'https://services3.arcgis.com/hG7UfxX49PQ8XkXh/arcgis/rest/services/FLW_Flaechenwidmung/FeatureServer/0/query?',source:'Land Tirol, tiris'},
 'Vorarlberg':{url:'https://vogis.cnv.at/mapserver/mapserv?map=i_flaechenwidmung_v_wms.map&',pick:/widmung|fwp|fl(ä|ae)che/i,source:'Land Vorarlberg, VoGIS'},
 'Burgenland':{url:'https://gisenterprise.bgld.gv.at/arcgis/services/public/Nur_Flaechenwidmung/MapServer/WMSServer?',pick:/^widmung|vorrang/i,source:'Land Burgenland'}
};
// Code lists for services that answer with numbers or registry links only.
// Oberösterreich: KENNZAHL per Planzeichenverordnung für Flächenwidmungspläne 2025, Anlage 4 (LGBl. 82/2025).
// Salzburg: specificLandUse codes as labelled in the SAGIS INSPIRE service's own legend.
const zoningCodes={
 'Oberösterreich':{field:/^kennzahl/i,map:{"11001":"Dorfgebiet","11002":"Kerngebiet","11003":"Industriegebiet","11004":"Ländefläche","11005":"Zweitwohnungsgebiet","11006":"Wohngebiet","11201":"mehrgesch. Wohnbauten od. Geb. in verdichteter Flachbauweise","11202":"mehrgesch. Wohnbauten","11203":"Gebäude in verdichteter Flachbauweise","11007":"Reines Wohngebiet","11104":"Sozialer Wohnbau - geförd. mehrgesch. Wohnbauten od. Geb. in verdichteter Flachbauweise","11105":"Sozialer Wohnbau - geförd. mehrgesch. Wohnbauten","11106":"Sozialer Wohnbau - Gebäude in verdichteter Flachbauweise","11008":"Kurgebiet","11009":"Gemischtes Baugebiet","11010":"Eingeschränktes gemischtes Baugebiet","11011":"Betriebsbaugebiet","11304":"Gebiet für Geschäftsbauten über 300 m² und maximal 1500 m² GVF","11305":"Gebiet für Geschäftsbauten über 1500 m² GVF","11306":"Gebiet für Geschäftsbauten mit kombinierter Widmung über 300 m² und maximal 1500 m² GVF","11307":"Gebiet für Geschäftsbauten mit kombinierter Widmung über 1500 m² GVF","11401":"Sondergebiete des Baulandes","11504":"Schutz- oder Pufferzone im Bauland","11505":"Schutz- oder Pufferzone SEVESO","12001":"Flächenmäßige Darstellung - fließender Verkehr","12006":"Flächenmäßige Darstellung - fließender Verkehr - Photovoltaik zulässig","12002":"Parkplatz","12007":"Parkplatz - Photovoltaik zulässig","12013":"Überdachte Stellplätze","12003":"Parkhaus","12008":"Parkhaus - Photovoltaik zulässig","12004":"unterirdische Parkfläche","12009":"unterirdische Parkfläche - Photovoltaik zulässig","12010":"Park & Ride","12011":"Park & Ride - Photovoltaik zulässig","12005":"Punktmäßige Darstellung für Fußwege","12012":"Punktmäßige Darstellung für Radwege","13001":"Land- und Forstwirtschaft, Ödland","13101":"Parkanlage","13102":"Spiel- und Liegewiese, Spielplatz","13103":"Sport- und Spielfläche","13104":"Freibad","13105":"Campingplatz","13106":"Tennishalle","13107":"Golfplatz","13108":"Reitsportanlage","13109":"Wintersportanlage, Schipiste","13110":"Schutzhütte","13111":"Hundeabrichteplatz","13112":"Bogensportanlage","13100":"Ergänzungsmöglichkeit für Erholungsflächen","13201":"Dauerkleingärten","13202":"Gärtnerei","13203":"Kompostieranlage","13304":"Biogasanlage","13306":"Pflanzenkläranlage","13002":"Friedhof","13014":"Waldfriedhof","13015":"Tierfriedhof","13003":"Grünzug","13004":"Trenngrün","13200":"Ergänzungsmöglichkeit für Grünflächen mit besonderer Widmungen","13301":"Bodenunabhängige Massentierhaltung - Bestand","13302":"Bodenunabhängige Haltung landwirtschaftlicher Nutztiere","13303":"Tierpark","13305":"Landwirtschaftl. Nutztierhaltung §30, Abs.4","13300":"Ergänzungsmöglichkeit für Sonderformen Lw. und Fw. Betriebe","13005":"Neuaufforstungsgebiete","13016":"Christbaumkultur","13017":"Energiewald","13018":"Aufforstungsverbot","13800":"Schutzzone im Grünland","13801":"Schutzzone Überflutungsgebiet","13006":"Aufschüttungsgebiete","13401":"Steinbruch","13402":"Sand","13403":"Kies","13404":"Lehm","13400":"sonstige Abgrabungsgebiete","13007":"Müll","13008":"Altmaterial, Fahrzeugwracks","13019":"Sonstiger Ablagerungsplatz","13009":"Schießstätte","13501":"Windkraftanlage","13502":"Funkanlage","13503":"Photovoltaikanlage","13500":"Ergänzungsmöglichkeit für Sonderausweisung im Grünland","13601":"Sonderausweisung bestehende lw.-u. fw. Gebäude:Wohnnutzung","13602":"Sonderausweisung bestehende lw.-u. fw. Gebäude:betriebl. Nutzung","13603":"Sonderausweisung bestehende lw.-u. fw. Gebäude:Ersatzbau - Wohnnutzung","13010":"Bestehende Wohngebäude im Grünland","13011":"bestehende Gebäude im Grünland mit spezifischen Festlegungen","13020":"bestehende Gebäude im Grünland mit spezifischen Festlegungen","13701":"Gasthaus","13702":"Ausflugsgasthaus","13703":"Raststätte","13704":"Jausen- und Imbissstation","13012":"bestehendes landwirtschafliches Gebäude im Grünland","13013":"bestehendes Wohngebäude im Grünland im Wasserschutzgebiet","14001":"Verwaltungsgebäude","14002":"Schule","14003":"Krankenanstalt","14004":"Altersheim","14005":"Heil- und Pflegeanstalt","14006":"Altstoffsammelzentrum","14007":"Jugendheim, Jugendherberge","14008":"Seelsorgeeinrichtung","14009":"Kindergarten","14010":"Hallenbad","14011":"Feuerwehr","14012":"Luftschutzanlage","14013":"Hochwasserschutzanlagen","14000":"Ergänzungsmöglichkeit für Vorbehaltsflächen","14101":"Verwaltungsgebäude","14102":"Schule","14103":"Krankenanstalt","14104":"Altersheim","14105":"Heil- und Pflegeanstalt","14106":"Altstoffsammelzentrum","14107":"Jugendheim, Jugendherberge","14108":"Seelsorgeeinrichtung","14109":"Kindergarten","14110":"Hallenbad","14111":"Feuerwehr","14112":"Luftschutzanlage","14113":"Hochwasserschutzanlagen","14100":"Ergänzungsmöglichkeit für bestehende Einrichtungen","15001":"SUP pflichtige Widmung"},
  prefix:c=>c<12000?'Bauland – ':c<13000?'Verkehrsfläche – ':c<14000?'Grünland – ':c<14100?'Vorbehaltsfläche – ':c<15000?'Bestehende Einrichtung – ':''},
 'Salzburg':{field:/specificlanduse|typname/i,map:{"BAEW":"Erweiterte Wohngebiete","BARW":"Reine Wohngebiete","BAFW":"Förderbarer Wohnbau","BAKG":"Kerngebiete","BALK":"Ländliche Kerngebiete","BADG":"Dorfgebiete","BABE":"Betriebsgebiete","BAGG":"Gewerbegebiete","BAIG":"Industriegebiete","BAZG":"Zweitwohnungsgebiete","BAHB":"Bau-, Möbel- oder Gartenmärkte","BAHE":"Einkaufszentren","BAHF":"Fachmärkte","BAHC":"C+C Märkte","BAHV":"Verbrauchermärkte","BABG":"Gebiete für Beherbergungsgroßbetriebe","BASF":"Sonderflächen","VEGM":"Wichtige Verkehrsflächen der Gemeinde","VEBL":"Bundes- und Landesstraßen","VESO":"Sonstige Straßen von überörtlicher Bedeutung","VEPP":"Verkehrsflächen - Parkplätze","VEEB":"Eisenbahnen und deren Betriebsanlagen","VEFP":"Flugplätze","GLLG":"Ländliche Gebiete","GLKG":"Kleingartengebiete","GLEG":"Erholungsgebiete","GLCA":"Campingplätze","GLSP":"Gebiete für Sportanlagen, Spielplätze, Freibäder","GLSC":"Schipisten","GLMG":"Materialgewinnungsstätten und dazugehörige Materiallagerstätten","GLFH":"Friedhöfe","GLGG":"Größere Gewässer","GLOL":"Ödland","GLIM":"Immisionsschutzstreifen","GLGB":"Abstandsflächen","GLLP":"Lagerplätze","GLAP":"Ablagerungsplätze","GLSA":"Solaranlagen","GLWA":"Windkraftanlage","GLSO":"Sonstige nicht als Bauland oder Verkehrsflächen ausgewiesene Flächen","UNNU":"Unterschiedliche Nutzungsarten und Widmungen für übereinander liegende Ebenen","KZAG":"Aufschließungsgebiete und Aufschließungszonen","KZHI":"Aufschließungskennzeichnung bei weitgehend bebauten Flächen","KZFA":"Flächen für Apartmenthäuser","KZFH":"Flächen für Apartmenthotels","KZEH":"Flächen für Einzelhandelsnutzungen im Betriebsgebiet und Gewerbebetrieb","KZWH":"Flächen für förderbare Mietwohnbauten oder Wohnheime mit Handelsnutzungen","KZSA":"Flächen für Solaranlagen","LUGL":"Lücken im Grünland","KZOK":"Stadt- und Ortskernbereich","VOFW":"Vorbehaltsflächen für den förderbaren Miet- und Eigentumswohnbau","VOFL":"Vorbehaltsflächen für kommunale ZWecke","KZSV":"Seveso Auswirkungsbereich","KZGZ":"Zonierung im Gewerbegebiet","BSZW":"Zweitwohnung-Beschränkungsgebiete"},
  prefix:c=>/^BA/.test(c)?'Bauland – ':/^VE/.test(c)&&!/^Verkehr/.test(c)?'Verkehrsfläche – ':/^GL/.test(c)?'Grünland – ':''}
};
const zoningCaps=new Map();
const xmlDoc=data=>new DOMParser().parseFromString(Geo.utf8(bytes(data)),'application/xml');
const child=(node,name)=>[...node.children].find(c=>c.localName===name);
// Queryable layers matching the service's pattern (the leaves, not their groups) and the info formats.
async function zoningLayers(s){
 if(zoningCaps.has(s.url))return zoningCaps.get(s.url);
 const doc=xmlDoc(await download(s.url+'service=WMS&version=1.3.0&request=GetCapabilities',true));
 const formats=[...doc.getElementsByTagName('GetFeatureInfo')].flatMap(g=>[...g.children].filter(c=>c.localName==='Format').map(c=>c.textContent.trim()));
 const layers=[];
 for(const l of doc.getElementsByTagName('Layer')){
  const name=child(l,'Name')?.textContent.trim(),title=child(l,'Title')?.textContent.trim()||'';
  const leaf=![...l.children].some(c=>c.localName==='Layer');
  if(name&&leaf&&l.getAttribute('queryable')!=='0')layers.push({name,title});
 }
 let wanted=layers.filter(l=>s.pick.test(l.name)||s.pick.test(l.title));
 // Prefer the base plan over change layers ("Änderung") where both exist.
 const base=wanted.filter(l=>!/(ä|ae)nderung|verfahren|entwurf|beschr(ä|ae)nk|linie|punkt|symbol|text/i.test(l.title+' '+l.name));
 if(base.length)wanted=base;
 if(!wanted.length)wanted=layers.slice(0,1);
 const order=['application/json','application/geojson','application/geo+json','text/xml','application/vnd.ogc.gml','application/vnd.ogc.wms_xml','text/html','text/plain'];
 const format=order.find(f=>formats.includes(f))||formats[0]||'text/xml';
 const result={layers:wanted.slice(0,3),format};
 zoningCaps.set(s.url,result);
 return result;
}
// Every answer becomes a list of attribute maps.
function featureRecords(text,format){
 const out=[];
 if(/json/.test(format)){
  try{const d=JSON.parse(text);for(const f of d.features||[])out.push(f.properties||f.attributes||{});return out}catch(e){}
 }
 if(/html/.test(format)||/^\s*<(!doctype|html)/i.test(text)){
  const doc=new DOMParser().parseFromString(text,'text/html');
  for(const table of doc.querySelectorAll('table')){
   const heads=[...table.querySelectorAll('th')].map(t=>t.textContent.trim());
   const rows=[...table.querySelectorAll('tr')].filter(r=>r.querySelector('td'));
   if(heads.length&&rows.length&&rows[0].querySelectorAll('td').length===heads.length)
    for(const r of rows){const rec={};[...r.querySelectorAll('td')].forEach((td,i)=>rec[heads[i]]=td.textContent.trim());out.push(rec)}
   else{const rec={};for(const r of table.querySelectorAll('tr')){const c=r.querySelectorAll('th,td');if(c.length===2)rec[c[0].textContent.trim()]=c[1].textContent.trim()}
    if(Object.keys(rec).length)out.push(rec)}
  }
  return out;
 }
 if(/^\s*</.test(text)){
  const doc=new DOMParser().parseFromString(text,'application/xml');
  // ArcGIS: <FIELDS name="value" …/>
  for(const f of doc.getElementsByTagName('FIELDS')){const rec={};for(const a of f.attributes)rec[a.name]=a.value;out.push(rec)}
  if(out.length)return out;
  // GML: feature elements whose children are simple values.
  for(const node of doc.getElementsByTagName('*')){
   // Leaf children are the attributes; gml:boundedBy and the like may sit beside them.
   const kids=[...node.children].filter(k=>!k.children.length&&k.namespaceURI!=='http://www.opengis.net/gml');
   if(kids.length<2||[...node.children].some(k=>k.children.length&&k.namespaceURI!=='http://www.opengis.net/gml'))continue;
   const rec={};for(const k of kids)rec[k.localName]=k.textContent.trim();
   if(Object.values(rec).some(v=>/[a-zäöü]{3}/i.test(v)))out.push(rec);
  }
  return out;
 }
 // MapServer text/plain: "  NAME = 'value'".
 let rec=null;
 for(const line of text.split('\n')){
  if(/^Feature \d+:/.test(line.trim())){rec={};out.push(rec);continue}
  const m=line.match(/^\s*([\w.-]+)\s*=\s*'?(.*?)'?\s*$/);
  if(m&&rec)rec[m[1]]=m[2];
 }
 return out;
}
const technical=/^(objectid|fid|ogc_fid|gid|id|shape.*|globalid|geom.*|the_geom|area|length|flaeche|fläche|umfang|x|y|gkz|kg|gnr|gemnr|gem_?nr|.*_?id|.*datum|.*date|.*zeit|created.*|last_edited.*|edit.*|stand)$/i;
// The zoning text: a name for the zoning (translated from a code list where the service only has
// codes), its short sign in brackets and extras such as density. Dates, links, ids and value lists
// are left out; where a point has several layers or floors, up to two distinct zonings are shown.
const zoningSkip=/^(widgen|baubilanz|aendnr|frist|.*_werte|beginlifespan.*|endlifespan.*|validfrom|validto|hilucs.*|datasetlink|inspireid.*|ebene|darstell|schnittst|pzv|zaehler|erfassungsmassstab|objekt|gemeinde|pgname|regrop|regionsnr|gl|pb_autokz|emasst|lastupdate|rule.*|z_index)$/i;
function zoningRecord(rec,codes){
 const rank=k=>/widmung.*(text|lang|bez|beschr)|langtext|^bezeich|bezeichnung|beschreibung|infotext|_txt$|txt$|^text$/i.test(k)?0:/^widmung$|^wi_?art$|widm|zoning|landuse|land_use|nutzung|kategorie|zweck|kennzahl/i.test(k)?1:/^kz$|kurz|_kn$|^kn$|zusatz|art|typ|klasse/i.test(k)?2:3;
 const items=[];
 for(const [k,raw] of Object.entries(rec)){
  let v=String(raw??'').trim().replace(/\s+/g,' ');
  if(!v||technical.test(k)||zoningSkip.test(k)||/^(null|<null>|-|0|none|nein)$/i.test(v))continue;
  if(codes&&codes.field.test(k)){
   const c=v.replace(/^.*\//,'');
   if(codes.map[c]){const n=codes.map[c],p=codes.prefix(/^\d+$/.test(c)?+c:c);items.push({k,v:(n.startsWith(p.slice(0,6))?'':p)+n,r:-1,code:true});continue}
  }
  if(/^https?:/.test(v)||v.length>160)continue;
  if(/^\d{1,2}\.\d{1,2}\.\d{4}$|^\d{4}-\d\d-\d\d/.test(v))continue;
  if(/^[^ ,]+(,[^ ,]+){2,}$/.test(v))continue;
  items.push({k,v,r:rank(k)});
 }
 items.sort((a,b)=>a.r-b.r);
 const named=v=>/[a-zäöüß]{3}/.test(v)&&(v.includes(' ')||v.length>8);
 const main=items.find(i=>i.r<=2&&named(i.v))||items.find(i=>i.r<=2&&!/^\d+$/.test(i.v))||items.find(i=>i.r<=2);
 if(!main)return null;
 const sign=items.find(i=>i!==main&&i.r<=2&&!named(i.v)&&!/^\d+([.,]\d+)?$/.test(i.v)&&i.v.length<=10&&!/zusatz|dichte|gfz/i.test(i.k));
 let text=main.v;
 if(sign&&!new RegExp('(^|[\\s(])'+sign.v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[\\s),])').test(text))text+=' ('+sign.v+')';
 const extras=[];
 const lo=rec.MIND??rec.mind,hi=rec.MAXD??rec.maxd;
 if(lo&&hi&&String(lo).trim()&&String(hi).trim()&&String(hi).trim()!=='0')extras.push('Bebauungsdichte '+String(lo).trim()+'–'+String(hi).trim());
 for(const i of items)if(i!==main&&i!==sign&&/zusatz|dichte|gfz|bbd/i.test(i.k)&&!/^m(in|ax)d$/i.test(i.k)&&i.v.length<=40)extras.push((/gfz/i.test(i.k)?'GFZ ':/dichte/i.test(i.k)?'Dichte ':'')+i.v);
 return [text,...extras].join(' · ');
}
function zoningText(records,codes){
 const out=[];
 for(const rec of records){
  const t=zoningRecord(rec,codes);
  if(t&&!out.includes(t))out.push(t);
  if(out.length>=2)break;
 }
 return out.join(' | ');
}
async function zoningWMS(s,lat,lon){
 const {layers,format}=await zoningLayers(s);
 if(!layers.length)throw Error('Keine Ebene');
 const d=.0004,size=101,names=layers.map(l=>encodeURIComponent(l.name)).join(',');
 const url=s.url+'service=WMS&version=1.3.0&request=GetFeatureInfo&styles=&crs=EPSG:4326&bbox='+[lat-d,lon-d,lat+d,lon+d].join(',')+
  '&width='+size+'&height='+size+'&i=50&j=50&layers='+names+'&query_layers='+names+'&info_format='+encodeURIComponent(format)+'&feature_count=5&format=image/png';
 return zoningText(featureRecords(Geo.utf8(bytes(await download(url))),format),s.codes);
}
async function zoningRest(s,lat,lon){
 const url=s.rest+'geometry='+lon+','+lat+'&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json';
 const data=JSON.parse(Geo.utf8(bytes(await download(url))));
 if(data.error)throw Error(data.error.message);
 return zoningText((data.features||[]).map(f=>f.attributes||{}),s.codes);
}
// Zoning at a point in a federal state: {text, source} or null when the state has no service.
async function zoningLand(state,lat,lon){
 const s=zoningServices[state];
 if(!s)return null;
 s.codes=zoningCodes[state];
 const text=await (s.rest?zoningRest(s,lat,lon):zoningWMS(s,lat,lon));
 return {text:text||'Keine Widmungsfläche am Punkt gefunden',source:s.source};
}
