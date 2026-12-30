// The list of games (29/12, Kat): games.ts
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useContentInsets } from '../../components/FloatingDock';
import { FrostFill } from '../../components/kit/FrostFill';
import { PageHeader } from '../../components/SettingsUI';
import { Tap } from '../../components/Tap';
import { Text } from '../../components/T';
import { canPlayOnline, forgetRoom, lastRoom, peekRoom, RoomError, type Room, type RoomTrouble } from '../../data/rooms';
import { useEscape } from '../../desktop/Keys';
import { useT } from '../../i18n';
import { useNav, useNavStack } from '../../nav/Nav';
import { useAnimatedBack } from '../../nav/SwipeBack';
import { useTheme } from '../../theme/ThemeProvider';
import { GAMES } from './games';
import { JoinByCode, Trouble } from './join';

export function GamesScreen() {
  const t = useT();
  const pad = useContentInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const { push, pop } = useNav();
  const back = useAnimatedBack() ?? pop;
  const stack = useNavStack();
  const onTop = stack[stack.length - 1]?.type === 'games';
  useEscape(onTop, back);
  const [trouble, setTrouble] = useState<RoomTrouble | null>(null);
  const online = canPlayOnline();
  // a game that is still open, asked again each time this page comes back on top
  const [open, setOpen] = useState<Room | null>(null);
  useEffect(() => {
    if (!onTop) return;
    const id = online ? lastRoom() : null;
    if (!id) return setOpen(null);
    let gone = false;
    peekRoom(id).then(
      (r) => !gone && setOpen(r),
      (e) => {
        if (!(e instanceof RoomError) || e.why !== 'none') return;
        forgetRoom();
        if (!gone) setOpen(null);
      }
    );
    return () => {
      gone = true;
    };
  }, [onTop, online]);
  const now = (id: string) =>
    !open || open.game !== id
      ? null
      : open.full
        ? t('games.on', { name: open.names[1 - open.me] || t('caro.other'), a: open.score[open.me], b: open.score[1 - open.me] })
        : t('games.waits', { code: open.code });
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}
    >
      <PageHeader title={t('games.title')} />
      {online ? (
        <View style={styles.join}>
          <FrostFill radius={24} />
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{t('games.code')}</Text>
          <JoinByCode onRoom={(room) => push({ type: 'game', id: room.game, room })} onTrouble={setTrouble} />
          {trouble ? <Trouble why={trouble} /> : null}
        </View>
      ) : null}
      {GAMES.map((g) => {
        const live = now(g.id);
        return (
          <Tap key={g.id} kind="card" radius={24} onPress={() => push({ type: 'game', id: g.id })} accessibilityRole="button" accessibilityLabel={t(g.title)} style={styles.card}>
            <FrostFill radius={24} />
            <g.Art />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={1} style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{t(g.title)}</Text>
              <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 18 }}>{t(g.sub)}</Text>
              {live ? (
                <Text numberOfLines={2} style={{ color: c.accentText, fontSize: 13.5, lineHeight: 18, fontWeight: '700', marginTop: 4 }}>{live}</Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {[t('games.two'), g.Here ? t('games.one') : null].map((x) => (x ? (
                    <View key={x} style={[styles.tag, { borderColor: c.border }]}>
                      <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>{x}</Text>
                    </View>
                  ) : null))}
                </View>
              )}
            </View>
            <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
          </Tap>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  join: { borderRadius: 24, padding: 14, gap: 10, overflow: 'hidden' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 24, overflow: 'hidden' },
  tag: { height: 24, borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, justifyContent: 'center' },
});
