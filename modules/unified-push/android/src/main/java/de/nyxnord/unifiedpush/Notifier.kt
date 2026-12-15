package de.nyxnord.unifiedpush

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/** Shows a notification the server sent ({ title, body, path, tag }), like the Firebase ones. */
internal object Notifier {
  /** Same channel as the Firebase notifications (CHANNEL_ID in src/push/push.ts) */
  private const val CHANNEL_ID = "chat"

  /** Screens a tapped notification may open (OPENABLE in src/push/push.ts) */
  private val OPENABLE = Regex("""^/(chat|event)/[A-Za-z0-9]+$|^/ersti/(news|tickets)$|^/tutor/(more|tasks)$|^/live$""")

  fun show(context: Context, json: String) {
    val data = try {
      JSONObject(json)
    } catch (_: Exception) {
      return
    }
    val title = data.optString("title").take(200)
    val body = data.optString("body").take(1000)
    if (title.isEmpty() && body.isEmpty()) return
    val path = data.optString("path")
    val tag = data.optString("tag").ifEmpty { path.ifEmpty { title } }

    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return
    ensureChannel(context)

    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(icon(context))
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(openIntent(context, path, tag))
      .apply { color(context)?.let { setColor(it) } }
      .build()
    try {
      // One notification per tag (e.g. per chat): a newer one replaces the older
      manager.notify(tag, 0, notification)
    } catch (_: SecurityException) {
      // Permission taken away in the meantime
    }
  }

  private fun openIntent(context: Context, path: String, tag: String): PendingIntent {
    val intent = if (OPENABLE.matches(path)) {
      // Expo Router opens schildi://chat/<id> as /chat/<id>
      Intent(Intent.ACTION_VIEW, Uri.parse("${Store.scheme(context)}://${path.removePrefix("/")}"))
        .setPackage(context.packageName)
    } else {
      context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context,
      tag.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** The channel normally exists already (the app creates it with a translated name) */
  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val system = context.getSystemService(NotificationManager::class.java) ?: return
    if (system.getNotificationChannel(CHANNEL_ID) == null) {
      system.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Chat", NotificationManager.IMPORTANCE_HIGH))
    }
  }

  /** The monochrome icon expo-notifications puts into the app (app.json), else the app icon */
  private fun icon(context: Context): Int {
    val id = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (id != 0) id else context.applicationInfo.icon
  }

  private fun color(context: Context): Int? {
    val id = context.resources.getIdentifier("notification_icon_color", "color", context.packageName)
    return if (id != 0) context.getColor(id) else null
  }
}
