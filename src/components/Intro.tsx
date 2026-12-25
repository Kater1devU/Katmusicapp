// The opening film (introShader.ts). It runs on the UI thread, so loading the app underneath does not stall it.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Canvas, Fill, ImageShader, Shader, Skia, useImage } from '@shopify/react-native-skia';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { INTRO_SECONDS, INTRO_SETTLED, INTRO_SKSL } from './introShader';

const effect = Skia.RuntimeEffect.Make(INTRO_SKSL);

export function Intro({ onStart, onSettled, onDone }: { onStart: () => void; onSettled: () => void; onDone: () => void }) {
  const word = useImage(require('../../assets/intro-word.png'));
  const soft = useImage(require('../../assets/intro-word-soft.png'));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const t = useSharedValue(0);
  const calls = useRef({ onStart, onSettled, onDone });
  calls.current = { onStart, onSettled, onDone };
  const ready = !!effect && !!word && !!soft && size.width > 0;

  useEffect(() => {
    // never hold the app back if the shader or the picture fails to load
    const safety = setTimeout(() => {
      calls.current.onStart();
      calls.current.onSettled();
      calls.current.onDone();
    }, INTRO_SECONDS * 1000 + 1500);
    return () => clearTimeout(safety);
  }, []);
  useEffect(() => {
    if (!ready) return;
    calls.current.onStart();
    t.value = withTiming(INTRO_SECONDS, { duration: INTRO_SECONDS * 1000, easing: Easing.linear });
    const settle = setTimeout(() => calls.current.onSettled(), INTRO_SETTLED * 1000);
    const done = setTimeout(() => calls.current.onDone(), INTRO_SECONDS * 1000);
    return () => {
      clearTimeout(settle);
      clearTimeout(done);
    };
  }, [ready, t]);

  const uniforms = useDerivedValue(
    () => ({ res: [size.width, size.height], markSize: word ? [word.width(), word.height()] : [1, 1], t: t.value }),
    [size, word]
  );

  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={() => {
      calls.current.onSettled();
      calls.current.onDone();
    }}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
        {ready && (
          <Canvas style={StyleSheet.absoluteFill}>
            <Fill>
              <Shader source={effect!} uniforms={uniforms}>
                <ImageShader image={word} fit="none" rect={{ x: 0, y: 0, width: word!.width(), height: word!.height() }} />
                <ImageShader image={soft} fit="none" rect={{ x: 0, y: 0, width: word!.width(), height: word!.height() }} />
              </Shader>
            </Fill>
          </Canvas>
        )}
      </View>
    </Pressable>
  );
}
