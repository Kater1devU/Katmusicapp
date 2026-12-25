// Kat on the lock screen: while the record is on, the app may stay in front of the lock screen when the phone is
// locked with Kat open. JS asks whether the phone is locked, and asks the phone to unlock (PIN, fingerprint...).
package expo.modules.katlock

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KatLockModule : Module() {
  private fun keyguard(): KeyguardManager? =
    (appContext.reactContext ?: appContext.currentActivity)?.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager

  override fun definition() = ModuleDefinition {
    Name("KatLock")

    Function("setShowWhenLocked") { on: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
          activity.setShowWhenLocked(on)
        } else {
          @Suppress("DEPRECATION")
          if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
          else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
        }
      }
      Unit
    }

    Function("isLocked") {
      keyguard()?.isKeyguardLocked ?: false
    }

    Function("unlock") {
      val activity = appContext.currentActivity
      val km = keyguard()
      if (activity != null && km != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        activity.runOnUiThread { km.requestDismissKeyguard(activity, null) }
      }
      Unit
    }
  }
}
