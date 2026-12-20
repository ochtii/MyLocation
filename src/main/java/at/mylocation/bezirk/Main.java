package at.mylocation.bezirk;
import android.app.Activity;
import android.os.*;
import android.location.*;
import android.content.*;
import android.webkit.*;
import android.Manifest.permission;
import java.util.*;
import org.json.*;
public class Main extends Activity implements LocationListener {
 final Survey survey=new Survey(this);
 WebView w; LocationManager lm; Handler h=new Handler(Looper.getMainLooper());
 Location best; boolean active; long started;
 void js(String s){if(!isDestroyed())w.evaluateJavascript(s,null);}
 volatile OfflineMaps offline;
 protected void onCreate(Bundle b){
 super.onCreate(b);
 getWindow().setStatusBarColor(Build.VERSION.SDK_INT>=31?getColor(android.R.color.system_accent1_800):0xff103c35);
 lm=(LocationManager)getSystemService(LOCATION_SERVICE);
 w=new WebView(this);setContentView(w);
 WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setUserAgentString(s.getUserAgentString()+" geoGURU/1.64 (at.mylocation.bezirk)");
 w.setWebChromeClient(new WebChromeClient());
 // Keep the page alive while a tour runs in the background.
 w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT,false);
 w.setWebViewClient(new WebViewClient(){
 public void onPageFinished(WebView v,String url){pageReady=true;deliverShare();}
 // Saved offline map tiles are served from the device, online or not.
 public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
  return offline==null?null:offline.tile(r.getUrl().toString());
 }
 public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
 if("https".equals(r.getUrl().getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(Exception e){}
 return true;}});
 features=new Features(this);w.addJavascriptInterface(features,"Native");
 w.addJavascriptInterface(new Bridge(),"Device");
 w.addJavascriptInterface(survey,"Survey");
 offline=new OfflineMaps(this);w.addJavascriptInterface(offline,"Offline");
 w.loadUrl("file:///android_asset/index.html");
 receive(getIntent());
 recorder=TourRecorder.get(this);
 recorder.listener=new Runnable(){public void run(){js("window.tourChanged&&tourChanged()");}};
 TrackService.refresh(this);
 }
 // Shared text or a geo:/maps link from another app. Short Google Maps links are resolved first,
 // because only the full link carries the coordinates.
 String pendingShare; boolean pageReady;
 void receive(Intent i){
  if(i==null)return;
  String text=null;
  if(Intent.ACTION_SEND.equals(i.getAction())){
   CharSequence t=i.getCharSequenceExtra(Intent.EXTRA_TEXT),sub=i.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
   text=(sub!=null&&t!=null&&!t.toString().contains(sub)?sub+"\n":"")+(t!=null?t:"");
  }else if(Intent.ACTION_VIEW.equals(i.getAction())&&i.getData()!=null)text=i.getDataString();
  if(text==null||text.trim().isEmpty()||text.length()>4000)return;
  final String shared=text;
  new Thread(new Runnable(){public void run(){
   String out=shared;
   java.util.regex.Matcher m=java.util.regex.Pattern.compile("https://(maps\\.app\\.goo\\.gl|goo\\.gl/maps)/\\S+").matcher(shared);
   if(m.find())try{
    String url=m.group();
    for(int k=0;k<6;k++){
     java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();
     c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(8000);
     c.setRequestProperty("User-Agent","Mozilla/5.0 (Linux; Android) geoGURU");
     int code=c.getResponseCode();String next=c.getHeaderField("Location");c.disconnect();
     if(code/100!=3||next==null)break;
     url=new java.net.URL(new java.net.URL(url),next).toString();
    }
    out=shared+"\n"+url;
   }catch(Exception e){}
   final String result=out;
   h.post(new Runnable(){public void run(){pendingShare=result;deliverShare();}});
  }}).start();
 }
 void deliverShare(){
  if(!pageReady||pendingShare==null)return;
  js("window.sharedText&&sharedText("+JSONObject.quote(pendingShare)+")");pendingShare=null;
 }
 // System dark mode or wallpaper colours changed while the app runs.
 public void onConfigurationChanged(android.content.res.Configuration c){
  super.onConfigurationChanged(c);
  js("window.systemTheme&&systemTheme()");
 }
 private android.speech.tts.TextToSpeech tts;private boolean ttsReady;private String ttsPending;
 // Navigation prompts: the engine starts on first use, a prompt said before it is ready waits for it.
 void say(String text){
  if(ttsReady){tts.speak(text,android.speech.tts.TextToSpeech.QUEUE_FLUSH,null,"nav");return;}
  ttsPending=text;
  if(tts==null)tts=new android.speech.tts.TextToSpeech(this,new android.speech.tts.TextToSpeech.OnInitListener(){public void onInit(int status){
   if(status!=android.speech.tts.TextToSpeech.SUCCESS||tts==null)return;
   tts.setLanguage(Locale.GERMAN);ttsReady=true;
   if(ttsPending!=null){tts.speak(ttsPending,android.speech.tts.TextToSpeech.QUEUE_FLUSH,null,"nav");ttsPending=null;}
  }});
 }
 public class Bridge{
 @JavascriptInterface public String mapStyle(){return getSharedPreferences("map",0).getString("style","osm");}
 @JavascriptInterface public void saveMapStyle(String style){getSharedPreferences("map",0).edit().putString("style",style).apply();}
 @JavascriptInterface public int layers(){return getSharedPreferences("map",0).getInt("layers",3);}
 @JavascriptInterface public void saveLayers(int flags){getSharedPreferences("map",0).edit().putInt("layers",flags&3).apply();}
 @JavascriptInterface public void tracking(final boolean enable){
  h.post(new Runnable(){public void run(){
   stopFix();requesting=false;live=enable;
   if(enable)start();
  }});
 }
 @JavascriptInterface public void liveNotice(final String text){
  h.post(new Runnable(){public void run(){if(live&&active)TrackService.update(Main.this,text);}});
 }
 // Status and navigation bar in the colour of the page header (Material You and dark mode).
 @JavascriptInterface public void statusBar(final String color){
  h.post(new Runnable(){public void run(){
   try{
    int c=android.graphics.Color.parseColor(color);
    getWindow().setStatusBarColor(c);getWindow().setNavigationBarColor(c);
    double y=.2126*android.graphics.Color.red(c)+.7152*android.graphics.Color.green(c)+.0722*android.graphics.Color.blue(c);
    int flags=w.getSystemUiVisibility()&~(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    if(y>150)flags|=android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
    w.setSystemUiVisibility(flags);
   }catch(Exception e){}
  }});
 }
 @JavascriptInterface public String tourStatus(){return recorder.status();}
 @JavascriptInterface public String tourPoints(int from){return recorder.points(from);}
 @JavascriptInterface public String tourPending(){return recorder.pendingPoints();}
 @JavascriptInterface public String tours(){return recorder.list();}
 @JavascriptInterface public String tourData(String id){return recorder.tour(id);}
 @JavascriptInterface public void tourDelete(final String id){h.post(new Runnable(){public void run(){recorder.delete(id);}});}
 @JavascriptInterface public void tourAuto(final boolean on){h.post(new Runnable(){public void run(){recorder.setAuto(on);if(on)Main.this.tourSetup(93);}});}
 @JavascriptInterface public void tourSetup(){h.post(new Runnable(){public void run(){Main.this.tourSetup(93);}});}
 @JavascriptInterface public void tourStart(){h.post(new Runnable(){public void run(){
  if(checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},93);return;}
  recorder.startManual();}});}
 @JavascriptInterface public void tourPause(){h.post(new Runnable(){public void run(){recorder.pause();}});}
 @JavascriptInterface public void tourResume(){h.post(new Runnable(){public void run(){recorder.resume(true);}});}
 @JavascriptInterface public void tourOption(final String key,final String value){h.post(new Runnable(){public void run(){recorder.option(key,value);}});}
 @JavascriptInterface public void tourStop(){h.post(new Runnable(){public void run(){recorder.stopManual();}});}
 @JavascriptInterface public void tourSave(){h.post(new Runnable(){public void run(){recorder.savePending();}});}
 @JavascriptInterface public void tourDiscard(){h.post(new Runnable(){public void run(){recorder.discardPending();}});}
 @JavascriptInterface public void speak(final String text){h.post(new Runnable(){public void run(){say(text);}});}
 @JavascriptInterface public void keepAwake(final boolean on){h.post(new Runnable(){public void run(){
  if(on)getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
 }});}
 @JavascriptInterface public void tourScreen(final boolean open){h.post(new Runnable(){public void run(){tourOpen=open;recorder.screen(open&&visible);}});}
 @JavascriptInterface public void locate(){h.post(new Runnable(){public void run(){live=false;start();}});}
 @JavascriptInterface public void share(final String text){
  h.post(new Runnable(){public void run(){
   if(isFinishing() || isDestroyed())return;
   Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain");
   send.putExtra(Intent.EXTRA_TEXT,text);
   try{startActivity(Intent.createChooser(send,"Standort teilen"));}
   catch(ActivityNotFoundException e){
    android.widget.Toast.makeText(Main.this,"Keine App zum Teilen verfügbar",android.widget.Toast.LENGTH_SHORT).show();
   }
  }});
 }
 @JavascriptInterface public void copy(final String t){h.post(new Runnable(){public void run(){((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Standort",t));}});}
 @JavascriptInterface public void address(final double lat,final double lon,final int id){
 new Thread(new Runnable(){public void run(){
 final JSONArray a=new JSONArray();
 try{
 Address x=new Geocoder(Main.this,Locale.GERMANY).getFromLocation(lat,lon,1).get(0);
 String road=x.getThoroughfare(),num=x.getSubThoroughfare();
 a.put(road==null?"":road+(num==null?"":" "+num));a.put(x.getPostalCode());a.put(x.getLocality()!=null?x.getLocality():x.getSubAdminArea());a.put(x.getCountryCode());
 }catch(Exception e){
  // No Android geocoder result (missing service or no hit): OpenStreetMap Nominatim, one request per lookup.
  java.net.HttpURLConnection c=null;
  try{
   c=(java.net.HttpURLConnection)new java.net.URL(String.format(Locale.US,"https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=de&lat=%.6f&lon=%.6f",lat,lon)).openConnection();
   c.setConnectTimeout(6000);c.setReadTimeout(10000);
   c.setRequestProperty("User-Agent","geoGURU/1.64 (github.com/ochtii/MyLocation)");
   if(c.getResponseCode()==200){
    JSONObject ad=new JSONObject(new String(Features.read(c.getInputStream(),200000),"UTF-8")).getJSONObject("address");
    String road=ad.optString("road",ad.optString("pedestrian",ad.optString("path",""))),num=ad.optString("house_number","");
    String place=ad.optString("city",ad.optString("town",ad.optString("village",ad.optString("municipality",""))));
    a.put(road.isEmpty()?"":road+(num.isEmpty()?"":" "+num));a.put(ad.optString("postcode",""));a.put(place);a.put(ad.optString("country_code","").toUpperCase(Locale.ROOT));
   }
  }catch(Exception f){}
  finally{if(c!=null)c.disconnect();}
 }
 h.post(new Runnable(){public void run(){js("result("+id+","+a+")");}});
 }}).start();
 }
 }
 boolean live, visible, requesting;
 OnNmeaMessageListener nmea=new OnNmeaMessageListener(){
  public void onNmeaMessage(String sentence,long timestamp){
   if(!live||!active||sentence==null)return;
   String[] fields=sentence.split("[,*]",-1);
   if(fields.length<10)return;
   JSONArray data=new JSONArray();
   if(fields[0].endsWith("RMC") && "A".equals(fields[2])){
    data.put("RMC").put(fields[7]).put(fields[8]);
   }else if(fields[0].endsWith("GGA") && fields.length>=13){
    data.put("GGA").put(fields[6]).put(fields[7]).put(fields[8]).put("M".equals(fields[10])?fields[9]:"").put("M".equals(fields[12])?fields[11]:"");
   }else if(fields[0].endsWith("GSA") && fields.length>=18){
    data.put("GSA").put(fields[2]).put(fields[15]).put(fields[16]).put(fields[17]);
   }else return;
   js("nmeaData("+data+","+timestamp+")");
  }
 };
 long lastGps;
 void recoverGps(){
  if(!live||!active||SystemClock.elapsedRealtime()-lastGps<1500)return;
  try{
   Location cached=lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
   if(cached!=null && cached.getElapsedRealtimeNanos()/1000000>=started)liveLocation(cached);
  }catch(RuntimeException ignored){}
 }
 static void optional(JSONObject d,String key,double value)throws JSONException{
  if(!Double.isNaN(value)&&!Double.isInfinite(value))d.put(key,value);
 }
 GnssStatus.Callback satellites=new GnssStatus.Callback(){
  public void onSatelliteStatusChanged(GnssStatus s){
   if(!live||!active)return;
   JSONArray rows=new JSONArray();
   try{
    for(int i=0;i<s.getSatelliteCount();i++){
     JSONArray row=new JSONArray();
     row.put(s.getConstellationType(i)).put(s.getSvid(i)).put(s.usedInFix(i))
        .put(Math.round(s.getCn0DbHz(i))).put(Math.round(s.getElevationDegrees(i)))
        .put(Math.round(s.getAzimuthDegrees(i)));
     row.put(s.hasCarrierFrequencyHz(i)?Math.round(s.getCarrierFrequencyHz(i)/10000f)/100.0:JSONObject.NULL);
     row.put(s.hasAlmanacData(i)).put(s.hasEphemerisData(i));
     row.put(Build.VERSION.SDK_INT>=30 && s.hasBasebandCn0DbHz(i)?Math.round(s.getBasebandCn0DbHz(i)):JSONObject.NULL);
     rows.put(row);
    }
    js("satelliteData("+rows+")");
    recoverGps();
   }catch(RuntimeException ignored){}
  }
  public void onFirstFix(int ms){if(live)js("firstFix("+ms+")");}
  public void onStopped(){if(live)js("satelliteData([])");}
 };
 void liveLocation(Location l){
  long t=l.getElapsedRealtimeNanos()/1000000;
  boolean gps="gps".equals(l.getProvider());
  long now=SystemClock.elapsedRealtime();
  if(t<started-3000 || now-t>10000 || (gps && t<=lastGps))return;
  try{
   JSONObject d=new JSONObject();
   d.put("lat",l.getLatitude()).put("lon",l.getLongitude()).put("time",l.getTime())
    .put("provider",l.getProvider()).put("mock",l.isFromMockProvider())
    .put("age",Math.max(0,SystemClock.elapsedRealtime()-t));
   if(l.hasAccuracy())optional(d,"acc",l.getAccuracy());
   if(l.hasAltitude())optional(d,"alt",l.getAltitude());
   if(l.hasSpeed())optional(d,"speed",l.getSpeed());
   if(l.hasBearing())optional(d,"bearing",l.getBearing());
   if(l.hasVerticalAccuracy())optional(d,"vertical",l.getVerticalAccuracyMeters());
   if(l.hasSpeedAccuracy())optional(d,"speedAcc",l.getSpeedAccuracyMetersPerSecond());
   if(l.hasBearingAccuracy())optional(d,"bearingAcc",l.getBearingAccuracyDegrees());
   if(Build.VERSION.SDK_INT>=34){
    if(l.hasMslAltitude())optional(d,"msl",l.getMslAltitudeMeters());
    if(l.hasMslAltitudeAccuracy())optional(d,"mslAcc",l.getMslAltitudeAccuracyMeters());
   }
   if(Build.VERSION.SDK_INT>=29 && l.hasElapsedRealtimeUncertaintyNanos())
    optional(d,"uncertainty",l.getElapsedRealtimeUncertaintyNanos());
   d.put("elapsed",t);
   if(gps)lastGps=t;
   js("acceptLocation("+d+")");
  }catch(JSONException ignored){}
 }
 Features features; TourRecorder recorder; boolean tourOpen;
 // Permissions for automatic tours, one after the other: location, background location ("Immer
 // zulassen"), notifications, and no battery optimisation so Android does not stop the service.
 void tourSetup(int step){
  if(step<=93&&checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},93);return;}
  if(step<=94&&Build.VERSION.SDK_INT>=29&&checkSelfPermission("android.permission.ACCESS_BACKGROUND_LOCATION")!=0){requestPermissions(new String[]{"android.permission.ACCESS_BACKGROUND_LOCATION"},94);return;}
  if(step<=95&&Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},95);return;}
  if(step<=96&&Build.VERSION.SDK_INT>=29&&checkSelfPermission("android.permission.ACTIVITY_RECOGNITION")!=0){requestPermissions(new String[]{"android.permission.ACTIVITY_RECOGNITION"},96);return;}
  PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
  if(step<=97&&pm!=null&&!pm.isIgnoringBatteryOptimizations(getPackageName()))
   try{startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,android.net.Uri.parse("package:"+getPackageName())));}catch(RuntimeException e){}
  TrackService.refresh(this);if(recorder.service){recorder.steps(true);recorder.serviceUp();}
  js("window.tourChanged&&tourChanged()");
 }
 protected void onResume(){super.onResume();features.resume();}
 protected void onPause(){features.pause();super.onPause();}
 protected void onNewIntent(Intent i){
  super.onNewIntent(i);
  if("at.mylocation.UPDATE".equals(i.getAction()))js("widgetLocate()");
  if(TrackService.STOP.equals(i.getAction())){if(live)js("stopLive()");else TrackService.live(this,false);}
  receive(i);
 }
 protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);features.result(request,result,data);}
 protected void onStart(){super.onStart();visible=true;survey.resume();recorder.screen(tourOpen);}
 void start(){
 if(!visible){live=false;js("fail('App nicht sichtbar.')");return;}
 if(checkSelfPermission(permission.ACCESS_COARSE_LOCATION)!=0){requesting=true;requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},7);return;}
 stopFix();lastGps=-10000;best=null;started=SystemClock.elapsedRealtime();
 for(String p:new String[]{"gps","fused","network"})try{
 if(lm.isProviderEnabled(p)){lm.requestLocationUpdates(p,live?1000:500,0,this);active=true;}
 }catch(Exception e){}
 if(!active){live=false;js("fail('Bitte Standort in den Einstellungen aktivieren.')");return;}
 if(live){features.screen(true);
  TrackService.text="Live-Standort läuft";TrackService.live(this,true);
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0&&!getSharedPreferences("tools",0).getBoolean("askedNotify",false)){
   getSharedPreferences("tools",0).edit().putBoolean("askedNotify",true).apply();
   requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},92);
  }
  if(checkSelfPermission(permission.ACCESS_FINE_LOCATION)==0)
   try{lm.registerGnssStatusCallback(satellites,h);}catch(RuntimeException ignored){}
  if(checkSelfPermission(permission.ACCESS_FINE_LOCATION)==0)
   try{lm.addNmeaListener(nmea,h);}catch(RuntimeException ignored){}
 }else h.postDelayed(timeout,20000);
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] g){
 if(code==91){survey.resume();return;}
 if(code==92)return;
 if(code>=93&&code<=96){
  boolean ok=g.length>0&&g[0]==0;
  if(!ok&&code<95){js("tourNotice("+JSONObject.quote(code==93?"Ohne Standortzugriff keine Touren.":"Für automatische Touren im Hintergrund „Immer zulassen“ wählen.")+")");js("window.tourChanged&&tourChanged()");return;}
  tourSetup(code+1);return;
 }
 if(code==84){features.photoPermission(g.length>0&&g[0]==0);return;}
 if(code!=7||!requesting)return;requesting=false;
 if(checkSelfPermission(permission.ACCESS_COARSE_LOCATION)==0)start();
 else{live=false;js("fail('Standortzugriff fehlt. In den App-Einstellungen erlauben.')");}}
 Runnable timeout=new Runnable(){public void run(){finishFix();}};
 void stopFix(){if(live)features.screen(false);TrackService.live(this,false);h.removeCallbacks(timeout);if(active){
  active=false;
  try{lm.removeUpdates(this);}catch(RuntimeException ignored){}
  try{lm.removeNmeaListener(nmea);}catch(RuntimeException ignored){}
  try{lm.unregisterGnssStatusCallback(satellites);}catch(RuntimeException ignored){}
 }}
 void finishFix(){stopFix();if(best==null)js("fail('Kein GPS-Empfang. Versuche es im Freien erneut.')");
 else js("showFix("+best.getLatitude()+","+best.getLongitude()+","+Math.ceil(best.getAccuracy())+")");}
 public void onLocationChanged(Location l){
 if(!active||l.getElapsedRealtimeNanos()/1000000<started-15000)return;
 if(live){liveLocation(l);return;}
 if(best==null||l.getAccuracy()<best.getAccuracy())best=l;
 if(best.getAccuracy()<=25)finishFix();
 else if(checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){h.removeCallbacks(timeout);h.postDelayed(timeout,2000);}
 }
 public void onProviderDisabled(String p){}public void onProviderEnabled(String p){}public void onStatusChanged(String p,int s,Bundle b){}
 // A live tour keeps running in the background (TrackService); a single fix is paused.
 protected void onStop(){survey.pause();visible=false;requesting=false;recorder.screen(false);super.onStop();
 if(!live&&active){stopFix();js("fail('Abfrage pausiert. Bitte erneut starten.')");}}
 public void onBackPressed(){w.evaluateJavascript("closeOverlay()",new ValueCallback<String>(){public void onReceiveValue(String v){if(!"true".equals(v))moveTaskToBack(true);}});}
 protected void onDestroy(){if(tts!=null){tts.shutdown();tts=null;ttsReady=false;}if(live){live=false;stopFix();}TrackService.live(this,false);recorder.listener=null;recorder.screen(false);features.pool.shutdownNow();w.destroy();super.onDestroy();}
}
