package at.mylocation.bezirk;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
public class MediaFiles extends ContentProvider {
 public boolean onCreate(){return true;}
 static Uri uri(String name){return Uri.parse("content://at.mylocation.bezirk.files/"+name);}
 File file(Uri u){
  String name=u.getLastPathSegment();
  if(name==null || !name.matches("(camera|Standort|QR)-[a-zA-Z0-9-]+[.](jpg|png)"))throw new SecurityException();
  return new File(getContext().getCacheDir(),name);
 }
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  File f=file(u);
  if(!mode.equals("r")&&!f.getName().startsWith("camera-"))throw new SecurityException();
  return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
 }
 public Cursor query(Uri u,String[] cols,String s,String[] args,String order){
  File f=file(u);if(cols==null)cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor m=new MatrixCursor(cols);MatrixCursor.RowBuilder row=m.newRow();
  for(String col:cols)row.add(OpenableColumns.SIZE.equals(col)?Long.valueOf(f.length()):OpenableColumns.DISPLAY_NAME.equals(col)?f.getName():null);
  return m;
 }
 public String getType(Uri u){return file(u).getName().endsWith(".png")?"image/png":"image/jpeg";}
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
 public int delete(Uri u,String s,String[] a){return 0;}
}
