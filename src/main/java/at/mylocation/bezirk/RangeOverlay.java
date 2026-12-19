package at.mylocation.bezirk;

import android.content.Context;
import android.graphics.*;
import android.view.View;

final class RangeOverlay extends View {
 private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
 private final float scale;
 private float[] a,b;
 private boolean fixed;
 RangeOverlay(Context c){
  super(c);scale=getResources().getDisplayMetrics().density;
  pen.setTextAlign(Paint.Align.CENTER);pen.setTextSize(15*scale);pen.setFakeBoldText(true);
 }
 void show(float[] start,float[] end,boolean locked){
  a=start;b=end;fixed=locked;invalidate();
 }
 private void dot(Canvas c,float[] p,String name){
  float x=getWidth()*p[0],y=getHeight()*p[1];
  pen.setColor(0xff103c35);c.drawCircle(x,y,7*scale,pen);
  pen.setColor(0xff87ffdb);c.drawCircle(x,y,4*scale,pen);
  pen.setColor(0xff103c35);c.drawCircle(x,y-23*scale,12*scale,pen);
  pen.setColor(0xffffffff);c.drawText(name,x,y-18*scale,pen);
 }
 protected void onDraw(Canvas c){
  if(a!=null && b!=null){
   for(int i=0;i<2;i++){
    pen.setColor(i==0?0xff103c35:0xff87ffdb);pen.setStrokeWidth((i==0?5:2)*scale);
    c.drawLine(a[0]*getWidth(),a[1]*getHeight(),b[0]*getWidth(),b[1]*getHeight(),pen);
   }
  }
  if(a!=null)dot(c,a,"A");
  if(fixed&&b!=null)dot(c,b,"B");
 }
}
