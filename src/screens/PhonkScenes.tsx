// The moving pictures of the two phonk players (27/12), drawn like the block players' in one go by one GPU canvas each:
//   RaceScene    our car on a neon street, cut open in front. The way it has come follows the song: seek, and it drives there
//   RoomScene    a game room; the cover is on the big screen, the strips of light change colour and go with the beat
import React from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Fill, Group, ImageShader, Picture, Rect, Shader, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { SpriteRect, useGpuImage } from '../components/MotionSprite';
import { RACE, ROOM } from './blockPlayersData';
import { Note, ramp, Tex, useCover } from './BlockScenes';

const NOTE = require('../../assets/art/note.webp');
const PHONES = require('../../assets/players/i-phones.webp');
export const PHONK_BEAT = 460; // ms
const kick = (ms: number) => {
  'worklet';
  return Math.pow(1 - ((ms / PHONK_BEAT) % 1), 2.2);
};
const hash = (a: number, b: number) => {
  'worklet';
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ================================================================ the race
const STREET = Skia.RuntimeEffect.Make(`
uniform shader street;
uniform shader far;
uniform float2 size;
uniform float u;         // screen points for one pixel of the pictures
uniform float t;
uniform float2 nearAt;   // x: how far it has come, in pixels; y: the street's top on the screen
uniform float2 farAt;
uniform float2 pics;     // heights: street, skyline
uniform float block;     // how high one block is, in pixels
uniform float2 road;     // the road on the screen, from and to
uniform float3 sun;      // place and radius
uniform float night;
uniform float3 car;      // its left and right end, the road under it
uniform float beat;
uniform float rush;      // 0..1: nitro, or on the way to another place in the song

float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
half3 three(half3 a, half3 b, half3 c, float t) { return t < 0.5 ? mix(a, b, half(t * 2.0)) : mix(b, c, half(t * 2.0 - 1.0)); }
half4 main(float2 p) {
  float2 q = float2(p.x / u + nearAt.x, (p.y - nearAt.y) / u);
  if (q.y < 0.0) q.y = mod(q.y, block);
  q.y = clamp(q.y, 0.5, pics.x - 1.0);
  half4 n = street.eval(q);
  half3 c = n.rgb;
  if (n.a < 0.996) {
    float y = clamp(p.y / road.x, 0.0, 1.0) * 1.7;
    half3 s = mix(three(half3(0.29, 0.07, 0.42), half3(0.90, 0.17, 0.52), half3(1.0, 0.56, 0.33), min(y, 1.0)),
                  three(half3(0.035, 0.02, 0.11), half3(0.16, 0.05, 0.33), half3(0.50, 0.09, 0.44), min(y, 1.0)), half(night));
    float2 g = floor(p / 30.0), r = float2(hash(g), hash(g + 71.3));
    float2 d = p - (g * 30.0 + 3.0 + r * 22.0);
    float w = r.x > 0.8 ? 3.2 : 2.0;
    if (r.y > 0.5 && d.x > 0.0 && d.y > 0.0 && d.x < w && d.y < w) s = mix(s, half3(1.0, 0.92, 1.0), half((0.25 + 0.75 * night) * (1.0 - min(y, 1.0)) * (0.7 + 0.3 * sin(t * 1.6 + r.x * 40.0))));
    // the sun: drawn in squares, cut into stripes that get wider towards its foot
    float px = sun.z / 13.0;
    float2 e = (floor((p - sun.xy) / px) + 0.5) * px;
    float m = length(e) / sun.z;
    float v = e.y / sun.z;
    if (m < 1.0) {
      float stripe = fract(v * 3.25 + 0.1);
      if (v < -0.08 || stripe > 0.16 + 0.42 * max(v, 0.0)) s = mix(half3(1.0, 0.84, 0.38), half3(1.0, 0.22, 0.58), half(clamp(v * 0.5 + 0.5, 0.0, 1.0)));
    } else s += half3(1.0, 0.30, 0.55) * half(0.42 * exp(-(m - 1.0) * 2.6));
    float2 f = float2(p.x / u + farAt.x, (p.y - farAt.y) / u);
    if (f.y > 0.0) {
      f.y = min(f.y, pics.y - 1.0);
      half4 h = far.eval(f);
      h.rgb = mix(h.rgb, half3(0.42, 0.10, 0.40) * h.a, half(0.34 * (1.0 - 0.5 * night)));
      s = h.rgb + s * (1.0 - h.a);
    }
    c += s * (1.0 - n.a);
  }
  if (p.y < road.y && p.y > road.x - 150.0) {
    float mid = 0.5 * (car.x + car.y), half_ = 0.5 * (car.y - car.x);
    float2 e = float2((p.x - mid) / (half_ * 1.05), (p.y - car.z) / 17.0);
    float2 e2 = float2(max(abs(e.x) - 0.72, 0.0) / 0.3, e.y);
    c += half3(1.0, 0.16, 0.72) * half((0.40 + 0.45 * beat) * exp(-dot(e2, e2)));
    float dx = p.x - car.y;
    if (dx > -4.0) { // the headlights
      float dy = (p.y - (car.z - 27.0 + dx * 0.15)) / (7.0 + max(dx, 0.0) * 0.17);
      c += half3(0.72, 0.93, 1.0) * half(0.46 * exp(-dy * dy * 1.6) * exp(-max(dx, 0.0) / 95.0));
    }
  }
  if (p.y > road.x && p.y < road.y) { // light drawn out along the road
    float2 g = float2(floor((p.x + nearAt.x * u * 1.6) / 120.0), floor((p.y - road.x) / 4.0));
    float h = hash(g);
    if (h > 0.90) c = mix(c, h > 0.95 ? half3(0.55, 0.92, 1.0) : half3(1.0, 0.55, 0.88), half((0.10 + 0.62 * rush) * sin(3.1416 * fract((p.x + nearAt.x * u * 1.6) / 120.0))));
  } else if (rush > 0.01 && p.y <= road.x) {
    float2 g = float2(floor((p.x + nearAt.x * u * 1.3) / 170.0), floor(p.y / 5.0));
    if (hash(g) > 0.972) c = mix(c, half3(1.0, 0.86, 1.0), half(0.5 * rush * sin(3.1416 * fract((p.x + nearAt.x * u * 1.3) / 170.0))));
  }
  c = mix(c, half3(0.047, 0.024, 0.086), half(0.80 * clamp((p.y - road.y) / (size.y - road.y), 0.0, 1.0)));
  c *= half(0.62 + 0.38 * clamp(p.y / 90.0, 0.0, 1.0));
  return half4(c, 1.0);
}
`);

export type RaceLayout = { W: number; H: number; u: number; top: number; farTop: number; carX: number; carTop: number; roadFrom: number; roadTo: number };
export const RaceScene = React.memo(function RaceScene({ at, clock, share, nitro, extra, love }: { at: RaceLayout; clock: SharedValue<number>; share: SharedValue<number>; nitro: SharedValue<number>; extra: SharedValue<number>; love: boolean }) {
  const { W, H, u, top, farTop, carX, carTop, roadFrom, roadTo } = at;
  const v = love ? RACE.love : RACE.solo;
  const street = useGpuImage(RACE.street);
  const far = useGpuImage(RACE.far);
  const sheet = useGpuImage(v.sheet);
  const motion = useGpuImage(v.motion);
  const cw = RACE.carW * u;
  const ch = RACE.carH * u;
  // the way it has come, in the pictures' pixels: runs with the clock; the song's place adds a long stretch of its own, so
  // that a jump in the song is a dash down the street (backwards too)
  const way = useDerivedValue(() => (clock.value / 1000) * 640 + share.value * 30000 + extra.value);
  const last = useSharedValue({ way: 0, at: 0, rush: 0 });
  const rush = useDerivedValue(() => {
    const l = last.value;
    const dt = clock.value - l.at;
    if (dt > 0 && dt < 200) {
      const fast = Math.min(1, Math.max(0, (Math.abs(way.value - l.way) / dt - 1.3) / 5));
      l.rush += (fast - l.rush) * Math.min(1, dt / 90);
    }
    l.way = way.value;
    l.at = clock.value;
    return Math.max(l.rush, nitro.value);
  });
  const wheelY = carTop + (RACE.wheels[0][1] + 43) * u;
  const uniforms = useDerivedValue(() => {
    const s = share.value;
    return {
      size: [W, H],
      u,
      t: clock.value / 1000,
      nearAt: [((way.value % RACE.w) + RACE.w) % RACE.w, top],
      farAt: [(((way.value * 0.06) % RACE.farW) + RACE.farW) % RACE.farW, farTop],
      pics: [RACE.floor, RACE.farH],
      block: RACE.block,
      road: [roadFrom, roadTo],
      sun: [W * (0.8 - 0.62 * s), farTop + (0.02 + 0.3 * s) * RACE.farH * u + 18, W * 0.19],
      night: ramp(s, 0.35, 0.9),
      car: [carX + 20 * u, carX + 690 * u, wheelY],
      beat: kick(clock.value),
      rush: rush.value,
    };
  }, [W, H, u, top, farTop, roadFrom, roadTo, carX, wheelY]);
  const car = useDerivedValue(() => {
    const t = clock.value / 1000;
    const n = nitro.value;
    const y = 0.45 * Math.sin(t * 43) + 0.7 * Math.sin(t * 7.3) - 1.2 * kick(clock.value);
    return [{ translateX: carX + n * W * 0.09 }, { translateY: carTop + y }, { translateX: cw * 0.24 }, { translateY: ch }, { rotate: ((-3.2 * n + 0.25 * Math.sin(t * 3.1)) * Math.PI) / 180 }, { translateX: -cw * 0.24 }, { translateY: -ch }];
  }, [carX, carTop, cw, ch, W]);
  const slow = useDerivedValue(() => clock.value * 0.5);
  const spin = useDerivedValue(() => [{ rotate: way.value / 46 }]);
  // smoke off the back wheel all the time, fire out of the back while the nitro burns
  const puffs = useDerivedValue(() => {
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(Skia.XYWHRect(-W, -H, W * 3, H * 3));
    const paint = Skia.Paint();
    const t = clock.value / 1000;
    const n = nitro.value;
    for (let i = 0; i < 9; i++) {
      const life = t * 1.25 + i / 9;
      const k = life % 1;
      const r = hash(i, Math.floor(life));
      const s = (12 + 46 * k * (0.6 + 0.6 * r)) * u;
      paint.setColor(Float32Array.of(0.93, 0.74, 0.95, (0.16 + 0.3 * n) * (1 - k) * Math.min(1, k * 6)));
      canvas.drawRect(Skia.XYWHRect((120 - (70 + 210 * k) * k * (1 + n)) * u - s / 2, (372 - 60 * r * k) * u - s, s, s), paint);
    }
    if (n > 0.02) {
      for (let i = 0; i < 16; i++) {
        const life = t * 5 + i / 16;
        const k = life % 1;
        const r = hash(i + 30, Math.floor(life));
        const s = (30 - 20 * k) * u * (0.6 + 0.5 * n);
        paint.setColor(k < 0.25 ? Float32Array.of(0.85, 0.98, 1, n) : k < 0.6 ? Float32Array.of(0.35, 0.8, 1, 0.9 * n) : Float32Array.of(1, 0.3, 0.8, 0.8 * n * (1 - k) * 2));
        canvas.drawRect(Skia.XYWHRect((28 - 190 * k * n) * u - s / 2, (318 + (r - 0.5) * (16 + 40 * k)) * u - s / 2, s, s), paint);
      }
    }
    return rec.finishRecordingAsPicture();
  }, [W, H, u]);
  if (!STREET || !street.size || !far.size) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill>
        <Shader source={STREET} uniforms={uniforms}>
          <Tex g={street} repeat />
          <Tex g={far} repeat />
        </Shader>
      </Fill>
      <Group transform={car}>
        <Picture picture={puffs} />
        <SpriteRect sheet={sheet} motion={motion} cols={RACE.cols} frames={RACE.frames} reach={RACE.reach} cell={[RACE.carW, RACE.carH]} width={cw} height={ch} clock={slow} />
        {sheet.size
          ? RACE.wheels.map(([x, y]) => (
              <Group key={x} transform={[{ translateX: x * u }, { translateY: y * u }]}>
                <Rect x={-31 * u} y={-31 * u} width={62 * u} height={62 * u} color="#0C0716" />
                <Group transform={spin}>
                  <Rect x={-27 * u} y={-27 * u} width={54 * u} height={54 * u} color="rgba(150,60,255,0.45)" />
                  <Rect x={-16 * u} y={-16 * u} width={32 * u} height={32 * u} color="#EBC4FF" style="stroke" strokeWidth={11 * u} />
                </Group>
              </Group>
            ))
          : null}
      </Group>
    </Canvas>
  );
});

// ================================================================ the game room
const LED = Skia.RuntimeEffect.Make(`
uniform shader led;
uniform float2 at;
uniform float z;
uniform float2 size;
uniform float t;
uniform float amp;
uniform float4 tv;
half3 tone(float w) {
  half3 a = half3(1.0, 0.24, 0.70), b = half3(0.52, 0.28, 1.0), c = half3(0.16, 0.78, 1.0);
  w = fract(w) * 3.0;
  return w < 1.0 ? mix(a, b, half(w)) : w < 2.0 ? mix(b, c, half(w - 1.0)) : mix(c, a, half(w - 2.0));
}
half4 main(float2 p) {
  float2 q = (p - at) / z;
  half3 l = led.eval(q).rgb;
  if (q.x > tv.x && q.x < tv.z && q.y > tv.y && q.y < tv.w) l *= 0.14;
  float2 d = q / float2(1170.0, 2532.0) - float2(0.5, 0.27);
  float2 e = d / (length(d) + 0.08);
  half3 c = tone(t * 0.07 + 0.13 * e.x + 0.07 * e.y);
  return half4(min(l * c * half(amp) * 1.25, half3(1.0)), 1.0);
}
`);
const DUSK = Skia.RuntimeEffect.Make(`
uniform float2 y; // from, to
half4 main(float2 p) { half a = half(0.80 * smoothstep(0.0, 1.0, clamp((p.y - y.x) / (y.y - y.x), 0.0, 1.0))); return half4(half3(0.043, 0.024, 0.078) * a, a); }
`);
const SWEEP = Skia.RuntimeEffect.Make(`
uniform float4 tv; // left, top, size
uniform float t;
uniform float dim;
half4 main(float2 p) {
  float2 q = (p - tv.xy) / tv.z;
  float line = mod(p.y, 3.0) < 1.0 ? 0.06 : 0.0;
  float edge = 0.24 * smoothstep(0.32, 0.75, length(q - 0.5));
  float s = fract(t * 0.11) * 3.0 - 0.6;
  float g = 0.16 * exp(-pow((q.x + q.y * 0.35 - s) / 0.10, 2.0)) * dim;
  half dark = half(clamp(line + edge + 0.42 * (1.0 - dim), 0.0, 0.9));
  return half4(half3(half(g)), dark);
}
`);

export type RoomLayout = { W: number; H: number; z: number; ox: number; oy: number; ctl: number };
export const RoomScene = React.memo(function RoomScene({ at, clock, dim, flash, love, cover }: { at: RoomLayout; clock: SharedValue<number>; dim: SharedValue<number>; flash: SharedValue<number>; love: boolean; cover?: string }) {
  const { W, H, z, ox, oy, ctl } = at;
  const v = love ? ROOM.love : ROOM.solo;
  const room = useGpuImage(v.room);
  const led = useGpuImage(v.led);
  const sheet = useGpuImage(v.sheet);
  const motion = useGpuImage(v.motion);
  const note = useGpuImage(NOTE);
  const art = useCover(cover, 720);
  const phones = useGpuImage(PHONES);
  const [x0, y0, x1, y1] = v.crop;
  // a dark edge around the screen, over the inner half of the strip of light behind it
  const [tx, ty, tx2] = ROOM.tv;
  const S = (tx2 - tx + 44) * z;
  const X = ox + (tx - 22) * z;
  const Y = oy + (ty - 22) * z;
  const edge = 14 * z;
  const uniforms = useDerivedValue(() => {
    const live = 0.42 + dim.value * (0.34 + 0.42 * kick(clock.value));
    return { at: [ox, oy], z, size: [W, H], t: clock.value / 1000 + flash.value * 4.8, amp: Math.min(1.35, live + 0.6 * (flash.value % 1 > 0 ? Math.sin(Math.PI * (flash.value % 1)) : 0)), tv: [ROOM.tv[0] - 36, ROOM.tv[1] - 36, ROOM.tv[2] + 36, ROOM.tv[3] + 36] };
  }, [ox, oy, z, W, H]);
  const sweep = useDerivedValue(() => ({ tv: [X, Y, S, 0], t: clock.value / 1000, dim: dim.value }), [X, Y, S]);
  const slow = useDerivedValue(() => clock.value * 0.55);
  const fan = useDerivedValue(() => [{ rotate: clock.value / 210 }]);
  if (!LED || !DUSK || !SWEEP || !room.size || !led.size) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} opaque android={{ surfaceType: 'TextureView' }}>
      <Fill color="#0B0614" />
      <Group transform={[{ translateX: ox }, { translateY: oy }, { scale: z }]}>
        <Rect x={0} y={0} width={ROOM.w} height={ROOM.h}>
          <Tex g={room} />
        </Rect>
      </Group>
      {/* what is on the screen */}
      <Rect x={X - edge} y={Y - edge} width={S + edge * 2} height={S + edge * 2} color="#120A1E" />
      <Rect x={X} y={Y} width={S} height={S} color="#1D1030" />
      {art.size ? (
        <Rect x={X} y={Y} width={S} height={S}>
          <ImageShader image={art.tex} fit="cover" rect={{ x: X, y: Y, width: S, height: S }} />
        </Rect>
      ) : phones.size ? (
        <Rect x={X + S * 0.3} y={Y + S * 0.3} width={S * 0.4} height={S * 0.4}>
          <ImageShader image={phones.tex} fit="contain" rect={{ x: X + S * 0.3, y: Y + S * 0.3, width: S * 0.4, height: S * 0.4 }} />
        </Rect>
      ) : null}
      <Rect x={X} y={Y} width={S} height={S}>
        <Shader source={SWEEP} uniforms={sweep} />
      </Rect>
      {ROOM.fans.map(([fx, fy], i) => (
        <Group key={fy} transform={[{ translateX: ox + fx * z }, { translateY: oy + fy * z }]}>
          <Rect x={-29 * z} y={-29 * z} width={58 * z} height={58 * z} color="#15101F" />
          <Group transform={fan}>
            <Rect x={-27 * z} y={-6 * z} width={54 * z} height={12 * z} color={i ? '#FF62B8' : '#58E2FF'} />
            <Rect x={-6 * z} y={-27 * z} width={12 * z} height={54 * z} color={i ? '#FF62B8' : '#58E2FF'} />
          </Group>
          <Rect x={-8 * z} y={-8 * z} width={16 * z} height={16 * z} color="#15101F" />
        </Group>
      ))}
      <Group transform={[{ translateX: ox + x0 * z }, { translateY: oy + y0 * z }]}>
        <SpriteRect sheet={sheet} motion={motion} cols={v.cols} frames={v.frames} reach={v.reach} cell={[x1 - x0, y1 - y0]} width={(x1 - x0) * z} height={(y1 - y0) * z} clock={slow} />
      </Group>
      <Fill blendMode="screen">
        <Shader source={LED} uniforms={uniforms}>
          <Tex g={led} />
        </Shader>
      </Fill>
      <Note g={note} clock={clock} off={0} x={ox + 120 * z} y={oy + 1040 * z} size={22} color="#FF7AD0" dim={dim} />
      <Note g={note} clock={clock} off={0.5} x={ox + 175 * z} y={oy + 1060 * z} size={18} color="#8FE6FF" dim={dim} />
      <Note g={note} clock={clock} off={0.28} x={ox + 960 * z} y={oy + 1040 * z} size={20} color="#B79CFF" dim={dim} />
      <Rect x={0} y={ctl - 90} width={W} height={H - ctl + 90}>
        <Shader source={DUSK} uniforms={{ y: [ctl - 90, ctl + 60] }} />
      </Rect>
    </Canvas>
  );
});
