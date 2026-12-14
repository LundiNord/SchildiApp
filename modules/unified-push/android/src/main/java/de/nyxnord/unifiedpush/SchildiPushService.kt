package de.nyxnord.unifiedpush

import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.PushService
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

/**
 * Called by the connector library when the distributor hands out an address, delivers a
 * message, or drops the registration. Runs without the JavaScript part, also when the app is closed.
 */
class SchildiPushService : PushService() {
  override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) {
    // The app sends the address and keys to the server the next time it checks (push.ts)
    Store.saveEndpoint(this, endpoint.url, endpoint.pubKeySet?.pubKey, endpoint.pubKeySet?.auth)
  }

  override fun onMessage(message: PushMessage, instance: String) {
    // Only messages encrypted with this phone's keys come from the server
    if (!message.decrypted) return
    Notifier.show(this, String(message.content, Charsets.UTF_8))
  }

  override fun onRegistrationFailed(reason: FailedReason, instance: String) {
    Store.fail(this, reason.name)
  }

  override fun onUnregistered(instance: String) {
    Store.clear(this)
  }
}
