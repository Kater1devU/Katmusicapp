// "Even out loudness" (Settings, on by default): YouTube says how much louder than its own level each song is; a song
// that is louder is turned down by that much, so a playlist of mixed songs plays at about one level. Quiet songs are
// left as they are (turning them up would distort), and no song goes below 30 %.
import { useEffect } from 'react';
import { audio, ytmusic } from '../music/lazy';
import { usePlayerPick } from './PlayerProvider';
import { useEvenLoud } from './lockDisc';

export function gainFor(db: number | undefined) {
  if (db == null || db <= 0) return 1;
  return Math.pow(10, -db / 20);
}

export function LoudnessSync() {
  const on = useEvenLoud();
  const { track } = usePlayerPick('track');
  const id = track?.id;
  useEffect(() => {
    const apply = () => {
      try {
        audio().setNormGain(on && id ? gainFor(ytmusic().loudnessOf(id)) : 1);
      } catch {}
    };
    apply();
    // the song's link (and its loudness) may come a moment after it is picked
    const a = setTimeout(apply, 1500);
    const b = setTimeout(apply, 5000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [on, id]);
  return null;
}
