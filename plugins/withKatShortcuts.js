// Long press on the app icon: "shuffle" and "keep listening". Plain Android static shortcuts that open a kat:// link,
// which src/player/shortcuts.ts answers.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withStringsXml, AndroidConfig } = require('expo/config-plugins');

const ITEMS = [
  ['shuffle', 'Phát ngẫu nhiên', 'ic_media_play'],
  ['resume', 'Nghe tiếp', 'ic_media_next'],
];

module.exports = (config) => {
  config = withDangerousMod(config, [
    'android',
    (cfg) => {
      const pkg = cfg.android.package;
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${ITEMS.map(([id, , icon]) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@android:drawable/${icon}" android:shortcutShortLabel="@string/kat_sc_${id}">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${pkg}" android:targetClass="${pkg}.MainActivity" android:data="kat://${id}" />
  </shortcut>`).join('\n')}
</shortcuts>
`;
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'kat_shortcuts.xml'), xml);
      return cfg;
    },
  ]);
  config = withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      ITEMS.map(([id, label]) => ({ $: { name: `kat_sc_${id}` }, _: label })),
      cfg.modResults
    );
    return cfg;
  });
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity['meta-data'] = (activity['meta-data'] || []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
    activity['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/kat_shortcuts' } });
    return cfg;
  });
};
