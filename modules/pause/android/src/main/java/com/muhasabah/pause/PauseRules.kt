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

  enum class Answer { LET, PAUSE }

  /**
   * An app that someone chose came to the front.
   * `openedAt`: when they last chose to open it and were still in it, 0 for never.
   */
  fun answer(now: Long, plan: Rules, restUntil: Long, openedAt: Long, usedToday: Long, inCall: Boolean): Answer = when {
    // Never in front of someone calling them, or of a call they are in
    inCall -> Answer.LET
    now < restUntil -> Answer.LET
    // They were in it a moment ago, and only looked something up
    openedAt > 0 && now >= openedAt && now - openedAt <= plan.again -> Answer.LET
    usedToday < plan.after -> Answer.LET
    else -> Answer.PAUSE
  }
}

/** All in milliseconds. `after`: how much of a day in the app goes by without a pause. `again`: how soon after leaving it they can come back without one. */
data class Rules(val again: Long, val after: Long)
