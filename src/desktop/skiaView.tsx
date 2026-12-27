// The drawing library's view for a computer, in place of its own (metro.config.js). What is different: there every canvas
// makes its own connection to the graphics card, and its effects and pictures are prepared again each time one appears.
// Going from one player to another stood still for more than a second, nearly all of it for that (measured 27/12).
// Here a canvas that leaves the page is kept, with all it has prepared, and handed to the next one that comes.
import React, { useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { View, type ViewProps } from 'react-native';
import { DrawFor } from './drawFor';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { JsiSkSurface } = require('@shopify/react-native-skia/lib/module/skia/web/JsiSkSurface') as { JsiSkSurface: any };
const { SkiaViewNativeId } = require('@shopify/react-native-skia/lib/module/views/SkiaViewNativeId') as { SkiaViewNativeId: { current: number } };
const { JsiSkPictureRecorder } = require('@shopify/react-native-skia/lib/module/skia/web/JsiSkPictureRecorder') as { JsiSkPictureRecorder: any };
const { JsiSkCanvas } = require('@shopify/react-native-skia/lib/module/skia/web/JsiSkCanvas') as { JsiSkCanvas: any };
const { startFrame, endFrame } = require('./skiaHost') as { startFrame: () => unknown; endFrame: (outer: unknown) => { dispose(): void }[] };
const kit = () => (globalThis as any).CanvasKit;
// Who frees what (see skiaHost.js). The app's own drawings (a useDerivedValue that records a picture, always with its size)
// make paints and shaders for that one picture: freed as soon as it is finished, with the recorder, which takes the most
// room. The library puts these pictures into the picture of the whole canvas; one that the next frame of that canvas no
// longer shows has been replaced, and is freed then.
type Recorder = { sized: boolean; outer: any; dispose(): void };
let shownHere: Picture[] | null = null;
{
  const R = JsiSkPictureRecorder.prototype;
  const begin = R.beginRecording;
  const finish = R.finishRecordingAsPicture;
  R.beginRecording = function (this: Recorder, size?: unknown) {
    this.sized = !!size;
    if (this.sized) this.outer = startFrame();
    else shownHere = [];
    return begin.call(this, size);
  };
  R.finishRecordingAsPicture = function (this: Recorder) {
    const made = this.sized ? endFrame(this.outer) : [];
    const picture: Picture = finish.call(this);
    if (this.sized) picture.own = true;
    else picture.parts = shownHere ?? [];
    if (!this.sized) shownHere = null;
    for (const m of made) m.dispose();
    this.dispose();
    return picture;
  };
  const C = JsiSkCanvas.prototype;
  const draw = C.drawPicture;
  C.drawPicture = function (p: Picture) {
    if (p.own) shownHere?.push(p);
    return draw.call(this, p);
  };
}
type Picture = { ref: unknown; dispose(): void; own?: boolean; parts?: Picture[] };
type Box = { x: number; y: number; width: number; height: number };

type Gpu = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; handle: number; gr: any; lost: boolean; onLost: (() => void) | null; knows: Set<string> };
const spare: Gpu[] = [];
const KEEP = 4; // a page may have 16 of them at most; about five are in use at a time
const ROOM = 384 * 1024 * 1024; // pictures kept on the graphics card, for each

function makeGpu(): Gpu | null {
  const CK = kit();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const handle = CK.GetWebGLContext(canvas);
  const gr = handle ? CK.MakeWebGLContext(handle) : null;
  const gl = canvas.getContext('webgl2');
  if (!gr || !gl) return null;
  gr.setResourceCacheLimitBytes(ROOM);
  const g: Gpu = { canvas, gl, handle, gr, lost: false, onLost: null, knows: new Set() };
  canvas.addEventListener('webglcontextlost', () => {
    g.lost = true;
    g.onLost?.();
  });
  return g;
}
function drop(g: Gpu) {
  const CK = kit();
  try {
    if (!g.lost) g.gr.releaseResourcesAndAbandonContext();
    g.gr.delete();
  } catch {}
  CK.deleteContext(g.handle);
  CK.MakeWebGLContext(g.handle); // a deleted one: lets go of the canvas it still remembers
  if (!g.lost) g.gl.getExtension('WEBGL_lose_context')?.loseContext();
}
// `what`: the player it is for. One that has drawn it before still has its pictures
function takeGpu(what: string): Gpu | null {
  for (let i = spare.length - 1; i >= 0; i--) {
    const g = spare[i];
    if (!g.lost && !g.gl.isContextLost()) continue;
    g.lost = true;
    spare.splice(i, 1);
    drop(g);
  }
  const best = spare.find((g) => g.knows.has(what)) ?? spare[spare.length - 1];
  if (best) spare.splice(spare.indexOf(best), 1);
  const g = best ?? makeGpu();
  g?.knows.add(what);
  return g;
}
function giveBack(g: Gpu) {
  g.onLost = null;
  g.canvas.remove();
  if (g.lost) return drop(g);
  spare.push(g);
  if (spare.length > KEEP) drop(spare.shift()!);
}

class Painter {
  private gpu: Gpu | null = null;
  private surface: any = null;
  private pd = 1;
  private again: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  constructor(
    private host: HTMLElement,
    private what: string,
    private redraw: () => void
  ) {
    this.start();
  }
  private start() {
    const g = takeGpu(this.what);
    if (!g) return this.later(Math.min(8000, 500 * 2 ** this.tries++)); // none to be had now: asks again, or it stays black
    this.tries = 0;
    this.gpu = g;
    g.onLost = () => {
      // the graphics card was taken away (another program, sleep): a new connection a little later
      this.stop();
      this.later(300);
    };
    this.host.appendChild(g.canvas);
    this.resize();
  }
  private later(ms: number) {
    if (this.again) clearTimeout(this.again);
    this.again = setTimeout(() => {
      this.again = null;
      this.start();
      this.redraw();
    }, ms);
  }
  private stop() {
    this.surface?.ref.delete();
    this.surface = null;
    if (this.gpu) giveBack(this.gpu);
    this.gpu = null;
  }
  resize() {
    const g = this.gpu;
    if (!g || g.lost) return;
    this.surface?.ref.delete();
    this.surface = null;
    this.pd = window.devicePixelRatio;
    const w = Math.floor(this.host.clientWidth * this.pd);
    const h = Math.floor(this.host.clientHeight * this.pd);
    if (!w || !h) return; // not laid out yet, or hidden: the observer comes again
    // a new size means new memory on the graphics card, which takes a moment: not when it is the same
    if (g.canvas.width !== w) g.canvas.width = w;
    if (g.canvas.height !== h) g.canvas.height = h;
    const s = kit().MakeOnScreenGLSurface(g.gr, w, h, kit().ColorSpace.SRGB);
    if (!s) return;
    this.surface = new JsiSkSurface(kit(), s);
    this.surface.getCanvas().clear(Float32Array.of(0, 0, 0, 0)); // what the canvas showed last is gone
    s.flush();
  }
  draw(picture: Picture) {
    if (!this.surface || this.gpu?.lost) return;
    const c = this.surface.getCanvas();
    c.clear(Float32Array.of(0, 0, 0, 0));
    c.save();
    c.scale(this.pd, this.pd);
    c.drawPicture(picture);
    c.restore();
    this.surface.ref.flush();
  }
  snapshot(picture: Picture, r?: Box) {
    if (!this.surface || this.gpu?.lost) return null;
    this.draw(picture);
    const k = this.pd;
    return this.surface.makeImageSnapshot(r && { x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k });
  }
  dispose() {
    if (this.again) clearTimeout(this.again);
    this.stop();
  }
}

type Props = ViewProps & { ref?: React.Ref<unknown>; picture?: Picture; debug?: boolean; opaque?: boolean; __destroyWebGLContextAfterRender?: boolean };

export const SkiaPictureView = (props: Props) => {
  const { ref, picture, onLayout, debug: _d, opaque: _o, __destroyWebGLContextAfterRender: _s, nativeID, ...rest } = props;
  const host = useRef<HTMLElement | null>(null);
  const painter = useRef<Painter | null>(null);
  const shown = useRef<Picture | null>(null);
  const pending = useRef(false);
  const what = useRef(useContext(DrawFor));
  const laidOut = useRef(onLayout);
  laidOut.current = onLayout;

  // Several changes in one go are drawn once, still in the same frame
  const redraw = useCallback(() => {
    if (pending.current) return;
    pending.current = true;
    queueMicrotask(() => {
      pending.current = false;
      if (shown.current) painter.current?.draw(shown.current);
    });
  }, []);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const p = new Painter(el, what.current, redraw);
    painter.current = p;
    let was = [el.clientWidth, el.clientHeight, window.devicePixelRatio];
    const check = () => {
      const now = [el.clientWidth, el.clientHeight, window.devicePixelRatio];
      if (now.every((v, i) => v === was[i])) return;
      was = now;
      p.resize();
      if (shown.current) p.draw(shown.current);
    };
    const seen = new ResizeObserver((e) => {
      check();
      const { left: x, top: y, width, height } = e[0].contentRect;
      if (laidOut.current) setTimeout(() => laidOut.current?.({ nativeEvent: { layout: { x, y, width, height } }, timeStamp: Date.now() } as never), 0);
    });
    seen.observe(el);
    window.addEventListener('resize', check); // the window went to a screen with another density
    if (shown.current) p.draw(shown.current);
    return () => {
      seen.disconnect();
      window.removeEventListener('resize', check);
      painter.current = null;
      p.dispose();
    };
  }, [redraw]);

  const api = useRef<any>(null);
  if (!api.current) {
    const box = () => host.current!.getBoundingClientRect();
    api.current = {
      setPicture: (p: Picture) => {
        const old = shown.current?.parts;
        shown.current = p;
        if (old && p.parts) for (const q of old) if (!p.parts.includes(q)) q.dispose();
        redraw();
      },
      getSize: () => ({ width: host.current?.clientWidth ?? 0, height: host.current?.clientHeight ?? 0 }),
      redraw,
      makeImageSnapshot: (r?: Box) => (shown.current ? painter.current?.snapshot(shown.current, r) ?? null : null),
      measure: (cb: (...n: number[]) => void) => {
        if (!host.current) return;
        const b = box();
        const up = host.current.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
        cb(b.left - up.left, b.top - up.top, b.width, b.height, b.left, b.top);
      },
      measureInWindow: (cb: (...n: number[]) => void) => {
        if (!host.current) return;
        const b = box();
        cb(b.left, b.top, b.width, b.height);
      },
      get canvasRef() {
        return () => host.current;
      },
    };
  }
  useImperativeHandle(ref, () => api.current, []);
  useEffect(() => {
    const id = nativeID ?? `${SkiaViewNativeId.current++}`;
    const views = (globalThis as any).SkiaViewApi;
    views.registerView(id, api.current);
    return () => views.unregisterView(id);
  }, [nativeID]);
  useEffect(() => {
    if (picture) api.current.setPicture(picture);
  }, [picture]);

  return <View {...rest} ref={host as never} />;
};
