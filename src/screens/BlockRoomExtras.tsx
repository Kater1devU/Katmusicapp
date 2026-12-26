// What the block room does on top of its picture: the window shows the real time of day (with rain or snow now and
// then), petting the dog or the cat lets pixel hearts rise, and the sleep timer burns the fire down.
import React, { useEffect, useState } from 'react';
import { Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { getSleepTimer } from '../player/sleepTimer';
import { useRealWeather, type RealWeather } from '../player/weather';

// ---- the window: four panes, in stage units (measured on fp-room.webp)
const PANES = [
  [336.2, 200, 17.9, 38.8],
  [360.6, 200, 6.4, 38.8],
  [336.2, 244.4, 17.9, 38.8],
  [360.6, 244.4, 6.4, 38.8],
] as const;
type Sky = { top: string; bottom: string; orb: string | null; orbY: number; stars: boolean; weather: 'clear' | 'rain' | 'snow' | 'storm'; cloudy: boolean };

export function skyAt(d: Date, real?: RealWeather | null): Sky {
  const h = d.getHours() + d.getMinutes() / 60;
  // the weather changes every two hours, the same for everyone who looks at that moment
  const slot = Math.floor(d.getTime() / 7_200_000);
  const v = Math.abs(Math.sin(slot * 127.1) * 43758.5453) % 1;
  // the real weather when a city is set (Theme Studio), else made up; clouds only grey the sky
  const cloudy = real === 'cloud';
  const weather = real ? (real === 'cloud' ? 'clear' : real) : v < 0.05 ? 'storm' : v < 0.18 ? 'rain' : v < 0.3 ? 'snow' : 'clear';
  const sky: Sky =
    h >= 5 && h < 7
      ? { top: '#6B6FB0', bottom: '#F2A98C', orb: '#FFE3A8', orbY: 270, stars: false, weather, cloudy }
      : h >= 7 && h < 16.5
        ? { top: '#5E9BE8', bottom: '#BFE0F7', orb: '#FFF3B0', orbY: 208, stars: false, weather, cloudy }
        : h >= 16.5 && h < 18.5
          ? { top: '#6A4A8A', bottom: '#F58A4E', orb: '#FFD070', orbY: 260, stars: false, weather, cloudy }
          : { top: '#152047', bottom: '#2C3E6E', orb: '#F2EFDF', orbY: 210, stars: true, weather, cloudy };
  if (weather !== 'clear' || cloudy) {
    sky.orb = null;
    sky.stars = false;
    if (h >= 7 && h < 16.5) Object.assign(sky, weather === 'storm' ? { top: '#4A5468', bottom: '#6E7889' } : { top: '#7E8CA0', bottom: '#AEB8C6' });
    else if (weather === 'storm' || weather === 'rain') Object.assign(sky, { top: '#0E1430', bottom: '#1E2848' });
  }
  return sky;
}

// The window, block-game style: rain falls in straight pixel streaks and splashes at the bottom of the glass, drops
// cling to the glass and slide down, block clouds drift by, snow piles up on the sills, and a storm lights the whole
// room with lightning. Rain and storms also darken the room a little (the fire, drawn after this, stays bright).
const CLIP = (() => {
  const b = Skia.PathBuilder.Make();
  for (const [x, y, w, h] of PANES) b.addRect(Skia.XYWHRect(x, y, w, h));
  return b.build();
})();
// a block cloud: rects relative to its top left
const CLOUD = [[0, 2, 14, 3], [3, 0, 7, 2], [10, 1, 3, 1]] as const;
// lightning every ~9 s: a quick double flash
function flashAt(t: number) {
  'worklet';
  const u = t % 9.3;
  if (u < 0.07) return 1;
  if (u > 0.16 && u < 0.26) return 0.75;
  if (u > 0.26 && u < 0.6) return 0.35 * (1 - (u - 0.26) / 0.34);
  return 0;
}
export function RoomWindow({ time, active }: { time: SharedValue<number>; active: boolean }) {
  const real = useRealWeather();
  const [sky, setSky] = useState(() => skyAt(new Date(), real));
  useEffect(() => {
    if (!active) return;
    const tick = () => setSky(skyAt(new Date(), real));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [active, real]);
  const w = sky.weather;
  const snow = w === 'snow';
  const wet = w === 'rain' || w === 'storm';
  const storm = w === 'storm';
  const cloudColor = sky.stars ? '#3A4262' : wet || sky.cloudy ? (storm ? '#5A6272' : '#A7AFBC') : '#FFFFFF';

  // rain streaks and snowflakes
  const falling = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (w === 'clear') return b.build();
    const t = time.value;
    for (const [x, y, pw, ph] of PANES) {
      const n = pw > 10 ? (storm ? 12 : snow ? 8 : 9) : storm ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const u = (t * (snow ? 0.18 : storm ? 2.1 : 1.6) + i * 0.618 + x * 0.013 + y * 0.007) % 1;
        if (snow) {
          const px = x + ((i * 7.3 + y * 0.31) % (pw - 2)) + Math.sin(t * 1.3 + i * 2) * 1.2;
          b.addRect(Skia.XYWHRect(Math.round(px), y + u * (ph - 4), 2, 2));
        } else {
          const px = x + 0.5 + ((i * 5.7 + y * 0.31) % (pw - 1.5));
          b.addRect(Skia.XYWHRect(Math.round(px * 2) / 2, y - 6 + u * (ph + 6), 0.9, 5));
        }
      }
    }
    return b.build();
  });
  // splashes where the rain hits the bottom of each pane: two pixels hop up and fall
  const splash = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (!wet) return b.build();
    const t = time.value;
    for (const [x, y, pw, ph] of PANES) {
      const n = pw > 10 ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const u = (t * 2.3 + i * 0.37 + x * 0.05) % 1;
        if (u > 0.45) continue;
        const sx = x + 1 + ((i * 4.9 + Math.floor(t * 2.3 + i * 0.37) * 3.1) % (pw - 3));
        const hop = Math.sin((u / 0.45) * Math.PI) * 2.6;
        b.addRect(Skia.XYWHRect(sx - 1.2 - u * 2, y + ph - 1 - hop, 0.8, 0.8));
        b.addRect(Skia.XYWHRect(sx + 1.2 + u * 2, y + ph - 1 - hop, 0.8, 0.8));
      }
    }
    return b.build();
  });
  // drops on the glass, sliding down slowly
  const drops = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (!wet) return b.build();
    const t = time.value;
    for (const [x, y, pw, ph] of PANES) {
      const n = pw > 10 ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const u = (t * 0.06 + i * 0.29 + y * 0.01) % 1;
        const dx = x + 1 + ((i * 6.1 + x) % (pw - 2));
        b.addRect(Skia.XYWHRect(dx, y + u * (ph - 2), 1, 1.6));
      }
    }
    return b.build();
  });
  // block clouds drifting from left to right behind the frame
  const clouds = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const t = time.value;
    const n = wet || sky.cloudy ? 3 : 2;
    for (let c = 0; c < n; c++) {
      const span = 60;
      const ox = 322 + ((t * (1.1 + c * 0.35) + c * 23) % span);
      const oy = 203 + c * 13 + (c === 2 ? 20 : 0);
      for (const [rx, ry, rw, rh] of CLOUD) b.addRect(Skia.XYWHRect(Math.round(ox + rx), oy + ry, rw, rh));
    }
    return b.build();
  });
  // lightning: the panes and then the room flash white
  const flash = useDerivedValue(() => (storm ? flashAt(time.value) : 0));
  const roomFlash = useDerivedValue(() => flash.value * 0.22);
  const paneFlash = useDerivedValue(() => flash.value * 0.85);
  const bolt = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (!storm || flash.value < 0.7) return b.build();
    // a zigzag of pixels in the big top pane
    const pts = [[345, 200], [343, 206], [347, 210], [344, 217], [348, 222], [346, 230], [349, 238]];
    for (const [px, py] of pts) b.addRect(Skia.XYWHRect(px, py, 1.4, 5));
    return b.build();
  });
  return (
    <Group>
      {/* rain darkens the room; drawn over the room picture, under the window and the fire */}
      {wet ? <Rect x={0} y={0} width={390} height={844} color="#0A1030" opacity={storm ? 0.22 : 0.12} /> : null}
      {PANES.map(([x, y, pw, ph], i) => (
        <Group key={i}>
          <Rect x={x} y={y} width={pw} height={ph / 2 + 0.5} color={i < 2 ? sky.top : sky.bottom} />
          <Rect x={x} y={y + ph / 2} width={pw} height={ph / 2} color={i < 2 ? sky.top : sky.bottom} opacity={0.85} />
        </Group>
      ))}
      <Group clip={CLIP}>
        {sky.orb ? <Rect x={342} y={sky.orbY} width={6} height={6} color={sky.orb} /> : null}
        {sky.stars
          ? [[339, 226], [351, 232], [363, 214], [340, 258], [350, 272], [364, 250]].map(([x, y]) => <Rect key={`${x}-${y}`} x={x} y={y} width={1.6} height={1.6} color="#FFFFFF" opacity={0.85} />)
          : null}
        <Path path={clouds} color={cloudColor} opacity={sky.stars ? 0.8 : 0.95} />
        <Path path={bolt} color="#FFFFFF" />
        <Path path={falling} color={snow ? '#FFFFFF' : '#B9CFFF'} opacity={snow ? 0.95 : 0.75} />
        <Path path={splash} color="#DCE8FF" opacity={0.9} />
        <Path path={drops} color="#E6F0FF" opacity={0.55} />
        {snow ? PANES.map(([x, y, pw, ph], i) => <Rect key={`s${i}`} x={x} y={y + ph - 1.6} width={pw} height={1.6} color="#FFFFFF" />) : null}
        {storm ? <Rect x={330} y={195} width={45} height={95} color="#FFFFFF" opacity={paneFlash} /> : null}
      </Group>
      {storm ? <Rect x={0} y={0} width={390} height={844} color="#DDE6FF" opacity={roomFlash} /> : null}
    </Group>
  );
}

// ---- hearts over a petted animal. at = the room clock when it was touched (-10 = never)
const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
export function PetHearts({ x, y, at, time }: { x: number; y: number; at: SharedValue<number>; time: SharedValue<number> }) {
  const path = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const age = time.value - at.value;
    for (let i = 0; i < 3; i++) {
      const u = (age - i * 0.28) / 1.3;
      if (u <= 0 || u >= 1) continue;
      const s = 1.8 * (1 - u * 0.45);
      const cx = x + (i - 1) * 12 + Math.sin(u * 6 + i) * 3;
      const cy = y - u * 46;
      for (let r = 0; r < HEART.length; r++) {
        for (let c = 0; c < 7; c++) {
          if (HEART[r][c] === '1') b.addRect(Skia.XYWHRect(cx + (c - 3.5) * s, cy + r * s, s + 0.2, s + 0.2));
        }
      }
    }
    return b.build();
  });
  return <Path path={path} color="#FF5A76" />;
}

// ---- how much of the fire the sleep timer leaves: 1, then down to 0 over its last three minutes
const BURN_MS = 180_000;
export function useSleepBurn(active: boolean) {
  const [burn, setBurn] = useState(1);
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const s = getSleepTimer();
      const left = s.kind === 'at' ? s.endsAt - Date.now() : Infinity;
      // a timer that ran out while paused is still 'at': show a whole fire again, not ashes
      setBurn(left <= 0 ? 1 : Math.round(Math.min(1, left / BURN_MS) * 40) / 40);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);
  return burn;
}

// ---- two note blocks on the mantel: they hop in turn while music plays and let a note rise. A steady pulse of 120
// beats a minute, not the song's own beat
const BLOCKS_X = [164, 204];
export function NoteBlocks({ time, playing }: { time: SharedValue<number>; playing: boolean }) {
  const hop = (i: number, t: number) => {
    'worklet';
    const u = (t * 2 + i) % 2;
    return playing && u < 0.45 ? Math.sin((Math.PI * u) / 0.45) * 5 : 0;
  };
  const wood = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    BLOCKS_X.forEach((x, i) => b.addRect(Skia.XYWHRect(x, 347 - hop(i, time.value), 19, 19)));
    return b.build();
  });
  const face = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    BLOCKS_X.forEach((x, i) => b.addRect(Skia.XYWHRect(x + 3, 350 - hop(i, time.value), 13, 13)));
    return b.build();
  });
  // a pixel note: a head, a stem and a flag
  const notes = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (!playing) return b.build();
    BLOCKS_X.forEach((x, i) => {
      const u = ((time.value * 2 + i) % 2) / 2;
      const nx = x + 6 + Math.sin(u * 7 + i * 2) * 5;
      const ny = 336 - u * 42;
      const s = 2.2 * (1 - u * 0.6);
      b.addRect(Skia.XYWHRect(nx, ny, s * 2, s * 1.6));
      b.addRect(Skia.XYWHRect(nx + s * 1.4, ny - s * 3.4, s * 0.6, s * 3.6));
      b.addRect(Skia.XYWHRect(nx + s * 2, ny - s * 3.4, s * 1.2, s));
    });
    return b.build();
  });
  return (
    <Group>
      <Path path={wood} color="#4A2A18" />
      <Path path={face} color="#8A5A34" />
      <Path path={notes} color="#FFD36B" />
    </Group>
  );
}

// ---- "z z z" over the listener who has dozed off
export function SleepZ({ x, y, sleep, time }: { x: number; y: number; sleep: SharedValue<number>; time: SharedValue<number> }) {
  const path = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (sleep.value < 0.5) return b.build();
    for (let i = 0; i < 3; i++) {
      const u = (time.value * 0.4 + i / 3) % 1;
      const s = 1.2 + u * 1.6;
      const zx = x + u * 22, zy = y - u * 44;
      b.addRect(Skia.XYWHRect(zx, zy, s * 4, s));
      b.addRect(Skia.XYWHRect(zx + s * 2, zy + s, s, s));
      b.addRect(Skia.XYWHRect(zx + s, zy + s * 2, s, s));
      b.addRect(Skia.XYWHRect(zx, zy + s * 3, s * 4, s));
    }
    return b.build();
  });
  return <Path path={path} color="#DCE6FF" opacity={0.85} />;
}
