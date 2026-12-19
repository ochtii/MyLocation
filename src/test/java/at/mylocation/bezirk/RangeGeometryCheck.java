package at.mylocation.bezirk;

import com.google.ar.core.Pose;

class RangeGeometryCheck {
 public static void main(String[] args){
  float[] p=new float[16];p[0]=1.7f;p[5]=2.1f;
  Pose camera=Pose.IDENTITY;
  Pose anchor=Pose.makeTranslation(camera.transformPoint(RangeGeometry.center(p,2000)));
  // Both targets are two metres in front of the camera, but the phone moved.
  camera=Pose.makeTranslation(.3f,.4f,0);
  float[] b=camera.transformPoint(RangeGeometry.center(p,2000));
  float[] local=anchor.inverse().transformPoint(b);
  assert RangeGeometry.lengthMm(local)==500;
  assert RangeGeometry.lengthMm(anchor.inverse().transformPoint(
    camera.transformPoint(RangeGeometry.center(p,3200))))==1300;
  // Turn ninety degrees around the vertical axis.
  Pose turned=Pose.makeRotation(0,.7071068f,0,.7071068f);
  assert RangeGeometry.lengthMm(anchor.inverse().transformPoint(
    turned.transformPoint(RangeGeometry.center(p,2000))))==2828;
  assert RangeGeometry.screen(p,new float[]{0,0,1})==null;
  p[8]=.06f;p[9]=-.09f;
  float[] center=RangeGeometry.center(p,2150);
  float[] screen=RangeGeometry.screen(p,center);
  assert Math.abs(screen[0]-.5)<1e-6 && Math.abs(screen[1]-.5)<1e-6;
  assert RangeGeometry.lengthMm(turned.inverse().transformPoint(turned.transformPoint(local)))==500;
  System.out.println("3D OK");
 }
}
