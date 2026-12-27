// One library on the phone and the computer: where it is kept (a Supabase project of one's own), signing up or in, how it goes.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useActionSheet } from '../components/ActionSheet';
import { useContentInsets } from '../components/FloatingDock';
import { FrostFill } from '../components/kit/FrostFill';
import { Tap } from '../components/Tap';
import { Text } from '../components/T';
import { cacheGet } from '../data/db';
import { connect, disconnect, syncNow, useSync } from '../data/sync';
import { checkPlace, cleanUrl, CloudError, getHome, getPlace, isHome, linkCode, readCode, type Place, type Trouble } from '../data/sync/cloud';
import { useT, type StringKey } from '../i18n';
import { useNav } from '../nav/Nav';
import { useAnimatedBack } from '../nav/SwipeBack';
import { useTheme } from '../theme/ThemeProvider';

export function SyncScreen() {
  const { theme } = useTheme();
  const t = useT();
  const { pop } = useNav();
  const goBack = useAnimatedBack() ?? pop;
  const pad = useContentInsets();
  const s = useSync();
  const { text, textSecondary, accent } = theme.colors;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding + 24, paddingHorizontal: 16 }}>
      <View style={styles.wrap}>
        <View style={styles.head}>
          <Tap kind="button" radius={21} onPress={goBack} hitSlop={8} accessibilityLabel={t('common.back' as StringKey)} style={styles.circle}>
            <FrostFill radius={21} />
            <Ionicons name="chevron-back" size={22} color={text} />
          </Tap>
          <Text style={[styles.title, { color: text }]}>{t('sync.title')}</Text>
          <View style={{ width: 42 }} />
        </View>
        <View style={[styles.card, { alignItems: 'center', gap: 12, paddingVertical: 20 }]}>
          <FrostFill radius={24} />
          <Pair busy={s.busy} on={!!s.email} ink={text} accent={accent} />
          <Text style={{ color: textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>{t('sync.intro')}</Text>
        </View>
        {s.email ? <Connected /> : <Join />}
      </View>
    </ScrollView>
  );
}

// phone and computer, the arrows between them turn while it works
function Pair({ busy, on, ink, accent }: { busy: boolean; on: boolean; ink: string; accent: string }) {
  const r = useSharedValue(0);
  useEffect(() => {
    if (busy) r.value = withRepeat(withTiming(r.value + 1, { duration: 1100, easing: Easing.linear }), -1);
    else {
      cancelAnimation(r);
      r.value = withTiming(Math.ceil(r.value), { duration: 300 });
    }
    return () => cancelAnimation(r);
  }, [busy, r]);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${(r.value % 1) * 360}deg` }] }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
      <Ionicons name="phone-portrait-outline" size={40} color={ink} />
      <Animated.View style={turn}>
        <Ionicons name="sync" size={28} color={on ? accent : ink} style={{ opacity: on ? 1 : 0.45 }} />
      </Animated.View>
      <Ionicons name="desktop-outline" size={44} color={ink} />
    </View>
  );
}

function Button({ label, onPress, off, plain, icon }: { label: string; onPress: () => void; off?: boolean; plain?: boolean; icon?: keyof typeof Ionicons.glyphMap }) {
  const { theme } = useTheme();
  const { accent, onAccent, text, surface } = theme.colors;
  const ink = plain ? text : onAccent;
  return (
    <Tap kind="button" radius={23} onPress={onPress} disabled={off} style={[styles.btn, { backgroundColor: plain ? surface : accent, opacity: off ? 0.45 : 1 }]}>
      {icon ? <Ionicons name={icon} size={18} color={ink} /> : null}
      <Text style={{ color: ink, fontWeight: '800', fontSize: 15 }}>{label}</Text>
    </Tap>
  );
}

function Connected() {
  const { theme } = useTheme();
  const t = useT();
  const s = useSync();
  const sheet = useActionSheet();
  const { text, textSecondary, accent } = theme.colors;
  const [copied, setCopied] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  const min = Math.floor((Date.now() - s.last) / 60000);
  const how = s.busy
    ? `${t('sync.busy')}${s.left > 20 ? ` ${t('sync.left', { n: s.left })}` : ''}`
    : s.trouble
      ? t(`sync.why.${s.trouble}`)
      : !s.last
        ? t('sync.never')
        : min < 1
          ? t('sync.now')
          : min < 60
            ? t('sync.ago', { n: min })
            : t('sync.agoH', { n: Math.floor(min / 60) });
  const copy = () => {
    const p = getPlace();
    if (!p) return;
    Clipboard.setStringAsync(linkCode(p))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <View style={styles.card}>
        <FrostFill radius={24} />
        <Text numberOfLines={1} style={{ color: text, fontSize: 16, fontWeight: '800' }}>{s.email}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: s.trouble ? '#FFB020' : accent }} />
          <Text style={{ color: textSecondary, fontSize: 13, flex: 1 }}>{how}</Text>
        </View>
        <Button label={t('sync.run')} icon="sync" off={s.busy} onPress={() => void syncNow()} />
      </View>
      <View style={styles.card}>
        <FrostFill radius={24} />
        <Text style={{ color: text, fontSize: 15, fontWeight: '800' }}>{t('sync.other')}</Text>
        <Text style={{ color: textSecondary, fontSize: 13, lineHeight: 19 }}>{t(isHome(getPlace()) ? 'sync.otherHome' : 'sync.otherHint')}</Text>
        {!isHome(getPlace()) && <Button plain label={t(copied ? 'sync.copied' : 'sync.copy')} icon={copied ? 'checkmark' : 'copy-outline'} onPress={copy} />}
      </View>
      <Text style={{ color: textSecondary, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: 12, marginBottom: 8 }}>{t('sync.own')}</Text>
      <Tap kind="button" radius={23} onPress={() => sheet.openConfirm({ title: t('sync.out'), sub: t('sync.outSub'), ok: t('sync.out'), danger: true, onOk: disconnect })} style={styles.btn}>
        <Text style={{ color: textSecondary, fontWeight: '700', fontSize: 14 }}>{t('sync.out')}</Text>
      </Tap>
    </Animated.View>
  );
}

function Join() {
  const { theme } = useTheme();
  const t = useT();
  const { text, textSecondary, surface, accent, onAccent } = theme.colors;
  const expired = useSync().trouble === 'expired';
  const [place, setPlace] = useState<Place | null>(getPlace);
  const [other, setOther] = useState(() => !isHome(getPlace())); // a place of one's own instead of the one in the app
  const [code, setCode] = useState('');
  const [hand, setHand] = useState(false);
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [placeBad, setPlaceBad] = useState<StringKey | null>(null);
  const [fresh, setFresh] = useState(() => !expired && !!getHome() && !cacheGet('sync.who')); // never signed in here: most likely new
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Trouble | null>(expired ? 'expired' : null);
  const box = [styles.input, { color: text, backgroundColor: surface }];
  const field = { placeholderTextColor: textSecondary, autoCapitalize: 'none' as const, autoCorrect: false, style: box };

  const takeCode = (v: string) => {
    setCode(v);
    const p = readCode(v);
    if (p) {
      setPlace(p);
      setPlaceBad(null);
    } else setPlaceBad(v.trim().length > 12 ? 'sync.bad.code' : null);
  };
  const takeHand = () => {
    const r = checkPlace(url, key);
    if (r !== 'ok') return setPlaceBad(`sync.bad.${r}`);
    setPlaceBad(null);
    setPlace({ url: cleanUrl(url), key: key.trim() });
  };
  const ready = !!place && /\S+@\S+\.\S+/.test(email) && (fresh ? pass.length >= 8 && pass === again : pass.length > 0) && !busy;
  const go = async () => {
    if (!ready) return;
    setBusy(true);
    setWhy(null);
    try {
      await connect(place!, email, pass, fresh);
    } catch (e) {
      setWhy(e instanceof CloudError ? e.why : 'server');
      setBusy(false);
    }
  };
  return (
    <>
      {other && <View style={styles.card}>
        <FrostFill radius={24} />
        <Text style={{ color: text, fontSize: 15, fontWeight: '800' }}>{t('sync.place')}</Text>
        {place ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="checkmark-circle" size={18} color={accent} />
            <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 13, flex: 1 }}>{place.url.replace('https://', '')}</Text>
            <Tap kind="button" radius={12} onPress={() => (setPlace(null), setCode(''))} hitSlop={8}>
              <Text style={{ color: text, fontSize: 13, fontWeight: '700' }}>{t('sync.change')}</Text>
            </Tap>
          </View>
        ) : (
          <>
            {!hand && <TextInput {...field} value={code} onChangeText={takeCode} placeholder={t('sync.paste')} />}
            {!hand && <Text style={{ color: textSecondary, fontSize: 12, lineHeight: 17 }}>{t('sync.pasteHint')}</Text>}
            {hand && <TextInput {...field} value={url} onChangeText={setUrl} placeholder={t('sync.url')} keyboardType="url" />}
            {hand && <TextInput {...field} value={key} onChangeText={setKey} placeholder={t('sync.key')} onSubmitEditing={takeHand} />}
            {placeBad && <Text style={styles.bad}>{t(placeBad)}</Text>}
            {hand ? (
              <Button label={t('sync.use')} off={!url.trim() || !key.trim()} onPress={takeHand} />
            ) : (
              <Tap kind="button" radius={12} onPress={() => (setHand(true), setPlaceBad(null))} style={{ paddingVertical: 6 }}>
                <Text style={{ color: text, fontSize: 13, fontWeight: '700' }}>{t('sync.byHand')}</Text>
              </Tap>
            )}
          </>
        )}
      </View>}
      {place && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.card}>
          <FrostFill radius={24} />
          <View style={[styles.seg, { backgroundColor: surface }]}>
            {[false, true].map((f) => (
              <Tap key={String(f)} kind="button" radius={16} onPress={() => (setFresh(f), setWhy(null))} accessibilityState={{ selected: fresh === f }} style={[styles.segItem, fresh === f && { backgroundColor: accent }]}>
                <Text style={{ color: fresh === f ? onAccent : textSecondary, fontSize: 14, fontWeight: '800' }}>{t(f ? 'sync.signUp' : 'sync.signIn')}</Text>
              </Tap>
            ))}
          </View>
          <TextInput {...field} value={email} onChangeText={setEmail} placeholder={t('sync.email')} keyboardType="email-address" autoComplete="email" />
          <TextInput {...field} value={pass} onChangeText={setPass} placeholder={t(fresh ? 'sync.password8' : 'sync.password')} secureTextEntry autoComplete={fresh ? 'new-password' : 'current-password'} onSubmitEditing={fresh ? undefined : go} />
          {fresh && <TextInput {...field} value={again} onChangeText={setAgain} placeholder={t('sync.passwordAgain')} secureTextEntry autoComplete="new-password" onSubmitEditing={go} />}
          {fresh && again.length >= pass.length && pass.length > 0 && again !== pass ? <Text style={styles.bad}>{t('sync.noMatch')}</Text> : null}
          {why && <Text style={styles.bad}>{t(`sync.why.${why}`)}</Text>}
          <Button label={busy ? '…' : t(fresh ? 'sync.signUp' : 'sync.signIn')} off={!ready} onPress={go} />
          <Text style={{ color: textSecondary, fontSize: 12, lineHeight: 17 }}>{`${t('sync.merge')}${fresh ? ` ${t('sync.forgot')}` : ''}`}</Text>
        </Animated.View>
      )}
      {getHome() && (
        <Tap kind="button" radius={12} onPress={() => (setOther(!other), setPlace(other ? getHome() : null), setCode(''), setPlaceBad(null))} style={{ alignSelf: 'center', padding: 10 }}>
          <Text style={{ color: textSecondary, fontSize: 12, fontWeight: '600' }}>{t(other ? 'sync.homePlace' : 'sync.otherPlace')}</Text>
        </Tap>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  circle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  title: { fontSize: 20, fontWeight: '800' },
  card: { borderRadius: 24, overflow: 'hidden', marginBottom: 12, padding: 16, gap: 10 },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  btn: { height: 46, borderRadius: 23, overflow: 'hidden', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  seg: { flexDirection: 'row', borderRadius: 18, padding: 3, marginBottom: 2 },
  segItem: { flex: 1, height: 36, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bad: { color: '#FF8A80', fontSize: 13, lineHeight: 18 },
});
