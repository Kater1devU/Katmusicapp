// YouTube Shorts (29/12, Kat). The lists come from YouTube's own search with its "Shorts" filter, and from the row of
// Shorts that YouTube puts behind one that is being watched; the video is the same 360p file with picture and sound that
// songs are played from (ytmusic.ts getClip). Read straight from the answer rather than through the library's classes:
// YouTube draws the same card in three ways, and a card that is not known is then only skipped.
import { cacheSet, kvGet, kvSet } from '../data/db';
import { useSyncExternalStore } from 'react';
import { log as note } from '../data/applog';
import { LITE } from '../data/lite';
import { desktop } from '../desktop/bridge';
import { ytmusic } from './lazy';
import type { ClipInfo } from './ytmusic';

export type Short = { id: string; title: string; by?: string; views?: string; thumb: string };
type Batch = { items: Short[]; more?: string };

const ID = /^[A-Za-z0-9_-]{11}$/;
// upright, as it is shown here; a video that has none answers "not found" and the one from the list is used
export const poster = (id: string) => `https://i.ytimg.com/vi/${id}/oardefault.jpg`;
const words = (x: any): string => (typeof x === 'string' ? x : x?.content ?? x?.simpleText ?? (Array.isArray(x?.runs) ? x.runs.map((r: any) => r?.text ?? '').join('') : '')) || '';
const lastUrl = (list: any): string | undefined => (Array.isArray(list) ? [...list].reverse().find((s) => typeof s?.url === 'string')?.url : undefined);

// every object in the answer, until `take` says it has read this one
function walk(node: any, take: (key: string, v: any) => boolean, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 80) return;
  if (Array.isArray(node)) {
    for (const v of node) walk(v, take, depth + 1);
    return;
  }
  for (const key of Object.keys(node)) {
    const v = node[key];
    if (v && typeof v === 'object' && !take(key, v)) walk(v, take, depth + 1);
  }
}

export function readShorts(data: any, sequence = false): Batch {
  const items: Short[] = [];
  let more: string | undefined;
  const add = (id: unknown, title: string, thumb?: string, extra?: Partial<Short>) => {
    if (typeof id !== 'string' || !ID.test(id) || items.some((x) => x.id === id)) return;
    items.push({ id, title: title.trim(), thumb: thumb ?? poster(id), ...extra });
  };
  walk(data, (key, v) => {
    if (key === 'shortsLockupViewModel') {
      const id = v.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ?? String(v.entityId ?? '').replace(/^shorts-shelf-item-/, '');
      const o = v.overlayMetadata ?? {};
      add(id, words(o.primaryText), lastUrl(v.thumbnail?.sources ?? v.thumbnailViewModel?.thumbnailViewModel?.image?.sources), { views: words(o.secondaryText) || undefined });
      return true;
    }
    if (key === 'reelItemRenderer') {
      add(v.videoId, words(v.headline), lastUrl(v.thumbnail?.thumbnails), { views: words(v.viewCountText) || undefined });
      return true;
    }
    if (key === 'lockupViewModel') {
      if (/SHORT/.test(String(v.contentType))) add(v.contentId, words(v.metadata?.lockupMetadataViewModel?.title), lastUrl(v.contentImage?.thumbnailViewModel?.image?.sources));
      return true;
    }
    if (key === 'videoRenderer') {
      if (v.navigationEndpoint?.reelWatchEndpoint) add(v.videoId, words(v.title), lastUrl(v.thumbnail?.thumbnails), { by: words(v.ownerText) || undefined, views: words(v.shortViewCountText) || undefined });
      return true;
    }
    if (sequence && key === 'reelWatchEndpoint') {
      add(v.videoId, '', lastUrl(v.thumbnail?.thumbnails));
      return true;
    }
    // the last one is the list's own: chips and shelves put theirs before it
    if (key === 'continuationCommand' && typeof v.token === 'string') more = v.token;
    return false;
  });
  return { items, more };
}

// an answer without anything known in it: which kinds of cards it had, for the log
function kinds(data: any): string {
  const n: Record<string, number> = {};
  walk(data, (key) => {
    if (/(Renderer|ViewModel|Endpoint)$/.test(key)) n[key] = (n[key] ?? 0) + 1;
    return false;
  });
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, c]) => `${k}×${c}`).join(' ') || `keys ${Object.keys(data ?? {}).join(',').slice(0, 120)}`;
}

const b64 = (bytes: number[]) => encodeURIComponent(btoa(String.fromCharCode(...bytes)));
const ONLY_SHORTS = b64([0x12, 0x02, 0x10, 0x09]); // the search filter "Shorts"
// "what comes after this one": its id, five at a time, and two marks YouTube's own page sends with it
export const after = (id: string) => b64([0x0a, 11, ...[...id].map((c) => c.charCodeAt(0)), 0x2a, 0x02, 0x18, 0x05, 0x50, 0x19]);

export async function searchShorts(query: string, more?: string): Promise<Batch> {
  const t0 = Date.now();
  const res: any = await ytmusic().browse('shorts search', 10000, (yt) => yt.actions.execute('/search', more ? { continuation: more } : { query, params: ONLY_SHORTS }));
  const r = readShorts(res?.data);
  note('music', `shorts: search${more ? ' (more)' : ''} gave ${r.items.length} in ${Date.now() - t0} ms${r.items.length ? '' : ` · ${kinds(res?.data)}`} · src/music/shorts.ts`);
  return r;
}
export async function shortsAfter(id: string, more?: string): Promise<Batch> {
  const t0 = Date.now();
  const res: any = await ytmusic().browse('shorts sequence', 10000, (yt) => yt.actions.execute('/reel/reel_watch_sequence', { sequenceParams: more ?? after(id) }));
  const r = readShorts(res?.data, true);
  note('music', `shorts: the row after one gave ${r.items.length} in ${Date.now() - t0} ms${r.items.length ? '' : ` · ${kinds(res?.data)}`}`);
  return { ...r, items: r.items.filter((x) => x.id !== id) };
}

// ---- links: kept while they are good, one question at a time for each video
const GOOD = 3 * 3600 * 1000;
const links = new Map<string, { at: number; job: Promise<ClipInfo>; done?: ClipInfo }>();
export function linkOf(id: string, hard = false): Promise<ClipInfo> {
  const was = links.get(id);
  if (was && !hard && Date.now() - was.at < GOOD) return was.job;
  const one: { at: number; job: Promise<ClipInfo>; done?: ClipInfo } = { at: Date.now(), job: ytmusic().getClip(id, hard) };
  links.delete(id);
  links.set(id, one);
  if (links.size > 40) links.delete(links.keys().next().value as string);
  one.job.then(
    (r) => void (one.done = r),
    () => links.get(id) === one && links.delete(id)
  );
  return one.job;
}
export const readyLink = (id: string): ClipInfo | undefined => {
  const l = links.get(id);
  return l && Date.now() - l.at < GOOD ? l.done : undefined;
};
export const dropLink = (id: string) => void links.delete(id);

// ---- what has been shown (not shown twice), and the ones kept with the heart. On this device only
const SEEN = 'shorts.seen';
const KEPT = 'shorts.kept';
let seen: string[] | null = null;
const seenList = () => (seen ??= kvGet<string[]>(SEEN) ?? []);
let saving: ReturnType<typeof setTimeout> | null = null;
export const wasSeen = (id: string) => seenList().includes(id);
export function markSeen(id: string) {
  const l = seenList();
  if (l.includes(id)) return;
  l.push(id);
  if (l.length > 600) l.splice(0, l.length - 600);
  if (saving) clearTimeout(saving);
  saving = setTimeout(() => cacheSet(SEEN, l), 2000); // not kvSet: nothing on screen reads it
}
export const keptShorts = (): Short[] => kvGet<Short[]>(KEPT) ?? [];
export const isKept = (id: string) => keptShorts().some((s) => s.id === id);
export function keepShort(s: Short, on: boolean) {
  const rest = keptShorts().filter((x) => x.id !== s.id);
  kvSet(KEPT, on ? [s, ...rest].slice(0, 300) : rest);
}

// ---- Shorts on or off (Settings), read by Home and the sidebar
const OFF = 'shorts.off';
const subs = new Set<() => void>();
let on: boolean | null = null;
const isOn = () => (on ??= !!desktop && !LITE && kvGet<boolean>(OFF) !== true); // light mode has none, nor has the phone (29/12, Kat)
const listen = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useShortsOn = () => useSyncExternalStore(listen, isOn);
export function setShortsOn(v: boolean) {
  on = v;
  cacheSet(OFF, !v);
  subs.forEach((f) => f());
}

// ---- a list that goes on: a topic's search, then the rows behind what was watched
export type Feed = { next(liked?: string): Promise<Short[]> };
export function openFeed(topic: { id: string; queries: string[] }): Feed {
  if (topic.id === 'kept') {
    let given = false;
    return {
      async next() {
        if (given) return [];
        given = true;
        return keptShorts();
      },
    };
  }
  const shown = new Set<string>();
  const runs = topic.queries.map((q) => ({ q, more: undefined as string | undefined, over: false }));
  let turn = 0;
  const fresh = (list: Short[]) => list.filter((s) => !shown.has(s.id) && !wasSeen(s.id));
  const give = (list: Short[]) => {
    list.forEach((s) => shown.add(s.id));
    return list;
  };
  return {
    async next(liked) {
      let failed: unknown = null;
      // what was watched to the end steers what comes: every other time
      if (liked && turn++ % 2 === 0) {
        const got = await shortsAfter(liked).catch((e) => ((failed = e), null));
        const l = fresh(got?.items ?? []);
        if (l.length) return give(l);
      }
      for (let go = 0; go < 3; go++) {
        const live = runs.filter((r) => !r.over).slice(0, 2);
        if (!live.length) break;
        const lists = await Promise.all(
          live.map(async (r) => {
            try {
              const got = await searchShorts(r.q, r.more);
              r.more = got.more;
              r.over = !got.more || !got.items.length;
              return fresh(got.items);
            } catch (e) {
              failed = e;
              r.over = true;
              return [];
            }
          })
        );
        const out: Short[] = [];
        for (let i = 0; i < 40; i++) for (const l of lists) if (l[i] && !out.some((x) => x.id === l[i].id)) out.push(l[i]);
        if (out.length) return give(out);
      }
      if (failed) {
        runs.forEach((r) => (r.over = false)); // asked again when the user wants to
        throw failed;
      }
      return [];
    },
  };
}
