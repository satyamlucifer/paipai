package app.paisa.personal;

import android.content.Context;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

/** Transactional local snapshots; prior revisions remain available for diagnostics. */
final class LedgerStore extends SQLiteOpenHelper {
    LedgerStore(Context context){super(context,"paipai.sqlite",null,1);setWriteAheadLoggingEnabled(true);}
    @Override public void onCreate(SQLiteDatabase db){db.execSQL("CREATE TABLE snapshots(id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL, saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");}
    @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){throw new IllegalStateException("Unsupported database migration");}
    synchronized String read(){
        try(Cursor c=getReadableDatabase().rawQuery("SELECT payload FROM snapshots ORDER BY id DESC LIMIT 1",null)){return c.moveToFirst()?c.getString(0):null;}
    }
    synchronized void write(String json){
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{ContentValues values=new ContentValues();values.put("payload",json);db.insertOrThrow("snapshots",null,values);
            db.execSQL("DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY id DESC LIMIT 5)");
            db.setTransactionSuccessful();
        }finally{db.endTransaction();}
    }
}
