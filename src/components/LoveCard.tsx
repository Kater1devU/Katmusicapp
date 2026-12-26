// Home: a small card with the two of them and the days together; opens the Love page. Only when it is set up.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Tap } from './Tap';
import { FrostFill } from './kit/FrostFill';
import { LoveCouple } from './LoveCouple';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { useNav } from '../nav/Nav';
import { celebrating, daysTogether, useLove } from '../data/love';

export function LoveCard() {
  const love = useLove();
  const { theme } = useTheme();
  const t = useT();
  const { push } = useNav();
  if (!love) return null;
  const { text, textSecondary, accent } = theme.colors;
  const party = celebrating(love.start);
  return (
    <Tap kind="card" radius={22} onPress={() => push({ type: 'love' })} accessibilityLabel={t('love.title')} style={styles.card}>
      <FrostFill radius={22} />
      <LoveCouple width={56} hearts={false} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: text, fontSize: 16, fontWeight: '800' }}>
          {party ? `🎉 ${party.kind === 'years' ? t('love.years', { n: party.n }) : t('love.dayN', { n: party.n })}` : t('love.card', { n: daysTogether(love.start) })}
        </Text>
        <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 13 }}>{`${love.me || t('love.me')} ♥ ${love.you || t('love.you')}`}</Text>
      </View>
      <Ionicons name="heart" size={20} color={accent} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 22, overflow: 'hidden', marginBottom: 18 },
});
