// Settings › Log: copy / send one day's log, or email it straight to the developer (Supabase Edge Function "send-log",
// which mails it to the developer through Resend). Logs are scrubbed of IP addresses and stream tokens first.
import { Platform, Share } from 'react-native';
import { kvGet, kvSet } from './db';
import { getDayLines, logToText, type DayMeta, type LogLine } from './applog';

// Bỏ địa chỉ IP và token trong link trước khi chia sẻ log
function scrubLog(text: string): string {
  return text
    .replace(/(https?:\/\/[^\s?]*googlevideo\.com[^\s?]*)\?\S*/g, '$1?…') // stream URLs carry ip=, signatures, tokens
    .replace(/([?&](?:ip|ipbits|sig|signature|lsig|key|token|pot)=)[^&\s]*/gi, '$1•')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '•.•.•.•') // IPv4
    .replace(/\b(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}\b/gi, '•:•:•'); // IPv6
}

export interface DeviceInfo { model: string; os: string; appVersion: string; updateId: string }

let infoP: Promise<DeviceInfo> | null = null;
export function deviceInfo(): Promise<DeviceInfo> {
  if (infoP) return infoP;
  infoP = (async () => {
    let model = '';
    let appVersion = '';
    try {
      appVersion = (require('expo-constants') as typeof import('expo-constants')).default.expoConfig?.version ?? '';
    } catch {}
    if (!model && Platform.OS === 'android') {
      const c = Platform.constants as { Brand?: string; Model?: string };
      model = [c.Brand, c.Model].filter(Boolean).join(' ');
    }
    const updateId = 'embedded';
    return { model: model || 'unknown device', os: `${Platform.OS} ${Platform.Version}`, appVersion, updateId };
  })();
  return infoP;
}

export function deviceId(): string {
  let id = kvGet<string>('zyx.deviceId');
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    kvSet('zyx.deviceId', id);
  }
  return id;
}

export async function dayText(day: string, lines?: LogLine[]): Promise<string> {
  const info = await deviceInfo();
  const body = logToText(lines ?? getDayLines(day));
  const head = `Kat log · ${day}\nDevice: ${info.model} · ${info.os} · Kat ${info.appVersion} · update ${info.updateId.slice(0, 8)}\n\n`;
  return scrubLog(head + body);
}

// Copy: the system share sheet (it has "Copy")
export async function copyDay(day: string, lines?: LogLine[]) {
  await Share.share({ message: await dayText(day, lines) }).catch(() => {});
}

// Send as a .txt file (iOS shares the file; Android's share sheet only takes text, so it sends the text)
export async function sendDayFile(day: string, lines?: LogLine[]) {
  const text = await dayText(day, lines);
  if (Platform.OS !== 'ios') return void Share.share({ message: text }).catch(() => {});
  try {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const f = new File(Paths.cache, `zyx-log-${day}.txt`);
    if (f.exists) f.delete();
    f.create();
    f.write(text);
    await Share.share({ url: f.uri });
  } catch {
    await Share.share({ message: text }).catch(() => {});
  }
}
