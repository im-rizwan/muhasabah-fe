package com.muhasabah.reminders

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * What the reminders know, in the app's own storage: the plan the app wrote,
 * and what has happened since (answers waiting for the app, nudges, what was
 * shown). Every change is on disk before it is acted on (`commit`), so an
 * answer is never lost, whatever Android does to the app next. Both are locked
 * (ReminderLock), because they name habits and prayers that were done.
 */
internal class ReminderStore(context: Context) {
  private val prefs = context.getSharedPreferences(LOCKED, Context.MODE_PRIVATE)

  init {
    // Versions before this one wrote it readable
    if (!prefs.contains(CLEANED)) {
      context.deleteSharedPreferences("muhasabah.reminders")
      prefs.edit().putBoolean(CLEANED, true).commit()
    }
  }

  var plan: JSONObject?
    get() = read(PLAN)
    set(value) = write(PLAN, value)

  fun state(): ReminderState = ReminderState(read(STATE) ?: JSONObject())

  fun save(state: ReminderState) = write(STATE, state.json)

  fun clear() {
    unsaved.clear()
    prefs.edit().remove(PLAN).remove(STATE).remove(ON).remove(PLAIN_AT).commit()
  }

  /** Reminders are on, though the plan can't be read: the phone lost its key, or never had one. */
  val isLost: Boolean
    get() = prefs.getBoolean(ON, false) && plan == null
  /** When one last came that could only say that there is something. */
  var plainAt: Long
    get() = prefs.getLong(PLAIN_AT, 0)
    set(value) {
      prefs.edit().putLong(PLAIN_AT, value).commit()
    }

  private fun read(name: String): JSONObject? = unsaved[name] ?: parse(prefs.getString(name, null)?.let { ReminderLock.open(name, it) })

  /** What can't be locked is never written. It's kept in memory instead, for as long as Android lets the app live. */
  private fun write(name: String, value: JSONObject?) {
    val locked = value?.let { ReminderLock.lock(name, it.toString()) }
    if (value != null && locked == null) {
      Log.w("reminders", "couldn't lock $name")
      unsaved[name] = value
    } else unsaved.remove(name)
    prefs.edit().putString(name, locked).apply { if (name == PLAN) putBoolean(ON, value != null) }.commit()
  }

  private fun parse(raw: String?): JSONObject? = try {
    raw?.let { JSONObject(it) }
  } catch (_: Exception) {
    null
  }

  private companion object {
    const val LOCKED = "muhasabah.reminders.locked"
    const val CLEANED = "cleaned"
    const val ON = "on"
    const val PLAIN_AT = "plainAt"
    val unsaved = java.util.concurrent.ConcurrentHashMap<String, JSONObject>()
    const val PLAN = "plan"
    const val STATE = "state"
  }
}

/** Everything that changes between two plans. */
internal class ReminderState(val json: JSONObject) {
  /** Answers the app hasn't taken yet, oldest first. */
  var taps: JSONArray
    get() = json.optJSONArray("taps") ?: JSONArray()
    set(value) {
      json.put("taps", value)
    }

  /** What needs no reminder any more: logged, or left for today. */
  val settled: JSONObject
    get() = json.optJSONObject("settled") ?: JSONObject().also { json.put("settled", it) }

  /** Reminder id → when it was shown (or passed over because its time had gone). */
  val shown: JSONObject
    get() = json.optJSONObject("shown") ?: JSONObject().also { json.put("shown", it) }

  /** The questions now in the list, as they were shown: id → the item. The plan may say something else by now. */
  val showing: JSONObject
    get() = json.optJSONObject("showing") ?: JSONObject().also { json.put("showing", it) }

  /** The gentle second askings, made by "Not yet". */
  var nudges: JSONArray
    get() = json.optJSONArray("nudges") ?: JSONArray()
    set(value) {
      json.put("nudges", value)
    }

  /** How late the last few came, in minutes: what tells a phone that holds them back. */
  var delays: JSONArray
    get() = json.optJSONArray("delays") ?: JSONArray()
    set(value) {
      json.put("delays", value)
    }

  /** The last day the person answered or opened the app. */
  var engagedOn: String?
    get() = json.optString("engagedOn").ifEmpty { null }
    set(value) {
      json.put("engagedOn", value)
    }
}

/**
 * Times in the plan are the clock on the wall ("2026-12-22T16:27"), read in
 * the phone's own zone at that moment: a reminder for the afternoon comes in
 * the afternoon wherever the person is.
 */
internal object WallClock {
  private fun format(pattern: String) = SimpleDateFormat(pattern, Locale.US)

  fun millis(at: String): Long? = try {
    format("yyyy-MM-dd'T'HH:mm").parse(at)?.time
  } catch (_: ParseException) {
    null
  }

  fun of(millis: Long): String = format("yyyy-MM-dd'T'HH:mm").format(Date(millis))

  fun day(millis: Long): String = format("yyyy-MM-dd").format(Date(millis))

  /** Whole days from one day to another; noon to noon, so a change of the clock never counts as a day. */
  fun daysBetween(from: String, to: String): Int {
    val a = noon(from) ?: return 0
    val b = noon(to) ?: return 0
    return Math.round((b - a) / 86_400_000.0).toInt()
  }

  private fun noon(day: String): Long? = try {
    format("yyyy-MM-dd").parse(day)?.let {
      Calendar.getInstance().apply {
        time = it
        set(Calendar.HOUR_OF_DAY, 12)
      }.timeInMillis
    }
  } catch (_: ParseException) {
    null
  }
}

internal fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

internal fun JSONArray.strings(): List<String> = (0 until length()).map { optString(it) }
