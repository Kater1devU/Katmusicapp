// Home: the way to the game for two (screens/games)
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Text } from './T';
import { Tap } from './Tap';
import { FrostFill } from './kit/FrostFill';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { useNav } from '../nav/Nav';

const FACES = [require('../../assets/games/girl.webp'), require('../../assets/games/boy.webp')];

export function GameCard() {
  const { theme } = useTheme();
  const t = useT();
  const { push } = useNav();
  const { text, textSecondary } = theme.colors;
  return (
    <Tap kind="card" radius={22} onPress={() => push({ type: 'caro' })} accessibilityLabel={t('caro.title')} style={styles.card}>
      <FrostFill radius={22} />
      <View style={{ width: 64, height: 46 }}>
        <Image source={FACES[0]} style={{ position: 'absolute', left: 0, top: 0, width: 36, height: 36 }} />
        <Image source={FACES[1]} style={{ position: 'absolute', right: 0, bottom: 0, width: 36, height: 36 }} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: text, fontSize: 16, fontWeight: '800' }}>{t('caro.title')}</Text>
        <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 13 }}>{t('caro.card')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={19} color={textSecondary} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 22, overflow: 'hidden' },
});
