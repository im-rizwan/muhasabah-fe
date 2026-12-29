package com.muhasabah.pause

import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher

/**
 * The same page, laid over the app. Only for a phone that doesn't let our own page come to the front while
 * Muhasabah is in the background: some makers add such a rule of their own, though the person has switched
 * "Display over other apps" on, and that switch is what allows this.
 */
internal object PauseCover {
  private val main = Handler(Looper.getMainLooper())
  private var view: FrameLayout? = null
  private var page: PausePage? = null

  /** The app it lies over right now. */
  @Volatile var here: String? = null
    private set

  fun show(context: Context, asked: Asked) {
    main.post {
      if (here == asked.app || PauseActivity.here == asked.app) return@post
      take()
      try {
        put(context.applicationContext, asked)
      } catch (e: Exception) {
        Log.w("pause", "couldn't lie over it: ${e.javaClass.simpleName}")
        take()
      }
    }
  }

  fun hide() {
    main.post { take() }
  }

  private fun put(context: Context, asked: Asked) {
    val next = PausePage(context, asked, null) { end(context, asked, it) }
    if (!next.begin()) return
    val back = { end(context, asked, Left.HOME) }
    val holder = object : FrameLayout(context) {
      override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode != KeyEvent.KEYCODE_BACK) return super.dispatchKeyEvent(event)
        if (event.action == KeyEvent.ACTION_UP) back()
        return true
      }

      override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) findOnBackInvokedDispatcher()?.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
      }
    }
    holder.addView(next)
    @Suppress("DEPRECATION")
    val kind = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE
    val place = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      kind,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_INSET_DECOR,
      PixelFormat.OPAQUE
    ).apply {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) fitInsetsTypes = 0
      title = "pause"
    }
    if (!next.night) @Suppress("DEPRECATION") holder.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
    windows(context).addView(holder, place)
    view = holder
    page = next
    here = asked.app
    PauseStore.setShown(context, System.currentTimeMillis())
  }

  private fun end(context: Context, asked: Asked, how: Left) {
    if (how == Left.OPEN) {
      PauseService.openedAt[asked.app] = System.currentTimeMillis()
      return take()
    }
    PauseService.openedAt.remove(asked.app)
    if (how == Left.HOME) context.startActivity(PauseActivity.homeScreen())
    // It lies there until the other page is in front (PauseService), so that the app doesn't show in between.
    // A phone that holds our page back can hold this back too, without a word: then they are told how to go there
    main.postDelayed({
      Thread {
        val still = PhoneUse.inFront(context, System.currentTimeMillis()) == asked.app
        main.post { if (here == asked.app) if (still) page?.stay(how) else take() }
      }.start()
    }, LEAVE_MS)
  }

  private fun take() {
    main.removeCallbacksAndMessages(null)
    page?.stop()
    view?.let {
      try {
        windows(it.context).removeView(it)
      } catch (_: Exception) {
        // Gone already
      }
    }
    view = null
    page = null
    here = null
  }

  private fun windows(context: Context) = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  private const val LEAVE_MS = 1_500L
}
