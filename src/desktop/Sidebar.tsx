// The left column on a computer: where the dock is on the phone, plus the playlists. A narrow window keeps the pictures only
import React, { useMemo } from 'react';
import { Image as Pic, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SmartImage } from '../components/Cover';
import { DockGlyph } from '../components/DockIcons';
import { RingAvatar } from '../components/StreakAvatar';
import { Tap } from '../components/Tap';
import { Text } from '../components/T';
import type { TabId } from '../theme/types';
import { createPlaylist, getLikedIds, getPlaylists, useDbVersion } from '../data/db';
import { downloadedCount, ownCount } from '../data/downloads';
import { useProfile } from '../data/profile';
import { useStreak } from '../data/streak';
import { useFrame } from '../data/frames';
import { useT } from '../i18n';
import { useShortsOn } from '../music/shorts';
import { useNav, useNavStack, type Page } from '../nav/Nav';
import { useTheme } from '../theme/ThemeProvider';

const KAT = require('../../assets/kat-mark.png');
const TABS = ['home', 'search', 'library', 'settings'] as const;

export function Sidebar({ width, tab, onChange }: { width: number; tab: TabId; onChange: (t: TabId) => void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const t = useT();
  const { push, reset } = useNav();
  const stack = useNavStack();
  const top = stack[stack.length - 1];
  const dbv = useDbVersion();
  const shortsOn = useShortsOn();
  const profile = useProfile();
  const streak = useStreak();
  const frame = useFrame();
  const small = width < 160;
  const dark = c.glassTint === 'dark';
  const lists = useMemo(() => {
    const own = getPlaylists().map((p) => ({ key: p.id, title: p.title, n: p.count, thumb: p.thumb, page: { type: 'collection', source: 'local', kind: 'playlist', id: p.id, title: p.title, thumb: p.thumb } as Page }));
    const down = downloadedCount();
    return [
      { key: 'liked', title: t('home.liked'), n: getLikedIds().size, art: 'heart' as const, bg: '#5B3CC4', page: { type: 'collection', source: 'liked', kind: 'playlist', id: 'liked', title: t('home.liked') } as Page },
      ...(down ? [{ key: 'downloads', title: t('offline.downloaded'), n: down, art: 'arrow-down' as const, bg: '#1F7A50', page: { type: 'collection', source: 'downloads', kind: 'playlist', id: 'downloads', title: t('offline.downloaded') } as Page }] : []),
      { key: 'own', title: t('own.title'), n: ownCount(), art: 'phone-portrait' as const, bg: '#1F5FA8', page: { type: 'collection', source: 'own', kind: 'playlist', id: 'own', title: t('own.title') } as Page },
      ...own,
    ];
  }, [dbv, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // one page at a time: picking another list takes the place of the open one
  const open = (page: Page) => {
    reset();
    push(page);
  };
  const create = () => {
    const title = t('home.newPlaylistName', { n: getPlaylists().length + 1 });
    open({ type: 'collection', source: 'local', kind: 'playlist', id: createPlaylist(title), title });
  };
  const lit = dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.08)';
  const openId = top && 'id' in top ? top.id : null;
  const tabRow = (id: (typeof TABS)[number]) => {
    const on = tab === id && !stack.length;
    return (
      <Tap key={id} kind="row" radius={10} onPress={() => onChange(id)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(`tab.${id}`)} style={[styles.tab, small && styles.mid, on && { backgroundColor: lit }]}>
        <DockGlyph id={id} size={22} color={on ? c.accentText : c.text} />
        {!small && <Text style={{ color: on ? c.accentText : c.text, fontSize: 15, fontWeight: '600' }}>{t(`tab.${id}`)}</Text>}
      </Tap>
    );
  };
  return (
    <View style={[styles.bar, { width, backgroundColor: dark ? 'rgba(14,9,28,0.62)' : 'rgba(255,255,255,0.62)', borderRightColor: c.border }]}>
      <View style={{ height: 58, justifyContent: 'center', alignItems: small ? 'center' : 'flex-start', paddingHorizontal: small ? 0 : 20 }}>
        <Pic source={KAT} accessibilityLabel="Kat" resizeMode="contain" style={{ width: small ? 48 : 64, height: small ? 18 : 24 }} />
      </View>
      <View style={{ paddingHorizontal: 10, gap: 2 }}>
        {TABS.slice(0, 3).map(tabRow)}
        {shortsOn ? (
          <Tap kind="row" radius={10} onPress={() => top?.type === 'shorts' || open({ type: 'shorts' })} accessibilityRole="tab" accessibilityState={{ selected: top?.type === 'shorts' }} accessibilityLabel={t('home.section.shorts')} style={[styles.tab, small && styles.mid, top?.type === 'shorts' && { backgroundColor: lit }]}>
            <Ionicons name="film-outline" size={21} color={top?.type === 'shorts' ? c.accentText : c.text} />
            {!small && <Text style={{ color: top?.type === 'shorts' ? c.accentText : c.text, fontSize: 15, fontWeight: '600' }}>{t('home.section.shorts')}</Text>}
          </Tap>
        ) : null}
        <Tap kind="row" radius={10} onPress={() => top?.type === 'caro' || open({ type: 'caro' })} accessibilityRole="tab" accessibilityState={{ selected: top?.type === 'caro' }} accessibilityLabel={t('caro.title')} style={[styles.tab, small && styles.mid, top?.type === 'caro' && { backgroundColor: lit }]}>
          <Ionicons name="grid-outline" size={20} color={top?.type === 'caro' ? c.accentText : c.text} />
          {!small && <Text style={{ color: top?.type === 'caro' ? c.accentText : c.text, fontSize: 15, fontWeight: '600' }}>{t('caro.title')}</Text>}
        </Tap>
        {tabRow('settings')}
      </View>
      <View style={[styles.head, small && styles.mid]}>
        {!small && <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, fontWeight: '700' }}>{t('desk.playlists')}</Text>}
        <Tap kind="button" radius={14} onPress={create} accessibilityLabel={t('home.createPlaylist')} style={[styles.add, { backgroundColor: lit }]}>
          <Ionicons name="add" size={18} color={c.text} />
        </Tap>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 12, gap: 1 }} showsVerticalScrollIndicator={false}>
        {lists.map((l) => (
          <Tap key={l.key} kind="row" radius={10} onPress={() => open(l.page)} accessibilityLabel={l.title} style={[styles.list, small && styles.mid, openId === l.key && { backgroundColor: lit }]}>
            {'art' in l ? (
              <View style={[styles.pic, { backgroundColor: l.bg, alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name={l.art} size={19} color="#FFFFFF" />
              </View>
            ) : l.thumb ? (
              <SmartImage url={l.thumb} size={90} style={styles.pic} />
            ) : (
              <View style={[styles.pic, { backgroundColor: c.skeleton, alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="musical-notes" size={17} color={c.textSecondary} />
              </View>
            )}
            {!small && (
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>{l.title}</Text>
                <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12, marginTop: 1 }}>{t('col.songs', { n: l.n })}</Text>
              </View>
            )}
          </Tap>
        ))}
      </ScrollView>
      <Tap kind="row" radius={12} onPress={() => open({ type: 'editProfile' })} accessibilityLabel={profile.name} style={[styles.me, small && styles.mid, { borderTopColor: c.border }]}>
        <RingAvatar size={36} ring={streak.border} frame={frame} uri={profile.avatar} color={profile.avatarColor} initial={profile.name.slice(0, 1).toUpperCase()} />
        {!small && (
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{profile.name}</Text>
            <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 12 }}>{t('desk.streak', { n: streak.current })}</Text>
          </View>
        )}
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRightWidth: StyleSheet.hairlineWidth, zIndex: 30 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 42, paddingHorizontal: 12, borderRadius: 10 },
  mid: { justifyContent: 'center', paddingHorizontal: 0 },
  head: { flexDirection: 'row', alignItems: 'center', height: 42, marginTop: 10, paddingHorizontal: 20 },
  add: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  list: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 52, paddingHorizontal: 8, borderRadius: 10 },
  pic: { width: 40, height: 40, borderRadius: 7, overflow: 'hidden' },
  me: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 60, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
