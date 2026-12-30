// Four in a row: the board stands upright and the pieces fall in from above (rules: four.ts)
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { hapticTick } from '../../components/haptics';
import type { Side } from '../../data/rooms';
import { desktop } from '../../desktop/bridge';
import { useT } from '../../i18n';
import { useReducedMotion } from '../../motion';
import { COLS, ROWS, fourState, type FourState } from './four';
import { FACES, faceOf, Glow, Mark } from './look';
import { Stage } from './parts';
import { useHere, useSeat, type HereProps, type OnlineProps } from './seat';

const FRAME = require('../../../assets/games/four.webp');
// the frame is 124 by 108 of its own pixels: a border of 6, then cells of 16
const W = 124, H = 108;

export function FourOnline(p: OnlineProps) {
  const t = useT();
  const { room, acts, act } = p.table;
  const seat = useSeat(p);
  const st = useMemo(() => fourState(acts, room.starter), [acts, room.starter]);
  const mine = seat.playing && st.winner === null && st.turn === seat.me;
  const drop = (c: number) => act({ c }, { winner: fourState([...acts, { s: seat.me, a: { c } }], room.starter).winner });
  return (
    <Stage
      {...seat.stage}
      side={room.winner === null && st.winner === null ? st.turn : null}
      status={seat.status ?? (mine ? t('caro.yours') : seat.waitFor(t('caro.theirs', { name: seat.other })))}
      shape={W / H}
      board={(w) => <FourBoard key={room.round} width={w} st={st} face0={room.face0} turn={mine ? seat.me : null} onDrop={drop} />}
    />
  );
}
export function FourHere(p: HereProps) {
  const h = useHere(p);
  const st = useMemo(() => fourState(h.acts, h.starter), [h.acts, h.starter]);
  const drop = (c: number) => h.add(st.turn, { c }, fourState([...h.acts, { s: st.turn, a: { c } }], h.starter).winner);
  return (
    <Stage
      {...h.stage(st.winner)}
      side={st.winner === null ? st.turn : null}
      status={h.say(st.winner, st.turn)}
      onUndo={h.acts.length && st.winner === null ? h.undo : null}
      shape={W / H}
      board={(w) => <FourBoard key={h.seed} width={w} st={st} face0={p.face} turn={st.winner === null ? st.turn : null} onDrop={drop} />}
    />
  );
}

function FourBoard({ width, st, face0, turn, onDrop }: { width: number; st: FourState; face0: Side; turn: Side | null; onDrop: (c: number) => void }) {
  const t = useT();
  const u = width / W;
  const [over, setOver] = useState<number | null>(null); // the column under the mouse
  const col = useCallback(
    (x: number) => {
      const c = Math.floor((x / u - 6) / 16);
      return c < 0 || c >= COLS ? null : c;
    },
    [u]
  );
  const now = useRef({ st, turn, onDrop, col });
  now.current = { st, turn, onDrop, col };
  const tapped = useCallback((x: number) => {
    const p = now.current, c = p.col(x);
    if (p.turn === null || c === null || p.st.tall[c] >= ROWS) return;
    hapticTick();
    p.onDrop(c);
  }, []);
  const tap = useTapGesture({
    maxDuration: 1500,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(tapped, e.x);
    },
  });
  const plate = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const el = desktop ? (plate.current as unknown as HTMLElement | null) : null;
    if (!el) return;
    const move = (e: PointerEvent) => e.pointerType === 'mouse' && setOver(now.current.col(e.clientX - el.getBoundingClientRect().left));
    const out = () => setOver(null);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', out);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', out);
    };
  }, []);
  const hole = (c: number, r: number) => ({ position: 'absolute' as const, left: (6 + c * 16 + 1) * u, top: (6 + r * 16 + 1) * u, width: 14 * u, height: 14 * u });
  const first = useRef(st.at.length); // on the board already when it was opened: those do not fall again
  const aim = turn !== null && over !== null && st.tall[over] < ROWS ? over : null;
  return (
    <GestureDetector gesture={tap}>
      <View ref={plate} collapsable={false} accessibilityLabel={t('four.title')} style={[{ width, height: (width * H) / W, borderRadius: 2 * u, overflow: 'hidden', backgroundColor: '#241640' }, desktop && ({ cursor: aim === null ? 'default' : 'pointer' } as object)]}>
        {aim !== null ? <View pointerEvents="none" style={{ position: 'absolute', top: 6 * u, bottom: 6 * u, left: (6 + aim * 16) * u, width: 16 * u, backgroundColor: 'rgba(255,255,255,0.16)' }} /> : null}
        {st.at.map((p, i) => (
          <Falling key={`${p.c}.${p.r}`} box={hole(p.c, p.r)} from={i < first.current ? 0 : -(p.r + 1) * 16 * u} rows={p.r + 1}>
            <Image source={FACES[faceOf(p.s, face0)]} contentFit="fill" style={{ width: '100%', height: '100%', opacity: st.line && !st.line.includes(p.r * COLS + p.c) ? 0.4 : 1 }} />
          </Falling>
        ))}
        {aim !== null && turn !== null ? <Image source={FACES[faceOf(turn, face0)]} contentFit="fill" style={[hole(aim, ROWS - 1 - st.tall[aim]), { opacity: 0.45 }]} /> : null}
        <Image source={FRAME} contentFit="fill" style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]} />
        {st.at.length > first.current && !st.line ? <Mark style={hole(st.at[st.at.length - 1].c, st.at[st.at.length - 1].r)} /> : null}
        {st.line?.map((k) => <Glow key={k} style={hole(k % COLS, Math.floor(k / COLS))} still={false} />)}
      </View>
    </GestureDetector>
  );
}
function Falling({ box, from, rows, children }: { box: object; from: number; rows: number; children: React.ReactNode }) {
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : from);
  useEffect(() => {
    if (y.get() !== 0) y.value = withTiming(0, { duration: 260 + rows * 62, easing: Easing.bounce });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View pointerEvents="none" style={[box, st]}>{children}</Animated.View>;
}
