package com.muhasabah.pause

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * What the pause knows, locked, on this phone only: the plan the app wrote
 * (which apps, what is offered, every word), and what happened since: until
 * when it rests, and how often someone turned back. How often they went on to
 * the app is not written down anywhere.
 */
internal object PauseStore {
  private const val FILE = "muhasabah.pause.locked"
  private const val PLAN = "plan"
  private const val STATE = "state"
  private const val DAYS_KEPT = 14

  @Volatile private var plan: JSONObject? = null
  @Volatile private var state: JSONObject? = null

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  @Synchronized
  fun plan(context: Context): JSONObject? = plan ?: read(context, PLAN)?.also { plan = it }

  @Synchronized
  fun setPlan(context: Context, next: JSONObject) {
    plan = next
    write(context, PLAN, next)
  }

  @Synchronized
  private fun state(context: Context): JSONObject = state ?: (read(context, STATE) ?: JSONObject()).also { state = it }

  @Synchronized
  fun restUntil(context: Context): Long = state(context).optLong("restUntil")

  @Synchronized
  fun rest(context: Context, until: Long) {
    write(context, STATE, state(context).put("restUntil", until))
  }

  /** Day → how many times they left it for now. */
  @Synchronized
  fun turnedBack(context: Context): JSONObject = JSONObject((state(context).optJSONObject("back") ?: JSONObject()).toString())

  @Synchronized
  fun turnBack(context: Context) {
    val back = turnedBack(context)
    val today = day(System.currentTimeMillis())
    back.put(today, back.optInt(today) + 1)
    val old = back.keys().asSequence().toList().sorted().dropLast(DAYS_KEPT)
    old.forEach { back.remove(it) }
    write(context, STATE, state(context).put("back", back))
  }

  @Synchronized
  fun clear(context: Context) {
    plan = null
    state = null
    prefs(context).edit().clear().commit()
  }

  private fun read(context: Context, name: String): JSONObject? = try {
    prefs(context).getString(name, null)?.let { PauseLock.open(name, it) }?.let { JSONObject(it) }
  } catch (_: Exception) {
    null
  }

  /** What can't be locked is never written: then it lasts for as long as Android lets the app live. */
  private fun write(context: Context, name: String, value: JSONObject) {
    val locked = PauseLock.lock(name, value.toString())
    prefs(context).edit().apply { if (locked == null) remove(name) else putString(name, locked) }.commit()
  }

  fun day(millis: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(millis))

  /** The first moment of the day `ago` days before today; -1 is tomorrow's. */
  fun startOfDay(ago: Int = 0): Long = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
    add(Calendar.DAY_OF_YEAR, -ago)
  }.timeInMillis
}
