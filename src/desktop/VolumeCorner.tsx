// A speaker for the players that have no volume of their own (the phone's volume keys do it there). The mouse on it opens a
// slider beside it, a click mutes, the wheel turns it up and down.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Slider } from '../components/Slider';
import { Text } from '../components/T';
import { audio, musicSupported } from '../music/lazy';
import { useUserVolume } from '../player/userVolume';
import { desktop } from './bridge';
import { onVolumeStep, stepVolume, toggleMute } from './volume';

type Props = { size: number; style?: StyleProp<ViewStyle>; button: (muted: boolean, press: () => void) => React.ReactNode };
export const VolumeCorner = (p: Props) => (desktop ? <Corner {...p} /> : null);

function Corner({ size, style, button }: Props) {
  const [vol] = useUserVolume();
  const [open, setOpen] = useState(false);
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keep = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = ms ? setTimeout(() => setOpen(false), ms) : null;
  }, []);
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return;
    const enter = () => (keep(0), setOpen(true));
    const up = () => keep(500);
    const leave = (e: PointerEvent) => {
      if (e.buttons) window.addEventListener('pointerup', up, { once: true }); // still dragging the slider
      else up();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY) stepVolume(e.deltaY > 0 ? -0.05 : 0.05);
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('wheel', wheel, { passive: false });
    const off = onVolumeStep(() => {
      setOpen(true);
      if (!el.matches(':hover')) keep(1200);
    });
    return () => {
      off();
      keep(0);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('wheel', wheel);
    };
  }, [keep]);
  return (
    <View ref={box} collapsable={false} style={[{ width: size, height: size, zIndex: 20 }, style]}>
      {button(vol === 0, toggleMute)}
      {open && (
        <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={{ position: 'absolute', left: size, top: 0, height: size, paddingLeft: 6 }}>
          <View style={{ width: 176, height: size, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: 6, borderWidth: 2, borderColor: '#150E18', backgroundColor: 'rgba(38,28,44,0.96)' }}>
            <View style={{ flex: 1 }}>
              <Slider plain knob value={vol} thickness={6} fill="#FFF6E2" track="rgba(255,246,226,0.24)" onChange={(v) => musicSupported && audio().setUserVolume(v)} />
            </View>
            <Text style={{ color: '#FFF6E2', fontSize: 13, fontWeight: '700', width: 28, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{Math.round(vol * 100)}</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}
