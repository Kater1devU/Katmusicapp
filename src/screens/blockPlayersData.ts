// The pictures of the block players and where things lie on them (sizes in the pictures' own pixels). Written by the
// block renderer's pack step.
// The rail strip and the mountains repeat: their right edge goes on at their left edge.
export const STRIP = {
  w: 3024, h: 2352, rail: 1324, cart: 1172, // the row of the rails; the row the middle of the cart's picture belongs on
  day: require('../../assets/players/rail.webp'),
  night: require('../../assets/players/rail-night.webp'),
  farW: 1800, farH: 640,
  far: require('../../assets/players/far.webp'),
  farNight: require('../../assets/players/far-night.webp'),
};
export const CART = {
  w: 387, h: 387, cols: 8, frames: 24, reach: 4, // reach: how far a point goes at most from one pose to the next, in pixels
  solo: { day: require('../../assets/players/cart-solo.webp'), night: require('../../assets/players/cart-solo-night.webp'), motion: require('../../assets/players/cart-solo-motion.webp') },
  love: { day: require('../../assets/players/cart-love.webp'), night: require('../../assets/players/cart-love-night.webp'), motion: require('../../assets/players/cart-love-motion.webp') },
};
export const DANCE = {
  w: 460, h: 620, cols: 7, frames: 20, reach: 24, feet: 0.899, // the floor, as a share of the height
  boy: require('../../assets/players/dance-boy.webp'),
  girl: require('../../assets/players/dance-girl.webp'),
  boyMotion: require('../../assets/players/dance-boy-motion.webp'),
  girlMotion: require('../../assets/players/dance-girl-motion.webp'),
};
export const DISCO = {
  w: 1170, h: 2532, jukebox: [453, 1506], // its top left corner
  room: require('../../assets/players/room.webp'),
  tileW: 585, tileH: 1266,
  tiles: [require('../../assets/players/tiles0.webp'), require('../../assets/players/tiles1.webp'), require('../../assets/players/tiles2.webp')],
};
// The lake: the far shore and the floor repeat like the strips above. `fish`: three of them side by side, looking right
export const LAKE = {
  shoreW: 1800, shoreH: 494, // shoreH: the row where the sand ends and the water begins
  bedW: 1800, bedH: 702, fishW: 200, fishH: 150,
  shore: require('../../assets/players/shore.webp'),
  shoreNight: require('../../assets/players/shore-night.webp'),
  bed: require('../../assets/players/lakebed.webp'),
  fish: require('../../assets/players/fish.webp'),
};
export const BOAT = {
  w: 504, h: 340, cols: 5, frames: 20, reach: 5.1,
  water: 318, head: 64, // the row that lies in the water; the row where their heads begin
  pole: [0.077, 0.35], // the top of the lantern's pole, as shares of the picture: the kite is tied to it
  solo: { day: require('../../assets/players/boat-solo.webp'), night: require('../../assets/players/boat-solo-night.webp'), motion: require('../../assets/players/boat-solo-motion.webp') },
  love: { day: require('../../assets/players/boat-love.webp'), night: require('../../assets/players/boat-love-night.webp'), motion: require('../../assets/players/boat-love-motion.webp') },
};
// The balloon: the envelope (day, and lit from inside) and the basket under it, which has the poses
export const BALLOON = {
  envW: 912, envH: 1008, coverY: 0.457, // the row of the cover's middle, as a share
  perEnv: 1.36, // the basket's scale when the envelope's is 1
  ropesY: 0.862, // where on the envelope the basket's picture begins: the ropes and the flame go up behind the neck
  day: require('../../assets/players/balloon.webp'),
  night: require('../../assets/players/balloon-night.webp'),
  landW: 1170, landH: 1500,
  land: require('../../assets/players/valley.webp'),
  w: 317, h: 466, cols: 5, frames: 20, reach: 6.2,
  solo: { day: require('../../assets/players/basket-solo.webp'), night: require('../../assets/players/basket-solo-night.webp'), motion: require('../../assets/players/basket-solo-motion.webp') },
  love: { day: require('../../assets/players/basket-love.webp'), night: require('../../assets/players/basket-love-night.webp'), motion: require('../../assets/players/basket-love-motion.webp') },
};
// The street race: the neon street repeats like the strips above; `car`: the row the middle of the car's picture belongs on
export const RACE = {
  w: 3024, h: 2352, rail: 1324, road: [1256, 1450], block: 78.93, floor: 2190, // block: how high one block is (the towers go on upwards); floor: the last row used, plain rock
  street: require('../../assets/players/street.webp'),
  farW: 1800, farH: 640,
  far: require('../../assets/players/skyline.webp'),
  carW: 706, carH: 387, car: 1193, cols: 5, frames: 14, reach: 8,
  wheels: [[155, 340], [551, 341]], // the middle of each
  solo: { sheet: require('../../assets/players/race-solo.webp'), motion: require('../../assets/players/race-solo-motion.webp') },
  love: { sheet: require('../../assets/players/race-love.webp'), motion: require('../../assets/players/race-love-motion.webp') },
};
// The game room, seen straight on. tv: the screen on the wall (left, top, right, bottom); led: the same room lit only by its
// white strips of light, which the app colours
export const ROOM = {
  w: 1170, h: 2532, tv: [296, 401, 874, 978], frame: 1044, heads: 1286,
  fans: [[1016, 1272], [1016, 1157]],
  solo: { room: require('../../assets/players/gameroom.webp'), led: require('../../assets/players/gameroom-led.webp'), crop: [444, 1294, 726, 1754], cols: 7, frames: 14, reach: 8, sheet: require('../../assets/players/gamer-solo.webp'), motion: require('../../assets/players/gamer-solo-motion.webp') },
  love: { room: require('../../assets/players/gameroom-love.webp'), led: require('../../assets/players/gameroom-led-love.webp'), crop: [260, 1288, 910, 1756], cols: 4, frames: 14, reach: 8, sheet: require('../../assets/players/gamer-love.webp'), motion: require('../../assets/players/gamer-love-motion.webp') },
};
