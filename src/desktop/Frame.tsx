// The window on a computer, from the left: the sidebar (Sidebar.tsx), the page, the player, which stays open in a column
// the shape of a phone. Narrow windows: exactly the phone's app. Pages use their upright layout at every width.
// The line between page and player can be dragged (28/12). What is kept is the player's shape, not its width in points: it
// grows with the window, so a full-size window never cuts off its left and right side as it did when 480 was the most.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { ScreenSizeProvider, useScreenSize } from '../components/ScreenSize';
import { kvGet, kvSet } from '../data/db';
import { useT } from '../i18n';
import { desktop } from './bridge';

// widths of the two columns; 0 = not there
export type Columns = { bar: number; player: number };
const NONE: Columns = { bar: 0, player: 0 };
const Wide = createContext<Columns>(NONE);
export const useColumns = () => useContext(Wide);
// where the player begins, from the window's left edge: a touch says where it is in the window, not in the player

export function usePlayerLeft(): number {
  const { player } = useColumns();
  const { width } = useWindowDimensions();
  return player ? width - player : 0;
}

// the player's width as a share of its height: its pictures are drawn for a phone, narrower than SLIM their sides are cut off
const SLIM = 0.46;
const BROAD = 0.66;
const PAGE = 380; // the page keeps at least the width of a phone
const KEY = 'desk.player';
let own: number | null | undefined; // the shape picked by dragging; null: not picked
const subs = new Set<() => void>();
const getOwn = () => (own === undefined ? (own = desktop ? kvGet<number>(KEY) : null) : own);
const setOwn = (v: number | null) => {
  own = v;
  subs.forEach((f) => f());
};
const listen = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export function columnsFor(width: number, height: number, shape: number | null = null): Columns {
  if (!desktop || width < 820) return NONE;
  const bar = width >= 1120 ? 236 : 76;
  const want = shape ? height * shape : Math.max(Math.min(480, height * 0.54), height * 0.5);
  const player = Math.max(340, Math.min(width - bar - PAGE, Math.max(height * SLIM, Math.min(height * BROAD, want))));
  return { bar, player: Math.round(player) };
}
// the size of the player in this window, also for what is inside a column (useScreenSize is that column's there)
export function usePlayerSize() {
  const { width, height } = useWindowDimensions();
  const shape = useSyncExternalStore(listen, getOwn);
  return { width: columnsFor(width, height, shape).player || width, height };
}
export function useColumnsHere(): Columns {
  const { width, height } = useScreenSize();
  const shape = useSyncExternalStore(listen, getOwn);
  return useMemo(() => columnsFor(width, height, shape), [width, height, shape]);
}

export function DesktopFrame({ columns, player, children }: { columns: Columns; player: React.ReactNode; children: React.ReactNode }) {
  if (!desktop) return <>{children}</>;
  return (
    <Wide.Provider value={columns}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <ScreenSizeProvider>{children}</ScreenSizeProvider>
        </View>
        {columns.player ? (
          <View style={{ width: columns.player, overflow: 'hidden' }}>
            <ScreenSizeProvider>{player}</ScreenSizeProvider>
          </View>
        ) : null}
        {columns.player ? <Divider at={columns.player} /> : null}
      </View>
    </Wide.Provider>
  );
}

// Where page and player meet: drag it, double-click for the usual width. The two pictures lie edge to edge, with no line or
// frame between them; a line is drawn only while the mouse is there
function Divider({ at }: { at: number }) {
  const t = useT();
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return;
    el.style.cursor = 'col-resize';
    el.style.touchAction = 'none';
    el.title = t('desk.divider');
    let off = 0; // from the line to the mouse
    let next = 0;
    let frame = 0;
    let held = false;
    const put = () => {
      frame = 0;
      setOwn(Math.max(SLIM, Math.min(BROAD, next / window.innerHeight)));
    };
    const down = (e: PointerEvent) => {
      if (e.button) return;
      e.preventDefault();
      e.stopPropagation();
      held = true;
      el.setPointerCapture(e.pointerId);
      off = e.clientX - (el.getBoundingClientRect().left + el.offsetWidth / 2);
      next = 0;
      document.body.style.userSelect = 'none';
      setLit(true);
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      next = window.innerWidth - (e.clientX - off);
      frame ||= requestAnimationFrame(put); // one step for each frame, however often the mouse reports
    };
    const up = () => {
      if (!held) return;
      held = false;
      document.body.style.userSelect = '';
      setLit(el.matches(':hover'));
      if (!next) return; // only a click
      if (frame) cancelAnimationFrame(frame);
      put();
      kvSet(KEY, own);
    };
    const reset = () => {
      setOwn(null);
      kvSet(KEY, null);
    };
    const enter = () => setLit(true);
    const leave = () => held || setLit(false);
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up, dblclick: reset, pointerenter: enter, pointerleave: leave } as Record<string, (e: never) => void>;
    for (const k in on) el.addEventListener(k, on[k] as EventListener);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.body.style.userSelect = '';
      for (const k in on) el.removeEventListener(k, on[k] as EventListener);
    };
  }, [t]);
  return (
    <View ref={box} collapsable={false} accessibilityLabel={t('desk.divider')} style={{ position: 'absolute', top: 0, bottom: 0, right: at - 6, width: 12, zIndex: 40, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#FFFFFF', opacity: lit ? 0.75 : 0 }} />
      <View pointerEvents="none" style={{ width: 5, height: 44, borderRadius: 3, backgroundColor: '#FFFFFF', opacity: lit ? 1 : 0 }} />
    </View>
  );
}
