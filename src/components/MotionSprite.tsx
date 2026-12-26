// Plays a sheet of drawn poses forth and back at whatever rate the screen runs. Between two poses the GPU works out the
// picture itself: a second sheet says how far every point goes from one pose to the next (written by our renderer), so
// both poses are slid along that path and mixed. An arm really moves through the middle; nothing doubles or blurs.
//
// The sheets are big. They are unpacked once (on the JS thread) and copied once to the GPU; drawing then only reads
// GPU memory. Handing the packed image to the shader made the phone unpack it over and over: 150 ms a frame.
// If the phone still cannot keep up (fullClock's usePlain), the sheet is shown as an ordinary picture, pose by pose.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Fill, ImageShader, Shader, Skia, useImage, type SkImage } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { usePlain } from '../player/fullClock';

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

// which pose, and how far to the next: the poses are 1/30 s apart
function poseAt(ms: number, frames: number) {
  'worklet';
  const loop = 2 * (frames - 1);
  const s = ((ms / 1000) * 30) % loop;
  const pos = s <= frames - 1 ? s : loop - s;
  const f = Math.min(frames - 2, Math.floor(pos));
  return { f, a: pos - f };
}

export function MotionSprite(p: Props) {
  const plain = usePlain();
  return plain || !EFFECT ? <PlainSprite {...p} /> : <GpuSprite {...p} />;
}

// a sheet of poses as an ordinary picture: cheap, 30 poses a second
export function PlainSprite({ sheet, cols, frames, width, height, clock }: Omit<Props, 'motion' | 'cell' | 'reach'>) {
  const rows = Math.ceil(frames / cols);
  const pose = useDerivedValue(() => {
    const { f, a } = poseAt(clock.value, frames);
    return a > 0.5 ? f + 1 : f;
  }, [frames]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: -(pose.value % cols) * width }, { translateY: -Math.floor(pose.value / cols) * height }] }));
  return (
    <View pointerEvents="none" style={{ width, height, overflow: 'hidden' }}>
      <Animated.Image source={sheet} fadeDuration={0} style={[{ width: width * cols, height: height * rows }, st]} />
    </View>
  );
}

type Size = { w: number; h: number };
// an image of the app as a GPU texture, made once; null size until it is there
function useGpuImage(source: number) {
  const tex = useSharedValue<SkImage | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const packed = useImage(source);
  useEffect(() => {
    if (!packed) return;
    const raster = packed.makeNonTextureImage(); // unpacked here, not while drawing
    if (!raster) return;
    const w = raster.width();
    const h = raster.height();
    scheduleOnUI(() => {
      'worklet';
      const surface = Skia.Surface.MakeOffscreen(w, h);
      if (!surface) return;
      surface.getCanvas().drawImage(raster, 0, 0);
      surface.flush();
      tex.value = surface.makeImageSnapshot();
      surface.dispose();
      raster.dispose();
      scheduleOnRN(setSize, { w, h });
    });
    return () => {
      // give the GPU memory back, once the canvas that used it is gone
      setTimeout(
        () =>
          scheduleOnUI(() => {
            'worklet';
            const t = tex.value;
            tex.value = null;
            t?.dispose();
          }),
        600
      );
    };
  }, [packed, tex]);
  return { tex, size };
}

function GpuSprite({ sheet, motion, cell, cols, frames, reach, width, height, clock }: Props) {
  const img = useGpuImage(sheet);
  const mot = useGpuImage(motion);
  const [cw, ch] = cell;
  const mw = mot.size ? mot.size.w / cols : 1;
  const mh = mot.size ? mot.size.h / Math.ceil(frames / cols) : 1;
  const uniforms = useDerivedValue(() => {
    const { f, a } = poseAt(clock.value, frames);
    return { cell: [cw, ch], mcell: [mw, mh], scale: [cw / width, ch / height], reach, cols, f, a };
  }, [cw, ch, mw, mh, width, height, reach, cols, frames]);
  if (!img.size || !mot.size) return null;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill>
          <Shader source={EFFECT!} uniforms={uniforms}>
            <ImageShader image={img.tex} fit="none" rect={{ x: 0, y: 0, width: img.size.w, height: img.size.h }} />
            <ImageShader image={mot.tex} fit="none" rect={{ x: 0, y: 0, width: mot.size.w, height: mot.size.h }} />
          </Shader>
        </Fill>
      </Canvas>
    </View>
  );
}
