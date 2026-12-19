package at.mylocation.bezirk;

import java.util.Arrays;

final class RangeFilter {
 private final int[] history=new int[5];
 private int count,index;
 private long last;
 void reset(){count=index=0;last=0;}
 // Millimetres. Reject depth discontinuities at edges, then check stability over time.
 int accept(int[] patch,long timestamp){
  if(timestamp<=last||timestamp-last>400000000L)reset();
  last=timestamp;
  int center=patch[12];
  Arrays.sort(patch);
  int median=patch[12],limit=Math.max(40,median/20);
  if(median<500||median>5000||Math.abs(center-median)>limit||
     median-patch[4]>limit||patch[20]-median>limit){reset();return 0;}
  history[index]=median;index=(index+1)%5;
  if(count<5)count++;
  if(count<5)return 0;
  int[] sorted=history.clone();Arrays.sort(sorted);
  if(sorted[4]-sorted[0]>limit)return 0;
  return sorted[2];
 }
}
