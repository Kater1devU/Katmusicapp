// Two more moving pictures for the block players (27/12), drawn like the others in one go by one GPU canvas:
//   LakeScene    a boat on a lake, cut open in front: evening above, fish and the lake's floor below. The cover is a kite
//   SkyScene     a hot-air balloon with the cover on it. It climbs with the song: a valley, the clouds, the moon
// Nothing in here is a view that moves by itself: a frame is one small set of numbers.
import React from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Fill, Group, Image as SkiaImage, Rect, Shader, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { FINE, SpriteRect, useGpuImage, type GpuImage } from '../components/MotionSprite';
import { BOAT, BALLOON, LAKE } from './blockPlayersData';
import { ramp, Tex, useCover } from './BlockScenes';

const CLOUD = require('../../assets/art/cloud.webp');
const MOON = require('../../assets/art/moon.webp');
const PLANKS = require('../../assets/art/planks.webp');

const COMMON = `
half3 three(half3 a, half3 b, half3 c, float t) { return t < 0.5 ? mix(a, b, half(t * 2.0)) : mix(b, c, half(t * 2.0 - 1.0)); }
float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
`;

// ================================================================ the lake
const WATER = Skia.RuntimeEffect.Make(`
uniform shader shore;
uniform shader shoreDark;
uniform shader bed;
uniform shader fish;
uniform shader cloud;
uniform shader moon;
uniform float2 size;
uniform float u;         // screen points for one pixel of the pictures
uniform float t;         // seconds
uniform float dusk;
uniform float night;
uniform float hz;        // where the far shore meets the water
uniform float fy;        // where the lake is cut open
uniform float2 far;      // how far the shore and the floor have gone by, in their pixels
uniform float2 sunAt;
uniform float2 moonAt;
uniform float3 moonPic;
uniform float2 cloudPic;
uniform float4 clouds;
uniform float4 string;   // the kite's string: from, to
uniform float2 boat;     // the middle of the boat, half its width
uniform float4 jump;     // a fish out of the water: x, y, its slope, how big (0: none)
uniform float4 pics;     // heights of shore and floor, the fish pictures' cell
uniform float bedZ;      // the floor's scale
${COMMON}
half4 puff(float2 p, float2 at, float w) {
  float2 q = (p - at) / w * cloudPic.x;
  if (q.x < 0.0 || q.y < 0.0 || q.x > cloudPic.x || q.y > cloudPic.y) return half4(0.0);
  return cloud.eval(q);
}
// hills far away: steps of whole blocks
float ridge(float x, float w, float seed) {
  float i = floor(x / w);
  return floor((sin(i * 0.31 + seed) + 0.6 * sin(i * 0.83 + seed * 2.0) + 0.45 * hash(float2(i, seed))) * 3.0);
}
half3 world(float2 p) {
  float y = clamp(p.y / hz, 0.0, 1.0);
  half3 s = three(half3(0.36, 0.60, 0.90), half3(0.80, 0.78, 0.86), half3(1.0, 0.80, 0.56), y);
  s = mix(s, three(half3(0.27, 0.22, 0.50), half3(0.86, 0.42, 0.53), half3(1.0, 0.66, 0.36), y), half(dusk));
  if (night > 0.0) {
    s = mix(s, three(half3(0.035, 0.05, 0.16), half3(0.09, 0.12, 0.31), half3(0.21, 0.22, 0.44), y), half(night));
    float2 g = floor(p / 34.0), r = float2(hash(g), hash(g + 71.3));
    float2 d = p - (g * 34.0 + 3.0 + r * 26.0);
    float w = r.x > 0.8 ? 3.4 : 2.0;
    if (r.y > 0.42 && d.x > 0.0 && d.y > 0.0 && d.x < w && d.y < w) s = mix(s, half3(1.0, 0.98, 0.9), half(night * (1.0 - 0.8 * y) * (0.65 + 0.35 * sin(t * 1.4 + r.x * 40.0))));
  }
  float2 e = abs(p - sunAt);
  float m = max(e.x, e.y);
  if (m < 46.0) s = m < 25.0 ? half3(1.0, 0.95, 0.72) : m < 33.0 ? half3(1.0, 0.80, 0.36) : mix(s, half3(1.0, 0.80, 0.45), 0.35);
  float2 mq = (p - moonAt) / moonPic.z * moonPic.x;
  if (mq.x > 0.0 && mq.y > 0.0 && mq.x < moonPic.x && mq.y < moonPic.y) { half4 o = moon.eval(mq); s = o.rgb + s * (1.0 - o.a); }
  half cl = half(1.0 - 0.75 * night);
  half4 k = puff(p, clouds.xy, 170.0) * 0.85 * cl;
  s = k.rgb * mix(half3(1.0), half3(1.0, 0.74, 0.72), half(max(dusk, 0.35))) + s * (1.0 - k.a);
  k = puff(p, clouds.zw, 110.0) * 0.75 * cl;
  s = k.rgb * mix(half3(1.0), half3(1.0, 0.74, 0.72), half(max(dusk, 0.35))) + s * (1.0 - k.a);
  // two rows of hills, then the shore itself
  float b = 84.0 * u * 0.36;
  float x = p.x + far.x * u;
  half3 hill = mix(mix(half3(0.62, 0.58, 0.74), half3(0.55, 0.33, 0.52), half(dusk)), half3(0.11, 0.13, 0.30), half(night));
  if (p.y > hz - b * (15.0 + ridge(x * 0.35, b, 1.0))) s = mix(s, hill, 0.62);
  if (p.y > hz - b * (11.0 + ridge(x * 0.55 + 900.0, b, 4.0))) s = mix(s, hill * 0.80, 0.80);
  float2 q = float2(p.x / u + far.x, pics.x - (hz - p.y) / u);
  if (q.y > 0.0) {
    q.y = min(q.y, pics.x - 1.0);
    half4 h = night < 0.996 ? shore.eval(q) : half4(0.0);
    if (night > 0.004) h = mix(h, shoreDark.eval(q), half(night));
    h.rgb *= mix(half3(1.0), half3(1.0, 0.80, 0.80), half(dusk * (1.0 - night)));
    s = h.rgb + s * (1.0 - h.a);
  }
  return s;
}
half4 swim(float2 p, float2 at, float w, float kind, float dir, float wag) {
  float2 q = (p - at) / w; q.x *= dir;
  q = q * pics.z + pics.zw * 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > pics.z || q.y > pics.w) return half4(0.0);
  float tail = pics.z * 0.42; // the back part swings: seen from the side it gets shorter and longer
  if (q.x < tail) { q.x = tail - (tail - q.x) / (0.80 + 0.20 * sin(wag)); if (q.x < 0.5) return half4(0.0); }
  return fish.eval(float2(q.x + kind * pics.z, q.y));
}
half4 main(float2 p) {
  float px = 84.0 * u / 8.0;
  float col = floor(p.x / (px * 3.0));
  float edge = fy + px * floor(1.4 * sin(col * 0.55 + t * 2.1) + 0.7 * sin(col * 1.3 - t * 1.3));
  half3 c;
  if (p.y < edge) {
    bool wet = p.y > hz;
    float2 q = p;
    float2 g = float2(floor(p.x / (px * 3.0)), floor((p.y - hz) / px));
    if (wet) q = float2(p.x + px * floor(1.5 * sin(g.y * 1.9 + t * 2.3) + 0.5), hz - (p.y - hz) * 2.1 - 2.0);
    c = world(q);
    if (wet) {
      float near = clamp((p.y - hz) / (fy - hz), 0.0, 1.0);
      half3 deep = mix(mix(half3(0.17, 0.46, 0.60), half3(0.30, 0.24, 0.46), half(dusk)), half3(0.05, 0.10, 0.25), half(night));
      c = mix(c * 0.86, deep, half(0.30 + 0.40 * near));
      float w = sin(g.x * 0.9 + g.y * 2.3 + t * 1.7) + sin(g.x * 0.37 - g.y * 1.1 - t * 1.1);
      if (w > 1.25) c += half3(0.10, 0.11, 0.13);
      // the sun's or the moon's road over the water
      float lx = night > 0.5 ? moonAt.x + moonPic.z * 0.5 : sunAt.x;
      float road = 1.0 - clamp(abs(p.x - lx) / (30.0 + 70.0 * near), 0.0, 1.0);
      if (hash(g + floor(t * 2.6 + hash(g) * 7.0)) < road * 0.55) c = mix(c, night > 0.5 ? half3(0.80, 0.86, 1.0) : half3(1.0, 0.82, 0.48), half(0.75 * (night > 0.5 ? night : 1.0 - night)));
      // the boat lies in it
      float2 bq = float2(abs(p.x - boat.x) / boat.y, (p.y - (hz + (fy - hz) * 0.5)) / px);
      if (bq.x < 1.0 - 0.08 * abs(bq.y) && bq.y > -1.0 && bq.y < 4.0 + sin(g.x + t * 2.0)) c *= 0.62;
      if (bq.x < 1.10 && bq.y > 0.0 && bq.y < 1.0 && hash(float2(g.x, floor(t * 3.0))) > 0.35) c = mix(c, half3(0.93, 0.97, 1.0), 0.62);
    } else if (string.w > string.y && p.y > string.y && p.y < string.w) {
      float s = (p.y - string.y) / (string.w - string.y);
      float x = mix(string.x, string.z, s) - 26.0 * s * (1.0 - s) * (1.0 + 0.3 * sin(t * 1.3));
      float slope = (string.z - string.x - 26.0 * (1.0 - 2.0 * s)) / (string.w - string.y);
      if (abs(p.x - x) < 0.75 * sqrt(1.0 + slope * slope)) c = mix(c, half3(1.0, 0.98, 0.94), 0.85);
    }
  } else {
    float d = clamp((p.y - fy) / (size.y - fy), 0.0, 1.0);
    half3 top = mix(mix(half3(0.18, 0.58, 0.72), half3(0.30, 0.38, 0.62), half(dusk * 0.8)), half3(0.07, 0.19, 0.37), half(night));
    half3 low = mix(half3(0.04, 0.17, 0.32), half3(0.02, 0.06, 0.16), half(night));
    c = mix(top, low, half(sqrt(d)));
    // light falls in, in broad stripes
    float a = (p.x + (p.y - fy) * 0.42) / (px * 9.0) + t * 0.10;
    float ray = hash(float2(floor(a), 3.0)) * smoothstep(0.0, 0.2, fract(a)) * smoothstep(1.0, 0.8, 1.0 - fract(a) + 0.0);
    c += half3(0.55, 0.85, 0.90) * half(ray * 0.20 * (1.0 - d) * (1.0 - 0.6 * night));
    for (float i = 0.0; i < 3.0; i += 1.0) { // the ones far off
      float v = 14.0 + 9.0 * i, w = 24.0 + 5.0 * i, r = size.x + 120.0;
      float dir = i == 1.0 ? -1.0 : 1.0;
      float x = mod(i * 171.0 + v * t, r) - 60.0; if (dir < 0.0) x = size.x - x;
      half4 f = swim(p, float2(x, fy + (size.y - fy) * (0.13 + 0.20 * i) + 5.0 * sin(t * 0.8 + i * 2.0)), w, mod(i + 1.0, 3.0), dir, t * (7.0 + i));
      c = mix(c, f.rgb / max(f.a, 0.01), f.a * 0.55);
    }
    float2 q = float2((p.x + px * 0.35 * sin(p.y * 0.06 + t * 1.1)) / bedZ + far.y, pics.y - (size.y - p.y) / bedZ);
    if (q.y > 0.0) { half4 b = bed.eval(float2(q.x, min(q.y, pics.y - 1.0))); b.rgb *= half3(1.0 - 0.35 * night); c = b.rgb + c * (1.0 - b.a); }
    for (float i = 0.0; i < 3.0; i += 1.0) {
      float v = 24.0 + 8.0 * i, w = 44.0 + 7.0 * i, r = size.x + 260.0;
      float dir = i == 0.0 ? -1.0 : 1.0;
      float x = mod(i * 233.0 + 90.0 + v * t, r) - 120.0; if (dir < 0.0) x = size.x - x;
      half4 f = swim(p, float2(x, fy + (size.y - fy) * (0.09 + 0.27 * i) + 7.0 * sin(t * 1.1 + i * 2.6)), w, mod(i, 3.0), dir, t * (8.0 + i * 1.7));
      c = f.rgb * half3(1.0 - 0.25 * night) + c * (1.0 - f.a);
    }
    // bubbles, small squares on their way up
    float bx = floor(p.x / 46.0), h = hash(float2(bx, 9.0));
    float by = size.y + 20.0 - mod(t * (22.0 + 26.0 * h) + h * 900.0, size.y - fy + 60.0);
    float2 bp = float2(bx * 46.0 + 8.0 + 26.0 * h + 4.0 * sin(t * 2.0 + h * 20.0), by);
    float bs = 2.0 + 3.0 * hash(float2(bx, 5.0));
    float2 bd = abs(p - bp);
    if (max(bd.x, bd.y) < bs) c = mix(c, half3(0.80, 0.96, 1.0), max(bd.x, bd.y) > bs - 1.2 ? 0.55 : 0.18);
    if (p.y < edge + px * 0.8) c = mix(c, half3(0.86, 0.96, 1.0), half(0.65 - 0.3 * night));
    c = mix(c, half3(0.02, 0.05, 0.12), half(0.50 * smoothstep(0.0, 1.0, d)));
  }
  if (jump.w > 0.0) {
    float cs = cos(jump.z), sn = sin(jump.z);
    float2 q = p - jump.xy; q = float2(q.x * cs + q.y * sn, q.y * cs - q.x * sn);
    if (p.y < edge) { half4 f = swim(q, float2(0.0), jump.w, 0.0, 1.0, t * 16.0); c = f.rgb + c * (1.0 - f.a); }
  }
  return half4(c, 1.0);
}
`);

export type LakeLayout = { W: number; H: number; u: number; wy: number; hz: number; fy: number; bz: number; S: number; kiteY: number; inset: number };
const DEG = Math.PI / 180;

export const LakeScene = React.memo(function LakeScene({ at, clock, share, hop, fishAt, love, cover }: { at: LakeLayout; clock: SharedValue<number>; share: SharedValue<number>; hop: SharedValue<number>; fishAt: SharedValue<number>; love: boolean; cover?: string }) {
  const { W, H, u, wy, hz, fy, bz, S, kiteY, inset } = at;
  const v = love ? BOAT.love : BOAT.solo;
  const shore = useGpuImage(LAKE.shore);
  const bed = useGpuImage(LAKE.bed);
  const fish = useGpuImage(LAKE.fish);
  const cloud = useGpuImage(CLOUD);
  const moon = useGpuImage(MOON);
  const sheet = useGpuImage(v.day);
  const motion = useGpuImage(v.motion);
  const shoreDark = useGpuImage(LAKE.shoreNight);
  const sheetDark = useGpuImage(v.night);
  const planks = useGpuImage(PLANKS);
  const art = useCover(cover, 400);
  const bw = BOAT.w * bz;
  const bh = BOAT.h * bz;
  const bx = W * 0.5 - bw * 0.47;
  const by = wy - BOAT.water * bz;
  const cw = cloud.size?.w ?? 1;
  const ch = cloud.size?.h ?? 1;
  const mw = moon.size?.w ?? 1;
  const mh = moon.size?.h ?? 1;
  // where the kite is: it leans into the wind
  const kite = useDerivedValue(() => {
    const t = clock.value / 1000;
    return { x: W / 2 + 9 * Math.sin(t * 0.62) + 3 * Math.sin(t * 1.7), y: kiteY + 5 * Math.sin(t * 0.93) + 2 * Math.sin(t * 2.3), a: 3.2 * Math.sin(t * 0.81) + 1.6 * Math.sin(t * 2.05) };
  }, [W, kiteY]);
  const boat = useDerivedValue(() => {
    const t = clock.value / 1000;
    return { y: 1.7 * Math.sin(t * 1.5) + hop.value, a: 1.3 * Math.sin(t * 1.15) + hop.value * 0.35 };
  });
  const uniforms = useDerivedValue(() => {
    const t = clock.value / 1000;
    const s = share.value;
    const k = Math.min(1, s / 0.72);
    const m = ramp(s, 0.74, 1);
    const b = boat.value;
    const f = fishAt.value; // 0..1: up out of the water and back
    const fx = bx + bw * 0.86 + (f - 0.5) * 92;
    return {
      size: [W, H],
      u,
      t: t % 3600,
      dusk: ramp(s, 0.2, 0.56) * (1 - ramp(s, 0.7, 0.86)),
      night: ramp(s, 0.66, 0.88),
      hz,
      fy,
      far: [(t * 5) % LAKE.shoreW, (t * 9) % LAKE.bedW],
      sunAt: [W * 0.8, inset + 96 + (hz - inset - 40) * k],
      moonAt: [W * 0.1, inset + 66 + (1 - m) * H * 0.5],
      moonPic: [mw, mh, 54],
      cloudPic: [cw, ch],
      clouds: [W - ((t * 8 + 60) % (W + 180)), inset + 74, W - ((t * 5 + W * 0.75) % (W + 120)), inset + 168],
      string: [kite.value.x, kite.value.y + S * 0.56, bx + bw * BOAT.pole[0], by + bh * BOAT.pole[1] + b.y],
      boat: [bx + bw * 0.44, bw * 0.35],
      jump: [fx, fy - 6 - Math.sin(f * Math.PI) * 74, Math.atan2(-Math.cos(f * Math.PI) * 2.5, 1), f > 0 && f < 1 ? 46 : 0],
      pics: [LAKE.shoreH, LAKE.bedH, LAKE.fishW, LAKE.fishH],
      bedZ: (u * 3024) / LAKE.bedW,
    };
  }, [W, H, u, hz, fy, inset, S, bx, by, bw, bh, cw, ch, mw, mh]);
  const boatMove = useDerivedValue(() => {
    const b = boat.value;
    return [{ translateX: bx + bw * 0.44 }, { translateY: by + BOAT.water * bz + b.y }, { rotate: b.a * DEG }, { translateX: -bw * 0.44 }, { translateY: -BOAT.water * bz }];
  }, [bx, by, bw, bz]);
  const kiteMove = useDerivedValue(() => [{ translateX: kite.value.x }, { translateY: kite.value.y }, { rotate: kite.value.a * DEG }]);
  const calm = useDerivedValue(() => clock.value * 0.6); // the two of them sit still, mostly
  const dim = useDerivedValue(() => ramp(share.value, 0.66, 0.88));
  if (!WATER || !shore.size || !shoreDark.size || !bed.size || !fish.size || !cloud.size || !moon.size) return null;
  const pose = { cols: BOAT.cols, frames: BOAT.frames, reach: BOAT.reach, cell: [BOAT.w, BOAT.h] as [number, number], width: bw, height: bh, clock: calm, motion };
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill>
        <Shader source={WATER} uniforms={uniforms}>
          <Tex g={shore} repeat />
          <Tex g={shoreDark} repeat />
          <Tex g={bed} repeat />
          <Tex g={fish} />
          <Tex g={cloud} />
          <Tex g={moon} />
        </Shader>
      </Fill>
      <Group transform={kiteMove}>
        {[-1, 1].map((q) => [0, 1, 2, 3].map((i) => <Rect key={`${q}${i}`} x={q * (S * 0.5 - 10) + q * i * 2 - 5} y={S * 0.5 + 6 + i * 11} width={10 - i} height={10 - i} color={i % 2 ? '#FFF1D6' : q < 0 ? '#FF6F91' : '#FFC94A'} />))}
        <Cover S={S} art={art} planks={planks} rim="#E4574F" light="#FF9A84" dark="#8E2430" />
      </Group>
      <Group transform={boatMove}>
        <SpriteRect sheet={sheet} {...pose} />
        <Group opacity={dim}>
          <SpriteRect sheet={sheetDark} {...pose} />
        </Group>
      </Group>
    </Canvas>
  );
});

// the cover in a frame of blocks, its middle at 0, 0
function Cover({ S, art, planks, rim, light, dark }: { S: number; art: GpuImage; planks: GpuImage; rim: string; light: string; dark: string }) {
  const f = S / 2 + 7;
  const g = art.size ? art : planks;
  return (
    <>
      <Rect x={-f} y={-f} width={f * 2} height={f * 2} color={rim} />
      <Rect x={-f} y={-f} width={f * 2} height={3} color={light} />
      <Rect x={-f} y={-f} width={3} height={f * 2} color={light} />
      <Rect x={-f} y={f - 3} width={f * 2} height={3} color={dark} />
      <Rect x={f - 3} y={-f} width={3} height={f * 2} color={dark} />
      <Rect x={-S / 2 - 2} y={-S / 2 - 2} width={S + 4} height={S + 4} color="#2A1A20" />
      {g.size ? (
        <Group clip={{ x: -S / 2, y: -S / 2, width: S, height: S }}>
          <SkiaImage image={g.tex} x={-S / 2} y={-S / 2} width={S} height={S} fit="cover" sampling={FINE} />
        </Group>
      ) : null}
    </>
  );
}

// ================================================================ the balloon
const CLIMB = Skia.RuntimeEffect.Make(`
uniform shader land;
uniform shader cloud;
uniform shader moon;
uniform float2 size;
uniform float t;
uniform float a;         // how high: 0 the valley, 1 the moon
uniform float4 ground;   // the valley's left and top, its scale, its height in pixels
uniform float2 landPic;
uniform float2 cloudPic;
uniform float2 moonPic;
uniform float3 moonAt;   // left, top, size
uniform float deck;      // the sea of clouds: its top on the screen
${COMMON}
half4 puff(float2 p, float2 at, float w) {
  float2 q = (p - at) / w * cloudPic.x;
  if (q.x < 0.0 || q.y < 0.0 || q.x > cloudPic.x || q.y > cloudPic.y) return half4(0.0);
  return cloud.eval(q);
}
half4 main(float2 p) {
  float y = clamp(p.y / size.y, 0.0, 1.0);
  half3 c = three(half3(0.32, 0.62, 0.94), half3(0.60, 0.82, 0.98), half3(0.86, 0.94, 0.99), y);
  c = mix(c, three(half3(0.16, 0.38, 0.84), half3(0.42, 0.68, 0.96), half3(0.82, 0.92, 1.0), y), half(smoothstep(0.10, 0.40, a)));
  c = mix(c, three(half3(0.10, 0.12, 0.40), half3(0.42, 0.34, 0.72), half3(1.0, 0.66, 0.62), y), half(smoothstep(0.42, 0.66, a)));
  float sp = smoothstep(0.64, 0.92, a);
  c = mix(c, three(half3(0.02, 0.025, 0.09), half3(0.07, 0.06, 0.22), half3(0.24, 0.16, 0.44), y), half(sp));
  float st = smoothstep(0.50, 0.85, a);
  if (st > 0.0) {
    // stars, sinking a little as it climbs
    for (float i = 0.0; i < 2.0; i += 1.0) {
      float cell = 30.0 + 16.0 * i;
      float2 q = p - float2(0.0, a * (160.0 + 220.0 * i)), g = floor(q / cell), r = float2(hash(g + i * 17.0), hash(g + 71.3 + i));
      float2 d = q - (g * cell + 3.0 + r * (cell - 9.0));
      float w = r.x > 0.85 ? 3.6 : 2.0;
      if (r.y > 0.45 && d.x > 0.0 && d.y > 0.0 && d.x < w && d.y < w) c = mix(c, r.x > 0.6 ? half3(1.0, 0.93, 0.78) : half3(0.82, 0.90, 1.0), half(st * (0.6 + 0.4 * sin(t * 1.6 + r.x * 50.0))));
    }
    // northern lights, in steps
    float xs = floor(p.x / 9.0);
    float band = size.y * 0.30 + 10.0 * floor(4.0 * sin(xs * 0.10 + t * 0.22) + 2.5 * sin(xs * 0.23 - t * 0.17));
    float v = (band - p.y) / 150.0;
    if (v > 0.0 && v < 1.0) c += mix(half3(0.10, 0.85, 0.62), half3(0.55, 0.28, 0.95), half(v)) * half(sp * 0.34 * (1.0 - v) * (0.55 + 0.45 * hash(float2(xs, 2.0))));
    // a shooting star now and then
    float n = floor(t / 7.0), k = fract(t / 7.0) * 9.0;
    if (k < 1.0) { float2 h = float2(size.x * (0.2 + 0.7 * hash(float2(n, 1.0))) - k * 210.0, size.y * (0.05 + 0.22 * hash(float2(n, 2.0))) + k * 120.0), d = p - h; float l = dot(d, float2(0.868, -0.496)); if (l > 0.0 && l < 64.0 && abs(dot(d, float2(0.496, 0.868))) < 1.3) c += half3(sp * (1.0 - l / 64.0) * (1.0 - k)); }
  }
  float2 mq = (p - moonAt.xy) / moonAt.z * moonPic.x;
  float md = length(p - moonAt.xy - moonAt.z * 0.5) / moonAt.z;
  if (a > 0.6) c += half3(0.55, 0.50, 0.72) * half(0.42 * sp * max(0.0, 1.0 - md));
  if (mq.x > 0.0 && mq.y > 0.0 && mq.x < moonPic.x && mq.y < moonPic.y) { half4 o = moon.eval(mq); c = o.rgb + c * (1.0 - o.a); }
  // clouds far away, passed slowly
  for (float i = 0.0; i < 4.0; i += 1.0) {
    float w = 84.0 + 22.0 * i, hgt = 0.16 + 0.13 * i;
    float2 at = float2(mod(i * 157.0 + t * (3.0 + i), size.x + w) - w, size.y * (0.30 + (a - hgt) * 1.7 + 0.18 * i));
    half4 k = puff(p, at, w) * half(0.62 * (1.0 - st));
    c = k.rgb + c * (1.0 - k.a);
  }
  float2 q = (p - ground.xy) / ground.z;
  if (q.y > 0.0 && p.y > ground.y) { half4 l = land.eval(float2(clamp(q.x, 0.0, landPic.x - 1.0), min(q.y, landPic.y - 1.0))); c = l.rgb + c * (1.0 - l.a); c = mix(c, half3(0.72, 0.85, 0.98), half(l.a * 0.5 * smoothstep(0.02, 0.30, a))); }
  // the sea of clouds: rows of blocks
  half3 lit = mix(mix(half3(1.0), half3(1.0, 0.80, 0.80), half(smoothstep(0.40, 0.64, a))), half3(0.42, 0.40, 0.70), half(sp));
  half3 shd = mix(mix(half3(0.72, 0.82, 0.95), half3(0.72, 0.48, 0.70), half(smoothstep(0.40, 0.64, a))), half3(0.17, 0.15, 0.38), half(sp));
  for (float i = 0.0; i < 4.0; i += 1.0) {
    float b = 15.0 + 7.0 * i, x = p.x + t * (4.0 + 5.0 * i) + i * 311.0, k = floor(x / b);
    float top = deck + i * size.y * 0.085 + b * floor(1.6 * sin(k * 0.47 + i) + 1.2 * sin(k * 0.19 + i * 2.0) + hash(float2(k, i)) * 1.4);
    if (p.y > top) { float d = (p.y - top) / b; c = mix(lit, shd, half(clamp(floor(d) * 0.16 + 0.06 * hash(float2(k, floor(d) + i * 9.0)) + (i < 3.0 ? 0.0 : 0.05), 0.0, 1.0))); if (d < 0.18) c = mix(c, half3(1.0), half(0.6 - 0.4 * sp)); }
  }
  // birds near the ground
  if (a < 0.42) for (float i = 0.0; i < 3.0; i += 1.0) {
    float2 d = p - float2(size.x + 30.0 - mod(t * 26.0 + i * 24.0 + 60.0, size.x + 140.0), size.y * (0.20 + a * 1.5) + i * 13.0 + 5.0 * sin(t * 1.2 + i));
    float2 s = floor(d / 2.2); float up = sin(t * 9.0 + i * 1.8) > 0.0 ? 1.0 : -1.0;
    if ((s.y == 0.0 && abs(s.x) < 1.5) || (abs(s.x) >= 2.0 && abs(s.x) < 4.0 && s.y == -up) || (abs(s.x) >= 4.0 && abs(s.x) < 5.0 && s.y == -2.0 * up)) c = mix(c, half3(0.20, 0.22, 0.34), 0.85);
  }
  c = mix(c, half3(0.05, 0.05, 0.14), half(0.58 * smoothstep(0.60, 1.0, y)));
  return half4(c, 1.0);
}
`);
// clouds that pass in front of the balloon, close by
const NEAR = Skia.RuntimeEffect.Make(`
uniform shader cloud;
uniform float2 size;
uniform float t;
uniform float a;
uniform float2 cloudPic;
half4 main(float2 p) {
  half4 c = half4(0.0);
  float fade = 1.0 - smoothstep(0.50, 0.66, a);
  if (fade <= 0.0) return c;
  for (float i = 0.0; i < 3.0; i += 1.0) {
    float w = 190.0 + 50.0 * i;
    float2 at = float2(i == 1.0 ? size.x - w * 0.45 + 14.0 * sin(t * 0.3) : -w * 0.45 + 16.0 * sin(t * 0.25 + i), size.y * (0.10 + (a - 0.20 - 0.11 * i) * 4.2));
    float2 q = (p - at) / w * cloudPic.x;
    if (q.x > 0.0 && q.y > 0.0 && q.x < cloudPic.x && q.y < cloudPic.y) {
      half4 k = cloud.eval(q) * half(0.9 * fade);
      c = k + c * (1.0 - k.a);
    }
  }
  return c;
}
`);

export type SkyLayout = { W: number; H: number; e: number; envTop: number; k: number; S: number; inset: number };
export const SkyScene = React.memo(function SkyScene({ at, clock, share, hop, love, cover }: { at: SkyLayout; clock: SharedValue<number>; share: SharedValue<number>; hop: SharedValue<number>; love: boolean; cover?: string }) {
  const { W, H, e, envTop, k, S, inset } = at;
  const v = love ? BALLOON.love : BALLOON.solo;
  const land = useGpuImage(BALLOON.land);
  const cloud = useGpuImage(CLOUD);
  const moon = useGpuImage(MOON);
  const env = useGpuImage(BALLOON.day);
  const sheet = useGpuImage(v.day);
  const motion = useGpuImage(v.motion);
  const envDark = useGpuImage(BALLOON.night);
  const sheetDark = useGpuImage(v.night);
  const planks = useGpuImage(PLANKS);
  const art = useCover(cover, 400);
  const ew = BALLOON.envW * e;
  const eh = BALLOON.envH * e;
  const bw = BALLOON.w * k;
  const bh = BALLOON.h * k;
  const cw = cloud.size?.w ?? 1;
  const ch = cloud.size?.h ?? 1;
  const mw = moon.size?.w ?? 1;
  const mh = moon.size?.h ?? 1;
  const uniforms = useDerivedValue(() => {
    const a = share.value;
    const z = ((W / BALLOON.landW) * 1.3) * (1 - 0.35 * a);
    const m = W * 0.4;
    return {
      size: [W, H],
      t: (clock.value / 1000) % 3600,
      a,
      ground: [W / 2 - (BALLOON.landW * z) / 2, H - BALLOON.landH * z * 0.98 + a * H * 1.9, z, 0],
      landPic: [BALLOON.landW, BALLOON.landH],
      cloudPic: [cw, ch],
      moonPic: [mw, mh],
      moonAt: [W * 0.66, inset + 26 - (1 - ramp(a, 0.68, 1)) * H * 0.42, m],
      deck: H * (1.12 - 0.46 * ramp(a, 0.2, 0.42) + 0.34 * ramp(a, 0.52, 1)),
    };
  }, [W, H, inset, cw, ch, mw, mh]);
  const nearBy = useDerivedValue(() => ({ size: [W, H], t: (clock.value / 1000) % 3600, a: share.value, cloudPic: [cw, ch] }), [W, H, cw, ch]);
  // the balloon leans, the basket follows a little later
  const lean = (t: number) => {
    'worklet';
    return 1.5 * Math.sin(t * 0.72) + 0.5 * Math.sin(t * 1.63);
  };
  const body = useDerivedValue(() => {
    const t = clock.value / 1000;
    return [{ translateX: W / 2 + 5 * Math.sin(t * 0.5) }, { translateY: envTop + eh / 2 + 4 * Math.sin(t * 0.9) - hop.value }, { rotate: lean(t) * DEG }, { translateX: -ew / 2 }, { translateY: -eh / 2 }];
  }, [W, envTop, ew, eh]);
  const basket = useDerivedValue(() => {
    const t = clock.value / 1000;
    return [{ translateX: ew / 2 }, { translateY: eh * BALLOON.ropesY }, { rotate: (lean(t - 0.5) * 1.5 - lean(t)) * DEG }, { translateX: -bw / 2 }];
  }, [ew, eh, bw, bh]);
  const lit = useDerivedValue(() => {
    const t = clock.value / 1000;
    const flame = 0.86 + 0.08 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 12.1);
    return Math.min(1, ramp(share.value, 0.5, 0.8) * flame + Math.min(1, hop.value / 16) * 0.55);
  });
  const dim = useDerivedValue(() => ramp(share.value, 0.55, 0.85));
  const calm = useDerivedValue(() => clock.value * 0.75);
  if (!CLIMB || !NEAR || !land.size || !cloud.size || !moon.size || !env.size) return null;
  const pose = { fine: true, cols: BALLOON.cols, frames: BALLOON.frames, reach: BALLOON.reach, cell: [BALLOON.w, BALLOON.h] as [number, number], width: bw, height: bh, clock: calm, motion };
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill>
        <Shader source={CLIMB} uniforms={uniforms}>
          <Tex g={land} />
          <Tex g={cloud} />
          <Tex g={moon} />
        </Shader>
      </Fill>
      <Group transform={body}>
        <Group transform={basket}>
          <SpriteRect sheet={sheet} {...pose} />
          <Group opacity={dim}>
            <SpriteRect sheet={sheetDark} {...pose} />
          </Group>
        </Group>
        <SkiaImage image={env.tex} x={0} y={0} width={ew} height={eh} fit="fill" sampling={FINE} />
        {envDark.size ? <SkiaImage image={envDark.tex} x={0} y={0} width={ew} height={eh} fit="fill" sampling={FINE} opacity={lit} /> : null}
        <Group transform={[{ translateX: ew / 2 }, { translateY: eh * BALLOON.coverY }]}>
          <Cover S={S} art={art} planks={planks} rim="#C08A54" light="#E8B981" dark="#6B4526" />
        </Group>
      </Group>
      <Rect x={0} y={0} width={W} height={envTop + eh * BALLOON.ropesY + bh}>
        <Shader source={NEAR} uniforms={nearBy}>
          <Tex g={cloud} />
        </Shader>
      </Rect>
    </Canvas>
  );
});
