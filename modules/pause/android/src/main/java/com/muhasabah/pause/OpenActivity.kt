package com.muhasabah.pause

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * Opens Muhasabah's own page for this, from the standing notification or from a limit. Draws nothing.
 * An address alone isn't enough: when the phone had stopped Muhasabah but still kept it among the
 * recent apps, Android starts it as it was and the address gets lost on the way (seen on Android 15 to 17).
 */
class OpenActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    PauseService.opened = true
    startActivity(Intent(Intent.ACTION_VIEW, intent.data).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    finish()
  }

  internal companion object {
    fun at(context: Context, page: String): Intent = Intent(context, OpenActivity::class.java).setData(Uri.parse(page)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  }
}
