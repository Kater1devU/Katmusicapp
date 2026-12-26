// A clock that ticks on every frame the screen shows (144 a second on a 144 Hz phone), for the block characters, snow,
// petals... It looks after the rest of the app: when the phone starts missing frames, it ticks every 2nd, then every
// 4th frame, and tries the full rate again a minute later.
import { useEffect } from 'react';
import { makeMutable, useFrameCallback } from 'react-native-reanimated';

const clock = makeMutable(0); // ms
const base = makeMutable(-1);
const gov = makeMutable({ every: 1, count: 0, seen: 0, late: 0, from: 0, period: 1000, bad: 0, downAt: 0, last: -1, sum: 0 });

export function useFullClock(running = true) {
  const cb = useFrameCallback((f) => {
    'worklet';
    if (base.value < 0) base.value = f.timestamp;
    const t = f.timestamp - base.value;
    const g = gov.value;
    if (t === g.last) return; // another layer has already ticked in this frame
    g.last = t;
    const dt = f.timeSincePreviousFrame ?? 0;
    // one screen period: the shortest gap seen lately (4 ms and less is noise)
    if (dt > 4 && dt < 40) {
      g.period = Math.min(g.period * 1.0005, dt);
      g.seen++;
      g.sum += dt;
      if (dt > g.period * 1.7) g.late++;
    }
    if (t - g.from > 2000) {
      if (g.seen > 20 && g.late / g.seen > 0.85) {
        // not missing frames: the phone itself has gone to a slower screen rate (battery saver, 60 Hz...)
        g.period = g.sum / g.seen;
        g.bad = 0;
      } else if (g.seen > 20) {
        g.bad = g.late / g.seen > 0.18 ? g.bad + 1 : 0;
        if (g.bad >= 2 && g.every < 4) {
          g.every *= 2;
          g.bad = 0;
          g.downAt = t;
        } else if (g.every > 1 && t - g.downAt > 60000) {
          g.every = 1;
          g.bad = 0;
        }
      }
      g.from = t;
      g.seen = 0;
      g.late = 0;
      g.sum = 0;
    }
    g.count++;
    if (g.count % g.every === 0 || t < clock.value) clock.value = t;
  }, running);
  useEffect(() => {
    cb.setActive(running);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return clock;
}
