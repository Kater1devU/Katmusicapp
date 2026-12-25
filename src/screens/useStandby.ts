// The room goes to standby by itself after 45 quiet seconds on a charger (or at once from its moon button).
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Battery from 'expo-battery';

const IDLE_MS = 45_000;
export function useStandby(active: boolean) {
  const [on, setOn] = useState(false);
  const last = useRef(Date.now());
  const touch = useCallback(() => {
    last.current = Date.now();
  }, []);
  const exit = useCallback(() => {
    last.current = Date.now();
    setOn(false);
  }, []);
  useEffect(() => {
    if (!active) {
      setOn(false);
      return;
    }
    last.current = Date.now();
    const id = setInterval(async () => {
      if (Date.now() - last.current < IDLE_MS) return;
      try {
        const s = await Battery.getBatteryStateAsync();
        if ((s === Battery.BatteryState.CHARGING || s === Battery.BatteryState.FULL) && Date.now() - last.current >= IDLE_MS) setOn(true);
      } catch {}
    }, 5000);
    return () => clearInterval(id);
  }, [active]);
  return { on: active && on, enter: useCallback(() => setOn(true), []), exit, touch };
}
