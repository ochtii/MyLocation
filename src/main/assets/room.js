// Floor plan from the AR room scan. Corners in metres on the floor plane, first corner at 0,0.
let room=null;
function roomStats(p){
 const walls=p.map((a,i)=>{const b=p[(i+1)%p.length];return Math.hypot(b[0]-a[0],b[1]-a[1])});
 let s=0;
 p.forEach((a,i)=>{const b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]});
 return {walls,area:Math.abs(s)/2,perimeter:walls.reduce((x,y)=>x+y,0)};
}
function roomResult(points){
 if(!Array.isArray(points)||points.length<3||!points.every(q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)))return;
 room=points;
 const {walls,area,perimeter}=roomStats(room);
 set('roomArea',unit(area,' m²',2));set('roomPerimeter',unit(perimeter,' m',2));
 set('roomCorners',String(room.length));set('roomLongest',unit(Math.max(...walls),' m',2));
 const list=el('roomWalls');list.textContent='';
 walls.forEach((w,i)=>{
  const item=document.createElement('div');item.append(document.createElement('small'),document.createElement('b'));
  item.firstChild.textContent='Wand '+(i+1)+' – '+((i+1)%room.length+1);item.lastChild.textContent=unit(w,' m',2);
  list.append(item);
 });
 drawRoom(el('roomPlan'));
 el('roomView').showModal();el('roomView').scrollTop=0;
}
// Fit the polygon, draw a 1 m grid, wall lengths at the midpoints and corner numbers.
function drawRoom(canvas,print=false){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const dark=!print&&document.body.classList.contains('night');
 ctx.fillStyle=dark?'#0f2b27':'#f7fbfa';ctx.fillRect(0,0,w,h);
 if(!room)return;
 const xs=room.map(p=>p[0]),ys=room.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const pad=w*.11,scale=Math.min((w-2*pad)/Math.max(maxX-minX,.5),(h-2*pad)/Math.max(maxY-minY,.5));
 const ox=(w-(maxX-minX)*scale)/2,oy=(h-(maxY-minY)*scale)/2;
 const at=p=>[ox+(p[0]-minX)*scale,h-oy-(p[1]-minY)*scale];
 ctx.strokeStyle=dark?'#24453f':'#dbe8e4';ctx.lineWidth=1;
 for(let x=Math.ceil(minX-pad/scale);x<=maxX+pad/scale;x++){const [u]=at([x,0]);ctx.beginPath();ctx.moveTo(u,0);ctx.lineTo(u,h);ctx.stroke()}
 for(let y=Math.ceil(minY-pad/scale);y<=maxY+pad/scale;y++){const [,v]=at([0,y]);ctx.beginPath();ctx.moveTo(0,v);ctx.lineTo(w,v);ctx.stroke()}
 const pts=room.map(at);
 ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
 ctx.fillStyle='#00a58133';ctx.fill();
 ctx.lineJoin='round';ctx.lineWidth=w/90;ctx.strokeStyle=dark?'#e1f4ef':'#183e38';ctx.stroke();
 const font=Math.round(w/30);
 ctx.font='bold '+font+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 const {walls}=roomStats(room);
 pts.forEach(([x,y],i)=>{
  const [u,v]=pts[(i+1)%pts.length],len=Math.hypot(u-x,v-y)||1;
  // Label outside the polygon: offset along the wall normal, away from the centroid.
  let nx=(v-y)/len,ny=-(u-x)/len;
  const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cy=pts.reduce((s,p)=>s+p[1],0)/pts.length;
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
 // 1 m scale bar
 const bar=scale;ctx.fillStyle=dark?'#e1f4ef':'#183e38';
 ctx.fillRect(pad*.4,h-pad*.45,bar,w/160);ctx.textAlign='left';ctx.font=Math.round(font*.8)+'px Arial';
 ctx.fillText('1 m',pad*.4,h-pad*.45-font*.6);
}
function roomPDF(){
 if(!room)return;
 const c=document.createElement('canvas');c.width=1024;c.height=480;drawRoom(c,true);
 const image=atob(c.toDataURL('image/jpeg',.92).split(',')[1]);
 const {walls,area,perimeter}=roomStats(room);
 const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const stream=(data,meta='')=>'<< '+meta+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream';
 objects.push(stream(image,'/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width 1024 /Height 480 /Filter /DCTDecode'));
 const escape=t=>String(t).replace(/\s/g,' ').replace(/[^ -ÿ]/g,'-').replace(/[()\\]/g,'\\$&');
 const pages=[];let index=0;
 while(index===0||index<walls.length){
  let content='0.05 0.22 0.2 rg\n';
  const text=(x,y,t,size=10,bold=false)=>content+='BT /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+escape(t)+') Tj ET\n';
  text(40,42,'MyLocation   /   Grundriss',19,true);text(410,40,new Date().toLocaleString('de-AT'));
  let y=120;
  if(!index){
   text(40,69,'Raumfläche '+unit(area,' m²',2),13,true);
   text(40,90,'Umfang '+unit(perimeter,' m',2)+'   ·   '+room.length+' Ecken   ·   ARCore-Kameramessung',11);
   content+='q 512 0 0 240 40 488 cm /Map Do Q\n';
   text(40,369,'Grundriss maßstäblich · Raster 1 m · Ecken in Aufnahmereihenfolge',9);y=400;
  }
  content+='0.88 0.94 0.92 rg 40 '+(842-y-8)+' 512 24 re f 0.05 0.22 0.2 rg\n';
  text(46,y,'Wand',10,true);text(200,y,'Länge',10,true);y+=25;
  while(index<walls.length&&y<767){
   text(46,y,(index+1)+' - '+((index+1)%room.length+1));text(200,y,unit(walls[index],' m',2));
   index++;y+=20;
  }
  text(40,791,'Schätzwerte aus der Kameramessung · keine amtliche Vermessung',9);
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
 Native.saveReport(btoa(pdf+xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'));
}
