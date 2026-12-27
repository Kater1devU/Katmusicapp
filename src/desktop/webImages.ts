// Pictures for drawing on a computer. A browser page has one thread for everything on screen, and unpacking a player's
// pictures there stopped it for a good part of a second. They are unpacked by a worker, and kept for a while: going back
// to a player needs neither unpacking nor another trip to the graphics card.
import { useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';

export type WebImage = { img: SkImage; w: number; h: number };
type Entry = { ready: Promise<WebImage | null>; got: WebImage | null; uses: number; bytes: number; at: number };
const ROOM = 320 * 1024 * 1024;
const all = new Map<string | number, Entry>();
let coming = 0;
export const picturesOnTheWay = () => coming;

const WORK = `onmessage = async (e) => {
  const { id, bytes } = e.data;
  try {
    const b = await createImageBitmap(new Blob([bytes]));
    const c = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true });
    c.drawImage(b, 0, 0);
    const d = c.getImageData(0, 0, b.width, b.height).data;
    for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a < 255) { d[i-3] = (d[i-3] * a + 127) / 255; d[i-2] = (d[i-2] * a + 127) / 255; d[i-1] = (d[i-1] * a + 127) / 255; } }
    postMessage({ id, w: b.width, h: b.height, px: d.buffer }, [d.buffer]);
  } catch (x) { postMessage({ id }); }
}`;
type Unpacked = { id: number; w: number; h: number; px?: ArrayBuffer };
let worker: Worker | null = null;
let n = 0;
const waiting = new Map<number, (u: Unpacked) => void>();
function unpack(bytes: ArrayBuffer): Promise<Unpacked> {
  if (!worker) {
    worker = new Worker(URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })));
    worker.onmessage = (e: MessageEvent<Unpacked>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  return new Promise((done) => {
    const id = ++n;
    waiting.set(id, done);
    worker!.postMessage({ id, bytes }, [bytes]);
  });
}

type Raw = SkImage & { CanvasKit: unknown; ref: { makeCopyWithDefaultMipmaps(): unknown }; constructor: new (ck: unknown, ref: unknown) => SkImage };
async function load(source: string | number): Promise<WebImage | null> {
  // for the web build an app picture is { uri, width, height }, not a number
  const uri = typeof source === 'string' ? source : (source as unknown as { uri?: string }).uri;
  if (!uri) return null;
  const r = await fetch(uri);
  const { w, h, px } = await unpack(await r.arrayBuffer());
  if (!px) return null;
  const flat = Skia.Image.MakeImage({ width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul }, Skia.Data.fromBytes(new Uint8Array(px)), w * 4);
  if (!flat) return null;
  // smaller sizes of it too (MotionSprite's FINE)
  const raw = flat as Raw;
  const img = new raw.constructor(raw.CanvasKit, raw.ref.makeCopyWithDefaultMipmaps());
  flat.dispose();
  return { img, w, h };
}

function tidy() {
  let sum = 0;
  for (const e of all.values()) sum += e.bytes;
  if (sum <= ROOM) return;
  for (const [k, e] of [...all].filter(([, x]) => !x.uses && x.got).sort((a, b) => a[1].at - b[1].at)) {
    all.delete(k);
    e.got!.img.dispose();
    sum -= e.bytes;
    if (sum <= ROOM) return;
  }
}
function take(source: string | number): Entry {
  let e = all.get(source);
  if (!e) {
    const made: Entry = { ready: Promise.resolve(null), got: null, uses: 0, bytes: 0, at: 0 };
    coming++;
    made.ready = load(source)
      .catch(() => null)
      .then((x) => {
        coming--;
        made.got = x;
        if (x) made.bytes = Math.round(x.w * x.h * 5.4);
        else all.delete(source); // not there now: the next one who asks tries again
        tidy();
        return x;
      });
    e = made;
    all.set(source, e);
  }
  e.uses++;
  return e;
}
const letGo = (e: Entry) => {
  // a moment later: the canvas that drew it goes first
  setTimeout(() => {
    e.uses--;
    e.at = Date.now();
    tidy();
  }, 700);
};
const atHand = (source: string | number | null) => (source == null ? null : (all.get(source)?.got ?? null));

// the picture (null until it is there); the one before stays until the new one has come
export function useWebImage(source: string | number | null, onMiss?: (got: WebImage | null) => boolean | void) {
  const [pic, setPic] = useState(() => atHand(source));
  const tex = useSharedValue<SkImage | null>(pic?.img ?? null);
  const held = useRef<Entry | null>(null);
  const miss = useRef(onMiss);
  miss.current = onMiss;
  useEffect(() => {
    if (source == null) return;
    let gone = false;
    const e = take(source);
    const put = (p: WebImage | null) => {
      if (gone) return;
      if (!p || miss.current?.(p)) {
        if (!p) miss.current?.(null);
        letGo(e);
        gone = true;
        return;
      }
      if (held.current) letGo(held.current);
      held.current = e;
      tex.value = p.img;
      setPic(p);
    };
    if (e.got) put(e.got);
    else e.ready.then(put);
    return () => {
      if (!gone && held.current !== e) letGo(e);
      gone = true;
    };
  }, [source, tex]);
  useEffect(
    () => () => {
      if (held.current) letGo(held.current);
      held.current = null;
    },
    []
  );
  return { pic, tex };
}
