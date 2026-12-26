// A clock that ticks on every frame the screen shows (144 a second on a 144 Hz phone), for the block characters, snow,
// petals... It looks after the rest of the app: when the phone misses frames it ticks every 2nd, then every 4th frame,
// then the characters go over to plain pictures (usePlain). It tries the full rate again a minute later.
import { useEffect, useSyncExternalStore } from 'react';
import { makeMutable, useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const clock = makeMutable(0); // ms
const base = makeMutable(-1);
const gov = makeMutable({ every: 1, count: 0, seen: 0, late: 0, from: 0, period: 1000, bad: 0, downAt: 0, last: -1, sum: 0, plain: false });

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
    const g = gov.value;
    if (t === g.last) return; // another layer has already ticked in this frame
    const dt = g.last < 0 ? 0 : t - g.last;
    g.last = t;
    if (dt > 900) {
      // the clock was stopped (app in the background, another page): start measuring afresh
      g.from = t;
      g.seen = g.late = g.sum = 0;
    } else if (dt > 4) {
      g.seen++;
      g.sum += dt;
      if (dt < 40) g.period = Math.min(g.period * 1.0005, dt); // one screen period: the shortest gap seen lately
      if (dt > g.period * 1.7 || dt > 40) g.late++;
    }
    if (t - g.from > 1000 && g.seen > 0) {
      const mean = g.sum / g.seen;
      const share = g.late / g.seen;
      if (mean < 21 && share > 0.85) {
        // not missing frames: the phone itself has gone to a slower screen rate (battery saver, 60 Hz...)
        g.period = mean;
        g.bad = 0;
      } else {
        // a page opening may cost one bad second; two in a row is a phone that cannot keep up
        g.bad = share > 0.18 ? g.bad + 1 : 0;
        if (g.bad >= 2) {
          g.bad = 0;
          g.downAt = t;
          if ((mean > 45 || g.every >= 4) && !g.plain) {
            g.plain = true;
            scheduleOnRN(goPlain);
          }
          if (g.every < 4) g.every *= 2;
        } else if (g.every > 1 && g.bad === 0 && t - g.downAt > 60000) {
          g.every = 1;
        }
      }
      g.from = t;
      g.seen = g.late = g.sum = 0;
    }
    g.count++;
    if (g.count % g.every === 0 || t < clock.value) clock.value = t;
  }, running);
  useEffect(() => {
    cb.setActive(running);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return clock;
}
