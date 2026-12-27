// Run by GitHub before a build: src/data/sync/home.ts must say where the accounts are, or the app would come out without its
// sign-up page. It prints nothing of what is in the file.
import fs from 'node:fs';
const stop = (m) => {
  console.log(`::error::${m}`);
  process.exit(1);
};
let text = '';
try {
  text = fs.readFileSync('src/data/sync/home.ts', 'utf8');
} catch {
  stop('Thieu file src/data/sync/home.ts');
}
const code = text.replace(/^\s*\/\/.*$/gm, '');
const of = (k) => (new RegExp(`\\b${k}\\s*:\\s*(['"\`])(.*?)\\1`).exec(code)?.[2] ?? '').trim();
const url = of('url');
const key = of('key');
let secret = /sb_secret_\w/.test(text);
try {
  secret ||= /service_role/.test(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString());
} catch {}
if (secret) stop('home.ts dang chua khoa BI MAT. Xoa khoa do trong Supabase, tao khoa moi va chi dien khoa publishable');
if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(url) && !/^[a-z0-9]{20}$/.test(url)) stop('Chua dien url trong src/data/sync/home.ts');
if (/^https:\/\/(www\.)?supabase\.com/i.test(url) && !/\/dashboard\/project\/[a-z0-9]{20}/.test(url)) stop('url trong home.ts la trang supabase.com, can dia chi dang https://xxxx.supabase.co');
if (!/^sb_publishable_[\w-]{10,}$/.test(key) && !/^eyJ/.test(key)) stop('Chua dien key trong src/data/sync/home.ts');
console.log('home.ts da dien dung');
