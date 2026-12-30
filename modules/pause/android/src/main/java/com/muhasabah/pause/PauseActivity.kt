package com.muhasabah.pause

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.window.OnBackInvokedDispatcher
import androidx.core.view.WindowCompat

/** The page before an app, as a page of its own in front of it. What is on it: PausePage. */
open class PauseActivity : Activity() {
  private val main = Handler(Looper.getMainLooper())
  private var asked = Asked("")
  internal open val example: PausePage.Example? = null
  private var page: PausePage? = null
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
    if (intent.getStringExtra(APP) == asked.app && intent.getBooleanExtra(LIMIT, false) == asked.isLimit) return
    setIntent(intent)
    begin(intent)
  }

  /** Whatever goes wrong here, they go where they were going. */
  private fun begin(intent: Intent) = try {
    main.removeCallbacksAndMessages(null)
    page?.stop()
    asked = Asked(intent.getStringExtra(APP) ?: "", intent.getBooleanExtra(LIMIT, false))
    val next = PausePage(this, asked, example, ::end)
    page = next
    if (next.begin()) put(next) else end(Left.OPEN)
  } catch (e: Exception) {
    Log.w("pause", "couldn't be shown", e)
    end(Left.OPEN)
  }

  private fun put(page: PausePage) {
    // First of all: on Android 16 the window has no strips to colour before it has a page
    setContentView(page)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    // Before Android 15 the strips at the top and the foot have colours of their own
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    window.navigationBarColor = page.ground
    WindowCompat.getInsetsController(window, page).apply {
      isAppearanceLightStatusBars = !page.night
      isAppearanceLightNavigationBars = !page.night
    }
    title = page.says
  }

  private fun end(how: Left) {
    if (example != null) return finishAndRemoveTask()
    when (how) {
      Left.OPEN -> {
        if (asked.app.isNotEmpty()) PauseService.openedAt[asked.app] = System.currentTimeMillis()
        finishAndRemoveTask()
      }
      Left.HOME -> home()
      Left.CHANGE -> main.postDelayed(close, HOME_MS)
    }
  }

  /** This page stays until the home screen is in front of it (onStop). Closed any sooner, the app behind it would show, and ask again. */
  private fun home() {
    PauseService.openedAt.remove(asked.app)
    startActivity(homeScreen())
    main.postDelayed(close, HOME_MS)
  }

  /** Back means "not now", but isn't counted: a press of Back says less than a press of the button. */
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() = back()

  private fun back() {
    if (isFinishing) return
    if (example != null) finishAndRemoveTask() else home()
  }

  override fun onStart() {
    super.onStart()
    main.removeCallbacks(close)
  }

  override fun onResume() {
    super.onResume()
    if (example != null || isFinishing) return
    here = asked.app
    PauseCover.hide()
    PauseStore.setShown(this, System.currentTimeMillis())
  }

  /**
   * Home or another app: the next opening gets a page of its own. A moment later,
   * because a page that closes in the middle of the phone's own movement between
   * apps can leave the screen black (seen on Android 16).
   */
  override fun onStop() {
    super.onStop()
    if (example != null) return
    here = null
    if (!isChangingConfigurations && !isFinishing) main.postDelayed(close, CLOSE_MS)
  }

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    page?.stop()
    super.onDestroy()
  }

  internal companion object {
    const val APP = "app"
    private const val LIMIT = "limit"
    const val EXAMPLE = "example"
    private const val HOME_MS = 3_000L
    private const val CLOSE_MS = 700L

    /** The app that our page stands in front of right now. */
    @Volatile var here: String? = null
      private set

    fun homeScreen(): Intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    fun before(context: Context, asked: Asked): Intent =
      Intent(context, PauseActivity::class.java).putExtra(APP, asked.app).putExtra(LIMIT, asked.isLimit).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
    fun preview(context: Context, app: String, atPrayer: Boolean): Intent = Intent(context, PreviewActivity::class.java).putExtra(APP, app).putExtra(EXAMPLE, atPrayer)
  }
}

/** "See an example", from Muhasabah's own page: one more page of the app that is open, and closed like one. */
class PreviewActivity : PauseActivity() {
  override val example get() = if (intent.getBooleanExtra(EXAMPLE, false)) PausePage.Example.PRAYER else PausePage.Example.QUESTION
}
