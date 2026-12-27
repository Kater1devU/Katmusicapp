// The release APK is signed with Kat's own key when the build has one (KAT_KS: the key file, KAT_KEY_PASS: its password; both
// come from GitHub's secrets, see .github/workflows/apk.yml). Without them (a build on one's own computer): the sample key
// that every React Native project shares, which anybody can sign with, so such an APK is not for giving away.
const { withAppBuildGradle } = require('expo/config-plugins');

const OWN = `        kat {
            if (System.getenv('KAT_KS')) {
                storeFile file(System.getenv('KAT_KS'))
                storePassword System.getenv('KAT_KEY_PASS')
                keyAlias 'kat'
                keyPassword System.getenv('KAT_KEY_PASS')
            }
        }
`;

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents;
    if (s.includes("System.getenv('KAT_KS')")) return c;
    const open = /(\n    signingConfigs \{\n)/;
    const release = /(\n        release \{[\s\S]*?signingConfig )signingConfigs\.debug/;
    if (!open.test(s) || !release.test(s)) throw new Error('withKatSigning: build.gradle looks different, the signing was not set');
    s = s.replace(open, `$1${OWN}`);
    s = s.replace(release, "$1(System.getenv('KAT_KS') ? signingConfigs.kat : signingConfigs.debug)");
    c.modResults.contents = s;
    return c;
  });
