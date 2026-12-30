// What every game's pages are made of: the round button with the title, cards, buttons, and the stage: the two players, the
// board in the largest size that fits, what is going on, and the buttons under it
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { Image } from 'expo-image';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useContentInsets } from '../../components/FloatingDock';
import { FrostFill } from '../../components/kit/FrostFill';
import { Tap } from '../../components/Tap';
import { Text } from '../../components/T';
import type { Side } from '../../data/rooms';
import { useT } from '../../i18n';
import { isLightBg } from '../../theme/accents';
import { useTheme } from '../../theme/ThemeProvider';
import { FACES, faceOf, GOLD, TINT } from './look';

export type StageProps = {
  title: string;
  sub?: string;
  onBack: () => void;
  names: [string, string];
  here?: [boolean, boolean];
  you?: Side;
  score: [number, number]; // games won
  now?: [number, number]; // what counts in this game (pairs, points): shown large, with the games won below the name
  face0: Side;
  side: Side | null; // whose turn it is
  over: boolean;
  status: string;
  bad?: boolean;
  shape?: number; // the board's width for each point of its height
  most?: number; // its largest width
  high?: number; // without a shape: its largest height
  board: (width: number, height: number) => React.ReactNode;
  confirm?: { label: string; off: boolean; press: () => void } | null; // a phone's "play here"
  again?: { label: string; off?: boolean; press: () => void } | null;
  onResign?: (() => void) | null;
  onUndo?: (() => void) | null;
  onLeave?: (() => void) | null;
};
export function Stage(p: StageProps) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 3500);
    return () => clearTimeout(id);
  }, [sure]);
  const top = pad.top + 8;
  const light = isLightBg(c.bg);
  const tall = Math.max(200, box.h - top - 42 - 74 - 116 - pad.bottom - 12);
  const w = Math.floor(Math.max(200, Math.min(box.w - 20, p.shape ? tall * p.shape : box.w, p.most ?? 860)));
  const h = p.shape ? Math.round(w / p.shape) : Math.min(tall, p.high ?? tall);
  const wide = Math.min(box.w || 1, Math.max(w, 340) + 20);
  const note = (s: Side) => [p.you === s ? t('caro.you') : null, p.now ? t('games.won', { n: p.score[s] }) : null].filter(Boolean).join(' · ') || null;
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: top }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box.w > 0 && (
        <View style={{ width: wide, paddingHorizontal: 10 }}>
          <Head title={p.title} onBack={p.onBack} sub={p.sub} />
          <View style={{ flexDirection: 'row', gap: 10, height: 58, marginVertical: 8 }}>
            {([0, 1] as const).map((s) => (
              <Player key={s} name={p.names[s]} note={note(s)} face={faceOf(s, p.face0)} score={(p.now ?? p.score)[s]} on={p.side === s} here={p.here?.[s]} flip={s === 1} />
            ))}
          </View>
        </View>
      )}
      {box.w > 0 && p.board(w, h)}
      <View style={{ width: wide, paddingHorizontal: 10, paddingTop: 10, gap: 10 }}>
        <View style={{ alignSelf: 'center', maxWidth: '100%', height: 34, borderRadius: 17, paddingHorizontal: 18, justifyContent: 'center', overflow: 'hidden' }}>
          <FrostFill radius={17} />
          <Animated.View key={p.status} entering={FadeIn.duration(160)}>
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ color: p.bad ? (light ? '#C62828' : '#FF8A80') : p.over ? (light ? '#9A5B00' : GOLD) : c.text, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{p.status}</Text>
          </Animated.View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', minHeight: 46 }}>
          {p.again ? <Big label={p.again.label} icon="refresh" off={p.again.off} onPress={p.again.press} style={{ flex: 1, maxWidth: 360 }} /> : null}
          {!p.again && p.confirm ? <Big label={p.confirm.label} off={p.confirm.off} onPress={p.confirm.press} style={{ flex: 1 }} /> : null}
          {p.onLeave ? <Big label={t('caro.leave')} plain onPress={p.onLeave} /> : null}
          {p.onUndo ? <Big label={t('caro.undo')} plain onPress={p.onUndo} /> : null}
          {p.onResign ? <Big label={t(sure ? 'caro.sure' : 'caro.resign')} plain onPress={() => (sure ? (setSure(false), p.onResign?.()) : setSure(true))} /> : null}
        </View>
      </View>
    </View>
  );
}

function Player({ name, note, face, score, on, here, flip }: { name: string; note: string | null; face: Side; score: number; on: boolean; here?: boolean; flip: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{ flex: 1, flexDirection: flip ? 'row-reverse' : 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9, borderRadius: 14, borderWidth: 2, borderColor: on ? TINT[face] : 'transparent', overflow: 'hidden' }}>
      <FrostFill radius={14} />
      <View>
        <Image source={FACES[face]} style={{ width: 38, height: 38 }} />
        {here === undefined ? null : <View style={{ position: 'absolute', right: -2, bottom: -2, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: '#1A1426', backgroundColor: here ? '#4CD964' : '#8A8594' }} />}
      </View>
      <View style={{ flex: 1, alignItems: flip ? 'flex-end' : 'flex-start' }}>
        <Text numberOfLines={1} style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{name}</Text>
        {note ? <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12 }}>{note}</Text> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 23, fontWeight: '900' }}>{score}</Text>
    </View>
  );
}
export function Head({ title, sub, onBack }: { title: string; sub?: string; onBack: () => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: 42 }}>
      <Tap kind="button" radius={21} onPress={onBack} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.circle}>
        <FrostFill radius={21} />
        <Ionicons name="chevron-back" size={22} color={c.text} />
      </Tap>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <View style={{ height: 42, borderRadius: 21, paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', maxWidth: '96%' }}>
          <FrostFill radius={21} />
          <Text numberOfLines={1} style={{ color: c.text, fontSize: sub ? 15 : 18, lineHeight: sub ? 19 : 24, fontWeight: '800' }}>{title}</Text>
          {sub ? <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12, lineHeight: 15, fontWeight: '600' }}>{sub}</Text> : null}
        </View>
      </View>
      <View style={{ width: 42 }} />
    </View>
  );
}export function Card({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ borderRadius: 22, padding: 16, gap: 12, overflow: 'hidden' }}>
      <FrostFill radius={22} />
      {children}
    </View>
  );
}export function Big({ label, onPress, icon, plain, off, busy, style }: { label: string; onPress: () => void; icon?: React.ComponentProps<typeof Ionicons>['name']; plain?: boolean; off?: boolean; busy?: boolean; style?: object }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const ink = plain ? c.text : c.onAccent;
  return (
    <Tap kind="button" radius={14} disabled={off || busy} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.big, { backgroundColor: plain ? undefined : c.accent, opacity: off ? 0.5 : 1 }, style]}>
      {plain ? (
        <>
          <FrostFill radius={14} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 14, backgroundColor: 'rgba(127,127,127,0.24)' }]} />
        </>
      ) : null}
      {busy ? <ActivityIndicator color={ink} /> : icon ? <Ionicons name={icon} size={19} color={ink} /> : null}
      <Text numberOfLines={1} style={{ color: ink, fontSize: 15, fontWeight: '800', flexShrink: 1 }}>{label}</Text>
    </Tap>
  );
}
export function Awake() {
  useKeepAwake('caro', { suppressDeactivateWarnings: true });
  return null;
}

export const styles = StyleSheet.create({
  circle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  h: { fontSize: 17, fontWeight: '800' },
  chip: { paddingHorizontal: 14, height: 40, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center' },
  code: { flex: 1, minWidth: 0, height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 18, fontWeight: '800', paddingVertical: 0 },
  big: { height: 46, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
