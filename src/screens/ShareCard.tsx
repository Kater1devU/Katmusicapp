// Share the lines you like as a tall picture (1080 × 1920, the size of a story) through Android's share sheet.
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Text } from '../components/T';
import { useT } from '../i18n';
import { ART } from '../components/blockArt';

const MAX = 4;
export function ShareCard({ visible, onClose, title, artist, thumb, lines, current }: { visible: boolean; onClose: () => void; title: string; artist: string; thumb?: string; lines: string[]; current: string }) {
  const t = useT();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  // opens with the line being sung already chosen
  useEffect(() => {
    if (!visible) return;
    const i = lines.indexOf(current);
    setPicked(i >= 0 && current ? [i] : []);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < MAX ? [...p, i].sort((a, b) => a - b) : p));
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', width: 1080, height: 1920, result: 'tmpfile' });
      await Sharing.shareAsync(uri.startsWith('file:') ? uri : `file://${uri}`, { mimeType: 'image/png' });
    } catch {
      Alert.alert(t('share.cardFailed'));
    }
    setBusy(false);
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.page}>
        <View ref={card} collapsable={false} style={styles.card}>
          <Image source={ART.banner} resizeMode="cover" style={styles.banner} />
          <View style={styles.body}>
            {thumb ? <Image source={{ uri: thumb }} style={styles.cover} /> : null}
            {picked.map((i) => (
              <Text key={i} allowFontScaling={false} style={styles.line}>{lines[i]}</Text>
            ))}
            <Text allowFontScaling={false} numberOfLines={2} style={styles.title}>{title}</Text>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.artist}>{artist}</Text>
          </View>
          <Text allowFontScaling={false} style={styles.brand}>KAT</Text>
        </View>
        {lines.length ? (
          <>
            <Text style={styles.hint}>{t('share.pick')}</Text>
            <ScrollView style={{ flex: 1, alignSelf: 'stretch' }}>
              {lines.map((l, i) => (
                <Pressable key={i} onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.includes(i) }} style={[styles.row, picked.includes(i) && styles.rowOn]}>
                  <Text style={styles.rowText}>{l}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={styles.buttons}>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.button}>
            <Text style={styles.rowText}>{t('common.close')}</Text>
          </Pressable>
          <Pressable onPress={share} accessibilityRole="button" style={[styles.button, { backgroundColor: '#FFB45C', opacity: busy ? 0.5 : 1 }]}>
            <Text style={{ color: '#24150F', fontWeight: '800', fontSize: 15 }}>{t('share.go')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#140E18', alignItems: 'center', paddingTop: 40, paddingBottom: 24, paddingHorizontal: 16 },
  card: { width: 216, height: 384, backgroundColor: '#24150F', overflow: 'hidden' },
  banner: { position: 'absolute', left: 0, bottom: 0, width: 216, height: 90 },
  body: { position: 'absolute', left: 14, right: 14, top: 18, bottom: 94, alignItems: 'center', justifyContent: 'center' },
  cover: { width: 100, height: 100, marginBottom: 10, borderWidth: 4, borderColor: '#8A5A2E' },
  line: { color: '#FFF1D8', fontSize: 12, fontWeight: '700', textAlign: 'center', marginBottom: 2 },
  title: { color: '#FFB45C', fontSize: 11, fontWeight: '800', textAlign: 'center', marginTop: 8 },
  artist: { color: 'rgba(255,241,216,0.7)', fontSize: 9, marginTop: 2 },
  brand: { position: 'absolute', right: 10, bottom: 6, color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  hint: { color: 'rgba(255,241,216,0.7)', fontSize: 13, marginVertical: 8 },
  row: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8 },
  rowOn: { backgroundColor: 'rgba(255,180,92,0.25)' },
  rowText: { color: '#FFF1D8', fontSize: 15 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 10 },
  button: { paddingVertical: 12, paddingHorizontal: 28, borderRadius: 14, backgroundColor: 'rgba(255,241,216,0.1)' },
});
