// Volume on a computer: there are no volume keys for one app alone, so Kat keeps its own, also after a restart
import { kvGet, kvSet } from '../data/db';
import { audio, musicSupported } from '../music/lazy';

const KEY = 'desk.volume';
const peeks = new Set<() => void>();
let before = 0.6; // what the speaker goes back to
let timer: ReturnType<typeof setTimeout> | null = null;

export function startVolume() {
  if (!musicSupported) return () => {};
  const v = kvGet<number>(KEY);
  if (typeof v === 'number') audio().setUserVolume(v);
  return audio().onUserVolume(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => kvSet(KEY, audio().getUserVolume()), 400);
  });
}
export function stepVolume(by: number) {
  if (!musicSupported) return;
  audio().setUserVolume(Math.round((audio().getUserVolume() + by) * 100) / 100);
  peeks.forEach((f) => f());
}
export function toggleMute() {
  if (!musicSupported) return;
  const v = audio().getUserVolume();
  if (v > 0) before = v;
  audio().setUserVolume(v > 0 ? 0 : before);
  peeks.forEach((f) => f());
}
// the keys changed it: a closed slider shows itself for a moment
export function onVolumeStep(f: () => void) {
  peeks.add(f);
  return () => {
    peeks.delete(f);
  };
}
