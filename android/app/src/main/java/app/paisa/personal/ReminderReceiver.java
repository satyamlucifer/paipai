package app.paisa.personal;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The evening reminder: at most one notification a day, at the time you pick. It is built from a summary the page saves
 *  whenever your data changes (src/lib/reminder.ts), so it never starts the WebView. The alarm is inexact, so PaiPai needs
 *  no exact-alarm permission, and it is set again after a restart, an app update or a clock change. */
public final class ReminderReceiver extends BroadcastReceiver {
    private static final String PREFS="reminder",CHANNEL="reminder",FIRE="app.paipai.REMINDER";
    private static final int NOTIFICATION=7;
    // Entry dates are Indian dates, like the rest of PaiPai; the alarm follows the phone's own clock.
    private static final ZoneId INDIA=ZoneId.of("Asia/Kolkata");

    private static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);}

    static String status(Context c){
        SharedPreferences p=prefs(c);NotificationManager manager=c.getSystemService(NotificationManager.class);
        try{return new JSONObject().put("enabled",p.getBoolean("enabled",false)).put("hour",p.getInt("hour",21)).put("minute",p.getInt("minute",0))
            .put("allowed",manager!=null&&manager.areNotificationsEnabled()).toString();}catch(Exception e){return "{}";}
    }
    static void configure(Context c,boolean enabled,int hour,int minute){
        prefs(c).edit().putBoolean("enabled",enabled).putInt("hour",hour).putInt("minute",minute).apply();schedule(c);
    }
    static void saveSummary(Context c,String json){prefs(c).edit().putString("summary",json).apply();}

    static void schedule(Context c){
        AlarmManager alarms=c.getSystemService(AlarmManager.class);if(alarms==null)return;
        PendingIntent fire=PendingIntent.getBroadcast(c,0,new Intent(c,ReminderReceiver.class).setAction(FIRE),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        alarms.cancel(fire);
        SharedPreferences p=prefs(c);if(!p.getBoolean("enabled",false))return;
        ZonedDateTime now=ZonedDateTime.now(),at=now.withHour(p.getInt("hour",21)).withMinute(p.getInt("minute",0)).withSecond(0).withNano(0);
        if(!at.isAfter(now))at=at.plusDays(1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at.toInstant().toEpochMilli(),fire);
    }

    @Override public void onReceive(Context c,Intent intent){
        // Debug builds: `--ez force true` from adb shows the notification even on a quiet day, to check it on a real phone.
        if(FIRE.equals(intent.getAction()))post(c,BuildConfig.DEBUG&&intent.getBooleanExtra("force",false));
        schedule(c); // tomorrow's, or again after a restart, an update or a clock change
    }

    /** "Nothing logged today", entries to check, and repeating payments due today or tomorrow. Quiet when there is nothing to say. */
    private static void post(Context c,boolean force){
        SharedPreferences p=prefs(c);NotificationManager manager=c.getSystemService(NotificationManager.class);
        if(!p.getBoolean("enabled",false)||manager==null||!manager.areNotificationsEnabled())return;
        LocalDate today=LocalDate.now(INDIA);List<String> lines=new ArrayList<>();boolean nothingToday;
        try{
            JSONObject s=new JSONObject(p.getString("summary","{}"));
            nothingToday=!today.toString().equals(s.optString("lastEntry"));
            if(nothingToday)lines.add("Nothing logged today. Spent anything?");
            int check=s.optInt("toCheck");
            if(check>0)lines.add(check+(check==1?" entry":" entries")+" to check");
            JSONArray due=s.optJSONArray("upcoming");
            for(int i=0;due!=null&&i<due.length();i++){
                JSONObject d=due.getJSONObject(i);String date=d.optString("date"),what=d.optString("name")+" "+d.optString("amount");
                if(date.equals(today.toString()))lines.add(what+" is due today");
                else if(date.equals(today.plusDays(1).toString()))lines.add(what+" is due tomorrow");
            }
        }catch(Exception e){return;}
        if(lines.isEmpty()&&force)lines.add("All caught up today.");
        if(lines.isEmpty())return;
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Evening reminder",NotificationManager.IMPORTANCE_DEFAULT));
        Intent open=new Intent(c,MainActivity.class).putExtra("open",nothingToday?"add":"home").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap=PendingIntent.getActivity(c,1,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        manager.notify(NOTIFICATION,new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.ic_wallet).setContentTitle("PaiPai evening check-in")
            .setContentText(lines.get(0)).setStyle(new Notification.BigTextStyle().bigText(String.join("\n",lines)))
            .setContentIntent(tap).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build());
    }
}
