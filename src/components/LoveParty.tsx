// Fireworks and falling hearts over the Love page on a day worth celebrating. All square pixels; one picture per frame.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useReducedMotion } from '../motion';
import { useScreenSize } from './ScreenSize';

const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
const COLORS = ['#FFD23F', '#FF6B9A', '#7BF0F0', '#B98CFF', '#8CFF9A', '#FFA24F'];
const PINKS = ['#FF6B9A', '#FF9CC6', '#FF4F86'];
const rnd = (i: number, k: number) => {
  'worklet';
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export function LoveParty() {
  const { width, height } = useScreenSize();
  const still = useReducedMotion();
  const t = useSharedValue(0);
  useFrameCallback((f) => {
    'worklet';
    t.value = f.timeSinceFirstFrame / 1000;
  }, !still);
  const picture = useDerivedValue(() => {
    const now = t.value;
    const rec = Skia.PictureRecorder();
    const c = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const p = Skia.Paint();
    // hearts falling
    for (let i = 0; i < 16; i++) {
      const life = 6 + rnd(i, 1) * 4;
      const at = now - rnd(i, 2) * life;
      if (at < 0) continue;
      const u = (at / life) % 1;
      const s = 2 + Math.floor(rnd(i, 3) * 3);
      const x = Math.round(rnd(i, 4) * width + Math.sin(now * 1.2 + i) * 16);
      const y = Math.round(u * (height + 60) - 40);
      p.setColor(Skia.Color(PINKS[i % 3]));
      p.setAlphaf(0.85 * (1 - u * u));
      for (let r = 0; r < 6; r++) for (let k = 0; k < 7; k++) if (HEART[r][k] === '1') c.drawRect(Skia.XYWHRect(x + k * s, y + r * s, s, s), p);
    }
    // fireworks: three launchers taking turns; a spark climbs, then bursts into two rings that fall
    for (let b = 0; b < 3; b++) {
      const at = now - b * 0.8;
      if (at < 0) continue;
      const shot = Math.floor(at / 2.4);
      const u = at - shot * 2.4;
      const id = shot * 3 + b;
      const x = (0.15 + 0.7 * rnd(id, 7)) * width;
      const top = (0.12 + 0.28 * rnd(id, 8)) * height;
      p.setColor(Skia.Color(COLORS[Math.floor(rnd(id, 9) * 6)]));
      if (u < 0.7) {
        const e = 1 - (1 - u / 0.7) * (1 - u / 0.7);
        for (let k = 0; k < 4; k++) {
          p.setAlphaf(1 - k * 0.24);
          c.drawRect(Skia.XYWHRect(Math.round(x) - 2, height + (top - height) * e + k * 9, 4, 6), p);
        }
        continue;
      }
      const v = (u - 0.7) / 1.7;
      const out = 1 - (1 - v) * (1 - v) * (1 - v);
      for (let k = 0; k < 36; k++) {
        const ring = k % 2;
        const a = (k / 36) * Math.PI * 2 + id;
        const r = out * (ring ? 100 : 58) * (0.85 + 0.3 * rnd(k, id));
        const s = v > 0.6 ? 3 : 5;
        // each spark blinks as it dies
        p.setAlphaf(Math.max(0, 1 - v) * (v > 0.5 && Math.floor(now * 14 + k) % 2 ? 0.35 : 1));
        c.drawRect(Skia.XYWHRect(Math.round(x + Math.cos(a) * r), Math.round(top + Math.sin(a) * r + v * v * 60), s, s), p);
      }
    }
    return rec.finishRecordingAsPicture();
  });
  if (still) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}
