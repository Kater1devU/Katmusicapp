// Home screen widget: the playing song (cover, name, artist) and previous / play-pause / next.
// The song comes from the app through the kat-lock module (modules/kat-lock), which saves it in the "kat_widget" prefs
// and the cover in files/kat_widget_cover.png, then asks the widget to redraw. It is written into the Android project at prebuild.
// The buttons send ordinary media key events, which the player's media session answers (the same path as headset
// buttons), so no bridge to JavaScript is needed. Tapping the name opens the app.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const java = (pkg) => `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.widget.RemoteViews;

public class KatWidget extends AppWidgetProvider {
  private static final String ACTION = "${pkg}.WIDGET_KEY";

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) manager.updateAppWidget(id, views(context));
  }

  // redraw every placed widget, so the middle button matches what is playing
  static void refresh(Context context) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    int[] ids = manager.getAppWidgetIds(new ComponentName(context, KatWidget.class));
    for (int id : ids) manager.updateAppWidget(id, views(context));
  }

  private static RemoteViews views(Context context) {
    AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.kat_widget);
    views.setOnClickPendingIntent(R.id.kat_prev, key(context, KeyEvent.KEYCODE_MEDIA_PREVIOUS));
    views.setOnClickPendingIntent(R.id.kat_play, key(context, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE));
    views.setOnClickPendingIntent(R.id.kat_next, key(context, KeyEvent.KEYCODE_MEDIA_NEXT));
    views.setOnClickPendingIntent(R.id.kat_bprev, key(context, KeyEvent.KEYCODE_MEDIA_PREVIOUS));
    views.setOnClickPendingIntent(R.id.kat_bplay, key(context, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE));
    views.setOnClickPendingIntent(R.id.kat_bnext, key(context, KeyEvent.KEYCODE_MEDIA_NEXT));
    Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
    if (open != null) {
      PendingIntent go = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      views.setOnClickPendingIntent(R.id.kat_name, go);
      views.setOnClickPendingIntent(R.id.kat_cover, go);
    }
    SharedPreferences song = context.getSharedPreferences("kat_widget", Context.MODE_PRIVATE);
    String title = song.getString("title", "");
    views.setTextViewText(R.id.kat_title, title == null || title.isEmpty() ? "Kat" : title);
    views.setTextViewText(R.id.kat_artist, song.getString("artist", ""));
    views.setTextViewText(R.id.kat_btitle, title == null || title.isEmpty() ? "Kat" : title);
    views.setTextViewText(R.id.kat_bartist, song.getString("artist", ""));
    Bitmap cover = null;
    try {
      java.io.File file = new java.io.File(context.getFilesDir(), "kat_widget_cover.png");
      if (file.exists()) cover = BitmapFactory.decodeFile(file.getPath());
    } catch (Exception e) {
      cover = null;
    }
    if (cover != null) views.setImageViewBitmap(R.id.kat_cover, cover);
    else views.setImageViewResource(R.id.kat_cover, R.mipmap.ic_launcher);
    boolean playing = audio.isMusicActive();
    views.setImageViewResource(R.id.kat_play, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play);
    // Blocks theme in the app: wooden planks behind, block buttons with pixel drawings
    boolean blocks = "blocks".equals(song.getString("style", ""));
    int plain = blocks ? android.view.View.GONE : android.view.View.VISIBLE;
    int block = blocks ? android.view.View.VISIBLE : android.view.View.GONE;
    views.setViewVisibility(R.id.kat_wood, block);
    views.setViewVisibility(R.id.kat_title, plain);
    views.setViewVisibility(R.id.kat_artist, plain);
    views.setViewVisibility(R.id.kat_btitle, block);
    views.setViewVisibility(R.id.kat_bartist, block);
    views.setViewVisibility(R.id.kat_prev, plain);
    views.setViewVisibility(R.id.kat_play, plain);
    views.setViewVisibility(R.id.kat_next, plain);
    views.setViewVisibility(R.id.kat_bprev, block);
    views.setViewVisibility(R.id.kat_bplay, block);
    views.setViewVisibility(R.id.kat_bnext, block);
    views.setImageViewResource(R.id.kat_bplay, playing ? R.drawable.kat_px_pause : R.drawable.kat_px_play);
    return views;
  }

  private static PendingIntent key(Context context, int code) {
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
      final Context app = context.getApplicationContext();
      final PendingResult pending = goAsync();
      new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
        @Override
        public void run() {
          refresh(app);
          pending.finish();
        }
      }, 900);
      return;
    }
    super.onReceive(context, intent);
  }
}
`;

// Starts with the app's process and watches playback, so the widget also follows pause/play done inside the app
const watcher = (pkg) => `package ${pkg};

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.util.List;

public class KatWidgetWatcher extends ContentProvider {
  @Override
  public boolean onCreate() {
    if (Build.VERSION.SDK_INT >= 26) {
      final Context app = getContext().getApplicationContext();
      final Handler main = new Handler(Looper.getMainLooper());
      final Runnable redraw = new Runnable() {
        @Override
        public void run() {
          KatWidget.refresh(app);
        }
      };
      AudioManager audio = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
      audio.registerAudioPlaybackCallback(new AudioManager.AudioPlaybackCallback() {
        @Override
        public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> configs) {
          main.removeCallbacks(redraw);
          main.postDelayed(redraw, 400);
          main.postDelayed(redraw, 2000);
        }
      }, main);
    }
    return true;
  }

  @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
  @Override public String getType(Uri u) { return null; }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String s, String[] a) { return 0; }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
`;

const button = (id, icon, label) => `  <ImageButton android:id="@+id/${id}" android:layout_width="46dp" android:layout_height="match_parent" android:background="@android:color/transparent" android:src="@android:drawable/${icon}" android:tint="#FFF1D8" android:contentDescription="${label}" />`;
const blockButton = (id, img, label) => `    <ImageButton android:id="@+id/${id}" android:layout_width="32dp" android:layout_height="32dp" android:layout_marginStart="5dp" android:padding="0dp" android:scaleType="fitCenter" android:background="@android:color/transparent" android:src="@drawable/${img}" android:visibility="gone" android:contentDescription="${label}" />`;
// pictures for the block look, copied from assets/widget at prebuild
const PIXELS = { 'kat_px_wood.png': 'wood.png', 'kat_px_prev.png': 'prev.png', 'kat_px_next.png': 'next.png', 'kat_px_play.png': 'play.png', 'kat_px_pause.png': 'pause.png' };
const RES = {
  'layout/kat_widget.xml': `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent" android:background="@drawable/kat_widget_bg">
  <ImageView android:id="@+id/kat_wood" android:layout_width="match_parent" android:layout_height="match_parent" android:scaleType="centerCrop" android:src="@drawable/kat_px_wood" android:visibility="gone" android:contentDescription="@null" />
  <LinearLayout android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="horizontal" android:gravity="center_vertical" android:paddingStart="8dp" android:paddingEnd="6dp">
  <ImageView android:id="@+id/kat_cover" android:layout_width="44dp" android:layout_height="44dp" android:scaleType="centerCrop" android:src="@mipmap/ic_launcher" android:contentDescription="Kat" />
  <LinearLayout android:id="@+id/kat_name" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1" android:orientation="vertical" android:gravity="center_vertical" android:paddingStart="10dp" android:paddingEnd="4dp">
    <TextView android:id="@+id/kat_title" android:layout_width="match_parent" android:layout_height="wrap_content" android:singleLine="true" android:ellipsize="end" android:text="Kat" android:textColor="#FFF1D8" android:textSize="15sp" android:textStyle="bold" android:shadowColor="#000000" android:shadowDx="2" android:shadowDy="2" android:shadowRadius="0.01" />
    <TextView android:id="@+id/kat_artist" android:layout_width="match_parent" android:layout_height="wrap_content" android:singleLine="true" android:ellipsize="end" android:textColor="#E6FFF1D8" android:textSize="12sp" android:shadowColor="#000000" android:shadowDx="1.5" android:shadowDy="1.5" android:shadowRadius="0.01" />
    <TextView android:id="@+id/kat_btitle" android:layout_width="match_parent" android:layout_height="wrap_content" android:singleLine="true" android:ellipsize="end" android:text="Kat" android:fontFamily="@font/kat_pixel" android:includeFontPadding="false" android:textColor="#FFF1D8" android:textSize="21sp" android:shadowColor="#000000" android:shadowDx="2.5" android:shadowDy="2.5" android:shadowRadius="0.01" android:visibility="gone" />
    <TextView android:id="@+id/kat_bartist" android:layout_width="match_parent" android:layout_height="wrap_content" android:singleLine="true" android:ellipsize="end" android:fontFamily="@font/kat_pixel" android:includeFontPadding="false" android:textColor="#E6FFF1D8" android:textSize="16sp" android:shadowColor="#000000" android:shadowDx="2" android:shadowDy="2" android:shadowRadius="0.01" android:visibility="gone" />
  </LinearLayout>
${button('kat_prev', 'ic_media_previous', 'Previous')}
${button('kat_play', 'ic_media_play', 'Play or pause')}
${button('kat_next', 'ic_media_next', 'Next')}
${blockButton('kat_bprev', 'kat_px_prev', 'Previous')}
${blockButton('kat_bplay', 'kat_px_play', 'Play or pause')}
${blockButton('kat_bnext', 'kat_px_next', 'Next')}
  </LinearLayout>
</FrameLayout>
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
      write(path.join(main, 'java', ...pkg.split('.'), 'KatWidgetWatcher.java'), watcher(pkg));
      for (const [name, text] of Object.entries(RES)) write(path.join(main, 'res', name), text);
      const pixels = path.join(main, 'res', 'drawable-nodpi');
      fs.mkdirSync(pixels, { recursive: true });
      for (const [to, from] of Object.entries(PIXELS)) fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets', 'widget', from), path.join(pixels, to));
      // the pixel font (VT323, SIL Open Font License: assets/widget/kat_pixel-OFL.txt) for the block look's text
      fs.mkdirSync(path.join(main, 'res', 'font'), { recursive: true });
      fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets', 'widget', 'kat_pixel.ttf'), path.join(main, 'res', 'font', 'kat_pixel.ttf'));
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
    app.provider = (app.provider || []).filter((r) => r.$['android:name'] !== '.KatWidgetWatcher');
    app.provider.push({ $: { 'android:name': '.KatWidgetWatcher', 'android:authorities': `${cfg.android.package}.katwidget`, 'android:exported': 'false' } });
    return cfg;
  });
};
