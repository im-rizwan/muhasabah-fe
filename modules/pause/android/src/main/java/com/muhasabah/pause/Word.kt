package com.muhasabah.pause

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.WindowManager
import android.widget.TextView
import org.json.JSONObject

/** One line at the top of the screen for a few seconds. It can't be pressed, and it takes nothing away from what is under it. */
internal object Word {
  private const val STAYS_MS = 6_000L

  fun show(context: Context, line: String, plan: JSONObject) = try {
    val windows = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    val colors = plan.optJSONObject("colors")?.optJSONObject(if (night) "dark" else "light")
    fun color(name: String, otherwise: Int) = try { Color.parseColor(colors?.optString(name)) } catch (_: Exception) { otherwise }
    fun dp(value: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), context.resources.displayMetrics).toInt()
    val view = TextView(context).apply {
      text = line
      textSize = 15f
      gravity = Gravity.CENTER
      typeface = Faces.of(context, "figtree_600semibold")
      setTextColor(color("onAccent", Color.WHITE))
      setPadding(dp(20), dp(12), dp(20), dp(12))
      maxWidth = context.resources.displayMetrics.widthPixels - dp(48)
      background = GradientDrawable().apply {
        setColor(color("accent", Color.DKGRAY))
        cornerRadius = dp(24).toFloat()
      }
    }
    @Suppress("DEPRECATION")
    val kind = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE
    val place = WindowManager.LayoutParams(
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      kind,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      y = dp(72)
      title = "pause"
    }
    windows.addView(view, place)
    Handler(Looper.getMainLooper()).postDelayed({
      try {
        windows.removeView(view)
      } catch (_: Exception) {
        // Gone already
      }
    }, STAYS_MS)
    Unit
  } catch (e: Exception) {
    Log.w("pause", "couldn't say it: ${e.javaClass.simpleName}")
    Unit
  }
}
