package app.paisa.personal;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.provider.Telephony;
import org.json.JSONArray;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.regex.Pattern;

/** Hands the bundled UI only business-sender SMS that mention an amount. Parsing lives in src/capture/sms.ts; with no INTERNET permission nothing leaves the phone. */
final class SmsCapture {
    private static final Pattern AMOUNT=Pattern.compile("(?i)(₹|\\bRs\\.?|\\bINR)\\s*\\d");
    private static final Pattern LETTER=Pattern.compile("[A-Za-z]");
    private static final Pattern DONE=Pattern.compile("(?i)\\b(debited|credited|spent|withdrawn|deducted|received|sent|paid|transferred)\\b");
    private static final Pattern FUTURE=Pattern.compile("(?i)\\b(will|to|shall|can) be (debited|credited|deducted|charged|paid|sent|transferred)\\b");
    private static final String CHANNEL="payments";
    private static final int NOTIFICATION=1;
    /** Personal numbers are digits only; bank and merchant sender IDs (e.g. "JD-ICICIT-S") contain letters. */
    static boolean candidate(String address,String body){
        return address!=null&&body!=null&&body.length()<=2000&&LETTER.matcher(address).find()&&AMOUNT.matcher(body).find();
    }
    static String fingerprint(String address,long date,String body) throws Exception {
        byte[] hash=MessageDigest.getInstance("SHA-256").digest((address+"\n"+date+"\n"+body).getBytes(StandardCharsets.UTF_8));
        StringBuilder hex=new StringBuilder();for(int i=0;i<8;i++)hex.append(String.format("%02x",hash[i]));return hex.toString();
    }
    static String scan(Context context,long since){
        try{
            JSONArray out=new JSONArray();
            try(Cursor c=context.getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI,new String[]{Telephony.Sms.ADDRESS,Telephony.Sms.BODY,Telephony.Sms.DATE},
                Telephony.Sms.DATE+">=?",new String[]{String.valueOf(since)},Telephony.Sms.DATE+" DESC")){
                if(c==null)throw new Exception("SMS inbox unavailable");
                int scanned=0;
                while(c.moveToNext()&&scanned++<20000&&out.length()<3000){
                    String address=c.getString(0),body=c.getString(1);long date=c.getLong(2);
                    if(candidate(address,body))out.put(new JSONObject().put("id",fingerprint(address,date,body)).put("address",address).put("body",body).put("date",date));
                }
            }
            return out.toString();
        }catch(SecurityException e){return "{\"error\":\"SMS permission is off. Allow it again in Review.\"}";}
        catch(Exception e){return "{\"error\":\"Could not read the SMS inbox.\"}";}
    }
    /** Nudge only for likely completed payments, so OTPs and offers stay silent. */
    static void notifyIfPayment(Context context,String address,String body){
        if(!candidate(address,body)||!DONE.matcher(FUTURE.matcher(body).replaceAll(" ")).find())return;
        NotificationManager manager=context.getSystemService(NotificationManager.class);
        if(manager==null||!manager.areNotificationsEnabled())return;
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Payments to review",NotificationManager.IMPORTANCE_DEFAULT));
        Intent open=new Intent(context,MainActivity.class).putExtra("open","review").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap=PendingIntent.getActivity(context,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        // Generic text: amounts and merchants never appear on the lock screen.
        manager.notify(NOTIFICATION,new Notification.Builder(context,CHANNEL).setSmallIcon(R.drawable.ic_wallet).setContentTitle("Payment to review")
            .setContentText("A bank SMS arrived. Tap to add it to PaiPai.").setContentIntent(tap).setAutoCancel(true).setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).build());
    }
    static void clear(Context context){NotificationManager manager=context.getSystemService(NotificationManager.class);if(manager!=null)manager.cancel(NOTIFICATION);}
}
