const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The computer version is the web build inside a small shell (desktop/): there, files and the database are the shell's
const ON_DESKTOP = {
  'expo-file-system': path.join(__dirname, 'src/desktop/fileSystem.ts'),
  'expo-sqlite': path.join(__dirname, 'src/desktop/sqlite.ts'),
  '@react-native-masked-view/masked-view': path.join(__dirname, 'src/desktop/maskedView.tsx'),
};
const before = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  // the drawing library's own canvas starts from nothing each time; ours keeps what it has prepared
  if (platform === 'web' && /\/SkiaPictureView(\.web)?$/.test(name) && /react-native-skia/.test(context.originModulePath)) return { type: 'sourceFile', filePath: path.join(__dirname, 'src/desktop/skiaView.tsx') };
  // its objects are never freed there: ours are
  if (platform === 'web' && name === './Host' && /react-native-skia[\\/].*[\\/]skia[\\/]web[\\/]/.test(context.originModulePath)) return { type: 'sourceFile', filePath: path.join(__dirname, 'src/desktop/skiaHost.js') };
  if (platform === 'web' && ON_DESKTOP[name]) return { type: 'sourceFile', filePath: ON_DESKTOP[name] };
  return (before ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
