// What moves in the phonk scenes of the Blocks theme (27/12): a neon street with our car drifting through it (violet, or
// red and black) and a player's room. The scenes themselves are pictures of our own, drawn ahead of time.
//   street  the car trembles with its engine, smoke rolls off the back wheels, sparks, signs that buzz, light under the car
//   room    music bars and a small game on the two screens, turning fans, the sign breathing with the beat
// Positions are in the pictures' own pixels (1080 x 2340), printed by the renderer.
import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { BlendMode, Canvas, Picture, Skia, TileMode } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { MotionSprite } from '../../components/MotionSprite';
import { useScreenSize } from '../../components/ScreenSize';
import { blocksLayout, IW } from './blocks';
import { SCENE_DATA } from './blocksScenes';

export type PhonkScene = 'drift' | 'driftred' | 'gaming';
export const isPhonk = (s: string): s is PhonkScene => s === 'drift' || s === 'driftred' || s === 'gaming';
// a colour and the same one with nothing of it left, for a glow's edge
const fade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [Skia.Color(hex), Skia.Color(`rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0)`)];
};
const BEAT = 0.46; // seconds: 130 to the minute

const hash = (a: number, b: number) => {
  'worklet';
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
// 1 on the beat, falling off until the next one
const kick = (t: number) => {
  'worklet';
  return Math.pow(1 - ((t / BEAT) % 1), 2.2);
};

// the people (their poses are few and calm, so their time runs slower than the other scenes' people) and, in the street,
// the car they sit in: cut out of the still and shaken a little over it
export function PhonkActors({ scene, love, clock }: { scene: PhonkScene; love: boolean; clock: SharedValue<number> }) {
  const { width, height } = useScreenSize();
  const strip = SCENE_DATA[scene][love ? 'love' : 'solo'];
  const { image } = blocksLayout(width, height, false);
  const k = image.w / IW;
  const slow = useDerivedValue(() => clock.value * (strip.rate ?? 1), [strip.rate]);
  const shake = useAnimatedStyle(() => {
    if (scene === 'gaming') return { transform: [{ translateY: 0 }, { rotate: '0deg' }] };
    const t = clock.value / 1000;
    const y = 0.8 * Math.sin(t * 41) + 0.6 * Math.sin(t * 67 + 1) - 1.6 * kick(t);
    return { transform: [{ translateY: y * k }, { rotate: `${0.05 * Math.sin(t * 5.1)}deg` }] };
  }, [scene, k]);
  const [x0, y0, x1, y1] = strip.crop;
  const car = strip.car;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transformOrigin: [image.x + 480 * k, image.y + 1700 * k, 0] }, shake]}>
      {car ? <Image source={car.sheet} fadeDuration={0} style={{ position: 'absolute', left: image.x + car.crop[0] * k, top: image.y + car.crop[1] * k, width: (car.crop[2] - car.crop[0]) * k, height: (car.crop[3] - car.crop[1]) * k }} /> : null}
      <View style={{ position: 'absolute', left: image.x + x0 * k, top: image.y + y0 * k }}>
        <MotionSprite key={strip.sheet} sheet={strip.sheet} motion={strip.motion} cell={[x1 - x0, y1 - y0]} cols={strip.cols} frames={strip.frames ?? 14} reach={8} width={(x1 - x0) * k} height={(y1 - y0) * k} clock={slow} />
      </View>
    </Animated.View>
  );
}

// signs and lamps of the street: x, y, radius, which colour
const SIGNS = [[985, 1090, 150, 0], [78, 1228, 130, 1], [906, 1172, 120, 1], [164, 1170, 130, 2], [972, 1162, 120, 2], [87, 1162, 110, 2], [262, 1255, 80, 0], [819, 1254, 80, 3]];
const NEON = {
  drift: { signs: ['#FF3FB4', '#38D8FF', '#A24BFF', '#FF4B6E'], under: '#FF3FC0', head: '#CFF4FF', smoke: ['#F3D3F0', '#D79BE0', '#B7A0F0'], spark: '#FFD9F4' },
  driftred: { signs: ['#FF3A32', '#FFE4DC', '#FF2E28', '#FF8A3A'], under: '#FF2A22', head: '#FFF1E6', smoke: ['#EADCDC', '#C79A9C', '#A87A7E'], spark: '#FFC27A' },
};
const SMOKE = 18;

export function PhonkLights({ scene, clock }: { scene: PhonkScene; clock: SharedValue<number> }) {
  return scene === 'gaming' ? <RoomLights clock={clock} /> : <StreetLights scene={scene} clock={clock} />;
}

function StreetLights({ scene, clock }: { scene: 'drift' | 'driftred'; clock: SharedValue<number> }) {
  const { width, height } = useScreenSize();
  const ink = useMemo(() => {
    const n = NEON[scene];
    return { signs: n.signs.map(fade), under: fade(n.under), head: fade(n.head), smoke: n.smoke.map((c) => Skia.Color(c)), spark: Skia.Color(n.spark) };
  }, [scene]);
  const picture = useDerivedValue(() => {
    const t = clock.value / 1000;
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const { image } = blocksLayout(width, height, false);
    const k = image.w / IW;
    const beat = kick(t);
    // a soft light, wider than it is high when `flat` is under 1
    const glow = (x: number, y: number, r: number, colors: ReturnType<typeof Skia.Color>[], a: number, flat = 1) => {
      if (a <= 0.01) return;
      const p = Skia.Paint();
      p.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, r * k, colors, null, TileMode.Clamp));
      p.setAlphaf(Math.min(1, a));
      p.setBlendMode(BlendMode.Screen);
      canvas.save();
      canvas.translate(image.x + x * k, image.y + y * k);
      canvas.scale(1, flat);
      canvas.drawCircle(0, 0, r * k, p);
      canvas.restore();
    };
    for (let i = 0; i < SIGNS.length; i++) {
      const [x, y, r, c] = SIGNS[i];
      // most of the time a sign only hums; now and then one stutters
      const bad = hash(Math.floor(t / 2.7 + i * 0.37), i) > 0.72;
      const f = bad ? (hash(Math.floor(t * 14), i + 3) > 0.45 ? 1 : 0) : 0.62 + 0.1 * Math.sin(t * 7 + i * 2) + 0.28 * beat;
      glow(x, y, r, ink.signs[c], 0.26 * f);
    }
    glow(470, 1742, 430, ink.under, 0.26 + 0.34 * beat, 0.2);
    const flick = 0.5 + 0.06 * Math.sin(t * 31);
    glow(395, 1668, 90, ink.head, flick);
    glow(152, 1624, 72, ink.head, flick);
    // smoke: cubes that roll off the back wheels, grow and thin out
    const paint = Skia.Paint();
    for (let i = 0; i < SMOKE; i++) {
      const life = t * (0.42 + 0.16 * hash(i, 5)) + i / SMOKE;
      const u = life % 1;
      const n = Math.floor(life);
      const r1 = hash(i, n + 11);
      const r2 = hash(i + 40, n + 7);
      const s = (16 + 74 * Math.sqrt(u) * (0.55 + 0.6 * r1)) * k;
      const x = image.x + (800 + 60 * r2 + (110 + 230 * r1) * u) * k;
      const y = image.y + (1636 - 24 * r1 - (40 + 190 * r2) * u * u - s / k / 2) * k;
      paint.setColor(ink.smoke[i % ink.smoke.length]);
      paint.setAlphaf(0.34 * Math.min(1, u * 8) * Math.pow(1 - u, 1.3));
      canvas.save();
      canvas.rotate((r1 - 0.5) * 90 * u, x, y);
      canvas.drawRect(Skia.XYWHRect(x - s / 2, y - s / 2, s, s), paint);
      canvas.restore();
    }
    // sparks off the road, in bursts
    paint.setColor(ink.spark);
    for (let i = 0; i < 12; i++) {
      const life = t * 1.5 + i / 12;
      const u = life % 1;
      const n = Math.floor(life);
      if (hash(n, 3) < 0.45) continue;
      const r1 = hash(i, n);
      const r2 = hash(i + 9, n);
      const s = (3 + 4 * r2) * k;
      paint.setAlphaf(0.95 * (1 - u));
      canvas.drawRect(Skia.XYWHRect(image.x + (806 + (90 + 240 * r1) * u) * k, image.y + (1640 - (60 + 150 * r2) * u + 190 * u * u) * k, s * 1.8, s), paint);
    }
    return rec.finishRecordingAsPicture();
  }, [width, height, ink]);
  return <Layer picture={picture} />;
}

const BARS = 11;
const FANS = [[1024.4, 1439.7, 0], [1024.4, 1346.5, 1], [1024.3, 1253.4, 2]];

function RoomLights({ clock }: { clock: SharedValue<number> }) {
  const { width, height } = useScreenSize();
  const ink = useMemo(() => {
    const mix = (a: number[], b: number[], t: number) => Skia.Color(`rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`);
    return {
      bars: Array.from({ length: BARS }, (_, i) => mix([255, 96, 190], [92, 232, 255], i / (BARS - 1))),
      top: Skia.Color('#FFFFFF'),
      dash: Skia.Color('#FFFFFF'),
      post: Skia.Color('#5AF0FF'),
      fans: ['#58E2FF', '#A66BFF', '#FF62B8'].map((c) => Skia.Color(c)),
      hub: Skia.Color('#15101F'),
      sign: fade('#FF4FC0'),
      hue: ['#FF4FC0', '#8A5BFF', '#3FD6FF'].map(fade),
    };
  }, []);
  const picture = useDerivedValue(() => {
    const t = clock.value / 1000;
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const { image } = blocksLayout(width, height, false);
    const k = image.w / IW;
    const beat = kick(t);
    const paint = Skia.Paint();
    const rect = (x: number, y: number, w: number, h: number) => canvas.drawRect(Skia.XYWHRect(image.x + x * k, image.y + y * k, w * k, h * k), paint);
    const glow = (x: number, y: number, r: number, colors: ReturnType<typeof Skia.Color>[], a: number, flat: number) => {
      if (a <= 0.01) return;
      const p = Skia.Paint();
      p.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, r * k, colors, null, TileMode.Clamp));
      p.setAlphaf(Math.min(1, a));
      p.setBlendMode(BlendMode.Screen);
      canvas.save();
      canvas.translate(image.x + x * k, image.y + y * k);
      canvas.scale(1, flat);
      canvas.drawCircle(0, 0, r * k, p);
      canvas.restore();
    };
    // the sign on the wall and the strip under the desk
    glow(540, 428, 420, ink.sign, 0.1 + 0.22 * beat, 0.42);
    const h = (t / 5) % 3;
    const h0 = Math.floor(h);
    glow(540, 1530, 560, ink.hue[h0], 0.26 * (1 - (h - h0)), 0.26);
    glow(540, 1530, 560, ink.hue[(h0 + 1) % 3], 0.26 * (h - h0), 0.26);
    // the right screen: music bars, in whole steps
    for (let i = 0; i < BARS; i++) {
      const wave = Math.abs(Math.sin(t * (2.3 + 0.31 * i) + i * 1.9)) * 0.62 + 0.38 * beat * (1 - Math.abs(i - 5) / 9);
      const steps = 1 + Math.round(wave * 15);
      const x = 829 - i * 25.05;
      paint.setColor(ink.bars[i]);
      paint.setAlphaf(0.95);
      for (let j = 0; j < steps; j++) rect(x, 1391 - j * 9.6, 17, 7.4);
      paint.setColor(ink.top);
      paint.setAlphaf(0.85);
      rect(x, 1391 - steps * 9.6, 17, 3);
    }
    // the left one: a road running towards us
    for (let j = 0; j < 7; j++) {
      const u = (t * 0.85 + j / 7) % 1;
      const q = u * u;
      paint.setAlphaf(Math.min(1, u * 5));
      paint.setColor(ink.dash);
      rect(366 - (2 + 5 * q), 1339 + 62 * q, 4 + 10 * q, 2 + 7 * q);
      paint.setColor(ink.post);
      const side = 40 + 64 * q;
      rect(367 - side - (4 + 5 * q), 1339 + 60 * q, 8 + 11 * q, 3 + 6 * q);
      rect(367 + side - (4 + 5 * q), 1339 + 60 * q, 8 + 11 * q, 3 + 6 * q);
    }
    // the fans
    for (let i = 0; i < FANS.length; i++) {
      const [x, y] = FANS[i];
      paint.setColor(ink.hub);
      paint.setAlphaf(1);
      rect(x - 24, y - 24, 48, 48);
      paint.setColor(ink.fans[i]);
      paint.setAlphaf(0.92);
      for (let b = 0; b < 2; b++) {
        canvas.save();
        canvas.rotate(t * 260 * (i === 1 ? -1 : 1) + b * 90, image.x + x * k, image.y + y * k);
        rect(x - 22, y - 5, 44, 10);
        canvas.restore();
      }
      paint.setColor(ink.hub);
      paint.setAlphaf(1);
      rect(x - 7, y - 7, 14, 14);
    }
    return rec.finishRecordingAsPicture();
  }, [width, height, ink]);
  return <Layer picture={picture} />;
}

function Layer({ picture }: { picture: ReturnType<typeof useDerivedValue<import('@shopify/react-native-skia').SkPicture>> }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}
