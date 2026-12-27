// The app's own volume as a slider shows it. It can be changed from more than one place (a player's slider, and on a
// computer also the keys and the wheel): every slider follows.
import { useEffect, useState } from 'react';
import { audio, musicSupported } from '../music/lazy';

export function useUserVolume(preview = 1) {
  const state = useState(() => (musicSupported ? audio().getUserVolume() : preview));
  const set = state[1];
  useEffect(() => {
    if (!musicSupported) return;
    set(audio().getUserVolume());
    return audio().onUserVolume(() => set(audio().getUserVolume()));
  }, [set]);
  return state;
}
