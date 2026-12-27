// Keeps the devices of one person alike: library, playlists, history. Runs when the app opens, comes to the front, after
// something changed, and every few minutes; music never waits for it.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { log } from '../applog';
import { cacheDel, cacheGet, cacheSet, dbChanged, subscribeDb } from '../db';
import { reloadCollection } from '../collection';
import { reloadLove } from '../love';
import { updateProfile } from '../profile';
import { call, CloudError, getPlace, getSession, signIn, signInWithCode, signOut, type Place, type Trouble } from './cloud';
import { askGoogle, lateTicket } from './google';
import { empty, forget, hasLibrary, look, outbox, playsSent, playsToSend, redraw, sent, takeItems, takePlays, waiting, type RemoteItem, type RemotePlay, type TrackRow } from './local';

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

// somebody signed out, or somebody else signed in: the player stops and its queue goes
const gone = new Set<() => void>();
export const onLeft = (f: () => void) => (gone.add(f), () => void gone.delete(f));

const CURSOR = 'sync.cursor';
const breathe = () => new Promise((ok) => setTimeout(ok, 0)); // room for taps between two portions
let running = false;
let left = false; // signed out on purpose
let again = false;
export async function syncNow(): Promise<void> {
  const me = getSession()?.id;
  if (!me) return;
  // signed out (or somebody else in) while waiting for an answer: that answer is not for this library any more
  const same = () => {
    if (getSession()?.id !== me) throw new CloudError('expired');
  };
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
      same();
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
      same();
    }
    if (greet()) changed = true;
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
      same();
      sent(items);
      playsSent(plays);
      gave += items.length + plays.length;
      await breathe();
      same();
    }
    cacheSet('sync.last', Date.now());
    set({ busy: false, last: Date.now(), trouble: null, left: 0 });
    if (got || gave) log('ui', `sync: ${got} in, ${gave} out · src/data/sync`);
  } catch (e) {
    const why: Trouble = e instanceof CloudError ? e.why : 'server';
    const now = getSession();
    if (left || (now && now.id !== me)) return set({ busy: false });
    set({ busy: false, trouble: why, email: now?.email ?? null });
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
  const s = getSession();
  if (s && !cacheGet(EMAIL)) cacheSet(EMAIL, s.email);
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

// Who this device belongs to. The first account takes over what is here already; any later one gets only its own things
const WHO = 'sync.who';
const EMAIL = 'sync.email';
export const lastEmail = () => (cacheGet(WHO) ? (cacheGet<string>(EMAIL)?.value ?? '') : '');
export const willMerge = () => !cacheGet(WHO) && hasLibrary();
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

// A name for somebody who has none yet: known only once the account's own things are here, so it waits for them
const HELLO = 'sync.hello';
type Hello = { name: string; picture: string | null };
type Known = { name?: string; tag?: string; avatar?: string };
const tagOf = (email: string) => email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'kat';
function greet() {
  const h = cacheGet<Hello>(HELLO)?.value;
  const s = getSession();
  if (!h || !s) return false;
  cacheDel(HELLO);
  const p = cacheGet<Known>('profile')?.value ?? {};
  updateProfile({ name: p.name || h.name || s.email.split('@')[0], tag: p.tag || tagOf(s.email), ...(p.avatar || !h.picture ? null : { avatar: h.picture }) });
  return true;
}

// a password. name: only for a new account
export async function connect(place: Place, email: string, password: string, fresh: boolean, name = '', onIn?: () => void) {
  const s = await signIn(place, email, password, fresh);
  await enter(place, s, onIn, () => fresh && updateProfile({ name: name.trim() || s.email.split('@')[0], tag: cacheGet<Known>('profile')?.value?.tag || tagOf(s.email) }));
}
// Google. false: the person changed their mind
export async function connectGoogle(place: Place, onIn?: () => void, late = false) {
  const t = await (late ? lateTicket() : askGoogle(place));
  if (!t) return false;
  const { session, name, picture } = await signInWithCode(place, t.code, t.verifier);
  await enter(place, session, onIn, () => cacheSet(HELLO, { name, picture }));
  return true;
}
async function enter(place: Place, s: { id: string; email: string }, onIn: (() => void) | undefined, meet: () => void) {
  for (let i = 0; running && i < 60; i++) await wait(50); // what was on its way for the last account
  left = false;
  const who = `${place.url} ${s.id}`;
  const was = cacheGet<string>(WHO)?.value;
  if (was !== who) {
    if (was) {
      empty();
      gone.forEach((f) => f());
      reloadLove();
      reloadCollection();
      dbChanged();
      news.forEach((f) => f());
    }
    forget();
    cacheSet(CURSOR, { items: 0, plays: 0 });
    cacheSet('sync.last', 0);
    set({ last: 0 });
    cacheSet(WHO, who);
  }
  cacheSet(EMAIL, s.email);
  meet();
  onIn?.();
  const first = syncNow();
  // the account's library comes first, so that the app does not open empty. Not for long, though
  await Promise.race([first, wait(6000)]);
  set({ email: s.email, trouble: get().trouble === 'expired' ? null : get().trouble });
}
export function disconnect() {
  left = true;
  signOut();
  gone.forEach((f) => f());
  set({ email: null, trouble: null, left: 0 });
}
// before signing out: sends what is still only here. Returns how much could not be sent
export async function flush(): Promise<number> {
  const end = Date.now() + 8000;
  look();
  while (Date.now() < end && (running || waiting())) {
    if (!running) await Promise.race([syncNow(), wait(end - Date.now())]);
    if (get().trouble) break;
    await wait(100);
  }
  return waiting();
}
export { getPlace };
