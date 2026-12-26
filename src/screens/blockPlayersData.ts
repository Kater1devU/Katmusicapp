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
