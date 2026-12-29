// A line between devices: Supabase's Realtime "broadcast", spoken directly (the app has no Supabase library). It only
// carries "something changed, look again": what is true is in the database, so a message that gets lost costs a moment, never
// a move. The topic's name is the room's secret id, known to its two players only.
import { log as note } from './applog';
import { getPlace } from './sync/cloud';

export type Live = { send(event: string): void; close(): void; up(): boolean };
const WAIT = [1000, 2000, 5000, 10000];

export function openLive(topic: string, heard: (event: string) => void, changed: (up: boolean) => void): Live {
  const name = `realtime:${topic}`;
  let ws: WebSocket | null = null;
  let up = false;
  let ended = false;
  let tries = 0;
  let ref = 0;
  let join = '';
  let beat: ReturnType<typeof setInterval> | null = null;
  let later: ReturnType<typeof setTimeout> | null = null;
  let answered = true;
  let told = false;
  const set = (v: boolean) => {
    if (up === v) return;
    up = v;
    changed(v);
  };
  const push = (t: string, event: string, payload: unknown, joinRef?: string) => {
    if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), ...(joinRef ? { join_ref: joinRef } : null) }));
  };
  const drop = () => {
    if (beat) clearInterval(beat);
    beat = null;
    const old = ws;
    ws = null;
    set(false);
    if (old) {
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      try {
        old.close();
      } catch {}
    }
  };
  const again = (why: string) => {
    drop();
    if (ended || later) return;
    if (!told) note('ui', `live: line lost (${why}), trying again · src/data/live.ts`);
    told = true;
    later = setTimeout(
      () => {
        later = null;
        start();
      },
      WAIT[Math.min(tries++, WAIT.length - 1)]
    );
  };
  function start() {
    const p = getPlace();
    if (ended || !p) return;
    try {
      ws = new WebSocket(`${p.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(p.key)}&vsn=1.0.0`);
    } catch (e) {
      return again(String(e));
    }
    ws.onopen = () => {
      // without the person's token: a line opened with the public key lives 24 hours, one with a token ends with it (1 hour)
      join = String(ref + 1);
      push(name, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '', enabled: false }, postgres_changes: [], private: false } }, join);
      answered = true;
      beat = setInterval(() => {
        if (!answered) return again('no answer');
        answered = false;
        push('phoenix', 'heartbeat', {});
      }, 25000);
    };
    ws.onmessage = (m) => {
      let d: { topic?: string; event?: string; ref?: string; payload?: { status?: string; event?: string; response?: unknown } };
      try {
        d = JSON.parse(String(m.data));
      } catch {
        return;
      }
      answered = true; // anything at all: it is alive
      if (d.topic !== name) return;
      if (d.event === 'phx_reply' && d.ref === join) {
        if (d.payload?.status !== 'ok') return again(`refused: ${JSON.stringify(d.payload?.response ?? '').slice(0, 120)}`);
        tries = 0;
        if (told) note('ui', 'live: line is back');
        told = false;
        set(true);
      } else if (d.event === 'broadcast') heard(d.payload?.event ?? '');
      else if (d.event === 'phx_error' || d.event === 'phx_close') again(d.event);
    };
    ws.onerror = () => again('error');
    ws.onclose = () => again('closed');
  }
  start();
  return {
    send: (event) => push(name, 'broadcast', { type: 'broadcast', event, payload: {} }, join),
    up: () => up,
    close() {
      ended = true;
      if (later) clearTimeout(later);
      push(name, 'phx_leave', {}, join);
      drop();
    },
  };
}
