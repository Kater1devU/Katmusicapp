// Going into a friend's room with its code. The room knows which game it is
import React, { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { Text, TextInput } from '../../components/T';
import { useProfile } from '../../data/profile';
import { joinRoom, RoomError, type Room, type RoomTrouble } from '../../data/rooms';
import { useT, type StringKey } from '../../i18n';
import { isLightBg } from '../../theme/accents';
import { useTheme } from '../../theme/ThemeProvider';
import { gameOf } from './games';
import { Big, styles } from './parts';

export const troubleKey = (w: RoomTrouble) => `caro.err.${w}` as StringKey;

export function JoinByCode({ onRoom, onTrouble }: { onRoom: (r: Room) => void; onTrouble: (w: RoomTrouble | null) => void }) {
  const t = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const name = useProfile().name.slice(0, 24);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const join = async () => {
    if (busy || clean.length !== 6) return;
    Keyboard.dismiss();
    setBusy(true);
    onTrouble(null);
    try {
      const r = await joinRoom(clean, name);
      if (!gameOf(r.game)) throw new RoomError('old');
      onRoom(r);
      setCode('');
    } catch (e) {
      onTrouble(e instanceof RoomError ? e.why : 'server');
    }
    setBusy(false);
  };
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <TextInput
        value={clean}
        onChangeText={setCode}
        onSubmitEditing={() => void join()}
        placeholder={t('caro.code')}
        placeholderTextColor={c.textSecondary}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        style={[styles.code, { color: c.text, borderColor: c.border, backgroundColor: 'rgba(0,0,0,0.16)', letterSpacing: clean ? 5 : 0 }]}
      />
      <Big label={t('caro.join')} busy={busy} off={clean.length !== 6} onPress={() => void join()} />
    </View>
  );
}
export function Trouble({ why }: { why: RoomTrouble }) {
  const t = useT();
  const { theme } = useTheme();
  return <Text accessibilityLiveRegion="polite" style={{ color: isLightBg(theme.colors.bg) ? '#C62828' : '#FF8A80', fontSize: 14, lineHeight: 20 }}>{t(troubleKey(why))}</Text>;
}
