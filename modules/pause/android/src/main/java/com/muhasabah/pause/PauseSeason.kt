package com.muhasabah.pause

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log

/**
 * The pause for a season only: Ramadan, or its last ten nights. Nothing runs
 * before it begins. An ordinary alarm (it may come some minutes late, and needs
 * no permission) starts it on the first morning; it ends by itself, because
 * PauseService stops once the season is over.
 */
internal object PauseSeason {
  const val BEGINS = "com.muhasabah.pause.SEASON"
  private const val HOUR = 60 * PauseRules.MINUTE
  /** Not in the night: the line that says it has begun is meant to be seen. */
  private const val MORNING = 8 * HOUR

  /** Sets the alarm for a season that is still to come, and takes back one that no longer holds. */
  fun plan(context: Context, retry: Boolean = false) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = PendingIntent.getBroadcast(context, 0, Intent(context, PauseReceiver::class.java).setAction(BEGINS), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val season = PauseStore.season(context)
    val on = PauseStore.plan(context)?.optBoolean("on") == true
    val now = System.currentTimeMillis()
    val at = if (season == null || !on || PauseStore.day(now) > season.until) null else if (PauseStore.day(now) < season.from) PauseStore.startOf(season.from)?.plus(MORNING) else if (retry) now + HOUR else null
    if (at == null) alarms.cancel(intent) else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
  }

  /**
   * The first morning. From Android 15 on, an app may only start what stays running from the
   * background while something of it shows on the screen: here, the line that says it has begun.
   * Should Android refuse all the same, it's tried again in an hour, and with the next opening of the app.
   */
  fun begin(context: Context, done: BroadcastReceiver.PendingResult) {
    val plan = PauseStore.plan(context)
    if (plan == null || !PauseService.ready(context)) return done.finish()
    val line = plan.optJSONObject("season")?.optString("begins").orEmpty()
    if (!PauseService.running && line.isNotEmpty()) Word.show(context, line, plan)
    Handler(Looper.getMainLooper()).postDelayed({
      PauseService.renew(context)
      Handler(Looper.getMainLooper()).postDelayed({
        if (!PauseService.running) {
          Log.w("pause", "the season's start was refused")
          plan(context, retry = true)
        }
        done.finish()
      }, 2_000)
    }, 700)
  }
}
