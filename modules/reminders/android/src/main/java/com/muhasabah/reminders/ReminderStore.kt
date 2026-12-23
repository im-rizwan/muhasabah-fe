package com.muhasabah.reminders

import android.content.Context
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
 * answer is never lost, whatever Android does to the app next.
 */
internal class ReminderStore(context: Context) {
  private val prefs = context.getSharedPreferences("muhasabah.reminders", Context.MODE_PRIVATE)

  var plan: JSONObject?
    get() = parse(prefs.getString(PLAN, null))
    set(value) {
      prefs.edit().putString(PLAN, value?.toString()).commit()
    }

  fun state(): ReminderState = ReminderState(parse(prefs.getString(STATE, null)) ?: JSONObject())

  fun save(state: ReminderState) {
    prefs.edit().putString(STATE, state.json.toString()).commit()
  }

  fun clear() {
    prefs.edit().clear().commit()
  }

  private fun parse(raw: String?): JSONObject? = try {
    raw?.let { JSONObject(it) }
  } catch (_: Exception) {
    null
  }

  private companion object {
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
