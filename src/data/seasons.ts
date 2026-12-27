// Holidays of the block theme (27/12): on the right days the theme hangs up its decorations and something of the season
// is in the air. By itself, or set by hand (Appearance > Blocks). Tet and the moon festival follow the moon: their days
// come from the Vietnamese lunar calendar, worked out here (new moons and solar terms at UTC+7), so no list runs out.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { kvGet, kvSet } from './db';

export const SEASONS = ['tet', 'valentine', 'moon', 'halloween', 'xmas', 'newyear'] as const;
export type SeasonId = (typeof SEASONS)[number];
export type SeasonPick = 'auto' | 'off' | SeasonId;

// ---- the lunar calendar (Ho Ngoc Duc's method, after Jean Meeus)
const DR = Math.PI / 180;
function jd(d: number, m: number, y: number) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
// the day of the k-th new moon since 1900
function newMoon(k: number) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  let j = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * DR);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const N = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c = (0.1734 - 0.000393 * T) * Math.sin(M * DR) + 0.0021 * Math.sin(2 * DR * M);
  c += -0.4068 * Math.sin(N * DR) + 0.0161 * Math.sin(DR * 2 * N) - 0.0004 * Math.sin(DR * 3 * N);
  c += 0.0104 * Math.sin(DR * 2 * F) - 0.0051 * Math.sin(DR * (M + N)) - 0.0074 * Math.sin(DR * (M - N)) + 0.0004 * Math.sin(DR * (2 * F + M));
  c += -0.0004 * Math.sin(DR * (2 * F - M)) - 0.0006 * Math.sin(DR * (2 * F + N)) + 0.001 * Math.sin(DR * (2 * F - N)) + 0.0005 * Math.sin(DR * (2 * N + M));
  j += c - (-0.000278 + 0.000265 * T + 0.000262 * T2);
  return Math.floor(j + 0.5 + 7 / 24);
}
// which twelfth of its way round the sun is in at the start of a day
function sunAt(day: number) {
  const T = (day - 0.5 - 7 / 24 - 2451545) / 36525;
  const T2 = T * T;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  const DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(DR * M) + (0.019993 - 0.000101 * T) * Math.sin(DR * 2 * M) + 0.00029 * Math.sin(DR * 3 * M);
  const L = (((L0 + DL) % 360) + 360) % 360;
  return Math.floor(L / 30);
}
// the first day of the lunar month that holds the winter solstice of a year
function month11(y: number) {
  const k = Math.floor((jd(31, 12, y) - 2415021) / 29.530588853);
  const nm = newMoon(k);
  return sunAt(nm) >= 9 ? newMoon(k - 1) : nm;
}
export function lunar(date: Date): { d: number; m: number; leap: boolean } {
  const y = date.getFullYear();
  const day = jd(date.getDate(), date.getMonth() + 1, y);
  const k = Math.floor((day - 2415021.076998695) / 29.530588853);
  let start = newMoon(k + 1);
  if (start > day) start = newMoon(k);
  let a = month11(y);
  let b = a;
  if (a >= start) a = month11(y - 1);
  else b = month11(y + 1);
  const diff = Math.floor((start - a) / 29);
  let leap = false;
  let m = diff + 11;
  if (b - a > 365) {
    // a year of thirteen: the leap month is the first one in which the sun changes no twelfth
    const k0 = Math.floor((a - 2415021.076998695) / 29.530588853 + 0.5);
    let i = 1;
    let arc = sunAt(newMoon(k0 + 1));
    let last;
    do {
      last = arc;
      i++;
      arc = sunAt(newMoon(k0 + i));
    } while (arc !== last && i < 14);
    if (diff >= i - 1) {
      m = diff + 10;
      if (diff === i - 1) leap = true;
    }
  }
  if (m > 12) m -= 12;
  return { d: day - start + 1, m, leap };
}

export function seasonOn(date: Date): SeasonId | null {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const l = lunar(date);
  // from the day the Kitchen Gods leave to the seventh of the new year. Tet comes first where days meet (14/2)
  if (!l.leap && ((l.m === 12 && l.d >= 23) || (l.m === 1 && l.d <= 7))) return 'tet';
  if (!l.leap && l.m === 8 && l.d >= 9 && l.d <= 16) return 'moon';
  if (m === 2 && d >= 11 && d <= 14) return 'valentine';
  if (m === 10 && d >= 25) return 'halloween';
  if (m === 12 && d >= 12 && d <= 26) return 'xmas';
  if ((m === 12 && d >= 29) || (m === 1 && d <= 2)) return 'newyear';
  return null;
}

// ---- what is on now
const KEY = 'season';
const subs = new Set<() => void>();
let pick: SeasonPick | null = null;
let today = '';
let byDay: SeasonId | null = null;
export function seasonPick(): SeasonPick {
  if (pick == null) {
    const v = kvGet<SeasonPick>(KEY);
    pick = v === 'off' || SEASONS.includes(v as SeasonId) ? (v as SeasonPick) : 'auto';
  }
  return pick;
}
export function setSeasonPick(v: SeasonPick) {
  pick = v;
  kvSet(KEY, v);
  subs.forEach((f) => f());
}
function now(): SeasonId | null {
  const p = seasonPick();
  if (p === 'off') return null;
  if (p !== 'auto') return p;
  const d = new Date();
  const key = d.toDateString();
  if (key !== today) {
    today = key;
    byDay = seasonOn(d);
  }
  return byDay;
}
const listen = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const useSeason = () => useSyncExternalStore(listen, now);
export const useSeasonPick = () => useSyncExternalStore(listen, seasonPick);
// the day may have changed while the app was away
AppState.addEventListener('change', (s) => {
  if (s === 'active') subs.forEach((f) => f());
});

export const SEASON_ART: Record<SeasonId, number> = {
  tet: require('../../assets/seasons/tet.webp'),
  valentine: require('../../assets/seasons/valentine.webp'),
  moon: require('../../assets/seasons/moon.webp'),
  halloween: require('../../assets/seasons/halloween.webp'),
  xmas: require('../../assets/seasons/xmas.webp'),
  newyear: require('../../assets/seasons/newyear.webp'),
};
export const SEASON_RATIO = 490 / 1080; // height by width
// the picture is made for an upright phone: a wide screen has it several times side by side
export function seasonStrips(width: number) {
  const n = Math.max(1, Math.round(width / 460));
  return { n, w: width / n, h: (width / n) * SEASON_RATIO };
}
