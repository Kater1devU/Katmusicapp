// Theme Studio → Blocks: the theme dresses up for holidays by itself, or for the one picked here
import React from 'react';
import { ScrollView, View } from 'react-native';
import { SEASONS, seasonOn, setSeasonPick, useSeason, useSeasonPick, type SeasonPick } from '../data/seasons';
import { useT } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { Row } from './SettingsUI';
import { Tap } from './Tap';
import { Text } from './T';

// the next holiday from tomorrow on, and its first day
function comingUp() {
  const d = new Date();
  const now = seasonOn(d);
  let was = now;
  for (let i = 1; i <= 366; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    const s = seasonOn(day);
    if (s && s !== was) return { season: s, day };
    was = s;
  }
  return null;
}

export function SeasonRow() {
  const t = useT();
  const { theme } = useTheme();
  const pick = useSeasonPick();
  const on = useSeason();
  const next = React.useMemo(comingUp, [on]);
  const hint = pick === 'off' ? t('season.hintOff') : on ? t('season.hintOn', { name: t(`season.${on}`) }) : next ? t('season.hintNext', { name: t(`season.${next.season}`), day: `${next.day.getDate()}/${next.day.getMonth() + 1}` }) : undefined;
  const c = theme.colors;
  return (
    <>
      <Row title={t('season.title')} hint={hint} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
        {(['auto', 'off', ...SEASONS] as SeasonPick[]).map((id) => {
          const sel = pick === id;
          return (
            <Tap key={id} kind="button" radius={18} haptic="select" onPress={() => setSeasonPick(id)} accessibilityRole="radio" accessibilityState={{ selected: sel }}>
              <View style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: sel ? c.accent : c.surface }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: sel ? c.onAccent : c.text }}>{t(`season.${id}`)}</Text>
              </View>
            </Tap>
          );
        })}
      </ScrollView>
    </>
  );
}
