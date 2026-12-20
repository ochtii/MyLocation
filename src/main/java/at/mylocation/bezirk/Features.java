package at.mylocation.bezirk;
import android.app.*;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.graphics.*;
import android.hardware.*;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.MediaStore;
import android.view.*;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import android.util.Base64;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;
import java.io.*;
import java.net.*;
import java.text.SimpleDateFormat;
import java.util.zip.GZIPInputStream;

public class Features implements SensorEventListener{
 final Main a;
 final SensorManager sensors;
 final SharedPreferences prefs;
 final ExecutorService pool=Executors.newFixedThreadPool(3);
 long compassTick,widgetTick,pressureTick;
 String place="",stamp,photo,gpx;
 volatile float correction;
 final float[] rotation=new float[9],motionSum=new float[2];
 boolean hasRotation,motion;
 long motionTick,gyroTick;
 double turn;
 Features(Main main){
  a=main;sensors=(SensorManager)a.getSystemService(Context.SENSOR_SERVICE);
  prefs=a.getSharedPreferences("tools",0);
  File[] files=a.getCacheDir().listFiles();
  if(files!=null)for(File f:files)if(f.getName().matches("(camera|Standort|QR)-.*[.](jpg|png)")&&System.currentTimeMillis()-f.lastModified()>86400000L)f.delete();
 }
 void toast(final String msg){a.h.post(new Runnable(){public void run(){Toast.makeText(a,msg,Toast.LENGTH_SHORT).show();}});}
 void send(final String s){a.h.post(new Runnable(){public void run(){a.js(s);}});}
 @JavascriptInterface public void atlas(final int id,final String url){
  pool.execute(new Runnable(){public void run(){
   HttpURLConnection c=null;
   try{
    if("geocoder".equals(url)){
     if(new android.location.Geocoder(a,Locale.GERMANY).getFromLocation(48.2083,16.3731,1).isEmpty())throw new IOException();
     send("atlasResult("+id+",'T0s=')");return;
    }
    boolean ok=false;
    for(String prefix:new String[]{"kataster.bev.gv.at/tiles/","kataster.bev.gv.at/at.gv.bev.kataster/api/all/?","voibos.rechenraum.com/voibos/voibos?","data.wien.gv.at/daten/geo?","overpass.openstreetmap.fr/api/interpreter?","s3.amazonaws.com/elevation-tiles-prod/terrarium/","api.open-meteo.com/v1/","maps.wien.gv.at/basemap/","maps.wien.gv.at/wmts/","tile.openstreetmap.org/","gibs.earthdata.nasa.gov/wmts/","inspire.lfrz.gv.at/000801/wms?","edikte.justiz.gv.at/edikte/ex/exedi3.nsf/","sdi.noe.gv.at/at.gv.noe.geoserver/OGD/wms?","ags.doris.at/arcgis/services/","gis.stmk.gv.at/arcgis/services/","gis.ktn.gv.at/arcgis/services/","service.salzburg.gv.at/arcgis/services/","services3.arcgis.com/hG7UfxX49PQ8XkXh/arcgis/rest/services/FLW_Flaechenwidmung/","vogis.cnv.at/mapserver/mapserv?","gisenterprise.bgld.gv.at/arcgis/services/","routing.openstreetmap.de/routed-"})
     if(url.startsWith("https://"+prefix))ok=true;
    if(!ok||url.length()>2048||url.contains(".."))throw new IOException();
    c=(HttpURLConnection)new URL(url).openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(18000);
    c.setRequestProperty("User-Agent","geoGURU/1.63 (github.com/ochtii/MyLocation)");
    if(c.getResponseCode()!=200)throw new IOException();
    byte[] data=read(c.getInputStream(),4000000);
    if(data.length>2 && data[0]==31 && data[1]==(byte)139)data=read(new GZIPInputStream(new ByteArrayInputStream(data)),6000000);
    send("atlasResult("+id+",'"+Base64.encodeToString(data,Base64.NO_WRAP)+"')");
   }catch(Exception e){send("atlasResult("+id+",null)");}
   finally{if(c!=null)c.disconnect();}
  }});
 }
 // Municipality data of a foreign country (abroad.js): cached in filesDir/abroad, refreshed after
 // 180 days, sent to JS as Base64 of the gzip file.
 @JavascriptInterface public void abroad(final int id,final String cc){
  pool.execute(new Runnable(){public void run(){
   HttpURLConnection c=null;
   try{
    if(!cc.matches("[A-Z]{2}"))throw new IOException();
    File dir=new File(a.getFilesDir(),"abroad");dir.mkdirs();
    File file=new File(dir,cc+"-2024.json.gz");
    byte[] data=null;
    if(!file.exists()||System.currentTimeMillis()-file.lastModified()>180L*86400000L){
     try{
      c=(HttpURLConnection)new URL("https://raw.githubusercontent.com/ochtii/MyLocation/main/data/abroad/"+cc+".json.gz").openConnection();
      c.setConnectTimeout(8000);c.setReadTimeout(30000);
      c.setRequestProperty("User-Agent","geoGURU/1.63 (github.com/ochtii/MyLocation)");
      if(c.getResponseCode()!=200)throw new IOException();
      data=read(c.getInputStream(),12000000);
      if(data.length<20||data[0]!=31||data[1]!=(byte)139)throw new IOException();
      File tmp=new File(dir,cc+".tmp");
      FileOutputStream out=new FileOutputStream(tmp);out.write(data);out.close();
      if(!tmp.renameTo(file))throw new IOException();
     }catch(IOException e){data=null;}
    }
    if(data==null){
     if(!file.exists())throw new IOException();
     data=read(new FileInputStream(file),12000000);
    }
    send("abroadResult("+id+",'"+Base64.encodeToString(data,Base64.NO_WRAP)+"')");
   }catch(Exception e){send("abroadResult("+id+",null)");}
   finally{if(c!=null)c.disconnect();}
  }});
 }
 @JavascriptInterface public String localService(String name){
  try{
   if(name.equals("ARCore"))return com.google.ar.core.ArCoreApk.getInstance().checkAvailability(a).toString();
   if(name.equals("Kamera"))return a.getPackageManager().hasSystemFeature("android.hardware.camera.any")?"Vorhanden":"Fehlt";
   if(name.equals("GPS")||name.equals("Netzwerkstandort")||name.equals("Fused")){
    android.location.LocationManager lm=(android.location.LocationManager)a.getSystemService(Context.LOCATION_SERVICE);
    String provider=name.equals("GPS")?"gps":name.equals("Fused")?"fused":"network";
    if(!lm.getAllProviders().contains(provider))return "Fehlt";
    return lm.isProviderEnabled(provider)?"Aktiv":"Inaktiv";
   }
   return sensors.getDefaultSensor(name.equals("Kompass")?Sensor.TYPE_ROTATION_VECTOR:Sensor.TYPE_PRESSURE)==null?"Fehlt":"Vorhanden";
  }catch(Throwable e){return "Unbekannt";}
 }
 @JavascriptInterface public String version(){
  try{
   android.content.pm.PackageInfo p=a.getPackageManager().getPackageInfo(a.getPackageName(),0);
   return new JSONObject().put("name",p.versionName).put("code",android.os.Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode).put("updated",p.lastUpdateTime).toString();
  }catch(Exception e){return "{}";}
 }
 // Forward geocoding limited to Austria: [label, lat, lon, hasStreet].
 @JavascriptInterface public void geocode(final int id,final String query){
  pool.execute(new Runnable(){public void run(){
   JSONArray rows=new JSONArray();
   try{
    if(query.length()>120)throw new IOException();
    List<android.location.Address> found=new android.location.Geocoder(a,Locale.GERMANY).getFromLocationName(query+", Österreich",10,46.3,9.4,49.1,17.2);
    for(android.location.Address x:found){
     if(!x.hasLatitude()||!x.hasLongitude())continue;
     String label=x.getMaxAddressLineIndex()>=0?x.getAddressLine(0):x.getFeatureName();
     if(label==null)continue;
     label=label.replaceAll(",\\s*(Österreich|Austria)$","");
     rows.put(new JSONArray().put(label).put(x.getLatitude()).put(x.getLongitude()).put(x.getThoroughfare()!=null));
    }
   }catch(Exception e){}
   send("geocodeResult("+id+","+rows+")");
  }});
 }
 @JavascriptInterface public boolean fromWidget(){return "at.mylocation.UPDATE".equals(a.getIntent().getAction());}
 @JavascriptInterface public void district(final String name,double lat,double lon){
  correction=new GeomagneticField((float)lat,(float)lon,0,System.currentTimeMillis()).getDeclination();
  final long now=System.currentTimeMillis();
  if(place.equals(name)&&now-widgetTick<60000)return;
  if(AppWidgetManager.getInstance(a).getAppWidgetIds(new ComponentName(a,DistrictWidget.class)).length==0)return;
  place=name;widgetTick=now;
  String time=new SimpleDateFormat("dd.MM. HH:mm",Locale.GERMANY).format(new Date(now));
  a.getSharedPreferences("widget",0).edit().putString("place",name).putString("when",time+" · Aktualisieren ↻").apply();
  DistrictWidget.refresh(a);
 }
 @JavascriptInterface public boolean option(String key,boolean fallback){return prefs.getBoolean(key,fallback);}
 @JavascriptInterface public void save(final String key,final boolean value){
  prefs.edit().putBoolean(key,value).apply();
  if(key.equals("awake"))a.h.post(new Runnable(){public void run(){screen(a.live);}});
 }
 @JavascriptInterface public int number(String key,int fallback){return prefs.getInt(key,fallback);}
 // Material You: the phone's dynamic colour tones (Android 12+) and whether the system is in dark mode.
 @JavascriptInterface public String palette(){
  try{
   JSONObject o=new JSONObject();
   o.put("dark",(a.getResources().getConfiguration().uiMode&android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES);
   if(android.os.Build.VERSION.SDK_INT>=31){
    int[][] ids={
     {android.R.color.system_accent1_0,android.R.color.system_accent1_10,android.R.color.system_accent1_50,android.R.color.system_accent1_100,android.R.color.system_accent1_200,android.R.color.system_accent1_300,android.R.color.system_accent1_400,android.R.color.system_accent1_500,android.R.color.system_accent1_600,android.R.color.system_accent1_700,android.R.color.system_accent1_800,android.R.color.system_accent1_900,android.R.color.system_accent1_1000},
     {android.R.color.system_neutral2_0,android.R.color.system_neutral2_10,android.R.color.system_neutral2_50,android.R.color.system_neutral2_100,android.R.color.system_neutral2_200,android.R.color.system_neutral2_300,android.R.color.system_neutral2_400,android.R.color.system_neutral2_500,android.R.color.system_neutral2_600,android.R.color.system_neutral2_700,android.R.color.system_neutral2_800,android.R.color.system_neutral2_900,android.R.color.system_neutral2_1000}};
    String[] names={"accent","neutral"};
    for(int k=0;k<2;k++){JSONArray t=new JSONArray();for(int id:ids[k])t.put(String.format("#%06x",a.getColor(id)&0xffffff));o.put(names[k],t);}
   }
   return o.toString();
  }catch(Exception e){return "{}";}
 }
 @JavascriptInterface public String text(String key){return prefs.getString("text:"+key,"");}
 @JavascriptInterface public void saveText(String key,String value){if(value.length()<200000)prefs.edit().putString("text:"+key,value).apply();}
 @JavascriptInterface public void saveNumber(final String key,final int value){prefs.edit().putInt(key,value).apply();}
 void screen(boolean active){a.w.setKeepScreenOn(active&&option("awake",true));}
 void resume(){
  for(int type:new int[]{Sensor.TYPE_ROTATION_VECTOR,Sensor.TYPE_PRESSURE}){
   Sensor s=sensors.getDefaultSensor(type);
   if(s!=null)sensors.registerListener(this,s,SensorManager.SENSOR_DELAY_UI);
  }
  if(motion)motionSensor(true);
  screen(a.live);
 }
 void pause(){sensors.unregisterListener(this);}
 void motionSensor(boolean on){
  // Linear acceleration for driving dynamics, gyroscope for turns while GPS is lost (tunnel dead reckoning).
  for(int type:new int[]{Sensor.TYPE_LINEAR_ACCELERATION,Sensor.TYPE_GYROSCOPE}){
   Sensor s=sensors.getDefaultSensor(type);
   if(s==null)continue;
   if(on)sensors.registerListener(this,s,SensorManager.SENSOR_DELAY_GAME);else sensors.unregisterListener(this,s);
  }
  gyroTick=0;
 }
 // Horizontal acceleration in m/s², rotated to true north: [east, north]. Only while the tour view asks for it.
 @JavascriptInterface public boolean motion(final boolean on){
  a.h.post(new Runnable(){public void run(){
   if(motion==on)return;
   motion=on;motionSum[0]=motionSum[1]=0;motionSensor(on);
  }});
  return sensors.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION)!=null;
 }
 public void onAccuracyChanged(Sensor s,int value){}
 public void onSensorChanged(SensorEvent event){
  if(event.sensor.getType()==Sensor.TYPE_GYROSCOPE){
   if(!motion||!hasRotation)return;
   // Rotation rate about the world's vertical axis, integrated to a running turn angle (counterclockwise positive).
   float[] r=rotation,v=event.values;
   if(gyroTick!=0){double dt=(event.timestamp-gyroTick)/1e9;if(dt<.5)turn+=(r[6]*v[0]+r[7]*v[1]+r[8]*v[2])*dt;}
   gyroTick=event.timestamp;
   return;
  }
  if(event.sensor.getType()==Sensor.TYPE_LINEAR_ACCELERATION){
   if(!motion||!hasRotation)return;
   float[] r=rotation,v=event.values;
   float e=r[0]*v[0]+r[1]*v[1]+r[2]*v[2],n=r[3]*v[0]+r[4]*v[1]+r[5]*v[2];
   double d=Math.toRadians(correction);
   float te=(float)(e*Math.cos(d)+n*Math.sin(d)),tn=(float)(-e*Math.sin(d)+n*Math.cos(d));
   motionSum[0]+=.2f*(te-motionSum[0]);motionSum[1]+=.2f*(tn-motionSum[1]);
   if(event.timestamp-motionTick<100000000L)return;
   motionTick=event.timestamp;
   a.js("window.motionData && motionData("+motionSum[0]+","+motionSum[1]+","+Math.toDegrees(turn)+")");
   return;
  }  if(event.sensor.getType()==Sensor.TYPE_PRESSURE){
   if(event.timestamp-pressureTick<500000000L)return;pressureTick=event.timestamp;
   a.js("window.instrument && instrument(null,"+event.values[0]+")");return;
  }
  if(event.sensor.getType()!=Sensor.TYPE_ROTATION_VECTOR)return;
  SensorManager.getRotationMatrixFromVector(rotation,event.values);hasRotation=true;
  if(event.timestamp-compassTick<125000000)return;
  compassTick=event.timestamp;
  float[] r=rotation.clone(),remap=new float[9],orientation=new float[3];
  int rot=a.getWindowManager().getDefaultDisplay().getRotation();
  int[] axes={SensorManager.AXIS_X,SensorManager.AXIS_Y,SensorManager.AXIS_MINUS_X,SensorManager.AXIS_MINUS_Y};
  SensorManager.remapCoordinateSystem(r,axes[rot],axes[(rot+1)%4],remap);
  SensorManager.getOrientation(remap,orientation);
  int angle=(Math.round((float)Math.toDegrees(orientation[0])+correction)+360)%360;
  a.js("window.instrument && instrument("+angle+",null)");
 }
 static byte[] read(InputStream input,int limit)throws IOException{
  try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buf=new byte[8192];int n;
   while((n=in.read(buf))!=-1){if(out.size()+n>limit)throw new IOException();out.write(buf,0,n);}
   return out.toByteArray();
  }
 }
 @JavascriptInterface public void fetch(final int id,final boolean weather,final double lat,final double lon){
  pool.execute(new Runnable(){public void run(){
   HttpURLConnection c=null;
   try{
    int x=(int)Math.floor((lon+180)/360*65536);
    int y=(int)Math.floor((1-Math.log(Math.tan(Math.PI/4+Math.toRadians(lat)/2))/Math.PI)*32768);
    String url=weather?"https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+"&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timeformat=unixtime":
     "https://kataster.bev.gv.at/tiles/kataster/16/"+x+"/"+y+".pbf";
    c=(HttpURLConnection)new URL(url).openConnection();
    c.setRequestProperty("User-Agent","geoGURU/1.63 (at.mylocation.bezirk)");
    c.setConnectTimeout(8500);c.setReadTimeout(10000);c.setInstanceFollowRedirects(false);
    byte[] data=read(c.getInputStream(),3000000);
    if(data.length>2 && data[0]==31 && data[1]==(byte)139)data=read(new GZIPInputStream(new ByteArrayInputStream(data)),5000000);
    send("receivedData("+id+",'"+Base64.encodeToString(data,Base64.NO_WRAP)+"')");
   }catch(Exception e){send("receivedData("+id+",null)");}
   finally{if(c!=null)c.disconnect();}
  }});
 }
 @JavascriptInterface public void terrain(final int id,final int index,final double lat,final double lon){
  pool.execute(new Runnable(){public void run(){
   HttpURLConnection c=null;
   try{
    String url="https://voibos.rechenraum.com/voibos/voibos?name=hoehenservice&Koordinate="+lon+","+lat+"&CRS=4326";
    c=(HttpURLConnection)new URL(url).openConnection();
    c.setRequestProperty("User-Agent","geoGURU/1.63 (at.mylocation.bezirk)");
    c.setConnectTimeout(8000);c.setReadTimeout(10000);c.setInstanceFollowRedirects(false);
    JSONObject data=new JSONObject(new String(read(c.getInputStream(),65536),"UTF-8"));
    if(!"erfolgreich".equals(data.optString("abfragestatus"))||data.isNull("hoeheDTM"))throw new IOException();
    double h=data.getDouble("hoeheDTM");
    if(!(h>0 && h<4000))throw new IOException();
    send("terrainResult("+id+","+index+","+h+","+JSONObject.quote(data.optString("flugjahr",""))+")");
   }catch(Exception e){send("terrainResult("+id+","+index+")");}
   finally{if(c!=null)c.disconnect();}
  }});
 }
 @JavascriptInterface public void heights(final int id,final double lat1,final double lon1,final double lat2,final double lon2){
  pool.execute(new Runnable(){public void run(){
   HttpURLConnection c=null;
   try{
    String url="https://api.open-meteo.com/v1/elevation?latitude="+lat1+","+lat2+"&longitude="+lon1+","+lon2;
    c=(HttpURLConnection)new URL(url).openConnection();
    c.setRequestProperty("User-Agent","geoGURU/1.63 (at.mylocation.bezirk)");
    c.setConnectTimeout(8000);c.setReadTimeout(10000);c.setInstanceFollowRedirects(false);
    JSONArray values=new JSONObject(new String(read(c.getInputStream(),65536),"UTF-8")).getJSONArray("elevation");
    if(values.length()!=2||values.isNull(0)||values.isNull(1))throw new IOException();
    send("heightResult("+id+","+values.getDouble(0)+","+values.getDouble(1)+")");
   }catch(Exception e){send("heightResult("+id+")");}
   finally{if(c!=null)c.disconnect();}
  }});
 }
 private volatile String report;
 @JavascriptInterface public void saveReport(final String content){
  a.h.post(new Runnable(){public void run(){
   if(report!=null)return;
   report=content;
   Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
   i.setType("application/pdf").putExtra(Intent.EXTRA_TITLE,"Messprotokoll-"+System.currentTimeMillis()+".pdf");
   try{a.startActivityForResult(i,85);}catch(Exception e){report=null;toast("Dateiauswahl nicht verfügbar");}
  }});
 }
 void writeReport(final Intent data){
  final String pdf=report;report=null;
  if(pdf==null||data==null||data.getData()==null||!"content".equals(data.getData().getScheme()))return;
  pool.execute(new Runnable(){public void run(){
   try{
    try(OutputStream out=a.getContentResolver().openOutputStream(data.getData(),"wt")){
     out.write(Base64.decode(pdf,Base64.DEFAULT));
    }
    toast("Messprotokoll gespeichert");
   }catch(Exception e){toast("PDF konnte nicht gespeichert werden");}
  }});
 }
 @JavascriptInterface public void document(final String content){
  a.h.post(new Runnable(){public void run(){
   gpx=content;
   boolean load=content.isEmpty();
   Intent i=new Intent(load?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
   i.setType(load?"*/*":"application/gpx+xml");
   if(!load)i.putExtra(Intent.EXTRA_TITLE,"geoGURU-"+System.currentTimeMillis()+".gpx");
   try{a.startActivityForResult(i,load?81:82);}catch(Exception e){toast("Dateiauswahl nicht verfügbar");}
  }});
 }
 @JavascriptInterface public void range(){scan(false);}
 @JavascriptInterface public void roomScan(){scan(true);}
 void scan(final boolean room){a.h.post(new Runnable(){public void run(){
  if(!a.live&&!a.isFinishing())a.startActivityForResult(new Intent(a,RangeActivity.class).putExtra("room",room),86);
 }});}
 String pendingCaption;
 void photoPermission(boolean granted){
  String caption=pendingCaption;pendingCaption=null;
  if(granted&&caption!=null)camera(caption);else toast("Für das Standortfoto wird Kamerazugriff benötigt.");
 }
 @JavascriptInterface public void camera(final String caption){
  a.h.post(new Runnable(){public void run(){
   if(a.checkSelfPermission(android.Manifest.permission.CAMERA)!=0){pendingCaption=caption;a.requestPermissions(new String[]{android.Manifest.permission.CAMERA},84);return;}
   stamp=caption;photo="camera-"+UUID.randomUUID()+".jpg";
   Uri output=MediaFiles.uri(photo);
   Intent i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,output);
   i.setClipData(ClipData.newRawUri("Foto",output));
   i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
   try{a.startActivityForResult(i,83);}catch(Exception e){toast("Keine Kamera verfügbar");}
  }});
 }
 @JavascriptInterface public void qr(final String png){
  pool.execute(new Runnable(){public void run(){
   try{
    File f=new File(a.getCacheDir(),"QR-"+UUID.randomUUID()+".png");
    try(FileOutputStream out=new FileOutputStream(f)){out.write(Base64.decode(png,Base64.DEFAULT));}
    share(f,"image/png");
   }catch(Exception e){toast("QR-Code konnte nicht geteilt werden");}
  }});
 }
 void share(final File file,final String type){
  a.h.post(new Runnable(){public void run(){
   Uri uri=MediaFiles.uri(file.getName());
   Intent i=new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,uri);
   i.setClipData(ClipData.newRawUri("Standort",uri));i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
   try{a.startActivity(Intent.createChooser(i,"Bild teilen"));}catch(Exception e){toast("Teilen nicht möglich");}
  }});
 }
 void result(final int request,int code,final Intent data){
  if(request==85){if(code==Activity.RESULT_OK)writeReport(data);else report=null;return;}
  if(request==86){
   String room=code==Activity.RESULT_OK&&data!=null?data.getStringExtra("room"):null;
   if(room!=null&&room.matches("\\{\"h\":(null|[0-9.]+),\"p\":\\[[-0-9.,\\[\\]]{0,2000}\\]\\}"))send("roomResult("+room+")");
   return;
  }
  if(code!=Activity.RESULT_OK){if(request==83&&photo!=null)new File(a.getCacheDir(),photo).delete();return;}
  if(request<81||request>83)return;
  pool.execute(new Runnable(){public void run(){
   try{
    if(request==83){stampPhoto();return;}
    Uri uri=data.getData();
    if(!"content".equals(uri.getScheme()))throw new IOException();
    if(request==81){
     byte[] b=read(a.getContentResolver().openInputStream(uri),5000000);
     send("loadGpx(Geo.utf8(bytes('"+Base64.encodeToString(b,Base64.NO_WRAP)+"')))");
    }else{
     try(OutputStream out=a.getContentResolver().openOutputStream(uri,"wt")){out.write(gpx.getBytes("UTF-8"));}
     toast("GPX gespeichert");gpx=null;
    }
   }catch(Exception e){toast(request==83?"Standortfoto fehlgeschlagen":"Dateifehler · Import bis 5 MB");}
  }});
 }
 void stampPhoto()throws Exception{
  File in=new File(a.getCacheDir(),photo);
  try{
   String path=in.getAbsolutePath();
   BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeFile(path,o);
   o.inJustDecodeBounds=false;o.inSampleSize=1;
   while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>2800)o.inSampleSize*=2;
   Bitmap bitmap=BitmapFactory.decodeFile(path,o);
   int rotation=new ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);
   Matrix m=new Matrix();m.postRotate(rotation==6?90:rotation==3?180:rotation==8?270:0);
   Bitmap src=Bitmap.createBitmap(bitmap,0,0,bitmap.getWidth(),bitmap.getHeight(),m,true);
   int w=src.getWidth(),h=src.getHeight();
   Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
   Canvas c=new Canvas(out);c.drawBitmap(src,0,0,null);
   Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setTextSize(Math.min(w,h)*.034f);
   float step=p.getTextSize()*1.45f;
   String[] lines=stamp.split("\n");
   p.setColor(0xDB0C342F);c.drawRect(0,h-step*(lines.length+.7f),w,h,p);p.setColor(Color.WHITE);
   for(int i=0;i<lines.length;i++){
    String line=lines[i];p.setTextScaleX(1);p.setTextScaleX(Math.min(1,(w-step)/Math.max(1,p.measureText(line))));
    c.drawText(line,step/2,h-step*(lines.length-i-.38f),p);
   }
   File f=new File(a.getCacheDir(),"Standort-"+UUID.randomUUID()+".jpg");
   try(FileOutputStream stream=new FileOutputStream(f)){out.compress(Bitmap.CompressFormat.JPEG,93,stream);}
   if(android.os.Build.VERSION.SDK_INT>=29){
    ContentValues values=new ContentValues();values.put("_display_name",f.getName());values.put("mime_type","image/jpeg");
    values.put("relative_path","Pictures/geoGURU");values.put("is_pending",1);
    Uri u=null;
    try{
     u=a.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,values);
     try(OutputStream stream=a.getContentResolver().openOutputStream(u)){out.compress(Bitmap.CompressFormat.JPEG,93,stream);}
     values.clear();values.put("is_pending",0);a.getContentResolver().update(u,values,null,null);toast("Foto in Pictures/geoGURU gespeichert");
    }catch(Exception e){if(u!=null)a.getContentResolver().delete(u,null,null);toast("Bitte über Teilen speichern");}
   }
   share(f,"image/jpeg");
  }finally{in.delete();}
 }
}
