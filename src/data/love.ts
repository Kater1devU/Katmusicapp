// "Days together" (Settings → Days together): the day it began and the two names, kept on the phone only.
// When it is set, she shows up next to him in the Blocks scenes, and the Love page counts the days.
import { useSyncExternalStore } from 'react';
import { kvGet, kvSet } from './db';

export type Love = { start: string /* YYYY-MM-DD */; me: string; you: string };

let cur: Love | null | undefined;
const subs = new Set<() => void>();
export function getLove(): Love | null {
  if (cur === undefined) cur = kvGet<Love>('love') ?? null;
  return cur;
}
export function setLove(l: Love | null) {
  cur = l;
  kvSet('love', l);
  subs.forEach((f) => f());
}
// another device changed it (data/sync)
export function reloadLove() {
  cur = undefined;
  subs.forEach((f) => f());
}
export function useLove(): Love | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    getLove
  );
}

const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
};
const dayNo = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
const today = () => {
  const n = new Date();
  return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
};
export function validDate(y: number, m: number, d: number) {
  if (!y || !m || !d || m < 1 || m > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return false;
  const t = today();
  return dayNo(y, m, d) <= dayNo(t.y, t.m, t.d);
}
// days together, counting the first day as day 1
export function daysTogether(start: string): number {
  const s = parse(start);
  const t = today();
  return dayNo(t.y, t.m, t.d) - dayNo(s.y, s.m, s.d) + 1;
}
// years, months and days since the start (calendar months)
export function together(start: string): { y: number; m: number; d: number } {
  const s = parse(start);
  const t = today();
  let y = t.y - s.y;
  let m = t.m - s.m;
  let d = t.d - s.d;
  if (d < 0) {
    m -= 1;
    d += new Date(t.y, t.m - 1, 0).getDate(); // days in last month
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  return { y, m, d };
}
// the next few days worth celebrating: round day counts and each anniversary
export type Milestone = { kind: 'days' | 'years'; n: number; date: Date; left: number };
export function nextMilestones(start: string, count = 4): Milestone[] {
  const s = parse(start);
  const t = today();
  const now = dayNo(t.y, t.m, t.d);
  const first = dayNo(s.y, s.m, s.d);
  const out: Milestone[] = [];
  for (const n of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000]) {
    const at = first + n - 1;
    if (at >= now) out.push({ kind: 'days', n, date: new Date(at * 86400000), left: at - now });
  }
  for (let yr = 1; yr <= 60; yr++) {
    const at = dayNo(s.y + yr, s.m, s.d);
    if (at >= now) out.push({ kind: 'years', n: yr, date: new Date(at * 86400000), left: at - now });
  }
  return out.sort((a, b) => a.left - b.left).slice(0, count);
}
// today's milestone, if today is one
export function celebrating(start: string): Milestone | null {
  const m = nextMilestones(start, 1)[0];
  return m && m.left === 0 ? m : null;
}
