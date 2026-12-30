// What a game needs to know about the two at the table: online (useSeat, on top of data/rooms.ts), or both at this device
// (useHere)
import { useCallback, useEffect, useRef, useState } from 'react';
import { hapticSnap } from '../../components/haptics';
import type { Act, Side, Table } from '../../data/rooms';
import { useT } from '../../i18n';
import type { StageProps } from './parts';

type Common = Pick<StageProps, 'title' | 'onBack' | 'names' | 'here' | 'you' | 'score' | 'face0' | 'over' | 'bad' | 'again' | 'onResign' | 'onLeave'>;
export type OnlineProps = { table: Table; onBack: () => void };
export type HereProps = { choice: string; face: Side; onBack: () => void };

export function useSeat({ table, onBack }: OnlineProps) {
  const t = useT();
  const { room, net, again, resign, leave } = table;
  const { me } = room;
  const other = room.names[1 - me] || t('caro.other');
  const left = (room.gone & (me ? 1 : 2)) !== 0;
  const asked = (room.again & (me ? 2 : 1)) !== 0;
  const theyAsk = (room.again & (me ? 1 : 2)) !== 0;
  // felt, not only seen: the other one has done something
  const n = room.moves.length + room.acts.length;
  const byThem = room.moves.length ? (room.starter + n) % 2 === me : room.acts[n - 1]?.s === 1 - me;
  const was = useRef(n);
  useEffect(() => {
    if (n > was.current && byThem) hapticSnap();
    was.current = n;
  }, [n, byThem]);
  const near = !left && room.away <= 25;
  const status =
    net === 'offline'
      ? t('caro.offline')
      : room.winner === 2
        ? t('games.draw')
        : room.winner === me
          ? t(room.how === 'resign' ? 'caro.wonResign' : 'caro.won', { name: other })
          : room.winner !== null
            ? t(room.how === 'resign' ? 'caro.lostResign' : 'caro.lost', { name: other })
            : left
              ? t('caro.left', { name: other })
              : null; // the game goes on: it says itself what is up
  const stage: Common = {
    title: t('caro.roomN', { code: room.code }),
    onBack,
    names: [room.names[0], room.names[1]],
    here: me === 0 ? [true, near] : [near, true],
    you: me,
    score: room.score,
    face0: room.face0,
    over: room.winner !== null,
    bad: net === 'offline',
    again: room.winner === null || left ? null : { label: asked ? t('caro.asked', { name: other }) : theyAsk ? t('caro.againYes', { name: other }) : t('caro.again'), off: asked, press: again },
    onResign: room.winner === null && n > 0 && !left ? resign : null,
    onLeave: left ? () => void leave().then(onBack) : null,
  };
  return { me, other, playing: room.winner === null && !left, away: !near, status, stage, waitFor: (mine: string) => (near ? mine : t('caro.away', { name: other })) };
}

const dice = () => Math.floor(Math.random() * 2147483647);
export function useHere({ face, onBack }: HereProps) {
  const t = useT();
  const [acts, setActs] = useState<Act[]>([]);
  const [starter, setStarter] = useState<Side>(0);
  const [seed, setSeed] = useState(dice);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const names: [string, string] = [t(face ? 'caro.boy' : 'caro.girl'), t(face ? 'caro.girl' : 'caro.boy')];
  const add = useCallback((s: Side, a: Record<string, unknown>, winner: 0 | 1 | 2 | null) => {
    setActs((l) => [...l, { s, a }]);
    if (winner === 0 || winner === 1) setScore((v) => (winner === 0 ? [v[0] + 1, v[1]] : [v[0], v[1] + 1]));
  }, []);
  const undo = useCallback(() => setActs((l) => l.slice(0, -1)), []);
  const again = () => {
    setActs([]);
    setSeed(dice());
    setStarter((s) => (1 - s) as Side);
  };
  const say = (winner: 0 | 1 | 2 | null, turn: Side) => (winner === 2 ? t('games.draw') : winner !== null ? t('caro.wins', { name: names[winner] }) : t('caro.turnOf', { name: names[turn] }));
  const stage = (winner: 0 | 1 | 2 | null): Common => ({ title: t('caro.one'), onBack, names, score, face0: face, over: winner !== null, again: winner === null ? null : { label: t('caro.again'), press: again } });
  return { acts, starter, seed, names, add, undo, say, stage };
}
