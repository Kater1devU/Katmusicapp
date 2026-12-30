// Four in a row on a board of 7 by 6: a piece is dropped into a column and falls to the lowest free cell
import type { Act, Side } from '../../data/rooms';

export const COLS = 7;
export const ROWS = 6;
export type Drop = { c: number };
export type FourState = {
  at: { c: number; r: number; s: Side }[]; // r: 0 at the top
  tall: number[]; // how many pieces each column holds
  turn: Side;
  line: number[] | null; // cells r * COLS + c
  winner: 0 | 1 | 2 | null;
};

export function fourState(acts: Act[], starter: Side): FourState {
  const who = new Int8Array(COLS * ROWS).fill(-1);
  const st: FourState = { at: [], tall: Array(COLS).fill(0), turn: starter, line: null, winner: null };
  for (const { s, a } of acts) {
    const c = Number(a.c);
    if (st.winner !== null || s !== st.turn || !Number.isInteger(c) || c < 0 || c >= COLS || st.tall[c] >= ROWS) continue;
    const r = ROWS - 1 - st.tall[c]++;
    who[r * COLS + c] = s;
    st.at.push({ c, r, s });
    st.line = fourLine(who, c, r);
    if (st.line) st.winner = s;
    else if (st.at.length === COLS * ROWS) st.winner = 2;
    else st.turn = (1 - s) as Side;
  }
  return st;
}
// the cells of four (or more) through this one
function fourLine(who: Int8Array, c0: number, r0: number): number[] | null {
  const s = who[r0 * COLS + c0];
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const run = [r0 * COLS + c0];
    for (const k of [1, -1])
      for (let c = c0 + dc * k, r = r0 + dr * k; c >= 0 && c < COLS && r >= 0 && r < ROWS && who[r * COLS + c] === s; c += dc * k, r += dr * k) run.push(r * COLS + c);
    if (run.length >= 4) return run;
  }
  return null;
}
