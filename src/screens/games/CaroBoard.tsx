// The board: one picture, the pieces on it, and where the finger or the mouse is. On a phone a cell is smaller than a
// fingertip, so the first tap only aims and the second one (or the button below) plays; a mouse plays at once
import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { desktop } from '../../desktop/bridge';
import { useReducedMotion } from '../../motion';
import { N } from './rules';

export const FACES = [require('../../../assets/games/girl.webp'), require('../../../assets/games/boy.webp')] as const;
export const TINT = ['#F0569B', '#3F92E8'] as const;
const BOARD = require('../../../assets/games/board.webp');
// the picture is 132 of its own pixels wide: a frame of 6, then cells of 8
const EDGE = 6 / 132;
const CELL = 8 / 132;

type Props = {
  size: number;
  moves: number[];
  starter: 0 | 1;
  face0: 0 | 1; // the character of side 0
  line: number[] | null;
  turn: 0 | 1 | null; // whose piece is under the finger; null: not this device's turn
  aim: number | null;
  onAim: (cell: number | null) => void;
  onPlay: (cell: number) => void;
};
export function CaroBoard({ size, moves, starter, face0, line, turn, aim, onAim, onPlay }: Props) {
  const reduced = useReducedMotion();
  const cell = size * CELL, edge = size * EDGE;
  const box = (c: number) => ({ position: 'absolute' as const, left: edge + (c % N) * cell, top: edge + Math.floor(c / N) * cell, width: cell, height: cell });
  const at = useCallback(
    (x: number, y: number) => {
      const cx = Math.floor((x - edge) / cell), cy = Math.floor((y - edge) / cell);
      return cx < 0 || cy < 0 || cx >= N || cy >= N ? null : cy * N + cx;
    },
    [edge, cell]
  );
  const now = useRef({ moves, turn, aim, onAim, onPlay, at });
  now.current = { moves, turn, aim, onAim, onPlay, at };
  const tapped = useCallback((x: number, y: number) => {
    const p = now.current, c = p.at(x, y);
    if (p.turn === null || c === null || p.moves.includes(c)) return p.onAim(null);
    if (desktop || p.aim === c) p.onPlay(c);
    else p.onAim(c);
  }, []);
  const tap = useTapGesture({
    maxDuration: 1500,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(tapped, e.x, e.y);
    },
  });
  // a mouse: the piece follows it
  const plate = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const el = desktop ? (plate.current as unknown as HTMLElement | null) : null;
    if (!el) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const p = now.current, r = el.getBoundingClientRect(), c = p.at(e.clientX - r.left, e.clientY - r.top);
      const next = p.turn === null || c === null || p.moves.includes(c) ? null : c;
      if (next !== p.aim) p.onAim(next);
      el.style.cursor = next === null ? 'default' : 'pointer';
    };
    const out = () => now.current.onAim(null);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', out);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', out);
    };
  }, []);
  const faceOf = (side: number) => FACES[side === 0 ? face0 : 1 - face0];
  const last = moves.length - 1;
  return (
    <GestureDetector gesture={tap}>
      <View ref={plate} collapsable={false} accessibilityLabel="Caro" style={{ width: size, height: size, borderRadius: size * 0.012, overflow: 'hidden' }}>
        <Image source={BOARD} contentFit="fill" style={StyleSheet.absoluteFill} />
        {moves.map((c, i) => {
          const pic = <Image source={faceOf((starter + i) % 2)} contentFit="contain" style={{ flex: 1, opacity: line && !line.includes(c) ? 0.42 : 1 }} />;
          const st = [box(c), { padding: cell * 0.045 }];
          return i === last && !reduced ? (
            <Animated.View key={`${c}`} entering={ZoomIn.duration(170)} pointerEvents="none" style={st}>{pic}</Animated.View>
          ) : (
            <View key={`${c}`} pointerEvents="none" style={st}>{pic}</View>
          );
        })}
        {last >= 0 && !line ? <Mark style={box(moves[last])} /> : null}
        {line?.map((c) => <Glow key={c} style={box(c)} still={reduced} />)}
        {aim !== null && turn !== null ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {desktop ? null : (
              <>
                <View style={{ position: 'absolute', left: box(aim).left, width: cell, top: edge, bottom: edge, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <View style={{ position: 'absolute', top: box(aim).top, height: cell, left: edge, right: edge, backgroundColor: 'rgba(255,255,255,0.2)' }} />
              </>
            )}
            <View style={[box(aim), { padding: cell * 0.045 }]}>
              <Image source={faceOf(turn)} contentFit="contain" style={{ flex: 1, opacity: 0.72 }} />
            </View>
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

// the last one played
function Mark({ style }: { style: object }) {
  return <View pointerEvents="none" style={[style, { borderWidth: 2, borderColor: '#FFF3B0', borderRadius: 3 }]} />;
}
function Glow({ style, still }: { style: object; still: boolean }) {
  const v = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    v.value = withRepeat(withTiming(0.35, { duration: 520, easing: Easing.inOut(Easing.quad) }), 9, true);
    return () => cancelAnimation(v);
  }, [v, still]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View pointerEvents="none" style={[style, { borderWidth: 3, borderColor: '#FFE45C', borderRadius: 4 }, st]} />;
}
