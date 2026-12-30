// One game (29/12, Kat): its lobby, the room while nobody else is in it, then the table. The games themselves: games.ts. The
// rooms: data/rooms.ts, supabase/kat-games.sql. The music goes on meanwhile, except in the game that needs the sound.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, Share, View } from 'react-native';
import { Image } from 'expo-image';
import { useActionSheet } from '../../components/ActionSheet';
import { useContentInsets } from '../../components/FloatingDock';
import { copyText } from '../../components/PopKit';
import { Tap } from '../../components/Tap';
import { Text } from '../../components/T';
import { hapticSnap, hapticTick } from '../../components/haptics';
import { cacheGet, cacheSet } from '../../data/db';
import { useProfile } from '../../data/profile';
import { canPlayOnline, forgetRoom, joinRoom, lastRoom, leaveRoom, peekRoom, RoomError, useRoom, type Room, type RoomTrouble, type Side } from '../../data/rooms';
import { desktop } from '../../desktop/bridge';
import { useEscape } from '../../desktop/Keys';
import { useT } from '../../i18n';
import { useNav } from '../../nav/Nav';
import { useAnimatedBack } from '../../nav/SwipeBack';
import { isLightBg } from '../../theme/accents';
import { useTheme } from '../../theme/ThemeProvider';
import { GAMES, gameOf, type Game } from './games';
import { JoinByCode, Trouble, troubleKey } from './join';
import { FACES } from './look';
import { Awake, Big, Card, Head, styles } from './parts';

const FACE = 'games.face';
type Where = { at: 'lobby' } | { at: 'room'; room: Room } | { at: 'here'; choice: string; face: Side };

export function GameScreen({ id, room }: { id: string; room?: Room }) {
  const t = useT();
  const { pop } = useNav();
  const back = useAnimatedBack() ?? pop;
  const { toast } = useActionSheet();
  const [where, setWhere] = useState<Where>(room ? { at: 'room', room } : { at: 'lobby' });
  // a code typed in here may belong to another game: the page becomes that game's
  const [now, setNow] = useState(id);
  const game = gameOf(now) ?? GAMES[0];
  const lobby = useCallback(() => setWhere({ at: 'lobby' }), []);
  const enter = useCallback((r: Room) => {
    setNow(r.game);
    setWhere({ at: 'room', room: r });
  }, []);
  // leaving the page keeps the seat: the lobby offers the way back in
  useEscape(!!desktop, where.at === 'lobby' ? back : lobby);
  if (where.at === 'room')
    return (
      <InRoom
        key={where.room.id}
        game={game}
        first={where.room}
        onBack={lobby}
        onLost={(w) => {
          toast(t(troubleKey(w)));
          lobby();
        }}
      />
    );
  if (where.at === 'here' && game.Here) return <game.Here choice={where.choice} face={where.face} onBack={lobby} />;
  return <Lobby key={game.id} game={game} onBack={back} onRoom={enter} onHere={(choice, face) => setWhere({ at: 'here', choice, face })} />;
}

function InRoom({ game, first, onBack, onLost }: { game: Game; first: Room; onBack: () => void; onLost: (w: RoomTrouble) => void }) {
  const table = useRoom(first, onLost);
  const { room, net, leave } = table;
  const { full } = room;
  const [came, setCame] = useState(full);
  useEffect(() => {
    if (full === came) return;
    setCame(full);
    if (full) hapticSnap();
  }, [full, came]);
  if (!full) return <Waiting game={game} room={room} net={net} onBack={onBack} onClose={() => void leave().then(onBack)} />;
  return (
    <>
      {/* a phone: thinking must not switch the screen off; nobody there for a while: it may */}
      {!desktop && room.away < 120 && !room.gone && room.winner === null ? <Awake /> : null}
      <game.Online table={table} onBack={onBack} />
    </>
  );
}

// ---- making a room, or going into one
function Lobby({ game, onBack, onRoom, onHere }: { game: Game; onBack: () => void; onRoom: (r: Room) => void; onHere: (choice: string, face: Side) => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const name = useProfile().name.slice(0, 24);
  const { choice: ask } = game;
  const [choice, setChoice] = useState<string>(() => ask?.list.find((x) => x.v === cacheGet<string>(`games.${game.id}`)?.value)?.v ?? ask?.list[0].v ?? '');
  const [face, setFace] = useState<Side>(() => cacheGet<Side>(FACE)?.value ?? 1);
  const [busy, setBusy] = useState<'' | 'open' | 'back'>('');
  const [trouble, setTrouble] = useState<RoomTrouble | null>(null);
  const [old, setOld] = useState<Room | null>(null);
  const online = canPlayOnline();
  useEffect(() => {
    const id = online ? lastRoom() : null;
    if (!id) return;
    let gone = false;
    peekRoom(id).then(
      (r) => !gone && r.game === game.id && setOld(r),
      (e) => e instanceof RoomError && e.why === 'none' && forgetRoom()
    );
    return () => {
      gone = true;
    };
  }, [online, game.id]);
  const go = async (what: 'open' | 'back', run: () => Promise<Room>) => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(what);
    setTrouble(null);
    try {
      onRoom(await run());
    } catch (e) {
      setTrouble(e instanceof RoomError ? e.why : 'server');
      setBusy('');
    }
  };
  const pick = <T,>(key: string, set: (v: T) => void, v: T) => {
    set(v);
    cacheSet(key, v);
    hapticTick();
  };
  const chip = (key: string, on: boolean, label: string, press: () => void) => (
    <Tap key={key} kind="button" radius={12} onPress={press} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}2E` : 'transparent' }]}>
      <Text style={{ color: on ? c.text : c.textSecondary, fontSize: 14, fontWeight: '700' }}>{label}</Text>
    </Tap>
  );
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Head title={t(game.title)} onBack={onBack} />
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
        {ask ? (
          <>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', marginTop: 2 }}>{t(ask.label)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{ask.list.map((x) => chip(x.v, choice === x.v, t(x.label), () => pick(`games.${game.id}`, setChoice, x.v)))}</View>
            <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>{t(ask.list.find((x) => x.v === choice)?.hint ?? ask.list[0].hint)}</Text>
          </>
        ) : null}
      </Card>
      <Card>
        <Text style={[styles.h, { color: c.text }]}>{t('caro.two')}</Text>
        {online ? (
          <>
            <Big label={t('caro.open')} icon="add-circle-outline" busy={busy === 'open'} onPress={() => go('open', () => game.open(name, face, choice))} />
            <Text style={{ color: c.textSecondary, fontSize: 13, textAlign: 'center' }}>{t('caro.or')}</Text>
            <JoinByCode onRoom={onRoom} onTrouble={setTrouble} />
          </>
        ) : (
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>{t('caro.err.login')}</Text>
        )}
        {trouble ? <Trouble why={trouble} /> : null}
      </Card>
      {game.Here ? (
        <Card>
          <Text style={[styles.h, { color: c.text }]}>{t('caro.one')}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>{t('caro.oneHint')}</Text>
          <Big label={t('caro.start')} plain onPress={() => onHere(choice, face)} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

// ---- alone in the room: the code, large
function Waiting({ game, room, net, onBack, onClose }: { game: Game; room: Room; net: 'ok' | 'offline'; onBack: () => void; onClose: () => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const pad = useContentInsets();
  const { toast } = useActionSheet();
  const send = () => {
    if (!desktop) return void Share.share({ message: t('caro.invite', { game: t(game.title), code: room.code }) }).catch(() => {});
    void copyText(room.code).then((ok) => ok && toast(t('caro.copied')));
  };
  return (
    <ScrollView contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + 40, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Head title={t(game.title)} onBack={onBack} />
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
