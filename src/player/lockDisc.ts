// Settings for two looks that follow the music: the record on the lock screen, and the button colour from the cover.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo-modules-core';

type KatLock = { setShowWhenLocked(on: boolean): void; isLocked(): boolean; unlock(): void; setWidgetTrack?(title: string, artist: string, cover: string): void };
export const katLock = requireOptionalNativeModule<KatLock>('KatLock'); // null in a build from before it

function flag(key: string) {
  let on = false;
  const subs = new Set<() => void>();
  AsyncStorage.getItem(key)
    .then((v) => {
      on = v === '1';
      subs.forEach((f) => f());
    })
    .catch(() => {});
  const set = (next: boolean) => {
    on = next;
    AsyncStorage.setItem(key, next ? '1' : '0').catch(() => {});
    subs.forEach((f) => f());
  };
  const use = () =>
    useSyncExternalStore(
      (cb) => {
        subs.add(cb);
        return () => subs.delete(cb);
      },
      () => on
    );
  return [use, set] as const;
}

export const [useLockDisc, setLockDisc] = flag('kat.lockDisc');
export const [useCoverAccent, setCoverAccent] = flag('kat.coverAccent');
