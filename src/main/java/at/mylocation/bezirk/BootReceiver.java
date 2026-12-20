package at.mylocation.bezirk;

import android.content.*;

// Automatic tours start again after a reboot or an app update.
public final class BootReceiver extends BroadcastReceiver {
 public void onReceive(Context c,Intent i){
  String a=i.getAction();
  if((Intent.ACTION_BOOT_COMPLETED.equals(a)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(a))
     &&c.getSharedPreferences("tour",0).getBoolean("auto",false))TrackService.start(c);
 }
}
