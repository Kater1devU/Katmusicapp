// Google, or email and password: a new account or one that is there already. Used by the door of the app (screens/AccountGate.tsx) and by
// the Account page of a build that has no place of its own (screens/SyncScreen.tsx).
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cacheGet, cacheSet } from '../data/db';
import { connect, connectGoogle, lastEmail, useSync, willMerge } from '../data/sync';
import { CloudError, hasGoogle, type Place } from '../data/sync/cloud';
import { GoogleError, stopGoogle } from '../data/sync/google';
import { desktop } from '../desktop/bridge';
import { log } from '../data/applog';
import { useT, type StringKey } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { Tap } from './Tap';
import { Text, TextInput } from './T';

const okEmail = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());

// The Google button is there once Google is turned on in Supabase: asked every time, so no new build is needed for it
const GOOGLE = 'sync.hasGoogle';
function useGoogle(place: Place) {
  const [on, setOn] = useState(() => cacheGet<boolean>(GOOGLE)?.value === true);
  useEffect(() => {
    let over = false;
    let id: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const r = await hasGoogle(place);
      if (over) return;
      if (r === null) id = setTimeout(look, 5000); // no network yet
      else {
        cacheSet(GOOGLE, r);
        setOn(r);
      }
    };
    void look();
    return () => {
      over = true;
      clearTimeout(id);
    };
  }, [place]);
  return on && (!desktop || !!desktop.login);
}

export function SignForm({ place, fresh, onFresh }: { place: Place; fresh: boolean; onFresh: (v: boolean) => void }) {
  const { theme } = useTheme();
  const t = useT();
  const { text, textSecondary, accent, onAccent } = theme.colors;
  const dark = theme.colors.glassTint === 'dark';
  const box = dark ? { backgroundColor: 'rgba(255,255,255,0.09)', borderColor: 'rgba(255,255,255,0.2)' } : { backgroundColor: 'rgba(0,0,0,0.04)', borderColor: 'rgba(0,0,0,0.2)' };
  const expired = useSync().trouble === 'expired';
  const [last] = useState(lastEmail);
  const [merges] = useState(willMerge);
  const [name, setName] = useState(() => cacheGet<{ name?: string }>('profile')?.value?.name ?? '');
  const [email, setEmail] = useState(last);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [open, setOpen] = useState(false); // the password is readable
  const [stage, setStage] = useState<'' | 'in' | 'library' | 'google'>('');
  const google = useGoogle(place);
  const [bad, setBad] = useState<StringKey | null>(expired ? 'sync.why.expired' : null);
  const mail = useRef<TextInput>(null);
  const first = useRef<TextInput>(null);
  const second = useRef<TextInput>(null);

  const wrong = (): StringKey | null => {
    if (!okEmail(email)) return 'sync.why.email';
    if (fresh && pass.length < 8) return 'sync.short';
    if (!pass) return 'sync.noPass';
    return fresh && pass !== again ? 'sync.noMatch' : null;
  };
  const fail = (e: unknown) => {
    const why = e instanceof CloudError ? e.why : 'server';
    if (e instanceof GoogleError) setBad(e.message === 'port' ? 'sync.googlePort' : 'sync.googleBad');
    else setBad(why === 'offline' ? 'sync.noNet' : why === 'server' ? 'sync.srv' : `sync.why.${why}`);
    log('ui', `sign-in failed: ${why} ${(e as Error)?.message ?? e} · src/components/SignForm.tsx`);
    setStage('');
  };
  const goGoogle = async (late = false) => {
    if (stage) return;
    setBad(null);
    if (!late) setStage('google');
    try {
      if (!(await connectGoogle(place, () => setStage('library'), late))) setStage('');
    } catch (e) {
      fail(e);
    }
  };
  // Android closed the app while the browser was open: the answer opened it again
  useEffect(() => {
    void goGoogle(true);
    return stopGoogle;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async () => {
    if (stage) return;
    const w = wrong();
    setBad(w);
    if (w) return;
    setStage('in');
    try {
      await connect(place, email, pass, fresh, name, () => setStage('library'));
    } catch (e) {
      fail(e);
    }
  };
  const change = (set: (v: string) => void) => (v: string) => {
    set(v);
    if (bad) setBad(null);
  };
  const field: TextInputProps = { placeholderTextColor: textSecondary, autoCorrect: false, editable: !stage, submitBehavior: 'submit', style: [styles.input, box, { color: text }] };
  const secret: TextInputProps = { ...field, autoCapitalize: 'none', secureTextEntry: !open, autoComplete: fresh ? 'new-password' : 'current-password' };
  const others = !!last && okEmail(email) && email.trim().toLowerCase() !== last.toLowerCase();
  return (
    <View style={{ gap: 10 }}>
      {google && (
        <>
          <Tap kind="button" radius={23} onPress={() => void goGoogle()} disabled={!!stage} style={[styles.btn, { flexDirection: 'row', gap: 10, backgroundColor: '#FFFFFF', opacity: stage && stage !== 'google' ? 0.5 : 1 }]}>
            <Ionicons name="logo-google" size={18} color="#1F1F1F" />
            <Text style={{ color: '#1F1F1F', fontWeight: '700', fontSize: 15 }}>{t(stage === 'google' ? 'sync.googleWait' : 'sync.google')}</Text>
          </Tap>
          <Text style={{ color: textSecondary, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>{t('sync.googleHost', { host: place.url.replace('https://', '') })}</Text>
          {stage === 'google' && desktop ? (
            <Tap kind="button" radius={12} onPress={stopGoogle} style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 14 }}>
              <Text style={{ color: text, fontSize: 13, fontWeight: '700' }}>{t('common.cancel')}</Text>
            </Tap>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 }}>
              <View style={[styles.line, { backgroundColor: box.borderColor }]} />
              <Text style={{ color: textSecondary, fontSize: 12, fontWeight: '600' }}>{t('sync.orEmail')}</Text>
              <View style={[styles.line, { backgroundColor: box.borderColor }]} />
            </View>
          )}
        </>
      )}
      <View accessibilityRole="tablist" style={[styles.seg, box]}>
        {[true, false].map((f) => (
          <Tap key={String(f)} kind="button" radius={16} disabled={!!stage} onPress={() => (onFresh(f), setBad(null))} accessibilityRole="tab" accessibilityState={{ selected: fresh === f }} style={[styles.segItem, fresh === f && { backgroundColor: accent }]}>
            <Text style={{ color: fresh === f ? onAccent : textSecondary, fontSize: 14, fontWeight: '800' }}>{t(f ? 'sync.signUp' : 'sync.signIn')}</Text>
          </Tap>
        ))}
      </View>
      {fresh && <TextInput {...field} value={name} onChangeText={change(setName)} placeholder={t('sync.name')} maxLength={24} autoComplete="name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => mail.current?.focus()} />}
      <TextInput {...field} ref={mail} value={email} onChangeText={change(setEmail)} placeholder={t('sync.email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" returnKeyType="next" onSubmitEditing={() => first.current?.focus()} />
      <View>
        <TextInput {...secret} ref={first} value={pass} onChangeText={change(setPass)} placeholder={t(fresh ? 'sync.password8' : 'sync.password')} returnKeyType={fresh ? 'next' : 'go'} onSubmitEditing={() => (fresh ? second.current?.focus() : void go())} style={[secret.style, { paddingRight: 48 }]} />
        <Tap kind="button" radius={14} onPress={() => setOpen(!open)} accessibilityLabel={t(open ? 'sync.hide' : 'sync.show')} style={styles.eye}>
          <Ionicons name={open ? 'eye-off-outline' : 'eye-outline'} size={20} color={textSecondary} />
        </Tap>
      </View>
      {fresh && <TextInput {...secret} ref={second} value={again} onChangeText={change(setAgain)} placeholder={t('sync.passwordAgain')} returnKeyType="go" onSubmitEditing={() => void go()} />}
      {bad ? <Text accessibilityRole="alert" style={[styles.bad, { color: dark ? '#FF9A90' : '#B3261E' }]}>{t(bad)}</Text> : null}
      <Tap kind="button" radius={23} onPress={() => void go()} disabled={!!stage} style={[styles.btn, { backgroundColor: accent, opacity: stage ? 0.7 : 1 }]}>
        <Text style={{ color: onAccent, fontWeight: '800', fontSize: 15 }}>{t(stage === 'library' ? 'sync.loading' : stage === 'in' ? 'sync.wait' : fresh ? 'sync.signUp' : 'sync.signIn')}</Text>
      </Tap>
      {others || merges || fresh ? (
        <Text style={{ color: textSecondary, fontSize: 12, lineHeight: 17 }}>
          {[others ? t('sync.elsewhere', { email: last }) : merges ? t('sync.merge') : '', fresh ? t('sync.forgot') : ''].filter(Boolean).join(' ')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, minHeight: 46, borderWidth: 1 },
  eye: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 46, alignItems: 'center', justifyContent: 'center' },
  btn: { height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 19, padding: 3, borderWidth: 1 },
  segItem: { flex: 1, height: 36, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, height: 1 },
  bad: { fontSize: 13, lineHeight: 18 },
});
