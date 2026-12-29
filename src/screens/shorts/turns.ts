// Music and video take turns: the song stops when Shorts opens and goes on where it was when it closes; whichever of the two
// the user starts stops the other
import { useCallback, useEffect, useRef, useState } from 'react';
import { setPlayerStage } from '../../components/playerStage';
import { usePlayerPick } from '../../player/PlayerProvider';

export type Turns = { paused: boolean; setPaused: (v: boolean) => void; toggle: () => void; videoStarted: () => void };

export function useTurns(): Turns {
  const { isPlaying, loading, pause, togglePlay } = usePlayerPick('isPlaying', 'loading', 'pause', 'togglePlay');
  const [paused, setPaused] = useState(false);
  const resume = useRef(isPlaying || loading);
  const starting = useRef(loading); // a song that was still being fetched when the page opened
  const songOn = useRef(isPlaying);
  songOn.current = isPlaying;
  useEffect(() => {
    if (songOn.current) pause();
    setPlayerStage({ ambientOff: true }); // the scene behind is covered
    const song = togglePlay;
    return () => {
      setPlayerStage({ ambientOff: false });
      if (resume.current && !songOn.current) setTimeout(song, 150); // once the video has let go of the speaker
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!isPlaying) return;
    if (starting.current) {
      starting.current = false;
      pause();
      return;
    }
    resume.current = false; // the user started the song: it is theirs again
    setPaused(true);
  }, [isPlaying, pause]);
  const quiet = useCallback(() => {
    if (!songOn.current) return;
    resume.current = true;
    pause();
  }, [pause]);
  const toggle = useCallback(() => {
    setPaused((p) => {
      if (p) quiet();
      return !p;
    });
  }, [quiet]);
  // it was started on YouTube's own page
  const videoStarted = useCallback(() => {
    quiet();
    setPaused(false);
  }, [quiet]);
  return { paused, setPaused, toggle, videoStarted };
}
