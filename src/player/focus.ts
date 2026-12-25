// Focus timer of the block room: 25 minutes of work while the fire slowly burns down, then a 5 minute break with the
// music turned low. Kept outside the screen, so closing the player does not stop it.
import { useSyncExternalStore } from 'react';
import { audio } from '../music/lazy';
import { hapticSnap } from '../components/haptics';

export const WORK_MS = 25 * 60_000;
const BREAK_MS = 5 * 60_000;
export type Focus = { phase: 'off' | 'work' | 'break'; left: number };

let state: Focus = { phase: 'off', left: 0 };
let endsAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const subs = new Set<() => void>();
const set = (s: Focus) => {
  state = s;
  subs.forEach((f) => f());
};
const volume = (f: number) => {
  try {
    audio().setSleepFade(f);
  } catch {}
};
function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  volume(1);
  set({ phase: 'off', left: 0 });
}
function tick() {
  const left = endsAt - Date.now();
  if (left > 0) {
    if (state.phase === 'break') volume(0.25); // a song change must not bring the volume back
    return set({ phase: state.phase, left });
  }
  hapticSnap();
  if (state.phase === 'work') {
    endsAt = Date.now() + BREAK_MS;
    volume(0.25);
    set({ phase: 'break', left: BREAK_MS });
  } else stop();
}
export function toggleFocus() {
  if (state.phase !== 'off') return stop();
  endsAt = Date.now() + WORK_MS;
  set({ phase: 'work', left: WORK_MS });
  timer = setInterval(tick, 1000);
}
export const useFocus = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state
  );
