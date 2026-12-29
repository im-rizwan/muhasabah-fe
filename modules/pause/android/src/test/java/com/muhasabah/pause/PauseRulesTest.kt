package com.muhasabah.pause

import org.junit.Assert.assertEquals
import org.junit.Test

private const val MIN = 60_000L

class PauseRulesTest {
  private fun on(at: Long, app: String) = Moved(at * MIN, app, true)
  private fun off(at: Long, app: String?) = Moved(at * MIN, app, false)

  @Test fun countsFromComingToTheFrontUntilLeavingIt() {
    val moves = listOf(on(10, "a"), off(15, "a"), on(15, "b"), off(20, "b"), on(30, "a"), off(31, "a"))
    assertEquals(mapOf("a" to 6 * MIN, "b" to 5 * MIN), PauseRules.use(moves, 0, 60 * MIN))
  }

  @Test fun pagesOfOneAppAreOneTime() {
    // The new page comes to the front before the old one is put away
    val moves = listOf(on(0, "a"), on(2, "a"), off(5, "a"))
    assertEquals(mapOf("a" to 5 * MIN), PauseRules.use(moves, 0, 60 * MIN))
  }

  @Test fun theScreenGoingDarkEndsIt() {
    val moves = listOf(on(0, "a"), off(5, null), off(50, "a"))
    assertEquals(mapOf("a" to 5 * MIN), PauseRules.use(moves, 0, 60 * MIN))
  }

  @Test fun midnightDividesIt() {
    val moves = listOf(on(50, "a"), off(75, "a"))
    assertEquals(mapOf("a" to 10 * MIN), PauseRules.use(moves, 0, 60 * MIN))
    assertEquals(mapOf("a" to 15 * MIN), PauseRules.use(moves, 60 * MIN, 120 * MIN))
  }

  @Test fun whatIsStillOpenCountsUntilNow() {
    assertEquals(mapOf("a" to 7 * MIN), PauseRules.use(listOf(on(3, "a")), 0, 10 * MIN))
  }

  private val rules = Rules(again = 10 * MIN)
  private fun ask(now: Long = 1000, rules: Rules = this.rules, opened: Long = 0, used: Long = 0, call: Boolean = false) =
    PauseRules.answer(now * MIN, rules, opened * MIN, used * MIN, call)

  @Test fun asksByItself() = assertEquals(PauseRules.Answer.PAUSE, ask())
  @Test fun neverDuringACall() = assertEquals(PauseRules.Answer.LET, ask(call = true))
  @Test fun letsThemBackInSoonAfter() {
    assertEquals(PauseRules.Answer.LET, ask(opened = 990))
    assertEquals(PauseRules.Answer.PAUSE, ask(opened = 989))
    // The clock was moved back since: that isn't "a moment ago"
    assertEquals(PauseRules.Answer.PAUSE, ask(opened = 1001))
  }

  @Test fun anAppWithALimitOpensUntilItsTimeIsOver() {
    val limited = rules.copy(limit = 30 * MIN)
    assertEquals(PauseRules.Answer.LET, ask(rules = limited, used = 29))
    assertEquals(PauseRules.Answer.LIMIT, ask(rules = limited, used = 30))
    // Having been in it a moment ago is no more time
    assertEquals(PauseRules.Answer.LIMIT, ask(rules = limited, used = 30, opened = 999))
    assertEquals(PauseRules.Answer.LET, ask(rules = limited, used = 30, call = true))
  }

  @Test fun someMoreMinutesEnd() {
    val more = rules.copy(limit = 30 * MIN, openUntil = 1001 * MIN)
    assertEquals(PauseRules.Answer.LET, ask(rules = more, used = 40))
    assertEquals(PauseRules.Answer.LIMIT, ask(now = 1001, rules = more, used = 40))
  }

  @Test fun knowsWhatWasOpenedWhileThePhoneHadPutItToSleep() {
    val moves = listOf(on(1, "chrome"), off(2, "chrome"), on(5, "chrome"), on(7, "maps"), on(9, "chrome"))
    fun missed(from: Long, until: Long) = PauseRules.missed(moves, from * MIN, until * MIN) { it.app == "chrome" }?.at
    assertEquals(5 * MIN, missed(2, 8))
    // The one before it slept was answered, and the one just now is still to come
    assertEquals(null, missed(5, 9))
    assertEquals(null, missed(10, 20))
  }

  @Test fun aRestartGivesNoTimeBack() {
    assertEquals(25 * MIN, PauseRules.usedToday(diary = 3 * MIN, seenBefore = 22 * MIN, since = 3 * MIN))
    // The diary kept it all: it isn't counted twice
    assertEquals(25 * MIN, PauseRules.usedToday(diary = 25 * MIN, seenBefore = 21 * MIN, since = 3 * MIN))
  }

  @Test fun looksAgainInTime() {
    val limited = rules.copy(limit = 30 * MIN)
    assertEquals(MIN, PauseRules.nextLook(0, limited))
    assertEquals(MIN / 2, PauseRules.nextLook(25 * MIN - MIN / 2, limited))
    assertEquals(MIN / 2, PauseRules.nextLook(30 * MIN - MIN / 2, limited))
    assertEquals(2000, PauseRules.nextLook(30 * MIN - 10, limited))
  }

  @Test fun knowsWhatIsInFront() {
    fun to(at: Long, app: String) = Moved(at, app, true)
    fun off(at: Long, app: String?) = Moved(at, app, false)
    assertEquals("ig", PauseRules.inFront(listOf(to(1, "home"), off(2, "home"), to(3, "ig")))?.app)
    // Another page of the same app: there since the first
    assertEquals(3L, PauseRules.inFront(listOf(to(3, "ig"), to(5, "ig")))?.at)
    // The last page of the one before is put away a moment late
    assertEquals("ig", PauseRules.inFront(listOf(to(1, "home"), to(3, "ig"), off(4, "home")))?.app)
    assertEquals(null, PauseRules.inFront(listOf(to(3, "ig"), off(4, null))))
    assertEquals(null, PauseRules.inFront(emptyList()))
  }

  @Test fun aNewQuestionBeginsAnew() {
    // From a limit, or from nothing, to the question. One that asked before keeps its ten minutes
    assertEquals(setOf("a", "b"), PauseRules.asksAnew(mapOf("a" to 15 * MIN, "c" to 0L), mapOf("a" to 0L, "b" to 0L, "c" to 0L)))
    assertEquals(emptySet<String>(), PauseRules.asksAnew(mapOf("a" to 0L), mapOf("a" to 15 * MIN)))
    // All was off, and is on again
    assertEquals(setOf("a"), PauseRules.asksAnew(emptyMap(), mapOf("a" to 0L, "b" to 15 * MIN)))
  }

  @Test fun knowsWhosePrayersTimeItIs() {
    val times = listOf(PrayerTime("d/ZUHR", "2026-12-27T12:30", "2026-12-27T15:42", "Dhuhr"), PrayerTime("d/ASR", "2026-12-27T15:42", "2026-12-27T18:05", "Asr"))
    assertEquals(null, PauseRules.prayerNow("2026-12-27T12:29", times, emptySet()))
    assertEquals("d/ZUHR", PauseRules.prayerNow("2026-12-27T15:41", times, emptySet())?.key)
    assertEquals("d/ASR", PauseRules.prayerNow("2026-12-27T15:42", times, setOf("d/ZUHR"))?.key)
    assertEquals(null, PauseRules.prayerNow("2026-12-27T15:42", times, setOf("d/ASR")))
    assertEquals(null, PauseRules.prayerNow("2026-12-27T18:05", times, emptySet()))
  }
}
