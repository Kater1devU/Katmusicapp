// Caro (29/12, Kat): two people on two devices, joined by a short code; or both at one device. The rules and the rooms:
// games/rules.ts, data/rooms.ts, supabase/kat-games.sql. The music goes on meanwhile.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { Image } from 'expo-image';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useActionSheet } from '../../components/ActionSheet';
import { useContentInsets } from '../../components/FloatingDock';
import { FrostFill } from '../../components/kit/FrostFill';
import { copyText } from '../../components/PopKit';
import { Tap } from '../../components/Tap';
import { Text, TextInput } from '../../components/T';
import { hapticSnap, hapticTick } from '../../components/haptics';
import { cacheGet, cacheSet } from '../../data/db';
import { useProfile } from '../../data/profile';
import { canPlayOnline, forgetRoom, joinRoom, lastRoom, leaveRoom, openRoom, peekRoom, RoomError, useRoom, type Room, type RoomTrouble } from '../../data/rooms';
import { desktop } from '../../desktop/bridge';
import { useEscape } from '../../desktop/Keys';
import { useT, type StringKey } from '../../i18n';
import { useNav } from '../../nav/Nav';
import { useAnimatedBack } from '../../nav/SwipeBack';
import { isLightBg } from '../../theme/accents';
import { useTheme } from '../../theme/ThemeProvider';
import { CaroBoard, FACES, TINT } from './CaroBoard';
import { lineOf, N, type Rule } from './rules';

const RULE = 'games.rule';
const FACE = 'games.face';
const GOLD = '#FFD54A';
const say = (w: RoomTrouble): StringKey => `caro.err.${w}` as StringKey;

type Where = { at: 'lobby' } | { at: 'room'; room: Room } | { at: 'here'; rule: Rule; face: 0 | 1 };

export function CaroScreen() {
  const t = useT();
  const { pop } = useNav();
  const back = useAnimatedBack() ?? pop;
  const { toast } = useActionSheet();
  const [where, setWhere] = useState<Where>({ at: 'lobby' });
  const lobby = useCallback(() => setWhere({ at: 'lobby' }), []);
  // leaving the page keeps the seat: the lobby offers the way back in
  useEscape(!!desktop, back);
  if (where.at === 'room')
    return (
      <Online
        key={where.room.id}
        first={where.room}
        onBack={lobby}
        onLost={(w) => {
          toast(t(say(w)));
          lobby();
        }}
      />
    );
  if (where.at === 'here') return <Here rule={where.rule} face={where.face} onBack={lobby} />;
  return <Lobby onBack={back} onGo={setWhere} />;
}

// ---- making a room, or going into one
function Lobby({ onBack, onGo }: { onBack: () => void; onGo: (w: Where) => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const name = useProfile().name.slice(0, 24);
  const [rule, setRule] = useState<Rule>(() => cacheGet<Rule>(RULE)?.value ?? 'open');
  const [face, setFace] = useState<0 | 1>(() => cacheGet<0 | 1>(FACE)?.value ?? 1);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'' | 'open' | 'join' | 'back'>('');
  const [trouble, setTrouble] = useState<RoomTrouble | null>(null);
  const [old, setOld] = useState<Room | null>(null);
  const online = canPlayOnline();
  useEffect(() => {
    const id = online ? lastRoom() : null;
    if (!id) return;
    let gone = false;
    peekRoom(id).then(
      (r) => !gone && setOld(r),
      (e) => e instanceof RoomError && e.why === 'none' && forgetRoom()
    );
    return () => {
      gone = true;
    };
  }, [online]);
  const go = async (what: 'open' | 'join' | 'back', run: () => Promise<Room>) => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(what);
    setTrouble(null);
    try {
      onGo({ at: 'room', room: await run() });
    } catch (e) {
      setTrouble(e instanceof RoomError ? e.why : 'server');
      setBusy('');
    }
  };
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const pick = <T,>(key: string, set: (v: T) => void, v: T) => {
    set(v);
    cacheSet(key, v);
    hapticTick();
  };
  const chip = (on: boolean, label: string, press: () => void) => (
    <Tap kind="button" radius={12} onPress={press} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}2E` : 'transparent' }]}>
      <Text style={{ color: on ? c.text : c.textSecondary, fontSize: 14, fontWeight: '700' }}>{label}</Text>
    </Tap>
  );
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Head title={t('caro.title')} onBack={onBack} />
      {old && (
        <Card>
          <Text style={[styles.h, { color: c.text }]}>{old.full ? t('caro.with', { name: old.names[1 - old.me] || t('caro.other') }) : t('caro.roomOpen', { code: old.code })}</Text>
          {old.full && <Text style={{ color: c.textSecondary, fontSize: 14 }}>{t('caro.score', { a: old.score[old.me], b: old.score[1 - old.me] })}</Text>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <Big label={t('caro.goOn')} busy={busy === 'back'} onPress={() => go('back', () => joinRoom(old.code, name))} style={{ flex: 1 }} />
            <Big
              label={t('caro.leave')}
              plain
              onPress={() => {
                void leaveRoom(old.id);
                setOld(null);
              }}
            />
          </View>
        </Card>
      )}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '700' }}>{t('caro.piece')}</Text>
          {([0, 1] as const).map((f) => (
            <Tap key={f} kind="button" radius={12} onPress={() => pick(FACE, setFace, f)} accessibilityRole="radio" accessibilityState={{ checked: face === f }} accessibilityLabel={t(f ? 'caro.boy' : 'caro.girl')} style={{ padding: 4, borderRadius: 12, borderWidth: 2, borderColor: face === f ? c.accent : 'transparent', opacity: face === f ? 1 : 0.55 }}>
              <Image source={FACES[f]} style={{ width: 46, height: 46 }} />
            </Tap>
          ))}
        </View>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', marginTop: 2 }}>{t('caro.rule')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {chip(rule === 'open', t('caro.rule.open'), () => pick(RULE, setRule, 'open'))}
          {chip(rule === 'block2', t('caro.rule.block2'), () => pick(RULE, setRule, 'block2'))}
        </View>
        <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>{t(rule === 'open' ? 'caro.rule.openHint' : 'caro.rule.block2Hint')}</Text>
      </Card>
      <Card>
        <Text style={[styles.h, { color: c.text }]}>{t('caro.two')}</Text>
        {online ? (
          <>
            <Big label={t('caro.open')} icon="add-circle-outline" busy={busy === 'open'} onPress={() => go('open', () => openRoom(name, rule, face))} />
            <Text style={{ color: c.textSecondary, fontSize: 13, textAlign: 'center' }}>{t('caro.or')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                value={clean}
                onChangeText={setCode}
                onSubmitEditing={() => clean.length === 6 && go('join', () => joinRoom(clean, name))}
                placeholder={t('caro.code')}
                placeholderTextColor={c.textSecondary}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
                style={[styles.code, { color: c.text, borderColor: c.border, backgroundColor: 'rgba(0,0,0,0.16)', letterSpacing: clean ? 5 : 0 }]}
              />
              <Big label={t('caro.join')} busy={busy === 'join'} off={clean.length !== 6} onPress={() => go('join', () => joinRoom(clean, name))} />
            </View>
          </>
        ) : (
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>{t('caro.err.login')}</Text>
        )}
        {trouble && <Text accessibilityLiveRegion="polite" style={{ color: isLightBg(c.bg) ? '#C62828' : '#FF8A80', fontSize: 14, lineHeight: 20 }}>{t(say(trouble))}</Text>}
      </Card>
      <Card>
        <Text style={[styles.h, { color: c.text }]}>{t('caro.one')}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>{t('caro.oneHint')}</Text>
        <Big label={t('caro.start')} plain onPress={() => onGo({ at: 'here', rule, face })} />
      </Card>
    </ScrollView>
  );
}

// ---- two devices
function Online({ first, onBack, onLost }: { first: Room; onBack: () => void; onLost: (w: RoomTrouble) => void }) {
  const t = useT();
  const { room, moves, waiting, net, play, again, resign, leave } = useRoom(first, onLost);
  const { me } = room;
  const other = room.names[1 - me] || t('caro.other');
  const mine = room.full && room.winner === null && !waiting && (room.starter + room.moves.length) % 2 === me;
  const left = (room.gone & (me ? 1 : 2)) !== 0;
  const asked = (room.again & (me ? 2 : 1)) !== 0;
  const theyAsk = (room.again & (me ? 1 : 2)) !== 0;
  // felt, not only seen: the other one has played, or has come in
  const was = useRef({ n: room.moves.length, full: room.full });
  useEffect(() => {
    if (room.moves.length > was.current.n && (room.starter + room.moves.length) % 2 === me) hapticSnap();
    if (room.full && !was.current.full) hapticSnap();
    was.current = { n: room.moves.length, full: room.full };
  }, [room, me]);
  if (!room.full) return <Waiting room={room} net={net} onBack={onBack} onClose={() => void leave().then(onBack)} />;
  const status =
    net === 'offline'
      ? t('caro.offline')
      : room.winner === 2
        ? t('caro.draw')
        : room.winner === me
          ? t(room.how === 'resign' ? 'caro.wonResign' : 'caro.won', { name: other })
          : room.winner !== null
            ? t(room.how === 'resign' ? 'caro.lostResign' : 'caro.lost', { name: other })
            : left
              ? t('caro.left', { name: other })
              : mine
                ? t('caro.yours')
                : room.away > 25
                  ? t('caro.away', { name: other })
                  : t('caro.theirs', { name: other });
  return (
    <>
    {/* a phone: thinking must not switch the screen off; nobody there for a while: it may */}
    {!desktop && room.away < 120 && !left && room.winner === null ? <Awake /> : null}
    <Table
      title={t('caro.roomN', { code: room.code })}
      onBack={onBack}
      names={[room.names[0], room.names[1]]}
      here={me === 0 ? [true, !left && room.away <= 25] : [!left && room.away <= 25, true]}
      you={me}
      score={room.score}
      rule={room.rule}
      moves={moves}
      starter={room.starter}
      face0={room.face0}
      line={room.line}
      over={room.winner !== null}
      turn={mine && !left ? me : null}
      status={status}
      bad={net === 'offline'}
      onPlay={play}
      again={room.winner === null || left ? null : { label: asked ? t('caro.asked', { name: other }) : theyAsk ? t('caro.againYes', { name: other }) : t('caro.again'), off: asked, press: again }}
      onResign={room.winner === null && room.moves.length > 0 && !left ? resign : null}
      onLeave={left ? () => void leave().then(onBack) : null}
    />
    </>
  );
}
function Awake() {
  useKeepAwake('caro', { suppressDeactivateWarnings: true });
  return null;
}

// ---- alone in the room: the code, large
function Waiting({ room, net, onBack, onClose }: { room: Room; net: 'ok' | 'offline'; onBack: () => void; onClose: () => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const { toast } = useActionSheet();
  const send = () => {
    if (!desktop) return void Share.share({ message: t('caro.invite', { code: room.code }) }).catch(() => {});
    void copyText(room.code).then((ok) => ok && toast(t('caro.copied')));
  };
  return (
    <ScrollView contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Head title={t('caro.title')} onBack={onBack} />
      <Card>
        <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>{t('caro.codeIs')}</Text>
        <Tap kind="button" radius={14} onPress={send} accessibilityLabel={`${t('caro.codeIs')} ${[...room.code].join(' ')}`} style={{ alignSelf: 'center', flexDirection: 'row', gap: 7, paddingVertical: 8 }}>
          {[...room.code].map((x, i) => (
            <View key={i} style={{ width: 42, height: 52, borderRadius: 9, borderWidth: 2, borderColor: '#3A2412', backgroundColor: '#B98A52', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#2A180A', fontSize: 27, fontWeight: '900' }}>{x}</Text>
            </View>
          ))}
        </Tap>
        <Big label={t(desktop ? 'caro.copy' : 'caro.share')} icon={desktop ? 'copy-outline' : 'share-social-outline'} onPress={send} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 6 }}>
          <ActivityIndicator color={c.accent} />
          <Text style={{ color: net === 'offline' ? (isLightBg(c.bg) ? '#C62828' : '#FF8A80') : c.text, fontSize: 15, fontWeight: '600' }}>{t(net === 'offline' ? 'caro.offline' : 'caro.wait')}</Text>
        </View>
        <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center' }}>{t('caro.how')}</Text>
      </Card>
      <Big label={t('caro.close')} plain onPress={onClose} />
    </ScrollView>
  );
}

// ---- both at this one
function Here({ rule, face, onBack }: { rule: Rule; face: 0 | 1; onBack: () => void }) {
  const t = useT();
  const [moves, setMoves] = useState<number[]>([]);
  const [starter, setStarter] = useState<0 | 1>(0);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const line = lineOf(moves, rule);
  const full = moves.length === N * N;
  const turn = ((starter + moves.length) % 2) as 0 | 1;
  const names: [string, string] = [t(face ? 'caro.boy' : 'caro.girl'), t(face ? 'caro.girl' : 'caro.boy')];
  const winner = line ? ((1 - turn) as 0 | 1) : null;
  return (
    <Table
      title={t('caro.one')}
      onBack={onBack}
      names={names}
      score={score}
      rule={rule}
      moves={moves}
      starter={starter}
      face0={face}
      line={line}
      over={!!line || full}
      turn={line || full ? null : turn}
      status={winner !== null ? t('caro.wins', { name: names[winner] }) : full ? t('caro.draw') : t('caro.turnOf', { name: names[turn] })}
      onPlay={(cell) => {
        const next = [...moves, cell];
        setMoves(next);
        if (lineOf(next, rule)) setScore((s) => (turn === 0 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]));
      }}
      onUndo={moves.length && !line ? () => setMoves((m) => m.slice(0, -1)) : null}
      again={
        line || full
          ? {
              label: t('caro.again'),
              press: () => {
                setMoves([]);
                setStarter((s) => (1 - s) as 0 | 1);
              },
            }
          : null
      }
      onResign={null}
    />
  );
}

// ---- the board with the two players over it
type TableProps = {
  title: string;
  onBack: () => void;
  names: [string, string];
  here?: [boolean, boolean];
  you?: 0 | 1;
  score: [number, number];
  rule: Rule;
  moves: number[];
  starter: 0 | 1;
  face0: 0 | 1;
  line: number[] | null;
  over: boolean;
  turn: 0 | 1 | null;
  status: string;
  bad?: boolean;
  onPlay: (cell: number) => void;
  again: { label: string; off?: boolean; press: () => void } | null;
  onResign: (() => void) | null;
  onUndo?: (() => void) | null;
  onLeave?: (() => void) | null;
};
function Table(p: TableProps) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [aim, setAim] = useState<number | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => setAim(null), [p.moves.length, p.turn]);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 3500);
    return () => clearTimeout(id);
  }, [sure]);
  const top = pad.top + 8;
  const light = isLightBg(c.bg);
  const bad = light ? '#C62828' : '#FF8A80';
  const won = light ? '#9A5B00' : GOLD;
  const size = Math.floor(Math.max(200, Math.min(box.w - 20, box.h - top - 42 - 74 - 116 - pad.bottom - 12, 860)));
  const side = p.over ? null : ((p.starter + p.moves.length) % 2) as 0 | 1;
  const play = (cell: number) => {
    setAim(null);
    hapticTick();
    p.onPlay(cell);
  };
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: top }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box.w > 0 && (
        <View style={{ width: Math.min(box.w, Math.max(size, 340) + 20), paddingHorizontal: 10 }}>
          <Head title={p.title} onBack={p.onBack} sub={t(p.rule === 'open' ? 'caro.rule.open' : 'caro.rule.block2')} />
          <View style={{ flexDirection: 'row', gap: 10, height: 58, marginVertical: 8 }}>
            {([0, 1] as const).map((s) => (
              <Player key={s} name={p.names[s]} you={p.you === s ? t('caro.you') : null} face={s === 0 ? p.face0 : ((1 - p.face0) as 0 | 1)} score={p.score[s]} on={side === s} here={p.here?.[s]} flip={s === 1} />
            ))}
          </View>
        </View>
      )}
      {box.w > 0 && <CaroBoard size={size} moves={p.moves} starter={p.starter} face0={p.face0} line={p.line} turn={p.turn} aim={aim} onAim={setAim} onPlay={play} />}
      <View style={{ width: Math.min(box.w || 1, Math.max(size, 340) + 20), paddingHorizontal: 10, paddingTop: 10, gap: 10 }}>
        <View style={{ alignSelf: 'center', maxWidth: '100%', height: 34, borderRadius: 17, paddingHorizontal: 18, justifyContent: 'center', overflow: 'hidden' }}>
          <FrostFill radius={17} />
          <Animated.View key={p.status} entering={FadeIn.duration(160)}>
            <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ color: p.bad ? bad : p.over ? won : c.text, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{p.status}</Text>
          </Animated.View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', minHeight: 46 }}>
          {p.again ? <Big label={p.again.label} icon="refresh" off={p.again.off} onPress={p.again.press} style={{ flex: 1, maxWidth: 360 }} /> : null}
          {!p.again && !desktop && p.turn !== null ? <Big label={t(aim === null ? 'caro.aim' : 'caro.put')} off={aim === null} onPress={() => aim !== null && play(aim)} style={{ flex: 1 }} /> : null}
          {p.onLeave ? <Big label={t('caro.leave')} plain onPress={p.onLeave} /> : null}
          {p.onUndo ? <Big label={t('caro.undo')} plain onPress={p.onUndo} /> : null}
          {p.onResign ? <Big label={t(sure ? 'caro.sure' : 'caro.resign')} plain onPress={() => (sure ? (setSure(false), p.onResign?.()) : setSure(true))} /> : null}
        </View>
      </View>
    </View>
  );
}

function Player({ name, you, face, score, on, here, flip }: { name: string; you: string | null; face: 0 | 1; score: number; on: boolean; here?: boolean; flip: boolean }) {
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
        {you ? <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12 }}>{you}</Text> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 23, fontWeight: '900' }}>{score}</Text>
    </View>
  );
}

function Head({ title, sub, onBack }: { title: string; sub?: string; onBack: () => void }) {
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
}
function Card({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ borderRadius: 22, padding: 16, gap: 12, overflow: 'hidden' }}>
      <FrostFill radius={22} />
      {children}
    </View>
  );
}
function Big({ label, onPress, icon, plain, off, busy, style }: { label: string; onPress: () => void; icon?: React.ComponentProps<typeof Ionicons>['name']; plain?: boolean; off?: boolean; busy?: boolean; style?: object }) {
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

const styles = StyleSheet.create({
  circle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  h: { fontSize: 17, fontWeight: '800' },
  chip: { paddingHorizontal: 14, height: 40, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center' },
  code: { flex: 1, minWidth: 0, height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 18, fontWeight: '800', paddingVertical: 0 },
  big: { height: 46, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
