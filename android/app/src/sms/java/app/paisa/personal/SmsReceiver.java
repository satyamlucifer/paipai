package app.paisa.personal;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/** Live nudge only. The inbox scan on open stays the source of truth, so a missed broadcast loses nothing. */
public final class SmsReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent intent){
        if(!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction()))return;
        SmsMessage[] parts=Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if(parts==null||parts.length==0||parts[0]==null)return;
        StringBuilder body=new StringBuilder();
        for(SmsMessage part:parts)if(part!=null&&part.getMessageBody()!=null)body.append(part.getMessageBody());
        SmsCapture.notifyIfPayment(context,parts[0].getOriginatingAddress(),body.toString());
    }
}
