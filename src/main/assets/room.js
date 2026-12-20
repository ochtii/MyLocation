// Floor plans from the AR room scan, collected into one apartment (saved on the device).
// A room: {id, name, p:[[x,y],…] metres on the floor, first corner 0,0; h: height in m or null}.
const COVER=7, COATS=2, CUT=1.1;
let flat=[], room=null;
function loadFlat(){
 try{const v=window.Native&&Native.text('flat');flat=v?JSON.parse(v):[]}catch(e){flat=[]}
 if(!Array.isArray(flat))flat=[];
 flat=flat.filter(r=>r&&Array.isArray(r.p)&&r.p.length>=3);
}
function saveFlat(){try{Native.saveText('flat',JSON.stringify(flat))}catch(e){}}
function roomStats(r){
 const p=r.p;
 const walls=p.map((a,i)=>{const b=p[(i+1)%p.length];return Math.hypot(b[0]-a[0],b[1]-a[1])});
 let s=0;
 p.forEach((a,i)=>{const b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]});
 const area=Math.abs(s)/2,perimeter=walls.reduce((x,y)=>x+y,0),h=Number.isFinite(r.h)?r.h:null;
 const wall=h?perimeter*h:null;
 return {walls,area,perimeter,h,wall,volume:h?area*h:null,paint:h?(wall+area)*COATS/COVER:null,floor:area*CUT};
}
function flatStats(){
 const t={area:0,wall:0,paint:0,floor:0,volume:0,missing:0};
 for(const r of flat){const s=roomStats(r);t.area+=s.area;t.floor+=s.floor;
  if(s.h){t.wall+=s.wall;t.paint+=s.paint;t.volume+=s.volume}else t.missing++}
 return t;
}
const m2=v=>unit(v,' m²',2), litres=v=>v===null?'Höhe fehlt':'≈ '+unit(Math.ceil(v*2)/2,' l',1);
function roomResult(data){
 const p=data&&data.p,h=data&&Number.isFinite(data.h)?data.h:null;
 if(!Array.isArray(p)||p.length<3||!p.every(q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)))return;
 loadFlat();
 room={id:Date.now(),name:'Raum '+(flat.length+1),p,h};
 flat.push(room);saveFlat();
 showRoom(room);
 notice('Als „'+room.name+'“ in der Wohnung gespeichert');
}
function tiles(target,rows){
 const box=el(target);box.textContent='';
 for(const [label,value] of rows){
  const item=document.createElement('div');item.append(document.createElement('small'),document.createElement('b'));
  item.firstChild.textContent=label;item.lastChild.textContent=value;box.append(item);
 }
}
function showRoom(r){
 room=r;
 const s=roomStats(r);
 el('roomName').value=r.name;
 tiles('roomTiles',[['Fläche',m2(s.area)],['Umfang',unit(s.perimeter,' m',2)],
  ['Raumhöhe',s.h?unit(s.h,' m',2):'nicht gemessen'],['Rauminhalt',s.volume?unit(s.volume,' m³',1):'–'],
  ['Wandfläche brutto',s.wall?m2(s.wall):'–'],['Ecken',String(r.p.length)],
  ['Farbe Wände + Decke',litres(s.paint)],['Bodenbelag +10 %',m2(s.floor)]]);
 tiles('roomWalls',s.walls.map((w,i)=>['Wand '+(i+1)+' – '+((i+1)%r.p.length+1),unit(w,' m',2)+(s.h?' · '+m2(w*s.h):'')]));
 drawRoom(el('roomPlan'),r);
 if(!el('roomView').open)el('roomView').showModal();
 el('roomView').scrollTop=0;
}
function renameRoom(){
 if(!room)return;
 const name=el('roomName').value.trim().slice(0,40)||room.name;
 room.name=name;el('roomName').value=name;saveFlat();
}
function deleteRoom(){
 if(!room||!confirm('„'+room.name+'“ aus der Wohnung löschen?'))return;
 flat=flat.filter(r=>r.id!==room.id);saveFlat();room=null;
 el('roomView').close();openFlat();
}
function openFlat(){
 loadFlat();
 el('tools').close();
 const t=flatStats();
 set('flatArea',m2(t.area));set('flatCount',String(flat.length));
 const facts=el('flatFacts');facts.textContent='';
 for(const [k,v] of [['Wandfläche brutto',t.wall?m2(t.wall):'–'],['Rauminhalt',t.volume?unit(t.volume,' m³',1):'–'],
  ['Farbe Wände + Decke',t.paint?'≈ '+unit(Math.ceil(t.paint*2)/2,' l',1):'–'],['Bodenbelag inkl. 10 %',m2(t.floor)]]){
  const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;facts.append(dt,dd);
 }
 set('flatHint',t.missing?t.missing+(t.missing===1?' Raum ohne':' Räume ohne')+' Raumhöhe, Wand und Farbe zählen nur gemessene Räume.':'');
 const list=el('flatRooms');list.textContent='';
 for(const r of flat){
  const s=roomStats(r),b=document.createElement('button');
  b.className='roomRow';
  const name=document.createElement('span'),info=document.createElement('small');
  name.textContent=r.name;info.textContent=m2(s.area)+(s.h?' · '+unit(s.h,' m',2)+' hoch':'');
  b.append(name,info);b.onclick=()=>showRoom(r);list.append(b);
 }
 el('flatEmpty').hidden=flat.length>0;el('flatData').hidden=el('flatMore').hidden=!flat.length;
 set('flatScan',flat.length?'Weiteren Raum scannen':'Raum scannen');
 if(!el('flatView').open)el('flatView').showModal();
}
function clearFlat(){
 if(!flat.length||!confirm('Alle '+flat.length+' Räume löschen?'))return;
 flat=[];saveFlat();openFlat();
}
function scanRoom(){
 if(live){notice('Beende zuerst die Live-Tour.');return}
 for(const d of ['roomView','flatView'])if(el(d).open)el(d).close();
 el('roomInfo').showModal();
}
// Fit the polygon, draw a 1 m grid, wall lengths at the midpoints and corner numbers.
function drawRoom(canvas,r,print=false){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const dark=!print&&document.body.classList.contains('night');
 ctx.fillStyle=dark?'#0f2b27':'#f7fbfa';ctx.fillRect(0,0,w,h);
 if(!r)return;
 const xs=r.p.map(p=>p[0]),ys=r.p.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const pad=w*.11,scale=Math.min((w-2*pad)/Math.max(maxX-minX,.5),(h-2*pad)/Math.max(maxY-minY,.5));
 const ox=(w-(maxX-minX)*scale)/2,oy=(h-(maxY-minY)*scale)/2;
 const at=p=>[ox+(p[0]-minX)*scale,h-oy-(p[1]-minY)*scale];
 ctx.strokeStyle=dark?'#24453f':'#dbe8e4';ctx.lineWidth=1;
 for(let x=Math.ceil(minX-pad/scale);x<=maxX+pad/scale;x++){const [u]=at([x,0]);ctx.beginPath();ctx.moveTo(u,0);ctx.lineTo(u,h);ctx.stroke()}
 for(let y=Math.ceil(minY-pad/scale);y<=maxY+pad/scale;y++){const [,v]=at([0,y]);ctx.beginPath();ctx.moveTo(0,v);ctx.lineTo(w,v);ctx.stroke()}
 const pts=r.p.map(at);
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
 ctx.fillStyle='#00a58133';ctx.fill();
 ctx.lineJoin='round';ctx.lineWidth=w/90;ctx.strokeStyle=dark?'#e1f4ef':'#183e38';ctx.stroke();
 const font=Math.round(w/30);
 ctx.font='bold '+font+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 const {walls}=roomStats(r);
 const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cy=pts.reduce((s,p)=>s+p[1],0)/pts.length;
 pts.forEach(([x,y],i)=>{
  const [u,v]=pts[(i+1)%pts.length],len=Math.hypot(u-x,v-y)||1;
  // Label outside the polygon: offset along the wall normal, away from the centroid.
  let nx=(v-y)/len,ny=-(u-x)/len;
  const mx=(x+u)/2,my=(y+v)/2;
  if((mx-cx)*nx+(my-cy)*ny<0){nx=-nx;ny=-ny}
  const text=unit(walls[i],' m',2),tw=ctx.measureText(text).width+font*.6;
  const lx=mx+nx*font*1.3,ly=my+ny*font*1.3;
  ctx.fillStyle=dark?'#0f2b27ee':'#ffffffee';ctx.fillRect(lx-tw/2,ly-font*.75,tw,font*1.5);
  ctx.fillStyle='#c13d0e';ctx.fillText(text,lx,ly);
 });
 pts.forEach(([x,y],i)=>{
  ctx.beginPath();ctx.arc(x,y,font*.75,0,Math.PI*2);ctx.fillStyle='#073f38';ctx.fill();
  ctx.fillStyle='white';ctx.font='bold '+Math.round(font*.8)+'px Arial';ctx.fillText(String(i+1),x,y);
  ctx.font='bold '+font+'px Arial';
 });
 ctx.fillStyle=dark?'#e1f4ef':'#183e38';
 ctx.fillRect(pad*.4,h-pad*.45,scale,w/160);ctx.textAlign='left';ctx.font=Math.round(font*.8)+'px Arial';
 ctx.fillText('1 m',pad*.4,h-pad*.45-font*.6);
}
// A4 PDF: one page per entry {title, lines, image?, head, rows}; tables continue on extra pages.
function plansPDF(entries){
 const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const stream=(data,meta='')=>'<< '+meta+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream';
 const escape=t=>String(t).replace(/≈ ?/g,'ca. ').replace(/€/g,'\x80').replace(/\s/g,' ').replace(/[^ -ÿ]/g,'-').replace(/[()\\]/g,'\\$&');
 const pages=[],date=new Date().toLocaleString('de-AT');
 for(const e of entries){
  let image=null;
  if(e.image)image=objects.push(stream(e.image,'/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width 1024 /Height 480 /Filter /DCTDecode'))-1;
  let index=0,first=true;
  while(first||index<e.rows.length){
   let content='0.05 0.22 0.2 rg\n';
   const text=(x,y,t,size=10,bold=false)=>content+='BT /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+escape(t)+') Tj ET\n';
   text(40,42,'MyLocation   /   '+e.kind,19,true);text(410,40,date);
   let y=120;
   if(first){
    text(40,69,e.title,13,true);
    e.lines.forEach((l,i)=>text(40,90+i*16,l,11));
    y=98+e.lines.length*16;
    if(image){content+='q 512 0 0 240 40 '+(842-y-246)+' cm /Img Do Q\n';y+=256;
     text(40,y,e.caption||'Grundriss maßstäblich · Raster 1 m · Ecken in Aufnahmereihenfolge',9);y+=26}
   }
   content+='0.88 0.94 0.92 rg 40 '+(842-y-8)+' 512 24 re f 0.05 0.22 0.2 rg\n';
   const cols=[46,230,390];
   e.head.forEach((h,i)=>text(cols[i],y,h,10,true));y+=25;
   // Long cells wrap at word boundaries (Helvetica 10 pt is about 5 pt per character).
   const wrap=(t,width)=>{const max=Math.max(8,Math.floor(width/5.2)),out=[];let line='';
    for(const w of String(t).split(' ')){if(line&&(line+' '+w).length>max){out.push(line);line=w}else line=line?line+' '+w:w}
    out.push(line);return out};
   const widths=e.head.map((h,i)=>{let j=i+1;while(j<cols.length&&e.rows.every(r=>!r[j]))j++;return (j<cols.length?cols[j]:552)-cols[i]-10});
   while(index<e.rows.length){
    const cells=e.rows[index].map((v,i)=>wrap(v,widths[i])),n=Math.max(...cells.map(c=>c.length));
    if(y+12*(n-1)>=772)break;
    cells.forEach((c,i)=>c.forEach((l,k)=>text(cols[i],y+k*12,l)));index++;y+=(e.dense?16:20)+12*(n-1)}
   text(40,791,e.footer||'Schätzwerte aus der AR-Kameramessung · Wandflächen ohne Abzug von Fenstern und Türen · keine amtliche Vermessung',8);
   text(495,809,'Seite '+(pages.length+1),9);
   const id=objects.push(stream(content))-1;
   const xo=image?' /XObject << /Img '+image+' 0 R >>':'';
   pages.push(objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >>'+xo+' >> /Contents '+id+' 0 R >>')-1);
   first=false;
  }
 }
 objects[2]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(id=>id+' 0 R').join(' ')+'] >>';
 let pdf='%PDF-1.4\n%âãÏÓ\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 for(let i=1;i<objects.length;i++){
  xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
  pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
 }
 Native.saveReport(btoa(pdf+xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'));
}
function roomEntry(r){
 const c=document.createElement('canvas');c.width=1024;c.height=480;drawRoom(c,r,true);
 const s=roomStats(r);
 return {kind:'Grundriss',title:r.name+'   ·   '+m2(s.area),
  lines:['Umfang '+unit(s.perimeter,' m',2)+'   ·   '+r.p.length+' Ecken   ·   Raumhöhe '+(s.h?unit(s.h,' m',2):'nicht gemessen'),
   s.h?'Wandfläche brutto '+m2(s.wall)+'   ·   Rauminhalt '+unit(s.volume,' m³',1)+'   ·   Farbe '+litres(s.paint):'Ohne Raumhöhe keine Wandfläche',
   'Bodenbelag mit 10 % Verschnitt '+m2(s.floor)],
  image:atob(c.toDataURL('image/jpeg',.92).split(',')[1]),
  head:['Wand','Länge',s.h?'Wandfläche':''],
  rows:s.walls.map((w,i)=>[(i+1)+' - '+((i+1)%r.p.length+1),unit(w,' m',2),s.h?m2(w*s.h):''])};
}
function roomPDF(){if(room)plansPDF([roomEntry(room)])}
function flatPDF(){
 if(!flat.length)return;
 const t=flatStats();
 plansPDF([{kind:'Wohnung',title:'Wohnfläche '+m2(t.area)+'   ·   '+flat.length+(flat.length===1?' Raum':' Räume'),
  lines:['Wandfläche brutto '+(t.wall?m2(t.wall):'-')+'   ·   Rauminhalt '+(t.volume?unit(t.volume,' m³',1):'-'),
   'Farbe für Wände und Decken '+(t.paint?'≈ '+unit(Math.ceil(t.paint*2)/2,' l',1):'-')+' ('+COATS+' Anstriche, '+COVER+' m² pro Liter)',
   'Bodenbelag mit 10 % Verschnitt '+m2(t.floor)+(t.missing?'   ·   '+t.missing+' ohne Raumhöhe':'')],
  head:['Raum','Fläche','Höhe'],rows:flat.map(r=>{const s=roomStats(r);return [r.name,m2(s.area),s.h?unit(s.h,' m',2):'-']})},
  ...flat.map(roomEntry)]);
}
