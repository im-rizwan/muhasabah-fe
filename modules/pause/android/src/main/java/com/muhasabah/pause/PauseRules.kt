package com.muhasabah.pause

/** One line of the phone's own diary of which app was in front. `app` is null for the screen going dark. */
data class Moved(val at: Long, val app: String?, val toFront: Boolean)

/** What decides whether a pause comes, and how long apps were open. Plain functions, so they can be tested without a phone. */
object PauseRules {
  /** How long each app was in front between `from` and `until`. */
  fun use(moves: List<Moved>, from: Long, until: Long): Map<String, Long> {
    val total = HashMap<String, Long>()
    var app: String? = null
    var since = 0L
    fun close(at: Long) {
      val open = app ?: return
      val time = minOf(at, until) - maxOf(since, from)
      if (time > 0) total[open] = (total[open] ?: 0) + time
      app = null
    }
    for (move in moves) {
      if (move.toFront) {
        // Another page of the same app: it goes on
        if (move.app == app) continue
        close(move.at)
        app = move.app
        since = move.at
      } else if (move.app == null || move.app == app) {
        close(move.at)
      }
    }
    close(until)
    return total
  }

  /** The app that is in front after all these, with when it came there; null for none, or with the screen dark. */
  fun inFront(moves: List<Moved>): Moved? = moves.fold(null as Moved?) { front, move ->
    when {
      move.toFront -> if (move.app == front?.app) front else move
      move.app == null || move.app == front?.app -> null
      else -> front
    }
  }

  /**
   * How long an app was open today. After a restart Android's diary can have lost
   * what came before it, so what was already seen is kept and counted on from.
   */
  fun usedToday(diary: Long, seenBefore: Long, since: Long): Long = maxOf(diary, seenBefore + since)

  enum class Answer { LET, PAUSE, LIMIT }

  /**
   * An app that someone chose came to the front.
   * `openedAt`: when they last chose to open it and were still in it, 0 for never.
   * `isTime`: false outside the hours they want pauses in. A limit holds all day.
   */
  fun answer(now: Long, plan: Rules, restUntil: Long, openedAt: Long, usedToday: Long, inCall: Boolean, isTime: Boolean = true): Answer = when {
    // Never in front of someone calling them, or of a call they are in
    inCall -> Answer.LET
    // Before everything else: a rest from the pauses, or having been in it a moment ago, is no more time
    over(now, plan, usedToday) -> Answer.LIMIT
    !plan.pauses || !isTime || now < restUntil -> Answer.LET
    // They were in it a moment ago, and only looked something up
    openedAt > 0 && now >= openedAt && now - openedAt <= plan.again -> Answer.LET
    usedToday < plan.after -> Answer.LET
    else -> Answer.PAUSE
  }

  /** The limit they set for today is reached, and they didn't lift it. */
  fun over(now: Long, plan: Rules, usedToday: Long): Boolean = plan.limit > 0 && usedToday >= plan.limit && now >= plan.openUntil

  /** When to look at the time again: at the warning, at the limit, and once a minute so that a restart loses little. */
  fun nextLook(usedToday: Long, plan: Rules): Long {
    val next = listOf(plan.limit - WARN_MS, plan.limit).filter { it > usedToday }.minOrNull() ?: return MINUTE
    return (next - usedToday).coerceIn(SOON, MINUTE)
  }

  /** The prayer whose time it is, unless it was logged, or they said here that they have prayed. `now` and the times are the clock on the wall, "2026-12-27T15:42". */
  fun prayerNow(now: String, times: List<PrayerTime>, done: Set<String>): PrayerTime? = times.lastOrNull { it.from <= now && now < it.until }?.takeIf { it.key !in done }

  /**
   * Whether it's within the hours they chose. `now` is the clock on the wall. Past the last of the
   * known spans (the app wasn't opened for weeks) it goes by the clock times that stand in for them.
   */
  fun within(now: String, spans: List<Pair<String, String>>, otherwise: Pair<String, String>): Boolean {
    if (spans.any { (from, until) -> from <= now && now < until }) return true
    val last = spans.maxOfOrNull { it.second }
    if (last != null && now < last) return false
    val time = now.substringAfter('T')
    val (from, until) = otherwise
    return if (from <= until) from <= time && time < until else time >= from || time < until
  }

  /** Whether the pause is on at all on a day, for someone who chose it for a season only. */
  fun inSeason(day: String, season: Season?): Boolean = season == null || day in season.from..season.until

  /** What is said when the time they asked to be told of has come. By the clock: they may have been elsewhere in between. */
  fun minutesSince(openedAt: Long, now: Long): Int = Math.round((now - openedAt) / MINUTE.toDouble()).toInt().coerceAtLeast(1)

  const val MINUTE = 60_000L
  /** Said once, this long before a limit. */
  const val WARN_MS = 5 * MINUTE
  private const val SOON = 2_000L
}

/** The first and the last day, "2027-02-08". */
data class Season(val from: String, val until: String)

data class PrayerTime(val key: String, val from: String, val until: String, val title: String, val body: String)

/**
 * All in milliseconds. `after`: how much of a day in the app goes by without a pause. `again`: how soon after
 * leaving it they can come back without one. `limit`: how much of it a day has, 0 for no limit. `openUntil`: until
 * when it is open all the same, because they lifted the limit or asked for a moment to finish. `pauses`: false
 * for an app that only has a limit.
 */
data class Rules(val again: Long, val after: Long, val limit: Long = 0, val openUntil: Long = 0, val pauses: Boolean = true)
