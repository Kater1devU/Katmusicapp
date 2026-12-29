// Kat on a computer: a window around the web build of the app (web/), plus what a page cannot do by itself.
//   kat://app/...           the app's own pages and pictures
//   kat://app/net/<address> a request to the internet, sent from here with the headers the app asked for
//   kat://app/file/<path>   a file the app saved (songs, covers, backgrounds)
const { Menu, app, BrowserWindow, ipcMain, net, protocol, safeStorage, session, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { Readable } = require('stream');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'kat', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
// Songs and settings live in a folder next to Kat.exe (KatData), not on drive C:. A new version unpacked over the old one
// finds them there. Where that folder cannot be written, the usual place is used
if (process.env.KAT_DATA) app.setPath('userData', process.env.KAT_DATA);
else if (app.isPackaged) {
  const beside = path.join(path.dirname(process.execPath), 'KatData');
  try {
    fs.mkdirSync(beside, { recursive: true });
    fs.accessSync(beside, fs.constants.W_OK);
    app.setPath('userData', beside);
  } catch {}
}
app.disableDomainBlockingFor3DAPIs(); // the graphics driver restarted: the page may use it again, instead of staying black
// Covered by another window (a game) the page stops drawing (src/desktop/frames.ts), but its clocks keep their pace: they
// bring the next song
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.setAppUserModelId('com.kat.music.desktop'); // the name on Windows' own media controls
if (!app.requestSingleInstanceLock()) app.quit();

const WEB = path.join(__dirname, 'web');
const DATA = path.join(app.getPath('userData'), 'kat');
const inside = (root, rel) => {
  const p = path.normalize(path.join(root, rel));
  return p === root || p.startsWith(root + path.sep) ? p : null;
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.wav': 'audio/wav' };

// a file, or the part of it that was asked for (songs are read in pieces and jumped around in)
async function serve(file, request) {
  let size;
  try {
    const s = await fs.promises.stat(file);
    if (!s.isFile()) return new Response('', { status: 404 });
    size = s.size;
  } catch {
    return new Response('', { status: 404 });
  }
  const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) {
    const r = await net.fetch(pathToFileURL(file).toString());
    return new Response(r.body, { headers: { ...headers, 'content-length': String(size) } });
  }
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  if (from >= size || from > to) return new Response('', { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: from, end: to })), { status: 206, headers: { ...headers, 'content-length': String(to - from + 1), 'content-range': `bytes ${from}-${to}/${size}` } });
}

// One request to the internet. net.request rather than net.fetch: that one drops any request that names its own Origin
function ask(target, { method = 'GET', headers = {}, body, signal } = {}) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(new Error('aborted'));
    const q = net.request({ url: target, method, redirect: 'follow', referrerPolicy: 'unsafe-url', credentials: headers.cookie ? 'omit' : 'include', useSessionCookies: !headers.cookie, bypassCustomProtocolHandlers: true });
    let url = target;
    const stop = () => q.abort();
    signal?.addEventListener('abort', stop);
    for (const [k, v] of Object.entries(headers)) {
      try {
        q.setHeader(k, v);
      } catch {}
    }
    q.on('redirect', (_status, _method, to) => {
      url = to;
      q.followRedirect();
    });
    q.on('error', no);
    q.on('abort', () => no(new Error('aborted')));
    q.on('response', (m) => {
      const h = new Headers();
      for (const [k, v] of Object.entries(m.headers)) {
        try {
          h.set(k, Array.isArray(v) ? v.join(', ') : String(v));
        } catch {}
      }
      m.on('end', () => signal?.removeEventListener('abort', stop));
      m.on('error', () => {});
      ok({ status: m.statusCode, headers: h, url, body: Readable.toWeb(m) });
    });
    if (body?.length) q.write(body);
    q.end();
  });
}

// YouTube's song servers refuse (403) to send a whole song in one go but give it in pieces, which is how the phone's
// player asks for it. The page's <audio> asks for everything from a point on: it gets one long answer, put together here
// from pieces that are fetched as it plays
const PIECE = Number(process.env.KAT_PIECE) || 1_000_000;
const IN_PIECES = process.env.KAT_PIECES ? new RegExp(process.env.KAT_PIECES) : /(^|\.)googlevideo\.com$/;
async function inPieces(target, range, signal) {
  const from = Number(/^bytes=(\d+)-$/.exec(range ?? '')?.[1] ?? 0);
  const stop = new AbortController();
  signal?.addEventListener('abort', () => stop.abort());
  const get = async (a, total) => {
    for (let go = 0; ; go++) {
      try {
        const r = await ask(target, { headers: { range: `bytes=${a}-${Math.min(a + PIECE, total) - 1}` }, signal: stop.signal });
        if (r.status < 500 || go >= 2) return r;
      } catch (e) {
        if (stop.signal.aborted || go >= 2) throw e;
      }
      await new Promise((ok) => setTimeout(ok, 500 * (go + 1)));
    }
  };
  const first = await get(from, Infinity);
  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(first.headers.get('content-range') ?? '');
  if (first.status !== 206 || !m) return new Response(first.body, { status: first.status, headers: { 'content-type': first.headers.get('content-type') ?? 'application/octet-stream' } });
  const total = Number(m[3]);
  let at = from;
  let reader = first.body.getReader();
  const body = new ReadableStream({
    async pull(out) {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (!done) {
            at += value.length;
            out.enqueue(value);
            return;
          }
          if (at >= total) return out.close();
          const r = await get(at, total);
          if (r.status !== 206) throw new Error(`HTTP ${r.status}`);
          reader = r.body.getReader();
        }
      } catch (e) {
        out.error(e);
      }
    },
    cancel() {
      stop.abort();
    },
  });
  const headers = { 'content-type': first.headers.get('content-type') ?? 'audio/mp4', 'accept-ranges': 'bytes', 'content-length': String(total - from) };
  if (!range) return new Response(body, { status: 200, headers });
  return new Response(body, { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${total - 1}/${total}` } });
}

async function outside(target, request) {
  if (!/^https:\/\//.test(target)) return new Response('', { status: 400 });
  let headers = {};
  try {
    headers = JSON.parse(decodeURIComponent(request.headers.get('x-kat-headers') ?? '%7B%7D'));
  } catch {}
  // <audio> and <img> ask without the app's own list: the piece they want is still passed on
  const range = request.headers.get('range');
  if (range && !headers.range) headers.range = range;
  if (request.method === 'GET' && !request.headers.has('x-kat-headers') && (!range || /^bytes=\d+-$/.test(range)) && IN_PIECES.test(new URL(target).hostname)) {
    try {
      return await inPieces(target, range, request.signal);
    } catch (e) {
      return new Response(String(e?.message ?? e), { status: 502 });
    }
  }
  delete headers['content-length'];
  delete headers.host;
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : Buffer.from(await request.arrayBuffer());
  try {
    const r = await ask(target, { method: request.method, headers, body, signal: request.signal });
    const out = new Headers(r.headers);
    for (const h of ['content-encoding', 'content-security-policy', 'set-cookie', 'cross-origin-resource-policy']) out.delete(h);
    if (r.headers.get('content-encoding')) out.delete('content-length');
    out.set('x-kat-url', encodeURIComponent(r.url)); // where it ended up, after redirects
    return new Response([101, 204, 205, 304].includes(r.status) ? null : r.body, { status: r.status, headers: out });
  } catch (e) {
    return new Response(String(e?.message ?? e), { status: 502 });
  }
}

const TUBE = /^https:\/\/([a-z0-9-]+\.)*youtube\.com\//;
const fullScreen = (e, k, win) => {
  if (k.type !== 'keyDown' || k.key !== 'F11' || k.isAutoRepeat) return;
  e.preventDefault();
  win.setFullScreen(!win.isFullScreen());
};
const STATE = () => path.join(app.getPath('userData'), 'window.json');
function open() {
  let was = {};
  try {
    was = JSON.parse(fs.readFileSync(STATE(), 'utf8'));
  } catch {}
  const win = new BrowserWindow({
    width: was.width ?? 1180,
    height: was.height ?? 800,
    x: was.x,
    y: was.y,
    minWidth: 380,
    minHeight: 640,
    backgroundColor: '#0E0B1A',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, nodeIntegration: false, webviewTag: true, autoplayPolicy: 'no-user-gesture-required', additionalArguments: [`--kat-data=${DATA}`, `--kat-version=${app.getVersion()}`] },
  });
  // Shorts in full sharpness: a pane with YouTube's own page. Only that site, with nothing of Kat's within its reach
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    if (!TUBE.test(params.src) || params.partition !== 'persist:youtube') return e.preventDefault();
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false });
  });
  win.webContents.on('did-attach-webview', (_e, guest) => {
    const only = (e) => TUBE.test(e.url) || e.preventDefault();
    guest.on('will-navigate', only);
    guest.on('will-redirect', (e) => e.isMainFrame === false || only(e));
    guest.setWindowOpenHandler(({ url }) => {
      if (/^https:/.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    guest.on('before-input-event', (e, k) => fullScreen(e, k, win));
  });
  win.on('close', () => {
    try {
      fs.writeFileSync(STATE(), JSON.stringify(win.getNormalBounds()));
    } catch {}
  });
  // F11: the whole screen (it came with the menu, which is gone)
  win.webContents.on('before-input-event', (e, k) => fullScreen(e, k, win));
  // links go to the ordinary browser, never into this window
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('kat://app/')) e.preventDefault();
  });
  win.loadURL('kat://app/');
  return win;
}

// The sign-in is kept locked with the Windows account: a copy of KatData opens nothing on another computer
const LOCKED = path.join(DATA, 'login.bin');
ipcMain.on('kat-secret', (e, text) => {
  try {
    if (text === undefined) e.returnValue = fs.existsSync(LOCKED) ? safeStorage.decryptString(fs.readFileSync(LOCKED)) : '';
    else if (!text) e.returnValue = (fs.rmSync(LOCKED, { force: true }), true);
    else if (!safeStorage.isEncryptionAvailable()) e.returnValue = false;
    else e.returnValue = (fs.writeFileSync(LOCKED, safeStorage.encryptString(text)), true);
  } catch {
    e.returnValue = text === undefined ? '' : false;
  }
});

// Signing in with Google: in the ordinary browser, which then comes back to this address on this very computer
let endLogin = null;
const backPage = (ok) => `<!doctype html><meta charset="utf-8"><title>Kat</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#1c1526;color:#fff;font:600 20px/1.5 system-ui;text-align:center"><p>${ok ? 'Đăng nhập xong. Bạn có thể đóng trang này và quay lại Kat.<br><small style="opacity:.7;font-weight:400">Signed in. You can close this page and go back to Kat.</small>' : 'Chưa đăng nhập được. Quay lại Kat và thử lại.<br><small style="opacity:.7;font-weight:400">Not signed in. Go back to Kat and try again.</small>'}</p>`;
ipcMain.handle('kat-login', (e, url) => {
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/auth\/v1\/authorize\?/.test(url)) return { code: '', error: 'url' };
  endLogin?.(null);
  return new Promise((answer) => {
    const server = http.createServer((q, s) => {
      const u = new URL(q.url, 'http://127.0.0.1');
      if (q.method !== 'GET' || u.pathname !== '/login') return s.writeHead(404).end();
      const code = u.searchParams.get('code') ?? '';
      s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', connection: 'close' }).end(backPage(!!code));
      end({ code, error: code ? '' : (u.searchParams.get('error_description') ?? u.searchParams.get('error') ?? 'none').slice(0, 200) });
      const win = BrowserWindow.fromWebContents(e.sender);
      if (win?.isMinimized()) win.restore();
      win?.show();
      win?.focus();
    });
    const late = setTimeout(() => end(null), 5 * 60000);
    const end = (r) => {
      clearTimeout(late);
      if (endLogin === end) endLogin = null;
      server.close();
      answer(r);
    };
    endLogin = end;
    server.on('error', () => end({ code: '', error: 'port' }));
    server.listen(47831, '127.0.0.1', () => shell.openExternal(url));
  });
});
ipcMain.on('kat-login-stop', () => endLogin?.(null));

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // Electron's own File / Edit / View, which came up with Alt
  for (const d of ['document', 'cache']) fs.mkdirSync(path.join(DATA, d), { recursive: true });
  protocol.handle('kat', (request) => {
    const u = new URL(request.url);
    if (u.host !== 'app') return new Response('', { status: 404 });
    if (u.pathname.startsWith('/net/')) return outside(decodeURIComponent(u.pathname.slice(5)), request);
    const saved = u.pathname.startsWith('/file/');
    const rel = decodeURIComponent(saved ? u.pathname.slice(6) : u.pathname === '/' ? '/index.html' : u.pathname);
    const file = inside(saved ? DATA : WEB, rel);
    return file ? serve(file, request) : new Response('', { status: 403 });
  });
  session.defaultSession.setPermissionRequestHandler((_w, what, answer) => answer(what === 'fullscreen' || what === 'clipboard-sanitized-write'));
  // YouTube's pane keeps its own cookies and may ask for nothing but the whole screen
  session.fromPartition('persist:youtube').setPermissionRequestHandler((_w, what, answer) => answer(what === 'fullscreen'));
  const win = open();
  app.on('second-instance', () => {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
});
app.on('window-all-closed', () => app.quit());
