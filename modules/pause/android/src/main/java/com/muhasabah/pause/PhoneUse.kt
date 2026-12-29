package com.muhasabah.pause

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/** What Android can say about which app is open, once the person has switched that on. */
internal object PhoneUse {
  private const val ICON = 96

  @Suppress("DEPRECATION")
  fun allowed(context: Context): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  fun moves(context: Context, from: Long, until: Long): List<Moved> {
    val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val events = manager.queryEvents(from, until) ?: return emptyList()
    val event = UsageEvents.Event()
    val moves = ArrayList<Moved>()
    while (events.getNextEvent(event)) {
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED -> moves.add(Moved(event.timeStamp, event.packageName, true))
        UsageEvents.Event.ACTIVITY_PAUSED -> moves.add(Moved(event.timeStamp, event.packageName, false))
        UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.KEYGUARD_SHOWN, UsageEvents.Event.DEVICE_SHUTDOWN -> moves.add(Moved(event.timeStamp, null, false))
      }
    }
    return moves
  }

  /** The app that is in front right now. */
  fun inFront(context: Context, now: Long): String? = PauseRules.inFront(moves(context, now - 10 * PauseRules.MINUTE, now + 1_000))?.app

  fun today(context: Context, app: String): Long {
    val from = PauseStore.startOfDay()
    val now = System.currentTimeMillis()
    return PauseRules.use(moves(context, from, now), from, now)[app] ?: 0
  }

  /** Today and the days before it, the oldest first: [{ day, apps: { package: minutes } }]. Android keeps only some days in this detail. */
  fun days(context: Context, count: Int): String {
    val now = System.currentTimeMillis()
    val moves = moves(context, PauseStore.startOfDay(count - 1), now)
    val listed = apps(context).keys
    val days = JSONArray()
    for (ago in count - 1 downTo 0) {
      val from = PauseStore.startOfDay(ago)
      val until = minOf(PauseStore.startOfDay(ago - 1), now)
      // An app open over midnight began on the day before
      val use = PauseRules.use(moves.filter { it.at < until }, from, until).filterKeys { it in listed }
      days.put(JSONObject().put("day", PauseStore.day(from)).put("apps", JSONObject(use.mapValues { Math.round(it.value / 60_000.0) })))
    }
    return days.toString()
  }

  /** The apps of the phone's own menu: package → what it is. */
  private fun apps(context: Context): Map<String, ApplicationInfo> {
    val menu = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return context.packageManager.queryIntentActivities(menu, 0).mapNotNull { it.activityInfo?.applicationInfo }.filter { it.packageName != context.packageName }.associateBy { it.packageName }
  }

  /** What may need to open at once, whatever the day: calls, messages, the phone's settings and its home screen. */
  private fun never(context: Context): Set<String> {
    val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
    val packages = context.packageManager
    val homes = packages.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0).mapNotNull { it.activityInfo?.packageName }
    val settings = Intent(Settings.ACTION_SETTINGS).resolveActivity(packages)?.packageName
    return (homes + listOfNotNull(telecom?.defaultDialerPackage, Telephony.Sms.getDefaultSmsPackage(context), settings, "com.android.settings", context.packageName)).toSet()
  }

  /** What there is to choose from: [{ id, name, kind }]. */
  fun list(context: Context): String {
    val never = never(context)
    val list = JSONArray()
    for ((id, info) in apps(context)) {
      list.put(JSONObject().put("id", id).put("name", context.packageManager.getApplicationLabel(info).toString()).put("kind", kind(info)).put("canPause", id !in never))
    }
    return list.toString()
  }

  private fun kind(info: ApplicationInfo): String = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) "" else when (info.category) {
    ApplicationInfo.CATEGORY_SOCIAL -> "social"
    ApplicationInfo.CATEGORY_VIDEO -> "video"
    ApplicationInfo.CATEGORY_GAME -> "game"
    ApplicationInfo.CATEGORY_NEWS -> "news"
    else -> ""
  }

  /** Package → its picture, for the few that are on the screen. */
  fun icons(context: Context, ids: List<String>): Map<String, String> = ids.mapNotNull { id ->
    try {
      val picture = context.packageManager.getApplicationIcon(id)
      val bitmap = Bitmap.createBitmap(ICON, ICON, Bitmap.Config.ARGB_8888)
      picture.setBounds(0, 0, ICON, ICON)
      picture.draw(Canvas(bitmap))
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      id to "data:image/png;base64,${Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)}"
    } catch (_: Exception) {
      null
    }
  }.toMap()
}
