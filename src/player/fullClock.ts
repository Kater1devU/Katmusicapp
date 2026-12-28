// A clock that ticks on every frame the screen shows (144 a second on a 144 Hz phone), for the block players, characters,
// snow, petals... It never slows itself down: until 26/12 it went to every 2nd or 4th frame when a few frames were missed
// and came back a minute later, and that switch was far worse to look at than the missed frames.
// What it still does: if the screen crawls for several seconds, the characters go over to plain pictures (usePlain).
import { useEffect, useSyncExternalStore } from 'react';
import { makeMutable, useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getPace, isPaced, onPace } from '../desktop/frames';

const clock = makeMutable(0); // ms
const base = makeMutable(-1);
const watch = makeMutable({ last: -1, from: 0, seen: 0, bad: 0, told: false });
// a computer gives fewer frames on purpose while another window is in front: that is not a slow machine
const fewer = makeMutable(false);
if (isPaced())
  onPace(() => {
    fewer.value = getPace() === 'behind' || getPace() === 'hidden';
  });

// characters as plain pictures: for the rest of this run of the app, once drawing them live has proved too much
let plain = false;
const subs = new Set<() => void>();
function goPlain() {
  plain = true;
  subs.forEach((f) => f());
}
export const usePlain = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => plain
  );

export function useFullClock(running = true) {
  const cb = useFrameCallback((f) => {
    'worklet';
    if (base.value < 0) base.value = f.timestamp;
    const t = f.timestamp - base.value;
    const w = watch.value;
    if (t === w.last) return; // another layer has already ticked in this frame
    const dt = w.last < 0 ? 0 : t - w.last;
    w.last = t;
    clock.value = t;
    if (w.told) return;
    if (dt > 900 || fewer.value) {
      // the clock was stopped (app in the background, another page): start measuring afresh
      w.from = t;
      w.seen = 0;
      w.bad = 0;
      return;
    }
    w.seen++;
    if (t - w.from < 1000) return;
    // under 25 pictures a second, three seconds in a row
    w.bad = (t - w.from) / w.seen > 40 ? w.bad + 1 : 0;
    w.from = t;
    w.seen = 0;
    if (w.bad >= 3) {
      w.told = true;
      scheduleOnRN(goPlain);
    }
  }, running);
  useEffect(() => {
    cb.setActive(running);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return clock;
}
