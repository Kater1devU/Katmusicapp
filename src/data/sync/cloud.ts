// The person's own Supabase project (supabase/kat.sql makes the tables): signing in, and the two calls that send and fetch.
// Plain requests; the app needs nothing else of Supabase.
import { desktop } from '../../desktop/bridge';
import { cacheDel, cacheGet, cacheSet } from '../db';
import { HOME } from './home';

export type Place = { url: string; key: string };
type Session = { access: string; refresh: string; until: number; id: string; email: string };
export type Trouble = 'offline' | 'login' | 'taken' | 'weak' | 'email' | 'closed' | 'slow' | 'full' | 'unconfirmed' | 'expired' | 'key' | 'tables' | 'paused' | 'server';
export class CloudError extends Error {
  constructor(
    public why: Trouble,
    detail = ''
  ) {
    super(detail || why);
  }
}

// ---- where it is. The address and the publishable key are made to be in apps; the secret key never belongs here
const PLACE = 'sync.place';
let home: Place | null | undefined;
export const getHome = () => (home === undefined ? (home = checkPlace(HOME.url, HOME.key) === 'ok' ? { url: cleanUrl(HOME.url), key: HOME.key.trim() } : null) : home);
export const getPlace = () => cacheGet<Place>(PLACE)?.value ?? getHome();
export const isHome = (p: Place | null) => !!p && p.url === getHome()?.url;
export const setPlace = (p: Place) => cacheSet(PLACE, p);
const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
export const linkCode = (p: Place) => `kat1.${b64(JSON.stringify([p.url, p.key]))}`;
export function readCode(text: string): Place | null {
  const m = /kat1\.([A-Za-z0-9_-]+)/.exec(text);
  if (!m) return null;
  try {
    const [url, key] = JSON.parse(unb64(m[1])) as [string, string];
    return checkPlace(url, key) === 'ok' ? { url: cleanUrl(url), key: key.trim() } : null;
  } catch {
    return null;
  }
}
export function cleanUrl(s: string) {
  const v = s.trim().replace(/\/+$/, '');
  const page = /supabase\.com\/dashboard\/project\/([a-z0-9]{20})/.exec(v); // the address bar of the dashboard, not of the project
  if (page) return `https://${page[1]}.supabase.co`;
  const m = /^(https:\/\/[a-z0-9.-]+)/i.exec(v);
  if (m) return m[1].toLowerCase();
  return /^[a-z0-9]{20}$/.test(v) ? `https://${v}.supabase.co` : v; // the project's id alone
}
export function checkPlace(url: string, key: string): 'ok' | 'url' | 'key' | 'secret' {
  const k = key.trim();
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(cleanUrl(url)) || /^https:\/\/(www\.)?supabase\.com$/.test(cleanUrl(url))) return 'url';
  if (/^sb_secret_/.test(k)) return 'secret';
  if (/^eyJ/.test(k)) {
    try {
      if (/service_role/.test(unb64(k.split('.')[1]))) return 'secret';
    } catch {}
    return 'ok'; // the older kind of public key
  }
  return /^sb_publishable_[\w-]{10,}$/.test(k) ? 'ok' : 'key';
}

// ---- who is signed in. On a computer kept locked by Windows (desktop/main.js), on the phone in the app's own space
const SESSION = 'sync.session';
let session: Session | null | undefined;
export function getSession(): Session | null {
  if (session !== undefined) return session;
  try {
    const locked = desktop?.secret?.get();
    session = locked ? (JSON.parse(locked) as Session) : (cacheGet<Session>(SESSION)?.value ?? null);
  } catch {
    session = null;
  }
  return session;
}
function keep(s: Session | null) {
  session = s;
  const locked = desktop?.secret?.set(s ? JSON.stringify(s) : '');
  if (s && !locked) cacheSet(SESSION, s);
  else cacheDel(SESSION);
}

// body null: only reading
async function ask(p: Place, path: string, body: unknown, token?: string): Promise<{ status: number; json: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const stop = new AbortController();
  const id = setTimeout(() => stop.abort(), 20000);
  let r: Response;
  let text: string;
  try {
    r = await fetch(p.url + path, {
      method: body === null ? 'GET' : 'POST',
      headers: { apikey: p.key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : null) },
      body: body === null ? undefined : JSON.stringify(body),
      signal: stop.signal,
    });
    text = await r.text();
  } catch (e) {
    throw new CloudError('offline', String((e as Error)?.message ?? e));
  } finally {
    clearTimeout(id);
  }
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    if (r.status === 502) throw new CloudError('offline', text.slice(0, 120)); // the shell could not reach it
  }
  if (r.status === 540) throw new CloudError('paused');
  if (r.status === 401 && /api key/i.test(text)) throw new CloudError('key');
  return { status: r.status, json };
}
const toSession = (j: any): Session => ({ access: j.access_token, refresh: j.refresh_token, until: Date.now() + (Number(j.expires_in) || 3600) * 1000, id: j.user.id, email: j.user.email ?? '' }); // eslint-disable-line @typescript-eslint/no-explicit-any

// a new account, or one that is there already
export async function signIn(p: Place, email: string, password: string, fresh = false): Promise<Session> {
  const { status, json } = await ask(p, fresh ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', { email: email.trim(), password });
  if (status !== 200 || !json?.access_token) {
    const code = String(json?.error_code ?? json?.code ?? json?.error ?? '');
    if (fresh && status === 200) throw new CloudError('unconfirmed'); // made, but the project waits for a click in a mail
    if (/not_confirmed/.test(code)) throw new CloudError('unconfirmed');
    if (/already_exists|email_exists/.test(code)) throw new CloudError('taken');
    if (/weak_password/.test(code)) throw new CloudError('weak');
    if (/signup_disabled/.test(code)) throw new CloudError('closed');
    if (/email_address|validation_failed/.test(code)) throw new CloudError('email');
    if (status === 429) throw new CloudError('slow');
    if (status === 404) throw new CloudError('key');
    if (status === 400 || /invalid_credentials|invalid_grant/.test(code)) throw new CloudError('login');
    throw new CloudError('server', `${status} ${code}`);
  }
  setPlace(p);
  const s = toSession(json);
  keep(s);
  return s;
}
// back from Google with a code (google.ts). Also what Google says the person is called
export async function signInWithCode(p: Place, code: string, verifier: string): Promise<{ session: Session; name: string; picture: string | null }> {
  const { status, json } = await ask(p, '/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: verifier });
  if (status !== 200 || !json?.access_token) throw new CloudError('server', `google ${status} ${String(json?.error_code ?? json?.msg ?? '')}`);
  setPlace(p);
  const session = toSession(json);
  keep(session);
  const m = json.user.user_metadata ?? {};
  const picture = String(m.avatar_url ?? m.picture ?? '');
  return { session, name: String(m.full_name ?? m.name ?? '').trim().slice(0, 24), picture: /^https:\/\//.test(picture) ? picture : null };
}
// has the owner of the place turned Google on? null: could not ask
export async function hasGoogle(p: Place): Promise<boolean | null> {
  try {
    const { status, json } = await ask(p, '/auth/v1/settings', null);
    return status === 200 ? json?.external?.google === true : null;
  } catch {
    return null;
  }
}
export function signOut() {
  const s = getSession();
  const p = getPlace();
  keep(null);
  if (s && p) ask(p, '/auth/v1/logout?scope=local', {}, s.access).catch(() => {});
}

let renewing: Promise<void> | null = null;
function renew(p: Place, s: Session) {
  renewing ??= (async () => {
    const { status, json } = await ask(p, '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh });
    if (getSession() !== s) return; // signed out meanwhile: stays so
    if (status === 200 && json?.access_token) return keep(toSession(json));
    if (status >= 500 || status === 429) throw new CloudError('server', String(status));
    keep(null);
    throw new CloudError('expired');
  })().finally(() => (renewing = null));
  return renewing;
}

export async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const p = getPlace();
  if (!p || !getSession()) throw new CloudError('expired');
  // signed out in the meantime: nothing to ask with
  const now = () => {
    const s = getSession();
    if (!s) throw new CloudError('expired');
    return s;
  };
  if (now().until < Date.now() + 60000) await renew(p, now());
  let r = await ask(p, `/rest/v1/rpc/${fn}`, args, now().access);
  if (r.status === 401) {
    await renew(p, now());
    r = await ask(p, `/rest/v1/rpc/${fn}`, args, now().access);
  }
  if (r.status === 404) throw new CloudError('tables');
  if (r.json?.code === '53400') throw new CloudError('full');
  if (r.status >= 300) throw new CloudError('server', `${r.status} ${r.json?.message ?? ''}`);
  return r.json as T;
}
