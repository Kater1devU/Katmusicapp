// A room for two (supabase/kat-games.sql). The database holds the board and decides; this keeps a copy up to date: told by
// the other device over live.ts, and asking by itself now and then in case that line is down.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { log as note } from './applog';
import { cacheDel, cacheGet, cacheSet } from './db';
import { openLive, type Live } from './live';
import { call, CloudError, getPlace, getSession } from './sync/cloud';
import type { Rule } from '../screens/games/rules';

export type Room = {
  id: string;
  code: string;
  game: string;
  rule: Rule;
  me: 0 | 1;
  names: [string, string];
  full: boolean;
  face0: 0 | 1;
  round: number;
  starter: 0 | 1;
  moves: number[];
  winner: 0 | 1 | 2 | null;
  how: 'line' | 'resign' | 'draw' | null;
  line: number[] | null;
  score: [number, number];
  again: number; // who asked for another game: 1, 2
  gone: number; // who left: 1, 2
  v: number;
  away: number; // seconds since the other one's device was last heard of
};
type Answer = Room | { error: 'none' | 'full' };
export type RoomTrouble = 'none' | 'full' | 'offline' | 'tables' | 'login' | 'server';

export class RoomError extends Error {
  constructor(public why: RoomTrouble) {
    super(why);
  }
}
const why = (e: unknown): RoomTrouble => {
  if (e instanceof RoomError) return e.why;
  if (e instanceof CloudError) return e.why === 'offline' || e.why === 'tables' ? e.why : e.why === 'expired' ? 'login' : 'server';
  return 'server';
};
async function ask(fn: string, args: Record<string, unknown>): Promise<Room> {
  let r: Answer;
  try {
    r = await call<Answer>(fn, args);
  } catch (e) {
    const w = why(e);
    if (w !== 'offline') note('ui', `room: ${fn} failed: ${String((e as Error)?.message ?? e).slice(0, 160)} · src/data/rooms.ts`);
    throw new RoomError(w);
  }
  if ('error' in r) throw new RoomError(r.error);
  return r;
}

// the room that was open last, to go back to it
const LAST = 'games.room';
export const lastRoom = () => cacheGet<string>(LAST)?.value ?? null;
const remember = (id: string | null) => (id ? cacheSet(LAST, id) : cacheDel(LAST));
export const canPlayOnline = () => !!getPlace() && !!getSession();

export async function openRoom(name: string, rule: Rule, face: 0 | 1) {
  const r = await ask('kat_room_open', { name, rule, face });
  remember(r.id);
  return r;
}
export async function joinRoom(code: string, name: string) {
  const r = await ask('kat_room_join', { code, name });
  remember(r.id);
  void hail(r.id);
  return r;
}
export const peekRoom = (id: string) => ask('kat_room_state', { room: id });
export async function leaveRoom(id: string) {
  remember(null);
  await call('kat_room_leave', { room: id }).catch(() => {});
  void hail(id);
}
export const forgetRoom = () => remember(null);
const topicOf = (id: string) => `kat-room-${id}`;
// tells the other one that somebody came in or left, when the page's own line is not up
async function hail(id: string) {
  const l: Live = openLive(topicOf(id), () => {}, (up) => {
    if (!up) return;
    l.send('look');
    setTimeout(() => l.close(), 500);
  });
  setTimeout(() => l.close(), 8000);
}

const FAST = 2000; // without the line: asks this often
const SLOW = 9000; // with it: only so that the other sees that somebody is there
type Move = { round: number; n: number; cell: number };

export function useRoom(first: Room, onLost: (w: RoomTrouble) => void) {
  const [room, setRoom] = useState(first);
  const [mine, setMine] = useState<Move | null>(null); // played here, not yet confirmed
  const [net, setNet] = useState<'ok' | 'offline'>('ok');
  const now = useRef(first);
  const move = useRef<Move | null>(null);
  const live = useRef<Live | null>(null);
  const lost = useRef(onLost);
  lost.current = onLost;
  const id = first.id;

  // an answer that is older than what is shown is not taken over
  const take = useCallback((r: Room) => {
    setNet('ok');
    if (r.v < now.current.v) return;
    now.current = r;
    setRoom(r);
    const m = move.current;
    if (m && (r.round !== m.round || r.moves.length > m.n || r.winner !== null)) {
      move.current = null;
      setMine(null);
    }
  }, []);
  const failed = useCallback((e: unknown) => {
    const w = why(e);
    if (w === 'none' || w === 'login') {
      if (w === 'none') forgetRoom();
      lost.current(w);
    } else setNet('offline');
  }, []);

  const busy = useRef(false);
  const send = useCallback(async () => {
    const m = move.current;
    if (!m) return;
    const r = await ask('kat_room_play', { room: id, round: m.round, n: m.n, cell: m.cell });
    take(r);
    // it said no (the other one was quicker, or the game is over): the right board is shown
    if (move.current === m) {
      move.current = null;
      setMine(null);
    }
    live.current?.send('look');
  }, [id, take]);
  const look = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (move.current) await send(); // one that did not get through
      else take(await peekRoom(id));
    } catch (e) {
      failed(e);
    } finally {
      busy.current = false;
    }
  }, [id, send, take, failed]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let over = false;
    let missed = false; // told while an answer was still on its way: asked once more
    const round = async () => {
      if (over) return;
      if (AppState.currentState !== 'background') await look();
      if (over) return;
      clearTimeout(timer);
      timer = setTimeout(round, missed ? 50 : live.current?.up() && !move.current ? SLOW : FAST);
      missed = false;
    };
    live.current = openLive(
      topicOf(id),
      () => {
        if (busy.current) missed = true;
        else void round();
      },
      () => void round()
    );
    void round();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void round());
    return () => {
      over = true;
      clearTimeout(timer);
      sub.remove();
      live.current?.close();
      live.current = null;
    };
  }, [id, look]);

  const play = useCallback(
    (cell: number) => {
      const r = now.current;
      if (move.current || r.winner !== null || !r.full || (r.starter + r.moves.length) % 2 !== r.me || r.moves.includes(cell)) return;
      const m = { round: r.round, n: r.moves.length, cell };
      move.current = m;
      setMine(m);
      send().catch(failed);
    },
    [send, failed]
  );
  const act = useCallback(
    async (fn: 'kat_room_again' | 'kat_room_resign') => {
      try {
        take(await ask(fn, { room: id, round: now.current.round }));
        live.current?.send('look');
      } catch (e) {
        failed(e);
      }
    },
    [id, take, failed]
  );
  const again = useCallback(() => act('kat_room_again'), [act]);
  const resign = useCallback(() => act('kat_room_resign'), [act]);
  const leave = useCallback(() => leaveRoom(id), [id]);
  const moves = mine && mine.round === room.round && mine.n === room.moves.length ? [...room.moves, mine.cell] : room.moves;
  return { room, moves, waiting: !!mine, net, play, again, resign, leave };
}
