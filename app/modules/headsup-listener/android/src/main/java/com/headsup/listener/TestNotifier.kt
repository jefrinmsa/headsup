package com.headsup.listener

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person

/**
 * FR-A3: a fake chat message so a judge can see the whole flow without a real group chat.
 * It is posted by this app with the extra headsup_test=true, which is the only own notification
 * the listener reads (HeadsUpListenerService); it bypasses dedupe so every tap makes a card.
 */
internal object TestNotifier {
  const val CHANNEL_ID = "test"
  const val NOTIFICATION_ID = 0x4855_7454 // "HUtT"
  const val CHAT = "Alpha Calls (test)"
  /** dogwifhat (WIF): a long-lived, well-indexed Solana token, so the card always has data. */
  const val MINT = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"

  fun post(ctx: Context): Boolean {
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      ctx.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Test messages", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "The sample chat message from \"Send test notification\""
        }
      )
    }
    val sender = Person.Builder().setName("Sam (test)").build()
    val me = Person.Builder().setName("You").build()
    val style = NotificationCompat.MessagingStyle(me)
      .setConversationTitle(CHAT)
      .setGroupConversation(true)
      .addMessage("Has anyone looked at this one? $MINT", System.currentTimeMillis(), sender)
    val open = PendingIntent.getActivity(
      ctx,
      NOTIFICATION_ID,
      Intent(Intent.ACTION_VIEW, Uri.parse("headsup://")).setPackage(ctx.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val n = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(R.drawable.headsup_ic_card)
      .setStyle(style)
      .setContentIntent(open)
      .setAutoCancel(true)
      .setTimeoutAfter(10 * 60_000L)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .addExtras(Bundle().apply { putBoolean(HeadsUpListenerService.EXTRA_TEST, true) })
      .build()
    return try {
      nm.notify(NOTIFICATION_ID, n)
      true
    } catch (_: SecurityException) {
      false
    }
  }
}
