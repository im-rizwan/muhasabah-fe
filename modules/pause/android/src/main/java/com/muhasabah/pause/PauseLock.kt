package com.muhasabah.pause

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Locks what the pause keeps with a key that the phone made and never gives
 * out: which apps someone wants help with is nobody else's business. When the
 * phone can't lock or open it, there is simply no pause.
 */
internal object PauseLock {
  private const val STORE = "AndroidKeyStore"
  private const val ALIAS = "muhasabah.pause"
  private const val WAY = "AES/GCM/NoPadding"
  private const val NONCE = 12

  @Synchronized
  fun lock(name: String, text: String): String? = twice {
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.ENCRYPT_MODE, key() ?: made()) }
    cipher.updateAAD(name.toByteArray())
    Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
  }

  @Synchronized
  fun open(name: String, locked: String): String? = twice {
    val bytes = Base64.decode(locked, Base64.NO_WRAP)
    val cipher = Cipher.getInstance(WAY).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, NONCE)) }
    cipher.updateAAD(name.toByteArray())
    String(cipher.doFinal(bytes, NONCE, bytes.size - NONCE))
  }

  private fun key(): SecretKey? = KeyStore.getInstance(STORE).apply { load(null) }.getKey(ALIAS, null) as SecretKey?

  private fun made(): SecretKey =
    KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).run {
      init(
        KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .build()
      )
      generateKey()
    }

  /** The phone's key store fails now and then, so it is asked twice. */
  private fun <T> twice(work: () -> T): T? {
    repeat(2) {
      try {
        return work()
      } catch (_: Exception) {
        // Asked again, then given up
      }
    }
    return null
  }
}
