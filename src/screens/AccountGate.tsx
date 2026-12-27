// The door of the app (27/12): one account for the phone and the computer, signed in once; from then on the library keeps
// itself the same everywhere. Without a network the app opens as always, only signing in needs one.
// A build whose src/data/sync/home.ts is empty has nowhere to sign in, so it has no door.
import React, { useEffect, useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageBackdrop } from '../components/AppBackground';
import { SignForm } from '../components/SignForm';
import { Text } from '../components/T';
import { lastEmail, useSync } from '../data/sync';
import { getHome } from '../data/sync/cloud';
import { useT } from '../i18n';
import { useNav } from '../nav/Nav';
import { SceneScope, useTheme } from '../theme/ThemeProvider';

export function AccountGate({ children }: { children: React.ReactNode }) {
  const shut = !useSync().email && !!getHome();
  const { reset } = useNav();
  useEffect(() => {
    if (shut) reset(); // the pages that were open belong to the person who left
  }, [shut, reset]);
  return (
    <>
      {!shut && children}
      {shut && (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(380)} style={[StyleSheet.absoluteFill, { zIndex: 1500, elevation: 1500 }]}>
          <SceneScope scene="sakura">
            <Door />
          </SceneScope>
        </Animated.View>
      )}
    </>
  );
}

const KAT = require('../../assets/kat-mark.png');
function Door() {
  const { theme } = useTheme();
  const t = useT();
  const inset = useSafeAreaInsets();
  const { text, textSecondary } = theme.colors;
  const [fresh, setFresh] = useState(() => !lastEmail()); // somebody was here before: most likely the same person
  const [typing, setTyping] = useState(false); // the keyboard is up: only the form, so that it fits above it
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: theme.background.color }}>
      <PageBackdrop live />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.page, { paddingTop: inset.top + 16, paddingBottom: (typing ? 0 : inset.bottom) + 16 }]}>
          <View style={styles.wrap}>
            {!typing && <Image source={KAT} accessibilityLabel="Kat" resizeMode="contain" style={styles.mark} />}
            <View style={styles.card}>
              {!typing && (
                <View style={{ gap: 4 }}>
                  <Text accessibilityRole="header" style={{ color: text, fontSize: 22, fontWeight: '800' }}>{t(fresh ? 'gate.new' : 'gate.in')}</Text>
                  <Text style={{ color: textSecondary, fontSize: 14, lineHeight: 20 }}>{t('gate.sub')}</Text>
                </View>
              )}
              <SignForm place={getHome()!} fresh={fresh} onFresh={setFresh} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16 },
  wrap: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  mark: { width: 150, height: 55, alignSelf: 'center', marginBottom: 22 },
  card: { borderRadius: 26, overflow: 'hidden', padding: 18, gap: 16, backgroundColor: 'rgba(38,29,50,0.86)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
});
