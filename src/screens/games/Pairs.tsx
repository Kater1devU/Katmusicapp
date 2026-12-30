// Find the pairs: the cards lie in the same places on both devices (rules: pairs.ts)
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { hapticTick } from '../../components/haptics';
import { Tap } from '../../components/Tap';
import type { Act, Side } from '../../data/rooms';
import { useT } from '../../i18n';
import { faceOf, TINT } from './look';
import { deckOf, pairsState, TALL, WIDE, type PairsState } from './pairs';
import { Stage } from './parts';
import { useHere, useSeat, type HereProps, type OnlineProps } from './seat';

const PICTURES = [
  require('../../../assets/games/p00.webp'), require('../../../assets/games/p01.webp'), require('../../../assets/games/p02.webp'), require('../../../assets/games/p03.webp'), require('../../../assets/games/p04.webp'),
  require('../../../assets/games/p05.webp'), require('../../../assets/games/p06.webp'), require('../../../assets/games/p07.webp'), require('../../../assets/games/p08.webp'), require('../../../assets/games/p09.webp'),
  require('../../../assets/games/p10.webp'), require('../../../assets/games/p11.webp'), require('../../../assets/games/p12.webp'), require('../../../assets/games/p13.webp'), require('../../../assets/games/p14.webp'),
];
const BACK = require('../../../assets/games/back.webp');
const LOOK = 1300; // two different cards stay open this long, for both to see

// after two different cards nobody turns one over until those have been seen
function useMissed(st: PairsState, n: number) {
  const [seen, setSeen] = useState(n); // what was missed before the page was opened is closed already
  const fresh = !!st.missed && seen !== n;
  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(() => setSeen(n), LOOK);
    return () => clearTimeout(id);
  }, [fresh, n]);
  return fresh ? st.missed : null;
}

export function PairsOnline(p: OnlineProps) {
  const t = useT();
  const { room, acts, act } = p.table;
  const seat = useSeat(p);
  const deck = useMemo(() => deckOf(room.seed), [room.seed]);
  const st = useMemo(() => pairsState(acts, deck, room.starter), [acts, deck, room.starter]);
  const missed = useMissed(st, acts.length);
  const mine = seat.playing && st.winner === null && st.turn === seat.me;
  return (
    <Stage
      {...seat.stage}
      now={st.found}
      side={room.winner === null && st.winner === null ? st.turn : null}
      status={seat.status ?? (missed ? t('pairs.missed') : mine ? t(st.open === null ? 'pairs.first' : 'pairs.second') : seat.waitFor(t('pairs.theirs', { name: seat.other })))}
      shape={WIDE / TALL}
      board={(w) => <Cards key={room.round} width={w} deck={deck} st={st} missed={missed} face0={room.face0} can={mine && !missed} onTurn={(c) => act({ c }, { winner: pairsState([...acts, { s: seat.me, a: { c } } as Act], deck, room.starter).winner })} />}
    />
  );
}
export function PairsHere(p: HereProps) {
  const t = useT();
  const h = useHere(p);
  const deck = useMemo(() => deckOf(h.seed), [h.seed]);
  const st = useMemo(() => pairsState(h.acts, deck, h.starter), [h.acts, deck, h.starter]);
  const missed = useMissed(st, h.acts.length);
  return (
    <Stage
      {...h.stage(st.winner)}
      now={st.found}
      side={st.winner === null ? st.turn : null}
      status={missed ? t('pairs.missed') : h.say(st.winner, st.turn)}
      shape={WIDE / TALL}
      board={(w) => <Cards key={h.seed} width={w} deck={deck} st={st} missed={missed} face0={p.face} can={st.winner === null && !missed} onTurn={(c) => h.add(st.turn, { c }, pairsState([...h.acts, { s: st.turn, a: { c } }], deck, h.starter).winner)} />}
    />
  );
}

type CardsProps = { width: number; deck: number[]; st: PairsState; missed: [number, number] | null; face0: Side; can: boolean; onTurn: (c: number) => void };
function Cards({ width, deck, st, missed, face0, can, onTurn }: CardsProps) {
  const cell = width / WIDE;
  return (
    <View style={{ width, height: cell * TALL, flexDirection: 'row', flexWrap: 'wrap' }}>
      {deck.map((pic, i) => {
        const o = st.owner[i];
        const up = o !== null || st.open === i || !!missed?.includes(i);
        return <Card key={i} n={i} size={cell} pic={PICTURES[pic]} up={up} tint={o === null ? null : TINT[faceOf(o, face0)]} can={can && !up} onTurn={onTurn} />;
      })}
    </View>
  );
}
const Card = React.memo(function Card({ n, size, pic, up, tint, can, onTurn }: { n: number; size: number; pic: number; up: boolean; tint: string | null; can: boolean; onTurn: (c: number) => void }) {
  const t = useT();
  const v = useSharedValue(up ? 1 : 0); // 0: its back, 1: its picture
  useEffect(() => {
    v.value = withTiming(up ? 1 : 0, { duration: 240 });
  }, [up, v]);
  const turn = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.03, Math.abs(1 - 2 * v.value)) }] }));
  const front = useAnimatedStyle(() => ({ opacity: v.value > 0.5 ? 1 : 0 }));
  const press = useCallback(() => {
    if (!can) return;
    hapticTick();
    onTurn(n);
  }, [can, n, onTurn]);
  const gap = Math.max(3, size * 0.045);
  return (
    <Tap kind="card" radius={6} onPress={press} accessibilityLabel={t('pairs.card', { n: n + 1 })} accessibilityState={{ disabled: !can, expanded: up }} style={{ width: size, height: size, padding: gap }}>
      <Animated.View style={[{ flex: 1 }, turn]}>
        <Image source={BACK} contentFit="fill" style={{ width: '100%', height: '100%' }} />
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, front]}>
          <Image source={pic} contentFit="fill" style={{ width: '100%', height: '100%', opacity: tint ? 0.62 : 1 }} />
          {tint ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: Math.max(3, size * 0.06), borderColor: tint, borderRadius: 3 }} /> : null}
        </Animated.View>
      </Animated.View>
    </Tap>
  );
});
