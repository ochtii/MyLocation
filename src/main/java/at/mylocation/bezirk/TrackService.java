package at.mylocation.bezirk;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;

// Keeps the process in the foreground while a live tour runs, so location updates
// continue with the screen off or another app open. Main still owns the listeners.
public final class TrackService extends Service {
 static final String STOP="at.mylocation.STOP_LIVE",CHANNEL="tour";
 static volatile String text="Live-Tour läuft";
 static void start(Context c){
  try{
   Intent i=new Intent(c,TrackService.class);
   if(Build.VERSION.SDK_INT>=26)c.startForegroundService(i);else c.startService(i);
  }catch(RuntimeException ignored){}
 }
 static void stop(Context c){try{c.stopService(new Intent(c,TrackService.class));}catch(RuntimeException ignored){}}
 static void update(Context c,String t){
  text=t;
  NotificationManager m=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE);
  try{m.notify(41,build(c));}catch(RuntimeException ignored){}
 }
 static Notification build(Context c){
  NotificationManager m=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE);
  if(m.getNotificationChannel(CHANNEL)==null)
   m.createNotificationChannel(new NotificationChannel(CHANNEL,"Live-Tour",NotificationManager.IMPORTANCE_LOW));
  Intent open=new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  Intent end=new Intent(c,Main.class).setAction(STOP).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  int flags=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
  return new Notification.Builder(c,CHANNEL)
   .setSmallIcon(R.drawable.pin).setContentTitle("MyLocation · Live-Tour").setContentText(text)
   .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_NAVIGATION)
   .setContentIntent(PendingIntent.getActivity(c,41,open,flags))
   .addAction(new Notification.Action.Builder(null,"Tour beenden",PendingIntent.getActivity(c,42,end,flags)).build())
   .build();
 }
 public int onStartCommand(Intent intent,int flags,int id){
  try{
   if(Build.VERSION.SDK_INT>=29)startForeground(41,build(this),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
   else startForeground(41,build(this));
  }catch(RuntimeException e){stopSelf();}
  return START_NOT_STICKY;
 }
 public void onTaskRemoved(Intent root){stopSelf();}
 public IBinder onBind(Intent i){return null;}
}
