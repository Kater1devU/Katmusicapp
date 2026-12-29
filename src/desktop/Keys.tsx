// The keyboard on a computer: space plays and pauses, Ctrl with the arrows changes the song (← →) and the volume (↑ ↓),
// M mutes, Ctrl+F goes to the search field. Nothing while a field is being typed in.
import { useEffect, useRef } from 'react';
import { usePlayerPick } from '../player/PlayerProvider';
import { requestTab } from '../nav/homeEvents';
import { useNav, useNavStack } from '../nav/Nav';
import { desktop } from './bridge';
import { startVolume, stepVolume, toggleMute } from './volume';

// A page that has its own use for the plain keys while it is on top (Shorts: ↑ ↓ and space). true: it took this one
let taker: ((e: KeyboardEvent) => boolean) | null = null;
export function takeKeys(f: (e: KeyboardEvent) => boolean) {
  taker = f;
  return () => {
    if (taker === f) taker = null;
  };
}

export function DesktopKeys() {
  const p = usePlayerPick('togglePlay', 'next', 'prev');
  useEffect(startVolume, []);
  const ref = useRef(p);
  ref.current = p;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      if (e.ctrlKey && e.code === 'KeyF') {
        e.preventDefault();
        requestTab('search');
        setTimeout(() => document.querySelector<HTMLInputElement>('input')?.focus(), 350);
        return;
      }
      if (!typing && e.ctrlKey && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) {
        e.preventDefault();
        stepVolume(e.code === 'ArrowUp' ? 0.05 : -0.05); // held down, it goes on
        return;
      }
      if (typing) return;
      if (!e.ctrlKey && !e.altKey && !e.metaKey && taker?.(e)) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault(); // also keeps the button that was clicked last from being pressed again
        (document.activeElement as HTMLElement | null)?.blur?.();
        ref.current.togglePlay();
      } else if (e.ctrlKey && e.code === 'ArrowRight') ref.current.next();
      else if (e.ctrlKey && e.code === 'ArrowLeft') ref.current.prev();
      else if (e.code === 'KeyM' && !e.ctrlKey && !e.altKey && !e.metaKey) toggleMute();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, []);
  return null;
}

// Escape closes what is open on top (sheets that are not a window of their own)
export function useEscape(on: boolean, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!desktop || !on) return;
    const up = (e: KeyboardEvent) => e.key === 'Escape' && ref.current();
    document.addEventListener('keyup', up);
    return () => document.removeEventListener('keyup', up);
  }, [on]);
}

// Alt+Left and the back button on the side of a mouse: one page back. Also wakes what a page left hidden
export function DesktopBack({ tab }: { tab: string }) {
  const { pop } = useNav();
  const depth = useNavStack().length;
  // A page put to rest while it is out of sight (Freeze) runs its leaving animations, which in a browser hide the parts
  // that have one, and nothing shows them again when the page comes back: parts of Search stayed empty
  useEffect(() => {
    const show = () =>
      document.querySelectorAll<HTMLElement>('[style*="visibility: hidden"]').forEach((el) => {
        if (el.firstElementChild && !el.style.animationName && el.offsetWidth) el.style.visibility = '';
      });
    const ids = [30, 250, 900].map((ms) => setTimeout(show, ms));
    return () => ids.forEach(clearTimeout);
  }, [tab, depth]);
  const ref = useRef({ pop, depth });
  ref.current = { pop, depth };
  useEffect(() => {
    if (!desktop) return;
    const back = () => ref.current.depth && ref.current.pop();
    const key = (e: KeyboardEvent) => e.altKey && e.code === 'ArrowLeft' && (e.preventDefault(), back());
    const mouse = (e: MouseEvent) => e.button === 3 && (e.preventDefault(), back());
    window.addEventListener('keydown', key);
    window.addEventListener('mouseup', mouse);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('mouseup', mouse);
    };
  }, []);
  return null;
}

// Choosing a player (held down in the player's column): keys and wheel
export function usePickKeys(on: boolean, act: { go: (by: number) => void; choose: () => void; leave: () => void }) {
  const ref = useRef(act);
  ref.current = act;
  useEffect(() => {
    if (!desktop || !on) return;
    let last = 0;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') ref.current.go(-1);
      else if (e.key === 'ArrowRight') ref.current.go(1);
      else if (e.key === 'Enter') ref.current.choose();
      else if (e.key === 'Escape') ref.current.leave();
    };
    const wheel = (e: WheelEvent) => {
      const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(by) < 8 || e.timeStamp - last < 220) return;
      last = e.timeStamp;
      ref.current.go(by > 0 ? 1 : -1);
    };
    window.addEventListener('keydown', key, true); // before the button that was clicked last takes Enter for itself
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('wheel', wheel);
    };
  }, [on]);
}

// Holding the mouse still on the player opens the chooser. Pulling a slider slowly also takes that long, and in a browser
// it does not call the holding off: asked here before the chooser opens
let press = { x: 0, y: 0, still: true };
if (desktop) {
  // The Tab key reaching a button that waits below the edge (the queue, a sheet): the browser pushes the whole page or player
  // up to show it, in a box that has no scrolling, and nothing would bring it back. Lists (r-150rngu) are left alone
  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || !(t.scrollTop || t.scrollLeft) || t.clientHeight < innerHeight * 0.6 || t.className.includes('r-150rngu')) return;
      const s = getComputedStyle(t);
      if (s.overflowX === 'hidden' && s.overflowY === 'hidden') t.scrollTop = t.scrollLeft = 0;
    },
    true
  );
  window.addEventListener('pointerdown', (e) => (press = { x: e.clientX, y: e.clientY, still: !(e.target as Element | null)?.closest?.('[role=slider]') }), true);
  window.addEventListener('pointermove', (e) => Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8 && (press.still = false), true);
}
export const heldStill = () => !desktop || press.still;
