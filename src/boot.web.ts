// The computer version (desktop/) and the page opened in a browser: the drawing library has to be loaded before the app
import './desktop/frames'; // first: what comes after keeps the browser's own frames otherwise
import { registerRootComponent } from 'expo';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { LITE } from './data/lite';
import { desktop, viaShell } from './desktop/bridge';

if (desktop) {
  // Requests go through the shell: it may send the headers a browser keeps for itself (User-Agent, Origin...)
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = req ? req.url : String(input);
    if (!/^https:/.test(url)) return real(input, init);
    const headers = new Headers(init?.headers ?? req?.headers);
    const said: Record<string, string> = {};
    // plain objects keep names a Headers object would drop
    if (init?.headers && !(init.headers instanceof Headers)) for (const [k, v] of Array.isArray(init.headers) ? init.headers : Object.entries(init.headers)) said[String(k).toLowerCase()] = String(v);
    headers.forEach((v, k) => (said[k] = v));
    const method = init?.method ?? req?.method ?? 'GET';
    const body = init?.body ?? (req && method !== 'GET' && method !== 'HEAD' ? await req.arrayBuffer() : undefined);
    const res = await real(viaShell(url), { method, body, signal: init?.signal ?? req?.signal, headers: { 'x-kat-headers': encodeURIComponent(JSON.stringify(said)) } });
    const end = res.headers.get('x-kat-url');
    Object.defineProperty(res, 'url', { value: end ? decodeURIComponent(end) : url });
    return res;
  }) as typeof fetch;
}

// The drawing code can stop for good (its memory full, a fault in it): every picture goes black and the next tap empties the
// window. The page is loaded again then, which takes a second or two; not over and over, should that not help
if (desktop) {
  const again = (e: unknown) => {
    if (!/Aborted\(|memory access out of bounds|Cannot enlarge memory|table index is out of bounds/.test(String((e as Error)?.message ?? e))) return;
    const last = Number(sessionStorage.getItem('kat.again') ?? 0);
    if (Date.now() - last < 60000) return;
    sessionStorage.setItem('kat.again', String(Date.now()));
    location.reload();
  };
  window.addEventListener('error', (e) => again(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => again(e.reason));
}

// Windows' "show animations" switch, off on many computers set up for games, would stop every animation of the app. Only
// light mode does
if (desktop) {
  const ask = window.matchMedia.bind(window);
  window.matchMedia = (q: string) => ask(/prefers-reduced-motion/.test(q) ? (LITE ? 'all' : 'not all') : q);
}

// The wrapper a touch area adds has no box of its own in a browser and says it is at 0,0: places measured from it came out
// wrong (the classic player's title was off the screen). It answers with the box around it instead
const boxed = (e: Element) => {
  let el = e as HTMLElement;
  while (el.style?.display === 'contents' && el.parentElement) el = el.parentElement;
  return el;
};
const rectOf = Element.prototype.getBoundingClientRect;
Element.prototype.getBoundingClientRect = function (this: Element) {
  return rectOf.call(boxed(this));
};
for (const k of ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight', 'offsetParent'] as const) {
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)!;
  Object.defineProperty(HTMLElement.prototype, k, {
    ...own,
    get(this: HTMLElement) {
      return own.get!.call(boxed(this));
    },
  });
}

// A browser paints fields and drawings (svg) under the glass that lies behind them on the phone, and draws its own frame
// around the field in use
const css = document.createElement('style');
css.textContent = `
input, textarea { position: relative; z-index: 0; min-width: 0; outline: none !important; }
svg { position: relative; }
html, body { overflow: hidden; user-select: none; -webkit-user-select: none; }
input, textarea { user-select: text; -webkit-user-select: text; }
img { -webkit-user-drag: none; }
button, [role=button] { outline: none; }
button:focus-visible, [role=button]:focus-visible { outline: 2px solid rgba(255,255,255,0.55); outline-offset: 2px; }
`;
document.head.appendChild(css);

// Rows that go sideways: a mouse has no finger to push them with, so they can be dragged
let grab: { el: HTMLElement; x: number; left: number; on: boolean } | null = null;
window.addEventListener('mousedown', (e) => {
  grab = null;
  if (e.button !== 0) return;
  for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
      grab = { el, x: e.clientX, left: el.scrollLeft, on: false };
      return;
    }
  }
}, true);
window.addEventListener('mousemove', (e) => {
  if (!grab || !e.buttons) return;
  const d = e.clientX - grab.x;
  if (!grab.on && Math.abs(d) < 6) return;
  grab.on = true;
  grab.el.style.scrollSnapType = 'none';
  grab.el.scrollLeft = grab.left - d;
}, true);
window.addEventListener('mouseup', () => {
  const g = grab;
  if (!g?.on) return void (grab = null);
  g.el.style.scrollSnapType = '';
  setTimeout(() => (grab = null), 0);
}, true);
window.addEventListener('click', (e) => {
  if (!grab?.on) return;
  e.stopPropagation();
  e.preventDefault();
}, true);

LoadSkiaWeb({ locateFile: (f: string) => `/${f}` }).then(() => {
  registerRootComponent((require('../App') as typeof import('../App')).default);
});
