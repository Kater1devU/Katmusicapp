// A room for two (supabase/kat-games.sql). The database holds the game; this keeps a copy up to date: told by the other
// device over live.ts, and asking by itself now and then in case that line is down.
// Caro's moves are cells and the database is its referee. Every other game is a list of acts in the order they were made;
// both devices work out the same board from that list and the room's seed.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { log as note } from './applog';
import { cacheDel, cacheGet, cacheSet } from './db';
import { openLive, type Live } from './live';
import { call, CloudError, getPlace, getSession } from './sync/cloud';
import type { Rule } from '../screens/games/rules';

export type Side = 0 | 1;
export type Act<A = Record<string, unknown>> = { s: Side; a: A };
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
  seed: number;
  opts: Record<string, unknown>;
  acts: Act[];
};
type Answer = Room | { error: 'none' | 'full' };
export type RoomTrouble = 'none' | 'full' | 'offline' | 'tables' | 'login' | 'server' | 'old'; // old: a game that this version does not have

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
  return { ...r, seed: r.seed ?? 0, opts: r.opts ?? {}, acts: r.acts ?? [] }; // a database that still has the first script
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
export async function openPlay(game: string, name: string, face: Side, opts: Record<string, unknown>) {
  const r = await ask('kat_play_open', { game, name, face, opts });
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
// what was done here and is not confirmed yet. n: how much was on the board; -1: it may arrive at any time (then `k` in the
// act tells it apart from the others)
type Job = { round: number; n: number } & ({ cell: number } | { act: Record<string, unknown>; winner: 0 | 1 | 2 | null } | { end: 0 | 1 | 2 });
const count = (r: Room) => r.moves.length + r.acts.length;

export function useRoom(first: Room, onLost: (w: RoomTrouble) => void) {
  const [room, setRoom] = useState(first);
  const [mine, setMine] = useState<Job[]>([]);
  const [net, setNet] = useState<'ok' | 'offline'>('ok');
  const now = useRef(first);
  const jobs = useRef<Job[]>([]);
  const live = useRef<Live | null>(null);
  const lost = useRef(onLost);
  lost.current = onLost;
  const id = first.id;

  const keep = useCallback((next: Job[]) => {
    if (next.length === jobs.current.length && next.every((j, i) => j === jobs.current[i])) return;
    jobs.current = next;
    setMine(next);
  }, []);
  // an answer that is older than what is shown is not taken over
  const take = useCallback(
    (r: Room) => {
      setNet('ok');
      if (r.v < now.current.v) return;
      now.current = r;
      setRoom(r);
      keep(jobs.current.filter((j) => j.round === r.round && r.winner === null && (j.n < 0 || count(r) <= j.n)));
    },
    [keep]
  );
  const failed = useCallback((e: unknown) => {
    const w = why(e);
    if (w === 'none' || w === 'login') {
      if (w === 'none') forgetRoom();
      lost.current(w);
    } else setNet('offline');
  }, []);

  const send = useCallback(async () => {
    for (let j = jobs.current[0]; j; j = jobs.current[0]) {
      const at = { room: id, round: j.round };
      const r =
        'cell' in j ? await ask('kat_room_play', { ...at, n: j.n, cell: j.cell }) : 'act' in j ? await ask('kat_play_act', { ...at, n: j.n, act: j.act, ...(j.winner === null ? null : { winner: j.winner }) }) : await ask('kat_play_end', { ...at, winner: j.end });
      take(r);
      // answered is done with, also when it said no (the other one was quicker, or the game is over): the right board is shown
      keep(jobs.current.filter((x) => x !== j));
      live.current?.send('look');
    }
  }, [id, take, keep]);
  const busy = useRef(false);
  const look = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (jobs.current.length) await send(); // one that did not get through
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
      timer = setTimeout(round, missed ? 50 : live.current?.up() && !jobs.current.length ? SLOW : FAST);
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

  const add = useCallback(
    (j: Job) => {
      const alone = !jobs.current.length;
      keep([...jobs.current, j]);
      if (alone) send().catch(failed); // otherwise the one that is on its way takes it along
    },
    [keep, send, failed]
  );
  // Caro
  const play = useCallback(
    (cell: number) => {
      const r = now.current;
      if (jobs.current.length || r.winner !== null || !r.full || (r.starter + r.moves.length) % 2 !== r.me || r.moves.includes(cell)) return;
      add({ round: r.round, n: r.moves.length, cell });
    },
    [add]
  );
  // every other game. Whose turn it is, is for the game to know. any: both do something at once
  const act = useCallback(
    (a: Record<string, unknown>, o?: { winner?: 0 | 1 | 2 | null; any?: boolean }) => {
      const r = now.current;
      if (r.winner !== null || !r.full) return;
      const ahead = jobs.current.filter((j) => j.round === r.round && j.n >= r.acts.length).length; // two of mine in a row
      if (o?.any && (r.acts.some((x) => x.s === r.me && x.a.k === a.k) || jobs.current.some((j) => 'act' in j && j.act.k === a.k))) return;
      add({ round: r.round, n: o?.any ? -1 : r.acts.length + ahead, act: a, winner: o?.winner ?? null });
    },
    [add]
  );
  // the game is over and nobody has said so yet
  const finish = useCallback(
    (w: 0 | 1 | 2) => {
      const r = now.current;
      if (r.winner === null && !jobs.current.some((j) => 'end' in j)) add({ round: r.round, n: -1, end: w });
    },
    [add]
  );
  const ask2 = useCallback(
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
  const again = useCallback(() => ask2('kat_room_again'), [ask2]);
  const resign = useCallback(() => ask2('kat_room_resign'), [ask2]);
  const leave = useCallback(() => leaveRoom(id), [id]);
  // the board as it looks here: with what is still on its way
  const moves = useMemo(() => {
    const j = mine[0];
    return j && 'cell' in j && j.round === room.round && j.n === room.moves.length ? [...room.moves, j.cell] : room.moves;
  }, [room, mine]);
  const acts = useMemo(() => {
    const all = [...room.acts];
    for (const j of mine)
      if ('act' in j && j.round === room.round && (j.n < 0 ? !all.some((x) => x.s === room.me && x.a.k === j.act.k) : j.n === all.length)) all.push({ s: room.me, a: j.act });
    return all.length > room.acts.length ? all : room.acts;
  }, [room, mine]);
  return { room, moves, acts, waiting: mine.length > 0, net, play, act, finish, again, resign, leave };
}
export type Table = ReturnType<typeof useRoom>;
