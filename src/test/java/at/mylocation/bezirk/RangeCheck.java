package at.mylocation.bezirk;
import java.util.Arrays;
class RangeCheck {
 public static void main(String[] args) {
  RangeFilter f=new RangeFilter();int[] patch=new int[25];long t=0;
  for(int m:new int[]{200,500,1250,2800,5000,7100}){
   f.reset();
   for(int i=0;i<8;i++){
    Arrays.fill(patch,m);patch[1]=0;patch[9]=63000;
    assert f.accept(patch,t+=33333333)==(i>=4&&m>=500&&m<=5000?m:0);
   }
  }
  for(int j=0;j<20;j++){
   Arrays.fill(patch,1000+1000*(j%2));assert f.accept(patch,t+=33333333)==0;
  }
  for(int j=0;j<12;j++){
   Arrays.fill(patch,1800);Arrays.fill(patch,0,9,1200);assert f.accept(patch,t+=33333333)==0;
  }
  Arrays.fill(patch,2400);for(int j=0;j<5;j++)f.accept(patch,t+=33333333);
  assert f.accept(patch,t+=800000000)==0;
  System.out.println("OK");
 }
}
