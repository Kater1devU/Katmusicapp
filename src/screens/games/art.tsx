// The small pictures in the list of games
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { BOARD } from './CaroBoard';
import { FACES } from './look';

const SIDE = 92;
const box = { width: SIDE, height: SIDE, borderRadius: 14, overflow: 'hidden' as const };
const Pic = ({ src, x, y, s }: { src: number; x: number; y: number; s: number }) => <Image source={src} contentFit="fill" style={{ position: 'absolute', left: x, top: y, width: s, height: s }} />;

// a corner of the board with a game under way: four cells across
const U = SIDE / 4;
const CARO: [number, number, 0 | 1][] = [[0, 3, 1], [1, 2, 1], [2, 1, 1], [3, 0, 1], [0, 1, 0], [1, 1, 0], [2, 2, 0], [3, 3, 0]];
export const CaroArt = () => (
  <View style={box}>
    <Image source={BOARD} contentFit="fill" style={{ position: 'absolute', width: (132 / 8) * U, height: (132 / 8) * U, left: -(6 / 8 + 2) * U, top: -(6 / 8 + 7) * U }} />
    {CARO.map(([x, y, f]) => (
      <Pic key={`${x}.${y}`} src={FACES[f]} x={x * U + 1} y={y * U + 1} s={U - 2} />
    ))}
  </View>
);
// the lower right of the frame, three holes across
const V = (SIDE - 6) / 3 / 16; // one of the frame's own pixels
const FOUR: [number, number, 0 | 1][] = [[0, 2, 0], [1, 2, 1], [2, 2, 0], [1, 1, 0], [2, 1, 1], [2, 0, 0]];
export const FourArt = () => (
  <View style={[box, { backgroundColor: '#241640' }]}>
    {FOUR.map(([x, y, f]) => (
      <Pic key={`${x}.${y}`} src={FACES[f]} x={(x * 16 + 1) * V} y={(y * 16 + 1) * V} s={14 * V} />
    ))}
    <Image source={require('../../../assets/games/four.webp')} contentFit="fill" style={{ position: 'absolute', width: 124 * V, height: 108 * V, left: -(6 + 4 * 16) * V, top: -(6 + 3 * 16) * V }} />
  </View>
);
const S = (SIDE - 6) / 2;
export const PairsArt = () => (
  <View style={[box, { borderRadius: 6 }]}>
    <Pic src={require('../../../assets/games/p00.webp')} x={0} y={0} s={S} />
    <Pic src={require('../../../assets/games/back.webp')} x={S + 6} y={0} s={S} />
    <Pic src={require('../../../assets/games/back.webp')} x={0} y={S + 6} s={S} />
    <Pic src={require('../../../assets/games/p00.webp')} x={S + 6} y={S + 6} s={S} />
  </View>
);
export const GuessArt = () => (
  <View style={box}>
    <Image source={require('../../../assets/games/p04.webp')} contentFit="fill" style={StyleSheet.absoluteFill} />
  </View>
);
