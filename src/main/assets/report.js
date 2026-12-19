// North-up map at a common Web Mercator scale. Keep a drawing if imagery is unavailable.
async function surveyMap(points,closed,height){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const w=1024,h=480;
 canvas.width=w;canvas.height=h;
 ctx.fillStyle='#e3eeec';ctx.fillRect(0,0,w,h);
 const coords=points.map(p=>map.project(p,19)),bounds=L.bounds(coords),size=bounds.getSize();
 const scale=Math.min((w-120)/Math.max(size.x,1),(h-110)/Math.max(size.y,1));
 const zoom=Math.max(0,Math.min(19,Math.ceil(19+Math.log2(scale))));
 const origin=bounds.getCenter().subtract(L.point(w/2,h/2).divideBy(scale));
 const k=2**(19-zoom),tile=256*k*scale,offset=origin.divideBy(256*k);
 const images=[];
 if(zoom>=5&&points.every(p=>district(p.lat,p.lng)!=='–')){
  for(let i=Math.floor(offset.x);i<offset.x+w/tile;i++)
   for(let j=Math.floor(offset.y);j<offset.y+h/tile;j++){
    images.push(new Promise(resolve=>{
     const image=new Image();image.crossOrigin='anonymous';
     image.onload=()=>resolve([image,(i-offset.x)*tile,(j-offset.y)*tile]);
     image.onerror=()=>resolve(null);
     image.src='https://maps.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/'+zoom+'/'+j+'/'+i+'.jpeg';
    }));
   }
 }
 const tiles=images.length?await Promise.race([Promise.all(images),new Promise(resolve=>setTimeout(()=>resolve([]),8500))]):[];
 const photo=tiles.length>0&&tiles.every(Boolean);
 if(photo)for(const [img,x,y] of tiles)ctx.drawImage(img,x,y,tile+1,tile+1);
 const path=coords.map(p=>p.subtract(origin).multiplyBy(scale));
 ctx.beginPath();
 path.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(closed){ctx.closePath();ctx.fillStyle='#e9882044';ctx.fill()}
 ctx.lineJoin='round';ctx.lineWidth=9;ctx.strokeStyle='white';ctx.stroke();
 ctx.lineWidth=5;ctx.strokeStyle='#c13d0e';ctx.stroke();
 ctx.font='bold 20px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 const placed=[];
 path.forEach(({x,y},i)=>{
  const label=height?(i?'B':'A'):String(i+1);
  const mark=placed.every(p=>Math.hypot(p.x-x,p.y-y)>41);
  ctx.beginPath();ctx.arc(x,y,mark?19:5,0,Math.PI*2);ctx.fillStyle='#073f38';ctx.fill();
  ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
  if(mark){placed.push({x,y});ctx.fillStyle='white';ctx.fillText(label,x,y);}
 });
 return {photo,data:atob(canvas.toDataURL('image/jpeg',.9).split(',')[1])};
}

// A4, searchable WinAnsi text, one embedded JPEG, repeat table headings on every page.
function protocolPDF(doc,image){
 const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const stream=(data,meta='')=>'<< '+meta+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream';
 objects.push(stream(image.data,'/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width 1024 /Height 480 /Filter /DCTDecode'));
 const pages=[];
 const escape=t=>String(t).replace(/\s/g,' ').replace(/[^ -ÿ]/g,'-').replace(/[()\\]/g,'\\$&');
 let index=0;
 while(index<doc.points.length){
  let content='0.05 0.22 0.2 rg\n';
  const text=(x,y,t,size=10,bold=false)=>content+='BT /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+escape(t)+') Tj ET\n';
  text(40,42,'MyLocation   /   Messprotokoll',19,true);text(410,40,doc.date);
  text(40,69,doc.title,13,true);
  text(40,90,doc.summary,11);
  let y=120;
  if(!index){
   content+='q 512 0 0 240 40 488 cm /Map Do Q\n';
   text(40,369,image.photo?'Luftbild © basemap.at · CC BY 4.0 · Messung eingezeichnet · Norden oben':'Kartenskizze ohne Luftbild · Norden oben',9);
   text(40,391,doc.note,10);y=420;
  }
  content+='0.88 0.94 0.92 rg 40 '+(842-y-8)+' 512 24 re f 0.05 0.22 0.2 rg\n';
  const row=(values,bold=false)=>values.forEach((v,i)=>text([46,92,177,261,356,445][i],y,v,10,bold));
  row(['Punkt','Breite','Länge',doc.height?'Höhe':'GPS ±',doc.height?'Flugjahr':'Uhrzeit','Seite zum Ziel'],true);
  y+=25;
  while(index<doc.points.length&&y<767){
   const p=doc.points[index],leg=doc.legs[index],e=doc.height&&doc.terrain[index];
   row([doc.height?(index?'B':'A'):index+1,p.lat.toFixed(7),p.lng.toFixed(7),e?unit(e.h,' m'):unit(p.acc,' m'),
    e?e.year:p.time?clock(p.time):'-',leg?(doc.height?'B':leg.to)+'  /  '+leg.text:'-']);
   index++;y+=20;
  }
  text(40,791,'WGS 84 · Näherungswerte zur Orientierung · keine amtliche Vermessung',9);
  text(40,809,doc.points.some(p=>p.mock)?'Enthält simulierte Positionen':'MyLocation 1.23',9);
  text(495,809,'Seite '+(pages.length+1),9);
  const id=objects.push(stream(content))-1;
  pages.push(objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << /Map 5 0 R >> >> /Contents '+id+' 0 R >>')-1);
 }
 objects[2]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(id=>id+' 0 R').join(' ')+'] >>';
 let pdf='%PDF-1.4\n%âãÏÓ\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 for(let i=1;i<objects.length;i++){
  xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
  pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
 }
 return btoa(pdf+xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}
async function saveSurvey(){
 const btn=el('pdfSave');
 if(btn.disabled||!measuring||!legs.length)return;
 const height=surveyMode==='height';
 const doc={points:taps.slice(),legs:legs.slice(),date:new Date().toLocaleString('de-AT'),height,terrain:terrainPair.slice(),
  title:(height?'Höhenvergleich':surveyMode==='walk'?'GPS-Fläche':areaMode?'Fläche':'Strecke')+' · '+el('distanceSum').textContent,
  summary:reportHeading().split('\n')[0],
  note:height?'Geländehöhen in m über Adria · Laserscan-DGM · geoland.at / voibos':areaMode?'Die letzte Seite führt zum Startpunkt zurück.':'Teilstrecken als horizontale Luftlinien.'};
 btn.disabled=true;btn.textContent='PDF wird erstellt …';
 try{
  const image=await surveyMap(doc.points,areaMode,height);
  Native.saveReport(protocolPDF(doc,image));
 }catch(e){notice('PDF konnte nicht erstellt werden.')}
 finally{btn.disabled=false;btn.textContent='Messprotokoll als PDF'}
}
