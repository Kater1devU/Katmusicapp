// Caro, for data/rooms.ts's referee: a move is a cell
import React, { useEffect, useState } from 'react';
import { hapticTick } from '../../components/haptics';
import type { Side } from '../../data/rooms';
import { desktop } from '../../desktop/bridge';
import { useT } from '../../i18n';
import { CaroBoard } from './CaroBoard';
import { Stage, type StageProps } from './parts';
import { lineOf, N, type Rule } from './rules';
import { useHere, useSeat, type HereProps, type OnlineProps } from './seat';

export function CaroOnline(p: OnlineProps) {
  const t = useT();
  const { room, moves, waiting, play } = p.table;
  const seat = useSeat(p);
  const mine = seat.playing && !waiting && (room.starter + room.moves.length) % 2 === seat.me;
  return (
    <Board
      stage={seat.stage}
      rule={room.rule}
      moves={moves}
      starter={room.starter}
      line={room.line}
      turn={mine ? seat.me : null}
      status={seat.status ?? (mine ? t('caro.yours') : seat.waitFor(t('caro.theirs', { name: seat.other })))}
      onPlay={play}
    />
  );
}
export function CaroHere(p: HereProps) {
  const h = useHere(p);
  const rule = p.choice as Rule;
  const moves = h.acts.map((x) => x.a.c as number);
  const line = lineOf(moves, rule);
  const turn = ((h.starter + moves.length) % 2) as Side;
  const winner = line ? ((1 - turn) as Side) : moves.length === N * N ? 2 : null;
  return (
    <Board
      stage={{ ...h.stage(winner), onUndo: moves.length && winner === null ? h.undo : null }}
      rule={rule}
      moves={moves}
      starter={h.starter}
      line={line}
      turn={winner === null ? turn : null}
      status={h.say(winner, turn)}
      onPlay={(c) => h.add(turn, { c }, lineOf([...moves, c], rule) ? turn : null)}
    />
  );
}

type Props = { stage: Omit<StageProps, 'board' | 'side' | 'status'>; rule: Rule; moves: number[]; starter: Side; line: number[] | null; turn: Side | null; status: string; onPlay: (cell: number) => void };
function Board({ stage, rule, moves, starter, line, turn, status, onPlay }: Props) {
  const t = useT();
  const [aim, setAim] = useState<number | null>(null);
  useEffect(() => setAim(null), [moves.length, turn]);
  const play = (cell: number) => {
    setAim(null);
    hapticTick();
    onPlay(cell);
  };
  return (
    <Stage
      {...stage}
      sub={t(rule === 'open' ? 'caro.rule.open' : 'caro.rule.block2')}
      side={stage.over ? null : (((starter + moves.length) % 2) as Side)}
      status={status}
      shape={1}
      board={(w) => <CaroBoard size={w} moves={moves} starter={starter} face0={stage.face0} line={line} turn={turn} aim={aim} onAim={setAim} onPlay={play} />}
      confirm={!desktop && turn !== null ? { label: t(aim === null ? 'caro.aim' : 'caro.put'), off: aim === null, press: () => aim !== null && play(aim) } : null}
    />
  );
}
