// Zwangsversteigerungen from the courts' Ediktsdatei (edikte.justiz.gv.at). One result list per
// federal state; each auction is placed roughly by postcode (Statistik Austria list in plz.js) and
// exactly on request by cadastral municipality and parcel number from the edict (BEV search).
const edictBase='https://edikte.justiz.gv.at/edikte/ex/exedi3.nsf/';
const euro=v=>Number.isFinite(v)?unit(v,' €',0):'–';
// Set the map point (as the search does); false during a live tour.
function placeAt(lat,lon,zoom=18){
 cancelLocate();
 if(!live){showFix(lat,lon,null);map.setView([lat,lon],zoom,{animate:false});return true}
 map.setView([lat,lon],zoom);notice('Während der Live-Tour bleibt der Punkt beim GPS.');
 return false;
}
let auctions=null,auctionsTime=0,auctionsLoading=null,auctionLayer=null,auctionShown=false,auctionCurrent=null;
const edictCache=new Map();
function edictText(data){
 const b=bytes(data);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch(e){return new TextDecoder('windows-1252').decode(b)}
}
function auctionGroup(text){
 const t=text.toLowerCase();
 if(/gewerb|superädifikat|baurecht|stellplatz|garage|sonstig/.test(t))return 'sonst';
 if(/wohnung|wohnungseigentum|maisonette|garconniere/.test(t))return 'wohnung';
 if(/haus|villa|bauernhof/.test(t))return 'haus';
 if(/liegenschaft|grund|wald|acker|wiese|landw/.test(t))return 'grund';
 return 'sonst';
}
const groupNames={haus:'Haus',wohnung:'Wohnung',grund:'Grundstück',sonst:'Sonstiges'};
const groupColors={haus:'#c13d0e',wohnung:'#2b6cb0',grund:'#2f855a',sonst:'#6b6b6b'};
let townCentres=null;
function townCentre(id){
 if(!townCentres){townCentres=new Map();for(const p of buildPlaceIndex())if(p.id&&!townCentres.has(p.id))townCentres.set(p.id,p)}
 return townCentres.get(id)||null;
}
// "1150 Wien Beispielgasse 2" or "8354 St. Anna am Aigen Hügelweg 7": coarse point and the place name.
function auctionPlace(text){
 const m=text.match(/^(\d{4})\s+(.*)$/);
 if(!m)return null;
 const [,plz,rest]=m,key=foldName(rest);
 if(/^1\d\d0$/.test(plz)&&key.startsWith('wien')){
  const n=Number(plz.slice(1,3));
  const a=areas.find(([name])=>new RegExp('^Wien '+n+'\\.').test(name));
  if(a){const [,[w,s,e,nn]]=a;return {plz,town:'Wien',street:rest.replace(/^Wien\s*/,''),lat:(s+nn)/2,lon:(w+e)/2,exact:false}}
 }
 const ids=plzTowns[plz]||[];
 let best=null;
 for(const id of ids){
  const c=townCentre(id);if(!c)continue;
  if(key.startsWith(c.key)){if(!best||c.key.length>best.key.length)best=c}
 }
 const pick=best||ids.map(townCentre).find(Boolean);
 if(!pick)return null;
 // Street: the words after the place name ("St." in the edict is "Sankt" in the list).
 let street=rest;
 if(best){const w=rest.split(' ');for(let k=1;k<=w.length;k++)if(foldName(w.slice(0,k).join(' '))===best.key){street=w.slice(k).join(' ');break}}
 return {plz,town:best?best.name:pick.name,street,lat:pick.lat,lon:pick.lon,exact:false};
}
function parseAuctionList(html){
 const doc=new DOMParser().parseFromString(html,'text/html'),out=[];
 for(const tr of doc.querySelectorAll('tr')){
  const a=tr.querySelector('a[href*="alldoc/"]'),cells=tr.querySelectorAll('td');
  const id=a?.getAttribute('href').match(/alldoc\/([0-9a-f]{32})/)?.[1];
  if(!id||cells.length<4)continue;
  const link=a.textContent.trim(),kind=link.replace(/\s*\(.*$/,''),date=link.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  const parts=cells[2].innerHTML.split(/<br\s*\/?>/i).map(h=>{const t=document.createElement('div');t.innerHTML=h;return t.textContent.replace(/\s+/g,' ').trim()});
  const title=cells[3].textContent.replace(/\s+/g,' ').trim(),category=parts[1]||'';
  out.push({id,kind,when:date?new Date(+date[3],date[2]-1,+date[1]).getTime():null,place:parts[0]||'',category,title,
   group:auctionGroup(category||title),url:edictBase+'alldoc/'+id+'!OpenDocument'});
 }
 return out;
}
// All nine states in parallel; the list is kept for three hours.
function loadAuctions(force=false){
 if(auctions&&!force&&Date.now()-auctionsTime<3*3600e3)return Promise.resolve(auctions);
 if(auctionsLoading)return auctionsLoading;
 const today=new Date();today.setHours(0,0,0,0);
 auctionsLoading=Promise.all([0,1,2,3,4,5,6,7,8].map(n=>download(edictBase+'suchedi?SearchView&subf=eex&SearchOrder=4&SearchMax=4999&retfields=&ftquery=&query='+
  encodeURIComponent('([BL]=('+n+'))')).then(d=>parseAuctionList(edictText(d))).catch(()=>null))).then(lists=>{
  auctionsLoading=null;
  if(lists.every(l=>l===null))throw Error('Ediktsdatei nicht erreichbar');
  const seen=new Set(),out=[];
  for(const a of lists.flat()){
   if(!a||seen.has(a.id))continue;seen.add(a.id);
   if(!/^(Versteigerung|Verschiebung)/.test(a.kind)||(a.when&&a.when<today.getTime()))continue;
   const p=auctionPlace(a.place);if(!p)continue;
   // Spread auctions of the same place a little so their markers stay tappable.
   let h=0;for(const c of a.id)h=(h*31+c.charCodeAt(0))>>>0;
   Object.assign(a,p,{lat:p.lat+((h&255)/255-.5)*.006,lon:p.lon+(((h>>8)&255)/255-.5)*.009});
   out.push(a);
  }
  auctions=out;auctionsTime=Date.now();
  return out;
 },e=>{auctionsLoading=null;throw e});
 return auctionsLoading;
}
function auctionOrigin(){return point?L.latLng(point[0],point[1]):map.getCenter()}
function auctionFiltered(){
 const group=el('auctionKind').value,radius=Number(el('auctionRadius').value),o=auctionOrigin();
 return (auctions||[]).filter(a=>group==='alle'||a.group===group).map(a=>Object.assign(a,{dist:o.distanceTo([a.lat,a.lon])}))
  .filter(a=>!radius||a.dist<=radius*1000).sort((x,y)=>x.dist-y.dist);
}
const dayText=t=>t?new Date(t).toLocaleDateString('de-AT',{weekday:'short',day:'numeric',month:'numeric',year:'numeric'}):'Termin offen';
function renderAuctions(){
 const list=el('auctionList'),rows=auctionFiltered();list.textContent='';
 for(const a of rows.slice(0,150)){
  const b=document.createElement('button'),t=document.createElement('strong'),s=document.createElement('small');
  b.className='searchHit';b.style.borderLeft='5px solid '+groupColors[a.group];
  t.textContent=(a.category||groupNames[a.group])+' · '+a.town;
  s.textContent=[dayText(a.when)+(a.kind==='Verschiebung'?' (verschoben)':''),unit(a.dist/1000,' km',a.dist<1e4?1:0),a.title].filter(Boolean).join(' · ');
  b.append(t,s);b.onclick=()=>openAuction(a);list.append(b);
 }
 set('auctionCount',rows.length?rows.length+(rows.length===1?' Versteigerung':' Versteigerungen')+(rows.length>150?', die nächsten 150 als Liste':'')+' · ab '+(point?'Kartenpunkt':'Kartenmitte'):'Keine Versteigerung in diesem Umkreis.');
 if(auctionShown)drawAuctionMarkers();
}
async function openAuctions(){
 el('tools').close();
 el('auctionView').showModal();
 if(auctions&&Date.now()-auctionsTime<3*3600e3){renderAuctions();return}
 el('auctionList').textContent='';
 set('auctionCount','Ediktsdatei wird geladen …');el('auctionRetry').hidden=true;
 try{await loadAuctions(true);set('auctionStand','Stand '+new Date(auctionsTime).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})+' · '+auctions.length+' kommende Versteigerungen in Österreich');renderAuctions()}
 catch(e){set('auctionCount','Die Ediktsdatei ist gerade nicht erreichbar.');el('auctionRetry').hidden=false}
}
function drawAuctionMarkers(){
 if(!auctionLayer)auctionLayer=L.layerGroup();
 auctionLayer.clearLayers();
 for(const a of auctionFiltered())
  L.circleMarker([a.lat,a.lon],{radius:8,color:'white',weight:2,fillColor:groupColors[a.group],fillOpacity:.9})
   .on('click',()=>openAuction(a)).addTo(auctionLayer);
 auctionLayer.addTo(map);
}
function toggleAuctionMap(){
 auctionShown=!auctionShown;
 if(auctionShown){drawAuctionMarkers();el('auctionView').close();const o=auctionOrigin();map.setView(o,Math.min(map.getZoom(),Number(el('auctionRadius').value)>50?8:10))}
 else if(auctionLayer)auctionLayer.remove();
 el('auctionMapBtn').textContent=auctionShown?'Von der Karte nehmen':'Auf der Karte zeigen';
}
// Edict page: rows of "label: value", uploads as links.
function parseEdict(html){
 const doc=new DOMParser().parseFromString(html,'text/html'),fields=new Map(),links=[];
 const head=doc.querySelector('.page-header h1 small, .page-header h1')?.textContent.replace(/\s+/g,' ').trim()||'';
 for(const row of doc.querySelectorAll('div.row')){
  const label=row.querySelector('span.col-sm-3')?.textContent.replace(/:\s*$/,'').trim(),value=row.querySelector('p.col-sm-9');
  if(!label||!value)continue;
  const v=value.cloneNode(true);v.querySelectorAll('br').forEach(b=>b.replaceWith('\n'));
  const text=v.textContent.split('\n').map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
  if(!fields.has(label))fields.set(label,text);
  if(/gutachten|plan|grundriss|foto|anlage/i.test(label))
   value.querySelectorAll('a[href]').forEach((a,i)=>{
    const href=a.getAttribute('href');if(!href||!/^\/edikte\//.test(href))return;
    const name=a.textContent.replace(/\s+/g,' ').trim()||a.getAttribute('title')||label;
    links.push([/foto/i.test(label)?'Foto '+(i+1):name.length>3?name:label,'https://edikte.justiz.gv.at'+href]);
   });
 }
 const num=s=>{const m=(s||'').match(/\d[\d.]*(,\d+)?/);return m?Number(m[0].replace(/\./g,'').replace(',','.')):null};
 const get=(...keys)=>{for(const k of keys){const v=fields.get(k);if(v)return v}return ''};
 const kg=get('Grundbuch'),gst=get('Grundstücksnr.','Grundstücksnr','Grundstücksnummer');
 return {head,fields,links,court:get('Dienststelle').replace(/\s*\(\d+\)$/,''),file:get('Aktenzeichen'),
  when:get('Neuer Versteigerungstermin','Versteigerungstermin').replace(/^am\s+/,''),where:get('Neuer Ort','Versteigerungsort'),
  visit:get('Besichtigungszeit'),kgNr:kg.match(/\d{5}/)?.[0]||'',kgName:kg.replace(/^\d+\s*/,''),ez:get('EZ'),
  gst:gst.match(/^\.?\d+(\/\d+)?/)?.[0]||'',street:get('Liegenschaftsadresse'),town:get('PLZ/Ort'),category:get('Kategorie(n)'),
  description:[...fields].find(([k])=>k.startsWith('Beschreibung'))?.[1]||'',plot:num(get('Grundstücksgröße')),living:num(get('Objektgröße')),
  estimate:num(get('Schätzwert')),minimum:num(get('Geringstes Gebot')),deposit:num(get('Vadium')),notes:get('Sonstige Hinweise')};
}
async function edictDetails(a){
 if(edictCache.has(a.id))return edictCache.get(a.id);
 const e=parseEdict(edictText(await download(a.url)));
 edictCache.set(a.id,e);
 return e;
}
// Detail sections: label/value rows, long texts as paragraphs.
function auctionSection(box,title,rows){
 rows=rows.filter(r=>r[1]);if(!rows.length)return;
 box.append(heading(title));
 const list=document.createElement('div');list.className='kv';
 for(const [k,v] of rows){const l=document.createElement('small'),t=document.createElement('span');l.textContent=k;t.textContent=v;list.append(l,t)}
 box.append(list);
}
function auctionText(box,title,text){
 if(!text)return;
 box.append(heading(title));
 const p=document.createElement('div');p.className='auctionText';p.textContent=text;box.append(p);
 if(text.length>280){
  p.classList.add('clamped');
  const more=document.createElement('button');more.className='moreText';more.textContent='Mehr anzeigen';
  more.onclick=()=>{const c=p.classList.toggle('clamped');more.textContent=c?'Mehr anzeigen':'Weniger anzeigen'};
  box.append(more);
 }
}
// "Langgutachten (pdf) (43457 KB)" -> name, "PDF · 42,4 MB"
function auctionDoc(name){
 let size='',type='';
 name=name.replace(/\(\s*([\d.,]+)\s*KB\s*\)/i,(m,k)=>{const kb=Number(k.replace(/\./g,'').replace(',','.'));size=kb>=1024?unit(kb/1024,' MB',1):unit(kb,' KB',0);return ''});
 name=name.replace(/\(\s*(pdf|jpe?g|png|tiff?|docx?)\s*\)/i,(m,t)=>{type=t.toUpperCase();return ''});
 return [name.replace(/\s+/g,' ').trim(),[type,size].filter(Boolean).join(' · ')];
}
const docIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>',
 photoIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4l2-2h4l2 2h4v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
function auctionDocs(e){
 const links=el('auctionLinks'),photos=el('auctionPhotos');links.textContent='';photos.textContent='';
 for(const [raw,url] of e.links){
  const l=document.createElement('a');l.href=url;
  if(/^Foto \d+$/.test(raw)){l.className='photoChip';l.innerHTML=photoIcon;l.append(raw.replace('Foto ',''));l.setAttribute('aria-label',raw);photos.append(l);continue}
  const [name,meta]=auctionDoc(raw),t=document.createElement('span'),n=document.createElement('strong'),m=document.createElement('small');
  l.className='docRow';l.innerHTML=docIcon;n.textContent=name||'Dokument';m.textContent=meta;t.append(n);if(meta)t.append(m);l.append(t);links.append(l);
 }
 if(photos.childNodes.length)photos.prepend(Object.assign(document.createElement('small'),{textContent:'Fotos'}));
 el('auctionDocs').hidden=!e.links.length;
}
function auctionPrice(e){
 const box=el('auctionPrice');box.textContent='';
 if(!e.estimate&&!e.minimum){box.hidden=true;return}
 const big=document.createElement('div');big.className='bigPrice';
 big.append(Object.assign(document.createElement('small'),{textContent:'Schätzwert'}),Object.assign(document.createElement('b'),{textContent:e.estimate?euro(e.estimate):'–'}));
 box.append(big);
 const sub=[];
 if(e.minimum)sub.push(['Geringstes Gebot',euro(e.minimum)+(e.estimate?' ('+Math.round(e.minimum/e.estimate*100)+' %)':'')]);
 if(e.deposit)sub.push(['Vadium',euro(e.deposit)]);
 for(const [k,v] of sub){const r=document.createElement('div');r.className='priceRow';r.append(Object.assign(document.createElement('small'),{textContent:k}),Object.assign(document.createElement('span'),{textContent:v}));box.append(r)}
 box.hidden=false;
}
async function openAuction(a){
 auctionCurrent=a;
 if(el('auctionView').open)el('auctionView').close();
 const badge=el('auctionBadge');badge.textContent=a.category||groupNames[a.group];badge.style.background=groupColors[a.group];
 set('auctionTitle',a.place||a.title||a.town);
 set('auctionSub',[a.place&&a.title&&a.title!==badge.textContent?a.title:'',dayText(a.when),unit(a.dist/1000,' km',a.dist<1e4?1:0)+' entfernt'].filter(Boolean).join(' · '));
 el('auctionPrice').hidden=true;el('auctionDocs').hidden=true;
 tiles('auctionTiles',[]);
 const box=el('auctionFields');box.textContent='Edikt wird geladen …';
 const edict=el('auctionEdict');edict.href=a.url;
 el('auctionReport').disabled=true;
 el('auctionDetail').showModal();el('auctionDetail').scrollTop=0;
 try{
  const e=await edictDetails(a);
  if(auctionCurrent!==a)return;
  a.edict=e;
  auctionPrice(e);
  const t=[];
  if(e.living)t.push([/wohn/i.test(e.category+a.category)?'Wohnfläche':'Nutzfläche',unit(e.living,' m²',e.living<100?1:0)]);
  if(e.plot)t.push(['Grundstück',unit(e.plot,' m²',0)]);
  if(e.estimate&&e.living)t.push(['Schätzwert je m²',unit(e.estimate/e.living,' €/m²',0)]);
  else if(e.estimate&&e.plot)t.push(['Schätzwert je m² Grund',unit(e.estimate/e.plot,' €/m²',0)]);
  if(t.length%2)t.push(['Entfernung',unit(a.dist/1000,' km',1)]);
  tiles('auctionTiles',t);
  box.textContent='';
  auctionSection(box,'Termin',[['Datum',e.when||dayText(a.when)],['Ort',e.where],['Besichtigung',e.visit]]);
  auctionSection(box,'Objekt',[['Adresse',[e.street,e.town].filter(Boolean).join(', ')],['Kategorie',e.category],
   ['Grundbuch',e.kgNr?'KG '+e.kgNr+' '+e.kgName+(e.ez?'\nEZ '+e.ez:'')+(e.gst?' · Gst. '+e.gst:''):''],['Gericht',e.court],['Aktenzeichen',e.file]]);
  auctionText(box,'Beschreibung',e.description);
  auctionText(box,'Hinweise',e.notes);
  auctionDocs(e);
 }catch(err){if(auctionCurrent===a)box.textContent='Das Edikt konnte nicht geladen werden. Über „Edikt öffnen“ im Browser ansehen.'}
 el('auctionReport').disabled=false;
}
// Exact point: the parcel from the edict (KG + Gst.), else the address, else the postcode place.
async function locateAuction(a){
 const e=a.edict;
 if(a.exact)return [a.lat,a.lon];
 const found=f=>{const c=bevCentre(f.geometry);return c&&c.every(Number.isFinite)?c:null};
 try{
  if(e?.kgNr&&e.gst){
   const hit=(await bevQuery(e.kgNr+' '+e.gst)).find(f=>Number(f.properties.objectType)===5);
   const c=hit&&found(hit);if(c){Object.assign(a,{lat:c[0],lon:c[1],exact:true});return c}
  }
  if(e?.street){
   const hit=(await bevQuery(e.street+' '+(e.town||'').replace(/^\d{4}\s*/,''))).find(f=>Number(f.properties.objectType)===11);
   const c=hit&&found(hit);if(c){Object.assign(a,{lat:c[0],lon:c[1],exact:true});return c}
  }
 }catch(err){}
 return null;
}
async function auctionReport(){
 const a=auctionCurrent;if(!a)return;
 const btn=el('auctionReport');btn.disabled=true;
 const c=await locateAuction(a);
 btn.disabled=false;
 if(!c){notice('Grundstück nicht gefunden, Ort nur ungefähr.');}
 el('auctionDetail').close();
 if(placeAt(a.lat,a.lon,c?18:14)&&c)parcelReportOpen();
}
