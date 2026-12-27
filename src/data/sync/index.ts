// Keeps the devices of one person alike: library, playlists, history. Runs when the app opens, comes to the front, after
// something changed, and every few minutes; music never waits for it.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { log } from '../applog';
import { cacheGet, cacheSet, subscribeDb } from '../db';
import { reloadCollection } from '../collection';
import { reloadLove } from '../love';
import { call, CloudError, getPlace, getSession, signIn, signOut, type Place, type Trouble } from './cloud';
import { forget, look, outbox, playsSent, playsToSend, redraw, sent, takeItems, takePlays, waiting, type RemoteItem, type RemotePlay, type TrackRow } from './local';

export type SyncState = { email: string | null; busy: boolean; last: number; trouble: Trouble | null; left: number };
const read = (): SyncState => ({ email: getSession()?.email ?? null, busy: false, last: cacheGet<number>('sync.last')?.value ?? 0, trouble: null, left: 0 });
let state: SyncState | null = null;
const subs = new Set<() => void>();
const get = () => (state ??= read());
function set(p: Partial<SyncState>) {
  state = { ...get(), ...p };
  subs.forEach((f) => f());
}
export const useSync = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    get
  );
// the library changed from outside (the player keeps the liked songs in memory)
const news = new Set<() => void>();
export const onSynced = (f: () => void) => (news.add(f), () => void news.delete(f));

const CURSOR = 'sync.cursor';
const breathe = () => new Promise((ok) => setTimeout(ok, 0)); // room for taps between two portions
let running = false;
let again = false;
export async function syncNow(): Promise<void> {
  if (!getSession()) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  set({ busy: true });
  let got = 0;
  let gave = 0;
  try {
    look();
    // fetch first: what changed later elsewhere is not to be overwritten
    let changed = false;
    for (;;) {
      const at = cacheGet<{ items: number; plays: number }>(CURSOR)?.value ?? { items: 0, plays: 0 };
      const r = await call<{ items: RemoteItem[]; plays: RemotePlay[]; tracks: TrackRow[]; more: boolean }>('kat_pull', { items_after: at.items, plays_after: at.plays, lim: 300 });
      look(); // changed here while waiting
      const kinds = takeItems(r.items);
      const n = takePlays(r.plays, r.tracks);
      got += n + kinds.size;
      changed ||= n > 0 || kinds.size > 0;
      cacheSet(CURSOR, { items: r.items.at(-1)?.seq ?? at.items, plays: r.plays.at(-1)?.seq ?? at.plays });
      if (kinds.has('kv')) {
        reloadLove();
        reloadCollection();
      }
      if (!r.more) break;
      await breathe();
    }
    if (changed) {
      redraw();
      news.forEach((f) => f());
    }
    for (;;) {
      const items = outbox();
      const { plays, tracks } = playsToSend();
      if (!items.length && !plays.length) break;
      set({ left: waiting() });
      await call('kat_push', { items, tracks, plays });
      sent(items);
      playsSent(plays);
      gave += items.length + plays.length;
      await breathe();
    }
    cacheSet('sync.last', Date.now());
    set({ busy: false, last: Date.now(), trouble: null, left: 0 });
    if (got || gave) log('ui', `sync: ${got} in, ${gave} out · src/data/sync`);
  } catch (e) {
    const why: Trouble = e instanceof CloudError ? e.why : 'server';
    set({ busy: false, trouble: why, email: getSession()?.email ?? null });
    if (why !== 'offline') log('ui', `sync stopped: ${why} ${(e as Error)?.message ?? e} · src/data/sync`);
  } finally {
    running = false;
    if (again) {
      again = false;
      soon(1500);
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function soon(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, ms);
}
let started = false;
export function startSync() {
  if (started) return;
  started = true;
  soon(3000);
  let t: ReturnType<typeof setTimeout> | null = null;
  subscribeDb(() => {
    // many small writes come together; only when there is something to send does it go to the network
    if (!getSession() || running || t) return;
    t = setTimeout(() => {
      t = null;
      if (getSession() && !running && look()) soon(1500);
    }, 4000);
  });
  AppState.addEventListener('change', (s) => s === 'active' && Date.now() - get().last > 30000 && soon(800));
  setInterval(() => AppState.currentState === 'active' && Date.now() - get().last > 170000 && void syncNow(), 60000);
}

const WHO = 'sync.who';
export async function connect(place: Place, email: string, password: string, fresh: boolean) {
  const s = await signIn(place, email, password, fresh);
  const who = `${place.url} ${s.id}`;
  if (cacheGet<string>(WHO)?.value !== who) {
    forget();
    cacheSet(CURSOR, { items: 0, plays: 0 });
    cacheSet(WHO, who);
  }
  set({ email: s.email, trouble: null, last: 0 });
  void syncNow();
}
export function disconnect() {
  signOut();
  set({ email: null, trouble: null, left: 0 });
}
export { getPlace };
