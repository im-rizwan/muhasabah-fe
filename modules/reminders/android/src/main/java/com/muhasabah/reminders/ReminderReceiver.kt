package com.muhasabah.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Everything that wakes the reminders while the app is closed: an alarm, a
 * press on a button, the phone starting, the app being updated, the clock or
 * the time zone changing, or being let come to the minute. Works without starting the app's own code.
 */
class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val item = intent.getStringExtra(ITEM)
    val value = intent.getStringExtra(VALUE)
    val asShown = intent.getStringExtra(AS_SHOWN)
    when (intent.action) {
      ANSWER -> if (item != null && value != null) {
        Reminders.answer(context, item, value, asShown)
        ReminderTaskService.start(context)
      }
      UNDO -> if (item != null && value != null) {
        Reminders.undo(context, item, value, asShown)
        ReminderTaskService.start(context)
      }
      else -> Reminders.run(context, byAlarm = intent.action == DUE)
    }
  }

  internal companion object {
    const val DUE = "com.muhasabah.reminders.DUE"
    const val ANSWER = "com.muhasabah.reminders.ANSWER"
    const val UNDO = "com.muhasabah.reminders.UNDO"
    const val ITEM = "item"
    const val VALUE = "value"
    const val AS_SHOWN = "asShown"
  }
}
