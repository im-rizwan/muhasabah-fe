package com.muhasabah.pause

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File

/** What was opened, and which of the two pages comes: the question, or the word that today's time is over. */
class Asked(val app: String, val isLimit: Boolean = false)

/** How a page was left. */
enum class Left {
  /** On to the app, which is right behind it. */
  OPEN,
  /** Not now: to the home screen. */
  HOME,
  /** To the page in Muhasabah where this is changed, which is opened already. */
  CHANGE
}

/**
 * The page before an app. Drawn here and not by the app's own code, because that takes a second or two to
 * start and by then the other app is on the screen. Every word and colour comes from the plan
 * (src/features/pause/plan.ts). It stands in a page of its own (PauseActivity), or over the app where the phone
 * doesn't let that page come (PauseCover).
 *
 * Going on is always possible. What is offered is never a condition for it: only the few seconds are, and
 * they are the same whatever is offered.
 */
@SuppressLint("ViewConstructor")
internal class PausePage(context: Context, private val asked: Asked, private val example: Example?, private val end: (Left) -> Unit) : ScrollView(context) {
  /** "See an example": nothing is opened or counted. */
  enum class Example { QUESTION, PRAYER }

  private val main = Handler(Looper.getMainLooper())
  private val app = asked.app
  /** Seconds until they can go on; it goes on counting when the page changes. */
  private var left = 0
  private var words = JSONObject()
  private var colors = JSONObject()
  private var breath: ValueAnimator? = null
  val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  val ground: Int get() = color("canvas")
  /** What a screen reader says the page is. */
  var says = ""
    private set
  private val content = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER_HORIZONTAL
  }

  init {
    isFillViewport = true
    addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      content.setPadding(bars.left + dp(24), bars.top + dp(32), bars.right + dp(24), bars.bottom + dp(20))
      insets
    }
    content.setPadding(dp(24), dp(56), dp(24), dp(32))
  }

  /** False when there is nothing to show: then they go where they were going. */
  fun begin(): Boolean {
    val plan = PauseStore.plan(context) ?: return false
    val cards = plan.optJSONArray("cards")?.takeIf { it.length() > 0 } ?: return false
    words = plan.optJSONObject("words") ?: return false
    colors = plan.optJSONObject("colors")?.optJSONObject(if (night) "dark" else "light") ?: JSONObject()
    setBackgroundColor(ground)
    val name = nameOf(plan)
    if (asked.isLimit) {
      drawLimit(plan.optJSONObject("limitTitles")?.optString(app).orEmpty(), name)
      return true
    }
    left = ((plan.optLong("wait") + 999) / 1000).toInt()
    val card = cards.getJSONObject((0 until cards.length()).random())
    val prayer = when (example) {
      null -> prayer(plan)
      Example.PRAYER -> PrayerTime("", "", "", words.optJSONObject("prayer")?.optString("example").orEmpty())
      Example.QUESTION -> null
    }
    if (prayer == null) draw(card, name) else drawPrayer(prayer, card, name)
    return true
  }

  fun stop() {
    main.removeCallbacksAndMessages(null)
    breath?.cancel()
  }

  private fun prayer(plan: JSONObject): PrayerTime? {
    val known = plan.optJSONObject("prayers") ?: return null
    val times = known.optJSONArray("times") ?: return null
    val done = known.optJSONArray("done")
    val list = (0 until times.length()).map { times.getJSONObject(it) }.map { PrayerTime(it.getString("key"), it.getString("from"), it.getString("until"), it.getString("title")) }
    val logged = if (done == null) emptySet() else (0 until done.length()).map { done.getString(it) }.toSet()
    return PauseRules.prayerNow(PauseStore.wall(System.currentTimeMillis()), list, logged + PauseStore.prayed(context))
  }

  /** What they are opening, at the top, and an empty middle, which it returns. */
  private fun fresh(top: String): LinearLayout {
    breath?.cancel()
    content.removeAllViews()
    says = top
    content.addView(text(top, 15f, "inkMuted", SANS_600))
    val middle = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    content.addView(middle, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { setMargins(0, dp(24), 0, dp(24)) })
    return middle
  }

  /** "52 min today so far", read from Android's diary away from the screen, so it holds nothing up. */
  private fun showUse() {
    val used = text(" ", 15f, "inkMuted", SANS)
    content.addView(used, 1, below(4))
    Thread {
      val minutes = try {
        if (PhoneUse.allowed(context)) (PhoneUse.today(context, app) / PauseRules.MINUTE).toInt() else 0
      } catch (_: Exception) {
        0
      }
      if (minutes > 0) main.post { used.text = words.optString("today").replace("{time}", time(minutes)) }
    }.start()
  }

  private fun draw(card: JSONObject, name: String) {
    val middle = fresh(words.optString("opening").replace("{app}", name))
    showUse()
    when (card.optString("kind")) {
      "breath" -> breathe(middle)
      "dhikr" -> {
        middle.addView(text(card.optString("arabic"), 44f, "ink", ARABIC).apply { textDirection = View.TEXT_DIRECTION_RTL })
        middle.addView(text(card.optString("title"), 18f, "ink", SANS_600), below(4))
        middle.addView(text(card.optString("line"), 16f, "inkMuted", SANS), below(4))
      }
      else -> {
        middle.addView(text(card.optString("body"), 24f, "ink", SERIF).apply { setLineSpacing(0f, 1.25f) })
        val source = card.optString("source")
        if (source.isNotEmpty()) middle.addView(text(source, 13f, "inkMuted", SANS), below(16))
      }
    }
    middle.addView(text(words.optString("ask").replace("{app}", name), 22f, "ink", SANS_600), below(36))
    content.addView(button(words.optString("leave"), Kind.FILLED) { leave() }, wide(0))
    val open = button("", Kind.PLAIN) { end(Left.OPEN) }
    content.addView(open, wide(8))
    countDown(open, words.optString("open"))
  }

  /** A prayer's time is in and it isn't logged: that comes first. They can go on all the same, after the same few seconds as ever. */
  private fun drawPrayer(prayer: PrayerTime, card: JSONObject, name: String) {
    val say = words.optJSONObject("prayer") ?: JSONObject()
    val middle = fresh(words.optString("opening").replace("{app}", name))
    showUse()
    middle.addView(text(prayer.title, 34f, "ink", SERIF))
    content.addView(button(say.optString("first"), Kind.FILLED) { leave() }, wide(0))
    content.addView(button(say.optString("prayed"), Kind.SOFT) {
      if (example == null) PauseStore.setPrayed(context, prayer.key)
      main.removeCallbacksAndMessages(null)
      draw(card, name)
    }, wide(8))
    val open = button("", Kind.PLAIN) { end(Left.OPEN) }
    content.addView(open, wide(8))
    countDown(open, say.optString("open").replace("{app}", name))
  }

  /** The time they gave it for today is over. Some more minutes are one press away, and so is changing it. */
  private fun drawLimit(title: String, name: String) {
    val say = words.optJSONObject("limit") ?: JSONObject()
    val middle = fresh(name)
    middle.addView(text(title, 28f, "ink", SERIF).apply { setLineSpacing(0f, 1.2f) })
    middle.addView(text(say.optString("body").replace("{app}", name), 17f, "inkMuted", SANS), below(16))
    content.addView(button(say.optString("close").replace("{app}", name), Kind.FILLED) { leave() }, wide(0))
    content.addView(button(say.optString("more"), Kind.SOFT) {
      PauseStore.openLonger(context, app, System.currentTimeMillis() + (PauseStore.plan(context)?.optLong("more") ?: 0))
      end(Left.OPEN)
    }, wide(8))
    content.addView(button(say.optString("change"), Kind.SMALL) {
      // Which one isn't in the address: Android writes those down
      PauseService.wanted = app
      context.startActivity(OpenActivity.at(context, say.optString("page")))
      end(Left.CHANGE)
    }, wide(4))
  }

  /** The phone didn't go where they wanted to: they are told how, and the app stays behind the page until they went. */
  fun stay(how: Left) {
    val say = words.optJSONObject("stay") ?: return
    val kind = if (how == Left.CHANGE) "change" else "home"
    val name = nameOf(PauseStore.plan(context) ?: return)
    main.removeCallbacksAndMessages(null)
    val middle = fresh(name)
    middle.addView(text(say.optString(kind), 28f, "ink", SERIF).apply { setLineSpacing(0f, 1.2f) })
    middle.addView(text(say.optString(kind + "Body").replace("{app}", name), 17f, "inkMuted", SANS), below(16))
    content.addView(button(say.optString("back"), Kind.PLAIN) { begin() }, wide(0))
  }

  private fun nameOf(plan: JSONObject) = plan.optJSONObject("apps")?.optString(app).orEmpty().ifEmpty { if (example == null) app else words.optString("other") }

  private fun leave() {
    if (example == null) PauseStore.turnBack(context)
    end(Left.HOME)
  }

  private fun time(minutes: Int): String = when {
    minutes < 60 -> words.optString("minutes").replace("{m}", "$minutes")
    minutes % 60 == 0 -> words.optString("onlyHours").replace("{h}", "${minutes / 60}")
    else -> words.optString("hours").replace("{h}", "${minutes / 60}").replace("{m}", "${minutes % 60}")
  }

  /** A circle that grows and rests again, slowly. */
  private fun breathe(into: LinearLayout) {
    val stage = FrameLayout(context)
    val ring = circle("accentSoft")
    stage.addView(ring, FrameLayout.LayoutParams(dp(180), dp(180), Gravity.CENTER))
    stage.addView(circle("accent"), FrameLayout.LayoutParams(dp(64), dp(64), Gravity.CENTER))
    into.addView(stage, LinearLayout.LayoutParams(dp(188), dp(188)))
    // Someone who turned motion off sees it still
    if (!ValueAnimator.areAnimatorsEnabled()) return
    breath = ValueAnimator.ofFloat(0.6f, 1f).apply {
      duration = BREATH_MS
      repeatCount = BREATHS * 2 - 1
      repeatMode = ValueAnimator.REVERSE
      interpolator = AccelerateDecelerateInterpolator()
      addUpdateListener {
        val size = it.animatedValue as Float
        ring.scaleX = size
        ring.scaleY = size
      }
      start()
    }
  }

  /** The few seconds before going on. The same for everyone, and never for what was said or read. */
  private fun countDown(button: TextView, ready: String) {
    val tick = object : Runnable {
      override fun run() {
        val open = left <= 0
        button.isEnabled = open
        button.setTextColor(color(if (open) "accent" else "inkMuted"))
        button.text = if (open) ready else words.optString(if (left == 1) "openInOne" else "openIn").replace("{n}", "$left")
        if (open) return
        left -= 1
        main.postDelayed(this, 1000)
      }
    }
    tick.run()
  }

  // Drawing

  private fun dp(value: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

  private fun color(name: String): Int = try {
    Color.parseColor(colors.optString(name))
  } catch (_: Exception) {
    if (name == "canvas" || name == "onAccent") Color.WHITE else Color.DKGRAY
  }

  private fun text(words: String, size: Float, color: String, face: String) = TextView(context).apply {
    text = words
    textSize = size
    setTextColor(color(color))
    typeface = Faces.of(context, face)
    gravity = Gravity.CENTER
    // A letter from another typeface (the ḥ of Muḥammad) doesn't push its line down
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) isFallbackLineSpacing = false
  }

  private fun below(gap: Int) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(gap) }
  private fun wide(gap: Int) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(gap) }

  private fun shape(fill: String?, form: Int = GradientDrawable.RECTANGLE) = GradientDrawable().apply {
    shape = form
    setColor(if (fill == null) Color.TRANSPARENT else color(fill))
    if (form == GradientDrawable.RECTANGLE) cornerRadius = dp(28).toFloat()
  }

  private fun circle(fill: String) = View(context).apply {
    background = shape(fill, GradientDrawable.OVAL)
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  private enum class Kind(val fill: String?, val ink: String, val size: Float, val face: String, val height: Int) {
    FILLED("accent", "onAccent", 17f, SANS_600, 56),
    SOFT("accentSoft", "accent", 17f, SANS_600, 56),
    PLAIN(null, "accent", 17f, SANS_600, 56),
    SMALL(null, "accent", 15f, SANS_600, 48)
  }

  private fun button(words: String, kind: Kind, press: () -> Unit) = text(words, kind.size, kind.ink, kind.face).apply {
    minHeight = dp(kind.height)
    setPadding(dp(16), dp(8), dp(16), dp(8))
    val shape = shape(kind.fill)
    background = RippleDrawable(ColorStateList.valueOf(color("ink") and 0x22FFFFFF), shape, shape("ink"))
    isClickable = true
    isFocusable = true
    setOnClickListener { press() }
    ViewCompat.setAccessibilityDelegate(this, object : androidx.core.view.AccessibilityDelegateCompat() {
      override fun onInitializeAccessibilityNodeInfo(host: View, info: androidx.core.view.accessibility.AccessibilityNodeInfoCompat) {
        super.onInitializeAccessibilityNodeInfo(host, info)
        info.className = "android.widget.Button"
      }
    })
  }

  private companion object {
    const val BREATH_MS = 4_000L
    /** Then the circle rests, for someone who put the phone down. */
    const val BREATHS = 4
    const val SANS = "figtree_400regular"
    const val SANS_600 = "figtree_600semibold"
    const val SERIF = "newsreader_400regular"
    const val ARABIC = "amiri_400regular"
  }
}

/**
 * The app's own typefaces. They are in the app as files for its own code to
 * load; Android can only use one from a file on the disk, so each is copied out
 * once. Without it, the phone's own type is used.
 */
internal object Faces {
  private val loaded = HashMap<String, Typeface>()

  @Synchronized
  fun of(context: Context, name: String): Typeface = loaded.getOrPut(name) {
    try {
      val family = name.substringBefore('_')
      val id = context.resources.getIdentifier("node_modules_expogooglefonts_${family}_${name.substringAfter('_')}_$name", "raw", context.packageName)
      val file = File(context.noBackupFilesDir, "$name.ttf")
      if (!file.exists()) {
        val part = File(context.noBackupFilesDir, "$name.part")
        context.resources.openRawResource(id).use { from -> part.outputStream().use { from.copyTo(it) } }
        part.renameTo(file)
      }
      Typeface.createFromFile(file)
    } catch (_: Exception) {
      if (name.startsWith("newsreader")) Typeface.SERIF else if (name.contains("600")) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }
  }
}
