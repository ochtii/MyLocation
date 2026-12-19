let sharedEdges;
function districtEdges(){
  if(sharedEdges)return sharedEdges;
  const pairs=[];
  const seen=new Map();
  for(const [name,,rings] of areas) for(const ring of rings){
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];
      const key=a[0]<b[0] || (a[0]===b[0] && a[1]<b[1]) ? a+'|'+b : b+'|'+a;
      if(a[0]===b[0] && a[1]===b[1])continue;
      const other=seen.get(key);
      if(other && other!==name){
        pairs.push([a,b,name,other]);
        seen.delete(key);
      }else seen.set(key,name);
    }
  }
  sharedEdges=pairs;
  return pairs;
}
// Match identical edges, including holes and detached parts of a district.
function borderNames(map, enabled) {
  const pane = map.createPane('borderNames');
  pane.style.cssText='pointer-events:none;z-index:430';
  pane.classList.add('leaflet-zoom-hide');
  const measure=document.createElement('canvas').getContext('2d');
  let frame;
  function schedule(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  map.on('zoomstart',()=>{pane.textContent=''});
  map.on('moveend resize',schedule);
  function draw(){
    pane.textContent='';
    if(!enabled() || map.getZoom()<13)return;
    const pairs=districtEdges();
    const size=map.getSize(), bounds=map.getBounds();
    const west=bounds.getWest(),east=bounds.getEast(),north=bounds.getNorth(),south=bounds.getSouth();
    const screen=L.bounds([0,0],size);
    const candidates=[];
    for(const [a,b,n,m] of pairs){
      if(Math.max(a[0],b[0])<west || Math.min(a[0],b[0])>east ||
         Math.max(a[1],b[1])<south || Math.min(a[1],b[1])>north)continue;
      const ends=L.LineUtil.clipSegment(map.latLngToContainerPoint([a[1],a[0]]),
        map.latLngToContainerPoint([b[1],b[0]]),screen);
      if(!ends)continue;
      const [u,v]=ends,len=u.distanceTo(v);
      if(len<3)continue;
      const dx=(v.x-u.x)/len,dy=(v.y-u.y)/len;
      const sign=dx<0?-1:1, count=Math.ceil(len/44);
      for(let j=0;j<count;j++){
        const x=u.x+dx*len*(j+.5)/count,y=u.y+dy*len*(j+.5)/count;
        const score=Math.min(len,145)-.38*Math.hypot(x-size.x/2,y-size.y/2);
        candidates.push({x,y,c:sign*dx,s:sign*dy,n,m,score});
      }
    }
    const root=map.getContainer().getBoundingClientRect();
    const blocked=[];
    for(const e of document.querySelectorAll('.leaflet-control,.leaflet-marker-icon,main,#offline,#searching')){
      const r=e.getBoundingClientRect();
      if(r.width && r.height)blocked.push([r.left-root.left,r.top-root.top,r.right-root.left,r.bottom-root.top]);
    }
    const font=map.getZoom()>=15?10:9;
    measure.font='400 '+font+'px Arial,sans-serif';
    const paths=new Map();
    function contains(name,x,y){
      if(!paths.has(name)){
        const path=new Path2D();
        for(const [id,,rings] of areas)if(id===name)for(const ring of rings){
          for(let i=0;i<ring.length;i++){
            const p=map.latLngToContainerPoint([ring[i][1],ring[i][0]]);
            if(i)path.lineTo(p.x,p.y);else path.moveTo(p.x,p.y);
          }
          path.closePath();
        }
        paths.set(name,path);
      }
      return measure.isPointInPath(paths.get(name),x,y,'evenodd');
    }
    const placed=[];
    for(const {x,y,c,s,n,m} of candidates.sort((a,b)=>b.score-a.score)){
      if(placed.some(p=>Math.hypot(p.x-x,p.y-y)<(p.key===[n,m].sort().join('|')?350:100)))continue;
      const top=contains(n,x+s*6,y-c*6)?n:m;
      const bottom=top===n?m:n;
      const labels=[top,bottom].map(name=>{
        const text=name.replace(/^Wien (\d+\.) /,'$1 ');
        return {name,text,w:measure.measureText(text).width/2+3};
      });
      for(const gap of [font,font+6,font+13]){
        const w=Math.max(...labels.map(l=>l.w)),h=gap+font/2+3;
        const rx=Math.abs(c)*w+Math.abs(s)*h,ry=Math.abs(s)*w+Math.abs(c)*h;
        if(x-rx<3 || x+rx>size.x-3 || y-ry<3 || y+ry>size.y-3 ||
           blocked.some(([l,t,r,b])=>x+rx>l-4 && x-rx<r+4 && y+ry>t-4 && y-ry<b+4))break;
        // Test the footprint of both labels against the original district polygons.
        const fits=labels.every(({name,w},i)=>{
          for(const d of [-font/2-2,0,font/2+2]){
            const v=(i?gap:-gap)+d,steps=Math.ceil(w/4);
            for(let k=0;k<=steps;k++){
              const u=w*(2*k/steps-1);
              if(!contains(name,x+c*u-s*v,y+s*u+c*v))return false;
            }
          }
          return true;
        });
        if(!fits)continue;
        labels.forEach(({name,text},i)=>{
          const offset=i?gap:-gap;
          const p=map.containerPointToLayerPoint([x-s*offset,y+c*offset]);
          const label=document.createElement('span');
          label.textContent=text;label.dataset.district=name;
          label.style.cssText='position:absolute;white-space:nowrap;color:#4e606e;'+
            'text-shadow:0 0 1px #ffffff90;font:400 '+font+'px Arial,sans-serif;'+
            '-webkit-text-stroke:1px #ffffffad;paint-order:stroke fill;'+
            'left:'+p.x+'px;top:'+p.y+'px;transform:translate(-50%,-50%) rotate('+Math.atan2(s,c)+'rad)';
          pane.appendChild(label);
        });
        blocked.push([x-rx,y-ry,x+rx,y+ry]);
        placed.push({x,y,key:[n,m].sort().join('|')});
        break;
      }
    }
  }
  return schedule;
}
