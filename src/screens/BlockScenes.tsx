// The moving pictures of the block players, each drawn by the GPU in one go (27/12). Before, every layer was a view of
// its own that had to be updated on every frame, a dozen of them: at 144 Hz the phone could not keep that up, and the
// characters had only 30 poses a second. Here a frame is one small set of numbers handed to one canvas, and nothing in
// these players' views moves by itself.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BlendColor, Canvas, Circle, Fill, Group, Image as SkiaImage, ImageShader, Rect, RoundedRect, Shader, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { thumbCandidates } from '../components/Cover';
import { FINE, FIT, SpriteRect, useGpuImage, type GpuImage } from '../components/MotionSprite';
import { CART, DANCE, DISCO, STRIP } from './blockPlayersData';

const CLOUD = require('../../assets/art/cloud.webp');
const MOON = require('../../assets/art/moon.webp');
const NOTE = require('../../assets/art/note.webp');
const DISC = require('../../assets/players/disc.webp');

// a picture as a shader's child, in its own pixels
export const Tex = ({ g, repeat }: { g: GpuImage; repeat?: boolean }) => <ImageShader image={g.tex} fit={FIT} sampling={FINE} tx={repeat ? 'repeat' : 'clamp'} ty="clamp" rect={{ x: 0, y: 0, width: g.size!.w, height: g.size!.h }} />;

// ---- the mine cart
export const ramp = (x: number, a: number, b: number) => {
  'worklet';
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
// how dark, and how red, the sky is at a point of the song
const nightAt = (s: number) => {
  'worklet';
  return Math.max(1 - ramp(s, 0, 0.07), ramp(s, 0.68, 0.86));
};
const duskAt = (s: number) => {
  'worklet';
  return Math.max(ramp(s, 0, 0.05) * (1 - ramp(s, 0.07, 0.18)), ramp(s, 0.55, 0.7) * (1 - ramp(s, 0.78, 0.9)));
};

const LAND = Skia.RuntimeEffect.Make(`
uniform shader day;
uniform shader dark;
uniform shader far;
uniform shader farDark;
uniform shader cloud;
uniform shader moon;
uniform float2 size;     // the screen
uniform float u;         // screen points for one pixel of the pictures
uniform float2 nearAt;   // x: how far it has rolled, in pixels; y: its top on the screen
uniform float2 farAt;
uniform float4 pics;     // heights: near, far; the cloud picture's size
uniform float rail;      // the rails' line on the screen
uniform float night;
uniform float dusk;
uniform float2 sunAt;
uniform float2 moonAt;
uniform float3 moonPic;  // its picture's size, and its size on the screen
uniform float4 clouds;   // left and top of the two

half3 three(half3 a, half3 b, half3 c, float t) { return t < 0.5 ? mix(a, b, half(t * 2.0)) : mix(b, c, half(t * 2.0 - 1.0)); }
half4 puff(float2 p, float2 at, float w) {
  float2 q = (p - at) / w * pics.z;
  if (q.x < 0.0 || q.y < 0.0 || q.x > pics.z || q.y > pics.w) return half4(0.0);
  return cloud.eval(q);
}
half4 main(float2 p) {
  half4 n = half4(0.0);
  float2 q = float2(p.x / u + nearAt.x, (p.y - nearAt.y) / u);
  if (q.y > 0.0) {
    q.y = min(q.y, pics.x - 1.0);
    if (night < 0.996) n = day.eval(q);
    if (night > 0.004) n = mix(n, dark.eval(q), half(night));
  }
  half3 c = n.rgb;
  if (n.a < 0.996) {
    float t = clamp(p.y / rail, 0.0, 1.0);
    half3 s = three(half3(0.353, 0.651, 0.941), half3(0.663, 0.839, 0.980), half3(0.863, 0.937, 0.984), t);
    s = mix(s, three(half3(0.290, 0.243, 0.525), half3(0.878, 0.439, 0.541), half3(1.0, 0.706, 0.416), t), half(dusk));
    if (night > 0.0) {
      s = mix(s, three(half3(0.043, 0.063, 0.188), half3(0.102, 0.129, 0.322), half3(0.200, 0.208, 0.431), t), half(night));
      // stars: at most one small square in each cell
      float2 g = floor(p / 34.0), r = fract(sin(float2(dot(g, float2(127.1, 311.7)), dot(g, float2(269.5, 183.3)))) * 43758.5453);
      float2 d = p - (g * 34.0 + 3.0 + r * 26.0);
      float w = r.x > 0.8 ? 3.4 : 2.0;
      if (r.y > 0.45 && d.x > 0.0 && d.y > 0.0 && d.x < w && d.y < w) s = mix(s, half3(1.0, 0.98, 0.9), half(night * (1.0 - t)));
    }
    float2 e = abs(p - sunAt);
    float m = max(e.x, e.y);
    if (m < 38.0) s = m < 21.0 ? half3(1.0, 0.953, 0.690) : m < 28.0 ? half3(1.0, 0.851, 0.353) : mix(s, half3(1.0, 0.886, 0.471), 0.32);
    float2 mq = (p - moonAt) / moonPic.z * moonPic.x;
    if (mq.x > 0.0 && mq.y > 0.0 && mq.x < moonPic.x && mq.y < moonPic.y) { half4 o = moon.eval(mq); s = o.rgb + s * (1.0 - o.a); }
    half cl = half(1.0 - 0.75 * night);
    half4 k = puff(p, clouds.xy, 180.0) * 0.9 * cl;
    s = k.rgb + s * (1.0 - k.a);
    k = puff(p, clouds.zw, 120.0) * 0.8 * cl;
    s = k.rgb + s * (1.0 - k.a);
    float2 f = float2(p.x / u + farAt.x, (p.y - farAt.y) / u);
    if (f.y > 0.0) {
      f.y = min(f.y, pics.y - 1.0);
      half4 h = night < 0.996 ? far.eval(f) : half4(0.0);
      if (night > 0.004) h = mix(h, farDark.eval(f), half(night));
      s = h.rgb + s * (1.0 - h.a);
    }
    c += s * (1.0 - n.a);
  }
  if (dusk > 0.0 && p.y < rail + 40.0) c = mix(c, half3(1.0, 0.541, 0.290), half(0.2 * dusk));
  c = mix(c, half3(0.078, 0.047, 0.102), half(0.62 * clamp((p.y - rail - 24.0) / (size.y - rail - 24.0), 0.0, 1.0)));
  return half4(c, 1.0);
}
`);

export type CartLayout = { W: number; H: number; u: number; rail: number; top: number; farTop: number; cartX: number; cartTop: number; inset: number };
export const CartScene = React.memo(function CartScene({ at, clock, share, hop, love }: { at: CartLayout; clock: SharedValue<number>; share: SharedValue<number>; hop: SharedValue<number>; love: boolean }) {
  const { W, H, u, rail, top, farTop, cartX, cartTop, inset } = at;
  const v = love ? CART.love : CART.solo;
  const day = useGpuImage(STRIP.day);
  const far = useGpuImage(STRIP.far);
  const cloud = useGpuImage(CLOUD);
  const moon = useGpuImage(MOON);
  const sheet = useGpuImage(v.day);
  const motion = useGpuImage(v.motion);
  const dark = useGpuImage(STRIP.night);
  const farDark = useGpuImage(STRIP.farNight);
  const sheetDark = useGpuImage(v.night);
  const cs = CART.w * u;
  const cloudW = cloud.size?.w ?? 1;
  const cloudH = cloud.size?.h ?? 1;
  const moonW = moon.size?.w ?? 1;
  const moonH = moon.size?.h ?? 1;
  const uniforms = useDerivedValue(() => {
    const t = clock.value / 1000;
    const s = share.value;
    // sun and moon go over in an arc
    const arc = (a: number, b: number) => {
      const k = Math.min(1.1, Math.max(-0.1, (s - a) / (b - a)));
      return [k * (W + 60) - 32, inset + 52 + (2 * k - 1) * (2 * k - 1) * H * 0.3];
    };
    return {
      size: [W, H],
      u,
      nearAt: [(t * 330) % STRIP.w, top],
      farAt: [(t * 34) % STRIP.farW, farTop],
      pics: [STRIP.h, STRIP.farH, cloudW, cloudH],
      rail,
      night: nightAt(s),
      dusk: duskAt(s),
      sunAt: arc(0, 0.76),
      moonAt: arc(0.7, 1.35),
      moonPic: [moonW, moonH, 50],
      clouds: [W - ((t * 11 + 40) % (W + 190)), inset + 60, W - ((t * 7 + W * 0.7) % (W + 130)), inset + 150],
    };
  }, [W, H, u, top, farTop, rail, inset, cloudW, cloudH, moonW, moonH]);
  // a knock at every rail joint, a hop when tapped
  const cart = useDerivedValue(() => {
    const t = clock.value / 1000;
    const joint = Math.pow(Math.abs(Math.sin(t * 5.2)), 14);
    return [{ translateX: cartX }, { translateY: cartTop - joint * 2.2 - hop.value }, { translateX: cs / 2 }, { translateY: cs }, { rotate: ((Math.sin(t * 2.6) * 0.7 - hop.value * 0.1) * Math.PI) / 180 }, { translateX: -cs / 2 }, { translateY: -cs }];
  }, [cartX, cartTop, cs]);
  const dim = useDerivedValue(() => nightAt(share.value));
  const cell: [number, number] = [CART.w, CART.h];
  if (!LAND || !day.size || !dark.size || !far.size || !farDark.size || !cloud.size || !moon.size) return null;
  const pose = { cols: CART.cols, frames: CART.frames, reach: CART.reach, cell, width: cs, height: cs, clock, motion };
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill>
        <Shader source={LAND} uniforms={uniforms}>
          <Tex g={day} repeat />
          <Tex g={dark} repeat />
          <Tex g={far} repeat />
          <Tex g={farDark} repeat />
          <Tex g={cloud} />
          <Tex g={moon} />
        </Shader>
      </Fill>
      <Group transform={cart}>
        <SpriteRect sheet={sheet} {...pose} />
        <Group opacity={dim}>
          <SpriteRect sheet={sheetDark} {...pose} />
        </Group>
      </Group>
    </Canvas>
  );
});

// ---- the two of them dancing, for a canvas: each at its own place
function Dancer({ who, x, y, w, h, clock }: { who: 'boy' | 'girl'; x: number; y: number; w: number; h: number; clock: SharedValue<number> }) {
  const sheet = useGpuImage(DANCE[who]);
  const motion = useGpuImage(who === 'boy' ? DANCE.boyMotion : DANCE.girlMotion);
  return (
    <Group transform={[{ translateX: x }, { translateY: y }]}>
      <SpriteRect sheet={sheet} motion={motion} cols={DANCE.cols} frames={DANCE.frames} reach={DANCE.reach} cell={[DANCE.w, DANCE.h]} width={w} height={h} clock={clock} />
    </Group>
  );
}
export const DancersBox = React.memo(function DancersBox({ width, height, love, clock }: { width: number; height: number; love: boolean; clock: SharedValue<number> }) {
  const h = height * 1.32;
  const w = (h * DANCE.w) / DANCE.h;
  const y = height - 8 - h * DANCE.feet;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Dancer who="boy" x={width / 2 - w / 2 - (love ? width * 0.22 : 0)} y={y} w={w} h={h} clock={clock} />
        {love ? <Dancer who="girl" x={width / 2 - w / 2 + width * 0.22} y={y} w={w} h={h} clock={clock} /> : null}
      </Canvas>
    </View>
  );
});

// ---- the dance floor
const HALL = Skia.RuntimeEffect.Make(`
uniform shader room;
uniform shader t0;
uniform shader t1;
uniform shader t2;
uniform float2 size;
uniform float2 at;     // the room picture's top left on the screen
uniform float z;       // screen points for one of its pixels
uniform float2 tile;   // which lights are on, how bright
uniform float dim;     // the lights go down while the song is paused
uniform float3 turn;   // the three beams' angles
uniform float feet;

half3 beam(half3 c, float2 p, float x, float a, half3 col) {
  float2 d = p - float2(x, -20.0), v = float2(sin(a), cos(a));
  float t = dot(d, v) / (size.y * 0.56);
  if (t < 0.0 || t > 1.0) return c;
  float side = abs(dot(d, float2(v.y, -v.x))) / (6.0 + t * 76.0);
  if (side > 1.0) return c;
  float k = clamp((1.0 - side) * 1.6, 0.0, 1.0) * pow(1.0 - t, 1.3) * 0.78;
  return mix(c, col, half(floor(k * 16.0) / 16.0 * 0.55 * dim));
}
half4 main(float2 p) {
  float2 q = (p - at) / z;
  half3 c = room.eval(q).rgb;
  if (tile.y > 0.0 && q.y > 1500.0) {
    float2 h = q * 0.5;
    half4 l = tile.x < 0.5 ? t0.eval(h) : tile.x < 1.5 ? t1.eval(h) : t2.eval(h);
    l *= half(tile.y);
    c = l.rgb + c * (1.0 - l.a);
  }
  c = beam(c, p, size.x * 0.18, turn.x, half3(1.0, 0.353, 0.706));
  c = beam(c, p, size.x * 0.50, turn.y, half3(0.353, 0.847, 1.0));
  c = beam(c, p, size.x * 0.82, turn.z, half3(1.0, 0.824, 0.290));
  return half4(c, 1.0);
}
`);
// darker towards the bottom, over the dancers' feet, so the buttons can be read
const SHADE = Skia.RuntimeEffect.Make(`
uniform float2 y; // from, to
half4 main(float2 p) { half a = half(0.78 * clamp((p.y - y.x) / (y.y - y.x), 0.0, 1.0)); return half4(half3(0.071, 0.039, 0.110) * a, a); }
`);
export const BEAT = 520; // ms

export function Note({ g, clock, off, x, y, size, color, dim }: { g: GpuImage; clock: SharedValue<number>; off: number; x: number; y: number; size: number; color: string; dim: SharedValue<number> }) {
  const t = useDerivedValue(() => (clock.value / 2800 + off) % 1);
  const move = useDerivedValue(() => [{ translateX: x + Math.sin(t.value * 6.2832 + off * 5) * 12 }, { translateY: y - t.value * 120 }], [x, y]);
  const seen = useDerivedValue(() => Math.min(1, t.value * 6) * Math.min(1, (1 - t.value) * 2.5) * dim.value);
  if (!g.size) return null;
  return (
    <Group transform={move} opacity={seen}>
      <SkiaImage image={g.tex} x={0} y={0} width={size * 0.86} height={size} fit="fill">
        <BlendColor color={color} mode="srcIn" />
      </SkiaImage>
    </Group>
  );
}

// the cover in the middle of the record: tries the next address when one fails
export function useCover(url: string | undefined, px: number) {
  const [miss, setMiss] = useState({ url: '', n: 0 });
  const n = miss.url === url ? miss.n : 0;
  const list = url ? thumbCandidates(url, px) : [];
  return useGpuImage(list[Math.min(n, list.length - 1)] ?? null, () => setMiss({ url: url ?? '', n: n + 1 }));
}

export type DiscoLayout = { W: number; H: number; z: number; ox: number; oy: number; D: number; discTop: number; feet: number; dw: number; dh: number };
export const DiscoScene = React.memo(function DiscoScene({ at, clock, dim, love, cover }: { at: DiscoLayout; clock: SharedValue<number>; dim: SharedValue<number>; love: boolean; cover?: string }) {
  const { W, H, z, ox, oy, D, discTop, feet, dw, dh } = at;
  const room = useGpuImage(DISCO.room);
  const t0 = useGpuImage(DISCO.tiles[0]);
  const t1 = useGpuImage(DISCO.tiles[1]);
  const t2 = useGpuImage(DISCO.tiles[2]);
  const disc = useGpuImage(DISC);
  const note = useGpuImage(NOTE);
  const art = useCover(cover, 400);
  const uniforms = useDerivedValue(() => {
    const b = clock.value / BEAT;
    const a = clock.value / 1300;
    const k = (24 * Math.PI) / 180;
    return { size: [W, H], at: [ox, oy], z, tile: [Math.floor(b) % 3, (0.95 - 0.35 * (b % 1)) * dim.value], dim: dim.value, turn: [-Math.sin(a) * k, -Math.sin(a + 1.7) * k, -Math.sin(a + 3.4) * k], feet };
  }, [W, H, ox, oy, z, feet]);
  const spin = useDerivedValue(() => [{ rotate: ((clock.value / 1000) * 40 * Math.PI) / 180 }]);
  const ring = useDerivedValue(() => (D / 2 + 4) * (1.02 + 0.07 * (1 - ((clock.value / BEAT) % 1)) * dim.value), [D]);
  const glow = useDerivedValue(() => (0.35 + 0.4 * (1 - ((clock.value / BEAT) % 1))) * dim.value);
  if (!HALL || !SHADE || !room.size || !t0.size || !t1.size || !t2.size) return null;
  const cx = W / 2;
  const cy = discTop + D / 2;
  const r = D * 0.235;
  const y = feet - dh * DANCE.feet;
  const boxY = oy + DISCO.jukebox[1] * z;
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill>
        <Shader source={HALL} uniforms={uniforms}>
          <Tex g={room} />
          <Tex g={t0} />
          <Tex g={t1} />
          <Tex g={t2} />
        </Shader>
      </Fill>
      <Note g={note} clock={clock} off={0} x={W / 2 - 62} y={boxY} size={24} color="#7BE08A" dim={dim} />
      <Note g={note} clock={clock} off={0.45} x={W / 2 - 28} y={boxY} size={19} color="#FFD36B" dim={dim} />
      <Note g={note} clock={clock} off={0.25} x={W / 2 + 8} y={boxY} size={21} color="#6BC4FF" dim={dim} />
      <Note g={note} clock={clock} off={0.7} x={W / 2 + 38} y={boxY} size={25} color="#FF8AC8" dim={dim} />
      <Circle cx={cx} cy={cy} r={ring} color="#FF7AC8" style="stroke" strokeWidth={9} opacity={glow} />
      <Group transform={spin} origin={{ x: cx, y: cy }}>
        {disc.size ? <SkiaImage image={disc.tex} x={cx - D / 2} y={cy - D / 2} width={D} height={D} fit="fill" /> : null}
        {art.size ? (
          <Circle cx={cx} cy={cy} r={r}>
            <ImageShader image={art.tex} fit="cover" rect={{ x: cx - r, y: cy - r, width: r * 2, height: r * 2 }} />
          </Circle>
        ) : null}
        <Rect x={cx - 7} y={cy - 7} width={14} height={14} color="#FFD24A" />
        <Rect x={cx - 4} y={cy - 4} width={8} height={8} color="#1C1420" />
      </Group>
      {(love ? [0.25, 0.75] : [0.25]).map((x) => <RoundedRect key={x} x={W * x - dw * 0.24} y={feet - 9} width={dw * 0.48} height={14} r={7} color="rgba(0,0,0,0.4)" />)}
      <Dancer who="boy" x={W * 0.25 - dw / 2} y={y} w={dw} h={dh} clock={clock} />
      {love ? <Dancer who="girl" x={W * 0.75 - dw / 2} y={y} w={dw} h={dh} clock={clock} /> : null}
      <Rect x={0} y={feet - 20} width={W} height={H - feet + 20}>
        <Shader source={SHADE} uniforms={{ y: [feet - 20, H] }} />
      </Rect>
    </Canvas>
  );
});
