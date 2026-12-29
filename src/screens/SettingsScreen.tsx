import { useSync } from '../data/sync';
import { LITE, setLite } from '../data/lite';
import { setShortsOn, useShortsOn } from '../music/shorts';
import { getAllFrames, isPaced, onPace, setAllFrames } from '../desktop/frames';
import { showToast } from '../components/toastBridge';
import { desktop } from '../desktop/bridge';
import { skinMode, mono } from '../theme/skin';
import { useEntered } from '../nav/SwipeBack';
import { SplitPane } from '../components/SplitPane';
import { PLAYER_LOOKS, lookOf } from '../player/looks';
import { IS_LAB } from '../data/variant';
import { useScreenSize } from '../components/ScreenSize';
import { GlassScroll } from '../components/glass/scrollContext';
import { updateProfile, useProfile } from '../data/profile';
import { ProfileEditSheet } from '../components/ProfileEditSheet';
import { fxLogText } from '../player/fxEngine';
import React, { useSyncExternalStore } from 'react';
import { setShake, useShake } from '../player/shake';
import { katLock, setCoverAccent, setEvenLoud, setLockDisc, useCoverAccent, useEvenLoud, useLockDisc } from '../player/lockDisc';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from '../components/kit/Img';
import { useActionSheet } from '../components/ActionSheet';
import { Text } from '../components/T';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useRotateEnter } from '../components/rotateEnter';
import { useTheme } from '../theme/ThemeProvider';
import { useContentInsets } from '../components/FloatingDock';
import { LANGUAGES, useT } from '../i18n';
import { useNav } from '../nav/Nav';
import { setHistoryPaused, useHistoryPaused } from '../data/historyPause';
import { FrostFill } from '../components/kit/FrostFill';
import { GlassFill, glassShadow, solidShadow } from '../components/Glass';
import { useRenderProbe } from '../components/JankMonitor';
import { useDisplayFont } from '../theme/fonts';
import { Chevron, Group, GROUP_COLORS, PageHeader, Row, Seg, Toggle } from '../components/SettingsUI';
import { POP_THEME_NAMES } from '../theme/pop';
import { deviceInfo } from '../data/logShare';
import { setHaptics, useHaptics } from '../components/vibrate';
import { Tap } from '../components/Tap';
import { Ionicons } from '@expo/vector-icons';
import { LookTiles, ProfileHero } from '../components/SettingsLook';
import { useStreak } from '../data/streak';
import { requestTab } from '../nav/homeEvents';
import { popMode } from '../theme/pop';

// One-colour line icon at the left of a settings row (design B, 10/12: the coloured squares read as a template).
// Red only on the reset row.
function IconTile({ name, danger }: { name: React.ComponentProps<typeof Ionicons>['name']; danger?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={styles.tile}>
      <Ionicons name={`${name}-outline` as React.ComponentProps<typeof Ionicons>['name']} size={20} color={danger ? '#E5484D' : theme.colors.textSecondary} />
    </View>
  );
}

// Phiên bản app và tên máy
function useVersionText(): string {
  const [text, setText] = React.useState('');
  React.useEffect(() => {
    let alive = true;
    deviceInfo().then((info) => alive && setText(info.appVersion || '?'));
    return () => {
      alive = false;
    };
  }, []);
  return text;
}

// Settings, grouped like the approved 27/11 mockup: Appearance / Playback / Account / Help.
// Dock options moved to their own page (DockSettingsScreen); Glass vs Pop is chosen in Theme Studio.
// asPage (08/12): opened from the account drawer as a page — it slides in, has a back button, and a swipe from the
// left edge goes back (like every page)
export function SettingsScreen({ asPage = false }: { asPage?: boolean }) {
  const entered = useEntered(); // always true for the tab
  const df = useDisplayFont();
  const { theme, landscape, resetTheme, setLanguage, setPlayerLook } = useTheme();
  const t = useT();
  const { push } = useNav();
  // the list offset, for the refracting glass of the rows (glass/scrollContext.tsx)
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const pad = useContentInsets();
  const { width: winW } = useScreenSize(); // sideways: the page's width, for the fixed left column (10/12)
  const profile = useProfile();
  const [editOpen, setEditOpen] = React.useState(false);
  const historyOff = useHistoryPaused();
  const enter = useRotateEnter();
  useRenderProbe('Cài đặt', { theme, landscape, t, push, pad, profile });
  const pop = theme.style === 'pop';
  const { text, textSecondary } = theme.colors;

  const sheet = useActionSheet();
  const confirmReset = () =>
    sheet.openConfirm({ title: t('settings.reset'), sub: t('settings.resetConfirm'), ok: t('popup.resetOk'), danger: true, onOk: resetTheme });

  const avatar = profile.avatar ? (
    <Image source={{ uri: profile.avatar }} style={styles.avatar} />
  ) : (
    <View style={[styles.avatar, { backgroundColor: mono(profile.avatarColor), alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700' }}>{(profile.name || '?').slice(0, 1).toUpperCase()}</Text>
    </View>
  );

  // 1. Profile at the top (design B, 10/12): avatar, name, #tag and the listening streak; Edit profile on the right.
  // Tapping the avatar or name opens my profile (Library tab), like the old account card did.
  const streak = useStreak();
  const heroName = profile.name || t('settings.guestMode');
  const heroSub = streak.current > 0 ? t('settings.streakDays', { n: streak.current }) : `#${profile.tag}`;
  const accountCard = <ProfileHero name={heroName} sub={heroSub} avatar={avatar} onOpen={() => requestTab('library')} onEdit={() => setEditOpen(true)} />;
  const sync = useSync();
  const shortsOn = useShortsOn();
  const allFrames = useSyncExternalStore(onPace, getAllFrames);
  const syncRow = (
    <>
      <Group label="" color={GROUP_COLORS.sky} style={{ marginTop: 8 }} bare>
        <Row first left={<IconTile name="person" />} title={t('sync.title')} hint={sync.trouble && sync.trouble !== 'offline' ? t(`sync.why.${sync.trouble}`) : sync.email ? t('sync.rowOn', { email: sync.email }) : t('sync.rowHint')} right={<Chevron />} onPress={() => push({ type: 'sync' })} />
      </Group>
      <ProfileEditSheet
        visible={editOpen}
        name={profile.name}
        tag={profile.tag}
        onClose={() => setEditOpen(false)}
        onSave={async (name, tag) => {
          updateProfile({ name, tag });
          setEditOpen(false);
        }}
      />
    </>
  );

  // Light mode starts the app again (data/lite.ts): asked first, the song that is playing stops
  const askLite = () =>
    sheet.openConfirm({
      title: t(LITE ? 'settings.liteOff' : 'settings.liteOn'),
      sub: t(LITE ? 'settings.liteOffSub' : 'settings.liteOnSub'),
      ok: t(LITE ? 'settings.liteOffOk' : 'settings.liteOnOk'),
      onOk: () => {
        setTimeout(() => void setLite(!LITE).then((ok) => ok || showToast('settings.liteByHand')), 350); // the question goes first
      },
    });

  // Appearance (design B): four live previews (theme, player, dock, icon), then Language as a plain row
  const appearance = (
    <View style={{ marginTop: pop ? 30 : 26 }}>
      {pop ? (
        <View style={[styles.popTag, { backgroundColor: GROUP_COLORS.yellow, borderWidth: Math.min(popMode.line, 2.5) }]}>
          <Text style={styles.popTagText}>{t('settings.group.appearance')}</Text>
        </View>
      ) : (
        <Text style={[styles.groupLabel, { color: textSecondary }, skinMode.id === 'cartoon' && { marginBottom: 12 }]}>{t('settings.group.appearance')}</Text>
      )}
      {/* light mode has one look of its own: nothing to pick */}
      {!LITE && (
        <LookTiles
          onTheme={() => push({ type: 'themeStudio' })}
          onPlayer={() => setPlayerLook(PLAYER_LOOKS[(PLAYER_LOOKS.indexOf(lookOf(theme.player.look)) + 1) % PLAYER_LOOKS.length])}
          onDock={() => push({ type: 'dock' })}
        />
      )}
      {/* Language names are always written in their own language, so everyone can find theirs */}
      <Group label="" color={GROUP_COLORS.yellow} style={{ marginTop: theme.style === 'cartoon' ? 28 : 8 }} bare>
        <Row
          first
          left={<IconTile name="language" />}
          title={t('settings.language')}
          right={<Seg options={LANGUAGES.map((l) => l.id)} value={theme.language} onSelect={setLanguage} labels={Object.fromEntries(LANGUAGES.map((l) => [l.id, l.label]))} />}
        />
        <Row left={<IconTile name="leaf" />} title={t('settings.lite')} hint={t(LITE ? 'settings.liteOnHint' : 'settings.liteHint')} right={<Toggle value={LITE} onChange={askLite} />} />
        {desktop && !LITE && <Row left={<IconTile name="film" />} title={t('home.section.shorts')} hint={t('settings.shortsHint')} right={<Toggle value={shortsOn} onChange={setShortsOn} />} />}
        {isPaced() && !LITE && <Row left={<IconTile name="speedometer" />} title={t('settings.allFrames')} hint={t('settings.allFramesHint')} right={<Toggle value={allFrames} onChange={setAllFrames} />} />}
      </Group>
    </View>
  );

  const haptics = useHaptics();
  const shake = useShake();
  const lockDisc = useLockDisc();
  const coverAccent = useCoverAccent();
  const evenLoud = useEvenLoud();
  // Listening: listening history (museum), Spotify import
  const playback = (
    <Group label={t('settings.group.playback')} color={GROUP_COLORS.sky}>
      {/* Crossfade moved to the Audio mode sheet (23/12) */}
      {!desktop && <Row first left={<IconTile name="phone-portrait" />} title={t('settings.haptics')} hint={t('settings.hapticsHint')} right={<Toggle value={haptics} onChange={setHaptics} />} />}
      {!desktop && <Row left={<IconTile name="shuffle" />} title={t('settings.shake')} hint={t('settings.shakeHint')} right={<Toggle value={shake} onChange={setShake} />} />}
      {katLock && <Row left={<IconTile name="lock-closed" />} title={t('settings.lockDisc')} hint={t('settings.lockDiscHint')} right={<Toggle value={lockDisc} onChange={setLockDisc} />} />}
      <Row first={!!desktop} left={<IconTile name="volume-medium" />} title={t('settings.evenLoud')} hint={t('settings.evenLoudHint')} right={<Toggle value={evenLoud} onChange={setEvenLoud} />} />
      <Row left={<IconTile name="color-palette" />} title={t('settings.coverAccent')} hint={t('settings.coverAccentHint')} right={<Toggle value={coverAccent} onChange={setCoverAccent} />} />
      <Row left={<IconTile name="eye-off" />} title={t('settings.historyPause')} hint={t('settings.historyPauseHint')} right={<Toggle value={historyOff} onChange={setHistoryPaused} />} />
      <Row left={<IconTile name="time" />} title={t('museum.rowTitle')} right={<Chevron />} onPress={() => push({ type: 'stats' })} />
      <Row left={<IconTile name="heart" />} title={t('love.title')} hint={t('love.rowHint')} right={<Chevron />} onPress={() => push({ type: 'love' })} />
      {/* Import playlists from other apps (28/11): Spotify first */}
      <Row left={<IconTile name="download" />} title={t('settings.importSpotify')} right={<Chevron />} onPress={() => push({ type: 'import' })} />
      <Row left={<IconTile name="phone-portrait" />} title={t('own.add')} hint={t('own.addHint')} right={<Chevron />} onPress={() => push({ type: 'collection', source: 'own', kind: 'playlist', id: 'own', title: t('own.title') })} />
    </Group>
  );

  const versionText = useVersionText();
  const help = (
    <Group label={t('settings.group.help')} color={GROUP_COLORS.pink}>
      {/* 12/12 (Tyson): the Log and the Audio log show only in ZYX Lab (the closed beta); the stable app reports errors
          by itself (Sentry), so these two rows are not offered there */}
      <Row first left={<IconTile name="document-text" />} title={t('settings.log')} hint={t('settings.logHint')} onPress={() => push({ type: 'log' })} right={<Chevron />} />
      {/* Audio mode's log: shares the 8D / speed engine log */}
      {IS_LAB && <Row left={<IconTile name="pulse" />} title={t('am.logTitle')} onPress={() => Share.share({ message: fxLogText() || '(empty)' }).catch(() => {})} right={<Ionicons name="share-outline" size={18} color={textSecondary} />} />}
      {/* Tap to share / copy it (handy when reporting a bug) */}
      <Row left={<IconTile name="information-circle" />} title={t('settings.version')} hint={versionText || '…'} onPress={() => versionText && Share.share({ message: `Kat ${versionText}` }).catch(() => {})} />
    </Group>
  );

  // Reset on its own at the bottom, in red
  const reset = (
    <Group label={t('settings.group.account')} color={GROUP_COLORS.coral}>
      <Row first danger left={<IconTile name="refresh" danger />} title={t('settings.reset')} hint={t('settings.resetHint')} onPress={confirmReset} />
    </Group>
  );

  const title = asPage ? (
    <>
      <PageHeader title={t('settings.title')} />
      <View style={{ height: 14 }} />
    </>
  ) : (
    <>
      <Text style={[styles.title, { color: text }, df]}>{t('settings.title')}</Text>
      <View style={{ height: 14 }} />
    </>
  );

  // Landscape (design B): left = profile + Appearance, right = Support, Playback, Privacy, Help. Each side scrolls on its own
  if (landscape) {
    return (
      <SplitPane
        leftWidth={Math.round(Math.min(320, Math.max(280, winW * 0.38)))}
        left={
          <>
            {title}
            {accountCard}
            {syncRow}
            {appearance}
          </>
        }
        right={
          <>
            {playback}
            {help}
            {reset}
          </>
        }
      />
    );
  }

  return (
    <GlassScroll y={scrollY}>
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingTop: pad.top + 16,
        paddingBottom: pad.bottom + pad.endPadding,
        paddingLeft: pad.left + 16,
        paddingRight: pad.right + 16,
      }}
    >
      {/* just rotated back to portrait: slide up into place (rotateEnter.ts) */}
      <Animated.View entering={enter(0, 'up')}>
        {title}
        {accountCard}
        {syncRow}
        {appearance}
        {playback}
        {/* below the first screen: built once the page has slid in, so it starts to move sooner (23/12) */}
        {entered && help}
        {entered && reset}
      </Animated.View>
    </Animated.ScrollView>
    </GlassScroll>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, borderCurve: 'continuous' },
  tile: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '700' },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  groupLabel: { fontSize: 13, fontWeight: '600', marginBottom: 8, marginLeft: 4 },
  popTag: { alignSelf: 'flex-start', marginLeft: 12, marginBottom: 8, borderRadius: 9, borderColor: '#111111', paddingHorizontal: 10, paddingVertical: 2 },
  popTagText: { color: '#111111', fontWeight: '900', fontSize: 13 },
  signOut: { marginTop: 26, paddingVertical: 16, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center' },
});
