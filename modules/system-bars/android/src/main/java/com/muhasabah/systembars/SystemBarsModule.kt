package com.muhasabah.systembars

import android.graphics.Rect
import android.os.Build
import android.view.View
import android.view.WindowInsetsController
import android.view.inspector.WindowInspector
import androidx.core.view.WindowCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Light or dark icons on the clock's strip and on the phone's own buttons at the foot, in every
 * window the app has open: a form is a window of its own. And views whose sideways swipes are
 * their own, also where the phone's back swipe begins.
 */
class SystemBarsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SystemBars")

    AsyncFunction("setDark") { dark: Boolean ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        val windows: List<View> = WindowInspector.getGlobalWindowViews()
        windows.forEach { it.windowInsetsController?.setSystemBarsAppearance(if (dark) 0 else both, both) }
      } else {
        // Android 10 and older: the app's main window, as React Native itself does
        val window = appContext.currentActivity?.window
        if (window != null) {
          WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
          }
        }
      }
      return@AsyncFunction
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("keepEdgeSwipes") { tag: Int ->
      // There is no back swipe before Android 10
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appContext.findView<View>(tag)?.let { view ->
          // The page's margin beside the view too: a thumb that comes in from the glass begins there
          val beside = (24 * view.resources.displayMetrics.density).toInt()
          view.systemGestureExclusionRects = listOf(Rect(-beside, 0, view.width + beside, view.height))
          view.addOnLayoutChangeListener { v, left, top, right, bottom, _, _, _, _ ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) v.systemGestureExclusionRects = listOf(Rect(-beside, 0, right - left + beside, bottom - top))
          }
        }
      }
      return@AsyncFunction
    }.runOnQueue(Queues.MAIN)
  }
}
