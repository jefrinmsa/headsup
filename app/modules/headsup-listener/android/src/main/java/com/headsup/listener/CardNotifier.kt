package com.headsup.listener

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** FR-C3–C5: posts the card notification. Deep links: headsup://card/<token>[?action=watch|exit]. */
internal object CardNotifier {
  const val CHANNEL_ID = "cards"
  private const val GROUP = "com.headsup.seeker.token_cards"
  private const val SUMMARY = "token_summary"

  fun isChild(sbn: android.service.notification.StatusBarNotification): Boolean =
    sbn.tag == null && sbn.notification.group == GROUP

  /** A silent summary leaves alerting to each child and respects the user's channel settings. */
  fun refreshGroup(ctx: Context) {
    if (Build.VERSION.SDK_INT < 24) return
    try {
      val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
      val active = nm.activeNotifications
      val group = CardGroup(active.count(::isChild), active.any { it.tag == SUMMARY })
      val title = group.title
      if (title == null) {
        if (group.summaryExists) nm.cancel(SUMMARY, 0)
        return
      }
      val builder = NotificationCompat.Builder(ctx, CHANNEL_ID)
        .setSmallIcon(R.drawable.headsup_ic_card)
        .setGroup(GROUP)
        .setGroupSummary(true)
        .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
        .setOnlyAlertOnce(true)
        .setContentTitle(title)
        .setContentText("Expand to review each token")
        .setSubText(CardTextBuilder.ATTRIBUTION)
        .setNumber(group.count)
      ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
        builder.setContentIntent(PendingIntent.getActivity(ctx, 0, it,
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
      }
      nm.notify(SUMMARY, 0, builder.build())
    } catch (_: SecurityException) {
      // Permission was revoked during the update. Do not retry or change notification settings.
    }
  }

  fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Token cards", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Facts about tokens mentioned in your chats"
      }
    )
  }

  fun canPost(ctx: Context): Boolean = NotificationManagerCompat.from(ctx).areNotificationsEnabled()

  /** FR-C5: one notification per token, so a refresh replaces it instead of stacking. */
  fun notificationId(token: String): Int = token.hashCode()

  fun deepLink(token: String, action: String? = null): Uri =
    Uri.Builder().scheme("headsup").authority("card").appendPath(token)
      .apply { if (action != null) appendQueryParameter("action", action) }
      .build()

  fun appLabel(ctx: Context, pkg: String): String {
    if (pkg == ctx.packageName) return "Heads Up test"
    val pm = ctx.packageManager
    return try {
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (_: PackageManager.NameNotFoundException) {
      Prefs.KNOWN_CHAT_APPS.firstOrNull { it.first == pkg }?.second ?: pkg
    }
  }

  /** Returns true when the notification was handed to the system. */
  fun post(ctx: Context, result: CardResult, appLabel: String): Boolean {
    if (!canPost(ctx)) return false
    ensureChannel(ctx)
    val t = CardTextBuilder.build(result, appLabel)
    val token = result.token
    val builder = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(R.drawable.headsup_ic_card)
      .setContentTitle(t.title)
      .setContentText(t.text)
      .setSubText(t.subText)
      .setStyle(NotificationCompat.BigTextStyle().bigText(t.bigText))
      .setContentIntent(open(ctx, deepLink(token)))
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
      .setWhen(System.currentTimeMillis())
      .setShowWhen(true)
    if (Build.VERSION.SDK_INT >= 24) {
      builder.setGroup(GROUP).setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
    }
    if (result is CardResult.Card) {
      builder.addAction(0, "Details", open(ctx, deepLink(token)))
      builder.addAction(0, "Watch", open(ctx, deepLink(token, "watch")))
      if (result.held) builder.addAction(0, "Exit", open(ctx, deepLink(token, "exit")))
    }
    return try {
      NotificationManagerCompat.from(ctx).notify(notificationId(token), builder.build())
      true
    } catch (_: SecurityException) {
      false // POST_NOTIFICATIONS revoked between the check and the post
    }
  }

  private fun open(ctx: Context, uri: Uri): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, uri)
      .setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      ctx,
      uri.toString().hashCode(),
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }
}
