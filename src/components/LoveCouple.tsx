// The two of them on a piece of meadow, holding hands and waving, with hearts rising: 30 poses drawn by our own renderer
// (assets/love, 6 across and 5 down; they blink), played forth and back at the screen's full rate.
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { MotionSprite } from './MotionSprite';
import { useFullClock } from '../player/fullClock';
import Svg, { Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReducedMotion } from '../motion';

const SHEET = require('../../assets/love/couple.webp');
const SMALL = require('../../assets/love/couple-small.webp'); // for the card on Home
const MOTION = require('../../assets/love/couple-motion.webp');
const SMALL_MOTION = require('../../assets/love/couple-small-motion.webp');
const FRAMES = 30;
const ACROSS = 6;
export const COUPLE_RATIO = 686 / 640; // height / width of one picture

function useClock(ms: number) {
  const v = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    v.value = 0;
    v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [ms, still, v]);
  return v;
}

// a square-pixel heart, drawn as one crisp shape
function PixelHeart({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={(size * 6) / 7} viewBox="0 0 7 6">
      <Path d="M1 0H3V1H4V0H6V1H7V3H6V4H5V5H4V6H3V5H2V4H1V3H0V1H1Z" fill={color} />
      <Path d="M1 1H2V2H1Z" fill="#FFFFFF" opacity={0.7} />
    </Svg>
  );
}

function Heart({ t, off, x, size, rise, color }: { t: SharedValue<number>; off: number; x: number; size: number; rise: number; color: string }) {
  const st = useAnimatedStyle(() => {
    const u = (t.value + off) % 1;
    return {
      opacity: u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85,
      transform: [{ translateY: -u * rise }, { translateX: Math.sin(u * 6 + off * 10) * size * 0.4 }, { scale: 0.6 + 0.4 * Math.min(1, u * 3) }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, bottom: '66%' }, st]}>
      <PixelHeart size={size} color={color} />
    </Animated.View>
  );
}

export function LoveCouple({ width, hearts = true }: { width: number; hearts?: boolean }) {
  const h = Math.round(width * COUPLE_RATIO);
  const still = useReducedMotion();
  const clock = useFullClock(!still);
  const up = useClock(4200);
  const small = width <= 80;
  return (
    <View style={{ width, height: h }}>
      {hearts &&
        ([[0.1, 0, 0.09, '#FF6B9A'], [0.82, 0.3, 0.11, '#FF9CC6'], [0.3, 0.55, 0.07, '#FF4F86'], [0.64, 0.8, 0.08, '#FFB3CF']] as const).map(([x, o, s, c]) => (
          <Heart key={o} t={up} off={o} x={width * x} size={width * s} rise={h * 0.4} color={c} />
        ))}
      <View style={StyleSheet.absoluteFill}>
        <MotionSprite sheet={small ? SMALL : SHEET} motion={small ? SMALL_MOTION : MOTION} cell={small ? [160, 172] : [640, 686]} reach={small ? 2 : 8} cols={ACROSS} frames={FRAMES} width={width} height={h} clock={clock} />
      </View>
    </View>
  );
}
