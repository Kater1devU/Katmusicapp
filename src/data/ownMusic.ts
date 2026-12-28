// The user's own music files (28/12, Kat: "add music from the phone"). A chosen file is copied next to the downloaded songs
// (data/downloads.ts), so everything that plays, lists or counts a downloaded song does the same with it, with no network,
// also after the original has been moved or deleted. Its id comes from what is in the file: the same file is never added
// twice, and it is the same song on another device that has it too.
// Works on the phone and on the computer (there: single files only).
import { Platform } from 'react-native';
import type { Track } from './mock';
import { log } from './applog';
import { addToPlaylist, dbChanged, dbSafe, getDownloadedTracks, playlistHas, saveTrackRow } from './db';
import { batchOf, beginBatch, dropOwn, endBatch, isDownloaded, isOwn, keepOwn, musicDir, stepBatch } from './downloads';
import { fromFileName, readTags, type Reader, type Tags } from './audioTags';

export type Picked = { uri: string; name: string };
export type Added = { added: Track[]; had: number; failed: number; stopped: boolean };
export const OWN_KEY = 'own:own'; // the batch, as CollectionScreen names its own page
export const canPickFolder = Platform.OS === 'android';
const MUSIC = /\.(mp3|m4a|m4b|aac|flac|ogg|oga|opus|wav|mka|webm|amr|3gp|mp4)$/i;

const fs = () => require('expo-file-system') as typeof import('expo-file-system');
const pause = () => new Promise((r) => setTimeout(r, 0));

export const getOwnTracks = (): Track[] => getDownloadedTracks(100000).filter((t) => isOwn(t.id));

// null: closed without choosing. Not copied by the picker itself: it would do that on the main thread, all files at once
export async function pickFiles(): Promise<Picked[] | null> {
  const { getDocumentAsync } = require('expo-document-picker') as typeof import('expo-document-picker');
  const r = await getDocumentAsync({ type: Platform.OS === 'web' ? ['audio/*', '.flac', '.opus', '.m4a'] : 'audio/*', multiple: true, copyToCacheDirectory: false });
  if (r.canceled || !r.assets) return null;
  return r.assets.map((a) => ({ uri: a.uri, name: a.name ?? '' }));
}
// every music file in a folder and the folders in it
export async function pickFolder(): Promise<Picked[] | null> {
  const { Directory } = fs();
  let top: InstanceType<typeof Directory>;
  try {
    top = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return null;
    throw e;
  }
  const out: Picked[] = [];
  const nameOf = (uri: string) => {
    try {
      return decodeURIComponent(uri).split('/').filter(Boolean).pop() ?? '';
    } catch {
      return '';
    }
  };
  const look = async (d: InstanceType<typeof Directory>, deep: number) => {
    await pause(); // reading a folder holds the app for a moment
    for (const e of d.list()) {
      if (e instanceof Directory) {
        if (deep < 4) await look(e, deep + 1).catch(() => {});
      } else {
        const name = nameOf(e.uri);
        if (MUSIC.test(name)) out.push({ uri: e.uri, name });
      }
      if (out.length >= 3000) return;
    }
  };
  await look(top, 0);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

type AnyFile = InstanceType<ReturnType<typeof fs>['File']>;
function reader(f: AnyFile): { r: Reader; close: () => void } {
  if (Platform.OS === 'web') {
    const all = f.bytesSync();
    return { r: { size: all.length, read: (at, n) => all.subarray(Math.max(0, at), Math.max(0, at + n)) }, close: () => {} };
  }
  const h = f.open(fs().FileMode.ReadOnly);
  const size = f.size ?? 0;
  return {
    r: {
      size,
      read: (at, n) => {
        const from = Math.max(0, at);
        const len = Math.min(n, size - from);
        if (len <= 0) return new Uint8Array(0);
        h.offset = from;
        return h.readBytesSync(len);
      },
    },
    close: () => h.close(),
  };
}
// size and three pieces of the sound itself: renaming the file or editing its tags at the front does not change much of it
function idOf(r: Reader): string {
  let a = 0x811c9dc5;
  let b = 5381;
  const put = (x: number) => {
    a = Math.imul(a ^ x, 0x01000193);
    b = (Math.imul(b, 33) + x) | 0;
  };
  for (const part of [0.3, 0.6, 0.9]) for (const x of r.read(Math.floor(r.size * part), 8192)) put(x);
  return `own_${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${r.size.toString(36)}`;
}

async function saveCover(id: string, cover: Tags['cover']): Promise<string> {
  const { File } = fs();
  if (!cover) {
    // a note in one of six colours, kept once each
    const { COVERS } = require('./ownCovers') as typeof import('./ownCovers');
    const k = id.charCodeAt(5) % COVERS.length;
    const f = new File(musicDir(), `own_cover_${k}.png`);
    if (!f.exists) f.write(Uint8Array.from(atob(COVERS[k]), (c) => c.charCodeAt(0)));
    return f.uri;
  }
  const f = new File(musicDir(), `${id}.${cover.type}`);
  f.write(cover.bytes);
  if (cover.bytes.length > 600e3) {
    // scans of several thousand pixels: too much for a list, the notification and the widget
    try {
      const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
      const small = await (await ImageManipulator.manipulate(f.uri).resize({ width: 1000 }).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.88 });
      const g = new File(musicDir(), `${id}_c.jpg`);
      if (g.exists) g.delete();
      await new File(small.uri).copy(g);
      f.delete();
      return g.uri;
    } catch (e) {
      log('music', `own file: the cover stays as it is (${String(e).slice(0, 80)})`);
    }
  }
  return f.uri;
}

async function addOne(p: Picked, n: number): Promise<{ track: Track; had: boolean } | null> {
  const { File } = fs();
  const name0 = `own_tmp_${Date.now()}_${n}`;
  const tmp = new File(musicDir(), name0);
  try {
    await new File(p.uri).copy(tmp);
    const { r, close } = reader(tmp);
    let tags: ReturnType<typeof readTags>;
    let id: string;
    try {
      tags = readTags(r);
      id = idOf(r);
    } finally {
      close();
    }
    if (!tags.kind) return null; // not music, or a kind the phone cannot play (wma, aiff...)
    if (isDownloaded(id)) {
      const track = getOwnTracks().find((t) => t.id === id);
      return track ? { track, had: true } : null;
    }
    const ext = tags.kind === 'other' ? /\.([a-z0-9]{2,5})$/i.exec(p.name)?.[1].toLowerCase() ?? 'mka' : tags.kind;
    const file = new File(musicDir(), `${id}.${ext}`);
    if (file.exists) file.delete();
    await tmp.move(file);
    const name = fromFileName(p.name);
    const track: Track = {
      id,
      title: tags.title ?? name.title,
      artist: tags.artist ?? (tags.title ? '' : name.artist ?? ''),
      album: tags.album,
      duration: Math.round(tags.duration),
      thumb: await saveCover(id, tags.cover),
      color: '#2A2A2A',
    };
    keepOwn(track, `${id}.${ext}`);
    return { track, had: false };
  } finally {
    // after a move `tmp` is the song itself: look for the old name
    try {
      const left = new File(musicDir(), name0);
      if (left.exists) left.delete();
    } catch {}
  }
}

// copies them one after another; the page shows how far it is (downloads.ts batches) and can stop it
export async function addOwn(picked: Picked[], playlist?: string): Promise<Added> {
  const out: Added = { added: [], had: 0, failed: 0, stopped: false };
  if (!picked.length || !beginBatch(OWN_KEY, picked.length)) return out;
  const t0 = Date.now();
  log('music', `own files: ${picked.length} chosen`);
  try {
    for (const f of musicDir().list()) if (f.name.startsWith('own_tmp_')) f.delete(); // the app was closed in the middle of one
  } catch {}
  const list = [...picked].reverse(); // the page shows the newest on top: the first of an album is copied last
  const got: Track[] = [];
  try {
    for (let i = 0; i < list.length; i++) {
      if (batchOf(OWN_KEY)?.cancelled) {
        out.stopped = true;
        break;
      }
      let r: Awaited<ReturnType<typeof addOne>> = null;
      try {
        r = await addOne(list[i], i);
        if (!r) log('music', `own file: not a music file that can be played: ${list[i].name}`);
      } catch (e) {
        log('error', `own file "${list[i].name}": ${String((e as Error)?.message ?? e).slice(0, 160)}`);
      }
      if (!r) out.failed++;
      else {
        if (r.had) out.had++;
        else out.added.push(r.track);
        got.push(r.track);
      }
      stepBatch(OWN_KEY, !!r);
      await pause();
    }
    if (playlist) for (const t of got.reverse()) if (!playlistHas(playlist, t.id)) addToPlaylist(playlist, t);
  } finally {
    endBatch(OWN_KEY);
  }
  log('music', `own files: ${out.added.length} added, ${out.had} already here, ${out.failed} failed, ${Math.round((Date.now() - t0) / 1000)} s`);
  return out;
}

export function renameOwn(t: Track, to: { title?: string; artist?: string }) {
  dbSafe(undefined, (d) => saveTrackRow(d, { ...t, ...to }));
  dbChanged();
}
// out of the app: the copy, its place in playlists and Liked Songs. The original on the phone is not touched
export function removeOwn(t: Track) {
  dbSafe(undefined, (d) =>
    d.withTransactionSync(() => {
      d.runSync('DELETE FROM playlist_tracks WHERE track_id = ?', [t.id]);
      d.runSync('DELETE FROM liked WHERE track_id = ?', [t.id]);
    })
  );
  if (t.thumb && !/own_cover_/.test(t.thumb)) {
    try {
      const f = new (fs().File)(t.thumb);
      if (/\/own_/.test(f.uri) && f.exists) f.delete();
    } catch {}
  }
  dropOwn(t);
  dbChanged();
  log('music', `own file removed: ${t.title}`);
}
