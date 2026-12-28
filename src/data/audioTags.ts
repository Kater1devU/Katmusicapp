// What a music file says about itself: title, artist, album, cover, length. For the user's own files (data/ownMusic.ts).
// Reads only the parts it needs: a phone may be given a hundred files at once.
// mp3 (ID3v1, 2.2, 2.3, 2.4), m4a / mp4, flac, ogg and opus, wav.
export type Reader = { size: number; read: (at: number, length: number) => Uint8Array };
export type Tags = { title?: string; artist?: string; album?: string; duration: number; cover?: { bytes: Uint8Array; type: 'jpg' | 'png' | 'webp' } };

const MAX_COVER = 12e6;
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b: Uint8Array, i: number) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const safe7 = (b: Uint8Array, i: number) => ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);
const ascii = (b: Uint8Array, i: number, n: number) => {
  let s = '';
  for (let k = i; k < i + n && k < b.length; k++) s += String.fromCharCode(b[k]);
  return s;
};

export function utf8(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; ) {
    const c = b[i++];
    let p = c;
    if (c >= 0xf0) p = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else if (c >= 0xe0) p = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else if (c >= 0xc0) p = ((c & 31) << 6) | (b[i++] & 63);
    s += p > 0x10ffff ? '\ufffd' : String.fromCodePoint(p);
  }
  return s;
}
const looksUtf8 = (b: Uint8Array) => {
  let high = false;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c < 128) continue;
    high = true;
    const n = c >= 0xf0 && c < 0xf5 ? 3 : c >= 0xe0 ? 2 : c >= 0xc2 && c < 0xe0 ? 1 : -1;
    if (n < 0) return false;
    for (let k = 1; k <= n; k++) if ((b[i + k] & 0xc0) !== 0x80) return false;
    i += n;
  }
  return high;
};
function utf16(b: Uint8Array, big: boolean): string {
  let s = '';
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(big ? (b[i] << 8) | b[i + 1] : (b[i + 1] << 8) | b[i]);
  return s;
}
// ID3: the first byte names the writing. Many programs write UTF-8 and call it Latin-1
function id3Text(kind: number, b: Uint8Array): string {
  if (kind === 1 || kind === 2) {
    if (b[0] === 0xff && b[1] === 0xfe) return utf16(b.subarray(2), false);
    if (b[0] === 0xfe && b[1] === 0xff) return utf16(b.subarray(2), true);
    return utf16(b, kind === 2);
  }
  return kind === 3 || looksUtf8(b) ? utf8(b) : ascii(b, 0, b.length);
}
const NUL = String.fromCharCode(0);
const clean = (s: string | undefined) => {
  // several values are kept apart by a zero
  const v = s
    ?.split(NUL)
    .map((x) => x.trim())
    .filter(Boolean)
    .join(', ');
  return v || undefined;
};
const picture = (bytes: Uint8Array): Tags['cover'] => {
  if (bytes.length < 200 || bytes.length > MAX_COVER) return undefined;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, type: 'jpg' };
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, type: 'png' };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return { bytes, type: 'webp' };
  return undefined;
};

// ---- mp3
function id3v2(f: Reader, out: Tags): number {
  const h = f.read(0, 10);
  if (ascii(h, 0, 3) !== 'ID3') return 0;
  const ver = h[3];
  const flags = h[5];
  const size = safe7(h, 6);
  const end = 10 + size + (flags & 16 ? 10 : 0);
  let b = f.read(10, Math.min(size, 20e6));
  const undo = (x: Uint8Array) => {
    const o = new Uint8Array(x.length);
    let n = 0;
    for (let i = 0; i < x.length; i++) {
      o[n++] = x[i];
      if (x[i] === 0xff && x[i + 1] === 0) i++;
    }
    return o.subarray(0, n);
  };
  if (flags & 128 && ver < 4) b = undo(b);
  let p = 0;
  if (flags & 64 && ver > 2) p = ver === 4 ? safe7(b, 0) : u32(b, 0) + 4;
  const old = ver === 2;
  while (p + (old ? 6 : 10) < b.length && b[p]) {
    const id = ascii(b, p, old ? 3 : 4);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    let n = old ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5] : ver === 4 ? safe7(b, p + 4) : u32(b, p + 4);
    // iTunes wrote 2.4 with ordinary numbers: when the next frame is not where it should be, read it that way
    if (ver === 4 && n > 127 && !/^[A-Z0-9]{4}$/.test(ascii(b, p + 10 + n, 4)) && b[p + 10 + n] !== 0) {
      const plain = u32(b, p + 4);
      if (p + 10 + plain <= b.length) n = plain;
    }
    const fl = old ? 0 : b[p + 9];
    p += old ? 6 : 10;
    if (n <= 0 || p + n > b.length) break;
    let d = b.subarray(p, p + n);
    p += n;
    if (ver === 4) {
      if (fl & 1) d = d.subarray(4);
      if (fl & 2) d = undo(d);
    }
    const text = () => clean(id3Text(d[0], d.subarray(1)));
    if (id === 'TIT2' || id === 'TT2') out.title = text();
    else if (id === 'TPE1' || id === 'TP1') out.artist = text();
    else if ((id === 'TPE2' || id === 'TP2') && !out.artist) out.artist = text();
    else if (id === 'TALB' || id === 'TAL') out.album = text();
    else if (id === 'TLEN') out.duration = (Number(text()) || 0) / 1000;
    else if ((id === 'APIC' || id === 'PIC') && !out.cover) {
      const enc = d[0];
      let i = 1;
      if (old) i = 4;
      else while (i < d.length && d[i]) i++;
      if (!old) i++;
      i++; // what kind of picture
      if (enc === 1 || enc === 2) while (i + 1 < d.length && (d[i] || d[i + 1])) i += 2;
      else while (i < d.length && d[i]) i++;
      out.cover = picture(d.slice(i + (enc === 1 || enc === 2 ? 2 : 1)));
    }
  }
  return end;
}
function id3v1(f: Reader, out: Tags) {
  if (f.size < 128 || (out.title && out.artist)) return;
  const b = f.read(f.size - 128, 128);
  if (ascii(b, 0, 3) !== 'TAG') return;
  const get = (i: number) => {
    const d = b.subarray(i, i + 30);
    const n = d.indexOf(0);
    return clean(id3Text(0, n < 0 ? d : d.subarray(0, n)));
  };
  out.title ??= get(3);
  out.artist ??= get(33);
  out.album ??= get(63);
}
const RATES = [44100, 48000, 32000];
const KBPS1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBPS2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
function mp3Length(f: Reader, from: number): number {
  const b = f.read(from, 65536);
  for (let i = 0; i + 200 < b.length; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const v = (b[i + 1] >> 3) & 3; // 3: MPEG 1, 2: MPEG 2, 0: 2.5
    const layer = (b[i + 1] >> 1) & 3; // 1: layer III
    const br = b[i + 2] >> 4;
    const sr = (b[i + 2] >> 2) & 3;
    if (v === 1 || layer !== 1 || !br || br === 15 || sr === 3) continue;
    const rate = RATES[sr] / (v === 3 ? 1 : v === 2 ? 2 : 4);
    const kbps = (v === 3 ? KBPS1 : KBPS2)[br];
    const per = v === 3 ? 1152 : 576;
    const len = Math.floor(((per / 8) * kbps * 1000) / rate) + ((b[i + 2] >> 1) & 1);
    if (i + len + 1 < b.length && (b[i + len] !== 0xff || (b[i + len + 1] & 0xe0) !== 0xe0)) continue; // not a real one
    const mono = b[i + 3] >> 6 === 3;
    const x = i + 4 + (v === 3 ? (mono ? 17 : 32) : mono ? 9 : 17);
    const tag = ascii(b, x, 4);
    if ((tag === 'Xing' || tag === 'Info') && b[x + 7] & 1) return (u32(b, x + 8) * per) / rate;
    if (ascii(b, i + 36, 4) === 'VBRI') return (u32(b, i + 50) * per) / rate;
    return ((f.size - from - i) * 8) / (kbps * 1000);
  }
  return 0;
}

// ---- m4a, mp4
function boxes(f: Reader, from: number, to: number, each: (name: string, at: number, end: number) => void) {
  let p = from;
  for (let n = 0; p + 8 <= to && n < 4000; n++) {
    const h = f.read(p, 16);
    if (h.length < 8) return;
    let size = u32(h, 0);
    let head = 8;
    if (size === 1) {
      size = u32(h, 8) * 4294967296 + u32(h, 12);
      head = 16;
    } else if (size === 0) size = to - p;
    if (size < head) return;
    each(ascii(h, 4, 4), p + head, Math.min(p + size, to));
    p += size;
  }
}
function mp4(f: Reader, out: Tags) {
  const COPY = String.fromCharCode(0xa9);
  const meta = (at: number, end: number) => {
    const inner = ascii(f.read(at, 8), 4, 4) === 'hdlr' ? at : at + 4; // QuickTime leaves the version out
    boxes(f, inner, end, (n, a, e) => {
      if (n !== 'ilst') return;
      boxes(f, a, e, (key, a1, e1) => {
        boxes(f, a1, e1, (d, a2, e2) => {
          if (d !== 'data' || e2 - a2 < 9) return;
          const text = () => clean(utf8(f.read(a2 + 8, Math.min(e2 - a2 - 8, 4000))));
          if (key === COPY + 'nam') out.title ??= text();
          else if (key === COPY + 'ART') out.artist = text() ?? out.artist;
          else if (key === 'aART') out.artist ??= text();
          else if (key === COPY + 'alb') out.album ??= text();
          else if (key === 'covr' && !out.cover && e2 - a2 < MAX_COVER) out.cover = picture(f.read(a2 + 8, e2 - a2 - 8).slice());
        });
      });
    });
  };
  boxes(f, 0, f.size, (n, a, e) => {
    if (n !== 'moov') return;
    boxes(f, a, e, (m, a1, e1) => {
      if (m === 'mvhd') {
        const b = f.read(a1, 32);
        const big = b[0] === 1;
        const scale = u32(b, big ? 20 : 12);
        const len = big ? u32(b, 24) * 4294967296 + u32(b, 28) : u32(b, 16);
        if (scale) out.duration = len / scale;
      } else if (m === 'udta') boxes(f, a1, e1, (x, a2, e2) => x === 'meta' && meta(a2, e2));
      else if (m === 'meta') meta(a1, e1);
    });
  });
}

// ---- flac, ogg, opus: the same comments
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function fromBase64(s: string): Uint8Array {
  const o = new Uint8Array(Math.floor((s.length * 3) / 4));
  let n = 0;
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = B64.indexOf(s[i]);
    if (v < 0) continue;
    acc = ((acc << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      o[n++] = (acc >> bits) & 255;
    }
  }
  return o.subarray(0, n);
}
function flacPicture(b: Uint8Array): Tags['cover'] {
  let p = 4;
  p += 4 + u32(b, p);
  p += 4 + u32(b, p);
  p += 16;
  return picture(b.slice(p + 4, p + 4 + u32(b, p)));
}
function comments(b: Uint8Array, out: Tags) {
  let p = 4 + u32le(b, 0);
  const n = u32le(b, p);
  p += 4;
  for (let i = 0; i < n && p + 4 <= b.length; i++) {
    const len = u32le(b, p);
    const d = b.subarray(p + 4, p + 4 + len);
    p += 4 + len;
    const eq = d.indexOf(61);
    if (eq < 1) continue;
    const key = ascii(d, 0, eq).toUpperCase();
    const val = () => clean(utf8(d.subarray(eq + 1)));
    if (key === 'TITLE') out.title ??= val();
    else if (key === 'ARTIST') out.artist = [out.artist, val()].filter(Boolean).join(', ') || undefined;
    else if (key === 'ALBUM') out.album ??= val();
    else if (key === 'METADATA_BLOCK_PICTURE' && !out.cover) out.cover = flacPicture(fromBase64(ascii(d, eq + 1, d.length)));
  }
}
function flac(f: Reader, from: number, out: Tags) {
  let p = from + 4;
  for (let i = 0; i < 200; i++) {
    const h = f.read(p, 4);
    if (h.length < 4) return;
    const kind = h[0] & 127;
    const len = (h[1] << 16) | (h[2] << 8) | h[3];
    if (kind === 0) {
      const b = f.read(p + 4, 34);
      const rate = (b[10] << 12) | (b[11] << 4) | (b[12] >> 4);
      const total = (b[13] & 15) * 4294967296 + u32(b, 14);
      if (rate) out.duration = total / rate;
    } else if (kind === 4) comments(f.read(p + 4, len), out);
    else if (kind === 6 && !out.cover && len < MAX_COVER) out.cover = flacPicture(f.read(p + 4, len));
    p += 4 + len;
    if (h[0] & 128) return;
  }
}
function ogg(f: Reader, out: Tags) {
  // the first two packets of the first stream: what it is, and the comments (with a cover they fill many pages)
  const packets: Uint8Array[] = [];
  let parts: Uint8Array[] = [];
  let p = 0;
  let serial = -1;
  let rate = 0;
  let skip = 0;
  while (packets.length < 2 && p < 16e6) {
    const h = f.read(p, 27 + 255);
    if (ascii(h, 0, 4) !== 'OggS') break;
    const segs = h[26];
    const sn = u32le(h, 14);
    if (serial < 0) serial = sn;
    let at = p + 27 + segs;
    let run = 0;
    for (let i = 0; i < segs; i++) {
      run += h[27 + i];
      if (h[27 + i] === 255 && i < segs - 1) continue;
      if (sn === serial && packets.length < 2) {
        parts.push(f.read(at, run).slice());
        if (h[27 + i] < 255) {
          const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
          let o = 0;
          for (const x of parts) {
            all.set(x, o);
            o += x.length;
          }
          packets.push(all);
          parts = [];
        }
      }
      at += run;
      run = 0;
    }
    p = at;
  }
  const [a, b] = packets;
  if (!a) return;
  if (ascii(a, 0, 8) === 'OpusHead') {
    rate = 48000;
    skip = a[10] | (a[11] << 8);
    if (b && ascii(b, 0, 8) === 'OpusTags') comments(b.subarray(8), out);
  } else if (ascii(a, 1, 6) === 'vorbis') {
    rate = u32le(a, 12);
    if (b && ascii(b, 1, 6) === 'vorbis') comments(b.subarray(7), out);
  } else if (ascii(a, 1, 4) === 'FLAC') {
    rate = (a[27] << 12) | (a[28] << 4) | (a[29] >> 4);
    if (b && (b[0] & 127) === 4) comments(b.subarray(4), out);
  }
  // the length stands in the last page
  const n = Math.min(f.size, 65536);
  const z = f.read(f.size - n, n);
  for (let i = z.length - 27; i >= 0; i--) {
    if (z[i] !== 79 || ascii(z, i, 4) !== 'OggS' || u32le(z, i + 14) !== serial) continue;
    const g = u32le(z, i + 10) * 4294967296 + u32le(z, i + 6);
    if (rate && u32le(z, i + 10) !== 0xffffffff) {
      out.duration = Math.max(0, (g - skip) / rate);
      break;
    }
  }
}

// ---- wav
function wav(f: Reader, out: Tags) {
  let p = 12;
  let perSec = 0;
  for (let i = 0; i < 100 && p + 8 <= f.size; i++) {
    const h = f.read(p, 8);
    const id = ascii(h, 0, 4);
    const len = u32le(h, 4);
    if (id === 'fmt ') perSec = u32le(f.read(p + 8, 16), 8);
    else if (id === 'data') out.duration = perSec ? Math.min(len, f.size - p - 8) / perSec : 0;
    else if (id === 'LIST' && len < 1e6) {
      const b = f.read(p + 8, len);
      if (ascii(b, 0, 4) === 'INFO')
        for (let q = 4; q + 8 <= b.length; ) {
          const k = ascii(b, q, 4);
          const n = u32le(b, q + 4);
          const v = clean(id3Text(0, b.subarray(q + 8, q + 8 + n)));
          if (k === 'INAM') out.title ??= v;
          else if (k === 'IART') out.artist ??= v;
          else if (k === 'IPRD') out.album ??= v;
          q += 8 + n + (n & 1);
        }
    } else if ((id === 'id3 ' || id === 'ID3 ') && len < 20e6) {
      const at = p + 8;
      id3v2({ size: len, read: (x, n) => f.read(at + x, n) }, out);
    }
    p += 8 + len + (len & 1);
  }
}

// kind: what the bytes are, null when it is no music file that can be read here
export function readTags(f: Reader): Tags & { kind: 'mp3' | 'm4a' | 'flac' | 'ogg' | 'wav' | 'aac' | 'other' | null } {
  const out: Tags = { duration: 0 };
  let kind: 'mp3' | 'm4a' | 'flac' | 'ogg' | 'wav' | 'aac' | 'other' | null = null;
  try {
    const h = f.read(0, 16);
    if (ascii(h, 4, 4) === 'ftyp') {
      kind = 'm4a';
      mp4(f, out);
    } else if (ascii(h, 0, 4) === 'OggS') {
      kind = 'ogg';
      ogg(f, out);
    } else if (ascii(h, 0, 4) === 'RIFF' && ascii(h, 8, 4) === 'WAVE') {
      kind = 'wav';
      wav(f, out);
    } else {
      const from = id3v2(f, out);
      const at = f.read(from, 4);
      if (ascii(at, 0, 4) === 'fLaC') {
        kind = 'flac';
        flac(f, from, out);
      } else if (at[0] === 0xff && (at[1] & 0xf6) === 0xf0) kind = 'aac';
      else {
        const len = mp3Length(f, from);
        if (len > 0) {
          kind = 'mp3';
          out.duration = len;
          id3v1(f, out);
        } else if (u32(h, 0) === 0x1a45dfa3 || ascii(h, 0, 5) === '#!AMR') kind = 'other'; // mka, webm, amr: played, not read
      }
    }
  } catch {}
  return { ...out, duration: Number.isFinite(out.duration) ? out.duration : 0, kind };
}

// "03 - Artist - Title.mp3" → what can be learned from the name
export function fromFileName(name: string): { title: string; artist?: string } {
  const bare = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s*[([](official|lyrics?|audio|video|mv|hd|hq|4k|320 ?kbps|m4a|mp3)[^)\]]*[)\]]/gi, '')
    .replace(/^\d{1,3}\s*[.\-)]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(bare);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { title: bare || name };
}
