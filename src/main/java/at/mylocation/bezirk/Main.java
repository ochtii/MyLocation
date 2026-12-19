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
 WebView w; LocationManager lm; Handler h=new Handler(Looper.getMainLooper());
 Location best; boolean active; long started;
 void js(String s){if(!isDestroyed())w.evaluateJavascript(s,null);}
 protected void onCreate(Bundle b){
 super.onCreate(b);
 getWindow().setStatusBarColor(0xff103c35);
 lm=(LocationManager)getSystemService(LOCATION_SERVICE);
 w=new WebView(this);setContentView(w);
 WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setUserAgentString(s.getUserAgentString()+" MyLocationAT/1.6 (at.mylocation.bezirk)");
 w.setWebViewClient(new WebViewClient(){
 public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
 if("https".equals(r.getUrl().getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(Exception e){}
 return true;}});
 w.addJavascriptInterface(new Bridge(),"Device");
 w.loadUrl("file:///android_asset/index.html");
 }
 public class Bridge{
 @JavascriptInterface public int layers(){return getSharedPreferences("map",0).getInt("layers",3);}
 @JavascriptInterface public void saveLayers(int flags){getSharedPreferences("map",0).edit().putInt("layers",flags&3).apply();}
 @JavascriptInterface public void locate(){h.post(new Runnable(){public void run(){start();}});}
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
 }catch(Exception e){}
 h.post(new Runnable(){public void run(){js("result("+id+","+a+")");}});
 }}).start();
 }
 }
 void start(){
 if(checkSelfPermission(permission.ACCESS_COARSE_LOCATION)!=0){requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},7);return;}
 stopFix();best=null;started=SystemClock.elapsedRealtime();
 for(String p:new String[]{"fused","gps","network"})try{
 if(lm.isProviderEnabled(p)){lm.requestLocationUpdates(p,500,0,this);active=true;}
 }catch(Exception e){}
 if(!active){js("fail('Bitte Standort in den Einstellungen aktivieren.')");return;}
 h.postDelayed(timeout,20000);
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] g){
 if(checkSelfPermission(permission.ACCESS_COARSE_LOCATION)==0)start();else js("fail('Standortzugriff fehlt. In den App-Einstellungen erlauben.')");}
 Runnable timeout=new Runnable(){public void run(){finishFix();}};
 void stopFix(){h.removeCallbacks(timeout);if(active)lm.removeUpdates(this);active=false;}
 void finishFix(){stopFix();if(best==null)js("fail('Kein GPS-Empfang. Versuche es im Freien erneut.')");
 else js("showFix("+best.getLatitude()+","+best.getLongitude()+","+Math.ceil(best.getAccuracy())+")");}
 public void onLocationChanged(Location l){
 if(!active||l.getElapsedRealtimeNanos()/1000000<started-15000)return;
 if(best==null||l.getAccuracy()<best.getAccuracy())best=l;
 if(best.getAccuracy()<=25)finishFix();
 else if(checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){h.removeCallbacks(timeout);h.postDelayed(timeout,2000);}
 }
 public void onProviderDisabled(String p){}public void onProviderEnabled(String p){}public void onStatusChanged(String p,int s,Bundle b){}
 protected void onStop(){super.onStop();if(active){stopFix();js("fail('Abfrage pausiert. Bitte erneut starten.')");}}
 protected void onDestroy(){w.destroy();super.onDestroy();}
}
