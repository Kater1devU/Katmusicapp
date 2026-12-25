// Shake the phone to skip to the next song. Off until switched on in Settings. Works while the app is on screen.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hapticSnap } from '../components/haptics';

const KEY = 'kat.shakeToSkip';
let on = false;
const subs = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    on = v === '1';
    subs.forEach((f) => f());
  })
  .catch(() => {});

export function setShake(next: boolean) {
  on = next;
  AsyncStorage.setItem(KEY, next ? '1' : '0').catch(() => {});
  subs.forEach((f) => f());
}
export const useShake = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => on
  );

// one firm jolt; the pause afterwards stops the swing back from skipping a second song
const JOLT = 2; // in g
export function useShakeToSkip(playing: boolean, next: () => void) {
  const enabled = useShake();
  useEffect(() => {
    if (!enabled || !playing) return;
    const { Accelerometer } = require('expo-sensors') as typeof import('expo-sensors');
    let done = 0;
    Accelerometer.setUpdateInterval(50);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      if (Math.hypot(x, y, z) < JOLT || AppState.currentState !== 'active') return;
      const now = Date.now();
      if (now - done < 1500) return;
      done = now;
      hapticSnap();
      next();
    });
    return () => sub.remove();
  }, [enabled, playing, next]);
}
