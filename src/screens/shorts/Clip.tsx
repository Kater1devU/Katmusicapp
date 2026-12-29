// One short video: a plain <video> (Shorts are on computers only). The library's own web player leaves the errors of play() unhandled and
// keeps the file open after it is gone
import React, { useEffect, useRef } from 'react';
import { Easing, withTiming } from 'react-native-reanimated';
import { viaShell } from '../../desktop/bridge';
import type { ClipProps } from './types';

export function Clip({ uri, play, volume, fit, at, onReady, onFail, onWait }: ClipProps) {
  const box = useRef<HTMLVideoElement | null>(null);
  const cb = useRef({ onReady, onFail, onWait });
  cb.current = { onReady, onFail, onWait };
  const playing = useRef(play);
  playing.current = play;
  useEffect(() => {
    const v = box.current;
    if (!v) return;
    const on = (k: string, f: () => void) => v.addEventListener(k, f);
    on('loadeddata', () => cb.current.onReady());
    on('error', () => v.getAttribute('src') && cb.current.onFail(`${v.error?.code ?? ''} ${v.error?.message ?? ''}`.trim() || 'player'));
    on('waiting', () => playing.current && cb.current.onWait(true));
    on('playing', () => cb.current.onWait(false));
    on('timeupdate', () => {
      if (!(v.duration > 0)) return;
      const n = Math.min(1, v.currentTime / v.duration);
      at.value = n < at.value ? n : withTiming(n, { duration: 250, easing: Easing.linear });
    });
    v.src = viaShell(uri);
    return () => {
      v.pause();
      v.removeAttribute('src');
      v.load(); // gives the memory and the connection back now, not when the browser gets to it
    };
  }, [uri]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (box.current) box.current.volume = Math.max(0, Math.min(1, volume));
  }, [volume, uri]);
  useEffect(() => {
    const v = box.current;
    if (!v) return;
    if (play) v.play().catch((e: Error) => e?.name !== 'AbortError' && cb.current.onFail(String(e?.message ?? e)));
    else v.pause();
  }, [play, uri]);
  return <video ref={box} loop playsInline preload="auto" disablePictureInPicture style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', objectFit: fit }} />;
}
