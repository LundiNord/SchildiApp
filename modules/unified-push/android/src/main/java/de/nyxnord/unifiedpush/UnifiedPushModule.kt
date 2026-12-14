package de.nyxnord.unifiedpush

import android.content.Context
import android.content.pm.PackageManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.unifiedpush.android.connector.INSTANCE_DEFAULT
import org.unifiedpush.android.connector.UnifiedPush

/** UnifiedPush for the JavaScript part (src/push/unified-push.ts). */
class UnifiedPushModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SchildiUnifiedPush")

    /** Installed distributor apps (e.g. ntfy), with their names */
    Function("distributors") {
      val pm = context.packageManager
      UnifiedPush.getDistributors(context)
        .filter { it != context.packageName }
        .map { pkg ->
          val name = try {
            pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
          } catch (_: PackageManager.NameNotFoundException) {
            pkg
          }
          mapOf("id" to pkg, "name" to name)
        }
    }

    /** The distributor in use (if it has answered), its address and keys, or why it failed */
    Function("current") {
      Store.read(context) + mapOf("distributor" to UnifiedPush.getAckDistributor(context))
    }

    /** Registers with the distributor; the address arrives a moment later (see current) */
    AsyncFunction("register") { distributor: String, vapid: String?, scheme: String ->
      Store.setScheme(context, scheme)
      Store.clear(context)
      UnifiedPush.saveDistributor(context, distributor)
      UnifiedPush.register(context, INSTANCE_DEFAULT, "SchildiApp", vapid?.ifBlank { null })
    }

    AsyncFunction("unregister") {
      UnifiedPush.unregister(context, INSTANCE_DEFAULT)
      UnifiedPush.removeDistributor(context)
      Store.clear(context)
    }
  }
}
