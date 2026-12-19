package at.mylocation.bezirk;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
public class DistrictWidget extends AppWidgetProvider {
 public static void refresh(Context c){
  AppWidgetManager manager=AppWidgetManager.getInstance(c);
  ComponentName target=new ComponentName(c,DistrictWidget.class);
  if(manager.getAppWidgetIds(target).length==0)return;
  RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.district);
  SharedPreferences p=c.getSharedPreferences("widget",0);
  v.setTextViewText(R.id.place,p.getString("place","Standort ermitteln"));
  v.setTextViewText(R.id.when,p.getString("when","Antippen zum Aktualisieren"));
  Intent i=new Intent(c,Main.class).setAction("at.mylocation.UPDATE").addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  v.setOnClickPendingIntent(R.id.widget,PendingIntent.getActivity(c,23,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
  manager.updateAppWidget(target,v);
 }
 public void onUpdate(Context c,AppWidgetManager m,int[] ids){refresh(c);}
 public void onDeleted(Context c,int[] ids){if(AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c,DistrictWidget.class)).length==0)onDisabled(c);}
 public void onDisabled(Context c){c.getSharedPreferences("widget",0).edit().clear().apply();}
}
