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
    get() = unsavedPlan ?: prefs.getString(PLAN, null)?.let { opened(PLAN, it) }
    /** What can't be locked is never written. It's kept in memory instead, for as long as Android lets the app live. */
    set(value) {
      val locked = value?.let { ReminderLock.lock(PLAN, it.toString()) }
      if (value != null && locked == null) Log.w("reminders", "couldn't lock $PLAN")
      unsavedPlan = value.takeIf { locked == null }
      prefs.edit().putString(PLAN, locked).putBoolean(ON, value != null).commit()
    }

  /** What happened so far. What the phone can't open just now is told apart from "nothing yet", so that nothing is written over it. */
  fun state(): ReminderState {
    unsavedState?.let { return it }
    val box = prefs.getString(STATE, null)
    val json = box?.let { opened(STATE, it) }
    val state = ReminderState(json ?: JSONObject(), box.takeIf { json == null })
    for (old in aside()) {
      state.join(opened(STATE, old) ?: continue)
      state.joined.add(old)
    }
    return state
  }

  /** What couldn't be opened is put aside until it can: answers the app hasn't taken yet may be in it. */
  fun save(state: ReminderState) {
    val locked = ReminderLock.lock(STATE, state.json.toString())
    val aside = (if (locked == null) aside() else aside() - state.joined.toSet()) + listOfNotNull(state.unopened)
    prefs.edit().apply {
      if (aside.isEmpty()) remove(ASIDE) else putString(ASIDE, JSONArray(aside).toString())
      if (locked != null) putString(STATE, locked) else if (state.unopened != null) remove(STATE)
    }.commit()
    state.unopened = null
    if (locked == null) Log.w("reminders", "couldn't lock $STATE")
    unsavedState = state.takeIf { locked == null }
  }

  private fun aside(): List<String> = try {
    prefs.getString(ASIDE, null)?.let { JSONArray(it).strings() } ?: emptyList()
  } catch (_: Exception) {
    emptyList()
  }

  fun clear() {
    unsavedPlan = null
    unsavedState = null
    prefs.edit().remove(PLAN).remove(STATE).remove(ASIDE).remove(ON).remove(PLAIN_AT).commit()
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

  private fun opened(name: String, box: String): JSONObject? = try {
    ReminderLock.open(name, box)?.let { JSONObject(it) }
  } catch (_: Exception) {
    null
  }

  private companion object {
    const val LOCKED = "muhasabah.reminders.locked"
    const val CLEANED = "cleaned"
    const val ON = "on"
    const val PLAIN_AT = "plainAt"
    @Volatile var unsavedPlan: JSONObject? = null
    @Volatile var unsavedState: ReminderState? = null
    const val PLAN = "plan"
    const val STATE = "state"
    const val ASIDE = "aside"
  }
}

/** Everything that changes between two plans. `unopened`: what is kept, when the phone couldn't open it. `joined`: what had been put aside and is in here again. */
internal class ReminderState(val json: JSONObject, var unopened: String? = null) {
  val joined = mutableListOf<String>()

  /** One from before, which couldn't be opened then: its answers come first, and what was done or shown stays so. */
  fun join(was: JSONObject) {
    val here = taps.objects().map { it.optString("id") }.toSet()
    val before = (was.optJSONArray("taps") ?: JSONArray()).objects().filter { it.optString("id") !in here }
    if (before.isNotEmpty()) taps = JSONArray(before + taps.objects())
    for ((name, mine) in listOf("settled" to settled, "shown" to shown)) {
      val old = was.optJSONObject(name) ?: continue
      for (key in old.keys()) if (!mine.has(key)) mine.put(key, old.get(key))
    }
  }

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
