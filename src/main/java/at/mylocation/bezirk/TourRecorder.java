package at.mylocation.bezirk;

import android.content.*;
import android.hardware.*;
import android.location.*;
import android.os.*;
import java.io.*;
import java.util.*;
import org.json.*;

// Records tours natively, so they survive the page, the activity and a killed process.
// Automatic mode (in TrackService, in the foreground): waits cheaply on network fixes and the
// significant-motion sensor, checks with GPS whether the phone really travels, records until it has
// stood still for five minutes and saves the tour by itself. Manual mode: a tour is started and
// ended by hand and only records while the tour screen is open; the user saves or discards it.
// Points go to a file as they arrive: "t,lat,lon,elev,acc,speed", "-" starts a new segment.
public final class TourRecorder implements LocationListener {
 static final int OFF=0,IDLE=1,CHECK=2,ACTIVE=3;
 static final long STILL_END=15*60_000L,CHECK_LIMIT=4*60_000L,STEP_GAP=4000;
 static final double START_DISTANCE=150,STILL_RADIUS=150;
 static final int STEP_BOUT=50;
 private static TourRecorder one;
 static synchronized TourRecorder get(Context c){if(one==null)one=new TourRecorder(c.getApplicationContext());return one;}

 final Context app; final LocationManager lm; final SharedPreferences prefs; final Handler h=new Handler(Looper.getMainLooper());
 final File dir,current,pending;
 int state=OFF; boolean service, screen, gpsOn, idleOn, armed;
 // Current tour.
 boolean recording, manual, paused, stepsOn; long start, pausedAt; double km, seconds, peak; int count;
 long boutStart, lastStep; int bout;
 Location last, origin, stillAnchor; long stillSince, lastFixAt, checkSince; boolean breakNext=true;
 final ArrayList<String> lines=new ArrayList<>(); final ArrayList<String> buffer=new ArrayList<>();
 Writer out;

 private TourRecorder(Context c){
  app=c;lm=(LocationManager)c.getSystemService(Context.LOCATION_SERVICE);prefs=c.getSharedPreferences("tour",0);
  dir=new File(c.getFilesDir(),"tours");dir.mkdirs();current=new File(dir,"current.csv");pending=new File(dir,"pending.csv");
  restore();
 }
 boolean auto(){return prefs.getBoolean("auto",false);}
 boolean allowed(){return app.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==0;}
 boolean background(){return Build.VERSION.SDK_INT<29||app.checkSelfPermission("android.permission.ACCESS_BACKGROUND_LOCATION")==0;}
 boolean batteryFree(){PowerManager p=(PowerManager)app.getSystemService(Context.POWER_SERVICE);return p!=null&&p.isIgnoringBatteryOptimizations(app.getPackageName());}

 // A tour that was running when the process died continues after a gap.
 void restore(){
  if(!current.exists()||!prefs.getBoolean("recording",false))return;
  recording=true;manual=prefs.getBoolean("manual",false);start=prefs.getLong("start",0);
  paused=prefs.getBoolean("paused",false);pausedAt=prefs.getLong("pausedAt",0);
  try(BufferedReader r=new BufferedReader(new FileReader(current))){String s;while((s=r.readLine())!=null)lines.add(s);}catch(Exception e){}
  recompute();
  breakNext=true;stillSince=System.currentTimeMillis();stillAnchor=last;
 }
 // Distance, moving time, top speed and the last point from the lines.
 void recompute(){
  km=seconds=peak=0;count=0;last=null;Location prev=null;
  for(String s:lines){
   if(s.equals("-")||s.startsWith("P,")){prev=null;continue;}
   String[] f=s.split(",",-1);if(f.length<6)continue;
   try{
    Location l=new Location("file");l.setTime(Long.parseLong(f[0]));l.setLatitude(Double.parseDouble(f[1]));l.setLongitude(Double.parseDouble(f[2]));
    if(!f[5].isEmpty())peak=Math.max(peak,Double.parseDouble(f[5])*3.6);
    if(prev!=null){km+=prev.distanceTo(l)/1000;seconds+=(l.getTime()-prev.getTime())/1000.0;}
    prev=l;last=l;count++;
   }catch(NumberFormatException ignored){}
  }
 }
 boolean autoStopOff(){return prefs.getBoolean("noAutoStop",false);}
 void option(String key,String value){
  if("noAutoStop".equals(key))prefs.edit().putBoolean(key,"true".equals(value)).apply();
  else if("pauseMin".equals(key))try{prefs.edit().putInt(key,Math.max(1,Math.min(60,Integer.parseInt(value)))).apply();}catch(NumberFormatException ignored){}
  if(!autoStopOff())stillSince=Math.max(stillSince,System.currentTimeMillis()-1);
  notifyState();
 }

 // ---- Mode and lifecycle ----
 void serviceUp(){
  service=true;
  if(auto())steps(true);
  if(recording){if(auto()||screen)active();}
  else if(auto()&&(state==OFF||(state==IDLE&&!idleOn)))idle();
  notifyState();
 }
 void serviceDown(){service=false;steps(false);if(auto()||!screen){stopAll();state=OFF;}}
 void setAuto(boolean on){
  prefs.edit().putBoolean("auto",on).apply();
  if(on){TrackService.refresh(app);}
  else{
   if(recording&&!manual)end(true);
   steps(false);stopAll();state=OFF;TrackService.refresh(app);
   if(recording&&screen)active();
  }
 }
 // Manual mode records only while the tour screen is visible.
 void screen(boolean visible){
  screen=visible;
  if(auto())return;
  if(visible&&recording&&!paused)active();
  else if(!visible&&recording){stopAll();state=OFF;breakNext=true;}
 }
 void startManual(){
  if(recording)return;
  begin(true);
  if(auto()||screen)active();
  notifyState();
 }
 void stopManual(){if(recording){if(paused)resume(false);end(auto());}}
 // Pause by hand: GPS off until "Fortsetzen"; the pause is written as "P,from,to".
 void pause(){
  if(!recording||paused)return;
  paused=true;pausedAt=System.currentTimeMillis();
  prefs.edit().putBoolean("paused",true).putLong("pausedAt",pausedAt).apply();
  stopAll();state=OFF;notifyState();
 }
 void resume(boolean restart){
  if(!paused)return;
  long now=System.currentTimeMillis();
  write("P,"+pausedAt+","+now);
  paused=false;breakNext=true;stillSince=now;stillAnchor=null;
  prefs.edit().putBoolean("paused",false).apply();
  if(restart&&(auto()||screen))active();
  notifyState();
 }
 // Step detector: 50 steps in a row count as walking, which starts a tour and keeps one alive.
 final SensorEventListener stepper=new SensorEventListener(){
  public void onSensorChanged(SensorEvent e){
   long at=System.currentTimeMillis()-(SystemClock.elapsedRealtimeNanos()-e.timestamp)/1_000_000L;
   step(at);
  }
  public void onAccuracyChanged(Sensor s,int a){}
 };
 boolean stepAllowed(){return Build.VERSION.SDK_INT<29||app.checkSelfPermission("android.permission.ACTIVITY_RECOGNITION")==0;}
 void steps(boolean on){
  SensorManager sm=(SensorManager)app.getSystemService(Context.SENSOR_SERVICE);
  if(sm==null)return;
  if(on&&!stepsOn&&stepAllowed()){
   Sensor s=sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR,true);
   if(s==null)s=sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
   if(s!=null)stepsOn=sm.registerListener(stepper,s,SensorManager.SENSOR_DELAY_NORMAL,5_000_000);
  }else if(!on&&stepsOn){sm.unregisterListener(stepper);stepsOn=false;}
 }
 void step(long at){
  if(at-lastStep>STEP_GAP){bout=0;boutStart=at;}
  lastStep=at;bout++;
  if(bout%STEP_BOUT!=0)return;
  if(!recording&&auto()&&(state==IDLE||state==CHECK)){
   begin(false);start=boutStart;prefs.edit().putLong("start",start).apply();
   for(String s:buffer)write(s);
   buffer.clear();stillSince=at;
   active();
  }else if(recording&&!paused){stillSince=Math.max(stillSince,at);stillAnchor=null;}
 }

 // ---- States ----
 void idle(){
  stopAll();state=IDLE;
  if(!allowed())return;
  for(String p:new String[]{LocationManager.NETWORK_PROVIDER,LocationManager.PASSIVE_PROVIDER})
   try{if(p.equals(LocationManager.PASSIVE_PROVIDER)||lm.isProviderEnabled(p)){lm.requestLocationUpdates(p,30_000,0,this,Looper.getMainLooper());idleOn=true;}}catch(RuntimeException ignored){}
  arm();
  notifyState();
 }
 void check(){
  if(state==CHECK||state==ACTIVE)return;
  stopAll();state=CHECK;checkSince=System.currentTimeMillis();buffer.clear();
  gps();notifyState();
 }
 void active(){
  if(!allowed())return;
  if(state!=ACTIVE){stopAll();state=ACTIVE;gps();}
  lastFixAt=System.currentTimeMillis();
  if(stillAnchor==null){stillAnchor=last;stillSince=System.currentTimeMillis();}
  h.removeCallbacks(watch);h.postDelayed(watch,60_000);
  notifyState();
 }
 void gps(){
  if(!allowed())return;
  try{lm.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000,0,this,Looper.getMainLooper());gpsOn=true;}catch(RuntimeException ignored){}
  h.removeCallbacks(watch);h.postDelayed(watch,60_000);
 }
 void stopAll(){
  if(gpsOn||idleOn)try{lm.removeUpdates(this);}catch(RuntimeException ignored){}
  gpsOn=idleOn=false;disarm();h.removeCallbacks(watch);
 }
 // Wake-up sensor that fires after a few metres of walking or driving, at almost no power.
 final TriggerEventListener motion=new TriggerEventListener(){public void onTrigger(TriggerEvent e){armed=false;if(state==IDLE)check();}};
 void arm(){
  SensorManager sm=(SensorManager)app.getSystemService(Context.SENSOR_SERVICE);
  Sensor s=sm==null?null:sm.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION);
  if(s!=null&&!armed)armed=sm.requestTriggerSensor(motion,s);
 }
 void disarm(){
  if(!armed)return;armed=false;
  SensorManager sm=(SensorManager)app.getSystemService(Context.SENSOR_SERVICE);
  Sensor s=sm==null?null:sm.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION);
  if(s!=null)sm.cancelTriggerSensor(motion,s);
 }
 // Timeouts also run without fixes (tunnel, garage, no signal).
 final Runnable watch=new Runnable(){public void run(){tickTimers(System.currentTimeMillis());if(state==CHECK||state==ACTIVE)h.postDelayed(this,60_000);}};
 // Automatic end: 15 minutes within 150 m (or without any fix) and no walking. The tour then ends at
 // the arrival, not 15 minutes later.
 void tickTimers(long now){
  if(state==CHECK&&now-checkSince>CHECK_LIMIT){if(last!=null)origin=last;idle();}
  else if(state==ACTIVE&&recording&&!manual&&!paused&&auto()&&!autoStopOff()){
   if(now-stillSince>STILL_END)arrive();
  }
 }
 void arrive(){
  long arrival=stillSince;
  for(int i=lines.size()-1;i>=0;i--){
   String[] f=lines.get(i).split(",",-1);
   if(f.length<6||f[0].equals("P"))continue;
   long t=Long.parseLong(f[0]);
   if(t<stillSince)break;
   if(!f[5].isEmpty()&&Double.parseDouble(f[5])>=1.0){arrival=t;break;}
  }
  ArrayList<String> keep=new ArrayList<>();
  for(String s:lines){
   String[] f=s.split(",",-1);
   if(f.length>=6&&!f[0].equals("P")&&Long.parseLong(f[0])>arrival)continue;
   keep.add(s);
  }
  while(!keep.isEmpty()&&keep.get(keep.size()-1).equals("-"))keep.remove(keep.size()-1);
  lines.clear();lines.addAll(keep);recompute();
  try{if(out!=null)out.close();}catch(IOException ignored){}
  out=null;
  try(Writer w=new BufferedWriter(new FileWriter(current))){for(String s:lines){w.write(s);w.write('\n');}}catch(IOException ignored){}
  end(true);
 }

 // ---- Fixes ----
 public void onLocationChanged(Location l){
  long now=System.currentTimeMillis();
  if(state==IDLE){
   if(!l.hasAccuracy()||l.getAccuracy()>250)return;
   if(origin==null){origin=l;return;}
   float d=origin.distanceTo(l);
   if(d>Math.max(200,l.getAccuracy()*1.5))check();
   else if(d<50)origin=l;
   return;
  }
  if(!LocationManager.GPS_PROVIDER.equals(l.getProvider())||!l.hasAccuracy()||l.getAccuracy()>50)return;
  if(state==CHECK){
   if(origin==null)origin=l;
   buffer.add(line(l));
   float d=origin.distanceTo(l);
   if(d>START_DISTANCE){
    begin(false);
    for(String s:buffer)write(s);
    buffer.clear();last=l;stillAnchor=l;stillSince=now;
    active();
   }else tickTimers(now);
   return;
  }
  if(state!=ACTIVE||!recording||paused)return;
  lastFixAt=now;
  if(last!=null&&!breakNext){
   double dt=(l.getTime()-last.getTime())/1000.0,dist=last.distanceTo(l);
   if(dt<=0)return;
   boolean gap=dt>30||dist/dt>130;
   if(gap)breakNext=true;
   else{
    double min=Math.max(2,Math.min(15,Math.max(l.getAccuracy(),last.hasAccuracy()?last.getAccuracy():0)*.55));
    if(l.hasSpeed())peak=Math.max(peak,l.getSpeed()*3.6);
    if(dist<min||(l.hasSpeed()&&l.getSpeed()==0&&dist<min*2)){moveCheck(l,now);return;}
    km+=dist/1000;seconds+=dt;
   }
  }
  if(breakNext&&count>0)write("-");
  breakNext=false;
  if(l.hasSpeed())peak=Math.max(peak,l.getSpeed()*3.6);
  write(line(l));last=l;count++;
  moveCheck(l,now);
  if(count%15==0)notifyState();
 }
 void moveCheck(Location l,long now){
  if(stillAnchor==null||stillAnchor.distanceTo(l)>STILL_RADIUS){stillAnchor=l;stillSince=now;}
  tickTimers(now);
 }
 static String line(Location l){
  String elev=l.hasAltitude()?String.format(Locale.ROOT,"%.1f",Build.VERSION.SDK_INT>=34&&l.hasMslAltitude()?l.getMslAltitudeMeters():l.getAltitude()):"";
  return l.getTime()+","+String.format(Locale.ROOT,"%.7f,%.7f",l.getLatitude(),l.getLongitude())+","+elev+","+Math.round(l.getAccuracy())+","+(l.hasSpeed()?String.format(Locale.ROOT,"%.2f",l.getSpeed()):"")+","+(l.hasBearing()?String.format(Locale.ROOT,"%.1f",l.getBearing()):"");
 }

 // ---- Tour files ----
 void begin(boolean byHand){
  recording=true;manual=byHand;paused=false;start=System.currentTimeMillis();km=seconds=peak=0;count=0;last=null;breakNext=true;
  lines.clear();current.delete();
  prefs.edit().putBoolean("recording",true).putBoolean("manual",byHand).putLong("start",start).putBoolean("paused",false).apply();
 }
 void write(String s){
  lines.add(s);
  try{if(out==null)out=new BufferedWriter(new FileWriter(current,true));out.write(s);out.write('\n');out.flush();}catch(IOException ignored){}
 }
 // Ends the tour. Saved at once in automatic mode, kept as pending for a decision in manual mode.
 void end(boolean save){
  if(!recording)return;
  try{if(out!=null)out.close();}catch(IOException ignored){}
  out=null;recording=false;paused=false;
  prefs.edit().putBoolean("recording",false).putBoolean("paused",false).apply();
  boolean worth=count>=5&&km>=(manual?0.01:0.3);
  if(!worth&&!manual){current.delete();}
  else if(save)store(current,manual);
  else{pending.delete();current.renameTo(pending);prefs.edit().putString("pendingHead",head(manual)).apply();}
  lines.clear();stillAnchor=null;origin=last;
  if(auto()&&service)idle();else{stopAll();state=OFF;}
  notifyState();
 }
 String head(boolean byHand){
  long endTime=last!=null?last.getTime():System.currentTimeMillis();
  return "#"+start+","+endTime+","+String.format(Locale.ROOT,"%.3f,%.0f,%.1f",km,seconds,peak)+","+(byHand?"manuell":"auto");
 }
 void store(File f,boolean byHand){
  File target=new File(dir,start+".csv");
  try(Writer w=new BufferedWriter(new FileWriter(target));BufferedReader r=new BufferedReader(new FileReader(f))){
   w.write(head(byHand));w.write('\n');
   String s;while((s=r.readLine())!=null){w.write(s);w.write('\n');}
  }catch(IOException ignored){}
  f.delete();
 }
 void savePending(){
  if(!pending.exists())return;
  String head=prefs.getString("pendingHead",null);
  File target=new File(dir,(head!=null?head.substring(1,head.indexOf(',')):String.valueOf(System.currentTimeMillis()))+".csv");
  try(Writer w=new BufferedWriter(new FileWriter(target));BufferedReader r=new BufferedReader(new FileReader(pending))){
   if(head!=null){w.write(head);w.write('\n');}
   String s;while((s=r.readLine())!=null){w.write(s);w.write('\n');}
  }catch(IOException ignored){}
  pending.delete();prefs.edit().remove("pendingHead").apply();notifyState();
 }
 void discardPending(){pending.delete();prefs.edit().remove("pendingHead").apply();notifyState();}

 // ---- For the page ----
 String status(){
  try{
   JSONObject o=new JSONObject();
   o.put("auto",auto()).put("state",state).put("recording",recording).put("manual",manual).put("start",start)
    .put("km",km).put("seconds",seconds).put("peak",peak).put("points",lines.size())
    .put("permission",allowed()).put("background",background()).put("battery",batteryFree()).put("screen",screen)
    .put("paused",paused).put("pausedAt",pausedAt).put("noAutoStop",autoStopOff()).put("pauseMin",prefs.getInt("pauseMin",3))
    .put("steps",stepAllowed()).put("stillSince",stillSince);
   String head=prefs.getString("pendingHead",null);
   if(pending.exists()&&head!=null)o.put("pending",head);
   return o.toString();
  }catch(JSONException e){return "{}";}
 }
 String points(int from){
  StringBuilder b=new StringBuilder();
  for(int i=Math.max(0,from);i<lines.size();i++)b.append(lines.get(i)).append('\n');
  return b.toString();
 }
 String pendingPoints(){return read(pending,false);}
 String list(){
  JSONArray a=new JSONArray();
  File[] files=dir.listFiles();
  if(files!=null){
   Arrays.sort(files,new Comparator<File>(){public int compare(File x,File y){return y.getName().compareTo(x.getName());}});
   for(File f:files){
    if(!f.getName().matches("\\d+\\.csv"))continue;
    try(BufferedReader r=new BufferedReader(new FileReader(f))){String s=r.readLine();if(s!=null&&s.startsWith("#"))a.put(s.substring(1));}catch(IOException ignored){}
   }
  }
  return a.toString();
 }
 String read(File f,boolean skipHead){
  StringBuilder b=new StringBuilder();
  try(BufferedReader r=new BufferedReader(new FileReader(f))){String s;boolean first=true;while((s=r.readLine())!=null){if(first&&skipHead&&s.startsWith("#")){first=false;continue;}first=false;b.append(s).append('\n');}}catch(IOException ignored){}
  return b.toString();
 }
 String tour(String id){return id.matches("\\d+")?read(new File(dir,id+".csv"),true):"";}
 void delete(String id){if(id.matches("\\d+"))new File(dir,id+".csv").delete();}

 // Notification text and a nudge to the page.
 void notifyState(){
  String t;
  if(recording&&paused)t="Tour pausiert · "+String.format(Locale.GERMANY,"%.2f km",km);
  else if(recording){
   long mins=Math.round(seconds/60);
   t="Tour läuft · "+String.format(Locale.GERMANY,"%.2f km",km)+" · "+(mins/60)+":"+String.format(Locale.ROOT,"%02d",mins%60)+" h";
  }else if(state==CHECK)t="Bewegung erkannt · prüfe …";
  else if(!allowed())t="Standortzugriff fehlt";
  else t="Automatische Touren aktiv · wartet auf Bewegung";
  TrackService.tourText=t;
  TrackService.refreshText(app);
  if(listener!=null)listener.run();
 }
 Runnable listener;
 public void onProviderDisabled(String p){} public void onProviderEnabled(String p){} public void onStatusChanged(String p,int s,Bundle b){}
}
