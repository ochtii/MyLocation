package at.mylocation.bezirk;

import android.app.Activity;
import android.media.Image;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.*;
import android.widget.*;
import com.google.ar.core.*;
import com.google.ar.core.exceptions.NotYetAvailableException;
import java.nio.*;
import java.util.Locale;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;
import static android.opengl.GLES20.*;
import static android.opengl.GLES11Ext.GL_TEXTURE_EXTERNAL_OES;

public final class RangeActivity extends Activity implements GLSurfaceView.Renderer {
 private GLSurfaceView preview;
 private TextView reading,hint,target;
 private Button hold,reset,single,pair;
 private RangeOverlay overlay;
 private volatile boolean twoPoints;
 private volatile int generation;
 private volatile long request;
 private int renderGeneration,step;
 private Anchor origin;
 private float[] endpoint;
 private final float[] projection=new float[16];
 private Session session;
 private boolean asked,installing,running;
 private volatile boolean failed,frozen;
 private final RangeFilter filter=new RangeFilter();
 private int width,height,texture,program,rotation=-1;
 private long lastFrame,lastUpdate,lastGood,frameTime;
 private boolean bindTexture;
 private final float[] corners={-1,-1,1,-1,-1,1,1,1},uv=new float[8];
 private final FloatBuffer quad=buffer(),tex=buffer();
 private static FloatBuffer buffer(){return ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer();}
 private int dp(int n){return Math.round(getResources().getDisplayMetrics().density*n);}
 private TextView label(String name,int size){
  TextView v=new TextView(this);v.setText(name);v.setTextSize(size);v.setTextColor(0xffffffff);
  v.setGravity(Gravity.CENTER);v.setShadowLayer(5,0,1,0xff000000);return v;
 }
 protected void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  FrameLayout root=new FrameLayout(this);
  preview=new GLSurfaceView(this);preview.setEGLContextClientVersion(2);preview.setRenderer(this);
  root.addView(preview);
  overlay=new RangeOverlay(this);root.addView(overlay);
  LinearLayout modes=new LinearLayout(this);modes.setGravity(Gravity.CENTER);
  modes.setBackgroundColor(0xec103c35);
  single=new Button(this);single.setText("Zum Ziel");
  pair=new Button(this);pair.setText("Zwei Punkte");
  single.setOnClickListener(new View.OnClickListener(){public void onClick(View v){if(twoPoints)choose(false);}});
  pair.setOnClickListener(new View.OnClickListener(){public void onClick(View v){if(!twoPoints)choose(true);}});
  modes.addView(single);modes.addView(pair);
  root.addView(modes,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
  target=label("⊕",36);
  root.addView(target,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
  panel.setGravity(Gravity.CENTER);panel.setBackgroundColor(0xec103c35);
  panel.setPadding(dp(12),dp(6),dp(12),dp(8));
  reading=label("–",29);hint=label("Kamera wird vorbereitet …",14);
  panel.addView(reading);panel.addView(hint);
  LinearLayout actions=new LinearLayout(this);
  hold=new Button(this);hold.setText("Wert halten");hold.setEnabled(false);
  hold.setOnClickListener(new View.OnClickListener(){public void onClick(View v){
   if(twoPoints){
    if(step==2){choose(true);return;}
    if(SystemClock.elapsedRealtime()-lastGood<=250){
     hold.setEnabled(false);request=SystemClock.elapsedRealtime();
    }
    return;
   }
   if(!frozen && SystemClock.elapsedRealtime()-lastGood>400)return;
   frozen=!frozen;hold.setText(frozen?"Weiter":"Wert halten");
   if(frozen){hint.setText("Gespeicherter Messwert · Kamera läuft weiter");target.setVisibility(View.INVISIBLE);}
   else{target.setVisibility(View.VISIBLE);display(0,"Ziel ruhig anvisieren");}
  }});
  Button done=new Button(this);done.setText("Zurück");done.setOnClickListener(new View.OnClickListener(){public void onClick(View v){finish();}});
  reset=new Button(this);reset.setText("Neu");
  reset.setOnClickListener(new View.OnClickListener(){public void onClick(View v){choose(true);}});
  for(Button btt:new Button[]{hold,reset,done}){
   btt.setAllCaps(false);btt.setMinWidth(0);btt.setMinimumWidth(0);btt.setTextSize(14);
   actions.addView(btt);
  }
  panel.addView(actions);choose(false);
  root.addView(panel,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));setContentView(root);
 }
 private void choose(boolean pairMode){
  if(failed)return;
  twoPoints=pairMode;request=0;frozen=false;generation++;
  step=0;overlay.show(null,null,false);target.setVisibility(View.VISIBLE);
  reset.setVisibility(View.GONE);
  single.setText(pairMode?"Zum Ziel":"✓ Zum Ziel");pair.setText(pairMode?"✓ Zwei Punkte":"Zwei Punkte");
  hold.setText(pairMode?"A setzen":"Wert halten");
  display(0,pairMode?"Startpunkt A anvisieren":"Ziel anvisieren");
 }
 private void display(int mm,String status){
  if(mm>0)lastGood=SystemClock.elapsedRealtime();
  hold.setEnabled(mm>0);target.setTextColor(mm>0?0xff78ffd9:0xffffffff);
  reading.setText(mm>0?String.format(Locale.GERMAN,"≈ %.2f m",mm/1000.0):"–");hint.setText(status);
 }
 private void fail(final String message){
  failed=true;
  runOnUiThread(new Runnable(){public void run(){overlay.show(null,null,false);target.setVisibility(View.GONE);reset.setVisibility(View.GONE);display(0,message);}});
 }
 protected void onResume(){
  super.onResume();
  if(failed)return;
  if(checkSelfPermission(android.Manifest.permission.CAMERA)!=0){
   if(asked){fail("Kamerazugriff fehlt. Bitte in den App-Einstellungen erlauben.");return;}
   asked=true;requestPermissions(new String[]{android.Manifest.permission.CAMERA},1);return;
  }
  try{
   if(session==null){
    if(ArCoreApk.getInstance().requestInstall(this,!installing)==ArCoreApk.InstallStatus.INSTALL_REQUESTED){installing=true;return;}
    session=new Session(this);
    if(!session.isDepthModeSupported(Config.DepthMode.AUTOMATIC)){
     fail("Keine AR-Tiefendaten auf diesem Gerät. Nutze die Streckenmessung auf der Karte.");return;
    }
    Config config=session.getConfig();config.setDepthMode(Config.DepthMode.AUTOMATIC);
    config.setFocusMode(Config.FocusMode.AUTO);session.configure(config);
   }
   filter.reset();lastFrame=0;rotation=-1;bindTexture=true;
   if(!frozen)display(0,"Handy langsam seitlich bewegen");
   session.resume();running=true;preview.onResume();
  }catch(Exception e){fail("AR-Kamera nicht verfügbar. Prüfe Gerät, Kamera und Google Play-Dienste für AR.");}
  catch(LinkageError e){fail("ARCore wird auf diesem Gerät nicht unterstützt.");}
 }
 protected void onPause(){
  if(running){preview.onPause();request=0;session.pause();running=false;}
  super.onPause();
 }
 protected void onDestroy(){if(session!=null){clearPoints();session.close();}super.onDestroy();}
 private static int shader(int type,String src){
  int id=glCreateShader(type);glShaderSource(id,src);glCompileShader(id);return id;
 }
 public void onSurfaceCreated(GL10 gl,EGLConfig config){
  int[] ids=new int[1];glGenTextures(1,ids,0);texture=ids[0];bindTexture=true;
  glBindTexture(GL_TEXTURE_EXTERNAL_OES,texture);
  glTexParameteri(GL_TEXTURE_EXTERNAL_OES,GL_TEXTURE_MIN_FILTER,GL_LINEAR);
  glTexParameteri(GL_TEXTURE_EXTERNAL_OES,GL_TEXTURE_MAG_FILTER,GL_LINEAR);
  glTexParameteri(GL_TEXTURE_EXTERNAL_OES,GL_TEXTURE_WRAP_S,GL_CLAMP_TO_EDGE);
  glTexParameteri(GL_TEXTURE_EXTERNAL_OES,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
  program=glCreateProgram();
  glAttachShader(program,shader(GL_VERTEX_SHADER,"attribute vec2 pos,uv; varying vec2 v; void main(){v=uv;gl_Position=vec4(pos,0.0,1.0);}"));
  glAttachShader(program,shader(GL_FRAGMENT_SHADER,"#extension GL_OES_EGL_image_external : require\nprecision mediump float;uniform samplerExternalOES imageTex;varying vec2 v;void main(){gl_FragColor=texture2D(imageTex,v);}"));
  glBindAttribLocation(program,0,"pos");glBindAttribLocation(program,1,"uv");glLinkProgram(program);
  glGetProgramiv(program,GL_LINK_STATUS,ids,0);
  if(ids[0]==0)fail("Kameravorschau auf diesem Gerät nicht verfügbar.");
  quad.put(corners).position(0);
 }
 public void onSurfaceChanged(GL10 gl,int w,int h){width=w;height=h;rotation=-1;glViewport(0,0,w,h);}
 public void onDrawFrame(GL10 gl){
  if(session==null||failed||width==0)return;
  try{
   int r=getWindowManager().getDefaultDisplay().getRotation();
   if(rotation!=r){session.setDisplayGeometry(r,width,height);rotation=r;filter.reset();}
   if(bindTexture){session.setCameraTextureName(texture);bindTexture=false;}
   Frame frame=session.update();
   frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES,corners,Coordinates2d.TEXTURE_NORMALIZED,uv);
   tex.position(0);tex.put(uv).position(0);
   glUseProgram(program);glActiveTexture(GL_TEXTURE0);glBindTexture(GL_TEXTURE_EXTERNAL_OES,texture);
   glEnableVertexAttribArray(0);glEnableVertexAttribArray(1);
   glVertexAttribPointer(0,2,GL_FLOAT,false,0,quad);glVertexAttribPointer(1,2,GL_FLOAT,false,0,tex);
   glDrawArrays(GL_TRIANGLE_STRIP,0,4);
   final int gen=generation;
   if(gen!=renderGeneration){renderGeneration=gen;clearPoints();filter.reset();lastUpdate=0;}
   if(frozen){filter.reset();return;}
   long stamp=frame.getTimestamp();
   long frameNow=SystemClock.elapsedRealtime();
   if(stamp==lastFrame && frameNow-frameTime<250)return;
   if(stamp!=lastFrame)frameTime=frameNow;
   int mm=0;String status="Handy langsam seitlich bewegen · gutes Licht hilft";
   boolean fresh=stamp>lastFrame;lastFrame=stamp;
   Camera camera=frame.getCamera();
   boolean tracked=fresh && camera.getTrackingState()==TrackingState.TRACKING;
   if(tracked && endpoint==null){
    try(Image depth=frame.acquireDepthImage16Bits()){
     mm=sample(depth,stamp);
     status=mm>0?"Abstand zum Fadenkreuz · Schätzwert":"Ziel ruhig anvisieren · 0,5 bis 5 m";
    }catch(NotYetAvailableException e){filter.reset();}
   }else filter.reset();
   long now=SystemClock.elapsedRealtime();
   if(twoPoints){
    updatePair(camera,tracked,mm,now,gen);
    return;
   }
   if(now-lastUpdate>=100){
    lastUpdate=now;final int value=mm;final String msg=status;
    runOnUiThread(new Runnable(){public void run(){if(!frozen&&!failed&&generation==gen)display(value,msg);}});
   }
  }catch(Exception e){fail("Messung unterbrochen. Bitte Kamera erneut öffnen.");}
 }
 private void clearPoints(){
  if(origin!=null)origin.detach();
  origin=null;endpoint=null;
 }
 // Only the GL thread reads AR poses. Both endpoints share the same anchor
 // so later tracking corrections move the segment without stretching it.
 private void updatePair(Camera camera,boolean tracked,int depth,long now,final int gen){
  long tap=request;
  if(tap!=0)request=0;
  boolean capture=tap!=0 && now-tap<=250;
  if(origin!=null && origin.getTrackingState()==TrackingState.STOPPED && endpoint==null){
   clearPoints();capture=false;depth=0;
  }
  boolean ready=tracked && (origin==null || origin.getTrackingState()==TrackingState.TRACKING);
  float[] a=null,b=null;
  int distance=endpoint==null?0:RangeGeometry.lengthMm(endpoint);
  boolean valid=false;
  String status="Handy langsam bewegen · Orientierung wird gesucht";
  if(ready){
   camera.getProjectionMatrix(projection,0,.01f,100f);
   Pose view=camera.getDisplayOrientedPose();
   float[] aim=depth>0?view.transformPoint(RangeGeometry.center(projection,depth)):null;
   if(origin==null){
    valid=aim!=null;
    status=valid?"Startpunkt A bestätigen":"A anvisieren · ruhig halten · 0,5 bis 5 m";
    if(capture && valid){
     origin=session.createAnchor(Pose.makeTranslation(aim));
     filter.reset();aim=null;valid=false;
    }
   }
   if(origin!=null){
    Pose base=origin.getPose(),inverse=view.inverse();
    a=RangeGeometry.screen(projection,inverse.transformPoint(base.getTranslation()));
    float[] local=endpoint!=null?endpoint:aim==null?null:base.inverse().transformPoint(aim);
    if(local!=null){
     distance=RangeGeometry.lengthMm(local);
     valid=distance>0;
     if(capture && valid && endpoint==null)endpoint=local;
     b=RangeGeometry.screen(projection,inverse.transformPoint(base.transformPoint(local)));
    }
    status=valid?"A – B · Endpunkt bestätigen":"Punkt B anvisieren · ruhig halten";
   }
  }
  final int phase=endpoint!=null?2:origin==null?0:1;
  if(phase==2)status="A – B · direkte Strecke · Schätzwert";
  if(now-lastUpdate<40 && tap==0)return;
  lastUpdate=now;
  final int result=distance;
  final boolean enabled=valid;
  final String text=status;
  final float[] start=a,end=b;
  runOnUiThread(new Runnable(){public void run(){
   if(gen!=generation||failed||!twoPoints||request!=0)return;
   step=phase;overlay.show(start,end,phase==2);
   display(result,text);
   if(enabled)lastGood=SystemClock.elapsedRealtime();
   target.setVisibility(phase==2?View.INVISIBLE:View.VISIBLE);
   target.setTextColor(enabled?0xff78ffd9:0xffffffff);
   hold.setText(phase==0?"A setzen":phase==1?"B setzen":"Neu messen");
   hold.setEnabled(enabled||phase==2);
   reset.setVisibility(phase==1?View.VISIBLE:View.GONE);
  }});
 }
 private int sample(Image image,long stamp){
  // The center of a transformed full-screen quad is halfway between opposite corners.
  int x=(int)((uv[0]+uv[6])*0.5f*image.getWidth()),y=(int)((uv[1]+uv[7])*0.5f*image.getHeight());
  if(x<2||y<2||x>=image.getWidth()-2||y>=image.getHeight()-2){filter.reset();return 0;}
  Image.Plane plane=image.getPlanes()[0];ByteBuffer data=plane.getBuffer().order(ByteOrder.LITTLE_ENDIAN);
  int[] patch=new int[25];int k=0;
  for(int j=y-2;j<=y+2;j++)for(int i=x-2;i<=x+2;i++)
   patch[k++]=data.getShort(j*plane.getRowStride()+i*plane.getPixelStride())&65535;
  return filter.accept(patch,stamp);
 }
}
