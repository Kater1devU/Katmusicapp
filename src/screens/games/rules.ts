// Caro on a board of 15 by 15. The same as supabase/kat-games.sql, which has the last word when two devices play
export const N = 15;
export type Rule = 'open' | 'block2'; // block2: five with an enemy piece at both ends do not count
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

// the cells of five (or more) that the last move finished, or null
export function lineOf(moves: number[], rule: Rule): number[] | null {
  const n = moves.length;
  if (n < 9) return null;
  const who = new Int8Array(N * N); // 1: whoever moved last, 2: the other
  moves.forEach((c, i) => (who[c] = (n - 1 - i) % 2 === 0 ? 1 : 2));
  const c = moves[n - 1], x0 = c % N, y0 = Math.floor(c / N);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : who[y * N + x]);
  for (const [dx, dy] of DIRS) {
    const run = [c];
    let blocked = 0;
    for (const s of [1, -1]) {
      let x = x0 + dx * s, y = y0 + dy * s;
      while (at(x, y) === 1) {
        run.push(y * N + x);
        x += dx * s;
        y += dy * s;
      }
      if (at(x, y) === 2) blocked++;
    }
    if (run.length >= 5 && (rule === 'open' || blocked < 2)) return run;
  }
  return null;
}
