// Light mode (28/12, Kat: for weak machines, "only listen to music"): Settings › Light mode. Everything that moves or takes
// much memory stays out: no scenes behind the app, no blur, no drawn players, no animations, smaller covers. It is read
// once, when the app starts, so that none of it is even loaded; changing it starts the app again. The theme and the player
// the user has picked are kept and come back with it switched off.
import { Platform } from 'react-native';

const KEY = 'kat.lite';
const WEB = Platform.OS === 'web';

function read(): boolean {
  try {
    if (WEB) return globalThis.localStorage?.getItem(KEY) === '1'; // asked for before anything else is loaded (boot.web.ts)
    return (require('./db') as typeof import('./db')).kvGet<boolean>(KEY) === true;
  } catch {
    return false;
  }
}
export const LITE = read();

// false: the app could not start itself again; the user has to close and open it
export async function setLite(on: boolean): Promise<boolean> {
  const { audio, musicSupported } = require('../music/lazy') as typeof import('../music/lazy');
  if (musicSupported) audio().releaseForReload(); // nothing is left playing on its own
  if (WEB) {
    localStorage.setItem(KEY, on ? '1' : '0');
    location.reload();
    return true;
  }
  (require('./db') as typeof import('./db')).kvSet(KEY, on);
  try {
    await (require('expo') as typeof import('expo')).reloadAppAsync('light mode');
    return true;
  } catch {
    return false;
  }
}

// how large a cover is asked for: in light mode as small as will still look right
export const coverSize = (size: number) => (!LITE ? size : size >= 300 ? Math.min(size, 480) : Math.max(120, Math.round(size * 0.6)));
