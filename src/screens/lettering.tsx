// Each player writes in a hand of its own (28/12, Kat: "every player a lettering that suits it"; the game room: neon light
// around the letters). The faces are open fonts (SIL OFL 1.1, licences in assets/fonts), Latin and Vietnamese only, under
// our own names. The fireplace keeps its own letters: its lamps already burn around the words. Classic and Minimal write in
// the app's own face.
import React, { createContext, useContext, useEffect } from 'react';
import { StyleSheet, View, type ColorValue, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Keyframe, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Text } from '../components/T';
import { PIXEL_FONT, useFontsReady } from '../theme/fonts';

export const MAX_FONT = 1.15; // the boxes have a fixed place: letters may follow the phone's font size only this far
export const INK = '#FFF6E2';

export type FaceId = 'chest' | 'cart' | 'disco' | 'boat' | 'balloon' | 'race' | 'arcade';
export type Part = 'title' | 'artist' | 'line' | 'time';
// drop: a hard shadow | glow: a soft light behind | neon: a glass tube that is lit | split: two colours that lag behind |
// stack: two layers under it | party: every word its own colour
type Ink = { color: string; fx?: 'drop' | 'glow' | 'neon' | 'split' | 'stack' | 'party'; a?: string; b?: string };
type Look = {
  font: string;
  k: number; // its size next to the pixel face's, so that all look equally large
  tall?: number; // more room between the lines, for a face with long tails
  gap?: number; // between the letters
  ink: Partial<Record<Part, Ink>>;
  box?: ViewStyle; // around the line being sung
  deco?: 'planks' | 'cloud';
  enter?: React.ComponentProps<typeof Animated.View>['entering'];
  // the page with all the words: null is the paper book
  page?: { frame: string; hi: string; lo: string; page: string; edge: string; ink: string; glow: string } | null;
  words: number; // the face's size in the full lyrics
};

// The line before leaves first, then the next one comes: both at once lay over each other, unreadable for a moment at every
// line, worst on the balloon's white clouds (28/12)
export const AFTER = 110;
// a tube that is switched on stutters
const STUTTER = new Keyframe({ 0: { opacity: 0 }, 12: { opacity: 1 }, 24: { opacity: 0.25 }, 38: { opacity: 0.95 }, 52: { opacity: 0.45 }, 66: { opacity: 1 }, 100: { opacity: 1 } }).duration(380).delay(AFTER);
const RUSH = new Keyframe({ 0: { opacity: 0, transform: [{ translateX: 70 }] }, 60: { opacity: 1, transform: [{ translateX: -5 }] }, 100: { opacity: 1, transform: [{ translateX: 0 }] } }).duration(260).delay(AFTER);
const POP = new Keyframe({ 0: { opacity: 0, transform: [{ scale: 0.8 }] }, 60: { opacity: 1, transform: [{ scale: 1.06 }] }, 100: { opacity: 1, transform: [{ scale: 1 }] } }).duration(260).delay(AFTER);
const FLOAT = new Keyframe({ 0: { opacity: 0, transform: [{ translateY: 12 }] }, 100: { opacity: 1, transform: [{ translateY: 0 }] } }).duration(300).delay(AFTER);

const PINK = '#FF2FB4';
const CYAN = '#18C4FF';
const PARTY = ['#FFE066', '#FF9AD6', '#8FE6FF', '#B8FF8F'];
export const LOOKS: Record<FaceId, Look> = {
  // letters on an item's label, with a shimmer of magic
  chest: { font: PIXEL_FONT, k: 1, ink: { title: { color: '#8FF7F0', fx: 'glow', a: '#7A4CFF' }, artist: { color: '#C7B8FF', a: '#241A4A' } }, words: 1.3 },
  // painted on the planks of a sign
  cart: {
    font: 'KatWood', k: 0.68,
    ink: { title: { color: '#FFEBC2', a: '#2B170A' }, artist: { color: '#FFD08A', a: '#2B170A' }, line: { color: '#FFEBC2', a: '#2B170A' }, time: { color: INK, a: '#1C1420' } },
    box: { backgroundColor: '#7A4E2C', borderWidth: 3, borderColor: '#3A200F', borderTopColor: '#C08A54', borderLeftColor: '#C08A54', overflow: 'hidden' },
    deco: 'planks', words: 0.84,
  },
  // the seventies, and every word lit by another lamp
  disco: {
    font: 'KatDisco', k: 0.82,
    ink: { title: { color: '#FFF3C4', fx: 'stack', a: '#FF3D9A', b: '#5A1478' }, artist: { color: '#8FE6FF', a: '#143A5A' }, line: { color: INK, fx: 'party', a: '#3A0F4E' }, time: { color: INK, a: '#1C1420' } },
    box: { backgroundColor: 'rgba(40,12,62,0.8)', borderColor: '#FFD54A' },
    enter: POP, words: 1,
  },
  // a brush, in the light of the lantern
  boat: {
    font: 'KatBoat', k: 0.76, tall: 1.16,
    ink: { title: { color: '#FFF3D6', a: '#2B170A' }, artist: { color: '#FFDFA6', a: '#2B170A' }, line: { color: '#FFF1CF', fx: 'glow', a: '#FF9A3D' }, time: { color: INK, a: '#1C1420' } },
    box: { backgroundColor: 'rgba(24,22,58,0.7)', borderColor: 'rgba(255,190,110,0.55)' },
    enter: FLOAT, words: 0.9,
  },
  // round letters on a cloud
  balloon: {
    font: 'KatCloud', k: 0.82,
    ink: { title: { color: '#FFFFFF', a: '#4A2A12' }, artist: { color: '#FFE3AE', a: '#4A2A12' }, line: { color: '#35528A', a: 'rgba(53,82,138,0)' }, time: { color: INK, a: '#1C1420' } },
    box: { backgroundColor: '#FFFFFF', borderWidth: 0, paddingVertical: 5, paddingHorizontal: 16 },
    deco: 'cloud', enter: FLOAT, words: 1,
  },
  // leaning into the bend, two colours of light trailing behind
  race: {
    font: 'KatRace', k: 0.76,
    ink: { title: { color: '#FFFFFF', fx: 'split', a: CYAN, b: PINK }, artist: { color: '#8FE6FF', a: '#143A5A' }, line: { color: '#FFFFFF', fx: 'split', a: CYAN, b: PINK }, time: { color: '#FFFFFF', a: '#1C1420' } },
    box: { backgroundColor: 'rgba(16,6,30,0.8)', borderWidth: 0, borderLeftWidth: 5, borderRightWidth: 5, borderLeftColor: CYAN, borderRightColor: PINK, paddingHorizontal: 14, paddingVertical: 5 },
    enter: RUSH,
    page: { frame: '#2B1450', hi: '#5CE0FF', lo: '#FF2FB4', page: '#140A24', edge: '#3E2170', ink: '#FFFFFF', glow: PINK },
    words: 0.9,
  },
  // neon tubes
  arcade: {
    font: 'KatNeon', k: 0.88, gap: 0.3,
    ink: { title: { color: '#FFE9F8', fx: 'neon', a: PINK }, artist: { color: '#DDFBFF', fx: 'neon', a: CYAN }, line: { color: '#FBF3FF', fx: 'neon', a: '#B04DFF' }, time: { color: '#DDFBFF', fx: 'neon', a: CYAN } },
    box: { backgroundColor: 'rgba(14,6,28,0.8)', borderWidth: 2.5, borderRadius: 12, borderColor: '#E3C2FF', paddingHorizontal: 16, paddingVertical: 6, boxShadow: '0 0 5px #C98BFF, 0 0 18px #9A3DFF, inset 0 0 12px rgba(154,61,255,0.55)' },
    enter: STUTTER,
    page: { frame: '#1B0D33', hi: '#FF9ADC', lo: '#FF9ADC', page: '#0E0620', edge: '#FF5FCB', ink: '#FFEAF9', glow: PINK },
    words: 1.04,
  },
};
// the title's box in the game room: a tube around it
export const TUBE: ViewStyle = { borderWidth: 2.5, borderRadius: 12, borderColor: '#FFC4EA', backgroundColor: 'rgba(14,6,28,0.8)', outlineWidth: 0, boxShadow: '0 0 5px #FF8AD8, 0 0 20px #FF2FB4, inset 0 0 12px rgba(255,47,180,0.5)' };

const FaceCtx = createContext<{ id: FaceId; lit: boolean }>({ id: 'chest', lit: true });
// lit: the light is on (it goes down while the song is paused)
export function Lettering({ face, lit = true, children }: { face: FaceId; lit?: boolean; children: React.ReactNode }) {
  const v = React.useMemo(() => ({ id: face, lit }), [face, lit]);
  return <FaceCtx.Provider value={v}>{children}</FaceCtx.Provider>;
}
export const useLook = () => LOOKS[useContext(FaceCtx).id];

// the face for LyricsView; undefined until the fonts are there
export function useWords(font: string, k: number, glow?: string) {
  const ready = useFontsReady();
  return React.useMemo(() => (ready ? { family: font, k, glow } : undefined), [ready, font, k, glow]);
}
// Vinyl, Frame: plain text in a face of its own
export const OWN = { vinyl: { font: 'KatVinyl', words: 0.94 }, frame: { font: 'KatFrame', words: 0.98 } } as const;
const PLAIN = Object.fromEntries(Object.entries(OWN).map(([k, v]) => [k, { fontFamily: v.font, fontWeight: 'normal' as const }])) as Record<keyof typeof OWN, TextStyle>;
export function useOwnFace(of: keyof typeof OWN): TextStyle | null {
  return useFontsReady() ? PLAIN[of] : null;
}

const HALO = 20; // room for the light around the letters
type Props = Omit<React.ComponentProps<typeof Text>, 'style'> & { size: number; color?: string; shadow?: string; as?: Part; style?: TextStyle };
// Letters in the player's own face. `as` picks its colours; without it: `color`, with a hard shadow. The faces have no
// Chinese, Japanese or Korean: Android writes those with its own
export function Px({ size, color = INK, shadow = '#1C1420', as, style, children, ...rest }: Props) {
  const ready = useFontsReady();
  const { id, lit } = useContext(FaceCtx);
  const L = LOOKS[id];
  const ink: Ink = (as && L.ink[as]) || { color, a: shadow };
  const high = Math.round(size * 1.06 * (L.tall ?? 1));
  const own: TextStyle = ready ? { fontFamily: L.font, fontSize: size * L.k, lineHeight: high, letterSpacing: L.gap } : { fontSize: size * 0.76, lineHeight: high, fontWeight: '800' };
  const fx = ink.fx ?? 'drop';
  const d = size / 13;
  if (fx === 'neon' || fx === 'split' || fx === 'stack' || fx === 'glow') {
    const align = style?.textAlign;
    const text = (st: TextStyle, main?: boolean) => (
      <Text maxFontSizeMultiplier={MAX_FONT} {...rest} {...(main ? null : { accessible: false, importantForAccessibility: 'no' as const, 'aria-hidden': true })} style={[own, { padding: HALO, textAlign: align }, main ? null : lay.under, st]}>
        {children}
      </Text>
    );
    // drawn once and kept as a picture by the graphics card (Android): the scene behind it moves, these letters do not
    return (
      <View style={[{ maxWidth: '100%' }, style]}>
        <View renderToHardwareTextureAndroid style={lay.halo}>
          {fx === 'neon' ? (
            <Light on={lit}>
              {text({ color: ink.a, opacity: 0.9, ...light(ink.a, 18) })}
              {text({ color: ink.a, ...light(ink.a, 8) })}
            </Light>
          ) : fx === 'glow' ? null : (
            <>
              {text({ color: ink.b, transform: fx === 'split' ? [{ translateX: d * 0.8 }, { translateY: d * 0.4 }] : [{ translateX: d * 2 }, { translateY: d * 2 }] })}
              {text({ color: ink.a, transform: fx === 'split' ? [{ translateX: -d * 0.8 }, { translateY: -d * 0.2 }] : [{ translateX: d }, { translateY: d }] })}
            </>
          )}
          {text({ color: ink.color, ...(fx === 'neon' ? light(ink.a, 2) : fx === 'glow' ? light(ink.a, size * 0.42) : null) }, true)}
        </View>
      </View>
    );
  }
  return (
    <Text maxFontSizeMultiplier={MAX_FONT} {...rest} style={[own, id === 'chest' ? null : lay.room, { color: ink.color, textShadowColor: ink.a, textShadowOffset: { width: d, height: d }, textShadowRadius: 0.1 }, style]}>
      {fx === 'party' && typeof children === 'string' ? children.split(/(\s+)/).map((w, i) => (i % 2 ? w : <Text key={i} style={{ color: PARTY[(i / 2) % PARTY.length], fontFamily: own.fontFamily, fontWeight: own.fontWeight }}>{w}</Text>)) : children}
    </Text>
  );
}
const light = (c: ColorValue | undefined, r: number): TextStyle => ({ textShadowColor: c, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: r });
function Light({ on, children }: { on: boolean; children: React.ReactNode }) {
  const v = useSharedValue(on ? 1 : 0.3);
  useEffect(() => {
    v.value = withTiming(on ? 1 : 0.3, { duration: 500 });
  }, [on, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st]}>
      {children}
    </Animated.View>
  );
}
const lay = StyleSheet.create({
  room: { paddingVertical: 4, marginVertical: -4, paddingHorizontal: 2 }, // high accents and slanted letters reach out of the line: Android would cut them off
  halo: { margin: -HALO },
  under: { position: 'absolute', left: 0, right: 0, top: 0 },
});
