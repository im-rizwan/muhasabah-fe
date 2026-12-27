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

  private val rules = Rules(again = 10 * MIN, after = 0)
  private fun ask(now: Long = 1000, rules: Rules = this.rules, rest: Long = 0, opened: Long = 0, used: Long = 0, call: Boolean = false, isTime: Boolean = true) =
    PauseRules.answer(now * MIN, rules, rest * MIN, opened * MIN, used * MIN, call, isTime)

  @Test fun pausesByItself() = assertEquals(PauseRules.Answer.PAUSE, ask())
  @Test fun neverDuringACall() = assertEquals(PauseRules.Answer.LET, ask(call = true))
  @Test fun restsUntilThen() {
    assertEquals(PauseRules.Answer.LET, ask(rest = 1001))
    assertEquals(PauseRules.Answer.PAUSE, ask(rest = 1000))
  }
  @Test fun letsThemBackInSoonAfter() {
    assertEquals(PauseRules.Answer.LET, ask(opened = 990))
    assertEquals(PauseRules.Answer.PAUSE, ask(opened = 989))
    // The clock was moved back since: that isn't "a moment ago"
    assertEquals(PauseRules.Answer.PAUSE, ask(opened = 1001))
  }
  @Test fun canStartOnlyAfterSomeTimeInADay() {
    val later = rules.copy(after = 30 * MIN)
    assertEquals(PauseRules.Answer.LET, ask(rules = later, used = 29))
    assertEquals(PauseRules.Answer.PAUSE, ask(rules = later, used = 30))
  }

  @Test fun outsideTheirHoursOnlyALimitHolds() {
    assertEquals(PauseRules.Answer.LET, ask(isTime = false))
    assertEquals(PauseRules.Answer.LIMIT, ask(rules = rules.copy(limit = 30 * MIN), used = 30, isTime = false))
  }
  @Test fun theNightIsFromIshaToFajr() {
    val nights = listOf("2026-12-26T19:20" to "2026-12-27T05:40", "2026-12-27T19:20" to "2026-12-28T05:41")
    val clock = "22:00" to "06:00"
    fun at(now: String) = PauseRules.within(now, nights, clock)
    assertEquals(listOf(true, false, false, true, true), listOf("2026-12-27T05:39", "2026-12-27T05:40", "2026-12-27T19:19", "2026-12-27T19:20", "2026-12-28T02:00").map(::at))
    // Past the last night that is known, by the clock
    assertEquals(listOf(false, true, true, false), listOf("2027-01-20T21:59", "2027-01-20T22:00", "2027-01-21T05:59", "2027-01-21T06:00").map(::at))
    assertEquals(true, PauseRules.within("2026-12-27T23:00", emptyList(), clock))
  }
  @Test fun aSeasonHoldsOnItsFirstAndLastDay() {
    val ramadan = Season("2027-02-08", "2027-03-09")
    assertEquals(listOf(false, true, true, false), listOf("2027-02-07", "2027-02-08", "2027-03-09", "2027-03-10").map { PauseRules.inSeason(it, ramadan) })
    assertEquals(true, PauseRules.inSeason("2027-06-01", null))
  }
  @Test fun saysHowLongItReallyWas() {
    assertEquals(5, PauseRules.minutesSince(0, 5 * MIN + 700))
    assertEquals(8, PauseRules.minutesSince(0, 8 * MIN))
  }

  @Test fun aLimitComesBeforeEverythingButACall() {
    val limited = rules.copy(limit = 30 * MIN)
    assertEquals(PauseRules.Answer.PAUSE, ask(rules = limited, used = 29))
    assertEquals(PauseRules.Answer.LIMIT, ask(rules = limited, used = 30))
    // Neither a rest from the pauses nor having been in it a moment ago is more time
    assertEquals(PauseRules.Answer.LIMIT, ask(rules = limited, used = 30, rest = 2000, opened = 999))
    assertEquals(PauseRules.Answer.LET, ask(rules = limited, used = 30, call = true))
  }

  @Test fun aLiftedLimitLeavesThePause() {
    val lifted = rules.copy(limit = 30 * MIN, openUntil = 1001 * MIN)
    assertEquals(PauseRules.Answer.PAUSE, ask(rules = lifted, used = 40))
    assertEquals(PauseRules.Answer.LIMIT, ask(now = 1001, rules = lifted, used = 40))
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

  @Test fun knowsWhosePrayersTimeItIs() {
    val times = listOf(PrayerTime("d/ZUHR", "2026-12-27T12:30", "2026-12-27T15:42", "Dhuhr", ""), PrayerTime("d/ASR", "2026-12-27T15:42", "2026-12-27T18:05", "Asr", ""))
    assertEquals(null, PauseRules.prayerNow("2026-12-27T12:29", times, emptySet()))
    assertEquals("d/ZUHR", PauseRules.prayerNow("2026-12-27T15:41", times, emptySet())?.key)
    assertEquals("d/ASR", PauseRules.prayerNow("2026-12-27T15:42", times, setOf("d/ZUHR"))?.key)
    assertEquals(null, PauseRules.prayerNow("2026-12-27T15:42", times, setOf("d/ASR")))
    assertEquals(null, PauseRules.prayerNow("2026-12-27T18:05", times, emptySet()))
  }
}
