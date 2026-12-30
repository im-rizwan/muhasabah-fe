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
   * An app that someone chose came to the front. `openedAt`: when they last chose to open it and were
   * still in it, 0 for never. An app with a limit doesn't ask: it opens until its time is over.
   */
  fun answer(now: Long, rules: Rules, openedAt: Long, usedToday: Long, inCall: Boolean): Answer = when {
    // Never in front of someone calling them, or of a call they are in
    inCall -> Answer.LET
    rules.limit > 0 -> if (over(now, rules, usedToday)) Answer.LIMIT else Answer.LET
    // They were in it a moment ago, and only looked something up
    openedAt > 0 && now >= openedAt && now - openedAt <= rules.again -> Answer.LET
    else -> Answer.PAUSE
  }

  /** The apps that ask first by the new choices and didn't by the old ones. Both: app → its limit, 0 for one that asks. */
  fun asksAnew(was: Map<String, Long>, next: Map<String, Long>): Set<String> = next.filter { (app, limit) -> limit == 0L && was[app] != 0L }.keys

  /**
   * Openings between two looks that nobody answered, because the phone had put us to sleep or stopped us: the last
   * one, or null. `asks`: whether the app would have been asked about, or was closed for today, at that moment.
   */
  fun missed(moves: List<Moved>, from: Long, until: Long, asks: (Moved) -> Boolean): Moved? =
    moves.lastOrNull { it.toFront && it.app != null && it.at > from && it.at < until && asks(it) }

  /** The limit they set for today is reached, and they didn't take more time. */
  fun over(now: Long, rules: Rules, usedToday: Long): Boolean = rules.limit > 0 && usedToday >= rules.limit && now >= rules.openUntil

  /** When to look at the time again: at the warning, at the limit, and once a minute so that a restart loses little. */
  fun nextLook(usedToday: Long, rules: Rules): Long {
    val next = listOf(rules.limit - WARN_MS, rules.limit).filter { it > usedToday }.minOrNull() ?: return MINUTE
    return (next - usedToday).coerceIn(SOON, MINUTE)
  }

  /** The prayer whose time it is, unless it was logged, or they said here that they have prayed. `now` and the times are the clock on the wall, "2026-12-27T15:42". */
  fun prayerNow(now: String, times: List<PrayerTime>, done: Set<String>): PrayerTime? = times.lastOrNull { it.from <= now && now < it.until }?.takeIf { it.key !in done }

  const val MINUTE = 60_000L
  /** Said once, this long before a limit. */
  const val WARN_MS = 5 * MINUTE
  private const val SOON = 2_000L
}

data class PrayerTime(val key: String, val from: String, val until: String, val title: String)

/**
 * All in milliseconds. `again`: how soon after leaving it they can come back without being asked. `limit`: how much
 * of it a day has, 0 for an app that asks first. `openUntil`: until when it is open all the same, because they took
 * some more minutes.
 */
data class Rules(val again: Long, val limit: Long = 0, val openUntil: Long = 0)
