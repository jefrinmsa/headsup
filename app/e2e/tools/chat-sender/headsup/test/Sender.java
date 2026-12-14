package headsup.test;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Person;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Posts a conversation the way chat apps do: one notification whose MessagingStyle holds every unread message.
 * Extras: chat (int id), m (string array, oldest first; "-" is a message with its preview hidden), clear (boolean).
 */
public class Sender extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    int chat = i.getIntExtra("chat", 1);
    if (i.getBooleanExtra("clear", false)) { nm.cancel(chat); return; }
    nm.createNotificationChannel(new NotificationChannel("chat", "Chat", NotificationManager.IMPORTANCE_HIGH));
    Person sender = new Person.Builder().setName("Test sender").build();
    Notification.MessagingStyle style = new Notification.MessagingStyle(new Person.Builder().setName("Me").build());
    long now = System.currentTimeMillis();
    String[] messages = i.getStringArrayExtra("m");
    for (int n = 0; n < messages.length; n++)
      style.addMessage("-".equals(messages[n]) ? "" : messages[n], now - (messages.length - n) * 1000L, sender);
    nm.notify(chat, new Notification.Builder(c, "chat").setSmallIcon(android.R.drawable.sym_action_chat).setStyle(style).build());
  }
}
