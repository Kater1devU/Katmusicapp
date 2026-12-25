// The shelf that fills up with listening time, and the standby screen.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Group, Rect } from '@shopify/react-native-skia';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from '../components/T';
import { useT } from '../i18n';
import { getHoursTotal } from '../data/db';
import { shelfPixels } from './roomDecor';

export function useListenedHours(active: boolean) {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (active) setH(getHoursTotal());
  }, [active]);
  return h;
}

// ---- drawn inside the room's canvas
export function ListeningShelf({ hours }: { hours: number }) {
  return (
    <Group>
      {shelfPixels(hours).map(([x, y, w, h, c], i) => (
        <Rect key={i} x={x} y={y} width={w} height={h} color={c} />
      ))}
    </Group>
  );
}

// ---- standby: only the fire, the clock and the song stay lit, and the screen does not sleep. A tap leaves it
export function Standby({ title, artist, hole, onExit }: { title: string; artist: string; hole: { x: number; y: number; w: number; h: number }; onExit: () => void }) {
  useKeepAwake();
  const t = useT();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  const z = (n: number) => `${n}`.padStart(2, '0');
  const drift = (now.getMinutes() % 5) * 4; // the numbers move a little, so that they do not burn into an OLED screen
  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={onExit} accessibilityRole="button" accessibilityLabel={t('common.close')}>
      <View style={[styles.dark, { left: 0, right: 0, top: 0, height: hole.y }]} />
      <View style={[styles.dark, { left: 0, width: hole.x, top: hole.y, height: hole.h }]} />
      <View style={[styles.dark, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
      <View style={[styles.dark, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
      <View style={{ position: 'absolute', left: 24, right: 24, top: hole.y * 0.28 + drift, alignItems: 'center' }}>
        <Text allowFontScaling={false} style={styles.clock}>{`${z(now.getHours())}:${z(now.getMinutes())}`}</Text>
        <Text numberOfLines={2} style={styles.song}>{title}</Text>
        <Text numberOfLines={1} style={styles.artist}>{artist}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dark: { position: 'absolute', backgroundColor: 'rgba(6,3,8,0.9)' },
  clock: { color: '#FFE3B8', fontSize: 68, fontWeight: '800' },
  song: { color: '#FFF1D8', fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 10 },
  artist: { color: 'rgba(255,241,216,0.65)', fontSize: 14, marginTop: 4 },
});
