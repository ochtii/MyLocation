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
 // Intersect the view ray through the crosshair with the horizontal plane y=floor (world).
 static float[] floorHit(com.google.ar.core.Pose view,float[] p,float floor){
  float[] o=view.getTranslation();
  float[] d=view.rotateVector(new float[]{p[8]/p[0],p[9]/p[5],-1});
  float len=(float)Math.sqrt(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]);
  if(d[1]/len>-0.08f)return null;
  float t=(floor-o[1])/d[1];
  if(t<=0||t*len>15)return null;
  return new float[]{o[0]+t*d[0],floor,o[2]+t*d[2]};
 }
 // Shoelace on x/z, square metres.
 static double area(java.util.List<float[]> pts){
  double s=0;
  for(int i=0,n=pts.size();i<n;i++){
   float[] a=pts.get(i),b=pts.get((i+1)%n);
   s+=a[0]*b[2]-b[0]*a[2];
  }
  return Math.abs(s)/2;
 }
 static int lengthMm(float[] v){
  return Math.round(1000f*(float)Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]));
 }
}
