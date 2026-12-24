package com.muhasabah.reminders

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * After an answer, gives the app's own code a few seconds to send it, without
 * opening the app (src/features/reminders/background.ts). Only a head start:
 * the answer is already on disk, and is sent the next time the app runs if
 * Android doesn't allow this now.
 */
class ReminderTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig = HeadlessJsTaskConfig(TASK, Arguments.createMap(), TIMEOUT_MS, true)

  internal companion object {
    const val TASK = "MuhasabahReminders"
    private const val TIMEOUT_MS = 40_000L

    fun start(context: Context) {
      try {
        context.startService(Intent(context, ReminderTaskService::class.java))
      } catch (_: IllegalStateException) {
        // Not allowed to start in the background just now
      }
    }
  }
}
