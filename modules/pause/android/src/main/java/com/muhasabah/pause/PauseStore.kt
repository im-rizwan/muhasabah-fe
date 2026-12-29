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
 * (which apps, what is offered, every word), and what happened since: how often
 * someone turned back, and whether the phone let us do our part. How often they
 * went on to the app is not written down anywhere.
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

  /**
   * One from before the app was updated lacks words that the page needs. It counts as none, so apps open as
   * usual until Muhasabah is opened once and writes it anew.
   */
  @Synchronized
  fun plan(context: Context): JSONObject? = plan ?: read(context, PLAN)?.takeIf { it.optJSONObject("words")?.has("opening") == true }?.also { plan = it }

  @Synchronized
  fun setPlan(context: Context, next: JSONObject) {
    plan = next
    write(context, PLAN, next)
  }

  @Synchronized
  private fun state(context: Context): JSONObject = state ?: (read(context, STATE) ?: JSONObject()).also { state = it }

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

  /** Until when an app is open though its limit is reached: they took some more minutes. */
  @Synchronized
  fun openUntil(context: Context, app: String): Long = state(context).optJSONObject("open")?.optLong(app) ?: 0

  @Synchronized
  fun openLonger(context: Context, app: String, until: Long) {
    val open = state(context).optJSONObject("open") ?: JSONObject()
    write(context, STATE, state(context).put("open", open.put(app, until)))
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

  /** When we were last awake and looking; 0 when nothing has to be noticed. After a stop it says from when on openings were missed. */
  @Synchronized
  fun alive(context: Context): Long = state(context).optLong("alive")

  @Synchronized
  fun setAlive(context: Context, at: Long) {
    if (alive(context) != at) write(context, STATE, state(context).put("alive", at))
  }

  /** The last opening that nobody answered: { app, at, stopped }. */
  @Synchronized
  fun missed(context: Context): JSONObject? = state(context).optJSONObject("missed")

  @Synchronized
  fun setMissed(context: Context, app: String, at: Long, stopped: Boolean) =
    write(context, STATE, state(context).put("missed", JSONObject().put("app", app).put("at", at).put("stopped", stopped)))

  /** When our page last stood in front of an app: then it works. */
  @Synchronized
  fun shown(context: Context): Long = state(context).optLong("shown")

  @Synchronized
  fun setShown(context: Context, at: Long) = write(context, STATE, state(context).put("shown", at))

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
