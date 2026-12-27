// expo-file-system for the computer version: the small part of it the app uses, on top of the shell's file access.
// metro.config.js puts this in the place of the real module when it builds for the web.
import { desktop, FILES } from './bridge';

const fs = () => {
  if (!desktop) throw new Error('no files in a plain web page');
  return desktop.fs;
};
type Part = string | File | Directory;
const relOf = (p: Part) => {
  const s = typeof p === 'string' ? p : p.uri;
  return s.startsWith(FILES) ? s.slice(FILES.length).split('/').map(decodeURIComponent).join('/') : s;
};
const join = (parts: Part[]) => parts.map(relOf).join('/').replace(/\/+/g, '/').replace(/\/$/, '');
const uriOf = (rel: string) => FILES + rel.split('/').map(encodeURIComponent).join('/');

class Entry {
  rel: string;
  constructor(...parts: Part[]) {
    this.rel = join(parts);
  }
  get uri() {
    return uriOf(this.rel);
  }
  get name() {
    return this.rel.split('/').pop() ?? '';
  }
  get exists() {
    return !!fs().stat(this.rel);
  }
  get size() {
    return fs().stat(this.rel)?.size ?? 0;
  }
  get parentDirectory() {
    return new Directory(this.rel.split('/').slice(0, -1).join('/'));
  }
  delete() {
    fs().remove(this.rel);
  }
}

export class File extends Entry {
  get extension() {
    const m = /\.[^.]+$/.exec(this.name);
    return m ? m[0] : '';
  }
  create(_o?: unknown) {
    fs().write(this.rel, '', false);
  }
  write(data: Uint8Array | string) {
    fs().write(this.rel, data, false);
  }
  textSync() {
    return new TextDecoder().decode(fs().read(this.rel));
  }
  async text() {
    return this.textSync();
  }
  bytesSync() {
    return fs().read(this.rel);
  }
  async bytes() {
    return this.bytesSync();
  }
  async arrayBuffer() {
    const b = this.bytesSync();
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  }
  base64Sync() {
    const b = this.bytesSync();
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async base64() {
    return this.base64Sync();
  }
  // a picture or video the user picked is a blob: address on the web, so copying out of one reads it
  async copy(to: File | Directory) {
    const dest = to instanceof Directory ? new File(to, this.name) : to;
    if (this.src) dest.write(new Uint8Array(await (await fetch(this.src)).arrayBuffer()));
    else fs().copy(this.rel, dest.rel);
  }
  async move(to: File | Directory) {
    const dest = to instanceof Directory ? new File(to, this.name) : to;
    fs().move(this.rel, dest.rel);
    this.rel = dest.rel;
  }
  // written piece by piece (songs being downloaded)
  open(_mode?: unknown) {
    const rel = this.rel;
    let first = true;
    return {
      offset: 0,
      size: 0,
      writeBytes(b: Uint8Array) {
        fs().write(rel, b, !first);
        first = false;
      },
      close() {},
    };
  }
  static async downloadFileAsync(url: string, to: File | Directory, _o?: unknown) {
    const dest = to instanceof Directory ? new File(to, url.split('?')[0].split('/').pop() || 'file') : to;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`download failed: ${r.status}`);
    dest.write(new Uint8Array(await r.arrayBuffer()));
    return dest;
  }
  private src: string | null;
  constructor(...parts: Part[]) {
    super(...parts);
    this.src = parts.length === 1 && typeof parts[0] === 'string' && /^(blob|data|https?):/.test(parts[0]) ? parts[0] : null;
  }
}

export class Directory extends Entry {
  create(_o?: unknown) {
    fs().mkdir(this.rel);
  }
  list(): (File | Directory)[] {
    return fs().list(this.rel).map((e) => (e.dir ? new Directory(this, e.name) : new File(this, e.name)));
  }
}

export const Paths = {
  get document() {
    return new Directory('document');
  },
  get cache() {
    return new Directory('cache');
  },
  get availableDiskSpace() {
    return Number.MAX_SAFE_INTEGER;
  },
};
export const FileMode = { ReadWrite: 'rw', ReadOnly: 'r', WriteOnly: 'w', Append: 'a', Truncate: 'wt' } as const;
