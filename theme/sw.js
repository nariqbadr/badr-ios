/* Bawazir Library service worker v__BZ_VERSION__ (shares scope with OneSignal: OneSignalSDKWorker.js serves this same file). */
/* One notification per adhan / iqama on this phone: if the same notification (same title and text) arrives again
   (an old second subscription of this phone, a repeated send), the phone keeps a single copy instead of two, three or four.
   Registered before OneSignal's listener so it runs first. */
const SEEN = new Map(), SEEN_MS = 15 * 60 * 1000;
const pushText = d => d.alert || d.body || '';
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Closes extra copies already on screen (copies that arrived while the worker had restarted in between). */
async function tidyShown() {
  const list = await self.registration.getNotifications().catch(() => []), keep = new Set();
  for (const n of list) { const k = n.title + '|' + n.body; if (keep.has(k)) { try { n.close(); } catch (e) {} } else keep.add(k); }
}
async function replaceShown(d) {
  const body = pushText(d);
  for (let i = 0; i < 8; i++) {   // the first copy may still be on its way to the screen
    const prev = (await self.registration.getNotifications().catch(() => [])).find(n => n.title === d.title && n.body === body);
    if (prev) return self.registration.showNotification(prev.title, { body: prev.body, tag: prev.tag, data: prev.data, icon: prev.icon, renotify: false, silent: true });
    await wait(250);
  }
  await self.registration.showNotification(d.title, { body, tag: 'bz-dup', icon: d.icon, data: { bzUrl: (d.custom && d.custom.u) || '/' }, silent: true });
  return wait(1500).then(tidyShown);
}
self.addEventListener('push', e => {
  let d = null; try { d = e.data && e.data.json(); } catch (x) {}
  if (!d || !d.title) return;
  const key = d.title + '|' + pushText(d), now = Date.now();
  for (const [k, t] of SEEN) if (now - t > SEEN_MS) SEEN.delete(k);
  if (SEEN.has(key)) { e.stopImmediatePropagation(); e.waitUntil(replaceShown(d)); return; }
  SEEN.set(key, now);
  e.waitUntil(wait(2500).then(tidyShown));
});
self.addEventListener('notificationclick', e => {
  const u = e.notification.data && e.notification.data.bzUrl; if (!u) return;
  e.stopImmediatePropagation(); e.notification.close(); e.waitUntil(clients.openWindow(u));
});
try { importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js'); } catch (e) {}

const VERSION = '__BZ_VERSION__';
const SHELL = 'bz-shell-' + VERSION;
const STATIC = 'bz-static-' + VERSION;
const AUDIO = 'cms-offline-audio-v2';
const QURAN = 'bz-quran-1'; // the mushaf text and font: kept across versions (never changes)
const isQuran = p => /\/assets\/quran\/|UthmanicHafs/.test(p);
// any same-origin static file the pages use: theme files, WordPress files, and files rewritten by cache/optimisation
// plugins (e.g. /wp-content/litespeed/css/…), so the app keeps its look offline whatever the server does to them
const STATIC_ASSET = /\.(css|js|json|png|jpe?g|gif|svg|webp|ico|ttf|otf|woff2?)$/i;
const FONTS = 'bz-fonts-1';   // Google Fonts (stylesheet + font files): kept across versions
const isFontHost = h => h === 'fonts.googleapis.com' || h === 'fonts.gstatic.com';

/** The app shell: the home page (its HTML carries the data) plus every theme file it links to. */
async function cacheShell() {
  const shell = await caches.open(SHELL);
  const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin' });
  if (!res.ok) return;
  await shell.put('/', res.clone());
  const html = await res.text();
  const urls = new Set();
  // quoted or (after HTML minification) unquoted attributes
  for (const m of html.matchAll(/(?:src|href)=(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/g)) {
    try { const u = new URL((m[1] || m[2] || m[3]).replace(/&#0?38;|&amp;/g, '&'), self.location.origin); if (u.origin === self.location.origin && STATIC_ASSET.test(u.pathname) && !/\/wp-admin\//.test(u.pathname)) urls.add(u.href); } catch (e) {}
  }
  const st = await caches.open(STATIC);
  await Promise.all([...urls].map(u => st.match(u).then(hit => hit || fetch(u).then(r => { if (r.ok) return st.put(u, r); }).catch(() => {}))));
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/offline.html']).catch(() => {}))
    .then(() => cacheShell().catch(() => {}))
    .then(() => self.skipWaiting()));
});
/** Before old caches go, move any mushaf files saved by an earlier version into the lasting mushaf cache. */
async function keepQuran(keys) {
  const q = await caches.open(QURAN);
  for (const k of keys) {
    if (!k.startsWith('bz-static-') || k === STATIC) continue;
    const c = await caches.open(k);
    for (const req of await c.keys()) {
      const u = new URL(req.url); if (!isQuran(u.pathname)) continue;
      u.search = '?v=q1';
      if (!(await q.match(u.href, { ignoreSearch: true }))) { const r = await c.match(req); if (r) await q.put(u.href, r); }
    }
  }
}
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => keepQuran(keys).catch(() => {}).then(() => keys)).then(keys => Promise.all(keys.map(k => {
    if (k === AUDIO || k === SHELL || k === STATIC || k === QURAN || k === FONTS) return null;
    if (k.startsWith('bz-') || k.startsWith('quran-shell-')) return caches.delete(k);
    return null;
  }))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'bz-refresh-shell') e.waitUntil(cacheShell().catch(() => {})); });

async function audioResponse(req) {
  const cache = await caches.open(AUDIO);
  const full = await cache.match(req.url);
  if (!full) return fetch(req);
  const range = req.headers.get('range');
  if (!range || full.type === 'opaque') return full; // a file from another host saved as-is: hand it over whole
  // a Blob is sliced without reading the whole file into memory (videos can be hundreds of megabytes)
  const blob = await full.blob();
  const size = blob.size;
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  if (!m) return full;
  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const headers = new Headers(full.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(blob.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
}

/** Every app page (/, /mushaf, /reciter/x …) is the same single-page shell. */
const APP_ROUTES = new RegExp('^/(?:(?:__BZ_ROUTES__)(?:/.*)?)?/?$');
const isShellPath = p => APP_ROUTES.test(p);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.searchParams.has('bzadhan')) return; // the adhan: straight from the network (see adhanUrl in site.js)
  if (req.destination === 'audio' || req.destination === 'video' || /\.(mp3|m4a|aac|wav|ogg|mp4|m4v)$/i.test(url.pathname)) { e.respondWith(audioResponse(req)); return; }
  if (isFontHost(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }))));
    return;
  }
  // stylesheets, scripts and fonts served from another host (a CDN in front of the site): keep a copy too
  if (url.origin !== self.location.origin && ['style', 'script', 'font'].includes(req.destination) && !/youtube|google-analytics|googletagmanager/.test(url.hostname)) {
    e.respondWith(caches.open(STATIC).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
      if (hit) { net.catch(() => {}); return hit; }
      return net.catch(() => c.match(req, { ignoreSearch: true }).then(h => h || Promise.reject(new Error('offline'))));
    })));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (/\/(wp-admin|wp-login|wp-json)|admin-ajax\.php|\/dashboard/.test(url.pathname) || url.search.includes('bz_')) return;
  if (req.mode === 'navigate') {
    const shellPage = isShellPath(url.pathname);
    e.respondWith(fetch(req).then(res => {
      // keep the newest shell: any app page's HTML is the same document as the home page
      if (res.ok && shellPage && (res.headers.get('content-type') || '').includes('text/html')) { const copy = res.clone(); caches.open(SHELL).then(c => c.put('/', copy)); }
      return res;
    }).catch(() => caches.open(SHELL).then(c => (shellPage ? c.match('/') : c.match(req, { ignoreSearch: true })).then(hit => hit || c.match('/') ).then(hit => hit || c.match('/offline.html')))));
    return;
  }
  if (isQuran(url.pathname)) {
    e.respondWith(caches.open(QURAN).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => { if (res.ok) { const k = new URL(req.url); k.search = '?v=q1'; c.put(k.href, res.clone()); } return res; }))));
    return;
  }
  if (STATIC_ASSET.test(url.pathname)) {
    e.respondWith(caches.open(STATIC).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; });
      if (hit) { net.catch(() => {}); return hit; }
      // offline and not cached under this exact address (e.g. a new ?ver=): any copy of the same file will do
      return net.catch(() => c.match(req, { ignoreSearch: true }).then(h => h || caches.match(req, { ignoreSearch: true })).then(h => h || Promise.reject(new Error('offline'))));
    })));
  }
});
