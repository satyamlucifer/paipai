package app.paisa.personal;

import android.content.Context;

/** Standard build: no SMS permission is declared, so nothing here can read messages. Bank SMS arrive through Share or Paste instead. */
final class SmsCapture {
    private SmsCapture(){}
    static String scan(Context context,long since){return "{\"error\":\"This build has no SMS access. Share a bank SMS to PaiPai instead.\"}";}
    static void clear(Context context){}
}
