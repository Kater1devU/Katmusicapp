// The block-world players (26/12), all with our own pictures (rendered by our block renderer, assets/players):
//   cart   a mine cart runs along a rail through a meadow; the ground is cut open below and the buttons lie in the rock.
//          The day passes with the song: morning when it starts, sunset, night at its end. Tap the cart: it hops
//   disco  a music hall: the cover turns on a big record, the two of them dance, the floor lights up on the beat
//   chest  an open chest: the next songs are items (tap one to play it), the volume is ten hearts, the time an XP bar
// What moves is drawn by one GPU canvas per player (BlockScenes.tsx); the views on top stand still.
//   boat     a boat on a lake at sunset, the lake cut open below (27/12). The cover is a kite. Tap the boat: a fish jumps
//   balloon  a hot-air balloon that climbs with the song, from a valley to the moon (27/12). Tap it: the burner fires
// All of it stands still while the song is paused, so a paused player costs nothing.
import { useUserVolume } from '../player/userVolume';
import { VolumeCorner } from '../desktop/VolumeCorner';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Image, Pressable, StatusBar, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReducedMotion } from '../motion';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SmartImage } from '../components/Cover';
import { bevel } from '../components/deck/blocks';
import { hapticSnap, hapticTick } from '../components/haptics';
import { LyricsView } from '../components/LyricsView';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { QueueSheet } from '../components/QueueSheet';
import { useScreenSize } from '../components/ScreenSize';
import { useSleepTimerSheet } from '../components/sleepTimerSheet';
import { useSoundSheet } from '../components/SoundSheet';
import { useSongMenu } from '../components/useSongMenu';
import { useLove } from '../data/love';
import { useT } from '../i18n';
import { useLyrics } from '../music/lyrics';
import { audio, musicSupported } from '../music/lazy';
import { useFullClock } from '../player/fullClock';
import { getLiveRate, useFxMode, useFxSpeed, useReverb } from '../player/fxEngine';
import { playClock, usePlayerPick, useProgress } from '../player/PlayerProvider';
import { blocksPicture } from '../theme/effects/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { BALLOON, BOAT, CART, DANCE, DISCO, STRIP } from './blockPlayersData';
import { CartScene, DancersBox, DiscoScene } from './BlockScenes';
import { LakeScene, SkyScene } from './BlockTrips';
import { AFTER, INK, Lettering, MAX_FONT, Px, useLook, useWords } from './lettering';

const A = {
  disc: require('../../assets/players/disc.webp'),
  stone: require('../../assets/art/key_skip.webp'),
  grass: require('../../assets/art/key_play.webp'),
  planks: require('../../assets/art/planks.webp'),
  cloud: require('../../assets/art/cloud.webp'),
  moon: require('../../assets/art/moon.webp'),
};
export const ICON = {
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
  play2: require('../../assets/players/i-play2.webp'), // white, for the pink key
  pause: require('../../assets/players/i-pause.webp'),
  next: require('../../assets/players/i-next.webp'),
  volume: require('../../assets/players/i-volume.webp'),
  mute: require('../../assets/players/i-mute.webp'),
};
const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// ---- shared parts
// a block with a drawing on it: sinks when pressed, the drawing hops
export function Key({ icon, size, label, onPress, on, dim, face = 'stone' }: { icon: number; size: number; label: string; onPress: () => void; on?: boolean; dim?: boolean; face?: 'stone' | 'grass' | 'dark' | 'neon' | 'pink' }) {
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
        {face === 'neon' || face === 'pink' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: face === 'pink' ? '#D42E9C' : '#2C1650' }]}><View style={{ height: '46%', backgroundColor: face === 'pink' ? '#FF5FC4' : '#3D2170' }} /></View> : null}
        {face !== 'stone' && face !== 'grass' ? null : <Image source={face === 'grass' ? A.grass : A.stone} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />}
        {face === 'stone' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(24,16,30,0.34)' }]} /> : null}
        {on ? <View style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: '#FFE066', backgroundColor: 'rgba(255,224,102,0.14)' }]} /> : null}
        <Animated.Image source={icon} fadeDuration={0} style={[{ width: size * 0.6, height: size * 0.6, opacity: dim ? 0.5 : 1 }, st]} />
      </View>
    </Pressable>
  );
}

// everything the three have in common
export function useBlockPlayer() {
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
        if (lt != null && lt <= at + 0.25) i = j;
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
export function Sung({ k, style, size = 22 }: { k: Common; style: ViewStyle; size?: number }) {
  const line = useSung(k);
  const L = useLook();
  if (!line) return null;
  return (
    <Pressable onPress={() => k.setBook(true)} accessibilityLabel={k.t('player.openLyrics')} style={[{ alignItems: 'center' }, style]}>
      <Animated.View key={line} entering={L.enter ?? FadeInUp.duration(220).delay(AFTER)} exiting={FadeOut.duration(AFTER - 10)} style={[styles.sung, L.box]}>
        {L.deco === 'planks' ? <Image source={A.planks} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.8 }]} /> : null}
        {L.deco === 'cloud' ? <><View style={[styles.puff, { left: '14%', width: '38%', top: -7 }]} /><View style={[styles.puff, { right: '12%', width: '46%', bottom: -7 }]} /></> : null}
        <Px as="line" size={size} numberOfLines={2} style={{ textAlign: 'center' }}>{line}</Px>
      </Animated.View>
    </Pressable>
  );
}

// the time: a bar of little cells that fills up. Drag it anywhere
export const TimeBar = React.memo(function TimeBar({ width, duration, onSeek, fill, dark, mid }: { width: number; duration: number; onSeek: (s: number) => void; fill: string; dark: string; mid?: string }) {
  const at = useProgress();
  const [held, setHeld] = useState(-1);
  const v = useSharedValue(0);
  const share = duration > 0 ? Math.min(1, Math.max(0, at / duration)) : 0;
  useEffect(() => {
    if (held >= 0) return;
    v.value = share;
  }, [share, held, v]);
  const drop = (x: number) => {
    onSeek(x * duration);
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
        <View collapsable={false} accessibilityRole="adjustable" style={{ height: 26, justifyContent: 'center' }}>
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
        <Px as="time" size={20}>{fmt(duration ? Math.min(now, duration) : now)}</Px>
        {mid ? <Px size={26} color="#9CFF5A" shadow="#143A08" style={{ marginTop: -28 }}>{mid}</Px> : null}
        <Px as="time" size={20}>{fmt(duration)}</Px>
      </View>
    </View>
  );
});

export function Head({ k, onClose, volume = true, face }: { k: Common; onClose: () => void; volume?: boolean; face?: 'neon' }) {
  const { closeCfg } = usePlayerTransition(); // null: the player is a column of its own on a computer, nothing to close
  return (
    <CloseZone>
      <View collapsable={false} style={[styles.head, { top: k.insets.top + 6 }]}>
        <View style={{ flexDirection: 'row', gap: 8, zIndex: 20 }}>
          {closeCfg ? <Key face={face} icon={ICON.close} size={42} label={k.t('common.close')} onPress={onClose} /> : null}
          {volume ? <VolumeCorner size={42} button={(muted, press) => <Key face={face} icon={muted ? ICON.mute : ICON.volume} size={42} label={k.t('desk.volume')} onPress={press} />} /> : null}
        </View>
        <Key face={face} icon={ICON.more} size={42} label={k.t('halo.more')} onPress={k.menu} />
      </View>
    </CloseZone>
  );
}
export function Buttons({ k, s, face }: { k: Common; s: number; face?: 'neon' }) {
  const { t } = k;
  return (
    <View style={styles.row}>
      <Key face={face} icon={ICON.shuffle} size={s * 0.8} label="Shuffle" onPress={k.toggleShuffle} on={k.shuffle} dim={!k.shuffle} />
      <Key face={face} icon={ICON.prev} size={s} label={t('halo.prev')} onPress={k.prev} />
      <Key icon={k.isPlaying ? ICON.pause : face ? ICON.play2 : ICON.play} size={s * 1.32} face={face ? 'pink' : 'grass'} label={t(k.isPlaying ? 'halo.pause' : 'halo.play')} onPress={k.togglePlay} />
      <Key face={face} icon={ICON.next} size={s} label={t('halo.next')} onPress={k.next} />
      <Key face={face} icon={k.repeat === 'one' ? ICON.repeat1 : ICON.repeat} size={s * 0.8} label={k.repeat === 'one' ? 'Repeat one' : 'Repeat'} onPress={k.cycleRepeat} on={k.repeat !== 'off'} dim={k.repeat === 'off'} />
    </View>
  );
}
export function Extras({ k, s, face }: { k: Common; s: number; face?: 'neon' }) {
  const { t } = k;
  return (
    <View style={[styles.row, { justifyContent: 'space-around' }]}>
      <Key face={face} icon={ICON.book} size={s} label={t('player.openLyrics')} onPress={() => k.setBook(true)} />
      <Key face={face} icon={k.isLiked ? ICON.heart : ICON.heartO} size={s} label="Like" onPress={() => !k.idle && k.toggleLike(k.track.id)} on={k.isLiked} />
      <Key face={face} icon={ICON.phones} size={s} label={t('fx.title')} onPress={k.pickFx} on={k.fxOn} />
      <Key face={face} icon={ICON.chest} size={s} label={t('queue.title')} onPress={() => k.setQueueOpen(true)} />
    </View>
  );
}

// the words of the song on the pages of an open book, over the player
export function Book({ k, top, bottom }: { k: Common; top: number; bottom: number }) {
  const { page: P, font, words: size } = useLook();
  const words = useWords(font, size, P?.glow);
  const lyrics = useMemo(() => <LyricsView status={k.lyr.status} lyrics={k.lyr.lyrics} onSeek={k.seekTo} scale={0.8} ink={P?.ink ?? '#3A2416'} font={words} fadeStops={[0.08, 0.88]} />, [k.lyr.status, k.lyr.lyrics, k.seekTo, P, words]);
  if (!k.book) return null;
  return (
    <Animated.View entering={FadeInDown.duration(260)} exiting={FadeOut.duration(160)} style={{ position: 'absolute', left: 14, right: 14, top, bottom }}>
      <View style={[{ flex: 1, backgroundColor: P?.frame ?? '#7A4A28', padding: 8 }, bevel(false, P?.hi ?? '#B07A48', P?.lo ?? '#3A200F')]}>
        <View style={{ flex: 1, backgroundColor: P?.page ?? '#F6E7C4', borderWidth: 3, borderColor: P?.edge ?? '#D8BF8C', paddingHorizontal: 16, paddingTop: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 6, borderBottomWidth: 3, borderBottomColor: P?.edge ?? '#D8BF8C' }}>
            <Px size={24} as={P ? 'title' : undefined} color="#5A3418" shadow="#F6E7C4" numberOfLines={1} style={{ flex: 1 }}>{k.title}</Px>
            <Key face={P ? 'neon' : undefined} icon={ICON.close} size={38} label={k.t('player.coverBack')} onPress={() => k.setBook(false)} />
          </View>
          <View style={{ flex: 1 }}>{lyrics}</View>
        </View>
      </View>
    </Animated.View>
  );
}

export function CoverBox({ k, size, style }: { k: Common; size: number; style?: ViewStyle }) {
  return (
    <View style={[{ width: size, height: size, backgroundColor: '#2A2030', overflow: 'hidden' }, style]}>
      {k.track.thumb ? <SmartImage url={k.track.thumb} size={Math.round(size * 3)} style={StyleSheet.absoluteFill} /> : <Image source={ICON.phones} style={{ width: size * 0.5, height: size * 0.5, margin: size * 0.25 }} />}
    </View>
  );
}

// ================================================================ the mine cart
export function CartNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const share = useSharedValue(k.duration > 0 && !k.idle ? 0 : 0.3);

  // the picture's scale: 36 blocks of STRIP.w pixels; wide enough for the width, tall enough to reach the bottom
  const u = Math.max(W / 1170, H / 2574);
  const railY = Math.round(H * 0.585);
  const top = railY - STRIP.rail * u;
  const farTop = railY - STRIP.farH * u * 1.02 - 60 * u;
  const hop = useSharedValue(0);
  const cs = CART.w * u;
  const jump = () => {
    hapticSnap();
    hop.value = withSequence(withTiming(52, { duration: 240, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 230, easing: Easing.in(Easing.quad) }), withTiming(7, { duration: 80 }), withTiming(0, { duration: 90 }));
  };
  // the sign swings when a new song comes, then hangs still: letters that move all the time cost the most of all
  const push = useSharedValue(0);
  useEffect(() => {
    if (!k.live) return;
    push.value = withSequence(withTiming(2.6, { duration: 170, easing: Easing.out(Easing.quad) }), withSpring(0, { mass: 1, damping: 2.4, stiffness: 42 }));
  }, [k.track.id, k.live, push]);
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${push.value}deg` }] }));

  // cover and name hang from the top, over the trees; the buttons lie in the rock
  const headY = insets.top + 6;
  const roomTop = headY + 14;
  const cartTop = top + (STRIP.cart - CART.h / 2) * u;
  // from the top: ropes, cover, name, a place for two sung lines, their heads. The cover gives way when it gets tight
  const fs = Math.min(MAX_FONT, PixelRatio.getFontScale());
  const heads = cartTop + cs * 0.1;
  const S = Math.round(Math.min(W * 0.46, heads - roomTop - (45 + 49 * fs) - (22 + 47 * fs)));
  const [signEnd, setSignEnd] = useState(roomTop + S + 45 + 49 * fs);
  const under = railY + 34 * (H / 858);
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(56, (low - under - 64) / 2.7);
  const cartX = W * 0.5 - cs * 0.56;
  const inset = insets.top;
  const scene = useMemo(() => ({ W, H, u, rail: railY, top, farTop, cartX, cartTop, inset }), [W, H, u, railY, top, farTop, cartX, cartTop, inset]);

  return (
    <Lettering face="cart" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#1D1A2A', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <CartScene at={scene} clock={clock} share={share} hop={hop} love={k.love} />

      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>

      <Pressable onPress={jump} style={{ position: 'absolute', left: cartX, top: cartTop, width: cs, height: cs }} />

      {/* the cover and the name hang on two ropes */}
      <Animated.View onLayout={(e) => setSignEnd(e.nativeEvent.layout.height)} pointerEvents="none" renderToHardwareTextureAndroid style={[{ position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', transformOrigin: 'top' }, swing]}>
        <View style={{ height: roomTop, width: S * 0.6, borderLeftWidth: 4, borderRightWidth: 4, borderColor: '#6B4526' }} />
        <View style={[{ padding: 5, backgroundColor: '#8A5A34' }, bevel(false, '#C08A54', '#3A200F')]}>
          <CoverBox k={k} size={S} style={{ borderWidth: 3, borderColor: '#2A1A0E' }} />
        </View>
        <View style={{ height: 9, width: S * 0.6, borderLeftWidth: 4, borderRightWidth: 4, borderColor: '#6B4526' }} />
        <View style={[{ maxWidth: W - 40, minWidth: S + 18, overflow: 'hidden', backgroundColor: '#7A4E2C' }, bevel(false, '#C08A54', '#3A200F')]}>
          <Image source={A.planks} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.8 }]} />
          <View style={{ paddingHorizontal: 14, paddingVertical: 4, alignItems: 'center' }}>
            <Px as="title" size={27} numberOfLines={1}>{k.title}</Px>
            <Px as="artist" size={19} numberOfLines={1}>{k.artist}</Px>
          </View>
        </View>
      </Animated.View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 20, right: 20, top: signEnd, height: Math.max(0, heads - signEnd), justifyContent: 'center' }} />}

      <ShareFeed v={share} k={k} />
      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: under, height: low - under, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FFC94A" dark="#3A2C22" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - under + 8} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}
// how far the song is, 0..1; a jump (seek, another song) is walked through quickly. A piece of its own that draws nothing:
// the time comes twice a second, and the player around it must not be redrawn with it
export const ShareFeed = React.memo(function ShareFeed({ v, k }: { v: SharedValue<number>; k: Common }) {
  const { clock, live } = k;
  const duration = k.idle ? 0 : k.duration;
  const at = useProgress();
  const last = useRef(-1);
  const goal = useSharedValue(0); // where the song is, running on by itself between two reports
  const step = useSharedValue(0); // the share of the song that goes by in a millisecond
  const glide = useSharedValue(false); // on the way to another place in the song
  useEffect(() => {
    const near = playClock.at > 0 && Math.abs(playClock.t - at) < 1;
    const now = near && playClock.playing ? playClock.t + ((Date.now() - playClock.at) / 1000) * getLiveRate() : at;
    const s = duration > 0 ? Math.min(1, Math.max(0, now / duration)) : 0.3;
    const far = last.current < 0 || Math.abs(s - last.current) > 0.015;
    step.value = duration > 0 ? getLiveRate() / (duration * 1000) : 0;
    goal.value = s;
    if (far) {
      glide.value = true;
      v.value = withTiming(s, { duration: 700 }, (done) => {
        if (done) glide.value = false;
      });
    } else if (!live && Math.abs(s - last.current) < 0.005) return; // nothing moves: half a percent at a time will do
    else if (!live) v.value = s;
    last.current = s;
  }, [at, duration, live, v, goal, step, glide]);
  // A little on every frame. It used to go half a percent at a time; the balloon's valley and clouds are so tall that
  // this was a jump of ten or twenty points about once a second (27/12)
  useAnimatedReaction(
    () => clock.value,
    (now, was) => {
      const dt = was == null ? 0 : now - was;
      if (dt <= 0 || dt > 200) return;
      goal.value = Math.min(1, goal.value + dt * step.value);
      if (glide.value) return;
      v.value = Math.min(1, v.value + dt * step.value + (goal.value - v.value) * Math.min(1, dt * 0.0008));
    }
  );
  return null;
});

// a wooden sign with the song's name
function Sign({ k, style, onEnd }: { k: Common; style?: ViewStyle; onEnd?: (h: number) => void }) {
  return (
    <View onLayout={onEnd && ((e) => onEnd(e.nativeEvent.layout.height))} pointerEvents="none" style={[{ position: 'absolute', left: 18, right: 18, alignItems: 'center' }, style]}>
      <View style={[{ maxWidth: '100%', minWidth: 170, overflow: 'hidden', backgroundColor: '#7A4E2C' }, bevel(false, '#C08A54', '#3A200F')]}>
        <Image source={A.planks} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.8 }]} />
        <View style={{ paddingHorizontal: 14, paddingVertical: 4, alignItems: 'center' }}>
          <Px as="title" size={27} numberOfLines={1}>{k.title}</Px>
          <Px as="artist" size={19} numberOfLines={1}>{k.artist}</Px>
        </View>
      </View>
    </View>
  );
}

// ================================================================ the boat
export function BoatNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const share = useSharedValue(k.duration > 0 && !k.idle ? 0 : 0.3);
  const u = Math.max(W / 1170, H / 2574);
  const m = H / 858;
  const wy = Math.round(H * 0.57); // the water at the boat
  const hz = wy - Math.round(32 * m);
  const fy = wy + Math.round(30 * m);
  const bz = u * 1.32;
  const inset = insets.top;

  // from the top: the kite, the name, a place for two sung lines, their heads. The kite gives way when it gets tight
  const fs = Math.min(MAX_FONT, PixelRatio.getFontScale());
  const heads = wy - (BOAT.water - BOAT.head) * bz;
  const top = inset + 22;
  const S = Math.round(Math.min(W * 0.42, heads - top - 40 - (14 + 49 * fs) - (22 + 47 * fs)));
  const nameTop = top + S + 34;
  const [nameH, setNameH] = useState(14 + 49 * fs); // the sign's height: its place moves with the window
  const nameEnd = nameTop + nameH;
  const under = fy + 14 * m;
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(56, (low - under - 64) / 2.7);
  const scene = useMemo(() => ({ W, H, u, wy, hz, fy, bz, S, kiteY: top + 7 + S / 2, inset }), [W, H, u, wy, hz, fy, bz, S, top, inset]);

  // a fish jumps when the boat is tapped and when a new song comes; the boat dips
  const hop = useSharedValue(0);
  const fishAt = useSharedValue(0);
  const leap = () => {
    hop.value = withSequence(withTiming(5, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, { mass: 1, damping: 4, stiffness: 60 }));
    fishAt.value = 0;
    fishAt.value = withTiming(1, { duration: 1050, easing: Easing.linear });
  };
  const leapRef = useRef(leap);
  leapRef.current = leap;
  useEffect(() => {
    if (k.live) leapRef.current();
  }, [k.track.id, k.live]);

  return (
    <Lettering face="boat" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#1B2A48', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <LakeScene at={scene} clock={clock} share={share} hop={hop} fishAt={fishAt} love={k.love} cover={k.track.thumb} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Pressable
        onPress={() => {
          hapticSnap();
          leap();
        }}
        style={{ position: 'absolute', left: W / 2 - BOAT.w * bz * 0.47, top: heads, width: BOAT.w * bz, height: fy - heads }}
      />
      <Sign k={k} style={{ top: nameTop }} onEnd={setNameH} />
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 20, right: 20, top: nameEnd, height: Math.max(0, heads - nameEnd), justifyContent: 'center' }} />}

      <ShareFeed v={share} k={k} />
      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: under, height: low - under, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#5FD6E8" dark="#14304A" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - under + 8} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}

// ================================================================ the balloon
export function BalloonNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const share = useSharedValue(k.duration > 0 && !k.idle ? 0 : 0.3);
  const low = H - Math.max(insets.bottom, 12) - 6;
  const s = Math.min(54, H * 0.062);
  const ctl = 58 + s * 1.32 + s * 0.86 + 26;
  const ctlTop = low - ctl;
  const fs = Math.min(MAX_FONT, PixelRatio.getFontScale());
  const envTop = insets.top + 12;
  // the balloon with its basket takes what the name and two sung lines leave
  const tall = BALLOON.envH * BALLOON.ropesY + BALLOON.h * BALLOON.perEnv * 0.985;
  const e = Math.min((W * 0.74) / BALLOON.envW, (ctlTop - envTop - 6 - (14 + 49 * fs) - (22 + 47 * fs) - 12) / tall);
  const nameTop = envTop + tall * e + 4;
  const [nameH, setNameH] = useState(14 + 49 * fs); // the sign's height: its place moves with the window
  const nameEnd = nameTop + nameH;
  const inset = insets.top;
  const scene = useMemo(() => ({ W, H, e, envTop, k: e * BALLOON.perEnv, S: Math.round(BALLOON.envW * e * 0.42), inset }), [W, H, e, envTop, inset]);
  // the burner: the balloon glows and climbs a little, then settles
  const hop = useSharedValue(0);
  const burn = () => {
    hapticSnap();
    hop.value = withSequence(withTiming(18, { duration: 420, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.quad) }));
  };
  return (
    <Lettering face="balloon" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#16264A', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <SkyScene at={scene} clock={clock} share={share} hop={hop} love={k.love} cover={k.track.thumb} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Pressable onPress={burn} style={{ position: 'absolute', left: (W - BALLOON.envW * e) / 2, top: envTop + 40, width: BALLOON.envW * e, height: tall * e - 40 }} />
      <Sign k={k} style={{ top: nameTop }} onEnd={setNameH} />
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 20, right: 20, top: nameEnd, height: Math.max(0, ctlTop - nameEnd), justifyContent: 'center' }} />}

      <ShareFeed v={share} k={k} />
      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: ctlTop, height: ctl, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FF9A4A" dark="#2A2444" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - ctlTop + 6} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}

// ================================================================ the dance floor
export function DiscoNowPlaying({ onClose }: { onClose: () => void }) {
  const k = useBlockPlayer();
  const { W, H, insets, clock } = k;
  const z = Math.max(W / DISCO.w, H / DISCO.h);
  const ox = (W - DISCO.w * z) / 2;
  const oy = (H - DISCO.h * z) / 2;
  // the lights go down while the song is paused
  const dim = useSharedValue(k.isPlaying ? 1 : 0.12);
  useEffect(() => {
    dim.value = withTiming(k.isPlaying ? 1 : 0.12, { duration: 700 });
  }, [k.isPlaying, dim]);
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
  const [nameH, setNameH] = useState(66);
  const nameEnd = nameTop + nameH;
  const scene = useMemo(() => ({ W, H, z, ox, oy, D, discTop, feet, dw, dh }), [W, H, z, ox, oy, D, discTop, feet, dw, dh]);

  return (
    <Lettering face="disco" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#120C1C', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <DiscoScene at={scene} clock={clock} dim={dim} love={k.love} cover={k.track.thumb} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>

      {/* the record */}
      <Pressable onPress={k.togglePlay} accessibilityLabel={k.t(k.isPlaying ? 'halo.pause' : 'halo.play')} style={{ position: 'absolute', left: (W - D) / 2, top: discTop, width: D, height: D }} />
      <View onLayout={(e) => setNameH(e.nativeEvent.layout.height)} pointerEvents="none" style={{ position: 'absolute', left: 18, right: 18, top: nameTop, alignItems: 'center' }}>
        <View style={styles.neon}>
          <Px as="title" size={29} numberOfLines={1}>{k.title}</Px>
          <Px as="artist" size={20} numberOfLines={1}>{k.artist}</Px>
        </View>
      </View>
      {k.book ? null : <Sung k={k} style={{ position: 'absolute', left: 22, right: 22, top: nameEnd + 11 }} />}

      <Head k={k} onClose={onClose} />
      <View style={{ position: 'absolute', left: 22, right: 22, top: ctlTop, height: ctl, justifyContent: 'space-between' }}>
        <TimeBar key={k.track.id} width={W - 44} duration={k.idle ? 0 : k.duration} onSeek={k.seekTo} fill="#FF5AB4" dark="#2C1C3C" />
        <Buttons k={k} s={s} />
        <Extras k={k} s={s * 0.86} />
      </View>
      <Book k={k} top={insets.top + 60} bottom={H - ctlTop + 6} />
      <QueueSheet visible={k.queueOpen} onClose={() => k.setQueueOpen(false)} />
    </View>
    </Lettering>
  );
}

// ================================================================ the chest
const SLOT = { backgroundColor: '#8E8272', borderWidth: 3, borderTopColor: '#4A4034', borderLeftColor: '#4A4034', borderBottomColor: '#FFF6E2', borderRightColor: '#FFF6E2' } as const;

// ten hearts; slide along them
const Hearts = React.memo(function Hearts({ size, label }: { size: number; label: string }) {
  const [vol, setVol] = useUserVolume(0.6);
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
      <View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={`${label} ${Math.round(vol * 100)}%`} style={{ flexDirection: 'row', width: size * 10, height: size }}>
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

  return (
    <Lettering face="chest" lit={k.isPlaying}>
    <View style={{ flex: 1, backgroundColor: '#1A1420', overflow: 'hidden' }}>
      {k.active ? <StatusBar barStyle="light-content" /> : null}
      <Image source={scene} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: W, height: H }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,9,20,0.5)' }]} />
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <Head k={k} onClose={onClose} volume={false} />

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
                <CoverBox k={k} size={big - 24} style={{ borderWidth: 2, borderColor: '#2A2030' }} />
              </View>
              <View style={{ width: big }}>
                <View style={[SLOT, { width: big, height: stand, backgroundColor: '#1E1826', overflow: 'hidden' }]}>
                  <DancersBox width={big - 6} height={stand - 6} love={k.love} clock={clock} />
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
            <Px as="title" size={26} numberOfLines={1}>{k.title}</Px>
            <Px as="artist" size={19} numberOfLines={1}>{k.artist}</Px>
          </View>
          <Px size={20} color="#4A3A28" shadow="#E8DDC8" style={{ width: wide, marginBottom: 4 }}>{t('chest.next')}</Px>
          <Items size={cell} cols={COLS} rows={rows} empty={t('chest.empty')} />
        </View>
      </View>
      {k.book ? null : <Sung k={k} size={20} style={{ position: 'absolute', left: 66, right: 66, top: insets.top }} />}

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
    </Lettering>
  );
}

export const styles = StyleSheet.create({
  head: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sung: { backgroundColor: 'rgba(16,10,22,0.72)', borderWidth: 2, borderColor: 'rgba(255,246,226,0.5)', paddingHorizontal: 12, paddingVertical: 3 },
  puff: { position: 'absolute', height: 7, backgroundColor: '#FFFFFF' },
  knob: { position: 'absolute', left: 0, width: 16, height: 26, backgroundColor: INK, borderWidth: 3, borderColor: '#150E18' },
  neon: { maxWidth: '100%', alignItems: 'center', backgroundColor: 'rgba(24,12,36,0.74)', borderWidth: 3, borderColor: '#FF7AC8', paddingHorizontal: 16, paddingVertical: 4, outlineWidth: 5, outlineColor: 'rgba(255,90,180,0.28)', outlineStyle: 'solid' },
  label: { backgroundColor: '#180C26', borderWidth: 3, borderColor: '#5A34B0', paddingHorizontal: 10, paddingVertical: 4, marginVertical: 8 },
  hotbar: { position: 'absolute', flexDirection: 'row', padding: 4, gap: 1.5, backgroundColor: 'rgba(14,9,20,0.7)', borderWidth: 3, borderColor: '#0E0914' },
});
