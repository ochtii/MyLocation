package at.mylocation.bezirk;

import android.location.*;
import android.os.*;
import android.webkit.JavascriptInterface;
import android.Manifest.permission;
import org.json.JSONObject;

// Independent from tour recording and single-fix requests. Foreground only.
public final class Survey implements LocationListener {
 private final Main a;
 private boolean enabled,registered;
 Survey(Main main){a=main;}
 @JavascriptInterface public void watch(final boolean on){
  a.h.post(new Runnable(){public void run(){
   enabled=on;
   if(!on){pause();return;}
   if(a.checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){
    a.requestPermissions(new String[]{permission.ACCESS_FINE_LOCATION,permission.ACCESS_COARSE_LOCATION},91);
   }else resume();
  }});
 }
 void resume(){
  if(!enabled||registered||!a.visible)return;
  if(a.checkSelfPermission(permission.ACCESS_FINE_LOCATION)!=0){
   a.js("surveyError('Genauen Standort erlauben')");return;
  }
  try{
   a.lm.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000,0,this);
   registered=true;a.w.setKeepScreenOn(true);
   if(!a.lm.isProviderEnabled(LocationManager.GPS_PROVIDER))onProviderDisabled("gps");
  }catch(RuntimeException e){a.js("surveyError('GPS nicht verfügbar')");}
 }
 void pause(){
  if(!registered)return;
  registered=false;
  a.lm.removeUpdates(this);a.features.screen(a.live);
  if(enabled)a.js("surveyError('Warte auf GPS …')");
 }
 public void onLocationChanged(Location l){
  if(!registered||!l.hasAccuracy())return;
  long age=SystemClock.elapsedRealtime()-l.getElapsedRealtimeNanos()/1000000;
  if(age>6000)return;
  try{
   JSONObject d=new JSONObject().put("lat",l.getLatitude()).put("lon",l.getLongitude())
    .put("acc",l.getAccuracy()).put("age",Math.max(0,age)).put("time",l.getTime()).put("mock",l.isFromMockProvider());
   a.js("surveyPosition("+d+")");
  }catch(Exception ignored){}
 }
 public void onProviderDisabled(String provider){if(registered)a.js("surveyError('GPS in den Einstellungen aktivieren')");}
 public void onProviderEnabled(String provider){}
 public void onStatusChanged(String p,int s,Bundle b){}
}
