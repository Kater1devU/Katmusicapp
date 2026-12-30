// Guess the song: both hear the same few seconds and pick the title out of four. Right counts, and quick counts more.
// The time is measured on each device from the moment its own sound starts, so a slow connection costs nobody points
import type { Act, Side } from '../../data/rooms';
import { chance, shuffle } from './chance';

export type Song = { i: string; t: string; a: string }; // short names: the list travels with the room
export type Question = Song & { from: number; options: Song[]; right: number }; // from: where in the song it starts, 0..1
export type Source = 'ours' | 'hot';
export type Pick = { p: number; ms: number }; // p: -1 = ran out of time
export const ASK = 8;
const SPARE = 6; // for songs that YouTube does not give to one of the two
export const TIME = 15000;

// "Tên bài (Official MV) | Ca sĩ" → "Tên bài": otherwise the look of the title gives it away
export const plainTitle = (t: string) =>
  (t.replace(/\s*[([【][^)\]】]*(official|m\/?v|audio|lyrics?|video|visuali[sz]er|live|karaoke|4k|hd)[^)\]】]*[)\]】]/gi, '').replace(/\s*[|｜].*$/, '').replace(/\s*-?\s*(official\s*(music\s*)?(video|mv|audio)|lyrics?\s*video)\s*$/i, '').trim() || t.trim()).slice(0, 80);
const same = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^\p{L}\p{N}]/gu, '');

export function questions(seed: number, lists: [Song[], Song[]]): Question[] {
  const next = chance(seed);
  const piles = lists.map((l) => shuffle(l, next));
  const pool: Song[] = [];
  const seen = new Set<string>();
  // one from each in turn, whoever begins: nobody knows more of the songs than the other
  const first = next() < 0.5 ? 0 : 1;
  for (let i = 0; i < piles[0].length || i < piles[1].length; i++)
    for (const p of [first, 1 - first]) {
      const s = piles[p][i];
      if (!s || seen.has(s.i) || seen.has(same(s.t))) continue;
      seen.add(s.i).add(same(s.t));
      pool.push(s);
    }
  if (pool.length < 4) return [];
  return pool.slice(0, ASK + SPARE).map((s) => {
    const others = shuffle(pool.filter((o) => o !== s), next).slice(0, 3);
    const options = shuffle([s, ...others], next);
    return { ...s, from: 0.2 + next() * 0.4, options, right: options.indexOf(s) };
  });
}
export const pointsOf = (q: Question, a: Pick | null) => (a && a.p === q.right ? 5 + Math.round(5 * (1 - Math.min(TIME, Math.max(0, a.ms)) / TIME)) : 0);

type One = { heard: [boolean | null, boolean | null]; picks: [Pick | null, Pick | null]; skip: boolean };
export type GuessState = {
  songs: [Song[] | null, Song[] | null];
  list: Question[] | null; // null: not everybody has handed in songs yet
  each: One[];
  now: number; // the question that is open; list.length: none is left
  nth: number; // its number among those that count, from 1
  last: number; // the one that was answered last
  points: [number, number];
  winner: 0 | 1 | 2 | null;
};
export function guessState(acts: Act[], seed: number, source: Source): GuessState {
  const songs: GuessState['songs'] = [null, source === 'hot' ? [] : null];
  const said = new Map<string, Record<string, unknown>>();
  for (const { s, a } of acts) {
    const k = String(a.k);
    if (k === 'songs') songs[s] ??= Array.isArray(a.list) ? (a.list as Song[]) : [];
    else if (!said.has(`${s}${k}`)) said.set(`${s}${k}`, a);
  }
  const st: GuessState = { songs, list: null, each: [], now: 0, nth: 1, last: 0, points: [0, 0], winner: null };
  if (!songs[0] || !songs[1]) return st;
  st.list = questions(seed, [songs[0], songs[1]]);
  let counted = 0;
  let open = false;
  for (const [n, q] of st.list.entries()) {
    const get = (s: Side) => {
      const r = said.get(`${s}r${n}`), a = said.get(`${s}a${n}`);
      return [r ? r.ok === 1 : null, a ? { p: Number(a.p), ms: Number(a.ms) } : null] as const;
    };
    const [r0, a0] = get(0), [r1, a1] = get(1);
    const one: One = { heard: [r0, r1], picks: [a0, a1], skip: r0 === false || r1 === false };
    st.each.push(one);
    if (open || counted === ASK) continue;
    if (one.skip) st.now = n + 1;
    else if (a0 && a1) {
      counted++;
      st.last = n;
      st.now = n + 1;
      st.points[0] += pointsOf(q, a0);
      st.points[1] += pointsOf(q, a1);
    } else open = true;
  }
  st.nth = counted + 1;
  if (!open && st.list.length) st.winner = st.points[0] === st.points[1] ? 2 : st.points[0] > st.points[1] ? 0 : 1;
  return st;
}
