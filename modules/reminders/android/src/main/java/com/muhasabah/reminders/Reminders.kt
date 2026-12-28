package com.muhasabah.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * The reminders themselves. The app writes a plan of the coming weeks (see
 * src/features/reminders); this shows each one at its time, takes the answer
 * and sets the next alarm, with the app closed. It makes no decisions about
 * worship or words: those are all in the plan.
 *
 * Every entry point ends in `run`, which looks at the whole plan and does
 * whatever is due, so it doesn't matter which alarm woke it, or how late.
 */
internal object Reminders {
  const val NOT_YET = "notyet"
  const val SKIP = "skip"
  const val OPEN = "open"
  const val UNDO = "undo"
  /** "One by one": settles nothing itself, and leads to the first question. */
  const val ONE = "one"

  /** A reminder this many minutes late counts as held back by the phone. */
  private const val LATE_MINUTES = 30
  private const val DELAYS_KEPT = 10
  /** Android's shortest window for an alarm that isn't exact. */
  private const val WINDOW_MS = 10 * 60_000L
  /** A nudge sooner than this would be pestering. */
  private const val NUDGE_LEAST_MS = 15 * 60_000L
  /** A clock set right by the network moves by seconds, not by this much. */
  private const val CLOCK_STEP_MS = 10 * 60_000L
  private const val ASK_AGAIN_MS = 60 * 60_000L
  /** Less than a day, so that it doesn't come later each time. */
  private const val PLAIN_EVERY_MS = 20 * 60 * 60_000L

  private const val PLACE = "place"

  private val lock = Any()

  // ── From the app ──────────────────────────────────────────────────────────

  /** Replaces the plan. `settled` is all the app knows to be done; answers it hasn't taken yet stay settled too. */
  fun setPlan(context: Context, plan: JSONObject, settled: List<String>) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      val waiting = state.taps.objects().filter { settles(it.optString("action")) }.flatMap { it.optJSONArray("about")?.strings() ?: emptyList() }
      state.json.put("settled", JSONObject().also { all -> (settled + waiting).forEach { all.put(it, true) } })
      store.plan = plan
      store.save(state)
      ReminderNotifications.createChannels(context, plan)
      run(context)
    }
  }

  fun engaged(context: Context) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      state.engagedOn = WallClock.day(System.currentTimeMillis())
      store.save(state)
      if (store.plan != null) run(context)
    }
  }

  fun taps(context: Context): String = synchronized(lock) { ReminderStore(context).state().taps.toString() }

  /** The app has these safely in its own queue. */
  fun ack(context: Context, ids: Set<String>) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      state.taps = JSONArray(state.taps.objects().filter { it.optString("id") !in ids })
      store.save(state)
    }
  }

  /** Signed out, or reminders turned off. */
  fun clear(context: Context) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      (state.showing.keys().asSequence() + state.shown.keys().asSequence()).toSet().forEach { ReminderNotifications.cancel(context, it) }
      alarms(context).forEach { (manager, intent) -> manager.cancel(intent) }
      store.clear()
    }
  }

  /** How many of the last few came late enough to notice. */
  fun lateCount(context: Context): Int = ReminderStore(context).state().delays.let { d -> (0 until d.length()).count { d.optInt(it) >= LATE_MINUTES } }

  /** When the next one is set for, as the clock on the wall; null with nothing ahead. */
  fun next(context: Context): String? {
    val store = ReminderStore(context)
    val plan = store.plan ?: return null
    return nextAt(plan, store.state(), System.currentTimeMillis())?.let { WallClock.of(it) }
  }

  // ── From a reminder ───────────────────────────────────────────────────────

  /** A button was pressed. On disk first, then what the person sees: the next question in the same place, or what was logged. */
  fun answer(context: Context, itemId: String, action: String, asShown: String?) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      // The question that was read is the one answered, whatever a later plan has in its place
      val item = asRead(asShown) ?: find(store, state, itemId)
      if (item == null) {
        ReminderNotifications.cancel(context, asShown?.let { asRead(it) }?.let(::tagOf) ?: itemId)
        return
      }
      val now = System.currentTimeMillis()
      state.engagedOn = WallClock.day(now)
      val about = item.optJSONArray("about") ?: JSONArray()
      // Pressed twice before the first press was drawn: one answer
      if (settles(action) && isSettled(item, state)) return
      val tap = JSONObject()
        .put("id", UUID.randomUUID().toString())
        .put("item", itemId)
        .put("action", action)
        .put("at", now)
        .put("owner", store.plan?.optString("owner").orEmpty())
        .put("about", about)
        .put("data", item.optJSONObject("data") ?: JSONObject())
      item.optString("root").ifEmpty { null }?.let { tap.put("of", it) }
      state.taps = state.taps.put(tap)
      if (settles(action)) about.strings().forEach { state.settled.put(it, true) }
      if (action == NOT_YET) nudgeFor(item, now)?.let { nudge -> state.nudges = JSONArray(state.nudges.objects().filter { it.optString("id") != nudge.optString("id") }).put(nudge) }
      val said = item.optJSONObject("said")?.optString(action).orEmpty()
      val next = following(item, action, said, tap.optString("id"), state, now)
      state.showing.remove(tagOf(item))
      if (next != null) state.showing.put(tagOf(item), next)
      state.shown.put(itemId, now)
      store.save(state)

      // An Undo takes back the prayer itself, also after its place was added
      val undone = item.optJSONObject("asked") ?: item
      if (next != null) ReminderNotifications.show(context, store.plan, next, quiet = true)
      else if (said.isNotEmpty()) ReminderNotifications.confirm(context, store.plan, undone, said, talk(store.plan, item, state), item.optString("root").ifEmpty { tap.optString("id") })
      else ReminderNotifications.cancel(context, tagOf(item))
      run(context)
    }
  }

  /** Undo on "Asr logged": the answer goes, and the question comes back quietly. */
  fun undo(context: Context, itemId: String, tapId: String, asShown: String?) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val state = store.state()
      val waiting = state.taps.objects()
      val tap = waiting.firstOrNull { it.optString("id") == tapId }
      val item = asRead(asShown) ?: find(store, state, itemId)
      (item?.optJSONArray("about") ?: tap?.optJSONArray("about"))?.strings()?.forEach { state.settled.remove(it) }
      state.taps = if (tap != null) {
        JSONArray(waiting.filter { it !== tap })
      } else {
        // The app already has it: it takes the log back
        state.taps.put(JSONObject().put("id", UUID.randomUUID().toString()).put("item", itemId).put("action", UNDO).put("of", tapId).put("about", item?.optJSONArray("about") ?: JSONArray()).put("at", System.currentTimeMillis()).put("owner", store.plan?.optString("owner").orEmpty()))
      }
      if (item != null) state.showing.put(tagOf(item), item)
      store.save(state)
      if (item != null) ReminderNotifications.show(context, store.plan, item, quiet = true) else ReminderNotifications.cancel(context, itemId)
    }
  }

  /**
   * What is asked next in the same place (`then` in src/features/reminders/item.ts): the first that isn't settled
   * by now, carrying those after it. It keeps the id, the hour and the page of the reminder it follows.
   */
  private fun following(item: JSONObject, action: String, said: String, tapId: String, state: ReminderState, now: Long): JSONObject? {
    val then = item.optJSONObject("then") ?: return null
    val on = then.optJSONArray("on")?.strings()
    if (on != null && action !in on) return null
    val steps = then.optJSONArray("items")?.objects().orEmpty()
    val index = steps.indexOfFirst { !isSettled(it, state) }
    if (index < 0) return null
    val next = JSONObject(steps[index].toString())
    if (!next.has("then") && index < steps.size - 1) next.put("then", JSONObject().put("items", JSONArray(steps.drop(index + 1))))
    for (key in listOf("id", "tag", "channel", "at", "until", "gone", "url")) if (item.has(key)) next.put(key, item.get(key))
    // It belongs to the answer just given, and says what that logged
    if (next.optJSONObject("data")?.optString("kind") == PLACE) {
      next.put("root", tapId).put("asked", item)
      if (said.isNotEmpty()) next.put("title", said)
    }
    val lasts = next.optInt("lasts")
    val gone = WallClock.millis(item.optString("gone"))
    if (lasts > 0 && (gone == null || now + lasts * 60_000L < gone)) next.put("gone", WallClock.of(now + (lasts + 1) * 60_000L))
    return next
  }

  /** What could come next that day, for those who want to be told after an answer. */
  private fun talk(plan: JSONObject?, item: JSONObject, state: ReminderState): String {
    val day = item.optString("at").take(10)
    return plan?.optJSONArray("talk")?.objects().orEmpty().firstOrNull { it.optString("day") == day && !isSettled(it, state) }?.optString("body").orEmpty()
  }

  /** Reminders with the same one take each other's place in the list. */
  fun tagOf(item: JSONObject): String = item.optString("tag").ifEmpty { item.optString("id") }

  // ── The plan ──────────────────────────────────────────────────────────────

  /**
   * Shows what is due, clears what no longer matters, and sets the alarm for the next one.
   * `byAlarm`: only an alarm says how late the phone lets one come. After a restart, or a change of
   * the clock, a late one is nobody's doing.
   */
  fun run(context: Context, byAlarm: Boolean = false) {
    synchronized(lock) {
      val store = ReminderStore(context)
      val now = System.currentTimeMillis()
      val plan = store.plan ?: return if (store.isLost) withoutPlan(context, store, now, byAlarm) else Unit
      val state = store.state()
      // Shown later than now: the phone's clock was ahead for a while, so what it passed over then is still to come
      state.shown.keys().asSequence().toList().filter { state.shown.optLong(it) > now + CLOCK_STEP_MS }.forEach { state.shown.remove(it) }
      takeAway(context, state, now)
      var latest: Int? = null
      for (item in all(plan, state)) {
        val id = item.optString("id")
        val at = WallClock.millis(item.optString("at")) ?: continue
        if (isSettled(item, state) || state.shown.has(id) || at > now || !isAllowed(item, state)) continue
        val until = WallClock.millis(item.optString("until")) ?: at
        // From before reminders were turned on, or before this one was: passed over without a word
        if (item.optString("at") < plan.optString("since")) {
          state.shown.put(id, now)
          continue
        }
        // Android may bring any alarm a window late, so one planned for the last moment isn't lost to that
        if (now <= until + WINDOW_MS) {
          val said = withChanges(item, state)
          ReminderNotifications.show(context, plan, said, quiet = false)
          state.showing.put(tagOf(item), said)
        }
        // One planned for before the plan was made was never late
        if (byAlarm && at >= plan.optLong("madeAt")) latest = maxOf(latest ?: 0, ((now - at) / 60_000).toInt())
        state.shown.put(id, now)
      }
      // One alarm, one delay, however many it was for
      latest?.let { late -> state.delays = JSONArray((state.delays.let { d -> (0 until d.length()).map { d.optInt(it) } } + late).takeLast(DELAYS_KEPT)) }
      tidy(state, now)
      store.save(state)
      schedule(context, nextAt(plan, state, now))
    }
  }

  /**
   * The phone can't open the plan (ReminderLock), and nothing of it is kept readable. The reminder that was due
   * comes all the same, once a day at most, and says only that there is something; opening the app makes a new
   * plan. Until then the phone is asked again every hour, since its key store can come round by itself.
   */
  private fun withoutPlan(context: Context, store: ReminderStore, now: Long, byAlarm: Boolean) {
    if (byAlarm && now - store.plainAt > PLAIN_EVERY_MS) {
      ReminderNotifications.plain(context)
      store.plainAt = now
    }
    schedule(context, now + ASK_AGAIN_MS)
  }

  /** Questions the app has the answer to by now, and any whose time in the list is over. */
  private fun takeAway(context: Context, state: ReminderState, now: Long) {
    for (tag in state.showing.keys().asSequence().toList()) {
      val item = state.showing.optJSONObject(tag) ?: continue
      if (!isSettled(item, state) && (WallClock.millis(item.optString("gone")) ?: 0) > now) continue
      ReminderNotifications.cancel(context, tag)
      state.showing.remove(tag)
    }
  }

  private fun asRead(raw: String?): JSONObject? = raw?.let { runCatching { JSONObject(it) }.getOrNull() }

  private fun all(plan: JSONObject, state: ReminderState): List<JSONObject> = plan.optJSONArray("items")?.objects().orEmpty() + state.nudges.objects()

  private fun find(store: ReminderStore, state: ReminderState, id: String): JSONObject? = store.plan?.let { plan -> all(plan, state).firstOrNull { it.optString("id") == id } }

  private fun settles(action: String) = action != NOT_YET && action != OPEN && action != UNDO && action != ONE

  private fun isSettled(item: JSONObject, state: ReminderState): Boolean {
    val about = item.optJSONArray("about")?.strings().orEmpty()
    return about.isNotEmpty() && about.all { state.settled.optBoolean(it) }
  }

  /** Some of what it names was done since the plan was made: its other words. */
  private fun withChanges(item: JSONObject, state: ReminderState): JSONObject {
    val changed = item.optJSONObject("changed") ?: return item
    val some = item.optJSONArray("about")?.strings().orEmpty().any { state.settled.optBoolean(it) }
    if (!some) return item
    return JSONObject(item.toString()).also { copy -> changed.keys().forEach { copy.put(it, changed.get(it)) } }
  }

  /** Whether it is for someone this many days away: fewer come the longer nobody answers, then none. */
  private fun isAllowed(item: JSONObject, state: ReminderState): Boolean {
    val away = item.optJSONArray("away") ?: return true
    val engaged = state.engagedOn ?: return away.optInt(0) == 0
    val days = maxOf(0, WallClock.daysBetween(engaged, item.optString("at").take(10)))
    return days >= away.optInt(0) && days <= away.optInt(1)
  }

  private fun nudgeFor(item: JSONObject, now: Long): JSONObject? {
    val nudge = item.optJSONObject("nudge") ?: return null
    val latest = WallClock.millis(nudge.optString("latest")) ?: return null
    val at = minOf(now + nudge.optInt("after") * 60_000L, latest)
    if (at - now < NUDGE_LEAST_MS) return null
    return JSONObject(nudge.toString())
      .put("id", "${item.optString("id")}/nudge")
      .put("tag", tagOf(item))
      .put("at", WallClock.of(at))
      .put("until", nudge.optString("latest"))
      .put("about", item.optJSONArray("about"))
      .put("data", item.optJSONObject("data"))
      .put("url", item.optString("url"))
  }

  private fun nextAt(plan: JSONObject, state: ReminderState, now: Long): Long? =
    all(plan, state)
      .filter { !state.shown.has(it.optString("id")) && !isSettled(it, state) && isAllowed(it, state) }
      .mapNotNull { WallClock.millis(it.optString("at")) }
      .filter { it > now }
      .minOrNull()

  /** Forgets what is more than two days old. */
  private fun tidy(state: ReminderState, now: Long) {
    val old = now - 2 * 86_400_000L
    state.shown.keys().asSequence().toList().filter { state.shown.optLong(it) < old }.forEach { state.shown.remove(it) }
    state.nudges = JSONArray(state.nudges.objects().filter { (WallClock.millis(it.optString("gone")) ?: 0) > now })
  }

  // ── Alarms ────────────────────────────────────────────────────────────────

  /**
   * One alarm at a time, for the next reminder, set two ways: a window that
   * normally brings it within ten minutes, and one that gets through while the
   * phone is dozing. That one is to the minute where the person allows the app
   * "Alarms & reminders"; otherwise a resting phone may hold it for an hour.
   * Whichever comes first shows it; the other finds nothing to do.
   */
  private fun schedule(context: Context, at: Long?) {
    val (window, idle) = alarms(context)
    if (at == null) {
      window.first.cancel(window.second)
      idle.first.cancel(idle.second)
      return
    }
    window.first.setWindow(AlarmManager.RTC_WAKEUP, at, WINDOW_MS, window.second)
    // Allowed a moment ago and taken back since: the gentle way, and never a crash
    val exact = onTheMinute(context) && runCatching { idle.first.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, idle.second) }.isSuccess
    if (!exact) idle.first.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, idle.second)
  }

  /** Whether the phone lets a reminder come at its very minute. Before Android 12 it needs no permission. */
  fun onTheMinute(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()

  private fun alarms(context: Context): List<Pair<AlarmManager, PendingIntent>> {
    val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return listOf("window", "idle").map { kind ->
      val intent = Intent(context, ReminderReceiver::class.java).setAction(ReminderReceiver.DUE).setData(Uri.parse("muhasabah-reminder://due/$kind"))
      manager to PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
  }
}
