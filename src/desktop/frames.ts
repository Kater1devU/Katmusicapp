// How often the computer version draws (28/12, Kat: 22 % of the processor while a game was open). Every scene and player
// redraws on each frame it is given, so the work goes up with the screen: 144 times a second on a 144 Hz one, also when
// another window was in front. Here the frames are handed out instead:
//   in use          up to about 72 a second (every second one of a 144 Hz screen: even steps); all of them while the mouse
//                   button is down, or always with Settings › Smoothest pictures
//   another window  about 30, for a second screen
//   not to be seen  one a second (minimised, or another window over the whole of it: a game). The music and what waits for
//                   a frame go on
// It has to be loaded before anything that keeps a requestAnimationFrame of its own (boot.web.ts).
type Pace = 'full' | 'use' | 'behind' | 'hidden';
const GAP: Record<Pace, number> = { full: 0, use: 13, behind: 32, hidden: 1000 };
const KEY = 'kat.allFrames';
const ON = !!(globalThis as { katDesktop?: unknown }).katDesktop;

let all = false;
let held = false; // a mouse button is down, or was a moment ago: something may be following the mouse
let heldLate = 0;
let pace: Pace = 'full';
const subs = new Set<() => void>();
export const isPaced = () => ON;
export const getPace = () => pace;
export const getAllFrames = () => all;
export function onPace(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
let look = () => {};
export function setAllFrames(on: boolean) {
  all = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {}
  look();
  subs.forEach((f) => f());
}

if (ON) {
  try {
    all = localStorage.getItem(KEY) === '1';
  } catch {}
  const real = window.requestAnimationFrame.bind(window);
  const seen = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')!.get!.bind(document) as () => boolean;
  let next = 1;
  let waiting = new Map<number, FrameRequestCallback>();
  let now: Map<number, FrameRequestCallback> | null = null; // being called at the moment
  let last = -1e9; // when the frame before was handed out
  let turn = 0; // which of the waits counts: a change of pace starts a new one
  let armed = false;

  const give = (t: number) => {
    armed = false;
    last = t;
    const list = (now = waiting);
    waiting = new Map();
    for (const [id, f] of list) {
      if (!list.has(id)) continue; // taken back by one before it
      try {
        f(t);
      } catch (e) {
        reportError(e);
      }
    }
    now = null;
    if (waiting.size) arm();
  };
  const arm = () => {
    if (armed) return;
    armed = true;
    const mine = ++turn;
    const gap = GAP[pace];
    const wait = last + gap - performance.now();
    if (pace === 'hidden') return void setTimeout(() => mine === turn && give(performance.now()), Math.max(0, wait));
    // asked too early by the screen's own clock: the next one
    const step = (t: number) => {
      if (mine !== turn) return;
      if (t - last < gap && t >= last) real(step);
      else give(t);
    };
    // no frames are asked of the browser in between: even an empty one costs it something
    if (wait > 6) setTimeout(() => mine === turn && real(step), wait - 5);
    else real(step);
  };
  // the browser may stop giving frames without a word (a hidden window not reported, the graphics card busy): what waits for
  // one still gets it, once a second
  setInterval(() => {
    if (!armed || performance.now() - last < 1200) return;
    turn++;
    give(performance.now());
  }, 1000);
  window.requestAnimationFrame = (f) => {
    const id = next++;
    waiting.set(id, f);
    arm();
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (id == null) return;
    waiting.delete(id);
    now?.delete(id);
  };

  look = () => {
    const to: Pace = seen() ? 'hidden' : !document.hasFocus() ? 'behind' : all || held ? 'full' : 'use';
    if (to === pace) return;
    pace = to;
    subs.forEach((f) => f());
    if (!armed) return;
    armed = false;
    turn++;
    arm();
  };
  // Being covered only stops the drawing. The app itself is not told: it would take it for a phone put away
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  window.addEventListener(
    'visibilitychange',
    (e) => {
      e.stopImmediatePropagation();
      look();
    },
    true
  );
  window.addEventListener('focus', look);
  window.addEventListener('blur', look);
  const hold = (on: boolean) => {
    clearTimeout(heldLate);
    if (on) {
      held = true;
      look();
    } else if (held)
      heldLate = window.setTimeout(() => {
        held = false;
        look();
      }, 700); // what was let go of still glides
  };
  window.addEventListener('pointerdown', () => hold(true), true);
  window.addEventListener('pointerup', () => hold(false), true);
  window.addEventListener('pointercancel', () => hold(false), true);
  window.addEventListener('blur', () => hold(false));
  look();
}
