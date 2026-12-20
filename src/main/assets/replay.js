// 3D tour replay: the live tour or an imported GPX track flies over a terrain model built from
// Terrarium elevation tiles. Terrain is drawn with WebGL, the track, marker and figures on a 2D overlay.
let replay=null;
function replaySource(){
 const rows=(replayRoute||(trip.flat().length>1?trip:imported).flat()).filter(r=>r&&r.p);
 if(rows.length<2)return null;
 let dist=0,prev=null;const out=[];
 for(const r of rows){
  if(prev)dist+=map.distance(prev.p,r.p);
  out.push({p:r.p,t:Number.isFinite(r.t)?r.t:null,elev:r.elev,speed:r.speed,dist});prev=r;
 }
 // GPX without times: a steady 50 km/h timeline so the replay still moves along the distance.
 const timed=out.every(r=>r.t!==null)&&out[out.length-1].t>out[0].t;
 if(!timed)out.forEach(r=>r.t=r.dist/50*3.6*1000);
 return {rows:out,timed,dist};
}
function openReplay(){
 const source=replaySource();
 if(!source){notice('Für das 3D-Replay zuerst eine Tour aufzeichnen oder eine GPX-Datei laden.');return}
 const c=el('replayGl');
 const gl=c.getContext('webgl',{antialias:true});
 if(!gl){notice('3D-Ansicht wird von diesem Gerät nicht unterstützt.');return}
 el('replayView').showModal();
 stopReplay();
 let style='map';try{style=localStorage.getItem('replayStyle')||'map'}catch(e){}
 replay={source,gl,style,state:'loading',pos:0,playing:false,speed:1,mode:'chase',yaw:0,pitch:.65,zoom:1,heading:null,last:0};
 set('replayInfo','Gelände wird geladen …');
 buildReplay(replay).catch(e=>{if(replay)set('replayInfo','Gelände nicht verfügbar · '+(e.message||'Fehler'))});
}
function stopReplay(){if(replay){replay.playing=false;cancelAnimationFrame(replay.frame);replay=null}}
async function buildReplay(r){
 const rows=r.source.rows;
 let s=90,w=180,n=-90,e=-180;
 for(const {p} of rows){s=Math.min(s,p[0]);n=Math.max(n,p[0]);w=Math.min(w,p[1]);e=Math.max(e,p[1])}
 const lat0=(s+n)/2,lon0=(w+e)/2,kx=111320*Math.cos(lat0*Math.PI/180),ky=110574;
 // Square area around the track with a margin, at least 2 km wide.
 const half=Math.max(1000,(Math.max((n-s)*ky,(e-w)*kx)/2)*1.25);
 const box={s:lat0-half/ky,n:lat0+half/ky,w:lon0-half/kx,e:lon0+half/kx};
 let z=14;
 const tile=(lat,lon,z)=>{const p=map.project([lat,lon],z);return [p.x/256,p.y/256]};
 while(z>6){const [a,b]=tile(box.n,box.w,z),[c,d]=tile(box.s,box.e,z);if((Math.floor(c)-Math.floor(a)+1)*(Math.floor(d)-Math.floor(b)+1)<=16)break;z--}
 const [x0,y0]=tile(box.n,box.w,z).map(Math.floor),[x1,y1]=tile(box.s,box.e,z).map(Math.floor);
 const W=(x1-x0+1)*256,H=(y1-y0+1)*256,heights=new Float32Array(W*H);
 await Promise.all([...Array((x1-x0+1)*(y1-y0+1)).keys()].map(async k=>{
  const tx=x0+k%(x1-x0+1),ty=y0+Math.floor(k/(x1-x0+1));
  const img=new Image();img.src='data:image/png;base64,'+await download(demURL+z+'/'+tx+'/'+ty+'.png',true);await img.decode();
  const cv=document.createElement('canvas');cv.width=cv.height=256;const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
  const px=ctx.getImageData(0,0,256,256).data,ox=(tx-x0)*256,oy=(ty-y0)*256;
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){const q=(j*256+i)*4;heights[(oy+j)*W+ox+i]=px[q]*256+px[q+1]+px[q+2]/256-32768}
 }));
 if(replay!==r)return;
 const sample=(lat,lon)=>{
  const [fx,fy]=tile(lat,lon,z),x=Math.max(0,Math.min(W-1.001,fx*256-x0*256-.5)),y=Math.max(0,Math.min(H-1.001,fy*256-y0*256-.5));
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,h=(a,b)=>heights[b*W+a];
  return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v;
 };
 const N=200,ex=half>15000?1.8:1.4;
 let lo=Infinity,hi=-Infinity;const grid=new Float32Array((N+1)*(N+1));
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const h=sample(box.n-(box.n-box.s)*j/N,box.w+(box.e-box.w)*i/N);grid[j*(N+1)+i]=h;lo=Math.min(lo,h);hi=Math.max(hi,h);
 }
 const toXYZ=(lat,lon,h)=>[(lon-lon0)*kx,(h-lo)*ex,-(lat-lat0)*ky];
 const pos=new Float32Array((N+1)*(N+1)*3),col=new Float32Array((N+1)*(N+1)*3),shade=new Float32Array((N+1)*(N+1)),geo=new Float32Array((N+1)*(N+1)*2),cell=2*half/N;
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const k=j*(N+1)+i,h=grid[k];
  pos.set([-half+cell*i,(h-lo)*ex,-half+cell*j],k*3);
  const hx=grid[j*(N+1)+Math.min(N,i+1)]-grid[j*(N+1)+Math.max(0,i-1)],hz=grid[Math.min(N,j+1)*(N+1)+i]-grid[Math.max(0,j-1)*(N+1)+i];
  const nx=-hx*ex/(2*cell),nz=-hz*ex/(2*cell),len=Math.hypot(nx,1,nz);
  const light=Math.max(.25,(nx*-.5+1*.75+nz*-.43)/len);shade[k]=light;
  geo.set([box.n-(box.n-box.s)*j/N,box.w+(box.e-box.w)*i/N],k*2);
  const t=(h-lo)/Math.max(1,hi-lo),base=h>1800?[.92,.92,.9]:t<.5?[.36+.3*t,.58+.1*t,.33]:[.62+.2*(t-.5),.6-.1*(t-.5),.42];
  col.set(base.map(v=>Math.min(1,v*light*1.15)),k*3);
 }
 const idx=new Uint16Array(N*N*6);
 for(let j=0,q=0;j<N;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1;idx.set([a,c,b,b,c,d],q);q+=6}
 const gl=r.gl,shader=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);return sh};
 const prog=gl.createProgram();
 gl.attachShader(prog,shader(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 c;attribute vec2 uv;attribute float s;uniform mat4 m;uniform vec3 eye;uniform float fog;uniform vec4 dr;varying vec3 v;varying vec2 t;varying vec2 d;varying float l;varying float f;void main(){gl_Position=m*vec4(p,1.);f=clamp(distance(p,eye)/fog,0.,1.);f*=f;v=c;t=uv;l=s;d=(p.xz-dr.xy)/dr.zw;}'));
 gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 v;varying vec2 t;varying vec2 d;varying float l;varying float f;uniform sampler2D img;uniform sampler2D near;uniform float tex;uniform float dOn;void main(){vec3 a=texture2D(img,t).rgb;float e=smoothstep(0.,.06,min(min(d.x,1.-d.x),min(d.y,1.-d.y)))*dOn;if(e>0.)a=mix(a,texture2D(near,d).rgb,e);a*=.55+.55*l;gl_FragColor=vec4(mix(mix(v,a,tex),vec3(.78,.86,.92),f),1.);}'));
 gl.linkProgram(prog);gl.useProgram(prog);
 const buffer=(data,name,size)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const l=gl.getAttribLocation(prog,name);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,0,0)};
 buffer(pos,'p',3);buffer(col,'c',3);buffer(shade,'s',1);
 const uvBuf=gl.createBuffer(),uvLoc=gl.getAttribLocation(prog,'uv');
 gl.bindBuffer(gl.ARRAY_BUFFER,uvBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array((N+1)*(N+1)*2),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(uvLoc);gl.vertexAttribPointer(uvLoc,2,gl.FLOAT,false,0,0);
 const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
 gl.enable(gl.DEPTH_TEST);
 const track=rows.map(row=>{const h=sample(...row.p);return {...row,xyz:toXYZ(row.p[0],row.p[1],h+4/ex),ground:h}});
 Object.assign(r,{groundY:(x,zz)=>(sample(lat0-zz/ky,lon0+x/kx)-lo)*ex,prog,count:idx.length,track,half,lo,hi,ex,state:'ready',t0:rows[0].t,t1:rows[rows.length-1].t,
  uM:gl.getUniformLocation(prog,'m'),uEye:gl.getUniformLocation(prog,'eye'),uFog:gl.getUniformLocation(prog,'fog'),uTex:gl.getUniformLocation(prog,'tex'),uDr:gl.getUniformLocation(prog,'dr'),uDOn:gl.getUniformLocation(prog,'dOn'),texOn:0,dOn:0,box,geo,uvBuf,lat0,lon0,kx,ky});
 gl.uniform1i(gl.getUniformLocation(prog,'img'),0);gl.uniform1i(gl.getUniformLocation(prog,'near'),1);
 replayImagery(r).catch(()=>{});
 // Default pace: the whole tour in about a minute.
 r.speed=Math.max(1,(r.t1-r.t0)/60000);
 replayButtons();r.playing=true;r.last=performance.now();
 r.frame=requestAnimationFrame(t=>replayFrame(r,t));
}
// Map or aerial photo draped over the terrain: one coarse texture for the whole area (vertex UVs) and a
// sharp detail texture around the current position (z17), reloaded as the replay moves on.
// Karte: basemap.at with street names (OpenStreetMap outside Austria). Satellit: basemap.at orthophoto
// with street and place names on top.
const replayTiles=new Map();
function replayTileURLs(style,z,x,y,austria){
 const b='https://maps.wien.gv.at/basemap/';
 if(!austria)return [['https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png']];
 if(style==='sat')return [[b+'bmaporthofoto30cm/normal/google3857/'+z+'/'+y+'/'+x+'.jpeg','https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'],[b+'bmapoverlay/normal/google3857/'+z+'/'+y+'/'+x+'.png']];
 return [[b+'geolandbasemap/normal/google3857/'+z+'/'+y+'/'+x+'.png','https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png']];
}
async function replayTile(url){
 if(replayTiles.has(url))return replayTiles.get(url);
 const task=(async()=>{const img=new Image();img.src='data:image/'+(url.endsWith('png')?'png':'jpeg')+';base64,'+await download(url);await img.decode();return img})();
 replayTiles.set(url,task);task.catch(()=>replayTiles.delete(url));
 if(replayTiles.size>400)replayTiles.delete(replayTiles.keys().next().value);
 return task;
}
// Mosaics the tiles of a box at zoom z into a power-of-two canvas.
async function replayMosaic(r,box,z,size){
 const tile=(lat,lon)=>{const p=map.project([lat,lon],z);return [p.x/256,p.y/256]};
 const [fx0,fy0]=tile(box.n,box.w),[fx1,fy1]=tile(box.s,box.e);
 const x0=Math.floor(fx0),y0=Math.floor(fy0),nx=Math.floor(fx1)-x0+1,ny=Math.floor(fy1)-y0+1;
 const cv=document.createElement('canvas');cv.width=cv.height=size;const ctx=cv.getContext('2d');
 ctx.fillStyle='#dfe5dc';ctx.fillRect(0,0,size,size);
 const sx=size/(nx*256),sy=size/(ny*256),austria=box.s<49.1&&box.n>46.3&&box.w<17.2&&box.e>9.5,style=r.style;
 let ok=0;
 await Promise.all([...Array(nx*ny).keys()].map(async k=>{
  const tx=x0+k%nx,ty=y0+Math.floor(k/nx);
  for(const choices of replayTileURLs(style,z,tx,ty,austria)){
   for(const url of choices){
    try{const img=await replayTile(url);ctx.drawImage(img,(tx-x0)*256*sx,(ty-y0)*256*sy,256*sx+.5,256*sy+.5);ok++;break}catch(e){}
   }
  }
 }));
 const n2=Math.atan(Math.sinh(Math.PI*(1-2*y0/2**z)))*180/Math.PI,s2=Math.atan(Math.sinh(Math.PI*(1-2*(y0+ny)/2**z)))*180/Math.PI;
 return {cv,ok,x0,y0,nx,ny,z,n:n2,s:s2,w:x0/2**z*360-180,e:(x0+nx)/2**z*360-180};
}
function replayTexture(gl,unit,old,cv){
 const t=old||gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,cv);gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 gl.activeTexture(gl.TEXTURE0);return t;
}
async function replayImagery(r){
 const gl=r.gl,box=r.box,geo=r.geo,job=r.imageryJob=(r.imageryJob||0)+1;
 const maxTex=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048);
 const tile=(lat,lon,z)=>{const p=map.project([lat,lon],z);return [p.x/256,p.y/256]};
 let z=17;
 for(;z>5;z--){const [a,b]=tile(box.n,box.w,z),[c,d]=tile(box.s,box.e,z),nx=Math.floor(c)-Math.floor(a)+1,ny=Math.floor(d)-Math.floor(b)+1;
  if(nx*ny<=64&&Math.max(nx,ny)*256<=maxTex)break}
 set('replayInfo',(r.style==='sat'?'Satellitenbild':'Karte')+' wird geladen …');
 const m=await replayMosaic(r,box,z,maxTex>=4096?4096:2048);
 if(replay!==r||job!==r.imageryJob)return;
 if(!m.ok){r.texOn=0;set('replayInfo','Kartenbild nicht verfügbar · Ziehen dreht die Ansicht');return}
 const uv=new Float32Array(geo.length);
 for(let k=0;k<geo.length;k+=2){const [u,v]=tile(geo[k],geo[k+1],z);uv[k]=(u-m.x0)/m.nx;uv[k+1]=(v-m.y0)/m.ny}
 gl.bindBuffer(gl.ARRAY_BUFFER,r.uvBuf);gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);
 r.coarseTex=replayTexture(gl,0,r.coarseTex,m.cv);r.texOn=1;
 r.detail=null;r.dOn=0;
 replayInfoText(r);
}
// Sharp texture around a point: 8×8 tiles at z17 (about 1.5 km in Austria), only while it is near the view.
async function replayDetail(r,center){
 if(r.detailBusy||!r.texOn)return;
 r.detailBusy=true;const job=r.imageryJob;
 try{
  const lat=r.lat0-center[2]/r.ky,lon=r.lon0+center[0]/r.kx,z=17,size=2048;
  const p=map.project([lat,lon],z),half=size/2;
  const nw=map.unproject([p.x-half,p.y-half],z),se=map.unproject([p.x+half,p.y+half],z);
  const m=await replayMosaic(r,{n:nw.lat,s:se.lat,w:nw.lng,e:se.lng},z,size);
  if(replay!==r||job!==r.imageryJob||!m.ok)return;
  r.detailTex=replayTexture(r.gl,1,r.detailTex,m.cv);
  const xw=(m.w-r.lon0)*r.kx,xe=(m.e-r.lon0)*r.kx,zn=-(m.n-r.lat0)*r.ky,zs=-(m.s-r.lat0)*r.ky;
  r.detail={xw,zn,dx:xe-xw,dz:zs-zn,cx:(xw+xe)/2,cz:(zn+zs)/2,size:Math.min(xe-xw,zs-zn)};r.dOn=1;
 }finally{r.detailBusy=false}
}
function replayInfoText(r){
 const credit=r.style==='sat'?'Luftbild & Namen © basemap.at':'Karte © basemap.at / OpenStreetMap';
 set('replayInfo',(r.source.timed?'':'GPX ohne Zeiten · gleichmäßig 50 km/h · ')+'Ziehen dreht, zwei Finger zoomen · '+credit);
}
function replayStyle(){
 const r=replay;if(!r||r.state!=='ready')return;
 r.style=r.style==='sat'?'map':'sat';try{localStorage.setItem('replayStyle',r.style)}catch(e){}
 replayButtons();replayImagery(r).catch(()=>{});
}
function replayAt(r,time){
 const tr=r.track;let a=0,b=tr.length-1;
 while(b-a>1){const m=(a+b)>>1;if(tr[m].t<=time)a=m;else b=m}
 const p=tr[a],q=tr[b],u=q.t>p.t?Math.max(0,Math.min(1,(time-p.t)/(q.t-p.t))):0;
 const xyz=p.xyz.map((v,i)=>v+(q.xyz[i]-v)*u);
 const speed=Number.isFinite(p.speed)?p.speed:q.t>p.t&&r.source.timed?(q.dist-p.dist)/((q.t-p.t)/1000)*3.6:null;
 return {i:a,xyz,dist:p.dist+(q.dist-p.dist)*u,ground:p.ground+(q.ground-p.ground)*u,speed,dir:Math.atan2(q.xyz[0]-p.xyz[0],-(q.xyz[2]-p.xyz[2]))};
}
function mat4(){
 const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o};
 const persp=(fov,asp,near,far)=>{const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/asp,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0])};
 const look=(eye,at)=>{
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),norm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const zA=norm(sub(eye,at)),xA=norm(cross([0,1,0],zA)),yA=cross(zA,xA),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return new Float32Array([xA[0],yA[0],zA[0],0,xA[1],yA[1],zA[1],0,xA[2],yA[2],zA[2],0,-dot(xA,eye),-dot(yA,eye),-dot(zA,eye),1]);
 };
 return {mul,persp,look};
}
function replayFrame(r,now){
 if(replay!==r)return;
 const dt=Math.min(100,now-r.last);r.last=now;
 if(r.playing){r.pos+=dt*r.speed;if(r.pos>=r.t1-r.t0){r.pos=r.t1-r.t0;r.playing=false;replayButtons()}}
 const c=el('replayGl'),o=el('replayHud'),dpr=Math.min(2,devicePixelRatio||1);
 const cw=c.clientWidth,ch=c.clientHeight;
 if(c.width!==Math.round(cw*dpr)||c.height!==Math.round(ch*dpr)){c.width=o.width=Math.round(cw*dpr);c.height=o.height=Math.round(ch*dpr)}
 const gl=r.gl,cur=replayAt(r,r.t0+r.pos);
 // Smoothed travel direction for the chase camera.
 if(r.heading===null)r.heading=cur.dir;
 let d=cur.dir-r.heading;d=Math.atan2(Math.sin(d),Math.cos(d));r.heading+=d*Math.min(1,dt/900);
 const M=mat4(),relief=(r.hi-r.lo)*r.ex;
 let eye,at;
 if(r.mode==='chase'){
  const dist=Math.max(400,r.half*.25)*r.zoom,yaw=r.heading+r.yaw;
  at=cur.xyz;
  eye=[at[0]-Math.sin(yaw)*dist*Math.cos(r.pitch),at[1]+dist*Math.sin(r.pitch)+40,at[2]+Math.cos(yaw)*dist*Math.cos(r.pitch)];
  // Keep the camera above the ground between it and the marker.
  for(const f of [1,.75,.5,.25])eye[1]=Math.max(eye[1],r.groundY(at[0]+(eye[0]-at[0])*f,at[2]+(eye[2]-at[2])*f)+50*f+25);
 }else{
  const dist=r.half*2.1*r.zoom;
  at=[0,relief*.3,0];
  eye=[Math.sin(r.yaw)*dist*Math.cos(r.pitch),relief*.3+dist*Math.sin(r.pitch),Math.cos(r.yaw)*dist*Math.cos(r.pitch)];
 }
 const near=Math.max(5,r.half*.002),far=r.half*8;
 const mvp=M.mul(M.persp(.9,cw/ch,near,far),M.look(eye,at));
 gl.viewport(0,0,c.width,c.height);gl.clearColor(.78,.86,.92,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.uniformMatrix4fv(r.uM,false,mvp);gl.uniform1f(r.uTex,r.texOn);
 const dt2=r.detail;gl.uniform1f(r.uDOn,dt2?r.dOn:0);if(dt2)gl.uniform4f(r.uDr,dt2.xw,dt2.zn,dt2.dx,dt2.dz);else gl.uniform4f(r.uDr,0,0,1,1);
 if(r.texOn&&r.mode==='chase'&&(!dt2||Math.hypot(cur.xyz[0]-dt2.cx,cur.xyz[2]-dt2.cz)>dt2.size*.22))replayDetail(r,cur.xyz);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,r.detailTex||null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.coarseTex||null);gl.uniform3fv(r.uEye,eye);gl.uniform1f(r.uFog,r.half*(r.mode==='chase'?2.5:5));
 gl.drawElements(gl.TRIANGLES,r.count,gl.UNSIGNED_SHORT,0);
 // Overlay: track behind (orange) and ahead (white), marker and figures.
 const ctx=o.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,cw,ch);
 const proj=p=>{const x=p[0],y=p[1],z=p[2],w=mvp[3]*x+mvp[7]*y+mvp[11]*z+mvp[15];if(w<near)return null;
  return [(1+(mvp[0]*x+mvp[4]*y+mvp[8]*z+mvp[12])/w)*cw/2,(1-(mvp[1]*x+mvp[5]*y+mvp[9]*z+mvp[13])/w)*ch/2]};
 const n=r.track.length-1,step=Math.max(1,Math.floor(n/3000));
 ctx.beginPath();let open=false;
 for(let i=cur.i+1;i<=n;i+=step){const q=proj(r.track[i].xyz);if(!q){open=false;continue}open?ctx.lineTo(...q):ctx.moveTo(...q);open=true}
 ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=3;ctx.lineJoin=ctx.lineCap='round';ctx.stroke();
 ctx.beginPath();open=false;
 for(let i=0;i<=cur.i;i+=step){const q=proj(r.track[i].xyz);if(!q){open=false;continue}open?ctx.lineTo(...q):ctx.moveTo(...q);open=true}
 const m=proj(cur.xyz);if(m&&open)ctx.lineTo(...m);
 ctx.strokeStyle='#ed7141';ctx.lineWidth=4.5;ctx.stroke();
 if(m){ctx.beginPath();ctx.arc(m[0],m[1],8,0,Math.PI*2);ctx.fillStyle='#073f38';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke()}
 const time=r.source.timed?new Date(r.t0+r.pos).toLocaleTimeString('de-AT',{hour12:false}):'';
 const lines=[unit(cur.dist/1000,' km',2)+' von '+unit(r.source.dist/1000,' km',1),
  (Number.isFinite(cur.speed)&&r.source.timed?unit(cur.speed,' km/h',0)+' · ':'')+unit(cur.ground,' m ü. A.',0),time].filter(Boolean);
 ctx.font='bold 15px Arial';ctx.textBaseline='top';
 const bw=Math.max(...lines.map(l=>ctx.measureText(l).width))+20;
 ctx.fillStyle='rgba(7,63,56,.78)';ctx.fillRect(10,10,bw,lines.length*21+12);
 ctx.fillStyle='white';lines.forEach((l,i)=>ctx.fillText(l,20,18+i*21));
 el('replaySlider').value=Math.round(r.pos/Math.max(1,r.t1-r.t0)*1000);
 r.frame=requestAnimationFrame(t=>replayFrame(r,t));
}
function replayButtons(){
 if(!replay)return;
 set('replayPlay',replay.playing?'Pause':'Abspielen');
 set('replaySpeed','Tempo ×'+unit(replay.speed,'',replay.speed<10?1:0));
 set('replayMode',replay.mode==='chase'?'Übersicht':'Verfolgen');
 set('replayStyleBtn',replay.style==='sat'?'Karte':'Satellit');
}
function replayToggle(){
 const r=replay;if(!r||r.state!=='ready')return;
 if(!r.playing&&r.pos>=r.t1-r.t0)r.pos=0;
 r.playing=!r.playing;replayButtons();
}
function replayFaster(){
 const r=replay;if(!r||r.state!=='ready')return;
 const base=Math.max(1,(r.t1-r.t0)/60000),steps=[.25,.5,1,2,4];
 const k=steps.findIndex(s=>Math.abs(r.speed-base*s)<base*s*.01);
 r.speed=base*steps[(k+1)%steps.length];replayButtons();
}
function replaySwitch(){const r=replay;if(!r)return;r.mode=r.mode==='chase'?'orbit':'chase';r.yaw=r.mode==='chase'?0:r.heading||0;r.pitch=r.mode==='chase'?.65:.6;r.zoom=1;replayButtons()}
function replaySeek(v){const r=replay;if(!r||r.state!=='ready')return;r.pos=v/1000*(r.t1-r.t0);r.heading=null}
function setupReplay(){
 const c=el('replayHud'),pointers=new Map();let pinch=null;
 c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])});
 c.addEventListener('pointermove',e=>{
  const r=replay,prev=pointers.get(e.pointerId);if(!r||!prev)return;
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  if(pointers.size===2){
   const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
   if(pinch)r.zoom=Math.max(.25,Math.min(3,r.zoom*pinch/d));pinch=d;return;
  }
  r.yaw-=(e.clientX-prev[0])*.01;r.pitch=Math.max(.08,Math.min(1.45,r.pitch+(e.clientY-prev[1])*.006));
 });
 const up=e=>{pointers.delete(e.pointerId);pinch=null};
 c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
 c.addEventListener('wheel',e=>{if(replay){replay.zoom=Math.max(.25,Math.min(3,replay.zoom*(e.deltaY>0?1.1:.9)));e.preventDefault()}},{passive:false});
 el('replayView').addEventListener('close',stopReplay);
}
addEventListener('DOMContentLoaded',setupReplay);
