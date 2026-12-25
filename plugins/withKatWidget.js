// Home screen widget: previous / play-pause / next. It is written into the Android project at prebuild.
// The buttons send ordinary media key events, which the player's media session answers (the same path as headset
// buttons), so no bridge to JavaScript is needed. Tapping the name opens the app.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const java = (pkg) => `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.widget.RemoteViews;

public class KatWidget extends AppWidgetProvider {
  private static final String ACTION = "${pkg}.WIDGET_KEY";

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.kat_widget);
    views.setOnClickPendingIntent(R.id.kat_prev, key(context, KeyEvent.KEYCODE_MEDIA_PREVIOUS));
    views.setOnClickPendingIntent(R.id.kat_play, key(context, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE));
    views.setOnClickPendingIntent(R.id.kat_next, key(context, KeyEvent.KEYCODE_MEDIA_NEXT));
    Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
    if (open != null) {
      views.setOnClickPendingIntent(R.id.kat_name, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }
    for (int id : ids) manager.updateAppWidget(id, views);
  }

  private PendingIntent key(Context context, int code) {
    Intent intent = new Intent(context, KatWidget.class).setAction(ACTION).putExtra("code", code);
    return PendingIntent.getBroadcast(context, code, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    if (ACTION.equals(intent.getAction())) {
      AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
      int code = intent.getIntExtra("code", 0);
      long now = SystemClock.uptimeMillis();
      audio.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, code, 0));
      audio.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, code, 0));
      return;
    }
    super.onReceive(context, intent);
  }
}
`;

const button = (id, icon, label) => `  <ImageButton android:id="@+id/${id}" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:background="@android:color/transparent" android:src="@android:drawable/${icon}" android:tint="#FFF1D8" android:contentDescription="${label}" />`;
const RES = {
  'layout/kat_widget.xml': `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="horizontal" android:gravity="center_vertical" android:background="@drawable/kat_widget_bg" android:paddingStart="16dp" android:paddingEnd="8dp">
  <TextView android:id="@+id/kat_name" android:layout_width="wrap_content" android:layout_height="match_parent" android:gravity="center_vertical" android:paddingEnd="12dp" android:text="KAT" android:textColor="#FFB45C" android:textSize="20sp" android:textStyle="bold" />
${button('kat_prev', 'ic_media_previous', 'Previous')}
${button('kat_play', 'ic_media_play', 'Play or pause')}
${button('kat_next', 'ic_media_next', 'Next')}
</LinearLayout>
`,
  'drawable/kat_widget_bg.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#E624150F" />
  <corners android:radius="22dp" />
</shape>
`,
  'xml/kat_widget_info.xml': `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android" android:minWidth="250dp" android:minHeight="56dp" android:targetCellWidth="4" android:targetCellHeight="1" android:updatePeriodMillis="0" android:initialLayout="@layout/kat_widget" android:previewLayout="@layout/kat_widget" android:resizeMode="horizontal" android:widgetCategory="home_screen" />
`,
};

module.exports = (config) => {
  config = withDangerousMod(config, [
    'android',
    (cfg) => {
      const pkg = cfg.android.package;
      const main = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main');
      const write = (file, text) => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
      };
      write(path.join(main, 'java', ...pkg.split('.'), 'KatWidget.java'), java(pkg));
      for (const [name, text] of Object.entries(RES)) write(path.join(main, 'res', name), text);
      return cfg;
    },
  ]);
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.receiver = (app.receiver || []).filter((r) => r.$['android:name'] !== '.KatWidget');
    app.receiver.push({
      $: { 'android:name': '.KatWidget', 'android:exported': 'true', 'android:label': 'Kat' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
      'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/kat_widget_info' } }],
    });
    return cfg;
  });
};
