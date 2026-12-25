package com.muhasabah.reminders

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** What the app can ask of the reminders (modules/reminders/index.ts). */
class RemindersModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MuhasabahReminders")

    AsyncFunction("setPlan") { plan: String, settled: List<String> -> Reminders.setPlan(context, JSONObject(plan), settled) }
    AsyncFunction("engaged") { Reminders.engaged(context) }
    AsyncFunction("takeTaps") { Reminders.taps(context) }
    AsyncFunction("ackTaps") { ids: List<String> -> Reminders.ack(context, ids.toSet()) }
    AsyncFunction("clear") { Reminders.clear(context) }

    AsyncFunction("status") {
      val manager = NotificationManagerCompat.from(context)
      val blocked = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.notificationChannels.filter { it.importance == NotificationManager.IMPORTANCE_NONE }.map { it.id }
      } else {
        emptyList()
      }
      mapOf("allowed" to manager.areNotificationsEnabled(), "blockedChannels" to blocked, "late" to Reminders.lateCount(context), "next" to Reminders.next(context), "onTheMinute" to Reminders.onTheMinute(context))
    }

    // The phone's own pages. Asking to be left out of battery saving directly isn't allowed for this kind of app
    AsyncFunction("openNotificationSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        start(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
      } else {
        start(appPage())
      }
    }
    AsyncFunction("openBatterySettings") { start(appPage()) }
    // "Alarms & reminders" for this app. A few phones leave that page out: the app's own has the way there
    AsyncFunction("openAlarmSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        runCatching { start(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.fromParts("package", context.packageName, null))) }.onFailure { start(appPage()) }
      }
    }
  }

  private fun appPage() = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))

  private fun start(intent: Intent) = context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
