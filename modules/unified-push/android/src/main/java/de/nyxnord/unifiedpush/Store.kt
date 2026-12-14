package de.nyxnord.unifiedpush

import android.content.Context

/** What the app knows about its UnifiedPush registration, kept across restarts. */
internal object Store {
  private const val PREFS = "schildi-unifiedpush"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun saveEndpoint(context: Context, url: String, p256dh: String?, auth: String?) {
    prefs(context).edit()
      .putString("url", url)
      .putString("p256dh", p256dh)
      .putString("auth", auth)
      .remove("failed")
      .apply()
  }

  fun fail(context: Context, reason: String) {
    prefs(context).edit().putString("failed", reason).apply()
  }

  fun clear(context: Context) {
    prefs(context).edit().remove("url").remove("p256dh").remove("auth").remove("failed").apply()
  }

  fun setScheme(context: Context, scheme: String) {
    prefs(context).edit().putString("scheme", scheme).apply()
  }

  fun scheme(context: Context): String = prefs(context).getString("scheme", null) ?: "schildi"

  fun read(context: Context): Map<String, String?> {
    val p = prefs(context)
    return mapOf(
      "url" to p.getString("url", null),
      "p256dh" to p.getString("p256dh", null),
      "auth" to p.getString("auth", null),
      "failed" to p.getString("failed", null),
    )
  }
}
