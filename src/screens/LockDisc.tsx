// The record on the lock screen. With it on (Settings) and a song loaded, Kat stays in front of the lock screen when the
// phone is locked while Kat is open: a spinning record with the cover, the line being sung, the clock and the three
// buttons. Swipe up (or press the lock) and the phone asks for the PIN or the fingerprint as usual.
// Android only shows it over the lock screen when Kat was the app on screen as the phone locked; from any other app the
// usual lock screen comes, with Kat's media card.
import React, { useEffect, useState } from 'react';
import { AppState, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, FadeInUp, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Text } from '../components/T';
import { thumbCandidates } from '../components/Cover';
import { useT } from '../i18n';
import { useLyrics } from '../music/lyrics';
import { getLiveRate } from '../player/fxEngine';
import { playClock, usePlayerPick } from '../player/PlayerProvider';
import { katLock, useLockDisc } from '../player/lockDisc';
import { useProgress } from '../player/PlayerProvider';
import { useTheme } from '../theme/ThemeProvider';
import { BLOCK_WOOD, JukeboxPage, KeyBack, KeyIcon, NightSky, bevel, useLoop, type KeyId } from '../components/deck/blocks';

const DISC = 270;
const two = (n: number) => String(n).padStart(2, '0');

export function LockDisc() {
  const on = useLockDisc();
  const { track } = usePlayerPick('track');
  const want = on && !!katLock && !!track?.id;
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    try {
      katLock?.setShowWhenLocked(want);
    } catch {}
    if (!want) setLocked(false);
  }, [want]);

  // comes back to the screen (the phone was woken up): is it still locked?
  useEffect(() => {
    if (!want) return;
    const look = () => {
      try {
        setLocked(!!katLock?.isLocked());
      } catch {}
    };
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, [want]);
  // while shown: gone as soon as the phone is unlocked
  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => {
      try {
        if (!katLock?.isLocked()) setLocked(false);
      } catch {}
    }, 800);
    return () => clearInterval(id);
  }, [locked]);

  if (!want || !locked) return null;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => {}}>
      <Pick />
    </Modal>
  );
}

function Pick() {
  const { theme } = useTheme();
  return theme.style !== 'cartoon' && theme.preset === 'blocks' ? <BlockFace /> : <Face />;
}

// ---- the lines and the clock, shared by both faces
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  return now;
}
function useSungLine(track: ReturnType<typeof usePlayerPick<'track'>>['track'], duration: number) {
  const lyr = useLyrics(track, true, duration);
  const lines = lyr.status === 'done' && lyr.lyrics?.synced ? lyr.lyrics.lines : null;
  const [line, setLine] = useState('');
  useEffect(() => {
    if (!lines) {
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
  }, [lines]);
  return line;
}
const unlockNow = () => {
  try {
    katLock?.unlock();
  } catch {}
};
function useSwipeUp() {
  return usePanGesture({
    activeOffsetY: [-12, 12],
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY < -70) scheduleOnRN(unlockNow);
    },
  });
}

// ---- Blocks: a jukebox in a wooden room at night, stone buttons, the clock in heavy shadowed digits
const SH = { textShadowColor: '#000000', textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 0.1 };
const CLOUD = require('../../assets/art/cloud.webp');
// a block button: its own block, the drawing moving all the time, a hop and sparks on every press
function BlockKey({ id, big, label, onPress, beat }: { id: KeyId; big?: boolean; label: string; onPress: () => void; beat?: boolean }) {
  const [down, setDown] = useState(false);
  const [kick, setKick] = useState(0);
  const s = big ? 90 : 70;
  // the play key breathes while the song plays
  const t = useLoop(1400, !!beat);
  const breathe = useAnimatedStyle(() => ({ transform: [{ scale: beat ? 1 + 0.045 * Math.sin(t.value * Math.PI * 2) : 1 }] }));
  return (
    <Pressable
      onPress={() => {
        setKick((k) => k + 1);
        onPress();
      }}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      accessibilityLabel={label}
      hitSlop={8}
    >
      <Animated.View style={breathe}>
        <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center', ...bevel(down, 'rgba(255,255,255,0.45)', 'rgba(0,0,0,0.55)'), transform: down ? [{ translateY: 4 }] : [], boxShadow: big ? '0px 0px 18px rgba(120,255,150,0.45)' : '0px 0px 12px rgba(110,240,230,0.3)' }}>
          <KeyBack id={id} on />
          <KeyIcon id={id} on size={big ? 58 : 44} kick={kick} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

// clouds drifting over the sky, from one side to the other
function Cloud({ w, y, ms, offset, scale }: { w: number; y: number; ms: number; offset: number; scale: number }) {
  const t = useLoop(ms, true);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: -120 * scale + ((t.value + offset) % 1) * (w + 240 * scale) }] }));
  return <Animated.Image source={CLOUD} style={[{ position: 'absolute', left: 0, top: y, width: 120 * scale, height: 40 * scale, opacity: 0.85 }, st]} />;
}
// fireflies over the floor
function Firefly({ x, y, offset }: { x: number; y: number; offset: number }) {
  const t = useLoop(5200, true);
  const st = useAnimatedStyle(() => {
    const a = (t.value + offset) * Math.PI * 2;
    return { opacity: 0.25 + 0.75 * Math.abs(Math.sin(a * 1.5)), transform: [{ translateX: Math.sin(a) * 26 }, { translateY: Math.cos(a * 0.7) * 18 }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: x, top: y, width: 6, height: 6, backgroundColor: '#E8FF6A', boxShadow: '0px 0px 8px #E8FF6A' }, st]} />;
}
function Colon() {
  const t = useLoop(2000, true);
  const st = useAnimatedStyle(() => ({ opacity: t.value < 0.5 ? 1 : 0.25 }));
  return <Animated.Text style={[styles.clock, { fontWeight: '900', fontSize: 76 }, SH, st]}>:</Animated.Text>;
}

function BlockFace() {
  const t = useT();
  const { track, isPlaying, duration, togglePlay, next, prev } = usePlayerPick('track', 'isPlaying', 'duration', 'togglePlay', 'next', 'prev');
  const at = useProgress();
  const now = useNow();
  const line = useSungLine(track, duration);
  const pan = useSwipeUp();
  const drift = { transform: [{ translateX: ((now.getMinutes() * 7) % 13) - 6 }, { translateY: ((now.getMinutes() * 5) % 17) - 8 }] };
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={[styles.root, { backgroundColor: '#14102A' }]}>
        {/* night sky over a wooden floor */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#1B1834' }]}>
          <NightSky w={400} />
          <Cloud w={420} y={70} ms={52000} offset={0.15} scale={1} />
          <Cloud w={420} y={250} ms={74000} offset={0.6} scale={0.7} />
        </View>
        <Image source={BLOCK_WOOD} resizeMode="cover" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%', width: '100%' }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%', backgroundColor: 'rgba(0,0,0,0.35)', borderTopWidth: 6, borderTopColor: '#2A1A0E' }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%' }}>
          {[[0.12, 0.18, 0], [0.82, 0.1, 0.3], [0.5, 0.55, 0.55], [0.2, 0.75, 0.8], [0.9, 0.6, 0.15]].map(([x, y, o], i) => <Firefly key={i} x={x * 390} y={y * 340} offset={o} />)}
        </View>
        <View style={[styles.body, drift]}>
          <Animated.View entering={FadeInDown.duration(500)} style={{ flexDirection: 'row' }}>
            <Text style={[styles.clock, { fontWeight: '900', fontSize: 76 }, SH]}>{two(now.getHours())}</Text>
            <Colon />
            <Text style={[styles.clock, { fontWeight: '900', fontSize: 76 }, SH]}>{two(now.getMinutes())}</Text>
          </Animated.View>
          <Text style={[styles.date, { fontWeight: '900', color: '#FFF1D8' }, SH]}>{now.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })}</Text>
          <Animated.View entering={ZoomIn.delay(150).springify().damping(13)} style={{ width: 320, height: 232, marginTop: 52, transform: [{ scale: 1.2 }] }}>
            <JukeboxPage w={320} height={232} title={track.title} artist={track.artist} playing={isPlaying} share={duration > 0 ? at / duration : 0} />
          </Animated.View>
          {/* the sung line in a dark square box, like a chat line in a game */}
          <View style={{ alignSelf: 'stretch', minHeight: 58, marginTop: 34, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', backgroundColor: line ? 'rgba(0,0,0,0.55)' : 'transparent' }}>
            {line ? (
              <Animated.Text key={line} entering={FadeIn.duration(260)} numberOfLines={2} style={[styles.line, { color: '#FFF1D8', fontWeight: '900' }, SH]}>
                {line}
              </Animated.Text>
            ) : null}
          </View>
          <Animated.View entering={FadeInUp.delay(300).duration(450)} style={[styles.row, { gap: 26 }]}>
            <BlockKey id="prev" label={t('lock.prev')} onPress={prev} />
            <BlockKey big id={isPlaying ? 'pause' : 'play'} beat={isPlaying} label={isPlaying ? t('lock.pause') : t('lock.play')} onPress={togglePlay} />
            <BlockKey id="next" label={t('lock.next')} onPress={next} />
          </Animated.View>
        </View>
        <Pressable onPress={unlockNow} style={styles.foot} accessibilityLabel={t('lock.unlock')}>
          <Ionicons name="chevron-up" size={22} color="#FFF1D8" />
          <Text style={[styles.hint, { color: '#FFF1D8', fontWeight: '900' }, SH]}>{t('lock.unlock')}</Text>
        </Pressable>
      </View>
    </GestureDetector>
  );
}

function Face() {
  const t = useT();
  const { track, isPlaying, duration, togglePlay, next, prev } = usePlayerPick('track', 'isPlaying', 'duration', 'togglePlay', 'next', 'prev');
  const reduced = useReducedMotion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  // the whole face moves a little each minute, so an OLED screen keeps no picture burnt in
  const drift = { transform: [{ translateX: ((now.getMinutes() * 7) % 13) - 6 }, { translateY: ((now.getMinutes() * 5) % 17) - 8 }] };

  // the record turns while the song plays, and stops where it is when paused
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!isPlaying || reduced) {
      cancelAnimation(turn);
      return;
    }
    turn.value = turn.value % 360;
    turn.value = withRepeat(withTiming(turn.value + 360, { duration: 7000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [isPlaying, reduced, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  // the line being sung
  const lyr = useLyrics(track, true, duration);
  const lines = lyr.status === 'done' && lyr.lyrics?.synced ? lyr.lyrics.lines : null;
  const [line, setLine] = useState('');
  useEffect(() => {
    if (!lines) {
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
  }, [lines]);

  const unlock = () => {
    try {
      katLock?.unlock();
    } catch {}
  };
  const pan = usePanGesture({
    activeOffsetY: [-12, 12],
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY < -70) scheduleOnRN(unlock);
    },
  });

  const big = track.thumb ? thumbCandidates(track.thumb, 600)[0] ?? track.thumb : undefined;
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={styles.root}>
        {big && <Image source={{ uri: big }} blurRadius={40} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
        <View style={[styles.body, drift]}>
          <Text style={styles.clock}>{`${two(now.getHours())}:${two(now.getMinutes())}`}</Text>
          <Text style={styles.date}>{now.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })}</Text>

          <View style={{ width: DISC, height: DISC, marginTop: 34 }}>
            <Animated.View style={[styles.disc, spin]}>
              {[0.94, 0.84, 0.74, 0.64, 0.55].map((k) => (
                <View key={k} style={[styles.groove, { width: DISC * k, height: DISC * k, borderRadius: (DISC * k) / 2 }]} />
              ))}
              {big ? <Image source={{ uri: big }} style={styles.label} /> : <View style={[styles.label, { backgroundColor: '#7A4FD0' }]} />}
              <View style={styles.hole} />
            </Animated.View>
            {/* the light stays put while the record turns under it */}
            <View pointerEvents="none" style={styles.shine} />
          </View>

          <Text numberOfLines={1} style={styles.title}>{track.title}</Text>
          <Text numberOfLines={1} style={styles.artist}>{track.artist}</Text>
          <View style={styles.lineBox}>
            {line ? (
              <Animated.Text key={line} entering={FadeIn.duration(320)} exiting={FadeOut.duration(200)} numberOfLines={2} style={styles.line}>
                {line}
              </Animated.Text>
            ) : null}
          </View>

          <View style={styles.row}>
            <Pressable hitSlop={14} onPress={prev} accessibilityLabel={t('lock.prev')}>
              <Ionicons name="play-skip-back" size={34} color="#FFFFFF" />
            </Pressable>
            <Pressable hitSlop={14} onPress={togglePlay} style={styles.play} accessibilityLabel={isPlaying ? t('lock.pause') : t('lock.play')}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color="#111111" style={{ marginLeft: isPlaying ? 0 : 4 }} />
            </Pressable>
            <Pressable hitSlop={14} onPress={next} accessibilityLabel={t('lock.next')}>
              <Ionicons name="play-skip-forward" size={34} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
        <Pressable onPress={unlock} style={styles.foot} accessibilityLabel={t('lock.unlock')}>
          <Ionicons name="chevron-up" size={22} color="rgba(255,255,255,0.75)" />
          <Text style={styles.hint}>{t('lock.unlock')}</Text>
        </Pressable>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center', width: '100%', paddingHorizontal: 28 },
  clock: { color: '#FFFFFF', fontSize: 72, lineHeight: 82, fontWeight: '200', fontVariant: ['tabular-nums'] },
  date: { color: 'rgba(255,255,255,0.8)', fontSize: 16, fontWeight: '600' },
  disc: { width: DISC, height: DISC, borderRadius: DISC / 2, backgroundColor: '#121014', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 18px 40px rgba(0,0,0,0.6)' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  label: { width: DISC * 0.42, height: DISC * 0.42, borderRadius: DISC * 0.21 },
  hole: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#000000', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' },
  shine: { position: 'absolute', left: DISC * 0.12, top: DISC * 0.1, width: DISC * 0.34, height: DISC * 0.34, borderRadius: DISC * 0.17, backgroundColor: 'rgba(255,255,255,0.05)' },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 30, textAlign: 'center' },
  artist: { color: 'rgba(255,255,255,0.75)', fontSize: 16, fontWeight: '600', marginTop: 4, textAlign: 'center' },
  lineBox: { height: 56, marginTop: 14, justifyContent: 'center', alignSelf: 'stretch' },
  line: { color: '#FFFFFF', fontSize: 18, lineHeight: 25, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 46, marginTop: 18 },
  play: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', bottom: 34, alignItems: 'center' },
  hint: { color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600' },
});
