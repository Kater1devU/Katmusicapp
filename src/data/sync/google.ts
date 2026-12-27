// Signing in with Google. It happens in a browser (Google allows it nowhere else): Supabase sends the person to Google and
// hands back a code, which only this app can turn into a sign-in, because it alone knows the secret the request was made
// with (PKCE). On the phone the answer comes to kat://login, on the computer to an address of this computer itself
// (desktop/main.js). Both must be in Supabase under Authentication > URL Configuration > Redirect URLs.
import { uuid } from 'expo-modules-core';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { desktop } from '../../desktop/bridge';
import { cacheDel, cacheGet, cacheSet } from '../db';
import type { Place } from './cloud';
import { sha256url } from './sha256';

export const BACK_PHONE = 'kat://login';
export const BACK_COMPUTER = 'http://127.0.0.1:47831/login';
export type Ticket = { code: string; verifier: string };
export class GoogleError extends Error {}

const WAITING = 'sync.google'; // the secret of a sign-in on its way: Android may close the app while the browser is open
const FRESH_MS = 10 * 60000;
const codeIn = (url: string) => {
  const m = /[?&]code=([^&#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
};

// null: the person closed the browser or pressed Cancel
export async function askGoogle(p: Place): Promise<Ticket | null> {
  const verifier = `${uuid.v4()}${uuid.v4()}${uuid.v4()}`.replace(/-/g, '');
  const back = desktop ? BACK_COMPUTER : BACK_PHONE;
  const url = `${p.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}&code_challenge=${sha256url(verifier)}&code_challenge_method=s256&prompt=select_account`;
  if (desktop) {
    const r = await desktop.login?.start(url);
    if (!r) return null;
    if (!r.code) throw new GoogleError(r.error);
    return { code: r.code, verifier };
  }
  cacheSet(WAITING, verifier);
  const r = await WebBrowser.openAuthSessionAsync(url, back);
  cacheDel(WAITING);
  if (r.type !== 'success') return null;
  const code = codeIn(r.url);
  if (!code) throw new GoogleError(r.url.replace(/^[^?#]*/, '').slice(0, 200));
  return { code, verifier };
}
export const stopGoogle = () => desktop?.login?.stop();

// the app was closed while the browser was open, and the answer has just opened it again
export async function lateTicket(): Promise<Ticket | null> {
  if (desktop) return null;
  const was = cacheGet<string>(WAITING);
  if (!was) return null;
  cacheDel(WAITING);
  const url = await Linking.getInitialURL().catch(() => null);
  const code = url?.startsWith(BACK_PHONE) ? codeIn(url) : null;
  return code && Date.now() - was.at < FRESH_MS ? { code, verifier: was.value } : null;
}
