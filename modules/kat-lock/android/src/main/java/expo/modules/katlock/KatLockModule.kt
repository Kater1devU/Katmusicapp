// Kat's own bit of Android.
// Lock screen: while the record is on, Kat may stay in front of the lock screen when the phone is locked with Kat open.
// The wish is kept here and put on the window again whenever Kat comes to the front or the screen turns off, because
// Android forgets it when it makes the window anew. JS asks whether the phone is locked, and asks it to unlock.
// Widget: the playing song's name, artist and cover go to the home screen widget (KatWidget, written by the widget plugin).
package expo.modules.katlock

import android.app.Activity
import android.app.KeyguardManager
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class KatLockModule : Module() {
  private var wanted = false
  private var screenOff: BroadcastReceiver? = null
  @Volatile private var coverUrl: String? = null

  private fun context(): Context? = appContext.reactContext ?: appContext.currentActivity

  private fun keyguard(): KeyguardManager? =
    context()?.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager

  private fun put(activity: Activity, on: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) activity.setShowWhenLocked(on)
    // some phones only look at the old window flag, so both are set
    @Suppress("DEPRECATION")
    if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
    else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
  }

  private fun applyLock() {
    val activity = appContext.currentActivity ?: return
    val on = wanted
    activity.runOnUiThread { put(activity, on) }
  }

  // ---- widget
  private fun refreshWidget(ctx: Context) {
    val manager = AppWidgetManager.getInstance(ctx)
    val widget = ComponentName(ctx.packageName, ctx.packageName + ".KatWidget")
    val ids = manager.getAppWidgetIds(widget)
    if (ids.isEmpty()) return
    val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).setComponent(widget)
    intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
    // not to be queued behind the phone's background work: a button was just pressed on the widget
    intent.addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
    ctx.sendBroadcast(intent)
  }

  // square, 192 px, rounded corners; saved where the widget reads it
  private fun saveCover(ctx: Context, url: String): Boolean {
    var conn: HttpURLConnection? = null
    try {
      conn = URL(url).openConnection() as HttpURLConnection
      conn.connectTimeout = 8000
      conn.readTimeout = 8000
      val src = conn.inputStream.use { BitmapFactory.decodeStream(it) } ?: return false
      val side = minOf(src.width, src.height)
      val square = Bitmap.createBitmap(src, (src.width - side) / 2, (src.height - side) / 2, side, side)
      val scaled = Bitmap.createScaledBitmap(square, 192, 192, true)
      val out = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG)
      paint.shader = BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
      Canvas(out).drawRoundRect(RectF(0f, 0f, 192f, 192f), 30f, 30f, paint)
      val file = File(ctx.filesDir, "kat_widget_cover.png")
      val part = File(ctx.filesDir, "kat_widget_cover.${url.hashCode()}.part")
      FileOutputStream(part).use { out.compress(Bitmap.CompressFormat.PNG, 100, it) }
      if (url != coverUrl) { // another song has come meanwhile: its own cover is on the way
        part.delete()
        return true
      }
      return part.renameTo(file)
    } catch (e: Exception) {
      return false
    } finally {
      conn?.disconnect()
    }
  }

  override fun definition() = ModuleDefinition {
    Name("KatLock")

    OnCreate {
      val ctx = appContext.reactContext
      if (ctx != null) {
        val r = object : BroadcastReceiver() {
          override fun onReceive(c: Context?, i: Intent?) {
            if (wanted) applyLock()
          }
        }
        val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
        if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(r, filter, Context.RECEIVER_NOT_EXPORTED)
        else ctx.registerReceiver(r, filter)
        screenOff = r
      }
    }

    OnDestroy {
      val r = screenOff
      if (r != null) {
        try {
          appContext.reactContext?.unregisterReceiver(r)
        } catch (e: Exception) {
        }
      }
      screenOff = null
    }

    OnActivityEntersForeground {
      if (wanted) applyLock()
    }

    Function("setShowWhenLocked") { on: Boolean ->
      wanted = on
      applyLock()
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

    Function("setWidgetStyle") { style: String ->
      val ctx = context()?.applicationContext
      if (ctx != null) {
        val prefs = ctx.getSharedPreferences("kat_widget", Context.MODE_PRIVATE)
        if (prefs.getString("style", "") != style) {
          prefs.edit().putString("style", style).apply()
          refreshWidget(ctx)
        }
      }
      Unit
    }

    Function("setWidgetTrack") { title: String, artist: String, cover: String ->
      val ctx = context()?.applicationContext
      if (ctx != null) {
        ctx.getSharedPreferences("kat_widget", Context.MODE_PRIVATE).edit()
          .putString("title", title).putString("artist", artist).apply()
        refreshWidget(ctx)
        if (cover != coverUrl) {
          coverUrl = cover
          thread {
            val file = File(ctx.filesDir, "kat_widget_cover.png")
            val ok = cover.isNotEmpty() && saveCover(ctx, cover)
            if (!ok && cover == coverUrl) {
              file.delete()
              coverUrl = null // try again with the next update
              refreshWidget(ctx)
            }
            if (cover == coverUrl) refreshWidget(ctx)
          }
        }
      }
      Unit
    }
  }
}
