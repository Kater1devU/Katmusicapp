// The home screen widget's song. pushWidget is called by the player at the moment the song changes, next to the
// notification's update: with Kat in the background React may hold its renders back and timers sleep, so a widget fed
// from an effect kept the old name and cover while the new song was already playing (26/12).
import { thumbCandidates } from '../components/Cover';
import { getMinutesToday } from '../data/db';
import { getStreak } from '../data/streak';
import type { Translate } from '../i18n';
import { katLock } from './lockDisc';

type Song = { id?: string; title?: string; artist?: string; thumb?: string };
let say: Translate | null = null;
export const setWidgetWords = (t: Translate) => {
  say = t;
};

// today's listening time and the streak, after the artist
function todayLine() {
  if (!say) return '';
  const m = getMinutesToday();
  const s = getStreak().current;
  const time = m < 60 ? say('widget.min', { n: m }) : say('widget.hm', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') });
  return `${say('widget.today', { time })}${s >= 2 ? ` · 🔥${s}` : ''}`;
}

export function pushWidget(song: Song | null | undefined) {
  if (!katLock?.setWidgetTrack || !song?.id || song.id === 'none') return;
  let today = '';
  try {
    today = todayLine();
  } catch {}
  try {
    const cover = song.thumb ? thumbCandidates(song.thumb, 300)[0] ?? song.thumb : '';
    katLock.setWidgetTrack(song.title ?? '', [song.artist, today].filter(Boolean).join(' · '), cover);
  } catch {}
}
