// Shorts (29/12, Kat; computers only): short videos from YouTube, one above the other. The wheel,
// ↑ ↓ or the mouse. Where the lists and links come from: music/shorts.ts.
//  - three cards exist at a time: the one that is seen and the two beside it. The next one's video is asked for only when
//    the seen one is running, so swiping fast does not ask YouTube for everything that flies past
//  - the song stops when this page opens and goes on when it closes; music and video never sound together
//  - several videos in a row that YouTube does not give: it stops asking and says so. The user decides when to try again
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StatusBar, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useActionSheet } from '../../components/ActionSheet';
import { usePlayerUp } from '../../components/playerStage';
import { copyText } from '../../components/PopKit';
import { Tap } from '../../components/Tap';
import { Text } from '../../components/T';
import { hapticTick } from '../../components/haptics';
import { log as note } from '../../data/applog';
import { cacheSet, kvGet } from '../../data/db';
import { desktop } from '../../desktop/bridge';
import { getPace, onPace } from '../../desktop/frames';
import { takeKeys, useEscape } from '../../desktop/Keys';
import { useT } from '../../i18n';
import { useReducedMotion } from '../../motion';
import { musicSupported } from '../../music/lazy';
import { dropLink, isKept, keepShort, linkOf, markSeen, openFeed, poster, readyLink, type Feed, type Short } from '../../music/shorts';
import type { ClipInfo } from '../../music/ytmusic';
import { useAnimatedBack } from '../../nav/SwipeBack';
import { useUserVolume } from '../../player/userVolume';
import { Clip } from './Clip';
import { INK, Message, styles, Top } from './parts';
import { forYou, saveTopic, startTopic, TOPICS, type Topic } from './topics';
import { Tube } from './Tube';
import { useTurns, type Turns } from './turns';

export type ShortsPage = { type: 'shorts'; items?: Short[]; at?: number };

const SPRING = { stiffness: 260, damping: 32, mass: 1, overshootClamping: true };

// the window is minimised or covered (a game): nobody is watching
function useCovered() {
  const [off, set] = useState(false);
  useEffect(() => onPace(() => set(getPace() === 'hidden')) as () => void, []);
  return off;
}

const SHARP = 'shorts.sharp'; // computers: YouTube's own page, unless the light one was picked
export function ShortsScreen({ page }: { page: ShortsPage }) {
  const turns = useTurns();
  const covered = useCovered();
  const back = useAnimatedBack();
  const { toast } = useActionSheet();
  // one that was tapped on Home is played here: the page at YouTube would begin with another
  const [sharp, setSharp] = useState(() => !!desktop && !page.items?.length && kvGet<boolean>(SHARP) !== false);
  const other = () => {
    cacheSet(SHARP, !sharp);
    turns.setPaused(false);
    setSharp(!sharp);
  };
  useEscape(!!desktop, () => back?.());
  const leave = () => back?.();
  return sharp ? <Tube turns={turns} covered={covered} onQuality={other} onBack={leave} toast={toast} /> : <Clips page={page} turns={turns} covered={covered} onQuality={other} onBack={leave} toast={toast} />;
}

type ClipsProps = { page: ShortsPage; turns: Turns; covered: boolean; onQuality: () => void; onBack: () => void; toast: (m: string) => void };
function Clips({ page, turns, covered, onQuality, onBack, toast }: ClipsProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [volume] = useUserVolume();
  const playerUp = usePlayerUp();

  // ---- the list
  const [topic, setTopic] = useState<Topic>(() => (page.items?.length ? TOPICS[0] : startTopic()));
  const [items, setItems] = useState<Short[]>(() => page.items ?? []);
  const [index, setIndex] = useState(() => (page.items?.length ? Math.min(page.at ?? 0, page.items.length - 1) : 0));
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'end'>('idle');
  const [stuck, setStuck] = useState(false); // YouTube gives nothing: stopped asking
  const feed = useRef<Feed | null>(null);
  const run = useRef(0); // which list is wanted: an answer for the one before is thrown away
  const liked = useRef<string | undefined>(undefined);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const more = useCallback(() => {
    if (!musicSupported) return setState('error');
    feed.current ??= openFeed({ id: topic.id, queries: topic.id === 'you' ? forYou() : topic.queries });
    const mine = run.current;
    setState('loading');
    feed.current
      .next(liked.current)
      .then((l) => {
        if (mine !== run.current) return;
        const add = l.filter((s) => !itemsRef.current.some((x) => x.id === s.id));
        setItems((old) => [...old, ...add.filter((s) => !old.some((x) => x.id === s.id))]);
        setState(add.length ? 'idle' : 'end');
      })
      .catch((e) => {
        if (mine !== run.current) return;
        note('music', `shorts: no list (${String((e as Error)?.message ?? e).slice(0, 140)})`);
        setState('error');
      });
  }, [topic]);
  useEffect(() => {
    if (state === 'idle' && !stuck && items.length - index <= 4) more();
  }, [state, stuck, items.length, index, more]);

  const pos = useSharedValue(index);
  const aim = useSharedValue(index);
  const last = useSharedValue(items.length - 1);
  const high = useSharedValue(1);
  useEffect(() => {
    last.value = items.length - 1;
  }, [items.length, last]);
  const pick = (next: Topic) => {
    if (next.id === topic.id && !stuck) return;
    run.current++;
    feed.current = null;
    bad.current = 0;
    liked.current = undefined;
    cancelAnimation(pos);
    pos.value = 0;
    aim.value = 0;
    itemsRef.current = [];
    setItems([]);
    setIndex(0);
    setPaused(false);
    setStuck(false);
    setState('idle');
    setTopic(next);
    saveTopic(next.id);
  };

  const { paused, setPaused, toggle } = turns;

  // ---- going to another card
  const land = useCallback((n: number) => {
    setIndex(n);
    setPaused(false);
    hapticTick();
  }, []);
  const step = useCallback(
    (by: number) => {
      const n = Math.max(0, Math.min(itemsRef.current.length - 1, aim.value + by));
      if (n === aim.value) return;
      aim.value = n;
      pos.value = reduced ? withTiming(n, { duration: 0 }) : withSpring(n, SPRING);
      land(n);
    },
    [aim, pos, land, reduced]
  );
  const from = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetY: [-10, 10],
    failOffsetX: [-26, 26],
    onActivate: () => {
      'worklet';
      cancelAnimation(pos);
      from.value = pos.value;
    },
    onUpdate: (e) => {
      'worklet';
      const lo = Math.max(0, aim.value - 1);
      const hi = Math.min(Math.max(0, last.value), aim.value + 1);
      const p = from.value - e.translationY / high.value;
      pos.value = p < lo ? lo - (lo - p) * 0.25 : p > hi ? hi + (p - hi) * 0.25 : p;
    },
    onDeactivate: (e) => {
      'worklet';
      const v = -e.velocityY / high.value;
      const moved = pos.value - aim.value;
      let n = aim.value;
      if (moved > 0.2 || (v > 0.6 && moved > 0.01)) n++;
      else if (moved < -0.2 || (v < -0.6 && moved < -0.01)) n--;
      n = Math.max(0, Math.min(Math.max(0, last.value), n));
      const changed = n !== aim.value;
      aim.value = n;
      pos.value = withSpring(n, { ...SPRING, velocity: v });
      if (changed) scheduleOnRN(land, n);
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      scheduleOnRN(toggle);
    },
  });
  const gesture = useExclusiveGestures(pan, tap);

  // the wheel: one roll, one video. A touchpad goes on sending long after the fingers have left it
  const stage = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const el = desktop ? (stage.current as unknown as HTMLElement | null) : null;
    if (!el) return;
    let at = 0, seen = 0, force = 0;
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest?.('[data-chips]')) return;
      e.preventDefault();
      const now = e.timeStamp, f = Math.abs(e.deltaY); // when it was rolled, not when this machine got round to it
      const rest = now - seen > 160, pushed = f > force * 1.5 + 8, notch = f >= 80 && now - at > 550;
      seen = now;
      force = f;
      if (f < 6 || now - at < 330 || !(rest || pushed || notch)) return;
      at = now;
      step(e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    const off = takeKeys((e) => {
      if (e.code === 'ArrowDown' || e.code === 'PageDown') step(1);
      else if (e.code === 'ArrowUp' || e.code === 'PageUp') step(-1);
      else if (e.code === 'Space') e.repeat || toggle();
      else return false;
      return true;
    });
    return () => {
      el.removeEventListener('wheel', wheel);
      off();
    };
  }, [step, toggle]);
  // ---- what YouTube does not give
  const bad = useRef(0);
  const [running, setRunning] = useState(''); // the one whose picture is moving: only then is the next one asked for
  const ok = useCallback((id: string) => {
    bad.current = 0;
    setRunning(id);
  }, []);
  const fail = useCallback((id: string, e: unknown, seen: boolean) => {
    const err = e as { message?: string; unavailable?: boolean };
    dropLink(id);
    if (!err?.unavailable) bad.current++;
    note('music', `shorts: ${id} not playable (${bad.current} in a row): ${String(err?.message ?? e).replace(/\s+/g, ' ').slice(0, 260)}`);
    if (bad.current >= 4) return setStuck(true);
    const drop = () => setItems((l) => l.filter((s) => s.id !== id));
    if (seen) setTimeout(drop, 900); // long enough to read why it goes
    else drop();
  }, []);
  // one that failed was taken out: the place must still exist
  useEffect(() => {
    if (index > 0 && index > items.length - 1 && items.length) {
      const n = items.length - 1;
      aim.value = n;
      pos.value = n;
      setIndex(n);
    }
  }, [items.length, index, aim, pos]);
  const retry = () => {
    bad.current = 0;
    hard.current = true;
    setStuck(false);
    setState('idle');
  };
  const hard = useRef(false); // the next question starts a new session with YouTube

  const now = items[index];
  useEffect(() => {
    if (!now) return;
    const id = setTimeout(() => markSeen(now.id), 2500);
    return () => clearTimeout(id);
  }, [now]);

  const live = !stuck && !covered && !playerUp;
  const near = box.h ? [index - 1, index, index + 1].filter((i) => items[i]) : [];
  return (
    <View
      ref={stage}
      style={styles.page}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        high.value = Math.max(1, h);
        setBox((b) => (b.w === w && b.h === h ? b : { w, h }));
      }}
    >
      <StatusBar barStyle="light-content" />
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          {near.map((i) => (
            <Card
              key={items[i].id}
              s={items[i]}
              i={i}
              pos={pos}
              box={box}
              top={insets.top}
              role={i === index ? 'on' : i > index ? 'next' : 'before'}
              fetch={live && (i === index || (i > index && running === now?.id))}
              hard={hard}
              play={live && i === index && !paused}
              paused={paused && i === index}
              volume={volume}
              onOk={ok}
              onFail={fail}
              onWatched={(id) => (liked.current = id)}
            />
          ))}
        </View>
      </GestureDetector>
      {!now && !stuck && (
        <View style={styles.middle}>
          {state === 'error' ? (
            <Message icon="cloud-offline-outline" text={t('shorts.noList')} button={t('shorts.retry')} onPress={retry} />
          ) : state === 'end' ? (
            <Message icon={topic.id === 'kept' ? 'heart-outline' : 'film-outline'} text={t(topic.id === 'kept' ? 'shorts.noneKept' : 'shorts.none')} />
          ) : (
            <ActivityIndicator color={INK} size="large" />
          )}
        </View>
      )}
      {stuck && (
        <View style={[styles.middle, { backgroundColor: 'rgba(0,0,0,0.88)' }]}>
          <Message icon="hand-left-outline" text={t('shorts.stuck')} button={t('shorts.retry')} onPress={retry} />
        </View>
      )}
      {now && !stuck && <Side s={now} box={box} bottom={insets.bottom} step={step} atTop={index === 0} toast={toast} onKeep={() => (liked.current = now.id)} />}
      <Top topic={topic} onPick={pick} onBack={onBack} top={insets.top} onQuality={onQuality} />
    </View>
  );
}

// ---- one video
type CardProps = {
  s: Short;
  i: number;
  pos: SharedValue<number>;
  box: { w: number; h: number };
  top: number;
  role: 'on' | 'next' | 'before';
  fetch: boolean;
  hard: React.RefObject<boolean>;
  play: boolean;
  paused: boolean;
  volume: number;
  onOk: (id: string) => void;
  onFail: (id: string, e: unknown, seen: boolean) => void;
  onWatched: (id: string) => void;
};
function Card({ s, i, pos, box, top, role, fetch, hard, play, paused, volume, onOk, onFail, onWatched }: CardProps) {
  const t = useT();
  const [info, setInfo] = useState<ClipInfo | undefined>(() => readyLink(s.id));
  const [ready, setReady] = useState(false);
  const [wait, setWait] = useState(false);
  const [lost, setLost] = useState(false);
  const [art, setArt] = useState(0);
  const at = useSharedValue(0);
  const roleRef = useRef(role);
  roleRef.current = role;
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: (i - pos.value) * box.h }] }));

  // its link: at once for the next one (the user is watching), a moment later for one that has just been swiped to
  const wants = fetch && !info && !lost;
  useEffect(() => {
    if (!wants) return;
    let gone = false;
    const id = setTimeout(
      () => {
        const h = hard.current;
        hard.current = false;
        linkOf(s.id, h).then(
          (r) => !gone && setInfo(r),
          (e) => {
            if (gone) return;
            setLost(true);
            onFail(s.id, e, roleRef.current === 'on');
          }
        );
      },
      role === 'on' ? 220 : 0
    );
    return () => {
      gone = true;
      clearTimeout(id);
    };
  }, [wants, s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // tried again after "YouTube gives nothing"
  useEffect(() => {
    if (fetch) setLost(false);
  }, [fetch]);
  useEffect(() => {
    if (role === 'on' && ready) onOk(s.id);
  }, [role, ready, onOk, s.id]);
  // most of it was watched: more like it
  useEffect(() => {
    if (role !== 'on' || !ready) return;
    const long = Math.max(6, Math.min(25, (info?.seconds ?? 20) * 0.6));
    const id = setTimeout(() => onWatched(s.id), long * 1000);
    return () => clearTimeout(id);
  }, [role, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // the picture: upright and whole, right under the status bar when there is room to spare
  const shape = info?.width && info.height ? info.width / info.height : 9 / 16;
  const fw = Math.min(box.w, box.h * shape);
  const fh = fw / shape;
  const spare = box.h - fh;
  const y = shape < 0.8 && spare > 0 && box.w < box.h * 0.62 ? Math.min(top, spare) : spare / 2;
  const frame = { position: 'absolute' as const, left: (box.w - fw) / 2, top: y, width: fw, height: fh };
  const pics = [poster(s.id), s.thumb, `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`];
  const pic = { uri: pics[Math.min(art, pics.length - 1)] };
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: at.value }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.card, place]}>
      {/* what is left beside it: the same picture, out of focus. Still, so it costs nothing while the video runs */}
      {box.w - fw > 40 || spare > box.h * 0.3 ? <Image source={{ uri: s.thumb }} contentFit="cover" blurRadius={28} style={[StyleSheet.absoluteFill, { opacity: 0.38 }]} /> : null}
      <View style={[frame, { backgroundColor: '#0B0B0B', overflow: 'hidden' }]}>
        {!ready ? <Image source={pic} contentFit="cover" transition={120} onError={() => setArt((n) => Math.min(n + 1, pics.length - 1))} style={StyleSheet.absoluteFill} /> : null}
        {info && (
          <Clip
            uri={info.url}
            play={play}
            volume={volume}
            fit="contain"
            at={at}
            onReady={() => setReady(true)}
            onWait={setWait}
            onFail={(why) => {
              setInfo(undefined);
              setReady(false);
              setLost(true);
              onFail(s.id, new Error(why), roleRef.current === 'on');
            }}
          />
        )}
      </View>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={{ position: 'absolute', left: frame.left, width: fw, bottom: 0, height: Math.min(220, box.h * 0.32) }} />
      <Words s={s} by={info?.by} title={info?.title} left={frame.left} width={fw} />
      {role === 'on' && lost ? (
        <Text style={styles.lost}>{t('shorts.lost')}</Text>
      ) : role === 'on' && (!info || !ready || wait) && !paused ? (
        <Animated.View entering={FadeIn.delay(350).duration(150)} pointerEvents="none" style={styles.middle}>
          <ActivityIndicator color={INK} size="large" />
        </Animated.View>
      ) : null}
      {paused ? (
        <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} pointerEvents="none" style={styles.middle}>
          <View style={styles.big}>
            <Ionicons name="play" size={38} color={INK} style={{ marginLeft: 5 }} />
          </View>
        </Animated.View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: frame.left, width: fw, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.24)' }}>
        <Animated.View style={[{ flex: 1, backgroundColor: INK, transformOrigin: 'left' }, line]} />
      </View>
    </Animated.View>
  );
}

function Words({ s, by, title, left, width }: { s: Short; by?: string; title?: string; left: number; width: number }) {
  const { bottom } = useSafeAreaInsets();
  const who = by ?? s.by;
  const name = s.title || title || '';
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: left + 14, width: width - 14 - 72, bottom: bottom + 16, gap: 4 }}>
      {who ? <Text numberOfLines={1} style={[styles.shade, { color: INK, fontSize: 14, fontWeight: '700' }]}>{who}</Text> : null}
      {name ? <Text numberOfLines={2} style={[styles.shade, { color: INK, fontSize: 15, lineHeight: 20 }]}>{name}</Text> : null}
      {s.views ? <Text numberOfLines={1} style={[styles.shade, { color: 'rgba(255,255,255,0.78)', fontSize: 12 }]}>{s.views}</Text> : null}
    </View>
  );
}

// ---- heart, link, YouTube
function Side({ s, box, bottom, step, atTop, toast, onKeep }: { s: Short; box: { w: number; h: number }; bottom: number; step: (by: number) => void; atTop: boolean; toast: (m: string) => void; onKeep: () => void }) {
  const t = useT();
  const [kept, setKept] = useState(() => isKept(s.id));
  useEffect(() => setKept(isKept(s.id)), [s.id]);
  const url = `https://www.youtube.com/shorts/${s.id}`;
  const fw = Math.min(box.w, (box.h * 9) / 16);
  const beside = (box.w - fw) / 2 >= 76; // room next to the picture
  const right = beside ? (box.w - fw) / 2 - 62 : (box.w - fw) / 2 + 10;
  const heart = () => {
    keepShort(s, !kept);
    setKept(!kept);
    hapticTick();
    if (!kept) onKeep();
    toast(t(kept ? 'shorts.unkept' : 'shorts.keptNow'));
  };
  const copy = () => void copyText(url).then((ok) => ok && toast(t('shorts.copied')));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right, bottom: bottom + (beside ? 24 : 22), gap: 12, alignItems: 'center' }}>
      <Round icon="chevron-up" label={t('shorts.prev')} onPress={() => step(-1)} dim={atTop} />
      <Round icon="chevron-down" label={t('shorts.next')} onPress={() => step(1)} />
      <View style={{ height: 6 }} />
      <Round icon={kept ? 'heart' : 'heart-outline'} color={kept ? '#FF4D6D' : INK} label={t(kept ? 'shorts.unkeep' : 'shorts.keep')} onPress={heart} />
      <Round icon="link" label={t('shorts.copy')} onPress={copy} />
      <Round icon="open-outline" label={t('shorts.open')} onPress={() => void Linking.openURL(url).catch(() => {})} />
    </View>
  );
}
function Round({ icon, label, onPress, color = INK, dim }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string; dim?: boolean }) {
  return (
    <Tap kind="button" radius={24} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.round, dim && { opacity: 0.4 }]}>
      <Ionicons name={icon} size={23} color={color} />
    </Tap>
  );
}
