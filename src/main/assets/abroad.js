// Municipality, district and region outside Austria (12 countries), separate from the Austrian
// data and functions. Country outlines are bundled (countries.js); the municipality file of a
// country is downloaded on first use (Native.abroad, cached on the device) from data/abroad/<CC>.json.gz,
// built by scripts/geo/abroad.py from Eurostat GISCO LAU/NUTS 2024 and, for CZ/SK/HU/CH districts, OSM.
const abroadData={},abroadWaits=new Map(),abroadFailed={};let abroadSeq=0,abroadHere=null,abroadShapes=null,abroadWanted=null;
const abroadNf=v=>v.toLocaleString('de-AT',{maximumFractionDigits:v<10?2:0});
function abroadRing(r){
 // 1e-4 degree deltas → absolute [x,y] in 1e-4 degrees plus bounds.
 let u=0,v=0,a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;const out=new Int32Array(r.length);
 for(let i=0;i<r.length;i+=2){u+=r[i];v+=r[i+1];out[i]=u;out[i+1]=v;a=Math.min(a,u);b=Math.min(b,v);c=Math.max(c,u);d=Math.max(d,v)}
 return {p:out,box:[a,b,c,d]};
}
function abroadInside(rings,x,y){
 let hit=false;
 for(const {p:r} of rings)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)
  if((r[i+1]>y)!==(r[j+1]>y)&&x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])hit=!hit;
 return hit;
}
function abroadBox(rings){
 let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
 for(const {box:[p,q,r,s]} of rings){a=Math.min(a,p);b=Math.min(b,q);c=Math.max(c,r);d=Math.max(d,s)}
 return [a,b,c,d];
}
// Countries whose (buffered) outline contains the point.
function abroadCandidates(y,x){
 if(typeof abroadCountries!=='object')return [];
 abroadShapes??=abroadCountries.map(([cc,name,box,rings])=>({cc,name,box,rings:rings.map(abroadRing)}));
 const X=x*1e4,Y=y*1e4;
 return abroadShapes.filter(c=>x>=c.box[0]&&x<=c.box[2]&&y>=c.box[1]&&y<=c.box[3]&&abroadInside(c.rings,X,Y)).map(c=>c.cc);
}
function abroadLoad(cc){
 if(abroadData[cc])return Promise.resolve(abroadData[cc]);
 if(abroadData['wait'+cc])return abroadData['wait'+cc];
 const job=new Promise(resolve=>{
  if(!window.Native||!Native.abroad){resolve(null);return}
  const id=++abroadSeq,t=setTimeout(()=>abroadResult(id,null),60000);
  abroadWaits.set(id,b64=>{
   clearTimeout(t);abroadWaits.delete(id);
   try{
    const d=JSON.parse(Geo.utf8(Geo.unpack(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)))));
    d.towns=d.towns.map(([gid,name,pop,km2,up,low,rings])=>{const r=rings.map(abroadRing);return {gid,name,pop,km2,up,low,rings:r,box:abroadBox(r)}});
    d.pop=d.towns.reduce((s,t)=>s+t.pop,0);d.km2=d.towns.reduce((s,t)=>s+t.km2,0);
    abroadData[cc]=d;resolve(d);
   }catch(e){resolve(null)}
  });
  try{Native.abroad(id,cc)}catch(e){abroadResult(id,null)}
 }).finally(()=>delete abroadData['wait'+cc]);
 abroadData['wait'+cc]=job;
 return job;
}
function abroadResult(id,b64){
 const done=abroadWaits.get(id);if(!done)return;
 if(!b64){abroadWaits.delete(id);done(null);return}
 done(b64);
}
function abroadNearest(d,X,Y,limit){
 // Point in a gap of the generalised boundaries: nearest municipality edge within limit.
 let best=null,dist=limit*limit;const k=Math.cos(Y/1e4*Math.PI/180);
 for(const t of d.towns){
  const [a,b,c,e]=t.box;
  if(X<a-limit/k||X>c+limit/k||Y<b-limit||Y>e+limit)continue;
  for(const {p:r} of t.rings)for(let i=2;i<r.length;i+=2){
   const ax=r[i-2],ay=r[i-1],u=(r[i]-ax)*k,v=r[i+1]-ay,p=(X-ax)*k,q=Y-ay;
   const s=Math.max(0,Math.min(1,(u*p+v*q)/(u*u+v*v||1))),dd=(p-u*s)**2+(q-v*s)**2;
   if(dd<dist){dist=dd;best=t}
  }
 }
 return best;
}
// Synchronous lookup with the loaded countries. Starts loading missing ones; returns
// {state:'loading'} while a candidate is still missing, null outside all known countries.
function abroadAt(y,x){
 const ccs=abroadCandidates(y,x);
 if(!ccs.length)return null;
 const X=Math.round(x*1e4),Y=Math.round(y*1e4);let missing=false,failed=false,near=null;
 for(const cc of ccs){
  const d=abroadData[cc];
  if(!d){
   missing=true;
   if(Date.now()-(abroadFailed[cc]||0)>60000)abroadLoad(cc).then(v=>{if(!v)abroadFailed[cc]=Date.now();abroadRefresh()});
   else failed=true;
   continue;
  }
  for(const t of d.towns){
   const [a,b,c,e]=t.box;
   if(X<a||X>c||Y<b||Y>e||!abroadInside(t.rings,X,Y))continue;
   return abroadInfo(d,t,false);
  }
  if(!near){const n=abroadNearest(d,X,Y,15);if(n)near={d,t:n}}
 }
 if(missing)return {state:failed?'failed':'loading',ccs};
 return near?abroadInfo(near.d,near.t,true):null;
}
function abroadInfo(d,t,approx){
 const level=(l,i)=>l&&i>=0?{label:l.label,name:l.list[i][0],pop:l.list[i][1],km2:l.list[i][2]}:null;
 return {state:'ok',cc:d.cc,country:d.name,data:d,town:t,approx,up:level(d.up,t.up),low:level(d.low,t.low)};
}
const abroadFlag=cc=>String.fromCodePoint(...[...cc].map(c=>0x1f1a5+c.charCodeAt(0)));
function abroadDistrictText(r){
 if(!r)return '–';
 if(r.state==='loading')return 'Daten werden geladen …';
 if(r.state==='failed')return 'Daten nicht verfügbar';
 return r.low?.name||r.town.name;
}
// Main card: the two fact cells show the lower and upper level of the country.
function abroadApply(r){
 abroadHere=r?.state==='ok'?r:null;
 if(!r)abroadWanted=null;
 const cell=sel=>document.querySelector('.facts .'+sel+' small');
 if(!r){cell('district').textContent='Bezirk';cell('state').textContent='Bundesland';return}
 if(r.state!=='ok'){cell('district').textContent='Gemeinde';cell('state').textContent='Land';set('district',abroadDistrictText(r));set('state','–');return}
 cell('district').textContent=r.low?r.low.label:'Gemeinde';
 cell('state').textContent=r.up?r.up.label:'Land';
 set('district',abroadDistrictText(r));
 set('state',abroadFlag(r.cc)+' '+(r.up?r.up.name:r.country));
}
// Called by showFix and live updates for points outside Austria.
function abroadShow(y,x){
 const r=abroadAt(y,x);
 abroadApply(r);
 abroadWanted=r?[y,x]:null;
 return r;
}
function abroadRefresh(){
 if(!point||!abroadWanted||abroadWanted[0]!==point[0]||abroadWanted[1]!==point[1])return;
 const r=abroadAt(...point);
 if(r?.state==='loading')return;
 abroadApply(r);
 if(el('abroadView')?.open&&r?.state==='ok')abroadDetails();
}
function abroadFacts(label,pop,km2,approx){
 const lines=[];
 if(pop)lines.push(abroadNf(pop)+' Einwohner');
 if(km2)lines.push((approx?'≈ ':'')+abroadNf(km2)+' km²'+(pop?' · '+abroadNf(Math.round(pop/km2))+' Einw./km²':''));
 return field(label,lines.join('\n')||'–');
}
// Neighbouring municipalities: the GISCO coverage shares its vertices between neighbours.
function abroadNeighbors(r){
 const own=new Set(),t=r.town,[a,b,c,e]=t.box,out=[];
 for(const {p} of t.rings)for(let i=0;i<p.length;i+=2)own.add(p[i]*1e7+p[i+1]);
 for(const o of r.data.towns){
  if(o===t||o.box[0]>c||o.box[2]<a||o.box[1]>e||o.box[3]<b)continue;
  let shared=0;
  for(const {p} of o.rings){for(let i=0;i<p.length&&shared<2;i+=2)if(own.has(p[i]*1e7+p[i+1]))shared++;if(shared>=2)break}
  if(shared>=2)out.push(o.name);
 }
 return out.sort((p,q)=>p.localeCompare(q,'de'));
}
function abroadDetails(){
 const r=abroadHere;if(!r||!point)return;
 const [y,x]=point,list=el('abroadFields'),t=r.town;
 const street=el('street').textContent,city=el('city').textContent;
 const neighbors=abroadNeighbors(r);
 list.replaceChildren(
  field('Adresse',addressText?addressText.split(', ').join('\n'):street+(city?'\n'+city:'')),
  heading('Verwaltung'),
  field('Land',r.country),
  ...(r.up?[field(r.up.label,r.up.name)]:[]),
  ...(r.low?[field(r.low.label,r.low.name)]:[]),
  field('Gemeinde · Kennzahl',t.name+' · '+t.gid.replace(/^[A-Z]{2}_/,'')+(r.approx?'\nPunkt liegt nahe der Gemeindegrenze, Zuordnung unsicher.':'')),
  heading('Steckbrief'),
  abroadFacts('Gemeinde '+t.name,t.pop,t.km2),
  ...(r.low?[abroadFacts(r.low.label+' '+r.low.name,r.low.pop,r.low.km2)]:[]),
  ...(r.up?[abroadFacts(r.up.label+' '+r.up.name,r.up.pop,r.up.km2)]:[]),
  abroadFacts(r.country,r.data.pop,r.data.km2),
  heading('Nachbargemeinden'),
  field(neighbors.length+' Gemeinden',neighbors.join(', ')||'–'),
  heading('Koordinaten'),
  field('Dezimalgrad',y.toFixed(6)+', '+x.toFixed(6),true),
  field('Grad, Minuten, Sekunden',dms(y,'N','S')+'\n'+dms(x,'E','W'),true),
  field('UTM · WGS 84',utm(y,x),true));
 const v=el('abroadView');
 if(!v.open){v.showModal();v.scrollTop=0}
}
