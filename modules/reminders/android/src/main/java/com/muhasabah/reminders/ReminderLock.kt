package com.muhasabah.reminders

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Locks what the reminders keep, with a key that the phone made and never
 * gives out, not even to the app. The phone uses it once it was unlocked
 * after a start, screen on or off, and that is also when it first gives the
 * app its storage. So a reminder that could come before still comes.
 */
internal object ReminderLock {
  private const val STORE = "AndroidKeyStore"
  /** The second is made when the phone can't use the first. No key is ever deleted: something locked with it may still be waiting to be read. */
  private val KEYS = listOf("muhasabah.reminders", "muhasabah.reminders.2")
  private const val WAY = "AES/GCM/NoPadding"
  private const val NONCE = 12

  /** Null when the phone can't. Its key store fails now and then, so each key is asked twice. The number of the key goes in front. */
  @Synchronized
  fun lock(name: String, text: String): String? {
    for ((n, alias) in KEYS.withIndex()) {
      val box = trying { seal(alias, name, text) } ?: trying { seal(alias, name, text) }
      if (box != null) return "$n.$box"
    }
    return null
  }

  /** Null for what this phone's keys didn't lock, and when they can't be used just now. */
  @Synchronized
  fun open(name: String, locked: String): String? {
    val alias = locked.substringBefore('.').toIntOrNull()?.let { KEYS.getOrNull(it) } ?: return null
    val box = locked.substringAfter('.')
    return trying { unseal(alias, name, box) } ?: trying { unseal(alias, name, box) }
  }

  private fun seal(alias: String, name: String, text: String): String {
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.ENCRYPT_MODE, key(alias) ?: made(alias)) }
    cipher.updateAAD(name.toByteArray())
    return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
  }

  private fun unseal(alias: String, name: String, locked: String): String {
    val bytes = Base64.decode(locked, Base64.NO_WRAP)
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.DECRYPT_MODE, key(alias), GCMParameterSpec(128, bytes, 0, NONCE)) }
    cipher.updateAAD(name.toByteArray())
    return String(cipher.doFinal(bytes, NONCE, bytes.size - NONCE))
  }

  private fun key(alias: String): SecretKey? = KeyStore.getInstance(STORE).apply { load(null) }.getKey(alias, null) as SecretKey?

  private fun made(alias: String): SecretKey =
    KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
      init(
        KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .build()
      )
      generateKey()
    }

  private fun <T> trying(work: () -> T): T? = try {
    work()
  } catch (_: Exception) {
    null
  }
}
