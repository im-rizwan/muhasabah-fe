package com.muhasabah.pause

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** What the app can ask of screen time (modules/pause/index.ts). */
class PauseModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MuhasabahPause")

    AsyncFunction("setPlan") { plan: String ->
      PauseService.catchUp(context)
      PauseService.takeUp(context, JSONObject(plan))
      PauseService.renew(context)
    }
    AsyncFunction("clear") {
      PauseStore.clear(context)
      PauseService.forget()
      PauseService.renew(context)
    }
    AsyncFunction("status") {
      mapOf(
        "use" to PhoneUse.allowed(context),
        "over" to Settings.canDrawOverlays(context),
        "running" to PauseService.running,
        // Android's own list of apps that may work in the background, and whether the person took that away
        "background" to (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName),
        "restricted" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isBackgroundRestricted),
        "maker" to Build.MANUFACTURER.lowercase(),
        "missed" to PauseStore.missed(context)?.toString(),
        "shown" to PauseStore.shown(context).toDouble(),
        "looked" to PauseService.lastLook.toDouble(),
        "saw" to PauseService.saw.first,
        "sawAt" to PauseService.saw.second.toDouble(),
        "noted" to PauseService.noted().toString(),
        "trouble" to PauseService.trouble,
        "turnedBack" to PauseStore.turnedBack(context).toString(),
        "prayed" to PauseStore.prayed(context).toList()
      )
    }

    // Whether the page for this was asked for from outside, and with which app's choice open
    AsyncFunction("opened") { PauseService.opened }
    AsyncFunction("wanted") {
      PauseService.opened = false
      PauseService.wanted.also { PauseService.wanted = null }
    }

    // Empty until the person has switched it on
    AsyncFunction("use") { days: Int -> if (PhoneUse.allowed(context)) PhoneUse.days(context, days) else "[]" }
    AsyncFunction("apps") { PhoneUse.list(context) }
    AsyncFunction("icons") { ids: List<String> -> PhoneUse.icons(context, ids) }

    AsyncFunction("preview") { app: String, atPrayer: Boolean -> appContext.currentActivity?.let { it.startActivity(PauseActivity.preview(it, app, atPrayer)) } }

    // The phone's own pages: at this app where the phone can go there, or the list of all apps
    AsyncFunction("openUseSettings") { open(Settings.ACTION_USAGE_ACCESS_SETTINGS) }
    AsyncFunction("openOverSettings") { open(Settings.ACTION_MANAGE_OVERLAY_PERMISSION) }
    // Android's own question, "Let the app always run in the background?"
    AsyncFunction("openBackgroundSettings") { open(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS) }
    AsyncFunction("openAppPage") { open(Settings.ACTION_APPLICATION_DETAILS_SETTINGS) }
  }

  /** On top of our own page where there is one, so that Back always comes back to it and not to a page of the settings from earlier. */
  private fun open(page: String) {
    val from = appContext.currentActivity
    val flags = if (from == null) Intent.FLAG_ACTIVITY_NEW_TASK else 0
    try {
      (from ?: context).startActivity(Intent(page, Uri.fromParts("package", context.packageName, null)).addFlags(flags))
    } catch (_: Exception) {
      (from ?: context).startActivity(Intent(page).addFlags(flags))
    }
  }
}
