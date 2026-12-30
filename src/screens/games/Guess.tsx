// Guess the song (rules: guess.ts, the sound: clip.ts). Only for two devices
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useActionSheet } from '../../components/ActionSheet';
import { FrostFill } from '../../components/kit/FrostFill';
import { hapticSnap, hapticTick } from '../../components/haptics';
import { Tap } from '../../components/Tap';
import { Text } from '../../components/T';
import { log as note } from '../../data/applog';
import { getLikedTracks, getPlayHistory, getSmartTracks } from '../../data/db';
import { loadTrending } from '../../data/homeData';
import type { Side } from '../../data/rooms';
import { useT } from '../../i18n';
import { useReducedMotion } from '../../motion';
import { usePlayerPick } from '../../player/PlayerProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { openClip, type Clip } from './clip';
import { ASK, guessState, plainTitle, pointsOf, TIME, type GuessState, type Pick, type Song, type Source } from './guess';
import { FACES, faceOf } from './look';
import { Stage } from './parts';
import { useSeat, type OnlineProps } from './seat';

const DISC = require('../../../assets/art/disc.webp');
const REVEAL = 3400; // the answer stays this long
const YT = /^[A-Za-z0-9_-]{11}$/;
type Has = { id: string; title: string; artist: string };
const toSongs = (l: Has[], n: number): Song[] => {
  const seen = new Set<string>();
  return l.filter((x) => YT.test(x.id) && !!x.title && !seen.has(x.id) && !!seen.add(x.id)).slice(0, n).map((x) => ({ i: x.id, t: plainTitle(x.title), a: (x.artist ?? '').slice(0, 60) }));
};
const mixed = <T,>(l: T[]) => l.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
// this device's songs: liked, played most and lately, in no order. A new account has few: the chart fills up
async function mySongs(source: Source, theme: { trendingRegion: string }): Promise<Song[]> {
  const chart = async () => mixed((await loadTrending('week', theme.trendingRegion).catch(() => null))?.songs ?? []);
  const own = toSongs(mixed([...getLikedTracks().slice(0, 80), ...getSmartTracks('top', 40), ...getPlayHistory(40).map((x) => x.track)]), 16);
  if (source === 'hot') {
    const hot = toSongs(await chart(), 24);
    return hot.length >= 8 ? hot : [...hot, ...own.filter((s) => !hot.some((o) => o.i === s.i))]; // no chart today
  }
  return own.length >= 8 ? own : [...own, ...toSongs(await chart(), 16 - own.length).filter((s) => !own.some((o) => o.i === s.i))];
}

export function GuessOnline(p: OnlineProps) {
  const t = useT();
  const { theme } = useTheme();
  const { room, acts, act, finish } = p.table;
  const seat = useSeat(p);
  const { me } = seat;
  const source = (room.opts.src === 'hot' ? 'hot' : 'ours') as Source;
  const st = useMemo(() => guessState(acts, room.seed, source), [acts, room.seed, source]);
  const { playing } = seat;

  // hand in songs, once for each game
  const owe = playing && st.songs[me] === null;
  const region = theme.home.trendingRegion;
  useEffect(() => {
    if (!owe) return;
    let gone = false;
    mySongs(source, { trendingRegion: region })
      .catch(() => [] as Song[])
      .then((list) => {
        if (gone) return;
        note('ui', `guess: ${list.length} songs from this device · src/screens/games/Guess.tsx`);
        act({ k: 'songs', list }, { any: true });
      });
    return () => {
      gone = true;
    };
  }, [owe, source, region, act]);

  useQuiet();
  const q = useQuestion(st, room.round, me, playing, act);
  // both have answered the last one: whoever sees it first writes it down
  const { winner } = st;
  const open = room.winner === null;
  useEffect(() => {
    if (winner === null || !open) return;
    const id = setTimeout(() => finish(winner), REVEAL - 400); // after the last answer has been seen
    return () => clearTimeout(id);
  }, [winner, open, finish]);

  const few = !!st.list && !st.list.length;
  const status =
    seat.status ??
    (few
      ? t('guess.few')
      : !st.list
        ? t('guess.songs')
        : q.phase === 'reveal'
          ? t(q.mine?.p === st.list[q.n]?.right ? 'guess.right' : 'guess.wrong', { n: pointsOf(st.list[q.n], q.mine) })
          : q.phase === 'play'
            ? t('guess.pick')
            : q.phase === 'wait'
              ? seat.waitFor(t('caro.asked', { name: seat.other }))
              : st.winner !== null
                ? t('guess.count')
                : t('guess.load'));
  return (
    <Stage
      {...seat.stage}
      sub={t(source === 'hot' ? 'guess.src.hot' : 'guess.src.ours')}
      now={st.points}
      side={null}
      status={status}
      most={560}
      high={500}
      board={(w, h) => <Panel width={w} height={h} st={st} q={q} me={me} face0={room.face0} />}
    />
  );
}

// ---- the song that was playing waits, and goes on when the game is closed
function useQuiet() {
  const t = useT();
  const { toast } = useActionSheet();
  const { isPlaying, loading, pause, togglePlay } = usePlayerPick('isPlaying', 'loading', 'pause', 'togglePlay');
  const back = useRef(isPlaying || loading);
  const on = useRef(isPlaying);
  on.current = isPlaying;
  const resume = useRef(togglePlay);
  resume.current = togglePlay;
  const said = useRef(!isPlaying && !loading);
  useEffect(() => {
    if (!isPlaying) return;
    pause();
    if (said.current) toast(t('guess.quiet')); // started during the game: say why it stops
    said.current = true;
  }, [isPlaying, pause, toast, t]);
  useEffect(
    () => () => {
      if (back.current && !on.current) setTimeout(() => resume.current(), 250); // once the clip has let go of the speaker
    },
    []
  );
}

// ---- one question after the other: load, hear, answer, see
type Phase = 'load' | 'play' | 'wait' | 'reveal' | 'none';
type Q = { n: number; phase: Phase; mine: Pick | null; theirs: Pick | null; start: number; pick: (i: number) => void };
function useQuestion(st: GuessState, round: number, me: Side, playing: boolean, act: (a: Record<string, unknown>, o?: { any?: boolean }) => void): Q {
  const { list, each } = st;
  // what is on the screen stays one behind for a moment, so that the answer can be seen
  const [n, setN] = useState(st.winner === null ? st.now : st.last);
  const [start, setStart] = useState(0);
  const clips = useRef(new Map<number, Clip>());
  const one = each[n];
  const mine = one?.picks[me] ?? null, theirs = one?.picks[1 - me] ?? null;
  const done = !!mine && !!theirs;
  const both = one?.heard[0] === true && one.heard[1] === true;
  const phase: Phase = !list || !one ? 'none' : one.skip ? 'load' : done ? 'reveal' : mine ? 'wait' : both && start ? 'play' : 'load';

  const clear = useCallback(() => {
    clips.current.forEach((c) => c.drop());
    clips.current.clear();
  }, []);
  useEffect(() => clear, [clear]);
  // a new game
  const was = useRef(round);
  useEffect(() => {
    if (was.current === round) return;
    was.current = round;
    clear();
    setStart(0);
    setN(0);
  }, [round, clear]);
  // on to the next one
  const next = st.winner === null ? st.now : st.last; // over: the last answer stays
  useEffect(() => {
    if (next === n || next < n) return;
    const id = setTimeout(
      () => {
        clips.current.get(n)?.drop();
        clips.current.delete(n);
        setStart(0);
        setN(next);
      },
      one?.skip ? 300 : REVEAL
    );
    return () => clearTimeout(id);
  }, [next, n, one?.skip]);

  // this one's sound, and the next one's while this is played
  const heard = one?.heard[me];
  useEffect(() => {
    if (!list || !playing) return;
    const get = (k: number) => {
      const q = list[k];
      if (!q) return undefined;
      let c = clips.current.get(k);
      if (!c) clips.current.set(k, (c = openClip(q.i, q.from)));
      return c;
    };
    let gone = false;
    const c = get(n);
    void c?.ready.then((ok) => {
      if (gone) return;
      if (heard == null) act({ k: `r${n}`, ok: ok ? 1 : 0 }, { any: true });
      if (ok) get(n + 1);
    });
    return () => {
      gone = true;
    };
  }, [list, n, playing, heard, act]);

  // both have it: off it goes
  const go = both && !mine && playing;
  useEffect(() => {
    if (!go) return;
    let gone = false;
    const c = clips.current.get(n);
    void c?.ready.then(() => {
      if (gone) return;
      c.play();
      setStart(Date.now());
    });
    return () => {
      gone = true;
    };
  }, [go, n]);
  const pick = useCallback(
    (i: number) => {
      if (!start) return;
      if (i >= 0) hapticTick();
      act({ k: `a${n}`, p: i, ms: Math.min(TIME, Date.now() - start) }, { any: true });
    },
    [act, n, start]
  );
  useEffect(() => {
    if (!start || mine || !playing) return;
    const id = setTimeout(() => pick(-1), Math.max(0, TIME - (Date.now() - start)));
    return () => clearTimeout(id);
  }, [start, mine, playing, pick]);
  // the song goes on until the answer has been seen
  useEffect(() => {
    if (!playing) clips.current.forEach((c) => c.stop());
  }, [playing]);
  useEffect(() => {
    if (done) hapticSnap();
  }, [done]);
  return { n, phase, mine, theirs, start, pick };
}

function Panel({ width, height, st, q, me, face0 }: { width: number; height: number; st: GuessState; q: Q; me: Side; face0: Side }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const item = st.list?.[q.n];
  const shown = q.phase === 'reveal';
  const two = width >= 440 && height < 470; // low window: two answers beside each other
  const answers = two ? 2 * 58 + 8 : 4 * 58 + 3 * 8;
  const pic = Math.max(64, Math.min(168, height - answers - 28 - 26 - 46));
  return (
    <View style={{ width, height, borderRadius: 22, overflow: 'hidden', padding: 14, justifyContent: 'center', gap: 12 }}>
      <FrostFill radius={22} />
      {item ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, height: pic, justifyContent: 'center' }}>
            {shown ? (
              <Animated.View entering={FadeIn.duration(200)}>
                <Image source={{ uri: `https://i.ytimg.com/vi/${item.i}/mqdefault.jpg` }} contentFit="cover" style={{ width: pic, height: pic, borderRadius: 12, backgroundColor: 'rgba(127,127,127,0.3)' }} />
              </Animated.View>
            ) : (
              <Disc size={pic} on={q.phase === 'play' || q.phase === 'wait'} />
            )}
          </View>
          <Clock key={`${q.n}.${q.start}`} start={q.start} on={q.phase === 'play' || q.phase === 'wait'} label={t('guess.nth', { n: Math.min(ASK, shown ? st.nth - 1 : st.nth), of: Math.min(ASK, st.list!.length) })} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {item.options.map((o, i) => {
              const good = shown && i === item.right;
              const bad = shown && !good && q.mine?.p === i;
              const off = q.phase !== 'play';
              const who = ([q.mine?.p === i && (shown || q.phase === 'wait') ? me : null, shown && q.theirs?.p === i ? ((1 - me) as Side) : null] as (Side | null)[]).filter((x): x is Side => x !== null);
              return (
                <Tap
                  key={`${q.n}.${i}`}
                  kind="button"
                  radius={14}
                  onPress={() => !off && q.pick(i)}
                  accessibilityLabel={q.phase === 'load' ? t('guess.load') : `${o.t} ${o.a}`}
                  accessibilityState={{ disabled: off, selected: q.mine?.p === i }}
                  style={[styles.answer, { width: two ? (width - 28 - 8) / 2 : '100%', borderColor: good ? '#4CD964' : bad ? '#FF6B61' : q.mine?.p === i ? c.accent : c.border, backgroundColor: good ? 'rgba(76,217,100,0.26)' : bad ? 'rgba(255,107,97,0.24)' : 'rgba(127,127,127,0.16)', opacity: shown && !good && !bad ? 0.5 : 1 }]}
                >
                  {q.phase === 'load' ? (
                    <View style={{ flex: 1, gap: 7 }}>
                      <View style={{ height: 11, width: '62%', borderRadius: 5, backgroundColor: c.border }} />
                      <View style={{ height: 9, width: '38%', borderRadius: 5, backgroundColor: c.border }} />
                    </View>
                  ) : (
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{o.t}</Text>
                      <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12.5 }}>{o.a}</Text>
                    </View>
                  )}
                  {who.map((s) => (
                    <Image key={s} source={FACES[faceOf(s, face0)]} style={{ width: 28, height: 28 }} />
                  ))}
                </Tap>
              );
            })}
          </View>
        </>
      ) : (
        <View style={{ alignItems: 'center', gap: 16 }}>
          <Disc size={Math.min(140, height * 0.4)} on={false} />
          {st.list ? null : <ActivityIndicator color={c.accent} />}
        </View>
      )}
    </View>
  );
}
function Disc({ size, on }: { size: number; on: boolean }) {
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!on || still) return;
    v.value = withRepeat(withTiming(v.get() + 360, { duration: 5200, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(v);
  }, [on, still, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.2)' }, st]}>
      <Image source={DISC} contentFit="contain" style={{ width: '100%', height: '100%' }} />
    </Animated.View>
  );
}
function Clock({ start, on, label }: { start: number; on: boolean; label: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const v = useSharedValue(1);
  useEffect(() => {
    if (!start || !on) return;
    const left = Math.max(0, TIME - (Date.now() - start));
    v.value = left / TIME;
    v.value = withTiming(0, { duration: left, easing: Easing.linear });
    return () => cancelAnimation(v);
  }, [start, on, v]);
  const st = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
      <View style={{ height: 8, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.3)', overflow: 'hidden' }}>
        <Animated.View style={[{ height: 8, backgroundColor: c.accent }, st]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { height: 58, borderRadius: 14, borderWidth: 2, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
