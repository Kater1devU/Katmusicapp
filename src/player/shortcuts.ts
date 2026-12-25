// The two shortcuts behind a long press on the app icon (plugins/withKatShortcuts.js): kat://shuffle and kat://resume.
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { getPlaylists, getPlaylistTracks } from '../data/db';
import { usePlayerPick } from './PlayerProvider';

export function Shortcuts() {
  const { track, isPlaying, togglePlay, playTrack, shuffle, toggleShuffle } = usePlayerPick('track', 'isPlaying', 'togglePlay', 'playTrack', 'shuffle', 'toggleShuffle');
  const [want, setWant] = useState<'shuffle' | 'resume' | null>(null);
  useEffect(() => {
    const read = (url?: string | null) => {
      const m = url?.match(/^kat:\/\/(shuffle|resume)\b/);
      if (m) setWant(m[1] as 'shuffle' | 'resume');
    };
    Linking.getInitialURL().then(read).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => read(e.url));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!want || (want === 'resume' && track.id === 'none')) return;
    // a moment for the saved queue to come back first, so that it does not overwrite what starts here
    const id = setTimeout(() => {
      setWant(null);
      if (want === 'resume') {
        if (!isPlaying) togglePlay();
        return;
      }
      const list = [...getPlaylists()].sort((a, b) => b.count - a.count)[0]; // the biggest playlist
      const songs = list ? getPlaylistTracks(list.id) : [];
      if (!songs.length) return;
      if (!shuffle) toggleShuffle();
      playTrack(songs[Math.floor(Math.random() * songs.length)], songs, { kind: 'playlist', id: list.id, title: list.title });
    }, 1200);
    return () => clearTimeout(id);
  }, [want, track.id, isPlaying, shuffle, togglePlay, playTrack, toggleShuffle]);
  return null;
}
