// The block-room skin of Audio mode: its colours and shapes, and the pages that move (jukebox, orbiting note block,
// night sky). Used when the Blocks theme is on; the controls themselves are the tape deck's.
import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReducedMotion } from '../../motion';
import { Text } from '../T';
import type { DeckLook } from './look';

export const BLOCK_WOOD = require('../../../assets/art/planks.webp');
const ART = {
  jukebox: require('../../../assets/art/jukebox.webp'),
  disc: require('../../../assets/art/disc.webp'),
  note: require('../../../assets/art/note.webp'),
  head: require('../../../assets/art/cathead.webp'),
  noteblock: require('../../../assets/art/noteblock.webp'),
  moon: require('../../../assets/art/moon.webp'),
};

// a block's bevel: light from the top left; sunk in, the light and the shade change sides
export const bevel = (sunk: boolean, light: string, dark: string): ViewStyle => ({
  borderWidth: 4,
  borderTopColor: sunk ? dark : light,
  borderLeftColor: sunk ? dark : light,
  borderBottomColor: sunk ? light : dark,
  borderRightColor: sunk ? light : dark,
});

// ---- the keys: each one is its own block with a drawing that moves while it is on
export type KeyId = 'reverb' | 'hall' | 'water' | 'eq' | '8d' | 'fade' | 'sleep' | 'prev' | 'next' | 'play' | 'pause';
const BLOCKS: Record<KeyId, number> = {
  reverb: require('../../../assets/art/key_reverb.webp'),
  hall: require('../../../assets/art/key_hall.webp'),
  water: require('../../../assets/art/key_water.webp'),
  eq: require('../../../assets/art/key_eq.webp'),
  '8d': require('../../../assets/art/key_8d.webp'),
  fade: require('../../../assets/art/key_fade.webp'),
  sleep: require('../../../assets/art/key_sleep.webp'),
  prev: require('../../../assets/art/key_skip.webp'),
  next: require('../../../assets/art/key_skip.webp'),
  play: require('../../../assets/art/key_play.webp'),
  pause: require('../../../assets/art/key_play.webp'),
};
const ICONS: Record<KeyId, number> = {
  reverb: require('../../../assets/art/ico_reverb.webp'),
  hall: require('../../../assets/art/ico_hall.webp'),
  water: require('../../../assets/art/ico_water.webp'),
  eq: require('../../../assets/art/ico_eq.webp'),
  '8d': require('../../../assets/art/ico_8d.webp'),
  fade: require('../../../assets/art/ico_fade.webp'),
  sleep: require('../../../assets/art/ico_sleep.webp'),
  prev: require('../../../assets/art/ico_prev.webp'),
  next: require('../../../assets/art/ico_next.webp'),
  play: require('../../../assets/art/ico_play.webp'),
  pause: require('../../../assets/art/ico_pause.webp'),
};
const SPARKS = [[-1, -1], [0, -1.3], [1, -1], [-1.3, 0.2], [1.3, 0.2], [0, 1.1]] as const;
const SPARK_COLORS = ['#FFD23F', '#FFFFFF', '#7BF0A0'];

export function KeyBack({ id, on }: { id: KeyId; on: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={BLOCKS[id]} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
      {/* off: a little in the dark */}
      {!on && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.24)' }]} />}
      {on && <View style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: '#FFE066' }]} />}
    </View>
  );
}

function Spark({ t, x, y, color }: { t: SharedValue<number>; x: number; y: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const u = t.value;
    return { opacity: u > 0 && u < 1 ? 1 - u : 0, transform: [{ translateX: x * 34 * u }, { translateY: y * 34 * u + 22 * u * u }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: '50%', top: '50%', width: 5, height: 5, marginLeft: -2.5, marginTop: -2.5, backgroundColor: color }, style]} />;
}

// the drawing: 4 frames side by side behind a window, stepped while on; turned on, it hops and throws sparks
export function KeyIcon({ id, on, size, kick = 0 }: { id: KeyId; on: boolean; size: number; kick?: number }) {
  const t = useLoop(720, on);
  const burst = useSharedValue(0);
  const still = useReducedMotion();
  const was = useRef(on);
  useEffect(() => {
    if (on && !was.current && !still) {
      burst.value = 0;
      burst.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) });
    }
    was.current = on;
  }, [on, still, burst]);
  useEffect(() => {
    if (!kick || still) return;
    burst.value = 0;
    burst.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) });
  }, [kick, still, burst]);
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: on ? -Math.floor((t.value % 1) * 4) * size : 0 }] }));
  const hop = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.sin(Math.min(1, burst.value * 2) * Math.PI) * 8 }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, hop]}>
      <View style={{ width: size, height: size, overflow: 'hidden' }}>
        <Animated.Image source={ICONS[id]} style={[{ width: size * 4, height: size }, strip]} />
      </View>
      {SPARKS.map(([x, y], i) => <Spark key={i} t={burst} x={x} y={y} color={SPARK_COLORS[i % 3]} />)}
    </Animated.View>
  );
}

export const blocksLook: DeckLook = {
  id: 'blocks', ink: '#FFF1D8', on: '#FFF1D8', soft: 'rgba(255,241,216,0.72)', bold: '900',
  sheet: { backgroundColor: '#64422A', borderRadius: 6, overflow: 'hidden', ...bevel(false, '#A9784A', '#2A1A0E') },
  screen: { borderRadius: 4, ...bevel(true, '#A9784A', '#241408') }, screenBg: '#1B1834',
  line: '#FFD23F', lineW: 5, dotted: false, dot: { r: 7, fill: '#FFF1D8', stroke: '#8A5A2E', sw: 3 },
  grid: 'rgba(255,255,255,0.1)', rail: '#3A2A1A', railW: 8, knob: '#8B5A2B', knobInk: '#FFF1D8', knobEdge: '#2A1A0E',
  tick: '#7A729A', tickBig: '#FFF1D8', needle: '#FF3B30',
  tray: { gap: 6 },
  key: (on) => ({ height: 88, borderRadius: 3, overflow: 'hidden', ...bevel(on, 'rgba(255,255,255,0.38)', 'rgba(0,0,0,0.5)'), transform: on ? [{ translateY: 3 }] : [] }),
  keyInk: () => '#FFFFFF',
  lamp: (_, lit) => ({ width: 12, height: 12, borderWidth: 2, borderColor: '#2A1A0E', backgroundColor: lit ? '#FF3B30' : '#4A1512', boxShadow: lit ? '0px 0px 9px #FF5A3A' : undefined }),
  tape: { shell: '#8A5A34', raised: '#A9784A', metal: '#C9C9CE', label: '#FFF1D8', stripes: ['#FFD23F', '#FF7A3A', '#B8342E'], ink: '#24150F', pack: '#3A2416' },
  sea: { swells: ['#6FB7F0', '#4A93D8', '#326FB4', '#244F8C'], deep: '#0E2248', foam: '#FFFFFF', phones: '#FFD23F' },
};

// 0 → 1 again and again, while `run`
export function useLoop(ms: number, run: boolean) {
  const v = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!run || still) return;
    v.value = 0;
    v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [run, still, ms, v]);
  return v;
}

export function Float({ t, offset, x, size, color }: { t: SharedValue<number>; offset: number; x: number; size: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const u = (t.value + offset) % 1;
    return { opacity: u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85, transform: [{ translateX: Math.sin(u * 7 + offset * 9) * 10 }, { translateY: -u * 92 }] };
  });
  return <Animated.Image source={ART.note} style={[{ position: 'absolute', left: x, bottom: 70, width: size * 0.86, height: size, tintColor: color }, style]} />;
}

// nothing on: the song plays in a jukebox; its progress is the green bar
export function JukeboxPage({ w, height, title, artist, playing, share }: { w: number; height: number; title: string; artist: string; playing: boolean; share: number }) {
  const spin = useLoop(1800, playing);
  const notes = useLoop(2600, playing);
  const disc = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.floor(spin.value * 16) * 22.5}deg` }] })); // in steps, like a sprite
  const mid = w / 2;
  return (
    <View style={{ height }}>
      {playing && ([[-108, 0, 22, '#7BE08A'], [-86, 0.45, 17, '#FFD36B'], [74, 0.25, 19, '#6BC4FF'], [100, 0.7, 24, '#FF8AC8']] as const).map(([dx, off, size, c]) => <Float key={dx} t={notes} offset={off} x={mid + dx} size={size} color={c} />)}
      <Animated.Image source={ART.disc} style={[{ position: 'absolute', left: mid - 45, top: 4, width: 90, height: 90 }, disc]} />
      <Image source={ART.jukebox} style={{ position: 'absolute', left: mid - 70, top: 52, width: 140, height: 119 }} />
      <Text numberOfLines={1} style={[styles.title, { top: 176 }]}>{title}</Text>
      <Text numberOfLines={1} style={[styles.sub, { top: 196 }]}>{artist}</Text>
      <View style={styles.bar}>
        <View style={{ width: `${Math.min(1, Math.max(0, share)) * 100}%`, height: '100%', backgroundColor: '#7ED957' }} />
      </View>
    </View>
  );
}

// 8D: a note block circles the listener's head
export function OrbitPage({ w, height, caption }: { w: number; height: number; caption: string }) {
  const t = useLoop(3600, true);
  const mid = w / 2;
  const block = (front: boolean) => () => {
    'worklet';
    const a = t.value * Math.PI * 2;
    const depth = Math.sin(a); // > 0: in front of the head
    return { opacity: (depth >= 0) === front ? 1 : 0, transform: [{ translateX: Math.cos(a) * 112 }, { translateY: depth * 30 }, { scale: 1 + depth * 0.3 }] };
  };
  const behind = useAnimatedStyle(block(false));
  const before = useAnimatedStyle(block(true));
  const place = { position: 'absolute' as const, left: mid - 22, top: 58, width: 44, height: 44 };
  return (
    <View style={{ height }}>
      <View style={{ position: 'absolute', left: mid - 112, top: 50, width: 224, height: 60, borderRadius: 112, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,241,216,0.25)' }} />
      <Animated.Image source={ART.noteblock} style={[place, behind]} />
      <Image source={ART.head} style={{ position: 'absolute', left: mid - 40, top: 48, width: 80, height: 60 }} />
      <Animated.Image source={ART.noteblock} style={[place, before]} />
      <Text style={[styles.sub, { top: 156 }]}>{caption}</Text>
    </View>
  );
}

// behind the sleep timer: a moon that breathes, stars that blink
export function NightSky({ w }: { w: number }) {
  const t = useLoop(3200, true);
  const moon = useAnimatedStyle(() => ({ transform: [{ translateY: Math.sin(t.value * Math.PI * 2) * 4 }] }));
  const a = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(Math.sin(t.value * Math.PI * 2)) }));
  const b = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * Math.abs(Math.cos(t.value * Math.PI * 2)) }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.Image source={ART.moon} style={[{ position: 'absolute', left: 18, top: 6, width: 44, height: 44 }, moon]} />
      {[[0.3, 14], [0.55, 6], [0.78, 24], [0.9, 8], [0.14, 92], [0.86, 110]].map(([x, y], i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: x * w, top: y, width: 4, height: 4, backgroundColor: '#FFF1D8' }, i % 2 ? a : b]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { position: 'absolute', left: 16, right: 16, textAlign: 'center', color: '#FFF1D8', fontSize: 15, fontWeight: '900' },
  sub: { position: 'absolute', left: 16, right: 16, textAlign: 'center', color: 'rgba(255,241,216,0.72)', fontSize: 13, fontWeight: '700' },
  bar: { position: 'absolute', left: 24, right: 24, bottom: 8, height: 10, borderWidth: 2, borderColor: '#000000', backgroundColor: '#3A3A40' },
});
