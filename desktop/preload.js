// What the page gets from the computer (src/desktop/bridge.ts has the types): one database file and one folder of its own
const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? '').slice(k.length + 3);
const ROOT = path.normalize(arg('kat-data'));
fs.mkdirSync(ROOT, { recursive: true });
const at = (rel) => {
  const p = path.normalize(path.join(ROOT, rel));
  if (p !== ROOT && !p.startsWith(ROOT + path.sep)) throw new Error('outside the app folder');
  return p;
};
const db = new DatabaseSync(path.join(ROOT, 'kat.db'));
const seen = new Map(); // prepared statements, kept
const prep = (sql) => {
  let s = seen.get(sql);
  if (!s) {
    if (seen.size > 300) seen.clear();
    seen.set(sql, (s = db.prepare(sql)));
  }
  return s;
};
const val = (a) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

contextBridge.exposeInMainWorld('katDesktop', {
  version: arg('kat-version'),
  secret: { get: () => ipcRenderer.sendSync('kat-secret'), set: (text) => ipcRenderer.sendSync('kat-secret', String(text)) },
  login: { start: (url) => ipcRenderer.invoke('kat-login', String(url)), stop: () => ipcRenderer.send('kat-login-stop') },
  db: {
    exec: (sql) => db.exec(sql),
    all: (sql, a) => prep(sql).all(...val(a)).map((r) => ({ ...r })),
    run: (sql, a) => {
      const r = prep(sql).run(...val(a));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
  },
  fs: {
    stat: (p) => {
      const s = fs.statSync(at(p), { throwIfNoEntry: false });
      return s ? { dir: s.isDirectory(), size: s.size } : null;
    },
    list: (p) => fs.readdirSync(at(p), { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory() })),
    mkdir: (p) => void fs.mkdirSync(at(p), { recursive: true }),
    remove: (p) => {
      if (at(p) !== ROOT) fs.rmSync(at(p), { recursive: true, force: true });
    },
    read: (p) => new Uint8Array(fs.readFileSync(at(p))),
    write: (p, data, append) => (append ? fs.appendFileSync : fs.writeFileSync)(at(p), typeof data === 'string' ? data : Buffer.from(data)),
    copy: (a, b) => fs.copyFileSync(at(a), at(b)),
    move: (a, b) => fs.renameSync(at(a), at(b)),
  },
});
