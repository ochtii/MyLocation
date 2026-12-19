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
  placeIndex.push({name,key:foldName(name),kind:'Gemeinde',detail:[dist!=='–'?dist.replace(/^Wien /,'Wien · '):'',stateNames[id[0]]||''].filter(Boolean).join(' · '),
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
function openHit(r){
 for(const id of ['lookup','tools'])el(id).close();
 if(!live&&!el('loc').disabled){showFix(r.lat,r.lon,null);map.setView([r.lat,r.lon],r.zoom||17,{animate:false})}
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
function suggestPlaces(){
 const q=el('queryAT').value.trim();
 searchJob++;
 if(q.length<2){el('matches').textContent='';return}
 renderHits(el('matches'),[localMatches(q)],false);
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
async function bevAddresses(q){
 if(!/\d/.test(q)&&q.split(/\s+/).length<2)return [];
 const result=await jsonAt(addressURL+encodeURIComponent(q)+'&layers=ADR');
 return result.data.features.filter(f=>f.geometry&&Number.isFinite(f.geometry.coordinates[0])).map(f=>{
  const [x,y]=f.geometry.coordinates;
  return {name:f.properties.name,kind:'Adresse',detail:'BEV-Adressregister',lat:y,lon:x,zoom:18};
 });
}
async function addressSearch(e){
 e.preventDefault();
 const q=el('queryAT').value.trim(),box=el('matches');
 if(q.length<2)return;
 const job=++searchJob,local=localMatches(q);
 const hasNumber=/\d/.test(q);
 const groups=hasNumber?[[],local,[],[]]:[local,[],[],[]];
 renderHits(box,groups,true);
 el('searchAT').disabled=true;
 const safe=p=>p.catch(()=>[]);
 const tasks=[
  safe(bevAddresses(q)).then(r=>{groups[hasNumber?0:3]=r}),
  safe(geocode(q)).then(r=>{groups[2]=r}),
  ...(hasNumber?[]:[safe(osmPlaces(q)).then(r=>{groups[1]=r})])
 ].map(t=>t.then(()=>{if(job===searchJob)renderHits(box,groups,true)}));
 await Promise.all(tasks);
 if(job===searchJob)renderHits(box,groups,false);
 el('searchAT').disabled=false;
}
