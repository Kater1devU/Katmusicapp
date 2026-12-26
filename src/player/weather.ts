// Real weather for the block room's window (Theme Studio → Blocks → "Real weather"): the city is looked up once with
// Open-Meteo's free geocoding, then the current weather is read every 30 minutes (no account, no key). Without a city,
// or offline, the window keeps its made-up weather.
import { useSyncExternalStore } from 'react';
import { kvGet, kvSet } from '../data/db';

export type City = { name: string; lat: number; lon: number };
export type RealWeather = 'clear' | 'cloud' | 'rain' | 'snow' | 'storm';

let city: City | null | undefined; // undefined: not read yet
let now: { w: RealWeather; at: number } | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

export function getCity(): City | null {
  if (city === undefined) city = kvGet<City>('weatherCity') ?? null;
  return city;
}
export function setCity(c: City | null) {
  city = c;
  now = null;
  kvSet('weatherCity', c);
  tell();
  if (c) refresh();
}

// WMO weather codes: https://open-meteo.com/en/docs
function fromCode(code: number): RealWeather {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 3 || code === 45 || code === 48) return 'cloud';
  return 'clear';
}

let busy = false;
async function refresh() {
  const c = getCity();
  if (!c || busy) return;
  busy = true;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=weather_code`);
    const j = (await r.json()) as { current?: { weather_code?: number } };
    const code = j.current?.weather_code;
    if (typeof code === 'number') {
      now = { w: fromCode(code), at: Date.now() };
      tell();
    }
  } catch {
    // offline: keep what we had (or the made-up weather)
  } finally {
    busy = false;
  }
}

export async function findCity(name: string): Promise<City | null> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=1&language=vi&format=json`);
  const j = (await r.json()) as { results?: { name: string; latitude: number; longitude: number; country?: string }[] };
  const hit = j.results?.[0];
  return hit ? { name: hit.country ? `${hit.name}, ${hit.country}` : hit.name, lat: hit.latitude, lon: hit.longitude } : null;
}

// the weather now, or null (no city / not known yet); asks again when it is older than 30 minutes
export function useRealWeather(): RealWeather | null {
  const v = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => now?.w ?? null
  );
  if (getCity() && (!now || Date.now() - now.at > 30 * 60_000)) setTimeout(refresh, 0);
  return v;
}
export function useCity(): City | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    getCity
  );
}
