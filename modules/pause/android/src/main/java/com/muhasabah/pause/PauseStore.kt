package com.muhasabah.pause

import android.content.Context
import org.json.JSONArray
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
  private const val PRAYERS_KEPT = 10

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

  /** Prayers they said here they have prayed. Only the pause knows: nothing is logged by it. */
  @Synchronized
  fun prayed(context: Context): Set<String> = state(context).optJSONArray("prayed")?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() } ?: emptySet()

  @Synchronized
  fun setPrayed(context: Context, key: String) {
    val kept = (prayed(context) + key).sorted().takeLast(PRAYERS_KEPT)
    write(context, STATE, state(context).put("prayed", JSONArray(kept)))
  }

  /** Until when an app is open though its limit is reached. */
  @Synchronized
  fun openUntil(context: Context, app: String): Long = state(context).optJSONObject("open")?.optLong(app) ?: 0

  @Synchronized
  fun openLonger(context: Context, app: String, until: Long) {
    val open = state(context).optJSONObject("open") ?: JSONObject()
    write(context, STATE, state(context).put("open", open.put(app, until)))
  }

  /** The two minutes to finish something come once a day. */
  @Synchronized
  fun mayFinish(context: Context, app: String): Boolean = state(context).optJSONObject("finished")?.optString(app) != day(System.currentTimeMillis())

  @Synchronized
  fun finish(context: Context, app: String, until: Long) {
    val finished = state(context).optJSONObject("finished") ?: JSONObject()
    state(context).put("finished", finished.put(app, day(System.currentTimeMillis())))
    openLonger(context, app, until)
  }

  /** How long the apps with a limit were open today, as far as was seen; for after a restart. */
  @Synchronized
  fun seen(context: Context, app: String): Long = state(context).optJSONObject("seen")?.takeIf { it.optString("day") == day(System.currentTimeMillis()) }?.optJSONObject("apps")?.optLong(app) ?: 0

  @Synchronized
  fun setSeen(context: Context, app: String, used: Long) {
    val today = day(System.currentTimeMillis())
    val seen = state(context).optJSONObject("seen")?.takeIf { it.optString("day") == today } ?: JSONObject().put("day", today).put("apps", JSONObject())
    if (seen.getJSONObject("apps").optLong(app) >= used) return
    seen.getJSONObject("apps").put(app, used)
    write(context, STATE, state(context).put("seen", seen))
  }

  /** Null when it's on all year round. */
  fun season(context: Context): Season? = plan(context)?.optJSONObject("season")?.let { Season(it.optString("from"), it.optString("until")) }

  /** Whether pauses come at this hour. */
  fun isTime(context: Context, now: Long): Boolean {
    val hours = plan(context)?.optJSONObject("hours") ?: return true
    val spans = hours.optJSONArray("spans") ?: JSONArray()
    val known = (0 until spans.length()).map { spans.getJSONObject(it) }.map { it.getString("from") to it.getString("until") }
    val otherwise = hours.getJSONObject("otherwise")
    return PauseRules.within(wall(now), known, otherwise.getString("from") to otherwise.getString("until"))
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

  /** The first moment of a day, "2027-02-08". */
  fun startOf(day: String): Long? = try {
    SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(day)?.time
  } catch (_: Exception) {
    null
  }

  /** The clock on the wall, "2026-12-27T15:42". */
  fun wall(millis: Long): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).format(Date(millis))

  /** The first moment of the day `ago` days before today; -1 is tomorrow's. */
  fun startOfDay(ago: Int = 0): Long = Calendar.getInstance().apply {
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
    add(Calendar.DAY_OF_YEAR, -ago)
  }.timeInMillis
}
