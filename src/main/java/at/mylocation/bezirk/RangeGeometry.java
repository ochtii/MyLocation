package at.mylocation.bezirk;

// OpenGL view coordinates. ARCore depth is measured along the optical axis.
final class RangeGeometry {
 static float[] center(float[] projection,int depthMm){
  float z=depthMm/1000f;
  return new float[]{z*projection[8]/projection[0],z*projection[9]/projection[5],-z};
 }
 static float[] screen(float[] p,float[] point){
  if(point[2]>=-0.01f)return null;
  float x=-p[0]*point[0]/point[2]-p[8],y=-p[5]*point[1]/point[2]-p[9];
  return new float[]{(1+x)/2,(1-y)/2};
 }
 static int lengthMm(float[] v){
  return Math.round(1000f*(float)Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]));
 }
}
