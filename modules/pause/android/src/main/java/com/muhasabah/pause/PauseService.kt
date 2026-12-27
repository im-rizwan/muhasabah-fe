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
  private var lastLook = 0L
  private var looking = false
  /** For the app in front, when it has a limit: when its time is next looked at. */
  private var nextTime = 0L
  private var warned: String? = null
  /** What was already seen of today when this began, app by app. */
  private val before = HashMap<String, Long>()
  private var began = 0L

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
    began = System.currentTimeMillis()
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
    // The first look, or someone set the clock back: then nothing noted by the old one can be compared with
    if (lastLook == 0L || now < lastLook - AHEAD_MS) begin(now)
    lastLook = now
    // The diary is written a moment late, so each look goes back over the last few seconds
    val latest = PhoneUse.moves(this, now - BACK_MS, now + AHEAD_MS).lastOrNull { it.toFront && it.app != null }
    val moved = latest != null && latest.at > lastMove
    if (moved) lastMove = latest!!.at
    val app = if (moved) latest!!.app!! else front ?: return
    tellWhenDue(app, now)
    val opened = openedAt[app] ?: 0
    // The same app again counts as arriving too, once it was left alone for a while: the screen was off in between
    val arrived = moved && (app != front || now - opened > STILL_MS)
    front = app
    if (!arrived) {
      // Still in it by their own choice: the time to come back without a pause starts when they leave
      if (opened > 0 && now - opened <= STILL_MS) openedAt[app] = now
      if (now >= nextTime) watch(app, now)
      return
    }
    val rules = rulesFor(app)
    nextTime = if (rules == null || rules.limit == 0L) Long.MAX_VALUE else now
    if (rules == null) return
    val used = if (rules.after > 0 || rules.limit > 0) used(app, now) else 0
    when (PauseRules.answer(now, rules, PauseStore.restUntil(this), opened, used, inCall(), PauseStore.isTime(this, now))) {
      PauseRules.Answer.LET -> openedAt[app] = now
      PauseRules.Answer.PAUSE -> {
        openedAt.remove(app)
        tells.remove(app)
        startActivity(PauseActivity.before(this, app))
      }
      PauseRules.Answer.LIMIT -> {
        openedAt.remove(app)
        startActivity(PauseActivity.limit(this, app, inTheMiddle = false))
      }
    }
  }

  /** The time they asked to be told of. Said once, while they are in the app; a new pause before it forgets it. */
  private fun tellWhenDue(app: String, now: Long) {
    val tell = tells[app] ?: return
    if (now < tell.at || inCall()) return
    tells.remove(app)
    val plan = PauseStore.plan(this) ?: return
    val minutes = PauseRules.minutesSince(tell.openedAt, now)
    val line = tell.line.replace("{m}", "$minutes")
    Handler(mainLooper).post { Word.show(applicationContext, line, plan) }
  }

  /**
   * Which app has been in front since before this began (after a restart, say). They are in it by
   * their own choice, so no pause comes into the middle of it, but its limit holds.
   */
  private fun begin(now: Long) {
    lastMove = 0
    front = null
    openedAt.clear()
    if (began > now) {
      began = now
      before.clear()
    }
    val there = PauseRules.inFront(PhoneUse.moves(this, now - LONG_MS, now)) ?: return
    // Only just opened: that's an opening like any other
    if (there.at > now - BACK_MS) return
    lastMove = there.at
    front = there.app
    openedAt[there.app!!] = now
    nextTime = now
  }

  private fun rulesFor(app: String): Rules? {
    val plan = PauseStore.plan(this) ?: return null
    if (plan.optJSONObject("apps")?.has(app) != true) return null
    val limit = plan.optJSONObject("limits")?.optLong(app) ?: 0
    val quiet = plan.optJSONArray("noPause")?.let { a -> (0 until a.length()).any { a.optString(it) == app } } ?: false
    return Rules(plan.optLong("again"), plan.optLong("after"), limit, if (limit > 0) PauseStore.openUntil(this, app) else 0, pauses = !quiet)
  }

  /** Someone is in an app that has a limit: a word shortly before it, and the page once it is reached. */
  private fun watch(app: String, now: Long) {
    val rules = rulesFor(app)
    if (rules == null || rules.limit == 0L) {
      nextTime = Long.MAX_VALUE
      return
    }
    val used = used(app, now)
    val today = "$app ${PauseStore.day(now)}"
    if (PauseRules.over(now, rules, used)) {
      // A call goes on, and they are asked once it is over
      nextTime = now + LOOK_MS * 3
      if (inCall()) return
      openedAt.remove(app)
      startActivity(PauseActivity.limit(this, app, inTheMiddle = true))
      return
    }
    val left = rules.limit - used
    if (left in 1..PauseRules.WARN_MS && warned != today && rules.limit > PauseRules.WARN_MS * 2) {
      warned = today
      say(app, Math.round(left / 60_000.0).toInt().coerceAtLeast(1))
    }
    nextTime = now + if (rules.openUntil > now) minOf(rules.openUntil - now, PauseRules.MINUTE) else PauseRules.nextLook(used, rules)
  }

  private fun used(app: String, now: Long): Long {
    if (PauseStore.startOfDay() > began) {
      // A new day since: nothing of it was lost to a restart
      began = PauseStore.startOfDay()
      before.clear()
    }
    val seen = before.getOrPut(app) { if (began == PauseStore.startOfDay()) 0 else PauseStore.seen(this, app) }
    val since = PauseRules.use(PhoneUse.moves(this, began, now), began, now)[app] ?: 0
    return PauseRules.usedToday(PhoneUse.today(this, app), seen, since).also { PauseStore.setSeen(this, app, it) }
  }

  /**
   * "5 minutes left of Instagram today", for a few seconds, over what they are doing. Drawn by the switch
   * that lets the pause come first: Android hides a small message of an app without notifications.
   */
  private fun say(app: String, minutes: Int) {
    val plan = PauseStore.plan(this) ?: return
    val words = plan.optJSONObject("words")?.optJSONObject("limit") ?: return
    val name = plan.optJSONObject("apps")?.optString(app).orEmpty()
    val line = words.optString(if (minutes == 1) "soonOne" else "soon").replace("{m}", "$minutes").replace("{app}", name)
    Handler(mainLooper).post { Word.show(applicationContext, line, plan) }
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
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(words.optString("page", SETTINGS_PAGE))).setPackage(packageName)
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
    private const val LONG_MS = 12 * 60 * PauseRules.MINUTE
    /** Longer than two looks: someone who left and came back isn't "still in it". */
    private const val STILL_MS = 5_000L

    @Volatile var running = false
      private set

    /** App → when they were last in it by their own choice. In memory only: it is nobody's record. */
    val openedAt: MutableMap<String, Long> = java.util.concurrent.ConcurrentHashMap()

    /** App → when to tell them how long it has been, because they asked. In memory only, too. */
    val tells: MutableMap<String, TellAt> = java.util.concurrent.ConcurrentHashMap()

    fun ready(context: Context): Boolean {
      val plan = PauseStore.plan(context) ?: return false
      if (!PauseRules.inSeason(PauseStore.day(System.currentTimeMillis()), PauseStore.season(context))) return false
      return plan.optBoolean("on") && (plan.optJSONObject("apps")?.length() ?: 0) > 0 && PhoneUse.allowed(context) && Settings.canDrawOverlays(context)
    }

    /** Starts it, tells it of a new plan, or lets it end. */
    fun renew(context: Context) {
      val intent = Intent(context, PauseService::class.java)
      try {
        if (ready(context)) ContextCompat.startForegroundService(context, intent) else context.stopService(intent)
        PauseSeason.plan(context)
      } catch (e: Exception) {
        Log.w(TAG, "couldn't start: ${e.javaClass.simpleName}")
      }
    }
  }
}

/** "5 minutes since you opened Instagram", once `at` has come. */
class TellAt(val openedAt: Long, val at: Long, val line: String)

/** After the phone starts, the app is updated, or a season begins. */
class PauseReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == PauseSeason.BEGINS) PauseSeason.begin(context.applicationContext, goAsync()) else PauseService.renew(context)
  }
}
