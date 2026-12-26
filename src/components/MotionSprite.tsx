// Plays a sheet of drawn poses forth and back at whatever rate the screen runs. Between two poses the GPU works out the
// picture itself: a second sheet says how far every point goes from one pose to the next (written by our renderer), so
// both poses are slid along that path and mixed. An arm really moves through the middle; nothing doubles or blurs.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Fill, ImageShader, Shader, Skia, useImage } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

const EFFECT = Skia.RuntimeEffect.Make(`
uniform shader img;
uniform shader mot;
uniform float2 cell;   // one pose, in sheet pixels
uniform float2 mcell;  // the same in the motion sheet
uniform float2 scale;  // screen point -> sheet pixel
uniform float reach;   // sheet pixels at full motion
uniform float cols;
uniform float f;       // pose
uniform float a;       // how far on the way to the next one

float2 at(float n) { return float2(mod(n, cols), floor(n / cols)); }
float2 motion(float2 q) {
  float2 m = clamp(q / cell * mcell, float2(0.5), mcell - 0.5);
  return (mot.eval(at(f) * mcell + m).rg * 255.0 - 128.0) / 127.0 * reach;
}
half4 main(float2 p) {
  float2 q = p * scale;
  float2 v = motion(q);
  v = motion(q - a * v);
  float2 hi = cell - 0.5;
  half4 A = img.eval(at(f) * cell + clamp(q - a * v, float2(0.5), hi));
  half4 B = img.eval(at(f + 1.0) * cell + clamp(q + (1.0 - a) * v, float2(0.5), hi));
  return mix(A, B, half(a));
}
`);

type Props = {
  sheet: number;
  motion: number;
  cell: [number, number];
  cols: number;
  frames: number;
  reach: number; // sheet pixels
  width: number;
  height: number;
  clock: SharedValue<number>; // ms
};
const full = (i: { width(): number; height(): number }) => ({ x: 0, y: 0, width: i.width(), height: i.height() });

export function MotionSprite({ sheet, motion, cell, cols, frames, reach, width, height, clock }: Props) {
  const img = useImage(sheet);
  const mot = useImage(motion);
  const [cw, ch] = cell;
  const mw = mot ? mot.width() / cols : 1;
  const mh = mot ? mot.height() / Math.ceil(frames / cols) : 1;
  const uniforms = useDerivedValue(() => {
    const loop = 2 * (frames - 1);
    const s = ((clock.value / 1000) * 30) % loop; // the poses are 1/30 s apart
    const pos = s <= frames - 1 ? s : loop - s;
    const f = Math.min(frames - 2, Math.floor(pos));
    return { cell: [cw, ch], mcell: [mw, mh], scale: [cw / width, ch / height], reach, cols, f, a: pos - f };
  }, [cw, ch, mw, mh, width, height, reach, cols, frames]);
  if (!EFFECT || !img || !mot) return null;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill>
          <Shader source={EFFECT} uniforms={uniforms}>
            <ImageShader image={img} fit="none" rect={full(img)} />
            <ImageShader image={mot} fit="none" rect={full(mot)} />
          </Shader>
        </Fill>
      </Canvas>
    </View>
  );
}
