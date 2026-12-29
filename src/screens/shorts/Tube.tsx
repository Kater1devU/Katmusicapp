// Shorts in full sharpness on a computer (29/12, Kat: "is there a way to get 1080"). YouTube gives other apps its 360p file
// only; sharper ones are for its own player. So this is YouTube's own page, as in a browser, in a pane of its own process
// (desktop/main.js says what it may do). It picks the sharpness itself. Nothing of Kat lies over it, and nothing in it is
// changed: advertisements, comments and its search are YouTube's
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { log as note } from '../../data/applog';
import { useT } from '../../i18n';
import { useEntered } from '../../nav/SwipeBack';
import { Message, styles, Top } from './parts';
import { saveTopic, startTopic, type Topic } from './topics';
import type { Turns } from './turns';

type Guest = HTMLElement & { executeJavaScript(code: string): Promise<unknown>; loadURL(u: string): Promise<void>; reload(): void; focus(): void };
const HOME = 'https://www.youtube.com/shorts';
// a topic: YouTube's own search with its "Shorts" filter, the first of it is a click away
const pageOf = (x: Topic) => (x.queries.length ? `https://www.youtube.com/results?search_query=${encodeURIComponent(x.queries[0])}&sp=EgIQCQ%253D%253D` : HOME);
const STOP = '(()=>{let n=0;for(const v of document.querySelectorAll("video"))if(!v.paused){v.pause();v.__kat=1;n++}return n})()';
const GO = '(()=>{for(const v of document.querySelectorAll("video"))if(v.__kat){v.__kat=0;v.play().catch(()=>{})}})()';

export function Tube({ turns, covered, onQuality, onBack, toast }: { turns: Turns; covered: boolean; onQuality: () => void; onBack: () => void; toast: (m: string) => void }) {
  const t = useT();
  const entered = useEntered();
  const [topic, setTopic] = useState<Topic>(startTopic);
  const [state, setState] = useState<'loading' | 'on' | 'failed'>('loading');
  const box = useRef<Guest | null>(null);
  const first = useRef(pageOf(topic));
  const alive = useRef(false); // it takes orders only once its page is there
  const cb = useRef({ turns, toast });
  cb.current = { turns, toast };
  const tell = useCallback((code: string) => void (alive.current && box.current?.executeJavaScript(code).catch(() => {})), []);

  useEffect(() => {
    const g = box.current;
    if (!g) return;
    const t0 = Date.now();
    const offs = Object.entries({
      'dom-ready': () => {
        if (!alive.current) note('music', `shorts: YouTube's page is there after ${Date.now() - t0} ms`);
        alive.current = true;
        setState('on');
        g.focus(); // ↑ ↓ and space are its own from here on
      },
      'did-fail-load': (e: any) => {
        if (!e.isMainFrame || e.errorCode === -3) return; // -3: given up for another page
        note('music', `shorts: YouTube's page did not load: ${e.errorCode} ${e.errorDescription}`);
        setState('failed');
      },
      'render-process-gone': () => setState('failed'),
      'media-started-playing': () => cb.current.turns.videoStarted(),
      'will-navigate': (e: any) => /^https:\/\/accounts\.google\./.test(e.url) && cb.current.toast(t('shorts.noLogin')),
    }).map(([k, f]) => {
      g.addEventListener(k, f as EventListener);
      return () => g.removeEventListener(k, f as EventListener);
    });
    return () => {
      alive.current = false;
      offs.forEach((f) => f());
    };
  }, [entered]); // eslint-disable-line react-hooks/exhaustive-deps

  // a song was started, or nobody can see it: it waits
  const still = turns.paused || covered;
  useEffect(() => tell(still ? STOP : GO), [still, tell]);

  const pick = (next: Topic) => {
    setTopic(next);
    saveTopic(next.id);
    if (!box.current) return void (first.current = pageOf(next));
    setState('loading');
    box.current.loadURL(pageOf(next)).catch(() => {});
  };
  return (
    <View style={styles.page}>
      <View style={{ height: 56 }} />
      <View style={{ flex: 1, backgroundColor: '#0F0F0F' }}>
        {entered
          ? React.createElement('webview', {
              ref: box,
              src: first.current,
              partition: 'persist:youtube',
              allowpopups: 'true', // asked for so that the shell can send them to the ordinary browser
              webpreferences: 'autoplayPolicy=no-user-gesture-required',
              style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'inline-flex' },
            })
          : null}
        {state === 'loading' && (
          <View pointerEvents="none" style={[styles.middle, { backgroundColor: '#0F0F0F' }]}>
            <ActivityIndicator color="#FFFFFF" size="large" />
          </View>
        )}
        {state === 'failed' && (
          <View style={[styles.middle, { backgroundColor: '#0F0F0F' }]}>
            <Message
              icon="cloud-offline-outline"
              text={t('shorts.noPage')}
              button={t('shorts.retry')}
              onPress={() => {
                setState('loading');
                box.current?.loadURL(pageOf(topic)).catch(() => {});
              }}
            />
          </View>
        )}
      </View>
      <Top topic={topic} onPick={pick} onBack={onBack} top={0} sharp onQuality={onQuality} />
    </View>
  );
}
