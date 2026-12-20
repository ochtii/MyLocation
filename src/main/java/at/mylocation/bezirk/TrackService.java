package at.mylocation.bezirk;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;

// Foreground service that keeps the process alive for the live view (Main owns those listeners)
// and for automatic tours (TourRecorder records in here). It runs while either needs it, restarts
// after Android stops the process and, in automatic mode, after a reboot or an app update.
public final class TrackService extends Service {
 static final String STOP="at.mylocation.STOP_LIVE",END_TOUR="at.mylocation.END_TOUR",CHANNEL="tour";
 static volatile String text="Live-Standort läuft",tourText="";
 static volatile boolean live;
 static void start(Context c){
  try{
   Intent i=new Intent(c,TrackService.class);
   if(Build.VERSION.SDK_INT>=26)c.startForegroundService(i);else c.startService(i);
  }catch(RuntimeException ignored){}
 }
 static void stop(Context c){try{c.stopService(new Intent(c,TrackService.class));}catch(RuntimeException ignored){}}
 static boolean needed(Context c){return live||TourRecorder.get(c).auto();}
 // Starts or stops the service to match what is needed now.
 static void refresh(Context c){if(needed(c))start(c);else stop(c);}
 static void live(Context c,boolean on){live=on;if(on)start(c);else{refresh(c);refreshText(c);}}
 static void update(Context c,String t){text=t;refreshText(c);}
 static void refreshText(Context c){
  if(!needed(c))return;
  NotificationManager m=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE);
  try{m.notify(41,build(c));}catch(RuntimeException ignored){}
 }
 static Notification build(Context c){
  NotificationManager m=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE);
  if(m.getNotificationChannel(CHANNEL)==null)
   m.createNotificationChannel(new NotificationChannel(CHANNEL,"Live und Touren",NotificationManager.IMPORTANCE_LOW));
  TourRecorder r=TourRecorder.get(c);
  Intent open=new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  int flags=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
  String body=live?(r.recording?text+" · "+tourText:text):tourText;
  Notification.Builder b=new Notification.Builder(c,CHANNEL)
   .setSmallIcon(R.drawable.pin).setContentTitle(live?"MyLocation · Live":"MyLocation · Touren").setContentText(body)
   .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_NAVIGATION)
   .setContentIntent(PendingIntent.getActivity(c,41,open,flags));
  if(live){
   Intent end=new Intent(c,Main.class).setAction(STOP).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   b.addAction(new Notification.Action.Builder(null,"Live beenden",PendingIntent.getActivity(c,42,end,flags)).build());
  }
  if(r.recording&&r.auto())
   b.addAction(new Notification.Action.Builder(null,"Tour beenden",PendingIntent.getService(c,43,new Intent(c,TrackService.class).setAction(END_TOUR),flags)).build());
  return b.build();
 }
 public void onCreate(){super.onCreate();}
 public int onStartCommand(Intent intent,int flags,int id){
  try{
   if(Build.VERSION.SDK_INT>=29)startForeground(41,build(this),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
   else startForeground(41,build(this));
  }catch(RuntimeException e){stopSelf();return START_NOT_STICKY;}
  TourRecorder r=TourRecorder.get(this);
  if(intent!=null&&END_TOUR.equals(intent.getAction()))r.stopManual();
  if(!needed(this)){stopSelf();return START_NOT_STICKY;}
  r.serviceUp();
  return START_STICKY;
 }
 // Swiping the app away ends the live view, automatic tours keep running.
 public void onTaskRemoved(Intent root){live=false;if(!TourRecorder.get(this).auto())stopSelf();else refreshText(this);}
 public void onDestroy(){TourRecorder.get(this).serviceDown();super.onDestroy();}
 public IBinder onBind(Intent i){return null;}
}
