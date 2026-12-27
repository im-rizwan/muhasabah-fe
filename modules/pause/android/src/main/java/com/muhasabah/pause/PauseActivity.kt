package com.muhasabah.pause

import android.animation.ValueAnimator
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.window.OnBackInvokedDispatcher
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File
import kotlin.math.max

/**
 * The pause itself. Drawn here and not by the app's own code, because that
 * takes a second or two to start and by then the other app is on the screen.
 * Every word, colour and choice comes from the plan (src/features/pause/plan.ts).
 *
 * Going on is always possible. What is offered is never a condition for it:
 * only the few seconds are, and they are the same whatever is offered.
 */
open class PauseActivity : Activity() {
  private val main = Handler(Looper.getMainLooper())
  private var app = ""
  protected open val isPreview = false
  private var isLimit = false
  private var inTheMiddle = false
  /** Seconds until "Open" can be pressed; it goes on counting when the page changes. */
  private var left = 0
  /** For someone who is asked what they open it for: their answer, and after how long they want to be told. */
  private var reason = ""
  private var tellAfter = 0
  private lateinit var words: JSONObject
  private lateinit var colors: JSONObject
  private var breath: ValueAnimator? = null
  private val close = Runnable { if (!isFinishing) finishAndRemoveTask() }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // From Android 16 on, a press of Back no longer comes to onBackPressed by itself
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
    begin(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    // Asked for once more while it is already there for the same app: it goes on as it is
    if (intent.getStringExtra(APP) == app && intent.getBooleanExtra(LIMIT, false) == isLimit) return
    setIntent(intent)
    begin(intent)
  }

  /** Whatever goes wrong here, they go where they were going. */
  private fun begin(intent: Intent) = try {
    show(intent)
  } catch (e: Exception) {
    Log.w("pause", "couldn't be shown", e)
    go()
  }

  private fun show(intent: Intent) {
    main.removeCallbacksAndMessages(null)
    breath?.cancel()
    app = intent.getStringExtra(APP) ?: ""
    isLimit = intent.getBooleanExtra(LIMIT, false)
    inTheMiddle = intent.getBooleanExtra(MIDDLE, false)
    reason = ""
    tellAfter = 0
    val plan = PauseStore.plan(this)
    val cards = plan?.optJSONArray("cards")
    // Nothing to show: they go where they were going
    if (plan == null || cards == null || cards.length() == 0) return go()
    words = plan.optJSONObject("words") ?: JSONObject()
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    colors = plan.optJSONObject("colors")?.optJSONObject(if (night) "dark" else "light") ?: JSONObject()
    val name = plan.optJSONObject("apps")?.optString(app).orEmpty().ifEmpty { app }
    left = ((plan.optLong("wait") + 999) / 1000).toInt()
    val card = cards.getJSONObject((0 until cards.length()).random())
    if (isLimit) return drawLimit(plan.optJSONObject("limits")?.optLong(app) ?: 0, name, night)
    val prayer = if (isPreview) null else prayer(plan)
    if (prayer == null) draw(card, name, night) else drawPrayer(prayer, card, name, night)
  }

  private fun prayer(plan: JSONObject): PrayerTime? {
    val known = plan.optJSONObject("prayers") ?: return null
    val times = known.optJSONArray("times") ?: return null
    val done = known.optJSONArray("done")
    val list = (0 until times.length()).map { times.getJSONObject(it) }.map { PrayerTime(it.getString("key"), it.getString("from"), it.getString("until"), it.getString("title"), it.optString("body")) }
    val logged = if (done == null) emptySet() else (0 until done.length()).map { done.getString(it) }.toSet()
    return PauseRules.prayerNow(PauseStore.wall(System.currentTimeMillis()), list, logged + PauseStore.prayed(this))
  }

  /** A page with nothing in it but the app's name and its time today. Returns the column, and the middle of it. */
  private fun ground(name: String, night: Boolean): Pair<LinearLayout, LinearLayout> {
    val content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val scroll = ScrollView(this).apply {
      isFillViewport = true
      setBackgroundColor(color("canvas"))
      addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }
    // First of all: on Android 16 the window has no strips to colour before it has a page
    setContentView(scroll)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    // Before Android 15 the strips at the top and the foot have colours of their own
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    window.navigationBarColor = color("canvas")
    WindowCompat.getInsetsController(window, scroll).apply {
      isAppearanceLightStatusBars = !night
      isAppearanceLightNavigationBars = !night
    }
    ViewCompat.setOnApplyWindowInsetsListener(scroll) { _, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      content.setPadding(bars.left + dp(24), bars.top + dp(32), bars.right + dp(24), bars.bottom + dp(20))
      insets
    }

    // Before which app, and how long it was open today
    content.addView(text(words.optString("before").replace("{app}", name), 15f, "inkMuted", SANS_600))
    val used = text(" ", 15f, "inkMuted", SANS)
    content.addView(used, below(4))
    showUse(used)

    val middle = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    content.addView(middle, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { setMargins(0, dp(24), 0, dp(24)) })
    title = words.optString("before").replace("{app}", name)
    return content to middle
  }

  private fun draw(card: JSONObject, name: String, night: Boolean) {
    val (content, middle) = ground(name, night)
    when (card.optString("kind")) {
      "breath" -> breathe(middle, card)
      "dhikr" -> count(middle, card)
      "ask" -> ask(middle, card, name)
      else -> read(middle, card)
    }
    instead(middle)
    content.addView(button(words.optString("leave"), filled = true) { leave() }, wide(0))
    ways(content, name)
  }

  /**
   * A prayer's time is in and it isn't logged: that comes first, and praying is the large button.
   * "Open" is there all the same, after the same few seconds as ever.
   */
  private fun drawPrayer(prayer: PrayerTime, card: JSONObject, name: String, night: Boolean) {
    val says = words.optJSONObject("prayer") ?: JSONObject()
    val (content, middle) = ground(name, night)
    middle.addView(text(prayer.title, 34f, "ink", SERIF))
    if (prayer.body.isNotEmpty()) middle.addView(text(prayer.body, 18f, "inkMuted", SANS), below(8))
    middle.addView(button(says.optString("prayed"), filled = false, soft = true) {
      PauseStore.setPrayed(this, prayer.key)
      main.removeCallbacksAndMessages(null)
      draw(card, name, night)
    }, below(28))
    content.addView(button(says.optString("first"), filled = true) { leave() }, wide(0))
    ways(content, name)
  }

  /** The day's limit, set by the person themselves, is reached. It can always be lifted, slowly. */
  private fun drawLimit(limit: Long, name: String, night: Boolean) {
    val says = words.optJSONObject("limit") ?: JSONObject()
    val (content, middle) = ground(name, night)
    middle.addView(text(says.optString("title").replace("{time}", time(limit)).replace("{app}", name), 26f, "ink", SERIF).apply { setLineSpacing(0f, 1.2f) })
    middle.addView(text(says.optString("body"), 17f, "inkMuted", SANS), below(16))
    instead(middle)
    content.addView(button(says.optString("leave"), filled = true) { leave() }, wide(0))
    if (inTheMiddle && PauseStore.mayFinish(this, app)) {
      content.addView(button(says.optString("finish"), filled = false) {
        PauseStore.finish(this, app, System.currentTimeMillis() + FINISH_MS)
        go()
      }, wide(8))
    }
    lateinit var lift: TextView
    lift = button(says.optString("lift"), filled = false, small = true) {
      // Pressed once it starts the wait, and pressed after the wait it opens the app for the rest of today
      if (left > 0) {
        lift.isClickable = false
        countDown(lift, says.optString("lifted").replace("{app}", name), says.optString("liftIn").replace("{app}", name))
      } else {
        PauseStore.openLonger(this, app, PauseStore.startOfDay(-1))
        go()
      }
    }
    left = (LIFT_MS / 1000).toInt()
    content.addView(lift, wide(4))
  }

  /** Going on, and no more pauses today. */
  private fun ways(content: LinearLayout, name: String) {
    val open = button("", filled = false) { go() }
    content.addView(open, wide(8))
    countDown(open, words.optString("open").replace("{app}", name), words.optString("openIn").replace("{app}", name))
    if (!isPreview) {
      content.addView(button(words.optString("rest"), filled = false, small = true) {
        PauseStore.rest(this, PauseStore.startOfDay(-1))
        go()
      }, wide(0))
    }
  }

  private fun time(millis: Long): String {
    val minutes = (millis / 60_000).toInt()
    return when {
      minutes < 60 -> words.optString("minutes").replace("{m}", "$minutes")
      minutes % 60 == 0 -> words.optString("onlyHours").replace("{h}", "${minutes / 60}")
      else -> words.optString("hours").replace("{h}", "${minutes / 60}").replace("{m}", "${minutes % 60}")
    }
  }

  /** "38 min today", read from Android's diary away from the screen, so it holds nothing up. */
  private fun showUse(into: TextView) {
    val shown = app
    Thread {
      val minutes = try {
        if (PhoneUse.allowed(this)) (PhoneUse.today(this, shown) / 60_000).toInt() else -1
      } catch (_: Exception) {
        -1
      }
      main.post {
        if (shown != app || minutes < 1) return@post
        into.text = words.optString("today").replace("{time}", time(minutes * 60_000L))
      }
    }.start()
  }

  /** A circle that grows and rests again, slowly, over the question. */
  private fun breathe(into: LinearLayout, card: JSONObject) {
    val stage = FrameLayout(this)
    val ring = circle("accentSoft")
    val core = circle("accent")
    stage.addView(ring, FrameLayout.LayoutParams(dp(200), dp(200), Gravity.CENTER))
    stage.addView(core, FrameLayout.LayoutParams(dp(72), dp(72), Gravity.CENTER))
    into.addView(stage, LinearLayout.LayoutParams(dp(208), dp(208)))
    val says = text(card.optString("in"), 17f, "inkMuted", SANS)
    into.addView(says, below(16))
    into.addView(text(card.optString("body"), 26f, "ink", SERIF), below(20))
    // Someone who turned motion off sees it still
    if (!ValueAnimator.areAnimatorsEnabled()) return
    var out = false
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
      addListener(object : android.animation.AnimatorListenerAdapter() {
        override fun onAnimationRepeat(animation: android.animation.Animator) {
          out = !out
          says.text = card.optString(if (out) "out" else "in")
        }
      })
      start()
    }
  }

  /** The dhikr, large, and a circle to count on for those who like to. */
  private fun count(into: LinearLayout, card: JSONObject) {
    val times = max(1, card.optInt("times", 1))
    var said = 0
    into.addView(text(card.optString("arabic"), 40f, "ink", ARABIC).apply { textDirection = View.TEXT_DIRECTION_RTL })
    into.addView(text(card.optString("title"), 18f, "ink", SANS_600), below(4))
    val number = text(card.optString("of").replace("{n}", "0"), 17f, "inkMuted", SANS)
    val circle = FrameLayout(this).apply {
      background = ripple(shape("accentSoft", GradientDrawable.OVAL))
      addView(number, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
      contentDescription = card.optString("press")
      isClickable = true
      setOnClickListener {
        if (said >= times) return@setOnClickListener
        said += 1
        performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        number.text = if (said == times) card.optString("done") else card.optString("of").replace("{n}", "$said")
        ViewCompat.setStateDescription(this, number.text)
      }
    }
    into.addView(circle, LinearLayout.LayoutParams(dp(136), dp(136)).apply { topMargin = dp(24) })
    invite(into, card)
  }

  /** A verse with where it is from, or the words that someone wrote for themselves. */
  private fun read(into: LinearLayout, card: JSONObject) {
    into.addView(text(card.optString("body"), 24f, "ink", SERIF).apply { setLineSpacing(0f, 1.25f) })
    val source = card.optString("source")
    if (source.isNotEmpty()) into.addView(text(source, 13f, "inkMuted", SANS), below(16))
    invite(into, card)
  }

  /**
   * What are you opening it for, and shall I tell you after a while? Neither has to be answered, and the
   * answer is only used for the line that comes then: it isn't kept.
   */
  private fun ask(into: LinearLayout, card: JSONObject, name: String) {
    into.addView(text(card.optString("body"), 26f, "ink", SERIF))
    val reasons = card.optJSONArray("reasons") ?: return
    val answers = (0 until reasons.length()).map { reasons.getJSONObject(it) }
    into.addView(choices(answers.map { it.optString("label") }, across = false) { reason = if (it == null) "" else answers[it].optString("line") }, wide(20))
    val afters = card.optJSONArray("afters") ?: return
    val minutes = (0 until afters.length()).map { afters.getInt(it) }
    into.addView(text(card.optString("tell"), 15f, "inkMuted", SANS), below(24))
    into.addView(choices(minutes.map { words.optString("minutes").replace("{m}", "$it") }, across = true) { tellAfter = if (it == null) 0 else minutes[it] }, wide(8))
    tellLine = card.optString("line").replace("{app}", name)
  }
  private var tellLine = ""

  /** Some answers, one of them or none: pressed again it is taken back. */
  private fun choices(labels: List<String>, across: Boolean, chosen: (Int?) -> Unit): LinearLayout {
    var at: Int? = null
    val buttons = ArrayList<TextView>()
    fun draw() = buttons.forEachIndexed { i, b ->
      val on = i == at
      b.background = ripple(shape(if (on) "accent" else "accentSoft"))
      b.setTextColor(color(if (on) "onAccent" else "accent"))
      b.isSelected = on
    }
    labels.forEachIndexed { i, label ->
      buttons.add(button(label, filled = false, soft = true) {
        at = if (at == i) null else i
        draw()
        chosen(at)
      }.apply { textSize = 16f; minHeight = dp(48) })
    }
    return LinearLayout(this).apply {
      orientation = if (across) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
      buttons.forEachIndexed { i, b ->
        val place = if (across) LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { if (i > 0) marginStart = dp(8) } else wide(if (i > 0) 8 else 0)
        addView(b, place)
      }
    }
  }

  /** One thing of their own day to do in its place, for those who asked for it. Nothing when the day has none left, or isn't known. */
  private fun instead(into: LinearLayout) {
    val all = PauseStore.plan(this)?.optJSONObject("instead") ?: return
    val today = all.optJSONObject("days")?.optJSONArray(PauseStore.day(System.currentTimeMillis())) ?: return
    if (today.length() == 0) return
    into.addView(button(all.optString("words").replace("{thing}", today.getString((0 until today.length()).random())), filled = false, soft = true) {
      if (isPreview) return@button finishAndRemoveTask()
      PauseStore.turnBack(this)
      PauseService.openedAt.remove(app)
      startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(all.optString("page"))).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      main.postDelayed(close, HOME_MS)
    }, below(24))
  }

  private fun invite(into: LinearLayout, card: JSONObject) {
    val line = card.optString("invite")
    if (line.isNotEmpty()) into.addView(text(line, 15f, "inkMuted", SANS), below(20))
  }

  /** The few seconds before going on. The same for everyone, and never for what was said or read. */
  private fun countDown(button: TextView, ready: String, waiting: String) {
    val tick = object : Runnable {
      override fun run() {
        val open = left <= 0
        button.isEnabled = open
        button.alpha = if (open) 1f else 0.6f
        button.text = if (open) ready else waiting.replace("{n}", "$left")
        if (open) {
          button.isClickable = true
          return
        }
        left -= 1
        main.postDelayed(this, 1000)
      }
    }
    tick.run()
  }

  /** Left for now: the home screen, and one more time that they turned back. */
  private fun leave() {
    if (!isPreview) {
      PauseStore.turnBack(this)
      PauseService.openedAt.remove(app)
    }
    home()
  }

  /** This page stays until the home screen is in front of it (onStop). Closed any sooner, the app behind it would show, and ask for a pause again. */
  private fun home() {
    if (isPreview) return finishAndRemoveTask()
    startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    main.postDelayed(close, HOME_MS)
  }

  /** On to the app, which is right behind this page. */
  private fun go() {
    if (!isPreview && app.isNotEmpty()) {
      val now = System.currentTimeMillis()
      PauseService.openedAt[app] = now
      if (tellAfter > 0) PauseService.tells[app] = TellAt(now, now + tellAfter * PauseRules.MINUTE, tellLine.replace("{reason}", reason)) else PauseService.tells.remove(app)
    }
    finishAndRemoveTask()
  }

  /** Back means "not now", but isn't counted: a press of Back says less than a press of the button. */
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() = back()

  private fun back() {
    if (!isFinishing) home()
  }

  override fun onStart() {
    super.onStart()
    main.removeCallbacks(close)
  }

  /**
   * Home or another app: the next opening gets a pause of its own. A moment later,
   * because a page that closes in the middle of the phone's own movement between
   * apps can leave the screen black (seen on Android 16).
   */
  override fun onStop() {
    super.onStop()
    if (!isPreview && !isChangingConfigurations && !isFinishing) main.postDelayed(close, CLOSE_MS)
  }

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    breath?.cancel()
    super.onDestroy()
  }

  // Drawing

  private fun dp(value: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

  private fun color(name: String): Int = try {
    Color.parseColor(colors.optString(name))
  } catch (_: Exception) {
    if (name == "canvas" || name == "onAccent") Color.WHITE else Color.DKGRAY
  }

  private fun text(words: String, size: Float, color: String, face: String) = TextView(this).apply {
    text = words
    textSize = size
    setTextColor(color(color))
    typeface = Faces.of(this@PauseActivity, face)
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

  private fun ripple(on: GradientDrawable) = RippleDrawable(ColorStateList.valueOf(color("ink") and 0x22FFFFFF), on, shape("ink", on.shape))

  private fun circle(fill: String) = View(this).apply {
    background = shape(fill, GradientDrawable.OVAL)
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  private fun button(words: String, filled: Boolean, small: Boolean = false, soft: Boolean = false, press: () -> Unit) = text(words, if (small) 14f else 17f, if (filled) "onAccent" else if (small) "inkMuted" else "accent", if (small) SANS else SANS_600).apply {
    minHeight = dp(if (small) 48 else 56)
    setPadding(dp(16), dp(8), dp(16), dp(8))
    background = ripple(shape(if (filled) "accent" else if (soft) "accentSoft" else null))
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

  internal companion object {
    private const val APP = "app"
    private const val LIMIT = "limit"
    private const val MIDDLE = "middle"
    /** Long enough to be a decision, and never longer: it may matter that it opens. */
    private const val LIFT_MS = 60_000L
    private const val FINISH_MS = 2 * 60_000L
    private const val BREATH_MS = 4_000L
    /** Then the circle rests, for someone who put the phone down. */
    private const val BREATHS = 4
    private const val HOME_MS = 3_000L
    private const val CLOSE_MS = 700L
    private const val SANS = "figtree_400regular"
    private const val SANS_600 = "figtree_600semibold"
    private const val SERIF = "newsreader_400regular"
    private const val ARABIC = "amiri_400regular"

    fun before(context: Context, app: String): Intent = Intent(context, PauseActivity::class.java).putExtra(APP, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
    fun limit(context: Context, app: String, inTheMiddle: Boolean): Intent = before(context, app).putExtra(LIMIT, true).putExtra(MIDDLE, inTheMiddle)
    fun preview(context: Context, app: String): Intent = Intent(context, PreviewActivity::class.java).putExtra(APP, app)
  }
}

/** "See how it looks", from Muhasabah's own settings: one more page of the app that is open, and closed like one. */
class PreviewActivity : PauseActivity() {
  override val isPreview = true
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
