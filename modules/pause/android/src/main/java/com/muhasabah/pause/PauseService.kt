package com.muhasabah.pause

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * Notices when an app that someone chose comes to the front, and opens the
 * pause before it. It asks Android's own diary "which app is in front?" a
 * little more than once a second, only while the screen is on. Whatever goes
 * wrong here, the app they wanted opens as usual.
 */
class PauseService : Service() {
  private lateinit var worker: HandlerThread
  private lateinit var hand: Handler
  private var front: String? = null
  private var lastMove = 0L
  private var looking = false

  private val look = object : Runnable {
    override fun run() {
      if (!looking) return
      try {
        check()
      } catch (e: Exception) {
        Log.w(TAG, "couldn't look: ${e.javaClass.simpleName}")
      }
      if (looking) hand.postDelayed(this, LOOK_MS)
    }
  }

  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action == Intent.ACTION_SCREEN_OFF) stopLooking() else startLooking()
    }
  }

  override fun onCreate() {
    super.onCreate()
    worker = HandlerThread(TAG).apply { start() }
    hand = Handler(worker.looper)
    ContextCompat.registerReceiver(this, screen, IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_SCREEN_ON) }, ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val plan = PauseStore.plan(this)
    // Android asks for the notification of every start, also of one that ends at once
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    try {
      ServiceCompat.startForeground(this, NOTIFICATION, notification(plan), type)
    } catch (e: Exception) {
      Log.w(TAG, "couldn't stay: ${e.javaClass.simpleName}")
      stopSelf()
      return START_NOT_STICKY
    }
    if (!ready(this)) {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    if ((getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive) startLooking()
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    stopLooking()
    unregisterReceiver(screen)
    worker.quitSafely()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun startLooking() {
    if (looking) return
    looking = true
    hand.removeCallbacks(look)
    hand.post(look)
  }

  private fun stopLooking() {
    looking = false
    hand.removeCallbacks(look)
  }

  private fun check() {
    // Either switch was taken back in the phone's settings
    if (!ready(this)) return stopSelf()
    val now = System.currentTimeMillis()
    // The diary is written a moment late, so each look goes back over the last few seconds
    val latest = PhoneUse.moves(this, now - BACK_MS, now + AHEAD_MS).lastOrNull { it.toFront && it.app != null }
    val moved = latest != null && latest.at > lastMove
    if (moved) lastMove = latest!!.at
    val app = if (moved) latest!!.app!! else front ?: return
    val opened = openedAt[app] ?: 0
    // The same app again counts as arriving too, once it was left alone for a while: the screen was off in between
    val arrived = moved && (app != front || now - opened > STILL_MS)
    front = app
    if (!arrived) {
      // Still in it by their own choice: the time to come back without a pause starts when they leave
      if (opened > 0 && now - opened <= STILL_MS) openedAt[app] = now
      return
    }
    val plan = PauseStore.plan(this) ?: return
    if (plan.optJSONObject("apps")?.has(app) != true) return
    val rules = Rules(plan.optLong("again"), plan.optLong("after"))
    val used = if (rules.after > 0) PhoneUse.today(this, app) else 0
    when (PauseRules.answer(now, rules, PauseStore.restUntil(this), opened, used, inCall())) {
      PauseRules.Answer.LET -> openedAt[app] = now
      PauseRules.Answer.PAUSE -> {
        openedAt.remove(app)
        startActivity(PauseActivity.before(this, app))
      }
    }
  }

  private fun inCall(): Boolean = when ((getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode) {
    AudioManager.MODE_NORMAL -> false
    else -> true
  }

  private fun notification(plan: JSONObject?): android.app.Notification {
    val words = plan?.optJSONObject("notification") ?: JSONObject()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, words.optString("channel", "Pause before apps"), NotificationManager.IMPORTANCE_LOW).apply {
          description = words.optString("about")
          setShowBadge(false)
        }
      )
    }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(SETTINGS_PAGE)).setPackage(packageName)
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_pause)
      .setColor(0xFF2C5D5B.toInt())
      .setContentTitle(words.optString("title", "Pause before apps is on"))
      .setContentText(words.optString("body"))
      .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setOngoing(true)
      .setSilent(true)
      .build()
  }

  internal companion object {
    private const val TAG = "pause"
    private const val CHANNEL = "pause"
    private const val NOTIFICATION = 7310
    private const val SETTINGS_PAGE = "muhasabah:///settings/pause"
    private const val LOOK_MS = 700L
    private const val BACK_MS = 6_000L
    private const val AHEAD_MS = 1_000L
    /** Longer than two looks: someone who left and came back isn't "still in it". */
    private const val STILL_MS = 5_000L

    @Volatile var running = false
      private set

    /** App → when they were last in it by their own choice. In memory only: it is nobody's record. */
    val openedAt: MutableMap<String, Long> = java.util.concurrent.ConcurrentHashMap()

    fun ready(context: Context): Boolean {
      val plan = PauseStore.plan(context) ?: return false
      return plan.optBoolean("on") && (plan.optJSONObject("apps")?.length() ?: 0) > 0 && PhoneUse.allowed(context) && Settings.canDrawOverlays(context)
    }

    /** Starts it, tells it of a new plan, or lets it end. */
    fun renew(context: Context) {
      val intent = Intent(context, PauseService::class.java)
      try {
        if (ready(context)) ContextCompat.startForegroundService(context, intent) else context.stopService(intent)
      } catch (e: Exception) {
        Log.w(TAG, "couldn't start: ${e.javaClass.simpleName}")
      }
    }
  }
}

/** After the phone starts, or the app is updated. */
class PauseReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = PauseService.renew(context)
}
