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
  private fun ask(now: Long = 1000, rules: Rules = this.rules, rest: Long = 0, opened: Long = 0, used: Long = 0, call: Boolean = false) =
    PauseRules.answer(now * MIN, rules, rest * MIN, opened * MIN, used * MIN, call)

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
}
