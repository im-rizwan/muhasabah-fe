package com.muhasabah.pause

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** What the app can ask of the pause (modules/pause/index.ts). */
class PauseModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MuhasabahPause")

    AsyncFunction("setPlan") { plan: String ->
      PauseStore.setPlan(context, JSONObject(plan))
      PauseService.renew(context)
    }
    AsyncFunction("clear") {
      PauseStore.clear(context)
      PauseService.openedAt.clear()
      PauseService.tells.clear()
      PauseService.renew(context)
    }
    AsyncFunction("status") {
      mapOf(
        "use" to PhoneUse.allowed(context),
        "over" to Settings.canDrawOverlays(context),
        "running" to PauseService.running,
        "restUntil" to PauseStore.restUntil(context).toDouble(),
        "turnedBack" to PauseStore.turnedBack(context).toString(),
        "prayed" to PauseStore.prayed(context).toList()
      )
    }
    AsyncFunction("rest") { until: Double -> PauseStore.rest(context, until.toLong()) }

    // Empty until the person has switched it on
    AsyncFunction("use") { days: Int -> if (PhoneUse.allowed(context)) PhoneUse.days(context, days) else "[]" }
    AsyncFunction("apps") { PhoneUse.list(context) }
    AsyncFunction("icons") { ids: List<String> -> PhoneUse.icons(context, ids) }

    AsyncFunction("preview") { app: String -> appContext.currentActivity?.let { it.startActivity(PauseActivity.preview(it, app)) } }

    // The phone's own pages: at this app where the phone can go there, or the list of all apps
    AsyncFunction("openUseSettings") { open(Settings.ACTION_USAGE_ACCESS_SETTINGS) }
    AsyncFunction("openOverSettings") { open(Settings.ACTION_MANAGE_OVERLAY_PERMISSION) }
    AsyncFunction("openAppPage") { open(Settings.ACTION_APPLICATION_DETAILS_SETTINGS) }
  }

  private fun open(page: String) {
    val here = Intent(page, Uri.fromParts("package", context.packageName, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(here)
    } catch (_: Exception) {
      context.startActivity(Intent(page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
