// Find the pairs: 30 cards face down, two are turned over at a time. A pair is kept and its finder goes on
import type { Act, Side } from '../../data/rooms';
import { chance, shuffle } from './chance';

export const WIDE = 5;
export const TALL = 6;
export const PAIRS = (WIDE * TALL) / 2; // 15, an odd number: there is always a winner
export const deckOf = (seed: number) => shuffle(Array.from({ length: PAIRS * 2 }, (_, i) => i >> 1), chance(seed));
export type PairsState = {
  owner: (Side | null)[]; // of each card
  open: number | null; // the first of two, waiting for the second
  missed: [number, number] | null; // the last two, if they were different and nothing has been turned since
  turn: Side;
  found: [number, number];
  winner: Side | null;
};
export function pairsState(acts: Act[], deck: number[], starter: Side): PairsState {
  const st: PairsState = { owner: deck.map(() => null), open: null, missed: null, turn: starter, found: [0, 0], winner: null };
  for (const { s, a } of acts) {
    const c = Number(a.c);
    if (st.winner !== null || s !== st.turn || !(c in deck) || st.owner[c] !== null || c === st.open) continue;
    st.missed = null;
    if (st.open === null) {
      st.open = c;
      continue;
    }
    const first = st.open;
    st.open = null;
    if (deck[first] !== deck[c]) {
      st.missed = [first, c];
      st.turn = (1 - s) as Side;
      continue;
    }
    st.owner[first] = st.owner[c] = s;
    st.found[s]++;
    if (st.found[0] + st.found[1] === PAIRS) st.winner = st.found[0] > st.found[1] ? 0 : 1;
  }
  return st;
}
