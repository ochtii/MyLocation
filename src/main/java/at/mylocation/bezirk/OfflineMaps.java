package at.mylocation.bezirk;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceResponse;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

// Offline maps (offline.js): basemap.at tiles of user-selected areas plus the POIs of the area at
// download time. Tiles live in filesDir/offline/tiles/<path after /basemap/> and are shared by
// all areas; Main serves them to the WebView instead of the network (tile(String)).
// OpenStreetMap tiles are never downloaded: their usage policy forbids prefetching.
public class OfflineMaps{
 static final String BASE="https://maps.wien.gv.at/basemap/";
 final Main a;
 final File root,tiles,pois,index;
 volatile boolean cancel;
 volatile Thread job;
 OfflineMaps(Main main){
  a=main;root=new File(a.getFilesDir(),"offline");tiles=new File(root,"tiles");pois=new File(root,"poi");index=new File(root,"regions.json");
 }
 void js(final String s){a.h.post(new Runnable(){public void run(){a.js(s);}});}

 // Offline copy of a basemap.at tile URL, or null.
 File tileFile(String url){
  if(url==null||!url.startsWith(BASE)||url.contains("..")||url.contains("?"))return null;
  File f=new File(tiles,url.substring(BASE.length()));
  return f.isFile()?f:null;
 }
 WebResourceResponse tile(String url){
  File f=tileFile(url);
  if(f==null)return null;
  try{
   WebResourceResponse r=new WebResourceResponse(url.endsWith(".png")?"image/png":"image/jpeg",null,new FileInputStream(f));
   Map<String,String> h=new HashMap<>();h.put("Access-Control-Allow-Origin","*");h.put("Cache-Control","max-age=86400");
   r.setResponseHeaders(h);
   return r;
  }catch(IOException e){return null;}
 }

 synchronized JSONArray regions(){
  try{return new JSONArray(new String(Features.read(new FileInputStream(index),4000000),"UTF-8"));}
  catch(Exception e){return new JSONArray();}
 }
 synchronized void save(JSONArray list)throws IOException{
  root.mkdirs();
  File tmp=new File(root,"regions.tmp");
  try(FileOutputStream out=new FileOutputStream(tmp)){out.write(list.toString().getBytes("UTF-8"));}
  if(!tmp.renameTo(index))throw new IOException();
 }
 static long size(File f){
  if(f.isFile())return f.length();
  long n=0;File[] list=f.listFiles();
  if(list!=null)for(File c:list)n+=size(c);
  return n;
 }
 // Areas plus the storage taken by all offline maps, as offlineState(json).
 @JavascriptInterface public void state(){
  new Thread(new Runnable(){public void run(){
   try{
    JSONObject o=new JSONObject().put("regions",regions()).put("bytes",size(root)).put("busy",job!=null);
    js("offlineState("+o+")");
   }catch(Exception e){js("offlineState(null)");}
  }}).start();
 }
 @JavascriptInterface public String poi(String id){
  try{
   if(!id.matches("[0-9]+"))return "";
   return new String(Features.read(new FileInputStream(new File(pois,id+".json")),40000000),"UTF-8");
  }catch(Exception e){return "";}
 }
 @JavascriptInterface public void cancel(){cancel=true;}

 static int lon2x(double lon,int z){return (int)Math.floor((lon+180)/360*(1<<z));}
 static int lat2y(double lat,int z){
  double r=Math.toRadians(Math.max(-85,Math.min(85,lat)));
  return (int)Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*(1<<z));
 }
 // Tile paths of an area: <layer>/google3857/z/y/x.ext for each layer and zoom.
 static List<String> paths(JSONObject r)throws JSONException{
  List<String> out=new ArrayList<>();
  JSONArray b=r.getJSONArray("bbox"),layers=r.getJSONArray("layers");
  double s=b.getDouble(0),w=b.getDouble(1),n=b.getDouble(2),e=b.getDouble(3);
  for(int l=0;l<layers.length();l++){
   String layer=layers.getString(l),ext=layer.startsWith("bmaporthofoto")||layer.startsWith("bmapgelaende")?".jpeg":".png";
   for(int z=r.getInt("minZ");z<=r.getInt("maxZ");z++){
    int x0=lon2x(w,z),x1=lon2x(e,z),y0=lat2y(n,z),y1=lat2y(s,z);
    for(int x=x0;x<=x1;x++)for(int y=y0;y<=y1;y++)out.add(layer+"/google3857/"+z+"/"+y+"/"+x+ext);
   }
  }
  return out;
 }
 static byte[] get(String url,int limit)throws IOException{
  HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
  try{
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(60000);
   c.setRequestProperty("User-Agent","geoGURU/1.64 (github.com/ochtii/MyLocation)");
   int code=c.getResponseCode();
   if(code==404)return new byte[0];
   if(code!=200)throw new IOException("HTTP "+code);
   return Features.read(c.getInputStream(),limit);
  }finally{c.disconnect();}
 }

 // spec: {name, bbox:[s,w,n,e], minZ, maxZ, layers:[...], poiQuery}
 @JavascriptInterface public boolean start(final String json){
  if(job!=null)return false;
  cancel=false;
  job=new Thread(new Runnable(){public void run(){
   try{
    final JSONObject r=new JSONObject(json);
    final String id=String.valueOf(System.currentTimeMillis());
    r.put("id",id);
    final List<String> list=paths(r);
    if(list.size()>150000)throw new IOException("Bereich zu groß");
    final AtomicInteger done=new AtomicInteger(),failed=new AtomicInteger();
    final AtomicLong bytes=new AtomicLong();
    ExecutorService pool=Executors.newFixedThreadPool(4);
    final long[] tick={0};
    for(final String p:list)pool.execute(new Runnable(){public void run(){
     if(cancel)return;
     File f=new File(tiles,p);
     try{
      if(!f.isFile()){
       byte[] d=get(BASE+p,3000000);
       if(d.length>0){
        f.getParentFile().mkdirs();
        File tmp=new File(f.getPath()+".part");
        try(FileOutputStream out=new FileOutputStream(tmp)){out.write(d);}
        tmp.renameTo(f);
       }
      }
      if(f.isFile())bytes.addAndGet(f.length());
     }catch(IOException e){failed.incrementAndGet();}
     int n=done.incrementAndGet();
     long now=System.currentTimeMillis();
     synchronized(tick){if(now-tick[0]<400&&n<list.size())return;tick[0]=now;}
     js("offlineProgress("+n+","+list.size()+","+bytes.get()+","+failed.get()+")");
    }});
    pool.shutdown();
    while(!pool.awaitTermination(500,TimeUnit.MILLISECONDS))if(cancel)pool.shutdownNow();
    if(cancel){js("offlineDone(null,'Download abgebrochen. Bereits geladene Kacheln bleiben für den nächsten Versuch.')");return;}
    int pc=-1;
    String q=r.optString("poiQuery","");
    r.remove("poiQuery");
    if(!q.isEmpty())try{
     byte[] d=get("https://overpass.openstreetmap.fr/api/interpreter?data="+URLEncoder.encode(q,"UTF-8"),40000000);
     JSONArray el=new JSONObject(new String(d,"UTF-8")).getJSONArray("elements");
     pois.mkdirs();
     try(FileOutputStream out=new FileOutputStream(new File(pois,id+".json"))){out.write(el.toString().getBytes("UTF-8"));}
     pc=el.length();
    }catch(Exception e){pc=-1;}
    r.put("date",System.currentTimeMillis()).put("tiles",list.size()).put("missing",failed.get()).put("bytes",bytes.get()).put("pois",pc);
    JSONArray all=regions();all.put(r);save(all);
    js("offlineDone("+r+",null)");
   }catch(Exception e){
    js("offlineDone(null,"+JSONObject.quote("Download fehlgeschlagen: "+e.getMessage())+")");
   }finally{job=null;}
  }});
  job.start();
  return true;
 }

 // Deletes an area; tiles that another area still covers stay.
 @JavascriptInterface public void delete(final String id){
  new Thread(new Runnable(){public void run(){
   try{
    JSONArray all=regions(),keep=new JSONArray();JSONObject gone=null;
    for(int i=0;i<all.length();i++){JSONObject r=all.getJSONObject(i);if(r.getString("id").equals(id))gone=r;else keep.put(r);}
    if(gone!=null){
     Set<String> used=new HashSet<>();
     for(int i=0;i<keep.length();i++)used.addAll(paths(keep.getJSONObject(i)));
     for(String p:paths(gone))if(!used.contains(p))new File(tiles,p).delete();
     new File(pois,id+".json").delete();
     save(keep);
    }
   }catch(Exception e){}
   state();
  }}).start();
 }
}
