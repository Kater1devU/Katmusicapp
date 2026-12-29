// What Shorts can be about
import { cacheSet, getTopArtists, kvGet } from '../../data/db';
import type { StringKey } from '../../i18n';

const TOPIC = 'shorts.topic';
const OWN = 'shorts.own';

export type Topic = { id: string; key?: StringKey; label?: string; queries: string[] };
export const TOPICS: Topic[] = [
  { id: 'you', key: 'shorts.t.you', queries: [] },
  { id: 'vina', key: 'shorts.t.vina', queries: ['vinahouse', 'nonstop vinahouse dj'] },
  { id: 'remix', key: 'shorts.t.remix', queries: ['nhạc remix tiktok', 'remix hot trend'] },
  { id: 'vpop', key: 'shorts.t.vpop', queries: ['nhạc việt hay', 'vpop'] },
  { id: 'funny', key: 'shorts.t.funny', queries: ['hài hước', 'funny moments'] },
  { id: 'game', key: 'shorts.t.game', queries: ['valorant highlights', 'gaming moments'] },
  { id: 'mine', key: 'shorts.t.mine', queries: ['minecraft', 'minecraft build'] },
  { id: 'pets', key: 'shorts.t.pets', queries: ['mèo dễ thương', 'cute cat dog'] },
  { id: 'anime', key: 'shorts.t.anime', queries: ['anime edit', 'anime'] },
  { id: 'food', key: 'shorts.t.food', queries: ['món ăn ngon', 'street food'] },
  { id: 'kept', key: 'shorts.t.kept', queries: [] },
];
// "For you": three of the artists played most lately, others each time it is opened
export function forYou(): string[] {
  const names = getTopArtists(60, 8).map((a) => a.artist.split(',')[0].trim()).filter(Boolean);
  for (let i = names.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [names[i], names[k]] = [names[k], names[i]];
  }
  return [...names.slice(0, 3), 'nhạc hot tiktok', 'vietnam trending'];
}
export const own = (): Topic[] => (kvGet<string[]>(OWN) ?? []).map((q) => ({ id: `own:${q}`, label: q, queries: [q] }));
export const startTopic = () => {
  const id = kvGet<string>(TOPIC) ?? 'you';
  return [...TOPICS, ...own()].find((x) => x.id === id && x.id !== 'kept') ?? TOPICS[0];
};
export const saveTopic = (id: string) => cacheSet(TOPIC, id);
// the four typed in last are kept
export const addOwn = (q: string) => cacheSet(OWN, [q, ...(kvGet<string[]>(OWN) ?? []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 4));
