// A few seconds of a song, apart from the music player: nothing of it shows up in the player, the history or on the lock
// screen, where the title would give it away
import type { AudioPlayer } from 'expo-audio';
import { log as note } from '../../data/applog';
import { viaShell } from '../../desktop/bridge';
import { audio } from '../../music/lazy';
import { resolveUrl } from '../../player/PlayerProvider';

export type Clip = { ready: Promise<boolean>; play: () => void; stop: () => void; drop: () => void };
const LONG = 25000; // a song that takes longer than this is skipped
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export function openClip(id: string, from: number): Clip {
  let p: AudioPlayer | null = null;
  let gone = false;
  let on = false;
  const volume = () => {
    if (p) p.volume = audio().getUserVolume();
  };
  let off = () => {};
  const load = async () => {
    const t0 = Date.now();
    const url = await Promise.race([resolveUrl(id), wait(LONG).then(() => Promise.reject(new Error('no link in time')))]);
    if (gone) return false;
    const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
    p = createAudioPlayer({ uri: viaShell(url) }, { updateInterval: 1000 });
    off = audio().onUserVolume(volume);
    volume();
    while (!gone && !p.isLoaded) {
      if (Date.now() - t0 > LONG) throw new Error('not loaded in time');
      await wait(80);
    }
    if (gone) return false;
    const d = Number.isFinite(p.duration) && p.duration > 0 ? p.duration : 0;
    // never the very end, where there may be nothing to hear
    await p.seekTo(d > 40 ? Math.min(d * from, d - 30) : 0);
    return !gone;
  };
  const ready = load().catch((e) => {
    note('ui', `guess: ${id} skipped: ${String((e as Error)?.message ?? e).split('\n')[0].slice(0, 140)} · src/screens/games/clip.ts`);
    return false;
  });
  return {
    ready,
    play() {
      if (gone || on || !p) return;
      on = true;
      volume();
      p.play();
    },
    stop() {
      if (on) p?.pause();
      on = false;
    },
    drop() {
      gone = true;
      off();
      try {
        p?.pause();
        p?.remove();
      } catch {}
      p = null;
    },
  };
}
