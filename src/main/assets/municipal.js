// Steckbrief figures for state, district, municipality and cadastral municipality, and the list of
// neighbouring municipalities with their Katastralgemeinden (kg.js from the BEV boundaries,
// population from profiles.js).
const nf=(v,d=0)=>v.toLocaleString('de-AT',{maximumFractionDigits:d,minimumFractionDigits:d});
let kgByTown=null,kgByNr=null;
function kgIndex(){
 if(kgByTown||typeof kgData!=='object')return;
 kgByTown=new Map();kgByNr=new Map();
 for(const k of kgData.kg){
  kgByNr.set(k[0],k);
  if(!kgByTown.has(k[2]))kgByTown.set(k[2],[]);
  kgByTown.get(k[2]).push(k);
 }
 for(const list of kgByTown.values())list.sort((a,b)=>a[1].localeCompare(b[1],'de'));
}
const kgLabel=k=>k[1]+' ('+k[0]+')';
// "2 040 914 Einwohner · +10,9 % seit 2016\n414,65 km² · 4 922 Einw./km²"
function figureText(pop,old,km2,approx=false){
 const lines=[];
 const [year,oldYear]=typeof townProfiles==='object'?townProfiles.year:[];
 if(pop)lines.push(nf(pop)+' Einwohner'+(old?' · '+(pop>=old?'+':'−')+nf(Math.abs(pop-old)/old*100,1)+' % seit '+oldYear:''));
 if(km2)lines.push((approx?'≈ ':'')+nf(km2,km2<10?2:1)+' km²'+(pop?' · '+nf(pop/km2)+' Einw./km²':''));
 return lines.join('\n')||'–';
}
function ringArea(ring){
 // Spherical polygon area of [lon,lat] pairs in km².
 const R=6371.0088,rad=Math.PI/180;let a=0;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++)a+=(ring[i][0]-ring[j][0])*rad*(2+Math.sin(ring[j][1]*rad)+Math.sin(ring[i][1]*rad));
 return Math.abs(a*R*R/2);
}
// Rows for the state and the district of the point (the municipality has its own rows).
function areaFacts(id,name,code){
 const out=[],data=typeof townProfiles==='object'?townProfiles:null,kgd=typeof kgData==='object'?kgData:null;
 if(!data||!kgd||!id||id==='–')return out;
 const gkz=mergedTowns[id]||id,state=gkz[0];
 let pop=0,old=0;
 for(const [g,[n,o]] of Object.entries(data.pop))if(g[0]===state){pop+=n;old+=o||0}
 const bl=kgd.bl[state];
 out.push(field('Bundesland '+(bl?.[0]||stateNames[state]),figureText(pop,old,bl?.[1])));
 if(state==='9'){
  // Vienna: Gemeindebezirk population from the district rows, area from the district outline.
  const row=data.wien?.[code];
  const a=areas.find(([n])=>n===name);
  const km2=a?a[2].reduce((s,r)=>s+ringArea(r),0):null;
  if(row||km2)out.push(field('Bezirk '+name.replace(/^Wien /,''),figureText(row?.[0],row?.[1],km2,true)));
  return out;
 }
 const bkz=kgd.gem[gkz]?.[1];
 if(bkz){
  let bp=0,bo=0;
  for(const [g,v] of Object.entries(kgd.gem))if(v[1]===bkz&&data.pop[g]){bp+=data.pop[g][0];bo+=data.pop[g][1]||0}
  out.push(field('Bezirk '+name,figureText(bp,bo,kgd.bez[bkz]?.[1])));
 }
 return out;
}
// The cadastral municipality at the point, once the cadastre query names it.
function kgFacts(nr,gkz){
 kgIndex();
 const box=el('kgFacts');if(!box)return;
 const k=kgByNr?.get(String(nr).padStart(5,'0'));
 if(!k){box.hidden=true;return}
 const town=kgData.gem[k[2]];
 box.hidden=false;
 box.replaceChildren(field('Katastralgemeinde '+kgLabel(k),nf(k[3],k[3]<10?2:1)+' km²'+(town?' · '+nf(k[3]/town[2]*100,0)+' % der Gemeinde '+town[0]:'')+
  '\nEinwohnerzahlen je Katastralgemeinde veröffentlicht Statistik Austria nicht.'));
}
function distanceToTown(y,x,gkz){
 let best=Infinity;const scale=Math.cos(y*Math.PI/180);
 for(const [key,,poly] of municipalities){
  if((mergedTowns[key]||key)!==gkz)continue;
  for(const r of poly){
   const ring=townRing(r);
   for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i],u=(c-a)*scale,v=d-b,p=(a-x)*scale,q=b-y;
    const t=Math.max(0,Math.min(1,-(u*p+v*q)/(u*u+v*v||1)));
    best=Math.min(best,(p+u*t)**2+(q+v*t)**2);
   }
  }
 }
 return Number.isFinite(best)?Math.sqrt(best)*111195:null;
}
// Own municipality's KGs, then every neighbouring municipality with distance and its KGs.
function townNeighbors(y,x,id){
 kgIndex();
 const gkz=mergedTowns[id]||id,me=typeof kgData==='object'?kgData.gem[gkz]:null;
 if(!me||gkz[0]==='9')return [];
 const own=kgByTown.get(gkz)||[];
 const box=document.createElement('div'),head=document.createElement('small');box.className='neighborBox townBox';
 head.textContent='Nachbargemeinden · Luftlinie zur Gemeindegrenze';box.append(head);
 const rows=me[3].map(g=>[g,kgData.gem[g],distanceToTown(y,x,g)]).filter(r=>r[1])
  .sort((a,b)=>(a[2]??1e9)-(b[2]??1e9)||a[1][0].localeCompare(b[1][0],'de'));
 for(const [g,info,meters] of rows){
  const row=document.createElement('div'),top=document.createElement('div'),name=document.createElement('span'),dist=document.createElement('strong'),kgs=document.createElement('small');
  row.className='townRow';top.className='townTop';name.className='nbName';
  name.textContent=info[0]+(g[0]!==gkz[0]?' · '+(kgData.bl[g[0]]?.[0]||''):info[1]!==me[1]?' · Bezirk '+(kgData.bez[info[1]]?.[0]||''):'');
  dist.textContent=meters===null?'–':meters<10000?nf(Math.round(meters))+' m':nf(meters/1000,1)+' km';
  const list=kgByTown.get(g)||[];
  kgs.textContent=list.length?(list.length===1?'KG ':list.length+' KG: ')+list.map(kgLabel).join(', '):'';
  top.append(name,dist);row.append(top,kgs);box.append(row);
 }
 if(!rows.length)box.append('Keine Nachbargemeinden gefunden.');
 return [field('Katastralgemeinden von '+me[0],own.length?own.map(k=>kgLabel(k)+' · '+nf(k[3],k[3]<10?2:1)+' km²').join('\n'):'–'),box];
}
