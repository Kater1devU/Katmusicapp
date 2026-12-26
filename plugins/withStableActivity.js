// Config plugin: changes of the phone that must not make Android throw the app's screen away and build it anew.
// A Bluetooth headset with buttons counts as an input device, so connecting or disconnecting it changes "navigation"
// (and on some phones "touchscreen"); neither is in the list React Native's template declares, so the app started over
// each time (26/12). The app has nothing to do on any of these.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const KEEP = ['keyboard', 'keyboardHidden', 'navigation', 'touchscreen', 'colorMode', 'mcc', 'mnc'];

module.exports = function withStableActivity(config) {
  return withAndroidManifest(config, (cfg) => {
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    const had = (main.$['android:configChanges'] || '').split('|').filter(Boolean);
    main.$['android:configChanges'] = [...new Set([...had, ...KEEP])].join('|');
    return cfg;
  });
};
