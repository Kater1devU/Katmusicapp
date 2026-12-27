// What this device has, for syncing (27/12). Nothing in the rest of the app has to know about it: from time to time the
// library is compared with what was last agreed with the server (sync_items), and what is different is noted with a time.
// The later change wins, on every device.
import { cacheGet, cacheSet, dbChanged, dbSafe, saveTrackRow } from '../db';
import type { Track } from '../mock';

export type Kind = 'liked' | 'playlist' | 'saved' | 'kv';
export type Item = { kind: Kind; id: string; data: Record<string, unknown>; changed_at: number; gone: boolean };
export type RemoteItem = Item & { seq: number };
export type TrackRow = { id: string; title: string; artist: string; album: string | null; duration: number; thumb: string | null };
export type Play = { played_at: number; track_id: string; secs: number | null; ctx: { kind?: string; id?: string; title?: string; thumb?: string | null } };
export type RemotePlay = Play & { seq: number };

// Settings that belong to the person, not to the device
const KV = ['love', 'profile', 'streak.frozen', 'streak.best', 'streak.border', 'streak.seenUnlock', 'frames.owned', 'collection.v1', 'recentHidden'];
const PROFILE = ['name', 'tag', 'avatarColor', 'wallColor']; // the pictures are files of one device

const hash = (s: string) => {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
};
const keyOf = (kind: string, id: string) => `${kind}\n${id}`;
// a picture that is a file of this device means nothing on another one
const webCover = (c: string | null) => (c && /^https?:/.test(c) ? c : null);
const kvValue = (key: string, v: unknown) => (key === 'profile' && v && typeof v === 'object' ? Object.fromEntries(PROFILE.map((k) => [k, (v as Record<string, unknown>)[k]]).filter(([, x]) => x != null)) : v);

// every thing on this device, with a short mark that changes when it does
type Here = { kind: Kind; id: string; mark: string; at: number };
type PlaylistRow = { id: string; title: string; description: string | null; cover: string | null; is_public: number; created_at: number; updated_at: number };
const LISTS = 'SELECT id, title, description, cover, is_public, created_at, updated_at FROM playlists';
const markOfList = (p: PlaylistRow, songs: string) => hash(JSON.stringify([p.title, p.description ?? '', webCover(p.cover) ?? '', p.is_public, songs]));

// null: could not be read (never taken for "everything was deleted")
function here(): Map<string, Here> | null {
  return dbSafe<Map<string, Here> | null>(null, (d) => {
    const out = new Map<string, Here>();
    const put = (h: Here) => out.set(keyOf(h.kind, h.id), h);
    for (const r of d.getAllSync<{ track_id: string; liked_at: number }>('SELECT track_id, liked_at FROM liked')) put({ kind: 'liked', id: r.track_id, mark: String(r.liked_at), at: r.liked_at });
    const songs = new Map<string, string[]>();
    for (const r of d.getAllSync<{ playlist_id: string; track_id: string; added_at: number }>('SELECT playlist_id, track_id, added_at FROM playlist_tracks ORDER BY playlist_id, position')) {
      const l = songs.get(r.playlist_id) ?? [];
      l.push(`${r.track_id}@${r.added_at}`);
      songs.set(r.playlist_id, l);
    }
    for (const p of d.getAllSync<PlaylistRow>(LISTS)) put({ kind: 'playlist', id: p.id, mark: markOfList(p, (songs.get(p.id) ?? []).join()), at: p.updated_at });
    for (const r of d.getAllSync<{ kind: string; id: string; title: string; subtitle: string; saved_at: number }>('SELECT kind, id, title, subtitle, saved_at FROM saved')) put({ kind: 'saved', id: `${r.kind}:${r.id}`, mark: hash(`${r.title}\n${r.subtitle}\n${r.saved_at}`), at: r.saved_at });
    for (const k of KV) {
      const v = cacheGet<unknown>(k);
      if (v) put({ kind: 'kv', id: k, mark: hash(JSON.stringify(kvValue(k, v.value)) ?? ''), at: v.at });
    }
    return out;
  });
}

type Known = { kind: Kind; id: string; mark: string; changed_at: number; gone: number; dirty: number };
const known = () => dbSafe<Map<string, Known> | null>(null, (d) => new Map(d.getAllSync<Known>('SELECT * FROM sync_items').map((k) => [keyOf(k.kind, k.id), k])));
const NOTE = 'INSERT OR REPLACE INTO sync_items (kind, id, mark, changed_at, gone, dirty) VALUES (?, ?, ?, ?, ?, ?)';

// Notes what has changed since the last look. Returns whether there is something to send
export function look(): boolean {
  const now = here();
  const was = now && known();
  if (!now || !was) return false;
  const t = Date.now();
  dbSafe(undefined, (d) =>
    d.withTransactionSync(() => {
      for (const [key, h] of now) {
        const k = was.get(key);
        if (k && !k.gone && k.mark === h.mark) continue;
        const at = !k ? h.at || t : k.gone && h.at > k.changed_at ? h.at : Math.max(t, k.changed_at + 1);
        d.runSync(NOTE, [h.kind, h.id, h.mark, at, 0, 1]);
      }
      for (const [key, k] of was) if (!k.gone && !now.has(key)) d.runSync(NOTE, [k.kind, k.id, '', Math.max(t, k.changed_at + 1), 1, 1]);
    })
  );
  return waiting() > 0;
}
export const waiting = () =>
  dbSafe(0, (d) => (d.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_items WHERE dirty = 1')?.n ?? 0) + (d.getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM play_history WHERE ${UNSENT}`)?.n ?? 0));

const T = 'title, artist, album, duration, thumb';
// what is sent of a thing
function dataOf(kind: Kind, id: string): Record<string, unknown> | null {
  return dbSafe<Record<string, unknown> | null>(null, (d) => {
    if (kind === 'liked') {
      const r = d.getFirstSync<{ liked_at: number } & TrackRow>(`SELECT l.liked_at, t.* FROM liked l JOIN tracks t ON t.id = l.track_id WHERE l.track_id = ?`, [id]);
      return r && { at: r.liked_at, track: { title: r.title, artist: r.artist, album: r.album, duration: r.duration, thumb: webCover(r.thumb) } };
    }
    if (kind === 'playlist') {
      const p = d.getFirstSync<PlaylistRow>(`${LISTS} WHERE id = ?`, [id]);
      if (!p) return null;
      const songs = d.getAllSync<TrackRow & { added_at: number }>(`SELECT t.id, ${T}, pt.added_at FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id WHERE pt.playlist_id = ? ORDER BY pt.position`, [id]);
      return { title: p.title, description: p.description, cover: webCover(p.cover), public: !!p.is_public, created: p.created_at, updated: p.updated_at, songs: songs.map((x) => ({ ...x, thumb: webCover(x.thumb) })) };
    }
    if (kind === 'saved') {
      const r = d.getFirstSync<{ title: string; subtitle: string; thumb: string | null; saved_at: number }>('SELECT title, subtitle, thumb, saved_at FROM saved WHERE kind = ? AND id = ?', [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]);
      return r && { title: r.title, subtitle: r.subtitle, thumb: webCover(r.thumb), at: r.saved_at };
    }
    const v = cacheGet<unknown>(id);
    return v && { v: kvValue(id, v.value) };
  });
}

// The next things to send, at most about a megabyte and a half at a time
export function outbox(): Item[] {
  const rows = dbSafe<Known[]>([], (d) => d.getAllSync<Known>('SELECT * FROM sync_items WHERE dirty = 1 ORDER BY changed_at LIMIT 200'));
  const out: Item[] = [];
  let size = 0;
  for (const k of rows) {
    const data = k.gone ? {} : dataOf(k.kind, k.id);
    if (!data) continue; // just deleted: the next look notes it
    size += JSON.stringify(data).length;
    if (out.length && size > 1_500_000) break;
    out.push({ kind: k.kind, id: k.id, data, changed_at: k.changed_at, gone: !!k.gone });
  }
  return out;
}
export function sent(items: Item[]) {
  // changed again while it was on the way: stays noted
  dbSafe(undefined, (d) => d.withTransactionSync(() => items.forEach((i) => d.runSync('UPDATE sync_items SET dirty = 0 WHERE kind = ? AND id = ? AND changed_at = ?', [i.kind, i.id, i.changed_at]))));
}

const track = (id: string, t: Partial<TrackRow>): Track => ({ id, title: t.title || '—', artist: t.artist ?? '', album: t.album ?? undefined, duration: t.duration ?? 0, thumb: t.thumb ?? undefined, color: '#2A2A2A' }) as Track;

// Things from another device. Returns what kinds of things really changed here
export function takeItems(items: RemoteItem[]): Set<Kind> {
  const touched = new Set<Kind>();
  const was = known();
  if (!was) throw new Error('db');
  const fresh = items.filter((i) => {
    const k = was.get(keyOf(i.kind, i.id));
    return !k || i.changed_at > k.changed_at;
  });
  if (!fresh.length) return touched;
  const done = dbSafe(false, (d) => {
    d.withTransactionSync(() => {
      for (const i of fresh) {
        const x = i.data as any; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (i.kind === 'liked') {
          if (i.gone) d.runSync('DELETE FROM liked WHERE track_id = ?', [i.id]);
          else {
            saveTrackRow(d, track(i.id, x.track ?? {}));
            d.runSync('INSERT OR REPLACE INTO liked (track_id, liked_at) VALUES (?, ?)', [i.id, Number(x.at) || i.changed_at]);
          }
        } else if (i.kind === 'playlist') {
          const own = d.getFirstSync<{ cover: string | null }>('SELECT cover FROM playlists WHERE id = ?', [i.id]);
          d.runSync('DELETE FROM playlist_tracks WHERE playlist_id = ?', [i.id]);
          if (i.gone) d.runSync('DELETE FROM playlists WHERE id = ?', [i.id]);
          else {
            // a cover picked from this device's own pictures stays
            const cover = x.cover ?? (own?.cover && !webCover(own.cover) ? own.cover : null);
            d.runSync('INSERT OR REPLACE INTO playlists (id, title, is_public, created_at, updated_at, cover, description) VALUES (?, ?, ?, ?, ?, ?, ?)', [i.id, x.title || 'Playlist', x.public === false ? 0 : 1, Number(x.created) || i.changed_at, Number(x.updated) || i.changed_at, cover, x.description ?? null]);
            (x.songs ?? []).forEach((s: TrackRow & { added_at: number }, n: number) => {
              saveTrackRow(d, track(s.id, s));
              d.runSync('INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)', [i.id, s.id, n, Number(s.added_at) || i.changed_at]);
            });
          }
        } else if (i.kind === 'saved') {
          const kind = i.id.slice(0, i.id.indexOf(':'));
          const id = i.id.slice(i.id.indexOf(':') + 1);
          if (i.gone) d.runSync('DELETE FROM saved WHERE kind = ? AND id = ?', [kind, id]);
          else d.runSync('INSERT OR REPLACE INTO saved (kind, id, title, subtitle, thumb, saved_at) VALUES (?, ?, ?, ?, ?, ?)', [kind, id, x.title ?? '', x.subtitle ?? '', x.thumb ?? null, Number(x.at) || i.changed_at]);
        } else if (KV.includes(i.id)) {
          if (i.gone) d.runSync('DELETE FROM kv WHERE key = ?', [i.id]);
          else cacheSet(i.id, i.id === 'profile' ? { ...(cacheGet<object>('profile')?.value ?? {}), ...(x.v ?? {}) } : (x.v ?? null));
        } else continue;
        touched.add(i.kind);
      }
    });
    return true;
  });
  if (!done) throw new Error('db');
  // as they stand here now: that is what the next look compares with
  const now = here();
  if (!now) throw new Error('db');
  dbSafe(undefined, (d) => d.withTransactionSync(() => fresh.forEach((i) => d.runSync(NOTE, [i.kind, i.id, now.get(keyOf(i.kind, i.id))?.mark ?? '', i.changed_at, now.has(keyOf(i.kind, i.id)) ? 0 : 1, 0]))));
  return touched;
}

// ---- the listening history: only ever added to. `sent`: the seconds that were sent (-1: sent without), empty = not yet
const UNSENT = '(sent IS NULL OR (secs IS NOT NULL AND secs > sent))';
export function playsToSend(limit = 400): { plays: Play[]; tracks: TrackRow[] } {
  return dbSafe<{ plays: Play[]; tracks: TrackRow[] }>({ plays: [], tracks: [] }, (d) => {
    const rows = d.getAllSync<{ played_at: number; track_id: string; secs: number | null; ctx_kind: string; ctx_id: string; ctx_title: string; ctx_thumb: string | null } & TrackRow>(
      `SELECT h.played_at, h.track_id, h.secs, h.ctx_kind, h.ctx_id, h.ctx_title, h.ctx_thumb, t.* FROM play_history h JOIN tracks t ON t.id = h.track_id WHERE ${UNSENT} ORDER BY h.played_at LIMIT ?`,
      [limit]
    );
    const tracks = new Map<string, TrackRow>();
    for (const r of rows) tracks.set(r.track_id, { id: r.track_id, title: r.title, artist: r.artist, album: r.album, duration: r.duration, thumb: webCover(r.thumb) });
    return { plays: rows.map((r) => ({ played_at: r.played_at, track_id: r.track_id, secs: r.secs, ctx: { kind: r.ctx_kind, id: r.ctx_id, title: r.ctx_title, thumb: webCover(r.ctx_thumb) } })), tracks: [...tracks.values()] };
  });
}
export function playsSent(plays: Play[]) {
  dbSafe(undefined, (d) => d.withTransactionSync(() => plays.forEach((p) => d.runSync('UPDATE play_history SET sent = ? WHERE played_at = ? AND track_id = ?', [p.secs ?? -1, p.played_at, p.track_id]))));
}
export function takePlays(plays: RemotePlay[], tracks: TrackRow[]): number {
  let n = 0;
  const ok = dbSafe(false, (d) => {
    d.withTransactionSync(() => {
      const missing = new Set(tracks.map((t) => t.id));
      for (const r of d.getAllSync<{ id: string }>(`SELECT id FROM tracks WHERE id IN (${[...missing].map(() => '?').join()})`, [...missing])) missing.delete(r.id);
      for (const t of tracks) if (missing.has(t.id)) saveTrackRow(d, track(t.id, t));
      for (const p of plays) {
        const own = d.getFirstSync<{ id: number; secs: number | null }>('SELECT id, secs FROM play_history WHERE played_at = ? AND track_id = ?', [p.played_at, p.track_id]);
        if (own) {
          if ((p.secs ?? -1) >= (own.secs ?? -1)) d.runSync('UPDATE play_history SET secs = ?, sent = ? WHERE id = ?', [p.secs, p.secs ?? -1, own.id]);
          continue;
        }
        d.runSync('INSERT INTO play_history (track_id, played_at, ctx_kind, ctx_id, ctx_title, ctx_thumb, secs, sent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [p.track_id, p.played_at, p.ctx.kind ?? 'search', p.ctx.id ?? '', p.ctx.title ?? '', p.ctx.thumb ?? null, p.secs, p.secs ?? -1]);
        n++;
      }
    });
    return true;
  });
  if (!ok) throw new Error('db');
  return n;
}

// anything of the person's own here?
export const hasLibrary = () => dbSafe(false, (d) => ['liked', 'playlists', 'saved', 'play_history'].some((t) => !!d.getFirstSync(`SELECT 1 FROM ${t} LIMIT 1`)));
// somebody else signs in on this device: what the last person had stays in that person's account, not here. Downloaded
// songs belong to the device and stay
export function empty() {
  const done = dbSafe(false, (d) => {
    d.withTransactionSync(() => {
      for (const t of ['liked', 'playlist_tracks', 'playlists', 'saved', 'play_history', 'sync_items']) d.runSync(`DELETE FROM ${t}`);
      for (const k of [...KV, 'avatar.frame', 'zyx.favGenres']) d.runSync('DELETE FROM kv WHERE key = ?', [k]);
      d.runSync("DELETE FROM kv WHERE key LIKE 'home:%'");
    });
    return true;
  });
  if (!done) throw new Error('db');
}

// another place: everything here counts as new again
export function forget() {
  dbSafe(undefined, (d) => {
    d.runSync('DELETE FROM sync_items');
    d.runSync('UPDATE play_history SET sent = NULL');
  });
}
export const redraw = dbChanged;
