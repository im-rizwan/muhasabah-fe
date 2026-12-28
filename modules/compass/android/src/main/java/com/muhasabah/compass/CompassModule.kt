package com.muhasabah.compass

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.sqrt

/**
 * The compass, for the Qibla. Android gives it to any app without asking for a permission. Beside the direction it says
 * how far the direction can be trusted, from the magnetic sensor itself: its own grade, and how strong the field is
 * beside what the earth's should be there (a magnet in a phone's case, or a car, changes that).
 */
class CompassModule : Module(), SensorEventListener {
  private val rotation = FloatArray(9)
  private var sensors: SensorManager? = null
  private var declination = 0f
  private var earthField = 0f
  private var grade = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
  private var strength = 0f
  private var lastHeading = Float.NaN
  private var lastSent = 0L

  override fun definition() = ModuleDefinition {
    Name("Compass")
    Events("onHeading")

    // Whether this phone has a compass, and if so starts it for that place on earth
    Function("start") { latitude: Double, longitude: Double ->
      stop()
      val manager = appContext.reactContext?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      val magnetic = manager?.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
      val turned = manager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        ?: manager?.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR)
      if (manager == null || magnetic == null || turned == null) return@Function false
      val field = GeomagneticField(latitude.toFloat(), longitude.toFloat(), 0f, System.currentTimeMillis())
      declination = field.declination
      earthField = field.fieldStrength / 1000f
      sensors = manager
      return@Function manager.registerListener(this@CompassModule, magnetic, SensorManager.SENSOR_DELAY_UI) &&
        manager.registerListener(this@CompassModule, turned, SensorManager.SENSOR_DELAY_GAME)
    }

    Function("stop") { stop() }

    OnDestroy { stop() }
  }

  private fun stop() {
    sensors?.unregisterListener(this)
    sensors = null
    grade = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
    strength = 0f
    lastHeading = Float.NaN
    lastSent = 0L
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) grade = accuracy
  }

  override fun onSensorChanged(event: SensorEvent) {
    val v = event.values
    if (event.sensor.type == Sensor.TYPE_MAGNETIC_FIELD) {
      strength = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
      return
    }
    // Some phones give more values than older Androids take
    SensorManager.getRotationMatrixFromVector(rotation, if (v.size > 4) v.copyOf(4) else v)
    // Where the top of the phone points when it lies flat and where its back points when it stands: together
    // they give the same direction however it is held in between
    val east = rotation[1] - rotation[2]
    val north = rotation[4] - rotation[5]
    if (hypot(east, north) < MIN_LEVEL) return
    val heading = (Math.toDegrees(atan2(east, north).toDouble()).toFloat() + declination + 720f) % 360f

    val now = SystemClock.elapsedRealtime()
    val turnedBy = abs((heading - lastHeading + 540f) % 360f - 180f)
    // Often enough to turn smoothly, and now and then when nothing moves, so a change in the field is noticed
    if (now - lastSent < MIN_MS || (turnedBy < MIN_DEGREES && now - lastSent < STILL_MS)) return
    lastHeading = heading
    lastSent = now
    sendEvent(
      "onHeading",
      mapOf("heading" to heading.toDouble(), "grade" to grade, "field" to strength.toDouble(), "earthField" to earthField.toDouble())
    )
  }

  companion object {
    private const val MIN_MS = 33L
    private const val STILL_MS = 500L
    private const val MIN_DEGREES = 0.5f
    private const val MIN_LEVEL = 0.2f
  }
}
