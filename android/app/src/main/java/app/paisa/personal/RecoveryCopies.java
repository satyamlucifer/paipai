package app.paisa.personal;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.UUID;

/** Separate, user-chosen shared-storage copies survive removal of app-private data. */
final class RecoveryCopies {
    private final Context context;
    private final SharedPreferences preferences;
    RecoveryCopies(Context context){this.context=context;preferences=context.getSharedPreferences("recovery",Context.MODE_PRIVATE);}
    synchronized String status(){
        try{return new JSONObject().put("enabled",preferences.contains("tree")).put("lastSuccess",preferences.getString("lastSuccess",""))
            .put("error",preferences.getString("error","")).toString();}catch(Exception e){return "{}";}
    }
    private static final class Copy {String name;Uri uri;Copy(String n,Uri u){name=n;uri=u;}}
    private ArrayList<Copy> list(Uri tree) throws Exception {
        ArrayList<Copy> copies=new ArrayList<>();
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
        try(Cursor c=context.getContentResolver().query(children,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME},null,null,null)){
            if(c==null)throw new Exception("Folder unavailable");
            while(c.moveToNext()){String name=c.getString(1);if((name.startsWith("PaiPai-")||name.startsWith("ClaimL-"))&&name.endsWith(".json"))copies.add(new Copy(name,DocumentsContract.buildDocumentUriUsingTree(tree,c.getString(0))));}
        }
        copies.sort(Comparator.comparing((Copy c)->c.name).reversed());return copies;
    }
    synchronized void connect(Uri tree,String snapshot) throws Exception {
        if(!list(tree).isEmpty()&&new JSONObject(snapshot).getJSONArray("transactions").length()==0)
            throw new Exception("Recovery files already exist. Restore the newest complete backup first, then connect this folder.");
        preferences.edit().putString("tree",tree.toString()).commit();write(snapshot);
    }
    synchronized void write(String snapshot){
        String value=preferences.getString("tree",null);if(value==null)return;
        Uri created=null;
        try{
            Uri tree=Uri.parse(value),parent=DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
            String name="PaiPai-"+Instant.now().toString().replace(':','-')+"-"+UUID.randomUUID().toString().substring(0,8)+".json";
            byte[] bytes=snapshot.getBytes(StandardCharsets.UTF_8);
            created=DocumentsContract.createDocument(context.getContentResolver(),parent,"application/json",name);
            if(created==null)throw new Exception("Could not create copy");
            try(OutputStream out=context.getContentResolver().openOutputStream(created,"w")){if(out==null)throw new Exception("Folder is read-only");out.write(bytes);out.flush();}
            MessageDigest digest=MessageDigest.getInstance("SHA-256");long size=0;
            try(InputStream in=context.getContentResolver().openInputStream(created)){
                if(in==null)throw new Exception("Cannot verify copy");byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){size+=n;if(size>bytes.length)throw new Exception("Copy size mismatch");digest.update(buffer,0,n);}
            }
            if(size!=bytes.length||!MessageDigest.isEqual(digest.digest(),MessageDigest.getInstance("SHA-256").digest(bytes)))throw new Exception("Copy verification failed");
            created=null; // This copy is complete. Only now may older copies be pruned.
            preferences.edit().putString("lastSuccess",Instant.now().toString()).remove("error").commit();
            ArrayList<Copy> copies=list(tree);
            for(int i=7;i<copies.size();i++){try{DocumentsContract.deleteDocument(context.getContentResolver(),copies.get(i).uri);}catch(Exception ignored){/* Extra old copies are safe. */}}
        }catch(Exception e){
            if(created!=null)try{DocumentsContract.deleteDocument(context.getContentResolver(),created);}catch(Exception ignored){}
            preferences.edit().putString("error","Saved on this phone, but recovery copy failed. Reconnect the recovery folder or export a backup before uninstalling.").commit();
        }
    }
}
