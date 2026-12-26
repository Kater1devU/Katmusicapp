// Theme Studio → Blocks: the city whose real weather the room's window shows (rain, snow, clouds)
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Row } from './SettingsUI';
import { useT } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { findCity, setCity, useCity } from '../player/weather';

export function WeatherCity() {
  const t = useT();
  const { theme } = useTheme();
  const city = useCity();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [miss, setMiss] = useState(false);
  const look = async () => {
    if (!q.trim()) return;
    setBusy(true);
    setMiss(false);
    try {
      const c = await findCity(q);
      if (c) {
        setCity(c);
        setQ('');
      } else setMiss(true);
    } catch {
      setMiss(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Row
        title={t('weather.title')}
        hint={city ? t('weather.at', { city: city.name }) : t('weather.hint')}
        right={
          city ? (
            <Pressable hitSlop={10} onPress={() => setCity(null)} accessibilityLabel={t('weather.off')}>
              <Text style={{ color: theme.colors.accentText, fontWeight: '700' }}>{t('weather.off')}</Text>
            </Pressable>
          ) : undefined
        }
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: theme.colors.surface }}>
        <Ionicons name="location-outline" size={18} color={theme.colors.textSecondary} />
        <TextInput
          value={q}
          onChangeText={(v) => {
            setQ(v);
            setMiss(false);
          }}
          onSubmitEditing={look}
          returnKeyType="search"
          placeholder={t('weather.placeholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={{ flex: 1, color: theme.colors.text, fontSize: 15, paddingVertical: 10 }}
        />
        {busy ? <ActivityIndicator color={theme.colors.accent} /> : (
          <Pressable hitSlop={10} onPress={look} accessibilityLabel={t('weather.find')}>
            <Ionicons name="search" size={20} color={theme.colors.accentText} />
          </Pressable>
        )}
      </View>
      {miss && <Text style={{ color: theme.colors.textSecondary, marginHorizontal: 16, marginTop: -6, marginBottom: 12, fontSize: 13 }}>{t('weather.notFound')}</Text>}
    </>
  );
}
