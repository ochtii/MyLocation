// Tunnel navigation: when GPS drops out while driving, the position is carried on by dead reckoning.
// Direction = last GPS course plus the turn measured by the gyroscope, speed = last GPS speed plus the
// measured longitudinal acceleration. Returns to GPS as soon as a good fix arrives.
let gyroTurn=null, tunnelAnchor=null, tunnel=null, tunnelLine=null;
const tunnelMinSpeed=4, tunnelMaxSeconds=900;
function tunnelGyro(turn){if(Number.isFinite(turn))gyroTurn=turn}
// Called for every live fix. Returns false when the fix should be ignored (coarse network fix during a tunnel).
function tunnelFix(d){
 const good=!d.mock&&d.provider!=='network'&&(d.acc||99)<=30;
 if(tunnel){
  if(!good)return false;
  const off=map.distance([tunnel.lat,tunnel.lon],[d.lat,d.lon]);
  notice('GPS wieder da · geschätzte Position lag '+unit(off,' m',0)+' daneben nach '+unit(tunnel.dist,' m',0));
  endTunnel();
 }
 if(good&&Number.isFinite(d.speed)&&Number.isFinite(d.bearing)&&d.speed>=tunnelMinSpeed)
  tunnelAnchor={lat:d.lat,lon:d.lon,course:d.bearing,speed:d.speed,turn:gyroTurn,at:performance.now()};
 else if(good&&Number.isFinite(d.speed)&&d.speed<tunnelMinSpeed)tunnelAnchor=null;
 return true;
}
// Called once per second from the live tick.
function tunnelTick(){
 if(!live)return;
 const now=performance.now();
 if(!tunnel){
  if(!tunnelAnchor||now-received<3000||now-tunnelAnchor.at<3000||gyroTurn===null||tunnelAnchor.turn===null)return;
  if(now-tunnelAnchor.at>8000){tunnelAnchor=null;return}
  const a=tunnelAnchor;
  tunnel={lat:a.lat,lon:a.lon,speed:a.speed,v0:a.speed,course:a.course,turn0:a.turn,course0:a.course,t:a.at,dist:0,path:[[a.lat,a.lon]],started:now};
  tunnelLine=L.polyline(tunnel.path,{color:'#ed7141',weight:5,dashArray:'6 8',interactive:false}).addTo(map);
  notice('Kein GPS · Tunnel-Navigation schätzt die Position weiter');
 }
 const dt=(now-tunnel.t)/1000;tunnel.t=now;
 if(dt<=0)return;
 // Gyroscope turn is counterclockwise positive, compass course clockwise.
 tunnel.course=((tunnel.course0-(gyroTurn-tunnel.turn0))%360+360)%360;
 course=tunnel.course;courseAt=now;
 if(gNow&&Number.isFinite(gNow.long))tunnel.speed+=gNow.long*9.80665*dt;
 tunnel.speed=Math.max(0,Math.min(tunnel.v0*1.6+5,tunnel.speed));
 const step=tunnel.speed*dt,b=tunnel.course*Math.PI/180;
 tunnel.lat+=step*Math.cos(b)/111320;
 tunnel.lon+=step*Math.sin(b)/(111320*Math.cos(tunnel.lat*Math.PI/180));
 tunnel.dist+=step;
 tunnel.path.push([tunnel.lat,tunnel.lon]);tunnelLine.setLatLngs(tunnel.path);
 const pos=[tunnel.lat,tunnel.lon],spread=15+tunnel.dist*.04;
 point=pos;marker.setLatLng(pos);refreshExtras(true);
 if(circle)circle.setLatLng(pos).setRadius(spread);
 if(follow&&!boundary)map.panTo(pos,{animate:false});
 const name=district(...pos);
 if(name!=='–'){set('district',name);set('state',stateByDistrict[name]||'–')}
 set('coords',pos[0].toFixed(6)+', '+pos[1].toFixed(6));
 dashboardSpeed=tunnel.speed*3.6;
 set('speed',unit(dashboardSpeed,' km/h',0));
 const msg='Tunnel · geschätzt · '+unit(tunnel.dist,' m',0)+' ohne GPS · ± '+unit(spread,' m',0);
 set('status',msg);set('fixStatus',msg);set('gpsStatus',msg);
 if((now-tunnel.started)/1000>tunnelMaxSeconds||tunnel.speed<.5){notice('Tunnel-Navigation beendet · Warte auf GPS');endTunnel()}
}
function endTunnel(){
 tunnel=null;tunnelAnchor=null;
 if(tunnelLine){tunnelLine.remove();tunnelLine=null}
}
