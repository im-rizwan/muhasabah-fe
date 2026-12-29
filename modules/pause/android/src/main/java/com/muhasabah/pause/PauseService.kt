package com.muhasabah.pause

import android.app.AlarmManager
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
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Notices when an app that someone chose comes to the front, and opens the
 * page before it. It asks Android's own diary "which app is in front?" a
 * little more than once a second, only while the screen is on. Whatever goes
 * wrong here, the app they wanted opens as usual.
 */
class PauseService : Service() {
  private lateinit var worker: HandlerThread
  private lateinit var hand: Handler
  private var front: String? = null
  private var lastMove = 0L
  private var looking = false
  /** For the app in front, when it has a limit: when its time is next looked at. */
  private var nextTime = 0L
  private var warned: String? = null
  /** This phone didn't let our page come to the front: from then on it is laid over the app at once. */
  private var refused = false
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
        trouble = "look ${e.javaClass.simpleName}"
      }
      if (looking) hand.postDelayed(this, LOOK_MS)
    }
  }

  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action == Intent.ACTION_SCREEN_OFF) {
        stopLooking()
        PauseCover.hide()
      } else startLooking()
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
      // Android doesn't let it begin again from the background, unless the person allowed that
      Log.w(TAG, "couldn't stay: ${e.javaClass.simpleName}")
      trouble = "stay ${e.javaClass.simpleName}"
      stopSelf()
      return START_NOT_STICKY
    }
    if (!ready(this)) {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    if (trouble.startsWith("stay")) trouble = ""
    if ((getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive) startLooking()
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    lastLook = 0
    stopLooking()
    PauseCover.hide()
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
    // Either switch was taken back in the phone's settings, or all was turned off
    if (!ready(this)) {
      PauseStore.setAlive(this, 0)
      return stopSelf()
    }
    val now = System.currentTimeMillis()
    val before = lastLook
    // The first look, or someone set the clock back: then nothing noted by the old one can be compared with
    if (before == 0L || now < before - AHEAD_MS) begin(now) else if (now - before > ASLEEP_MS) noteMissed(this, before, now, stopped = false)
    lastLook = now
    if (now - PauseStore.alive(this) > PauseRules.MINUTE) PauseStore.setAlive(this, now)
    // The diary is written a moment late, so each look goes back over the last few seconds; and over all of a sleep that the phone put us to
    val from = if (before in 1 until now) minOf(now, before) - BACK_MS else now - BACK_MS
    val latest = PhoneUse.moves(this, from, now + AHEAD_MS).lastOrNull { it.toFront && it.app != null }
    val moved = latest != null && latest.at > lastMove
    if (moved) {
      lastMove = latest!!.at
      saw = latest.app to latest.at
    }
    val app = if (moved) latest!!.app!! else front ?: return
    val cover = PauseCover.here
    if (cover != null) {
      front = app
      // The home screen, or another app: the page that lies over this one has done its work
      if (app != cover) PauseCover.hide() else return
    }
    val opened = openedAt[app] ?: 0
    // The same app again counts as arriving too, once it was left alone for a while: the screen was off in between
    val arrived = moved && (app != front || now - opened > STILL_MS)
    front = app
    if (!arrived) {
      // Still in it by their own choice: the time to come back without a question starts when they leave
      if (opened > 0 && now - opened <= STILL_MS) openedAt[app] = now
      if (now >= nextTime) watch(app, now)
      return
    }
    val rules = rulesFor(this, app)
    nextTime = if (rules == null || rules.limit == 0L) Long.MAX_VALUE else now
    if (rules == null) return
    PauseStore.setAlive(this, now)
    // Noticed long after it was opened: they are in the middle of something. Its limit holds
    val late = now - latest!!.at > LATE_MS
    val used = if (rules.limit > 0) used(app, now) else 0
    val answer = PauseRules.answer(now, rules, opened, used, inCall())
    note(app, if (late && answer == PauseRules.Answer.PAUSE) "late" else if (refused && answer == PauseRules.Answer.PAUSE) "refused" else answer.name.lowercase())
    when (answer) {
      PauseRules.Answer.LET -> openedAt[app] = now
      PauseRules.Answer.PAUSE -> if (late) openedAt[app] = now else ask(Asked(app))
      PauseRules.Answer.LIMIT -> ask(Asked(app, isLimit = true))
    }
  }

  /** Our page comes to the front. Where the phone doesn't let it, it is laid over the app instead. */
  private fun ask(asked: Asked) {
    openedAt.remove(asked.app)
    if (refused) return PauseCover.show(this, asked)
    try {
      startActivity(PauseActivity.before(this, asked))
    } catch (e: Exception) {
      Log.w(TAG, "couldn't come: ${e.javaClass.simpleName}")
    }
    hand.postDelayed({
      if (!looking || front != asked.app || PauseActivity.here == asked.app) return@postDelayed
      // They went on by themselves meanwhile, or are elsewhere
      if ((openedAt[asked.app] ?: 0) > 0 || PhoneUse.inFront(this, System.currentTimeMillis()) != asked.app) return@postDelayed
      note(asked.app, "refused")
      refused = true
      PauseCover.show(this, asked)
    }, COMES_MS)
  }

  /**
   * Which app has been in front since before this began (after a restart, say). They are in it by
   * their own choice, so no pause comes into the middle of it, but its limit holds.
   */
  private fun begin(now: Long) {
    val since = PauseStore.alive(this)
    if (since in 1 until now) noteMissed(this, since, now, stopped = true)
    PauseStore.setAlive(this, now)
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

  /** Someone is in an app that has a limit: a word shortly before it, and the page once it is reached. */
  private fun watch(app: String, now: Long) {
    val rules = rulesFor(this, app)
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
      note(app, "limit")
      ask(Asked(app, isLimit = true))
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
   * that lets the page come first: Android hides a small message of an app without notifications.
   */
  private fun say(app: String, minutes: Int) {
    val plan = PauseStore.plan(this) ?: return
    val words = plan.optJSONObject("words")?.optJSONObject("limit") ?: return
    val name = plan.optJSONObject("apps")?.optString(app).orEmpty()
    val line = words.optString(if (minutes == 1) "soonOne" else "soon").replace("{m}", "$minutes").replace("{app}", name)
    Handler(mainLooper).post { Word.show(applicationContext, line, plan) }
  }

  /** An assistant that listens isn't a call. */
  private fun inCall(): Boolean = (getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode in listOf(AudioManager.MODE_RINGTONE, AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION)

  private fun notification(plan: JSONObject?): android.app.Notification {
    val words = plan?.optJSONObject("notification") ?: JSONObject()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, words.optString("channel", "Screen time"), NotificationManager.IMPORTANCE_LOW).apply {
          description = words.optString("about")
          setShowBadge(false)
        }
      )
    }
    val open = OpenActivity.at(this, words.optString("page", SETTINGS_PAGE))
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_pause)
      .setColor(0xFF2C5D5B.toInt())
      .setContentTitle(words.optString("title", "Screen time is on"))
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
    /** Between two looks: longer than this, and the phone had put us to sleep. */
    private const val ASLEEP_MS = 6_000L
    /** An opening that is noticed later than this isn't asked about any more. */
    private const val LATE_MS = 15_000L
    /** How long our page may take to come to the front. */
    private const val COMES_MS = 1_000L
    /** After the phone starts, it takes a while until we may run. */
    private const val STARTING_MS = 3 * PauseRules.MINUTE
    private const val DAY_MS = 24 * 60 * PauseRules.MINUTE
    private const val AGAIN_MS = 15 * PauseRules.MINUTE
    const val KEEP = "com.muhasabah.pause.KEEP"
    private const val NOTED = 8

    @Volatile var running = false
      private set

    /** App → when they were last in it by their own choice. In memory only: it is nobody's record. */
    val openedAt: MutableMap<String, Long> = java.util.concurrent.ConcurrentHashMap()

    /** They pressed "Change or turn off this limit" for this app: the app's page asks once, and opens it. In memory only. */
    @Volatile var wanted: String? = null

    /** The notification or a limit's page asked for the page of this in the app. */
    @Volatile var opened = false

    /** When it last looked. */
    @Volatile var lastLook = 0L
      private set

    /** The last app that it saw come to the front, whichever it was. In memory only. */
    @Volatile var saw: Pair<String?, Long> = null to 0L
      private set

    /** The last thing that went wrong, for the page that says whether it works. */
    @Volatile var trouble = ""
      private set

    /** The last few openings of apps they chose, and what we did. In memory only, too: it is there to find out what is wrong. */
    private val noted = ArrayDeque<JSONObject>()
    fun note(app: String, did: String) = synchronized(noted) {
      noted.addLast(JSONObject().put("at", System.currentTimeMillis()).put("app", app).put("did", did))
      while (noted.size > NOTED) noted.removeFirst()
    }
    fun noted(): JSONArray = synchronized(noted) { JSONArray(noted.toList()) }
    fun forget() {
      openedAt.clear()
      saw = null to 0L
      wanted = null
      opened = false
      synchronized(noted) { noted.clear() }
    }

    fun ready(context: Context): Boolean {
      val plan = PauseStore.plan(context) ?: return false
      return plan.optBoolean("on") && (plan.optJSONObject("apps")?.length() ?: 0) > 0 && PhoneUse.allowed(context) && Settings.canDrawOverlays(context)
    }

    private fun rulesFor(context: Context, app: String): Rules? {
      val plan = PauseStore.plan(context) ?: return null
      if (plan.optJSONObject("apps")?.has(app) != true) return null
      val limit = plan.optJSONObject("limits")?.optLong(app) ?: 0
      return Rules(plan.optLong("again"), limit, if (limit > 0) PauseStore.openUntil(context, app) else 0)
    }

    /** Whether one of their apps was opened while we slept or were stopped, and nobody asked. Then the page says so. */
    private fun noteMissed(context: Context, since: Long, now: Long, stopped: Boolean) {
      val from = maxOf(since, now - DAY_MS)
      val started = now - SystemClock.elapsedRealtime()
      val missed = PauseRules.missed(PhoneUse.moves(context, from, now), from, now - BACK_MS / 2) { move ->
        val rules = rulesFor(context, move.app!!)
        val last = openedAt[move.app] ?: 0
        when {
          rules == null || move.at in started..(started + STARTING_MS) -> false
          rules.limit > 0 -> PauseRules.over(move.at, rules, PauseStore.seen(context, move.app))
          else -> last == 0L || move.at - last > rules.again
        }
      } ?: return
      PauseStore.setMissed(context, missed.app!!, missed.at, stopped)
    }

    /** Before a new plan: what the old one should have noticed. */
    fun catchUp(context: Context) {
      if (running || !ready(context)) return
      val since = PauseStore.alive(context)
      if (since > 0) noteMissed(context, since, System.currentTimeMillis(), stopped = true)
    }

    /** A new plan. An app that they only now told to ask is asked about at its next opening, however lately they were in it. */
    fun takeUp(context: Context, plan: JSONObject) {
      PauseRules.asksAnew(minutesOf(PauseStore.plan(context)), minutesOf(plan)).forEach { openedAt.remove(it) }
      PauseStore.setPlan(context, plan)
    }

    /** App → its limit, 0 for one that asks first. Empty while all is off. */
    private fun minutesOf(plan: JSONObject?): Map<String, Long> {
      val apps = plan?.takeIf { it.optBoolean("on") }?.optJSONObject("apps") ?: return emptyMap()
      return apps.keys().asSequence().associateWith { plan.optJSONObject("limits")?.optLong(it) ?: 0 }
    }

    /** Starts it, tells it of a new plan, or lets it end. */
    fun renew(context: Context) {
      val intent = Intent(context, PauseService::class.java)
      val on = ready(context)
      keep(context, on)
      try {
        if (on) ContextCompat.startForegroundService(context, intent)
        else {
          PauseStore.setAlive(context, 0)
          context.stopService(intent)
        }
      } catch (e: Exception) {
        Log.w(TAG, "couldn't start: ${e.javaClass.simpleName}")
        trouble = "start ${e.javaClass.simpleName}"
      }
    }

    /** Now and then, while the phone is awake, a look whether it still runs: some phones stop it, and don't start it again. */
    private fun keep(context: Context, on: Boolean) {
      val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val again = PendingIntent.getBroadcast(context, 0, Intent(context, PauseReceiver::class.java).setAction(KEEP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      if (on) alarms.setInexactRepeating(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + AGAIN_MS, AGAIN_MS, again) else alarms.cancel(again)
    }
  }
}

/** After the phone starts, after the app is updated, and now and then to see whether it still runs. */
class PauseReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != PauseService.KEEP || !PauseService.running) PauseService.renew(context)
  }
}
