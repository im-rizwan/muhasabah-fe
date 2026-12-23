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
  private const val ALIAS = "muhasabah.reminders"
  private const val WAY = "AES/GCM/NoPadding"
  private const val NONCE = 12

  /** Null when the phone can't: its key store fails now and then, so it is asked again, and then for a new key. */
  @Synchronized
  fun lock(name: String, text: String): String? = trying { seal(name, text) } ?: trying { seal(name, text) } ?: run {
    trying { KeyStore.getInstance(STORE).apply { load(null) }.deleteEntry(ALIAS) }
    trying { seal(name, text) }
  }

  /** Null for what this phone's key didn't lock. */
  @Synchronized
  fun open(name: String, locked: String): String? = trying { unseal(name, locked) } ?: trying { unseal(name, locked) }

  private fun seal(name: String, text: String): String {
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.ENCRYPT_MODE, key()) }
    cipher.updateAAD(name.toByteArray())
    return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
  }

  private fun unseal(name: String, locked: String): String {
    val bytes = Base64.decode(locked, Base64.NO_WRAP)
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, NONCE)) }
    cipher.updateAAD(name.toByteArray())
    return String(cipher.doFinal(bytes, NONCE, bytes.size - NONCE))
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(STORE).apply { load(null) }
    (store.getKey(ALIAS, null) as SecretKey?)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
      init(
        KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .build()
      )
      generateKey()
    }
  }

  private fun <T> trying(work: () -> T): T? = try {
    work()
  } catch (_: Exception) {
    null
  }
}
