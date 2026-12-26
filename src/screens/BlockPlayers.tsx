// Three block-world players (26/12), all with our own pictures (rendered by our block renderer, assets/players):
//   cart   a mine cart runs along a rail through a meadow; the ground is cut open below and the buttons lie in the rock.
//          The day passes with the song: morning when it starts, sunset, night at its end. Tap the cart: it hops
//   disco  a music hall: the cover turns on a big record, the two of them dance, the floor lights up on the beat
//   chest  an open chest: the next songs are items (tap one to play it), the volume is ten hearts, the time an XP bar
// Everything that moves is an ordinary picture moved on the UI thread; nothing here is redrawn by a full-screen shader.
// All of it stands still while the song is paused, so a paused player costs nothing.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StatusBar, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SmartImage } from '../components/Cover';
import { bevel, Float, useLoop } from '../components/deck/blocks';
import { hapticSnap, hapticTick } from '../components/haptics';
import { LyricsView } from '../components/LyricsView';
import { PlainSprite } from '../components/MotionSprite';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { QueueSheet } from '../components/QueueSheet';
import { useScreenSize } from '../components/ScreenSize';
import { useSleepTimerSheet } from '../components/sleepTimerSheet';
import { useSoundSheet } from '../components/SoundSheet';
import { Text } from '../components/T';
import { useSongMenu } from '../components/useSongMenu';
import { useLove } from '../data/love';
import { useT } from '../i18n';
import { useLyrics } from '../music/lyrics';
import { audio, musicSupported } from '../music/lazy';
import { useFullClock } from '../player/fullClock';
import { getLiveRate, useFxMode, useFxSpeed, useReverb } from '../player/fxEngine';
import { playClock, usePlayerPick, useProgress } from '../player/PlayerProvider';
import { blocksPicture } from '../theme/effects/blocks';
import { PIXEL_FONT, useFontsReady } from '../theme/fonts';
import { useTheme } from '../theme/ThemeProvider';
import { CART, DANCE, DISCO, STRIP } from './blockPlayersData';

const A = {
  disc: require('../../assets/players/disc.webp'),
  beam: require('../../assets/players/beam.webp'),
  stone: require('../../assets/art/key_skip.webp'),
  grass: require('../../assets/art/key_play.webp'),
  planks: require('../../assets/art/planks.webp'),
  cloud: require('../../assets/art/cloud.webp'),
  moon: require('../../assets/art/moon.webp'),
};
const ICON = {
  close: require('../../assets/players/i-close.webp'),
  more: require('../../assets/players/i-more.webp'),
  shuffle: require('../../assets/players/i-shuffle.webp'),
  repeat: require('../../assets/players/i-repeat.webp'),
  repeat1: require('../../assets/players/i-repeat1.webp'),
  heart: require('../../assets/players/i-heart.webp'),
  heart0: require('../../assets/players/i-heart0.webp'),
  heartO: require('../../assets/players/i-heartO.webp'),
  book: require('../../assets/players/i-book.webp'),
  chest: require('../../assets/players/i-chest.webp'),
  phones: require('../../assets/players/i-phones.webp'),
  prev: require('../../assets/players/i-prev.webp'),
  play: require('../../assets/players/i-play.webp'),
  pause: require('../../assets/players/i-pause.webp'),
  next: require('../../assets/players/i-next.webp'),
};
const INK = '#FFF6E2';
const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// ---- shared parts
// pixel lettering with a hard shadow. The face has no Chinese, Japanese or Korean: Android writes those with its own
function Px({ size, color = INK, shadow = '#1C1420', style, ...rest }: React.ComponentProps<typeof Text> & { size: number; color?: string; shadow?: string }) {
  const ready = useFontsReady();
  const own: TextStyle = ready ? { fontFamily: PIXEL_FONT, fontSize: size, lineHeight: Math.round(size * 1.06) } : { fontSize: size * 0.76, lineHeight: Math.round(size * 1.06), fontWeight: '800' };
  return <Text {...rest} style={[own, { color, textShadowColor: shadow, textShadowOffset: { width: size / 13, height: size / 13 }, textShadowRadius: 0.1 }, style]} />;
}

// a block with a drawing on it: sinks when pressed, the drawing hops
function Key({ icon, size, label, onPress, on, dim, face = 'stone' }: { icon: number; size: number; label: string; onPress: () => void; on?: boolean; dim?: boolean; face?: 'stone' | 'grass' | 'dark' }) {
  const [down, setDown] = useState(false);
  const hop = useSharedValue(0);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value }] }));
  return (
    <Pressable
      hitSlop={6}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onPress={() => {
        hapticTick();
        hop.value = withSequence(withTiming(-size * 0.14, { duration: 90, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 9, stiffness: 420 }));
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on == null ? undefined : { selected: on }}
    >
      <View style={[{ width: size, height: size, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#3B3440' }, bevel(down, 'rgba(255,255,255,0.42)', 'rgba(0,0,0,0.55)'), { borderWidth: Math.max(2, Math.round(size / 17)) }, down ? { transform: [{ translateY: 3 }] } : null]}>
        {face === 'dark' ? null : <Image source={face === 'grass' ? A.grass : A.stone} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />}
        {face === 'stone' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(24,16,30,0.34)' }]} /> : null}
        {on ? <View style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: '#FFE066', backgroundColor: 'rgba(255,224,102,0.14)' }]} /> : null}
        <Animated.Image source={icon} fadeDuration={0} style={[{ width: size * 0.6, height: size * 0.6, opacity: dim ? 0.5 : 1 }, st]} />
      </View>
    </Pressable>
  );
}

// everything the three have in common
function useBlockPlayer() {
  const t = useT();
  const stage = usePlayerTransition();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useScreenSize();
  const reduced = useReducedMotion();
  const songMenu = useSongMenu();
  const sleep = useSleepTimerSheet();
  const pickFx = useSoundSheet();
  const fxMode = useFxMode();
  const fxSpeed = useFxSpeed();
  const reverb = useReverb();
  const love = !!useLove();
  const p = usePlayerPick('track', 'isPlaying', 'duration', 'togglePlay', 'next', 'prev', 'seekTo', 'shuffle', 'repeat', 'toggleShuffle', 'cycleRepeat', 'liked', 'toggleLike');
  const idle = p.track.id === 'none';
  const lyr = useLyrics(p.track, stage.active, p.duration);
  const [book, setBook] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const live = stage.active && !stage.moving && !reduced;
  // the pictures move while the song plays, and a moment longer so they can slow down
  const [roll, setRoll] = useState(p.isPlaying);
  useEffect(() => {
    if (p.isPlaying) {
      setRoll(true);
      return;
    }
    const id = setTimeout(() => setRoll(false), 1000);
    return () => clearTimeout(id);
  }, [p.isPlaying]);
  const speed = useSharedValue(p.isPlaying ? 1 : 0);
  useEffect(() => {
    speed.value = withTiming(p.isPlaying ? 1 : 0, { duration: 900, easing: Easing.out(Easing.quad) });
  }, [p.isPlaying, speed]);
  const full = useFullClock(live && roll);
  // the player's own time, in ms: runs with `speed`
  const clock = useSharedValue(0);
  useAnimatedReaction(
    () => full.value,
    (now, was) => {
      const dt = was == null ? 0 : now - was;
      if (dt > 0 && dt < 200) clock.value += dt * speed.value;
    }
  );
  useEffect(() => {
    if (!stage.active) setBook(false);
  }, [stage.active]);
  const k: Common = {
    t, W, H, insets, active: stage.active, love, idle, clock, live, ...p,
    title: idle ? t('np.idleTitle') : p.track.title,
    artist: idle ? t('np.idleArtist') : p.track.artist,
    isLiked: p.liked.has(p.track.id),
    fxOn: fxMode !== 'off' || fxSpeed !== 1 || reverb.on,
    lyr, book, setBook, queueOpen, setQueueOpen, pickFx,
    menu: () => {
      if (!idle) songMenu(p.track, [sleep.menuEntry()]);
    },
  };
  return k;
}
type Picked = ReturnType<typeof usePlayerPick<'track' | 'isPlaying' | 'duration' | 'togglePlay' | 'next' | 'prev' | 'seekTo' | 'shuffle' | 'repeat' | 'toggleShuffle' | 'cycleRepeat' | 'liked' | 'toggleLike'>>;
type Common = Picked & {
  t: ReturnType<typeof useT>; W: number; H: number; insets: { top: number; bottom: number }; active: boolean; love: boolean; idle: boolean;
  clock: SharedValue<number>; live: boolean; title: string; artist: string; isLiked: boolean; fxOn: boolean;
  lyr: ReturnType<typeof useLyrics>; book: boolean; setBook: (v: boolean) => void; queueOpen: boolean; setQueueOpen: (v: boolean) => void;
  pickFx: () => void; menu: () => void;
};

// the line being sung
function useSung(k: Common) {
  const lines = k.lyr.status === 'done' && k.lyr.lyrics?.synced ? k.lyr.lyrics.lines : null;
  const [line, setLine] = useState('');
  useEffect(() => {
    if (!lines || !k.active) {
      setLine('');
      return;
    }
    const tick = () => {
      const at = playClock.at ? playClock.t + (playClock.playing ? ((Date.now() - playClock.at) / 1000) * getLiveRate() : 0) : 0;
      let i = -1;
      for (let j = 0; j < lines.length; j++) {
        const lt = lines[j].t;
        if (lt != null && lt <= at + 0.15) i = j;
        else if (lt != null) break;
      }
      setLine(i >= 0 ? (lines[i].text ?? '').trim() : '');
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [lines, k.active]);
  return line;
}
function Sung({ k, style, size = 22 }: { k: Common; style: ViewStyle; size?: number }) {
  const line = useSung(k);
  if (!line) return null;
  return (
    <Pressable onPress={() => k.setBook(true)} accessibilityLabel={k.t('player.openLyrics')} style={[{ alignItems: 'center' }, style]}>
      <Animated.View key={line} entering={FadeInUp.duration(220)} exiting={FadeOut.duration(140)} style={styles.sung}>
        <Px size={size} numberOfLines={2} style={{ textAlign: 'center' }}>{line}</Px>
      </Animated.View>
    </Pressable>
  );
}

// the time: a bar of little cells that fills up. Drag it anywhere
const TimeBar = React.memo(function TimeBar({ width, duration, onSeek, fill, dark, mid }: { width: number; duration: number; onSeek: (s: number) => void; fill: string; dark: string; mid?: string }) {
  const at = useProgress();
  const [held, setHeld] = useState(-1);
  const v = useSharedValue(0);
  const share = duration > 0 ? Math.min(1, Math.max(0, at / duration)) : 0;
  const from = useRef(share);
  useEffect(() => {
    if (held >= 0) return;
    // half a second passes smoothly, a jump goes there at once
    v.value = Math.abs(share - from.current) < 0.02 && share > from.current ? withTiming(share, { duration: 480, easing: Easing.linear }) : share;
    from.current = share;
  }, [share, held, v]);
  const drop = (x: number) => {
    onSeek(x * duration);
    from.current = x;
    setTimeout(() => setHeld(-1), 450); // the player's clock needs a moment, or the bar flicks back
  };
  const to = (x: number) => {
    'worklet';
    return Math.min(1, Math.max(0, x / width));
  };
  const pan = usePanGesture({
    minDistance: 0,
    enabled: duration > 0,
    hitSlop: { vertical: 14 },
    onActivate: (e) => {
      'worklet';
      v.value = to(e.x);
      scheduleOnRN(setHeld, v.value);
    },
    onUpdate: (e) => {
      'worklet';
      v.value = to(e.x);
      scheduleOnRN(setHeld, v.value);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(drop, v.value);
    },
  });
  const inner = width - 6;
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: (v.value - 1) * inner }] }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * inner - 8 }] }));
  const now = held >= 0 ? held * duration : at;
  return (
    <View style={{ width }}>
      <GestureDetector gesture={pan}>
        <View collapsable={false} style={{ height: 26, justifyContent: 'center' }}>
          <View style={{ height: 16, borderWidth: 3, borderColor: '#150E18', backgroundColor: dark, overflow: 'hidden' }}>
            <Animated.View style={[{ width: inner, height: 10, backgroundColor: fill }, bar]}>
              <View style={{ height: 3, backgroundColor: 'rgba(255,255,255,0.45)' }} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(0,0,0,0.25)' }} />
            </Animated.View>
            {Array.from({ length: 17 }, (_, i) => (
              <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: ((i + 1) * inner) / 18, width: 2, backgroundColor: 'rgba(21,14,24,0.55)' }} />
            ))}
          </View>
          <Animated.View pointerEvents="none" style={[styles.knob, knob]} />
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Px size={20}>{fmt(duration ? Math.min(now, duration) : now)}</Px>
        {mid ? <Px size={26} color="#9CFF5A" shadow="#143A08" style={{ marginTop: -28 }}>{mid}</Px> : null}
        <Px size={20}>{fmt(duration)}</Px>
      </View>
    </View>
  );
});

function Head({ k, onClose }: { k: Common; onClose: () => void }) {
  return (
    <CloseZone>
      <View collapsable={false} style={[styles.head, { top: k.insets.top + 6 }]}>
        <Key icon={ICON.close} size={42} label={k.t('common.close')} onPress={onClose} />
        <Key icon={ICON.more} size={42} label={k.t('halo.more')} onPress={k.menu} />
      </View>
    </CloseZone>
  );
}
function Buttons({ k, s }: { k: Common; s: number }) {
  const { t } = k;
  return (
    <View style={styles.row}>
      <Key icon={ICON.shuffle} size={s * 0.8} label="Shuffle" onPress={k.toggleShuffle} on={k.shuffle} dim={!k.shuffle} />
      <Key icon={ICON.prev} size={s} label={t('halo.prev')} onPress={k.prev} />
      <Key icon={k.isPlaying ? ICON.pause : ICON.play} size={s * 1.32} face="grass" label={t(k.isPlaying ? 'halo.pause' : 'halo.play')} onPress={k.togglePlay} />
      <Key icon={ICON.next} size={s} label={t('halo.next')} onPress={k.next} />
      <Key icon={k.repeat === 'one' ? ICON.repeat1 : ICON.repeat} size={s * 0.8} label={k.repeat === 'one' ? 'Repeat one' : 'Repeat'} onPress={k.cycleRepeat} on={k.repeat !== 'off'} dim={k.repeat === 'off'} />
    </View>
  );
}
function Extras({ k, s }: { k: Common; s: number }) {
  const { t } = k;
  return (
    <View style={[styles.row, { justifyContent: 'space-around' }]}>
      <Key icon={ICON.book} size={s} label={t('player.openLyrics')} onPress={() => k.setBook(true)} />
      <Key icon={k.isLiked ? ICON.heart : ICON.heartO} size={s} label="Like" onPress={() => !k.idle && k.toggleLike(k.track.id)} on={k.isLiked} />
      <Key icon={ICON.phones} size={s} label={t('fx.title')} onPress={k.pickFx} on={k.fxOn} />
      <Key icon={ICON.chest} size={s} label={t('queue.title')} onPress={() => k.setQueueOpen(true)} />
    </View>
  );
}

// the words of the song on the pages of an open book, over the player
function Book({ k, top, bottom }: { k: Common; top: number; bottom: number }) {
  const lyrics = useMemo(() => <LyricsView status={k.lyr.status} lyrics={k.lyr.lyrics} onSeek={k.seekTo} scale={0.8} ink="#3A2416" fadeStops={[0.08, 0.88]} />, [k.lyr.status, k.lyr.lyrics, k.seekTo]);
  if (!k.book) return null;
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOut.duration(160)} style={{ position: 'absolute', left: 14, right: 14, top, bottom }}>
      <View style={[{ flex: 1, backgroundColor: '#7A4A28', padding: 8 }, bevel(false, '#B07A48', '#3A200F')]}>
        <View style={{ flex: 1, backgroundColor: '#F6E7C4', borderWidth: 3, borderColor: '#D8BF8C', paddingHorizontal: 16, paddingTop: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 6, borderBottomWidth: 3, borderBottomColor: '#D8BF8C' }}>
            <Px size={24} color="#5A3418" shadow="#F6E7C4" numberOfLines={1} style={{ flex: 1 }}>{k.title}</Px>
            <Key icon={ICON.close} size={38} label={k.t('player.coverBack')} onPress={() => k.setBook(false)} />
          </View>
          <View style={{ flex: 1 }}>{lyrics}</View>
        </View>
      </View>
    </Animated.View>
  );
}

function CoverBox({ k, size, style }: { k: Common; size: number; style?: ViewStyle }) {
  return (
    <View style={[{ width: size, height: size, backgroundColor: '#2A2030', overflow: 'hidden' }, style]}>
      {k.track.thumb ? <SmartImage url={k.track.thumb} size={Math.round(size * 3)} style={StyleSheet.absoluteFill} /> : <Image source={ICON.phones} style={{ width: size * 0.5, height: size * 0.5, margin: size * 0.25 }} />}
    </View>
  );
}

// ================================================================ the mine cart
const STARS = Array.from({ length: 34 }, (_, i) => [((i * 197) % 389) / 389, ((i * 83) % 211) / 211, i % 5 === 0 ? 4 : i % 2 ? 2 : 3]);
const ramp = (x: number, a: number, b: number) => {
  'worklet';
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
// how dark, and how red, the sky is at a point of the song
const nightAt = (s: number) => {
  'worklet';
  return Math.max(1 - ramp(s, 0, 0.07), ramp(s, 0.68, 0.86));
};
const duskAt = (s: number) => {
  'worklet';
  return Math.max(ramp(s, 0, 0.05) * (1 - ramp(s, 0.07, 0.18)), ramp(s, 0.55, 0.7) * (1 - ramp(s, 0.78, 0.9)));
};

export function CartNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const share = useShare(k);

  // the picture's scale: 36 blocks of STRIP.w pixels; wide enough for the width, tall enough to reach the bottom
  const u = Math.max(W / 1170, H / 2574);
  const railY = Math.round(H * 0.585);
  const top = railY - STRIP.rail * u;
  const sw = STRIP.w * u;
  const fw = STRIP.farW * u;
  const farTop = railY - (STRIP.farH * u * 1.02) - 60 * u;
  // px per second: near things rush by, the mountains creep
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: -(((clock.value / 1000) * 330 * u) % sw) }] }));
  const far = useAnimatedStyle(() => ({ transform: [{ translateX: -(((clock.value / 1000) * 34 * u) % fw) }] }));
  const cloudA = useAnimatedStyle(() => ({ transform: [{ translateX: W - (((clock.value / 1000) * 11 + 40) % (W + 190)) }] }));
  const cloudB = useAnimatedStyle(() => ({ transform: [{ translateX: W - (((clock.value / 1000) * 7 + W * 0.7) % (W + 130)) }] }));
  const night = useAnimatedStyle(() => ({ opacity: nightAt(share.value) }));
  const day = useAnimatedStyle(() => ({ opacity: 1 - 0.75 * nightAt(share.value) }));
  const dusk = useAnimatedStyle(() => ({ opacity: duskAt(share.value) }));
  const duskOver = useAnimatedStyle(() => ({ opacity: 0.2 * duskAt(share.value) }));
  // sun and moon go over in an arc
  const arc = (a: number, b: number) => () => {
    'worklet';
    const v = (share.value - a) / (b - a);
    const s = Math.min(1.1, Math.max(-0.1, v));
    return { transform: [{ translateX: s * (W + 60) - 60 }, { translateY: insets.top + 24 + (2 * s - 1) * (2 * s - 1) * H * 0.3 }] };
  };
  const sun = useAnimatedStyle(arc(0, 0.76));
  const moon = useAnimatedStyle(arc(0.7, 1.35));

  // the cart: a knock at every rail joint, a hop when tapped
  const hop = useSharedValue(0);
  const cs = CART.w * u;
  const cart = useAnimatedStyle(() => {
    const t = clock.value / 1000;
    const joint = Math.pow(Math.abs(Math.sin(t * 5.2)), 14);
    return { transform: [{ translateY: -joint * 2.2 - hop.value }, { rotate: `${Math.sin(t * 2.6) * 0.7 - hop.value * 0.1}deg` }] };
  });
  const jump = () => {
    hapticSnap();
    hop.value = withSequence(withTiming(52, { duration: 240, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 230, easing: Easing.in(Easing.quad) }), withTiming(7, { duration: 80 }), withTiming(0, { duration: 90 }));
  };
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(clock.value / 1100) * 1.3}deg` }] }));
  const v = k.love ? CART.love : CART.solo;

  // cover and name hang from the top, over the trees; the buttons lie in the rock
  const headY = insets.top + 6;
  const roomTop = headY + 14;
  const cartTop = top + (STRIP.cart - CART.h / 2) * u;
  const S = Math.round(Math.min(W * 0.46, cartTop - roomTop - 78 - 56));
  const under = railY + 34 * (H / 858);
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(56, (low - under - 64) / 2.7);

  return (
    <View style={{ flex: 1, backgroundColor: '#1D1A2A', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <LinearGradient colors={['#5AA6F0', '#A9D6FA', '#DCEFFB']} style={[StyleSheet.absoluteFill, { bottom: H - railY }]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: H - railY }, dusk]}>
        <LinearGradient colors={['#4A3E86', '#E0708A', '#FFB46A']} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: H - railY }, night]}>
        <LinearGradient colors={['#0B1030', '#1A2152', '#33356E']} style={StyleSheet.absoluteFill} />
        {STARS.map(([x, y, z], i) => <View key={i} style={{ position: 'absolute', left: x * W, top: y * H * 0.4, width: z, height: z, backgroundColor: i % 7 ? '#FFFFFF' : '#FFE9A8' }} />)}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.sun, sun]} />
      <Animated.Image source={A.moon} style={[{ position: 'absolute', left: 0, top: 0, width: 50, height: 50 }, moon]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, day]}>
        <Animated.Image source={A.cloud} style={[{ position: 'absolute', left: 0, top: insets.top + 60, width: 180, height: 60, opacity: 0.9 }, cloudA]} />
        <Animated.Image source={A.cloud} style={[{ position: 'absolute', left: 0, top: insets.top + 150, width: 120, height: 40, opacity: 0.8 }, cloudB]} />
      </Animated.View>

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: farTop, width: fw * 2, height: STRIP.farH * u }, far]}>
        <Pair a={STRIP.far} w={fw} h={STRIP.farH * u} />
        <Animated.View style={[StyleSheet.absoluteFill, night]}><Pair a={STRIP.farNight} w={fw} h={STRIP.farH * u} /></Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top, width: sw * 2, height: STRIP.h * u }, near]}>
        <Pair a={STRIP.day} w={sw} h={STRIP.h * u} />
        <Animated.View style={[StyleSheet.absoluteFill, night]}><Pair a={STRIP.night} w={sw} h={STRIP.h * u} /></Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: H - railY - 40, backgroundColor: '#FF8A4A' }, duskOver]} />
      <LinearGradient pointerEvents="none" colors={['rgba(20,12,26,0)', 'rgba(20,12,26,0.62)']} style={{ position: 'absolute', left: 0, right: 0, top: railY + 24, bottom: 0 }} />

      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>

      <Animated.View style={[{ position: 'absolute', left: W * 0.5 - cs * 0.56, top: cartTop, width: cs, height: CART.h * u, transformOrigin: 'bottom' }, cart]}>
        <Pressable onPress={jump} style={StyleSheet.absoluteFill}>
          <PlainSprite sheet={v.day} cols={CART.cols} frames={CART.frames} width={cs} height={CART.h * u} clock={clock} />
          <Animated.View style={[StyleSheet.absoluteFill, night]}>
            <PlainSprite sheet={v.night} cols={CART.cols} frames={CART.frames} width={cs} height={CART.h * u} clock={clock} />
          </Animated.View>
        </Pressable>
      </Animated.View>

      {/* the cover and the name hang on two ropes */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', transformOrigin: 'top' }, swing]}>
        <View style={{ height: roomTop, width: S * 0.6, borderLeftWidth: 4, borderRightWidth: 4, borderColor: '#6B4526' }} />
        <View style={[{ padding: 5, backgroundColor: '#8A5A34' }, bevel(false, '#C08A54', '#3A200F')]}>
          <CoverBox k={k} size={S} style={{ borderWidth: 3, borderColor: '#2A1A0E' }} />
        </View>
        <View style={{ height: 9, width: S * 0.6, borderLeftWidth: 4, borderRightWidth: 4, borderColor: '#6B4526' }} />
        <View style={[{ maxWidth: W - 40, minWidth: S + 18, overflow: 'hidden', backgroundColor: '#7A4E2C' }, bevel(false, '#C08A54', '#3A200F')]}>
          <Image source={A.planks} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.8 }]} />
          <View style={{ paddingHorizontal: 14, paddingVertical: 4, alignItems: 'center' }}>
            <Px size={27} numberOfLines={1}>{k.title}</Px>
            <Px size={19} color="#FFDFA6" numberOfLines={1}>{k.artist}</Px>
          </View>
        </View>
      </Animated.View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 20, right: 20, bottom: H - cartTop + 4 }} />}

      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: under, height: low - under, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FFC94A" dark="#3A2C22" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - under + 8} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
  );
}
// one picture after itself: it repeats without a seam
function Pair({ a, w, h }: { a: number; w: number; h: number }) {
  return (
    <>
      <Image source={a} fadeDuration={0} style={{ position: 'absolute', left: 0, top: 0, width: w + 0.5, height: h }} />
      <Image source={a} fadeDuration={0} style={{ position: 'absolute', left: w, top: 0, width: w + 0.5, height: h }} />
    </>
  );
}
// how far the song is, 0..1; a jump (seek, another song) is walked through quickly
function useShare(k: Common) {
  const v = useSharedValue(0);
  const last = useRef(0);
  const at = useProgress();
  const s = k.duration > 0 && !k.idle ? Math.min(1, Math.max(0, at / k.duration)) : 0.3;
  useEffect(() => {
    v.value = Math.abs(s - last.current) > 0.015 ? withTiming(s, { duration: 700 }) : s;
    last.current = s;
  }, [s, v]);
  return v;
}

// ================================================================ the dance floor
const LIGHTS = ['#FF5AB4', '#5AD8FF', '#FFD24A', '#9A7BFF'];
function Beam({ clock, x, H, color, phase, dim }: { clock: SharedValue<number>; x: number; H: number; color: string; phase: number; dim: SharedValue<number> }) {
  const st = useAnimatedStyle(() => ({ opacity: 0.55 * dim.value, transform: [{ rotate: `${Math.sin(clock.value / 1300 + phase) * 24}deg` }] }));
  return <Animated.Image source={A.beam} tintColor={color} resizeMode="stretch" style={[{ position: 'absolute', left: x - 110, top: -20, width: 220, height: H * 0.72, transformOrigin: 'top' }, st]} />;
}
const BEAT = 520; // ms
function Tiles({ clock, i, dim, box }: { clock: SharedValue<number>; i: number; dim: SharedValue<number>; box: ViewStyle }) {
  const st = useAnimatedStyle(() => {
    const b = clock.value / BEAT;
    const on = Math.floor(b) % DISCO.tiles.length === i;
    return { opacity: (on ? 0.95 - 0.35 * (b % 1) : 0) * dim.value };
  });
  return <Animated.Image source={DISCO.tiles[i]} fadeDuration={0} style={[box as object, st]} />;
}

export function DiscoNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const z = Math.max(W / DISCO.w, H / DISCO.h);
  const ox = (W - DISCO.w * z) / 2;
  const oy = (H - DISCO.h * z) / 2;
  const box: ViewStyle = { position: 'absolute', left: ox, top: oy, width: DISCO.w * z, height: DISCO.h * z };
  // the lights go down while the song is paused
  const dim = useSharedValue(k.isPlaying ? 1 : 0.12);
  useEffect(() => {
    dim.value = withTiming(k.isPlaying ? 1 : 0.12, { duration: 700 });
  }, [k.isPlaying, dim]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${(clock.value / 1000) * 40}deg` }] }));
  const pulse = useAnimatedStyle(() => {
    const b = (clock.value / BEAT) % 1;
    return { opacity: (0.35 + 0.4 * (1 - b)) * dim.value, transform: [{ scale: 1.02 + 0.07 * (1 - b) * dim.value }] };
  });
  const notes = useLoop(2800, k.isPlaying && k.live);
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(54, H * 0.062);
  const ctl = 58 + s * 1.32 + s * 0.86 + 26;
  const ctlTop = low - ctl;
  const feet = ctlTop - 8;
  const dh = H * 0.29;
  const dw = (dh * DANCE.w) / DANCE.h;
  const D = Math.round(Math.min(W * 0.56, H * 0.265));
  const discTop = insets.top + 34;
  const nameTop = discTop + D + 14;
  const boxY = oy + DISCO.jukebox[1] * z;

  return (
    <View style={{ flex: 1, backgroundColor: '#120C1C', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <Image source={DISCO.room} fadeDuration={0} style={box as object} />
      <Tiles clock={clock} i={0} dim={dim} box={box} />
      <Tiles clock={clock} i={1} dim={dim} box={box} />
      <Tiles clock={clock} i={2} dim={dim} box={box} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {LIGHTS.map((c, i) => <Beam key={c} clock={clock} x={W * (0.14 + i * 0.24)} H={H} color={c} phase={i * 1.7} dim={dim} />)}
        {k.isPlaying && k.live && ([[-52, 0, 24, '#7BE08A'], [-20, 0.45, 19, '#FFD36B'], [16, 0.25, 21, '#6BC4FF'], [44, 0.7, 25, '#FF8AC8']] as const).map(([dx, off, size, c]) => (
          <View key={dx} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: boxY + 74 }}><Float t={notes} offset={off} x={W / 2 + dx} size={size} color={c} /></View>
        ))}
      </View>
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>

      {/* the record */}
      <Pressable onPress={k.togglePlay} accessibilityLabel={k.t(k.isPlaying ? 'halo.pause' : 'halo.play')} style={{ position: 'absolute', left: (W - D) / 2, top: discTop, width: D, height: D }}>
        <Animated.View style={[{ position: 'absolute', left: -9, right: -9, top: -9, bottom: -9, borderRadius: D, borderWidth: 9, borderColor: '#FF7AC8' }, pulse]} />
        <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, spin]}>
          <Image source={A.disc} fadeDuration={0} style={[StyleSheet.absoluteFill, { width: D, height: D }]} />
          <CoverBox k={k} size={D * 0.47} style={{ borderRadius: D * 0.235 }} />
          <View style={{ position: 'absolute', width: 14, height: 14, backgroundColor: '#1C1420', borderWidth: 3, borderColor: '#FFD24A' }} />
        </Animated.View>
      </Pressable>
      <View pointerEvents="none" style={{ position: 'absolute', left: 18, right: 18, top: nameTop, alignItems: 'center' }}>
        <View style={styles.neon}>
          <Px size={29} numberOfLines={1} shadow="#7A1E5A">{k.title}</Px>
          <Px size={20} color="#8FE6FF" shadow="#143A5A" numberOfLines={1}>{k.artist}</Px>
        </View>
      </View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 22, right: 22, top: nameTop + 72 }} />}

      {/* the dancers, each on a soft shadow */}
      {(k.love ? ([['boy', 0.25], ['girl', 0.75]] as const) : ([['boy', 0.25]] as const)).map(([who, x]) => (
        <View key={who} pointerEvents="none" style={{ position: 'absolute', left: W * x - dw / 2, top: feet - dh * DANCE.feet, width: dw, height: dh }}>
          <View style={{ position: 'absolute', left: dw * 0.26, top: dh * DANCE.feet - 9, width: dw * 0.48, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.4)' }} />
          <PlainSprite sheet={DANCE[who]} cols={DANCE.cols} frames={DANCE.frames} width={dw} height={dh} clock={clock} />
        </View>
      ))}

      <LinearGradient pointerEvents="none" colors={['rgba(18,10,28,0)', 'rgba(18,10,28,0.78)']} style={{ position: 'absolute', left: 0, right: 0, top: feet - 20, bottom: 0 }} />
      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: ctlTop, height: ctl, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FF5AB4" dark="#2C1C3C" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - ctlTop + 6} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
  );
}

// ================================================================ the chest
const SLOT = { backgroundColor: '#8E8272', borderWidth: 3, borderTopColor: '#4A4034', borderLeftColor: '#4A4034', borderBottomColor: '#FFF6E2', borderRightColor: '#FFF6E2' } as const;

// ten hearts; slide along them
const Hearts = React.memo(function Hearts({ size, label }: { size: number; label: string }) {
  const [vol, setVol] = useState(() => (musicSupported ? audio().getUserVolume() : 0.6));
  const last = useRef(-1);
  const to = (x: number) => {
    const n = Math.min(20, Math.max(0, Math.round((x / (size * 10)) * 20)));
    if (n === last.current) return;
    last.current = n;
    hapticTick();
    setVol(n / 20);
    if (musicSupported) audio().setUserVolume(n / 20);
  };
  const pan = usePanGesture({
    minDistance: 0,
    hitSlop: { vertical: 10 },
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(to, e.x);
    },
    onUpdate: (e) => {
      'worklet';
      scheduleOnRN(to, e.x);
    },
  });
  const halves = Math.round(vol * 20);
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} accessible accessibilityLabel={`${label} ${Math.round(vol * 100)}%`} style={{ flexDirection: 'row', width: size * 10, height: size }}>
        {Array.from({ length: 10 }, (_, i) => (
          <View key={i} style={{ width: size, height: size }}>
            <Image source={ICON.heart0} fadeDuration={0} style={{ width: size, height: size }} />
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: halves >= i * 2 + 2 ? size : halves === i * 2 + 1 ? size / 2 : 0, overflow: 'hidden' }}>
              <Image source={ICON.heart} fadeDuration={0} style={{ width: size, height: size }} />
            </View>
          </View>
        ))}
      </View>
    </GestureDetector>
  );
});

// the next songs, one item in each slot
const Items = React.memo(function Items({ size, cols, rows, empty }: { size: number; cols: number; rows: number; empty: string }) {
  const { queue, index, jumpTo } = usePlayerPick('queue', 'index', 'jumpTo');
  const next = queue.slice(index + 1, index + 1 + cols * rows);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: size * cols }}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const q = next[i];
        return (
          <Pressable
            key={q?.qid ?? `e${i}`}
            disabled={!q}
            onPress={() => {
              hapticSnap();
              if (q) jumpTo(q.qid);
            }}
            accessibilityLabel={q ? `${q.title} — ${q.artist}` : undefined}
            style={({ pressed }) => [SLOT, { width: size, height: size }, pressed && { backgroundColor: '#C9BCA6' }]}
          >
            {q ? (
              <Animated.View entering={FadeIn.duration(200)} style={{ flex: 1, margin: 3 }}>
                {q.thumb ? <SmartImage url={q.thumb} size={160} style={StyleSheet.absoluteFill} /> : <Image source={ICON.phones} style={{ flex: 1, width: '100%' }} />}
                <Px size={17} style={{ position: 'absolute', right: 0, bottom: -3 }}>{i + 1}</Px>
              </Animated.View>
            ) : null}
          </Pressable>
        );
      })}
      {next.length === 0 ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Px size={22}>{empty}</Px></View> : null}
    </View>
  );
});

export function ChestNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { t, W, H, insets, clock } = k;
  const { theme } = useTheme();
  const { queue, index } = usePlayerPick('queue', 'index');
  const scene = blocksPicture(theme.effects, k.love);
  const PW = W - 20;
  const IN = PW - 8 - 20; // inside the edge and the padding
  const COLS = 6;
  const cell = Math.floor(IN / COLS);
  const wide = cell * COLS;
  // everything sits on the same grid: the cover 3 x 3, the two of them 3 x 2, three keys under them
  const big = cell * 3;
  const stand = cell * 2;
  const hot = Math.min(58, (W - 28) / 5.4);
  const heart = Math.min(27, (W - 40) / 13);
  const headY = insets.top + 54;
  const hotTop = H - Math.max(insets.bottom, 12) - 6 - hot;
  const xpTop = hotTop - 62;
  const heartTop = xpTop - heart - 12;
  const panelH = heartTop - 14 - headY;
  const rows = Math.max(1, Math.min(4, Math.floor((panelH - 28 - 42 - big - 74 - 26) / cell)));
  // the item in the big slot bobs, the way things lie about in a block world
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: Math.sin(clock.value / 420) * 2.5 }] }));
  const dh = stand * 1.32;
  const dw = (dh * DANCE.w) / DANCE.h;

  return (
    <View style={{ flex: 1, backgroundColor: '#1A1420', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <Image source={scene} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: W, height: H }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,9,20,0.5)' }]} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Head k={k} onClose={onClose} />

      <View style={{ position: 'absolute', left: 10, width: PW, top: headY, height: panelH, justifyContent: 'center' }}>
        <View style={[{ backgroundColor: '#CFC2AC', padding: 10, alignItems: 'center' }, bevel(false, '#FFF6E2', '#6A5C48')]}>
          <View style={{ width: wide, flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Px size={24} color="#4A3A28" shadow="#E8DDC8" style={{ flex: 1 }}>{t('chest.title')}</Px>
            <Px size={20} color="#7A6850" shadow="#E8DDC8" style={{ marginRight: 10 }}>{queue.length ? `${index + 1}/${queue.length}` : ''}</Px>
            <Key face="dark" icon={ICON.chest} size={36} label={t('queue.title')} onPress={() => k.setQueueOpen(true)} />
          </View>
          <CloseZone>
            <View collapsable={false} style={{ width: wide, height: big, flexDirection: 'row' }}>
              <View style={[SLOT, { width: big, height: big, alignItems: 'center', justifyContent: 'center' }]}>
                <Animated.View style={bob}><CoverBox k={k} size={big - 24} style={{ borderWidth: 2, borderColor: '#2A2030' }} /></Animated.View>
              </View>
              <View style={{ width: big }}>
                <View style={[SLOT, { width: big, height: stand, backgroundColor: '#1E1826', overflow: 'hidden' }]}>
                  {(k.love ? (['boy', 'girl'] as const) : (['boy'] as const)).map((who, i) => (
                    <View key={who} style={{ position: 'absolute', left: big / 2 - 3 - dw / 2 + (k.love ? (i ? 1 : -1) * big * 0.22 : 0), top: stand - 14 - dh * DANCE.feet, width: dw, height: dh }}>
                      <PlainSprite sheet={DANCE[who]} cols={DANCE.cols} frames={DANCE.frames} width={dw} height={dh} clock={clock} />
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <Key face="dark" icon={k.isLiked ? ICON.heart : ICON.heartO} size={cell} label="Like" onPress={() => !k.idle && k.toggleLike(k.track.id)} on={k.isLiked} />
                  <Key face="dark" icon={ICON.book} size={cell} label={t('player.openLyrics')} onPress={() => k.setBook(true)} />
                  <Key face="dark" icon={ICON.phones} size={cell} label={t('fx.title')} onPress={k.pickFx} on={k.fxOn} />
                </View>
              </View>
            </View>
          </CloseZone>
          {/* the name, as on an item's label */}
          <View style={[styles.label, { width: wide }]}>
            <Px size={26} color="#8FF7F0" shadow="#123C3C" numberOfLines={1}>{k.title}</Px>
            <Px size={19} color="#C7B8FF" shadow="#241A4A" numberOfLines={1}>{k.artist}</Px>
          </View>
          <Px size={20} color="#4A3A28" shadow="#E8DDC8" style={{ width: wide, marginBottom: 4 }}>{t('chest.next')}</Px>
          <Items size={cell} cols={COLS} rows={rows} empty={t('chest.empty')} />
        </View>
      </View>
      {k.book ? null : <Sung k={k} size={20} style={{ position: 'absolute', left: 66, right: 66, top: insets.top + 4 }} />}

      <View style={{ position: 'absolute', left: 20, top: heartTop }}><Hearts size={heart} label={t('chest.volume')} /></View>
      <View style={{ position: 'absolute', left: 20, top: xpTop }}>
        <TimeBar key={k.track.id} width={W - 40} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#7ED957" dark="#26321E" />
      </View>
      <View style={[styles.hotbar, { left: (W - hot * 5 - 14) / 2, top: hotTop - 4 }]}>
        <Key face="dark" icon={ICON.shuffle} size={hot} label="Shuffle" onPress={k.toggleShuffle} on={k.shuffle} dim={!k.shuffle} />
        <Key face="dark" icon={ICON.prev} size={hot} label={t('halo.prev')} onPress={k.prev} />
        <Key face="grass" icon={k.isPlaying ? ICON.pause : ICON.play} size={hot} label={t(k.isPlaying ? 'halo.pause' : 'halo.play')} onPress={k.togglePlay} />
        <Key face="dark" icon={ICON.next} size={hot} label={t('halo.next')} onPress={k.next} />
        <Key face="dark" icon={k.repeat === 'one' ? ICON.repeat1 : ICON.repeat} size={hot} label={k.repeat === 'one' ? 'Repeat one' : 'Repeat'} onPress={k.cycleRepeat} on={k.repeat !== 'off'} dim={k.repeat === 'off'} />
      </View>
      <Book k={k} top={insets.top + 54} bottom={H - heartTop + 8} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sung: { backgroundColor: 'rgba(16,10,22,0.72)', borderWidth: 2, borderColor: 'rgba(255,246,226,0.5)', paddingHorizontal: 12, paddingVertical: 3 },
  knob: { position: 'absolute', left: 0, width: 16, height: 26, backgroundColor: INK, borderWidth: 3, borderColor: '#150E18' },
  sun: { position: 'absolute', left: 0, top: 0, width: 56, height: 56, backgroundColor: '#FFF3B0', borderWidth: 6, borderColor: '#FFD95A', boxShadow: '0px 0px 40px rgba(255,226,120,0.9)' },
  neon: { maxWidth: '100%', alignItems: 'center', backgroundColor: 'rgba(24,12,36,0.74)', borderWidth: 3, borderColor: '#FF7AC8', paddingHorizontal: 16, paddingVertical: 4, boxShadow: '0px 0px 14px rgba(255,90,180,0.7)' },
  label: { backgroundColor: '#180C26', borderWidth: 3, borderColor: '#5A34B0', paddingHorizontal: 10, paddingVertical: 4, marginVertical: 8 },
  hotbar: { position: 'absolute', flexDirection: 'row', padding: 4, gap: 1.5, backgroundColor: 'rgba(14,9,20,0.7)', borderWidth: 3, borderColor: '#0E0914' },
});
