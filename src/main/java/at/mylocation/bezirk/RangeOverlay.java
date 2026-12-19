package at.mylocation.bezirk;

import android.content.Context;
import android.graphics.*;
import android.view.View;

final class RangeOverlay extends View {
 private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
 private final float scale;
 private float[] a,b;
 private boolean fixed,ring;
 private float[][] corners;
 private float[] aim;
 void room(float[][] points,float[] target,boolean preview){corners=points;aim=target;ring=preview;invalidate();}
 private void line(Canvas c,float[] p,float[] q,boolean thin){
  if(p==null||q==null)return;
  for(int i=0;i<2;i++){
   pen.setColor(i==0?0xff103c35:thin?0xccffffff:0xff87ffdb);pen.setStrokeWidth((i==0?(thin?3:5):(thin?1.5f:2))*scale);
   c.drawLine(p[0]*getWidth(),p[1]*getHeight(),q[0]*getWidth(),q[1]*getHeight(),pen);
  }
 }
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
  if(corners!=null && corners.length>0){
   int n=corners.length;
   for(int i=1;i<n;i++)line(c,corners[i-1],corners[i],false);
   if(aim!=null){line(c,corners[n-1],aim,false);if(ring)line(c,aim,corners[0],true);}
   for(int i=0;i<n;i++)if(corners[i]!=null)dot(c,corners[i],String.valueOf(i+1));
  }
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
