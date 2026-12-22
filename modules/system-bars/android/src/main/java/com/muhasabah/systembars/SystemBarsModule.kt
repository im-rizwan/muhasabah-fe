package com.muhasabah.systembars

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
 * window the app has open: a form is a window of its own.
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
  }
}
