package com.muhasabah.reminders

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/** Draws a reminder, the line that answers a press, and takes them away. */
internal object ReminderNotifications {
  private const val NOTIFICATION = 1
  private const val CONFIRM_MS = 8_000L
  private const val TALK_MS = 15_000L

  /** The kinds of reminder, as the phone's own settings list them. Named in the plan, so the words stay in one place. */
  fun createChannels(context: Context, plan: JSONObject) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java)
    for (channel in plan.optJSONArray("channels")?.objects().orEmpty()) {
      // Heads-up, so the buttons are there without opening the shade; the gentle ones only wait in the list
      val importance = if (channel.optBoolean("headsUp")) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT
      manager.createNotificationChannel(
        NotificationChannel(channel.optString("id"), channel.optString("name"), importance).apply {
          description = channel.optString("description")
          setShowBadge(false)
        }
      )
    }
  }

  fun show(context: Context, plan: JSONObject?, item: JSONObject, quiet: Boolean) {
    val gone = WallClock.millis(item.optString("gone")) ?: return
    val left = gone - System.currentTimeMillis()
    if (left <= 0) return
    val builder = base(context, plan, item, item.optString("title"), item.optString("body"))
      .setContentIntent(open(context, item))
      .setAutoCancel(true)
      .setSilent(quiet)
      .setTimeoutAfter(left)
    for (action in item.optJSONArray("actions")?.objects().orEmpty()) {
      val name = action.optString("id")
      val press = if (name == Reminders.OPEN) open(context, item) else send(context, ReminderReceiver.ANSWER, item, name)
      builder.addAction(0, action.optString("title"), press)
    }
    val tag = Reminders.tagOf(item)
    // One that takes another's place is news of its own: Android would swap the words without a sound
    if (!quiet) cancel(context, tag)
    post(context, tag, builder)
  }

  /** Names nothing, because nothing can be read. A press opens the app. */
  fun plain(context: Context) {
    val channel = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) "" else context.getSystemService(NotificationManager::class.java).notificationChannels.firstOrNull { it.id != NotificationChannel.DEFAULT_CHANNEL_ID }?.id ?: return
    val builder = NotificationCompat.Builder(context, channel)
      .setSmallIcon(R.drawable.ic_reminder)
      .setColor(0xFF2C5D5B.toInt())
      .setContentTitle("Muhasabah")
      .setContentText("A moment for you. Open the app to get your reminders back.")
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setContentIntent(open(context, JSONObject().put("url", "muhasabah:///today")))
      .setAutoCancel(true)
    post(context, "plain", builder)
  }

  /** "Asr logged", with Undo, for a few seconds in the reminder's place. `next`: what could come next, or nothing. */
  fun confirm(context: Context, plan: JSONObject?, item: JSONObject, words: String, next: String, tapId: String) {
    val tag = Reminders.tagOf(item)
    // Before Android 8 nothing leaves the list by itself, and an Undo that stays could take back a log days later
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return cancel(context, tag)
    val builder = base(context, plan, item, words, next)
      .setSilent(true)
      .setTimeoutAfter(if (next.isEmpty()) CONFIRM_MS else TALK_MS)
      .addAction(0, plan?.optString("undo").orEmpty().ifEmpty { "Undo" }, send(context, ReminderReceiver.UNDO, item, tapId))
    post(context, tag, builder)
  }

  fun cancel(context: Context, tag: String) = NotificationManagerCompat.from(context).cancel(tag, NOTIFICATION)

  private fun base(context: Context, plan: JSONObject?, item: JSONObject, title: String, body: String): NotificationCompat.Builder {
    val channel = item.optString("channel")
    val builder = NotificationCompat.Builder(context, channel)
      .setSmallIcon(R.drawable.ic_reminder)
      .setColor(0xFF2C5D5B.toInt())
      .setContentTitle(title)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setOnlyAlertOnce(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setLocalOnly(false)
    if (body.isNotEmpty()) builder.setContentText(body).setStyle(NotificationCompat.BigTextStyle().bigText(body))
    // What a phone set to hide private notifications shows on its lock screen
    val hidden = plan?.optJSONObject("hidden")
    if (hidden != null) {
      builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(
        NotificationCompat.Builder(context, channel)
          .setSmallIcon(R.drawable.ic_reminder)
          .setColor(0xFF2C5D5B.toInt())
          .setContentTitle(hidden.optString("title"))
          .setContentText(hidden.optString("body"))
          .build()
      )
    }
    return builder
  }

  private fun post(context: Context, tag: String, builder: NotificationCompat.Builder) {
    try {
      NotificationManagerCompat.from(context).notify(tag, NOTIFICATION, builder.build())
    } catch (_: SecurityException) {
      // Notifications were turned off in the phone's settings: Settings, Reminders says so
    }
  }

  /** Opens the app on the reminder's page, straight from the notification (Android allows no detour). */
  private fun open(context: Context, item: JSONObject): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(item.optString("url")))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** To the receiver; the address keeps each reminder's buttons apart. */
  private fun send(context: Context, kind: String, item: JSONObject, value: String): PendingIntent {
    val itemId = item.optString("id")
    val address = Uri.Builder().scheme("muhasabah-reminder").authority("press").appendPath(kind).appendPath(itemId).appendPath(value).build()
    val intent = Intent(context, ReminderReceiver::class.java)
      .setAction(kind)
      .setData(address)
      .putExtra(ReminderReceiver.ITEM, itemId)
      .putExtra(ReminderReceiver.VALUE, value)
      .putExtra(ReminderReceiver.AS_SHOWN, item.toString())
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}
