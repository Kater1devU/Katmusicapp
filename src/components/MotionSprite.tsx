// Plays a sheet of drawn poses forth and back at whatever rate the screen runs. Between two poses the GPU works out the
// picture itself: a second sheet says how far every point goes from one pose to the next (written by our renderer), so
// both poses are slid along that path and mixed. An arm really moves through the middle; nothing doubles or blurs.
//
// The sheets are big. They are unpacked once (on the JS thread) and copied once to the GPU; drawing then only reads
// GPU memory. Handing the packed image to the shader made the phone unpack it over and over: 150 ms a frame.
// If the phone still cannot keep up (fullClock's usePlain), the sheet is shown as an ordinary picture, pose by pose.
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Canvas, FilterMode, ImageShader, MipmapMode, Rect, Shader, Skia, useImage, type SkImage } from '@shopify/react-native-skia';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { usePlain } from '../player/fullClock';
import { halfDoes, usePlayerHalf, useWebImage } from '../desktop/webImages';
import { isGreyDots, markMissing } from './Cover';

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
uniform float pad;     // how close to a pose's edge may be read

float2 at(float n) { return float2(mod(n, cols), floor(n / cols)); }
float2 motion(float2 q) {
  float2 m = clamp(q / cell * mcell, float2(0.5), mcell - 0.5);
  return (mot.eval(at(f) * mcell + m).rg * 255.0 - 128.0) / 127.0 * reach;
}
half4 main(float2 p) {
  float2 q = p * scale;
  float2 v = motion(q);
  v = motion(q - a * v);
  float2 hi = cell - pad;
  half4 A = img.eval(at(f) * cell + clamp(q - a * v, float2(pad), hi));
  half4 B = img.eval(at(f + 1.0) * cell + clamp(q + (1.0 - a) * v, float2(pad), hi));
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
  fine?: boolean; // drawn much smaller than its sheet on a computer (its poses must have an empty border)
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
// On a computer (web drawing) every canvas has a GPU context of its own: a texture made outside it cannot be shown in it
const SHARED_GPU = Platform.OS !== 'web';
// The pictures are made for a phone (three pixels to a point). A computer has one or two, and shows them much smaller than
// they are: read point by point they glitter and go in steps when they move slowly, so there they come in smaller sizes too
// ... and may be unpacked at half their size (desktop/webImages.ts): stretched to the size they are drawn for
export const FIT = SHARED_GPU ? ('none' as const) : ('fill' as const);
export const FINE = SHARED_GPU ? undefined : { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };
// Unpacking a big picture takes a tenth of a second or more: one at a time, with room for taps in between
let queue: Promise<void> = Promise.resolve();
const inTurn = (job: () => void) => {
  queue = queue.then(() => new Promise<void>((done) => setTimeout(() => {
    try {
      job();
    } catch {}
    done();
  }, 60)));
};
// a picture (of the app, or at an address) as a GPU texture, made once; null size until it is there
function usePhoneImage(source: number | string | null, onError?: () => void) {
  const tex = useSharedValue<SkImage | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const packed = useImage(source, onError);
  useEffect(() => {
    if (!packed) return;
    let gone = false;
    inTurn(() => {
      if (gone) return;
      const raster = packed.makeNonTextureImage(); // unpacked here, not while drawing
      if (!raster) return;
      const w = raster.width();
      const h = raster.height();
      scheduleOnUI(() => {
        'worklet';
        const old = tex.value;
        const surface = Skia.Surface.MakeOffscreen(w, h);
        if (surface) {
          surface.getCanvas().drawImage(raster, 0, 0);
          surface.flush();
          tex.value = surface.makeImageSnapshot();
          surface.dispose();
          raster.dispose();
        } else tex.value = raster; // no room on the GPU: the unpacked picture will do
        old?.dispose();
        scheduleOnRN(setSize, { w, h });
      });
    });
    return () => {
      gone = true;
    };
  }, [packed, tex]);
  useEffect(
    () => () => {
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
    },
    [tex]
  );
  return { tex, size };
}
// the same on a computer, see desktop/webImages.ts
function useComputerImage(source: number | string | null, onError?: () => void, scale?: number): ReturnType<typeof usePhoneImage> {
  const player = usePlayerHalf();
  const { pic, tex } = useWebImage(source, (got) => {
    const dots = !!got && typeof source === 'string' && isGreyDots(got.w, got.h);
    if (dots) markMissing(source);
    if (dots || !got) onError?.();
    return dots;
  }, scale ? halfDoes(scale) : player);
  const w = pic?.w ?? 0;
  const h = pic?.h ?? 0;
  return { tex, size: useMemo(() => (w ? { w, h } : null), [w, h]) };
}
// `scale`: points on screen to a pixel of the picture, where it is not a player's (that one is worked out)
export const useGpuImage: (source: number | string | null, onError?: () => void, scale?: number) => ReturnType<typeof usePhoneImage> = SHARED_GPU ? usePhoneImage : useComputerImage;
export type GpuImage = ReturnType<typeof usePhoneImage>;

// a sprite inside somebody else's canvas; draws nothing until its pictures are there
export function SpriteRect({ sheet, motion, cols, frames, reach, cell, width, height, clock, fine }: Omit<Props, 'sheet' | 'motion'> & { sheet: GpuImage; motion: GpuImage }) {
  const [cw, ch] = cell;
  const mw = motion.size ? motion.size.w / cols : 1;
  const mh = motion.size ? motion.size.h / Math.ceil(frames / cols) : 1;
  const pad = fine && FINE ? 2.5 : 0.5;
  const uniforms = useDerivedValue(() => {
    const { f, a } = poseAt(clock.value, frames);
    return { cell: [cw, ch], mcell: [mw, mh], scale: [cw / width, ch / height], reach, cols, f, a, pad };
  }, [cw, ch, mw, mh, width, height, reach, cols, frames, pad]);
  if (!sheet.size || !motion.size || !EFFECT) return null;
  return (
    <Rect x={0} y={0} width={width} height={height}>
      <Shader source={EFFECT} uniforms={uniforms}>
        <ImageShader image={sheet.tex} fit={FIT} sampling={fine ? FINE : undefined} rect={{ x: 0, y: 0, width: sheet.size.w, height: sheet.size.h }} />
        <ImageShader image={motion.tex} fit={FIT} rect={{ x: 0, y: 0, width: motion.size.w, height: motion.size.h }} />
      </Shader>
    </Rect>
  );
}

function GpuSprite({ sheet, motion, width, height, ...p }: Props) {
  const img = useGpuImage(sheet, undefined, width / p.cell[0]);
  const mot = useGpuImage(motion);
  if (!img.size || !mot.size) return null;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        <SpriteRect sheet={img} motion={mot} width={width} height={height} {...p} />
      </Canvas>
    </View>
  );
}
