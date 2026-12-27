// The block theme on a holiday (data/seasons.ts): what hangs at the top (a picture of ours) and what is in the air.
// The air of the season takes the place of the scene's own snow or petals, so there is never more to draw than before.
import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useScreenSize } from '../../components/ScreenSize';
import { SEASON_ART, seasonStrips, useSeason, type SeasonId } from '../../data/seasons';

export function SeasonDecor() {
  const season = useSeason();
  const { width } = useScreenSize();
  if (!season) return null;
  const { n, w, h } = seasonStrips(width);
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <Image key={i} pointerEvents="none" source={SEASON_ART[season]} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: i * w, top: 0, width: w, height: h }} />
      ))}
    </>
  );
}

const rnd = (i: number, k: number) => {
  'worklet';
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const AIR: Record<SeasonId, { n: number; colors: string[]; bursts: number }> = {
  tet: { n: 30, colors: ['#FFD23C', '#FF8FB4', '#FFE98A', '#FFC1D6'], bursts: 1 },
  valentine: { n: 16, colors: ['#FF4F72', '#FF8FB4', '#FFFFFF'], bursts: 0 },
  moon: { n: 10, colors: ['#FFB347', '#FF8A3C', '#FFD27A'], bursts: 0 },
  halloween: { n: 22, colors: ['#FF9A3C', '#FFC25A', '#B07CFF'], bursts: 0 },
  xmas: { n: 60, colors: ['#FFFFFF', '#E6F0FF'], bursts: 0 },
  newyear: { n: 26, colors: ['#FFD23C', '#6FC8FF', '#FF7FB4', '#8CF08A'], bursts: 2 },
};
const FIRE = ['#FFD86B', '#FF6F91', '#7FD8FF', '#9CFF8A', '#D9A8FF'];
const SPARKS = 40; // squares in one burst of the fireworks
// a heart of squares: x, y, width of each row
const HEART = [[1, 0, 2], [4, 0, 2], [0, 1, 7], [0, 2, 7], [1, 3, 5], [2, 4, 3], [3, 5, 1]];

export function SeasonAir({ season, clock }: { season: SeasonId; clock: SharedValue<number> }) {
  const { width, height } = useScreenSize();
  const looks = useMemo(() => {
    const { n, colors } = AIR[season];
    return Array.from({ length: n }, (_, i) => ({ a: rnd(i, 21), b: rnd(i, 22), c: rnd(i, 23), color: Skia.Color(colors[i % colors.length]) }));
  }, [season]);
  const fire = useMemo(() => FIRE.map((c) => Skia.Color(c)), []);
  const bursts = AIR[season].bursts;
  const picture = useDerivedValue(() => {
    const t = clock.value / 1000;
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const paint = Skia.Paint();
    const u = Math.min(1.35, width / 390);
    const rect = (x: number, y: number, w: number, h: number) => canvas.drawRect(Skia.XYWHRect(x, y, w, h), paint);
    for (let i = 0; i < looks.length; i++) {
      const { a, b, c, color } = looks[i];
      paint.setColor(color);
      if (season === 'xmas') {
        const k = (t * (0.05 + 0.05 * b) + a) % 1;
        const s = (2 + Math.round(c * 2)) * u;
        paint.setAlphaf(0.55 + 0.45 * b);
        rect(((c * 1.3 + 0.1) % 1) * width + Math.sin(t * (0.6 + a) + i) * 14 * u, k * (height + 20) - 10, s, s);
      } else if (season === 'tet' || season === 'newyear') {
        // petals; on New Year slips of paper, which turn faster
        const paper = season === 'newyear';
        const k = (t * (0.035 + 0.03 * b) + a) % 1;
        const s = (3 + Math.round(c * 2)) * u;
        const flip = Math.abs(Math.sin(t * (2 + b * 2) * (paper ? 1.7 : 1) + i));
        paint.setAlphaf(0.9);
        rect(((c + k * 0.4) % 1) * width + Math.sin(t * (0.9 + a) + i * 3) * 22 * u, k * (height + 20) - 10, Math.max(u, s * flip), s * (paper ? 1.4 : 0.75));
      } else if (season === 'valentine') {
        const k = (t * (0.028 + 0.022 * b) + a) % 1;
        const s = (1.4 + 1.7 * c) * u;
        const x = (0.04 + 0.92 * c) * width + Math.sin(t * (0.7 + a) + i) * 16 * u;
        const y = height * (1.04 - k * 1.1);
        paint.setAlphaf(Math.min(1, k * 8) * Math.min(1, (1 - k) * 4) * 0.85);
        for (let r = 0; r < HEART.length; r++) rect(x + HEART[r][0] * s, y + HEART[r][1] * s, HEART[r][2] * s, s);
      } else if (season === 'moon') {
        // paper lanterns let go into the sky
        const k = (t * (0.012 + 0.010 * b) + a) % 1;
        const s = (2 + 2.6 * c) * u;
        const x = (0.05 + 0.88 * ((c * 3.7 + a) % 1)) * width + Math.sin(t * 0.35 + i * 2) * 20 * u;
        const y = height * (1.05 - k * 1.15);
        const seen = Math.min(1, k * 7) * Math.min(1, (1 - k) * 4);
        const flick = 0.85 + 0.15 * Math.sin(t * 7 + i * 3);
        paint.setAlphaf(0.10 * seen * flick);
        rect(x - 3 * s, y - 2 * s, 11 * s, 11 * s);
        paint.setAlphaf(0.92 * seen);
        rect(x, y, 5 * s, 5 * s);
        rect(x + 0.5 * s, y - s, 4 * s, s);
        rect(x + 0.5 * s, y + 5 * s, 4 * s, s);
        paint.setColor(Skia.Color('#FFF3C4'));
        paint.setAlphaf(0.9 * seen * flick);
        rect(x + 1.5 * s, y + 3 * s, 2 * s, 2 * s);
      } else if (i < 6) {
        // bats: a body and two wings that go up and down
        const s = (1.6 + 1.2 * b) * u;
        const way = i % 2 ? 1 : -1;
        const run = (t * (0.05 + 0.03 * a) + c) % 1;
        const x = (way > 0 ? run : 1 - run) * (width + 80 * u) - 40 * u;
        const y = height * (0.10 + 0.40 * b) + Math.sin(t * (1.1 + a) + i * 2) * 34 * u;
        const w = Math.sin(t * 11 + i * 1.9) > 0 ? -1 : 1;
        paint.setColor(Skia.Color('#17101F'));
        paint.setAlphaf(0.92);
        rect(x - s, y - s, 2 * s, 3 * s);
        rect(x - 2 * s, y - 2 * s, s, s);
        rect(x + s, y - 2 * s, s, s);
        for (let q = -1; q <= 1; q += 2) {
          rect(q > 0 ? x + s : x - 3 * s, y + (w * s) / 2, 2 * s, 1.5 * s);
          rect(q > 0 ? x + 3 * s : x - 5 * s, y + w * s, 2 * s, 1.5 * s);
          rect(q > 0 ? x + 5 * s : x - 6 * s, y + w * 2 * s, s, s);
        }
      } else {
        const k = (t * (0.03 + 0.03 * b) + a) % 1;
        const s = (2 + Math.round(c * 2)) * u;
        paint.setAlphaf(Math.sin(k * Math.PI) * (0.55 + 0.45 * Math.sin(t * 4 + i)));
        rect((0.04 + 0.92 * c) * width + Math.sin(t * 0.8 + i) * 18 * u, height * (1 - k * 0.75), s, s);
      }
    }
    // fireworks: one goes up, bursts into squares, they fall and go out
    for (let q = 0; q < bursts; q++) {
      const len = 3.4;
      const at = t / len + q * 0.53;
      const n = Math.floor(at) + q * 57;
      const k = (at - Math.floor(at)) * len;
      const x = width * (0.14 + 0.72 * rnd(n, 1));
      const y = height * (0.07 + 0.27 * rnd(n, 2));
      const size = (58 + 46 * rnd(n, 3)) * u;
      paint.setColor(fire[Math.floor(rnd(n, 4) * fire.length)]);
      if (k < 0.7) {
        const r = k / 0.7;
        const hy = height * 0.62 + (y - height * 0.62) * (1 - (1 - r) * (1 - r));
        for (let j = 0; j < 4; j++) {
          paint.setAlphaf((1 - j / 4) * 0.8);
          rect(x - u, hy + j * 7 * u, 2.4 * u, 5 * u);
        }
      } else {
        const r = (k - 0.7) / (len - 0.7);
        const out = 1 - Math.pow(1 - r, 3.2);
        for (let j = 0; j < SPARKS; j++) {
          const ring = j % 3 === 0 ? 0.55 : 1;
          const an = (j / SPARKS) * Math.PI * 2 + rnd(n, 5) + (ring < 1 ? 0.2 : 0);
          const d = size * ring * out * (0.86 + 0.28 * rnd(j, n % 31));
          const s = (5.2 - 2.4 * r) * u;
          const fade = Math.min(1, (1 - r) * 1.8) * (r > 0.45 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 13 + j * 2.7)) : 1);
          if (j % 5 === 0) paint.setColor(fire[(n + 2) % fire.length]);
          else if (j % 5 === 1) paint.setColor(fire[Math.floor(rnd(n, 4) * fire.length)]);
          paint.setAlphaf(Math.max(0, fade));
          rect(x + Math.cos(an) * d, y + Math.sin(an) * d + 44 * u * r * r, s, s);
        }
      }
    }
    return rec.finishRecordingAsPicture();
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}
