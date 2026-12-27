// Days together: the two of them, how many days, the next days to celebrate, and the place to set it up.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/T';
import { Tap } from '../components/Tap';
import { FrostFill } from '../components/kit/FrostFill';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '../motion';
import { LoveCouple } from '../components/LoveCouple';
import { LoveParty } from '../components/LoveParty';
import { useContentInsets } from '../components/FloatingDock';
import { useScreenSize } from '../components/ScreenSize';
import { useTheme } from '../theme/ThemeProvider';
import { useT, type StringKey } from '../i18n';
import { useNav } from '../nav/Nav';
import { useAnimatedBack } from '../nav/SwipeBack';
import { celebrating, daysTogether, nextMilestones, setLove, together, useLove, validDate } from '../data/love';

const two = (n: number) => String(n).padStart(2, '0');

export function LoveScreen() {
  const { theme } = useTheme();
  const t = useT();
  const { pop } = useNav();
  const goBack = useAnimatedBack() ?? pop;
  const pad = useContentInsets();
  const { width } = useScreenSize();
  const love = useLove();
  const [editing, setEditing] = useState(!love);
  const { text, textSecondary, accent, onAccent } = theme.colors;
  const view = Math.min(width, 520) - 32;
  const party = love && !editing ? celebrating(love.start) : null;

  return (
    <View style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: pad.top + 8, paddingBottom: pad.bottom + pad.endPadding + 24, paddingHorizontal: 16 }}>
      <View style={styles.head}>
        <Tap kind="button" radius={21} onPress={goBack} hitSlop={8} accessibilityLabel={t('common.back' as StringKey)} style={styles.circle}>
          <FrostFill radius={21} />
          <Ionicons name="chevron-back" size={22} color={text} />
        </Tap>
        <Text style={[styles.title, { color: text }]}>{t('love.title')}</Text>
        {love && !editing ? (
          <Tap kind="button" radius={21} onPress={() => setEditing(true)} hitSlop={8} accessibilityLabel={t('love.edit')} style={styles.circle}>
            <FrostFill radius={21} />
            <Ionicons name="create-outline" size={20} color={text} />
          </Tap>
        ) : (
          <View style={{ width: 42 }} />
        )}
      </View>

      <View style={[styles.card, { alignItems: 'center', paddingTop: 18, paddingBottom: 22 }]}>
        <FrostFill radius={24} />
        <Hop>
          <LoveCouple width={Math.round(Math.min(260, view * 0.7))} />
        </Hop>
        {love ? (
          <>
            <Text style={[styles.names, { color: text }]} numberOfLines={1}>{`${love.me || t('love.me')}  ♥  ${love.you || t('love.you')}`}</Text>
            <CountUp to={daysTogether(love.start)} color={accent} />
            <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t('love.days')}</Text>
            {party && <Text style={{ color: accent, fontSize: 17, fontWeight: '900', marginTop: 6 }}>{`🎉 ${party.kind === 'years' ? t('love.years', { n: party.n }) : t('love.dayN', { n: party.n })} 🎉`}</Text>}
            <Text style={{ color: textSecondary, fontSize: 14, marginTop: 6 }}>{span(t, together(love.start))}</Text>
            <Text style={{ color: textSecondary, fontSize: 13, marginTop: 2 }}>{t('love.since', { date: love.start.split('-').reverse().join('/') })}</Text>
          </>
        ) : (
          <Text style={{ color: text, fontSize: 15, textAlign: 'center', marginTop: 12, paddingHorizontal: 16 }}>{t('love.intro')}</Text>
        )}
      </View>

      {love && !editing && (
        <>
          <Text style={[styles.section, { color: text }]}>{t('love.next')}</Text>
          {nextMilestones(love.start).map((m, i) => (
            <Animated.View key={`${m.kind}${m.n}`} entering={FadeInDown.delay(450 + i * 90).duration(320)} style={[styles.card, styles.row]}>
              <FrostFill radius={24} />
              <Text style={{ fontSize: 22 }}>{m.kind === 'years' ? '🎂' : '💗'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: text, fontSize: 15, fontWeight: '700' }}>{m.kind === 'years' ? t('love.years', { n: m.n }) : t('love.dayN', { n: m.n })}</Text>
                <Text style={{ color: textSecondary, fontSize: 13 }}>{`${two(m.date.getUTCDate())}/${two(m.date.getUTCMonth() + 1)}/${m.date.getUTCFullYear()}`}</Text>
              </View>
              <Text style={{ color: accent, fontSize: 15, fontWeight: '800' }}>{m.left === 0 ? t('love.today') : t('love.left', { n: m.left })}</Text>
            </Animated.View>
          ))}
        </>
      )}

      {editing && <Setup done={() => setEditing(false)} />}
    </ScrollView>
    {party && <LoveParty />}
    </View>
  );
}

// the two drop in and bounce when the page opens; a tap makes them hop
function Hop({ children }: { children: React.ReactNode }) {
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : -46);
  const k = useSharedValue(still ? 1 : 0.6);
  useEffect(() => {
    if (still) return;
    y.value = withSpring(0, { damping: 9, stiffness: 150 });
    k.value = withSpring(1, { damping: 11, stiffness: 160 });
  }, [still, y, k]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scale: k.value }] }));
  const hop = () => {
    if (still) return;
    y.value = withSequence(withTiming(-26, { duration: 160, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 8, stiffness: 220 }));
  };
  return (
    <Tap kind="card" radius={24} onPress={hop}>
      <Animated.View style={st}>{children}</Animated.View>
    </Tap>
  );
}

// the days run up from 0 when the page opens, then the number gives a small beat
function CountUp({ to, color }: { to: number; color: string }) {
  const still = useReducedMotion();
  const [n, setN] = useState(still ? to : 0);
  const beat = useSharedValue(1);
  useEffect(() => {
    if (still) {
      setN(to);
      return;
    }
    let id = 0;
    const from = Date.now();
    const step = () => {
      const u = Math.min(1, (Date.now() - from) / 1100);
      setN(Math.round(to * (1 - Math.pow(1 - u, 3))));
      if (u < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    beat.value = withDelay(1050, withSequence(withTiming(1.14, { duration: 130 }), withSpring(1, { damping: 8, stiffness: 200 })));
    return () => cancelAnimationFrame(id);
  }, [to, still, beat]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));
  return (
    <Animated.View style={st}>
      <Text style={[styles.big, { color, fontVariant: ['tabular-nums'] }]}>{String(n).replace(/\B(?=(\d{3})+$)/g, '.')}</Text>
    </Animated.View>
  );
}

function span(t: ReturnType<typeof useT>, v: { y: number; m: number; d: number }) {
  const parts = [v.y ? t('love.y', { n: v.y }) : '', v.m ? t('love.m', { n: v.m }) : '', t('love.d', { n: v.d })].filter(Boolean);
  return parts.join(' ');
}

function Setup({ done }: { done: () => void }) {
  const { theme } = useTheme();
  const t = useT();
  const love = useLove();
  const { text, textSecondary, accent, onAccent, surface } = theme.colors;
  const [me, setMe] = useState(love?.me ?? '');
  const [you, setYou] = useState(love?.you ?? '');
  const [d0, m0, y0] = love ? love.start.split('-').reverse() : ['', '', ''];
  const [d, setD] = useState(d0);
  const [m, setM] = useState(m0);
  const [y, setY] = useState(y0);
  const ok = validDate(Number(y), Number(m), Number(d)) && y.length === 4;
  const save = () => {
    if (!ok) return;
    setLove({ start: `${y}-${two(Number(m))}-${two(Number(d))}`, me: me.trim(), you: you.trim() });
    done();
  };
  const box = [styles.input, { color: text, backgroundColor: surface }];
  return (
    <View style={[styles.card, { paddingVertical: 16, paddingHorizontal: 16, gap: 10 }]}>
      <FrostFill radius={24} />
      <Text style={{ color: text, fontSize: 15, fontWeight: '800' }}>{t('love.setup')}</Text>
      <TextInput value={me} onChangeText={setMe} placeholder={t('love.meName')} placeholderTextColor={textSecondary} style={box} maxLength={24} />
      <TextInput value={you} onChangeText={setYou} placeholder={t('love.youName')} placeholderTextColor={textSecondary} style={box} maxLength={24} />
      <Text style={{ color: textSecondary, fontSize: 13 }}>{t('love.startDay')}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={d} onChangeText={(v) => setD(v.replace(/\D/g, '').slice(0, 2))} placeholder={t('love.dd')} placeholderTextColor={textSecondary} keyboardType="number-pad" style={[...box, { flex: 1, textAlign: 'center' }]} />
        <TextInput value={m} onChangeText={(v) => setM(v.replace(/\D/g, '').slice(0, 2))} placeholder={t('love.mm')} placeholderTextColor={textSecondary} keyboardType="number-pad" style={[...box, { flex: 1, textAlign: 'center' }]} />
        <TextInput value={y} onChangeText={(v) => setY(v.replace(/\D/g, '').slice(0, 4))} placeholder={t('love.yyyy')} placeholderTextColor={textSecondary} keyboardType="number-pad" style={[...box, { flex: 1.4, textAlign: 'center' }]} />
      </View>
      {!ok && (d || m || y) ? <Text style={{ color: textSecondary, fontSize: 12 }}>{t('love.badDate')}</Text> : null}
      <Tap kind="button" radius={22} onPress={save} disabled={!ok} style={[styles.btn, { backgroundColor: accent, opacity: ok ? 1 : 0.45 }]}>
        <Text style={{ color: onAccent, fontWeight: '800', fontSize: 15 }}>{t('love.save')}</Text>
      </Tap>
      {love && (
        <Tap kind="button" radius={22} onPress={() => { setLove(null); done(); }} style={[styles.btn, { backgroundColor: 'transparent' }]}>
          <Text style={{ color: textSecondary, fontWeight: '700', fontSize: 14 }}>{t('love.off')}</Text>
        </Tap>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  circle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  title: { fontSize: 20, fontWeight: '800' },
  card: { borderRadius: 24, overflow: 'hidden', marginBottom: 12 },
  names: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  big: { fontSize: 64, fontWeight: '900', lineHeight: 72, marginTop: 4 },
  section: { fontSize: 17, fontWeight: '800', marginTop: 8, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  btn: { height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
