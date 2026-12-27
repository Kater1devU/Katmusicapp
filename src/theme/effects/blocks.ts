// "Blocks": a cosy block-world evening. The 3D scene (house, furnace, tree, shadows, fire light) is our own, rendered
// ahead of time into two pictures (sunset / night), so the phone does no 3D work. Only the furnace flames, sparks and
// chimney smoke move (BlocksFire in Ambient.tsx).
export const BLOCKS_IMAGES = {
  sunset: require('../../../assets/blocks/sunset.webp'),
  night: require('../../../assets/blocks/night.webp'),
};
// the other Blocks scenes (drawn by our own block renderer): a crystal cave, a snowy forest at night, a cherry garden
export const BLOCKS_SCENES = {
  cave: require('../../../assets/blocks/scene-cave.webp'),
  snow: require('../../../assets/blocks/scene-snow.webp'),
  sakura: require('../../../assets/blocks/scene-sakura.webp'),
  // phonk: a neon street with our car (violet; red and black) and a player's room
  drift: require('../../../assets/blocks/scene-drift.webp'),
  driftred: require('../../../assets/blocks/scene-driftred.webp'),
  gaming: require('../../../assets/blocks/scene-gaming.webp'),
};
// with "Days together" on, she is in the picture too
export const BLOCKS_SCENES_LOVE = {
  cave: require('../../../assets/blocks/scene-cave-love.webp'),
  snow: require('../../../assets/blocks/scene-snow-love.webp'),
  sakura: require('../../../assets/blocks/scene-sakura-love.webp'),
  drift: require('../../../assets/blocks/scene-drift-love.webp'),
  driftred: require('../../../assets/blocks/scene-driftred-love.webp'),
  gaming: require('../../../assets/blocks/scene-gaming-love.webp'),
};
export type BlocksSceneId = 'cabin' | keyof typeof BLOCKS_SCENES;
export function blocksScene(effects: { blocksScene?: string } | undefined): BlocksSceneId {
  const s = effects?.blocksScene;
  return s && s in BLOCKS_SCENES ? (s as BlocksSceneId) : 'cabin';
}
export function blocksPicture(effects: { blocksScene?: string; blocksSunset?: boolean } | undefined, love = false): number {
  const s = blocksScene(effects);
  if (s !== 'cabin') return (love ? BLOCKS_SCENES_LOVE : BLOCKS_SCENES)[s];
  return effects?.blocksSunset ? BLOCKS_IMAGES.sunset : BLOCKS_IMAGES.night;
}
// each scene's button colour (the rest of the Blocks palette stays)
export const BLOCKS_ACCENT: Record<BlocksSceneId, { accent: string; onAccent: string } | null> = {
  cabin: null,
  cave: { accent: '#C79BFF', onAccent: '#1E0B33' },
  snow: { accent: '#9FD8FF', onAccent: '#0B1E33' },
  sakura: { accent: '#FF9CC6', onAccent: '#3A0A20' },
  drift: { accent: '#FF5FCB', onAccent: '#36042A' },
  driftred: { accent: '#FF5B4F', onAccent: '#360604' },
  gaming: { accent: '#B98CFF', onAccent: '#1C0838' },
};
// Night scene in layers: the picture without the moving parts, then each part (box in picture pixels, pivot as 0..1).
// ids: 1 the person's head, 2 the dog's head, 3 the dog's tail, 4 the cat, 5 the cat's tail
export const BLOCKS_NIGHT_BASE = require('../../../assets/blocks/night-base.webp');
export const BLOCKS_PARTS: { id: number; src: number; box: number[]; pivot: number[] }[] = [
  { id: 3, src: require('../../../assets/blocks/part3.webp'), box: [895, 1594, 948, 1718], pivot: [0.8522, 0.729] },
  { id: 5, src: require('../../../assets/blocks/part5.webp'), box: [784, 1743, 901, 1875], pivot: [0.8102, 0.7776] },
  { id: 4, src: require('../../../assets/blocks/part4.webp'), box: [678, 1717, 863, 1886], pivot: [0.7196, 0.7869] },
  { id: 2, src: require('../../../assets/blocks/part2.webp'), box: [710, 1471, 851, 1626], pivot: [0.7436, 0.6838] },
  { id: 1, src: require('../../../assets/blocks/part1.webp'), box: [143, 1335, 321, 1514], pivot: [0.2175, 0.6359] },
];
export const IW = 1080;
export const IH = 2340;

// Where the picture sits on a w × h screen ("cover"), and the live parts on it (positions printed by the renderer).
// sunset: the house with its furnace. Otherwise night: a camp fire is the only light, with a person, a dog and a cat.
export function blocksLayout(w: number, h: number, sunset: boolean) {
  'worklet';
  const s = Math.max(w / IW, h / IH);
  // a wide window shows only a part of the tall picture: the lower one, where the people are, not the middle
  const over = IH * s - h;
  const low = 0.5 + 0.24 * Math.min(1, Math.max(0, (over / h - 0.1) / 0.5));
  const image = { x: (w - IW * s) / 2, y: -over * low, w: IW * s, h: IH * s };
  const at = (u: number, v: number) => ({ x: image.x + u * image.w, y: image.y + v * image.h });
  return {
    image,
    // one block, as the sparks and smoke see it
    B: (sunset ? 54 : 90) * s,
    // the flames: a slightly slanted four-corner shape
    fire: sunset
      ? { tl: at(0.6444, 0.7353), tr: at(0.7183, 0.7408), bl: at(0.6436, 0.7526), br: at(0.7171, 0.7585) }
      : { tl: at(0.4277, 0.6526), tr: at(0.5602, 0.6553), bl: at(0.4289, 0.7226), br: at(0.5592, 0.7258) },
    smoke: sunset ? at(0.563, 0.4586) : at(0.5, 0.6223),
  };
}

// Pixel fire: how hot the cell (column c, row r from the bottom) is at time t, 0 = no flame … 4 = the pale core.
// Smooth noise scrolling upwards, cooled with height and towards the sides, so tongues rise, split off and die out.
const cellHash = (x: number, y: number) => {
  'worklet';
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const noise = (x: number, y: number) => {
  'worklet';
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = cellHash(ix, iy), b = cellHash(ix + 1, iy), c = cellHash(ix, iy + 1), d = cellHash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
export function fireLevel(c: number, r: number, cols: number, rows: number, t: number) {
  'worklet';
  const side = Math.abs((2 * (c + 0.5)) / cols - 1);
  const h = r / rows;
  const n = 0.65 * noise(c * 0.33, r * 0.26 - t * 3.6) + 0.35 * noise(c * 0.8 + 9, r * 0.6 - t * 7.5);
  const v = (1 - 0.7 * side * side) * (1 - h) + (n - 0.5) * 1.5 - 0.06;
  return v > 0.74 ? 4 : v > 0.53 ? 3 : v > 0.32 ? 2 : v > 0.13 ? 1 : 0;
}
export const FIRE_COLORS = ['#D9361A', '#FF7A1F', '#FFB52E', '#FFF0A8'];
