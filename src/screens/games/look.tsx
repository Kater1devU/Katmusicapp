// The two players' pictures and colours, and the marks on a board
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { Side } from '../../data/rooms';

export const FACES = [require('../../../assets/games/girl.webp'), require('../../../assets/games/boy.webp')] as const;
export const TINT = ['#F0569B', '#3F92E8'] as const;
export const GOLD = '#FFD54A';
// which of the two characters a side plays
export const faceOf = (side: Side, face0: Side) => (side === 0 ? face0 : 1 - face0) as Side;

// the last one played
export function Mark({ style }: { style: object }) {
  return <View pointerEvents="none" style={[style, { borderWidth: 2, borderColor: '#FFF3B0', borderRadius: 3 }]} />;
}
export function Glow({ style, still }: { style: object; still: boolean }) {
  const v = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    v.value = withRepeat(withTiming(0.35, { duration: 520, easing: Easing.inOut(Easing.quad) }), 9, true);
    return () => cancelAnimation(v);
  }, [v, still]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View pointerEvents="none" style={[style, { borderWidth: 3, borderColor: '#FFE45C', borderRadius: 4 }, st]} />;
}
