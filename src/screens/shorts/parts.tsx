// What both ways of showing Shorts share: the bar with the topics, a message, the look
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Tap } from '../../components/Tap';
import { Text, TextInput } from '../../components/T';
import { desktop } from '../../desktop/bridge';
import { useT } from '../../i18n';
import { addOwn, own, TOPICS, type Topic } from './topics';

export const INK = '#FFFFFF';

export function Message({ icon, text, button, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string; button?: string; onPress?: () => void }) {
  return (
    <View style={{ alignItems: 'center', maxWidth: 340, paddingHorizontal: 24, gap: 14 }}>
      <Ionicons name={icon} size={40} color="rgba(255,255,255,0.8)" />
      <Text style={{ color: INK, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>{text}</Text>
      {button ? (
        <Tap kind="button" radius={20} onPress={onPress} style={{ height: 40, paddingHorizontal: 22, borderRadius: 20, backgroundColor: INK, justifyContent: 'center' }}>
          <Text style={{ color: '#111111', fontSize: 15, fontWeight: '700' }}>{button}</Text>
        </Tap>
      ) : null}
    </View>
  );
}

// ---- back, topics, a topic of one's own
// sharp: YouTube's own page is below it (computers only)
export function Top({ topic, onPick, onBack, top, sharp, onQuality }: { topic: Topic; onPick: (t: Topic) => void; onBack: () => void; top: number; sharp?: boolean; onQuality: () => void }) {
  const t = useT();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [mine, setMine] = useState(own);
  const all = useMemo(() => [TOPICS[0], ...(sharp ? [] : [TOPICS[TOPICS.length - 1]]), ...mine, ...TOPICS.slice(1, -1)], [mine, sharp]);
  const send = () => {
    const q = text.trim().slice(0, 60);
    setTyping(false);
    setText('');
    if (!q) return;
    addOwn(q);
    setMine(own());
    onPick({ id: `own:${q}`, label: q, queries: [q] });
  };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>
      {sharp ? null : <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top + 84 }} />}
      <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: top + 8, paddingHorizontal: 10, height: top + 56 }}>
        <Tap kind="button" radius={20} onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.small}>
          <Ionicons name="chevron-back" size={22} color={INK} />
        </Tap>
        {typing ? (
          <TextInput
            autoFocus
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            onBlur={() => !text.trim() && setTyping(false)}
            placeholder={t('shorts.type')}
            placeholderTextColor="rgba(255,255,255,0.6)"
            returnKeyType="search"
            maxLength={60}
            style={styles.field}
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }} {...({ dataSet: { chips: '1' } } as object)}>
            {all.map((x) => {
              const on = x.id === topic.id;
              return (
                <Tap key={x.id} kind="button" radius={16} onPress={() => onPick(x)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.chip, { backgroundColor: on ? INK : 'rgba(0,0,0,0.45)' }]}>
                  <Text numberOfLines={1} style={{ color: on ? '#111111' : INK, fontSize: 13.5, fontWeight: '700', maxWidth: 160 }}>{x.key ? t(x.key) : x.label}</Text>
                </Tap>
              );
            })}
          </ScrollView>
        )}
        {desktop && !typing ? (
          <View style={styles.quality}>
            {([false, true] as const).map((x) => (
              <Tap key={String(x)} kind="button" radius={14} onPress={() => x !== !!sharp && onQuality()} accessibilityRole="tab" accessibilityState={{ selected: x === !!sharp }} accessibilityLabel={t(x ? 'shorts.sharpHint' : 'shorts.lightHint')} style={[styles.half, x === !!sharp && { backgroundColor: INK }]}>
                <Text style={{ color: x === !!sharp ? '#111111' : INK, fontSize: 12.5, fontWeight: '700' }}>{x ? t('shorts.sharp') : '360p'}</Text>
              </Tap>
            ))}
          </View>
        ) : null}
        <Tap kind="button" radius={20} onPress={() => (typing ? send() : setTyping(true))} accessibilityRole="button" accessibilityLabel={t('shorts.type')} style={styles.small}>
          <Ionicons name={typing ? 'arrow-forward' : 'search'} size={20} color={INK} />
        </Tap>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000000', overflow: 'hidden' },
  card: { backgroundColor: '#000000', overflow: 'hidden' },
  middle: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  big: { width: 78, height: 78, borderRadius: 39, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  lost: { position: 'absolute', left: 24, right: 24, top: '46%', textAlign: 'center', color: INK, fontSize: 15, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  shade: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  small: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  chip: { height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center' },
  quality: { flexDirection: 'row', height: 32, borderRadius: 16, padding: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  half: { height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: 'center' },
  field: { flex: 1, height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: 'rgba(0,0,0,0.6)', color: INK, fontSize: 15, paddingVertical: 0 },
});
