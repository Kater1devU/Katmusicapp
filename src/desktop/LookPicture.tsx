// The players as pictures, for the chooser on a computer (made from the app itself, with a song of our own). Building
// a real player there costs time in the only thread the window has, and the cards jerked while going through them. Now only
// the player that is chosen is built, and its picture stands in front until it is ready.
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { picturesOnTheWay } from './webImages';

const PIC: Record<string, number> = {
  classic: require('../../assets/looks/classic.webp'),
  vinyl: require('../../assets/looks/vinyl.webp'),
  fireplace: require('../../assets/looks/fireplace.webp'),
  cart: require('../../assets/looks/cart.webp'),
  boat: require('../../assets/looks/boat.webp'),
  balloon: require('../../assets/looks/balloon.webp'),
  race: require('../../assets/looks/race.webp'),
  arcade: require('../../assets/looks/arcade.webp'),
  disco: require('../../assets/looks/disco.webp'),
  chest: require('../../assets/looks/chest.webp'),
  frame: require('../../assets/looks/frame.webp'),
  minimal: require('../../assets/looks/minimal.webp'),
};
export const hasPicture = (look: string) => look in PIC;
export const LookPicture = ({ look }: { look: string }) => <Image source={PIC[look]} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />;

// in front of a player that is being built: goes once its pictures are there and the window runs evenly again
export function LookCurtain({ look }: { look: string }) {
  const [up, setUp] = useState(true);
  useEffect(() => {
    const t0 = performance.now();
    let last = t0;
    let even = 0;
    let id = requestAnimationFrame(function look() {
      const now = performance.now();
      even = now - last < 50 && !picturesOnTheWay() ? even + 1 : 0;
      last = now;
      if ((now - t0 > 250 && even > 5) || now - t0 > 2500) return setUp(false);
      id = requestAnimationFrame(look);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return up ? (
    <Animated.View pointerEvents="none" exiting={FadeOut.duration(260)} style={[StyleSheet.absoluteFill, { zIndex: 50, backgroundColor: '#151515' }]}>
      <LookPicture look={look} />
    </Animated.View>
  ) : null;
}
