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
   const kids=[...node.children];
   if(kids.length<2||!kids.every(k=>!k.children.length))continue;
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
// The zoning text: the most descriptive field first, then short codes and extras. Numeric codes
// (Burgenland WIDCODE 10006 …) only when no field carries a name; a short sign (KZ "BM") goes in brackets.
function zoningText(records){
 const rank=k=>/widmung.*(text|lang|bez|beschr)|langtext|^bezeich|bezeichnung|beschreibung/i.test(k)?0:/^widmung$|^wi_?art|widm|zoning|landuse|land_use|nutzung|kategorie|zweck/i.test(k)?1:/^kz$|kurz|zusatz|dichte|bbd|gfz|art|typ|klasse/i.test(k)?2:/code/i.test(k)?3:4;
 const sign=k=>/^kz$|kurz/i.test(k);
 for(const rec of records){
  const keys=Object.keys(rec).filter(k=>!technical.test(k)&&!/^(widgen|baubilanz|aendnr|frist)$/i.test(k)&&String(rec[k]??'').trim()&&!/^(null|<null>|-|0)$/i.test(String(rec[k]).trim())).sort((a,b)=>rank(a)-rank(b));
  const values=[];let short='';
  for(const k of keys){
   if(rank(k)>3&&values.length)break;
   const v=String(rec[k]).trim().replace(/\s+/g,' ');
   if(v.length>160||/^https?:/.test(v))continue;
   if(/^\d+$/.test(v)&&values.length)continue;
   if(sign(k)&&values.length&&v.length<=8){if(!short)short=v;continue}
   if(!values.some(x=>x.toLowerCase()===v.toLowerCase()))values.push(v);
   if(values.length>=4)break;
  }
  if(values.length){if(short&&!values[0].includes(short))values[0]+=' ('+short+')';return values.join(' · ')}
 }
 return '';
}
async function zoningWMS(s,lat,lon){
 const {layers,format}=await zoningLayers(s);
 if(!layers.length)throw Error('Keine Ebene');
 const d=.0004,size=101,names=layers.map(l=>encodeURIComponent(l.name)).join(',');
 const url=s.url+'service=WMS&version=1.3.0&request=GetFeatureInfo&styles=&crs=EPSG:4326&bbox='+[lat-d,lon-d,lat+d,lon+d].join(',')+
  '&width='+size+'&height='+size+'&i=50&j=50&layers='+names+'&query_layers='+names+'&info_format='+encodeURIComponent(format)+'&feature_count=5&format=image/png';
 return zoningText(featureRecords(Geo.utf8(bytes(await download(url))),format));
}
async function zoningRest(s,lat,lon){
 const url=s.rest+'geometry='+lon+','+lat+'&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json';
 const data=JSON.parse(Geo.utf8(bytes(await download(url))));
 if(data.error)throw Error(data.error.message);
 return zoningText((data.features||[]).map(f=>f.attributes||{}));
}
// Zoning at a point in a federal state: {text, source} or null when the state has no service.
async function zoningLand(state,lat,lon){
 const s=zoningServices[state];
 if(!s)return null;
 const text=await (s.rest?zoningRest(s,lat,lon):zoningWMS(s,lat,lon));
 return {text:text||'Keine Widmungsfläche am Punkt gefunden',source:s.source};
}
