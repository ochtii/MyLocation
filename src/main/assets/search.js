// Place and address search for Austria. Offline: all municipalities and districts (instant,
// typo tolerant). Online on submit: OSM places (villages, hamlets, localities), the Android
// geocoder and BEV addresses, merged and de-duplicated.
let placeIndex=null, searchJob=0, geocodeWaits=new Map(), geocodeSeq=0;
const fold=s=>s.toLowerCase().replace(/ß/g,'ss').replace(/ä/g,'a').replace(/ö/g,'o').replace(/ü/g,'u')
 .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// Accept typed umlaut replacements: "guettenbach" finds "Güttenbach".
const foldName=s=>fold(s).replace(/ae/g,'a').replace(/oe/g,'o').replace(/ue/g,'u').replace(/\bst\b/g,'sankt');
const foldQuery=foldName;
function buildPlaceIndex(){
 if(placeIndex)return placeIndex;
 town(0,0);
 placeIndex=[];
 for(const [id,name,poly,a,b,c,d] of municipalities){
  // Mean of the largest ring's vertices; fall back to the box centre if it lies outside.
  let ring=poly[0];for(const r of poly)if(r.length>ring.length)ring=r;
  let u=0,v=0;for(let i=0;i<ring.length;i+=2){u+=ring[i];v+=ring[i+1]}
  let lat=v/(ring.length/2)/1e5,lon=u/(ring.length/2)/1e5;
  if(town(lat,lon)[0]!==id){lat=(b+d)/2e5;lon=(a+c)/2e5}
  const dist=district(lat,lon);
  placeIndex.push({id,name,key:foldName(name),kind:'Gemeinde',detail:[dist!=='–'?dist.replace(/^Wien /,'Wien · '):'',stateNames[id[0]]||''].filter(Boolean).join(' · '),
   lat,lon,zoom:Math.max(11,Math.min(15,Math.round(Math.log2(360/Math.max((c-a)/1e5,(d-b)/1e5)))-1))});
 }
 for(const [name,[a,b,c,d]] of areas){
  placeIndex.push({name,key:foldName(name),kind:'Bezirk',detail:stateByDistrict[name]||'',lat:(b+d)/2,lon:(a+c)/2,zoom:10});
 }
 return placeIndex;
}
function editDistance(a,b){
 if(Math.abs(a.length-b.length)>2)return 9;
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  const row=[i];
  for(let j=1;j<=b.length;j++)row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
  prev=row;
 }
 return prev[b.length];
}
function localMatches(q){
 if(/^\s*\d{4}\s*$/.test(q))return plzPlaces(q.trim());
 const key=foldQuery(q);if(key.length<2)return [];
 const out=[];
 for(const p of buildPlaceIndex()){
  let score=null;
  if(p.key===key)score=0;
  else if(p.key.startsWith(key))score=1;
  else if((' '+p.key).includes(' '+key))score=2;
  else if(key.length>=4&&p.key.includes(key))score=3;
  else if(key.length>=5){
   const d=Math.min(editDistance(key,p.key.slice(0,key.length)),editDistance(key,p.key));
   if(d<=(key.length>=8?2:1))score=4+d;
  }
  if(score!==null)out.push([score+(p.kind==='Bezirk'?.5:0),p]);
 }
 // Spelling guesses only when nothing matches directly.
 const direct=out.filter(r=>r[0]<4);
 return (direct.length?direct:out).sort((a,b)=>a[0]-b[0]||a[1].name.length-b[1].name.length).slice(0,12).map(r=>r[1]);
}
function resultButton(box,r){
 const b=document.createElement('button'),t=document.createElement('strong'),s=document.createElement('small');
 t.textContent=r.name;s.textContent=[r.kind,r.detail].filter(Boolean).join(' · ');
 b.className='searchHit';b.append(t,s);
 b.onclick=()=>openHit(r);
 box.append(b);
}
// A running GPS query would replace the chosen place with the own position when it finishes.
function cancelLocate(){
 if(live||!el('loc').disabled)return;
 try{Device.tracking(false)}catch(e){}
 searching(false);
}
function openHit(r){
 for(const id of ['lookup','tools'])el(id).close();
 cancelLocate();
 if(!live){showFix(r.lat,r.lon,null);map.setView([r.lat,r.lon],r.zoom||17,{animate:false});if(r.parcel)parcelReportOpen();return}
 else{map.fire('dragstart');map.setView([r.lat,r.lon],r.zoom||17);L.popup().setLatLng([r.lat,r.lon]).setContent(document.createTextNode(r.name)).openOn(map)}
}
function renderHits(box,groups,pending){
 box.textContent='';
 const seen=[];
 for(const r of groups.flat()){
  if(seen.some(s=>foldName(s.name)===foldName(r.name)&&map.distance([s.lat,s.lon],[r.lat,r.lon])<(s.kind==='Bezirk'||r.kind==='Bezirk'?20000:1500)))continue;
  seen.push(r);resultButton(box,r);
  if(seen.length>=30)break;
 }
 if(pending){const p=document.createElement('p');p.className='searchPending';p.textContent='Suche in Ortschaften und Adressen …';box.append(p)}
 else if(!seen.length)box.textContent='Kein Treffer. Ort, Ortsteil oder Straße mit Ort versuchen, z. B. „Hauptstraße 5 Güttenbach“.';
}
let suggestTimer;
function suggestPlaces(){
 const q=el('queryAT').value.trim();
 const job=++searchJob;clearTimeout(suggestTimer);
 if(q.length<2){el('matches').textContent='';return}
 const local=localMatches(q),split=splitPlaceQuery(q);
 // "7536 berg", "Güttenbach Bergstr": streets of that place while typing, after a short pause.
 if(split&&fold(split.street.replace(/\s*\d+[a-z]?$/i,'')).length>=3){
  renderHits(el('matches'),[local],true);
  suggestTimer=setTimeout(()=>streetSearch(split).catch(()=>[]).then(r=>{if(job===searchJob)renderHits(el('matches'),[r,local],false)}),650);
 }else renderHits(el('matches'),[local],false);
}
// OSM: populated places whose name starts with the query, inside Austria.
async function osmPlaces(q){
 const pattern=q.replace(/[\\^$.|?*+()[\]{}"]/g,'\\$&');
 const query='[out:json][timeout:20];area["ISO3166-1"="AT"][admin_level=2]->.a;node(area.a)["place"~"^(city|town|village|hamlet|suburb|quarter|neighbourhood|locality|isolated_dwelling|farm)$"]["name"~"^'+pattern+'",i];out 40;';
 const data=await jsonAt(osmURL+encodeURIComponent(query));
 const kinds={city:'Stadt',town:'Stadt',village:'Ortschaft',hamlet:'Weiler',suburb:'Ortsteil',quarter:'Ortsteil',neighbourhood:'Ortsteil',locality:'Flur',isolated_dwelling:'Einzelhof',farm:'Hof'};
 return data.elements.filter(e=>Number.isFinite(e.lat)&&e.tags?.name).map(e=>{
  const [,muni]=town(e.lat,e.lon);
  return {name:e.tags.name,kind:kinds[e.tags.place]||'Ort',detail:muni!=='–'&&muni!==e.tags.name?'Gemeinde '+muni:district(e.lat,e.lon).replace(/^Wien /,''),
   lat:e.lat,lon:e.lon,zoom:e.tags.place==='city'||e.tags.place==='town'?13:15};
 });
}
function geocode(q){
 return new Promise(resolve=>{
  if(!window.Native||!Native.geocode){resolve([]);return}
  const id=++geocodeSeq,t=setTimeout(()=>geocodeResult(id,[]),12000);
  geocodeWaits.set(id,rows=>{clearTimeout(t);geocodeWaits.delete(id);resolve(rows)});
  try{Native.geocode(id,q)}catch(e){geocodeResult(id,[])}
 });
}
function geocodeResult(id,rows){
 const done=geocodeWaits.get(id);if(!done)return;
 done((rows||[]).filter(r=>Number.isFinite(r[1])&&Number.isFinite(r[2])&&district(r[1],r[2])!=='–').map(([name,lat,lon,street])=>({
  name,kind:street?'Adresse':'Ort',detail:district(lat,lon).replace(/^Wien /,'Wien · '),lat,lon,zoom:street?18:15})));
}
// BEV search: objectType 3 Gemeinde, 4 Katastralgemeinde, 5 Grundstück, 11 Adresse, 12 Straße.
// Parcels are found with "KG-Nummer Grundstücksnummer" (e.g. "31005 100" or "31005 .12").
const bevCentre=g=>{
 if(!g)return null;
 if(g.type==='Point')return [g.coordinates[1],g.coordinates[0]];
 const pts=(g.type==='Polygon'?g.coordinates:g.coordinates.flat()).flat();
 if(!pts.length)return null;
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 return [(Math.min(...ys)+Math.max(...ys))/2,(Math.min(...xs)+Math.max(...xs))/2];
};
async function bevQuery(term){
 const result=await jsonAt(addressURL+encodeURIComponent(term));
 return result.data?.features||[];
}
function bevHit(f,kgNames){
 const p=f.properties,c=bevCentre(f.geometry);
 if(!c||!c.every(Number.isFinite))return null;
 const [lat,lon]=c,type=Number(p.objectType);
 if(type===5)return {name:'Grundstück '+p.gnr,kind:'Grundstück',detail:'KG '+(kgNames[p.kg]?kgNames[p.kg]+' ('+p.kg+')':p.kg)+(p.ez?' · EZ '+p.ez:''),lat,lon,zoom:18,parcel:true};
 if(type===4)return {name:p.kg,kind:'Katastralgemeinde',detail:p.kg_nr+' · '+(p.bl||''),lat,lon,zoom:13};
 if(type===3)return {name:p.pg||p.name,kind:'Gemeinde',detail:'BEV',lat,lon,zoom:13};
 if(type===11)return {name:p.name,kind:'Adresse',detail:'BEV-Adressregister',lat,lon,zoom:18};
 if(type===12)return {name:p.name,kind:'Straße',detail:'BEV-Adressregister',lat,lon,zoom:17};
 return null;
}
async function bevAddresses(q){
 const term=q.replace(/\b(kg|gst|grundst(ü|ue)ck|nr|gst-nr|gst\.-nr)\.?\b/gi,' ').replace(/\s+/g,' ').trim();
 const kgNames={},out=[];
 const parcel=term.match(/^(\d{4,5})\s*[-\s]\s*\.?(\d+(\/\d+)?)$/);
 const named=!parcel&&term.match(/^(.*\D)\s+\.?(\d+(\/\d+)?)$/);
 const plain=await bevQuery(parcel?parcel[1].padStart(5,'0')+' '+parcel[2]:term);
 for(const f of plain)if(Number(f.properties.objectType)===4)kgNames[f.properties.kg_nr]=f.properties.kg;
 // "KG-Name Grundstücksnummer": resolve the KG name, then ask for the parcel in each matching KG.
 if(named){
  const kgs=(await bevQuery(named[1].trim())).filter(f=>Number(f.properties.objectType)===4).slice(0,4);
  for(const k of kgs)kgNames[k.properties.kg_nr]=k.properties.kg;
  const found=await Promise.all(kgs.map(k=>bevQuery(k.properties.kg_nr+' '+named[2]).catch(()=>[])));
  for(const list of found)for(const f of list)if(Number(f.properties.objectType)===5)out.push(f);
 }
 if(parcel&&!kgNames[parcel[1].padStart(5,'0')]){
  const kg=(await bevQuery(parcel[1].padStart(5,'0')).catch(()=>[])).find(f=>Number(f.properties.objectType)===4);
  if(kg)kgNames[kg.properties.kg_nr]=kg.properties.kg;
 }
 out.push(...plain);
 return out.filter(f=>[3,4,5,11,12].includes(Number(f.properties.objectType))).map(f=>bevHit(f,kgNames)).filter(Boolean);
}

// ---- PLZ and "Ort Straße" search ----
// The query is split into a place part (PLZ or Gemeinde name, at the start or the end) and a
// street part. Streets are then looked up in OpenStreetMap inside that Gemeinde (or Wiener Bezirk),
// matching the street part at the start of any word, umlaut and ß tolerant.
const viennaDistrict=plz=>{const m=/^1(\d\d)0$/.exec(plz);if(!m||+m[1]<1||+m[1]>23)return null;return areas.find(a=>a[0].startsWith('Wien '+(+m[1])+'.'))||null};
function plzPlaces(plz){
 const out=[],w=viennaDistrict(plz);
 if(w){const [name,[a,b,c,d]]=w;out.push({name:plz+' '+name.replace(/^Wien \d+\. /,'Wien, '),kind:'PLZ',detail:'Wiener Gemeindebezirk',lat:(b+d)/2,lon:(a+c)/2,zoom:14,ctx:{label:plz+' '+name,boxes:[[b,a,d,c]],test:(y,x)=>district(y,x)===name}})}
 for(const id of plzTowns[plz]||[]){
  const p=buildPlaceIndex().find(q=>q.id===id);if(!p)continue;
  const m=municipalities.find(q=>q[0]===id);
  out.push({...p,name:plz+' '+p.name,kind:'PLZ',ctx:{label:plz+' '+p.name,boxes:[[m[4]/1e5,m[3]/1e5,m[6]/1e5,m[5]/1e5]],test:(y,x)=>town(y,x)[0]===id}});
 }
 return out;
}
function townContext(p){
 if(p.kind==='Bezirk'){const a=areas.find(q=>q[0]===p.name);if(!a)return null;const [w,s2,e,n]=a[1];return {label:p.name,boxes:[[s2,w,n,e]],test:(y,x)=>district(y,x)===p.name}}
 const m=municipalities.find(q=>q[0]===p.id);if(!m)return null;
 return {label:p.name,boxes:[[m[4]/1e5,m[3]/1e5,m[6]/1e5,m[5]/1e5]],test:(y,x)=>town(y,x)[0]===p.id};
}
// Splits "7536 berg", "Güttenbach Bergstraße 5", "bergstraße güttenbach" into place + street.
function splitPlaceQuery(q){
 const words=q.trim().split(/[\s,]+/).filter(Boolean);
 if(words.length<2)return null;
 const tries=[];
 for(let k=Math.min(4,words.length-1);k>=1;k--){tries.push([words.slice(0,k),words.slice(k)]);tries.push([words.slice(-k),words.slice(0,-k)])}
 for(const [place,rest] of tries){
  const text=place.join(' '),street=rest.join(' ');
  if(/^\d{4}$/.test(text)){const ctx=plzPlaces(text);if(ctx.length)return {places:ctx,street}}
  if(/^\d/.test(text)||/^\d+[a-z]?$/i.test(street))continue;
  const key=foldName(text);if(key.length<3)continue;
  const hits=buildPlaceIndex().filter(p=>p.key===key||(key.length>=5&&p.key.startsWith(key)));
  if(hits.length&&hits.length<=4)return {places:hits.map(p=>({...p,ctx:townContext(p)})).filter(p=>p.ctx),street};
 }
 return null;
}
function streetPattern(t){
 const f=fold(t).replace(/\s+/g,' ').trim();
 let re='';
 for(let i=0;i<f.length;i++){
  const c=f[i];
  if(f.startsWith('ss',i)){re+='(ss|ß)';i++;continue}
  if(f.startsWith('str ',i)||(f.startsWith('str',i)&&i+3===f.length)){re+='str';i+=2;continue}
  re+={a:'(a|ä|ae)',o:'(o|ö|oe)',u:'(u|ü|ue)',' ':'[ -]'}[c]||c.replace(/[\\^$.|?*+()[\]{}"]/g,'\\$&');
 }
 return '(^|[ -])'+re;
}
async function streetSearch(split){
 const m=split.street.match(/^(.*?)[\s,]+(\d+[a-z]?(\/\d+)?)$/i);
 const name=(m?m[1]:split.street).trim(),number=m?m[2]:null;
 if(fold(name).length<2)return [];
 const re=streetPattern(name),out=[];
 for(const place of split.places.slice(0,3)){
  const boxes=place.ctx.boxes.map(([s2,w,n,e])=>'('+s2.toFixed(5)+','+w.toFixed(5)+','+n.toFixed(5)+','+e.toFixed(5)+')');
  const q='[out:json][timeout:25];('+boxes.map(b=>'way["highway"]["name"~"'+re+'",i]'+b+';').join('')+');out tags center 120;'+
   (number?'('+boxes.map(b=>'nwr["addr:housenumber"="'+number.replace(/"/g,'')+'"]["addr:street"~"'+re+'",i]'+b+';').join('')+');out tags center 10;':'');
  const data=await jsonAt(osmURL+encodeURIComponent(q));
  const streets=new Map();
  for(const e of data.elements||[]){
   const c=e.center||e;if(!Number.isFinite(c.lat)||!place.ctx.test(c.lat,c.lon))continue;
   if(e.tags?.['addr:housenumber']){out.push({name:e.tags['addr:street']+' '+e.tags['addr:housenumber'],kind:'Adresse',detail:place.ctx.label,lat:c.lat,lon:c.lon,zoom:19,rank:-1});continue}
   const n=e.tags?.name;if(!n)continue;
   const st=streets.get(n)||{n,pts:[]};st.pts.push([c.lat,c.lon]);streets.set(n,st);
  }
  const key=fold(name);
  for(const {n,pts} of streets.values()){
   // Middle way of the street as target, so long streets do not point at one end.
   pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const [lat,lon]=pts[Math.floor(pts.length/2)];
   const f=fold(n),rank=f.startsWith(key)?0:1;
   out.push({name:n+(number?' (Nr. '+number+' nicht in OSM)':''),kind:'Straße',detail:place.ctx.label,lat,lon,zoom:17,rank});
  }
 }
 const hasAddress=out.some(r=>r.kind==='Adresse');
 return out.filter(r=>!(hasAddress&&r.kind==='Straße'&&number)).map(r=>r.kind==='Straße'&&!number?{...r,name:r.name.replace(/ \(Nr.*$/,'')}:r)
  .sort((a,b)=>a.rank-b.rank||a.name.length-b.name.length).slice(0,25);
}
async function addressSearch(e){
 e.preventDefault();
 const q=el('queryAT').value.trim(),box=el('matches');
 if(q.length<2)return;
 const job=++searchJob,local=localMatches(q);
 const hasNumber=/\d/.test(q);
 const split=splitPlaceQuery(q);
 const groups=hasNumber?[[],local,[],[],[]]:[local,[],[],[],[]];
 if(split)groups.unshift([]);
 renderHits(box,groups,true);
 el('searchAT').disabled=true;
 const safe=p=>p.catch(()=>[]);
 const tasks=[
  safe(bevAddresses(q)).then(r=>{const o=split?1:0,parcels=r.filter(x=>x.parcel);groups[o]=parcels.concat(hasNumber?r.filter(x=>!x.parcel):groups[o]);if(!hasNumber)groups[o+3]=r.filter(x=>!x.parcel)}),
  safe(geocode(q)).then(r=>{groups[split?3:2]=r}),
  ...(split?[safe(streetSearch(split)).then(r=>{groups[0]=r})]:[]),
  ...(hasNumber||split?[]:[safe(osmPlaces(q)).then(r=>{groups[1]=r})])
 ].map(t=>t.then(()=>{if(job===searchJob)renderHits(box,groups,true)}));
 await Promise.all(tasks);
 if(job===searchJob){renderHits(box,groups,false);sharedSearchDone(groups)}
 el('searchAT').disabled=false;
}
