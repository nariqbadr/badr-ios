/* «اصنع مقطعًا»: a short, share-ready clip from a video recitation — the recited ayahs appear by themselves (from the
   recitation's analysis), whole or in parts, over the video with a soft blurred background. Made on the visitor's device. */
(() => {
'use strict';
const CFG = window.BZ || {};
const $ = s => document.querySelector(s);
const SELF = (document.currentScript && document.currentScript.src) || location.href;
const MB_URL = new URL('../vendor/mediabunny.min.js?v=1.61.3', SELF).href;
const MAX = 120, FIRST = 30, MIN = 3, FPS = 30;   // a clip up to two minutes; it opens on the first ~30 s
const SIZES = { story: [1080, 1920, 'ريلز / حالة', '9:16'], square: [1080, 1080, 'منشور', '1:1'], wide: [1920, 1080, 'يوتيوب', '16:9'] };
/** «ملاءمة الفيديو»: the size that matches the video itself — wide for a landscape video, story for a portrait one. */
function sizeKey() {
  if (C.o.size !== 'auto') return SIZES[C.o.size] ? C.o.size : 'story';
  const v = document.getElementById('clVideo'), w = v && v.videoWidth, h = v && v.videoHeight;
  if (!w || !h) return 'wide';
  return w > h * 1.15 ? 'wide' : h > w * 1.15 ? 'story' : 'square';
}
const sizeOf = () => SIZES[sizeKey()];
const FONTS = { uthmani: ['عثماني', '"KFGQPC HAFS", "Amiri Quran", serif'], amiri: ['أميري', '"Amiri Quran", "Amiri", serif'], scheh: ['شهرزاد', '"Scheherazade New", "Amiri Quran", serif'], naskh: ['نسخ', '"Amiri", "Noto Naskh Arabic", serif'] };
/** Arabic sample for loading a font's Arabic part (a canvas never waits for a font by itself). */
const AR_SAMPLE = 'بِسْمِ ٱللَّهِ ءَامَنُوا۟ قَيِّمًۭا ۜ بدر';
/** the ayah text in the encoding the chosen font expects (the KFGQPC font has its own) */
const ayahText = (t, font = C.o.font) => { t = String(t || '').replace(/\uFEFF/g, ''); return font === 'uthmani' && app().qpcText ? app().qpcText(t) : t; };
/** load the chosen fonts' Arabic letters, then draw again */
function loadFonts() {
  if (!document.fonts) return;
  const a = fontList()[C.o.font] || FONTS.uthmani, i = ifontList()[C.o.ifont] || IFONTS.plex;
  const more = IKEYS.map(k => C.o.L && C.o.L[k] && C.o.L[k].font).filter(Boolean).map(k => { if (k.startsWith('c:')) return loadCustom(k.slice(2)); const f = IFONTS[k]; return f ? document.fonts.load(`${f[1]} 30px ${f[2]}`, 'بدر بن محمد التركي') : null; });
  Promise.all([document.fonts.load(`60px ${a[1]}`, AR_SAMPLE), document.fonts.load(`${i[1]} 30px ${i[2]}`, 'بدر بن محمد التركي'), ...more]).then(() => draw()).catch(() => {});
}
const COLORS = ['#fff7e6', '#f1d9a0', '#ffffff', '#9fe3d9', '#111111'];
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const fmt = s => { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const ease = x => (x = Math.max(0, Math.min(1, x)), x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const app = () => window.BZApp || {};
const esc = (v = '') => String(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const toast = m => (app().toast || (() => {}))(m);
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let mbP = null; const mb = () => mbP || (mbP = import(MB_URL));

/* ---------------------------------------------------------------- state */
const C = {
  id: '', t: null, url: '', dur: 0, t0: 0, t1: 0, times: null, surah: 0, quran: null, qby: {}, ayahs: [], segs: [],
  tab: 'range', raf: 0, thumbs: [], busy: false,
  o: Object.assign({ size: 'auto', show: true, per: 4, num: true, font: 'uthmani', color: '#fff7e6', fs: 64, anim: 'fade', ty: -1, band: false,
    blur: 60, dark: 35, layout: 'center', vscale: 100, name: true, sh: true, sur: true, brand: true, ipos: 'bot', iy: -1, ifont: 'plex', ifs: 100,
    tx: -1, ix: -1, vx: 0, vy: 0, lh: 175, wmax: 86, stroke: false, glow: 35, icolor: '#f1d9a0', isplit: false, L: {}, tfade: .5, vfi: .6, vfo: .8, afi: 1, afo: 1.5 }, store.get('bzClipOpts', {})),
  names: {}, // texts the visitor wrote for this recitation: { sh, sur, brand }
  sel: '', // the layer chosen on the preview: 'ayah' | 'info' | 'video'
  box: {}, // where each layer was drawn (0–1 of the frame), to pick it with a finger
  modes: {}, // ayah number → 'whole' | 'split'
};
/** the sheikh's name and the surah, recognised from the recitation itself (its analysis), else from its details */
const plainAr = x => String(x || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0671/g, 'ا').trim();
function surahLabel() {
  const n = plainAr(C.quran && C.quran.name);
  if (n) return /^سورة/.test(n) ? n : `سورة ${n}`;
  const t = C.t || {}, s = plainAr(t.surah); return s ? (/^سورة/.test(s) ? s : `سورة ${s}`) : '';
}
const NAME_DEF = { sh: () => (reciterOf(C.t) || {}).name || '', sur: () => surahLabel(), brand: () => site().title || 'بدر التلاوات' };
const nameOf = k => { const v = C.names[k]; return (v != null && v !== '' ? v : NAME_DEF[k]()).trim(); };
function infoText() {
  const o = C.o; if (!o.name) return '';
  return [o.sh && nameOf('sh'), o.sur && nameOf('sur'), o.brand && nameOf('brand')].filter(Boolean).join(' · ');
}
/* The details as separate pieces: the sheikh's name, the surah and the site name, each moved, sized, coloured and given
   a font of its own (o.isplit). o.L[k] = { x, y, fs, font, color } — empty values follow the shared settings. */
const IKEYS = ['sh', 'sur', 'brand'], INAME = { sh: 'اسم الشيخ', sur: 'السورة', brand: 'اسم الموقع' };
const IDEF = { sh: { fs: 125, y: .84 }, sur: { fs: 95, y: .9 }, brand: { fs: 80, y: .95 } };
const lay = k => { const o = C.o; if (!o.L || typeof o.L !== 'object') o.L = {}; return (o.L[k] = Object.assign({ x: -1, y: -1, fs: IDEF[k].fs, font: '', color: '' }, o.L[k] || {})); };
const isLayerKey = k => /^i_/.test(k);
const IFONTS = { plex: ['عصري', '600', '"IBM Plex Sans Arabic", sans-serif'], bold: ['عريض', '700', '"IBM Plex Sans Arabic", sans-serif'], amiri: ['أميري', '700', '"Amiri", serif'],
  ruqaa: ['رقعة', '700', '"Aref Ruqaa", "Amiri", serif'], kufi: ['كوفي', '600', '"Reem Kufi", "IBM Plex Sans Arabic", sans-serif'], tajawal: ['حديث', '700', '"Tajawal", "IBM Plex Sans Arabic", sans-serif'],
  lateef: ['لطيف', '400', '"Lateef", "Amiri", serif'] };
/** fonts uploaded from the dashboard: loaded only when chosen */
const customFonts = use => (((site().maker || {}).fonts) || []).filter(f => f && f.url && f.family && ((f.use || 'ayah') === use || f.use === 'both'));
const loadedFonts = {};
function loadCustom(fam) {
  const f = ((site().maker || {}).fonts || []).find(x => x.family === fam); if (!f || loadedFonts[fam]) return Promise.resolve();
  loadedFonts[fam] = new FontFace(fam, `url("${f.url}")`).load().then(ff => { document.fonts.add(ff); return window.bzReadCmap ? window.bzReadCmap(fam, f.url) : null; }).catch(() => { delete loadedFonts[fam]; });
  return loadedFonts[fam];
}
function fontList() { const o = Object.assign({}, FONTS); customFonts('ayah').forEach(f => { o['c:' + f.family] = [f.name, `"${f.family}", "Amiri Quran", serif`]; }); return o; }
function ifontList() { const o = Object.assign({}, IFONTS); customFonts('info').forEach(f => { o['c:' + f.family] = [f.name, '400', `"${f.family}", "IBM Plex Sans Arabic", sans-serif`]; }); return o; }
const NATIVE = window.BadrApp || null;
/** sends the finished clip to the Android app in pieces (base64), then asks it to share or save it */
async function toApp(blob, name, act) {
  const buf = new Uint8Array(await blob.arrayBuffer()), id = NATIVE.begin(name, blob.type), STEP = 393216;
  for (let i = 0; i < buf.length; i += STEP) {
    const part = buf.subarray(i, i + STEP); let bin = '';
    for (let j = 0; j < part.length; j += 8192) bin += String.fromCharCode.apply(null, part.subarray(j, j + 8192));
    NATIVE.chunk(id, btoa(bin));
    if ((i / STEP) % 8 === 7) await new Promise(r => setTimeout(r, 0));
  }
  NATIVE.end(id, act);
}
const saveOpts = () => { store.set('bzClipOpts', Object.assign({}, C.o, { ty: -1, tx: -1, ix: -1, iy: -1, vx: 0, vy: 0 })); remember(); };
/* undo / redo: every change of the design is a step back */
const HIST = { list: [], at: -1, t: 0 };
const snap = () => JSON.stringify({ o: C.o, names: C.names, modes: C.modes });
function remember() {
  clearTimeout(HIST.t);
  HIST.t = setTimeout(() => {
    const cur = snap(); if (HIST.list[HIST.at] === cur) return;
    HIST.list = HIST.list.slice(0, HIST.at + 1); HIST.list.push(cur); if (HIST.list.length > 60) HIST.list.shift(); HIST.at = HIST.list.length - 1; histUi();
  }, 250);
}
function histGo(d) {
  const k = HIST.at + d; if (k < 0 || k >= HIST.list.length) return;
  HIST.at = k; const x = JSON.parse(HIST.list[k]); C.o = x.o; C.names = x.names; C.modes = x.modes;
  store.set('bzClipOpts', Object.assign({}, C.o, { ty: -1, tx: -1, ix: -1, iy: -1, vx: 0, vy: 0 }));
  sizeCanvas(); buildSegs(); panel(); draw(); histUi();
}
function histUi() { const u = $('#clUndo'), r = $('#clRedo'); if (u) u.disabled = HIST.at <= 0; if (r) r.disabled = HIST.at >= HIST.list.length - 1; }
const saveNames = () => { const all = store.get('bzClipNames', {}) || {}; all[C.id] = C.names; store.set('bzClipNames', all); remember(); };
const site = () => ((app().S || {}).data || {}).site || {};
const reciterOf = t => (((app().S || {}).data || {}).reciters || []).find(r => String(r.id) === String(t.reciterId)) || {};
const api = async (action, q) => { const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', action); Object.entries(q || {}).forEach(([k, v]) => u.searchParams.set(k, v)); const r = await fetch(u); return r.json(); };
const media = u => (app().mediaUrl ? app().mediaUrl(u) : u);

/* the copy to work from: the saved one if any, otherwise up to 720p (quick to load, sharp enough for social apps) */
function pickUrl(t) {
  const q = t.video.q, saved = (store.get('bzVideoSaved', {}) || {})[t.id];
  if (saved && q.some(x => x.h === saved.h)) return media(saved.url);
  return media((q.find(x => x.h <= 720) || q[q.length - 1]).url);
}

/* ---------------------------------------------------------------- the ayahs in the chosen part */
const isMark = w => !/[ء-يٱ-ۓ]/.test(w);
function tokens(text) {
  const out = [];
  String(text).replace(/﻿/g, '').split(/\s+/).filter(Boolean).forEach(w => { if (isMark(w) && out.length) out[out.length - 1] += ' ' + w; else out.push(w); });
  return out;
}
/* The analysis gives, for each ayah, points [share of the ayah's letters before a word ×1000, ms]. A word's time is read
   from its own share of the letters (so a word the analysis skipped, or a different word count, cannot shift the parts). */
const letterCount = w => (String(w).match(/[ء-يٱ-ۓ]/g) || []).length;
function timeOfShare(pts, f) {
  if (f <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) { const [f0, t0] = pts[i - 1], [f1, t1] = pts[i]; return t0 + (t1 - t0) * (f1 > f0 ? (f - f0) / (f1 - f0) : 0); }
  return pts[pts.length - 1][1];
}
function wordTimes(toks, wt, s, e) {
  // older timings stored [startMs, endMs] for each word: use them as they are when they match the words
  if (wt && wt.length && wt.every(p => p[0] > 1000 || p[0] >= s * 1000 - 50) && wt[0][0] >= s * 1000 - 50) {
    if (wt.length === toks.length) { const start = wt.map(p => p[0] / 1000); return { start, end: start.map((_, k) => k + 1 < start.length ? start[k + 1] : e) }; }
    wt = null;
  }
  const L = toks.map(letterCount), tot = Math.max(1, L.reduce((x, y) => x + y, 0));
  let acc = 0; const share = L.map(n => { const f = acc / tot; acc += n; return f; });
  const pts = [[0, s * 1000]];
  (wt || []).map(([f, ms]) => [Math.max(0, Math.min(1, f / 1000)), ms]).sort((x, y) => x[0] - y[0])
    .forEach(([f, ms]) => { const last = pts[pts.length - 1]; if (f > last[0] && ms >= last[1] && ms <= e * 1000) pts.push([f, ms]); });
  pts.push([1, Math.max(pts[pts.length - 1][1], e * 1000)]);
  const start = share.map(f => timeOfShare(pts, f) / 1000);
  // a word "ends" when the next one starts; the last ends with the ayah
  return { start, end: start.map((_, k) => k + 1 < start.length ? start[k + 1] : e) };
}
/** Every part of the recording in time order: its surah, the surahs it goes on to, and al-Fatiha of each rak'ah. */
function clipParts() {
  const j = C.times; if (!j) return [];
  return [{ surah: j.surah, ayahs: j.ayahs, words: j.words }, ...(Array.isArray(j.extra) ? j.extra : []), ...(Array.isArray(j.fatiha) ? j.fatiha.map(x => ({ surah: 1, ayahs: x.ayahs, words: x.words })) : [])]
    .filter(p => p && p.surah && (p.ayahs || []).length && C.qby[p.surah]);
}
function buildSegs() {
  const segs = [];
  if (!C.times || !C.quran) { C.segs = segs; return; }
  const per = Math.max(2, C.o.per | 0);
  clipParts().forEach(P => P.ayahs.forEach(([n, s, e], i) => {
    s /= 1000; e /= 1000;
    if (e < C.t0 - .2 || s > C.t1 + .2) return;
    const a = C.qby[P.surah].ayahs.find(x => x.ayah === n); if (!a) return;
    let text = a.text.replace(/\uFEFF/g, ''); if (P.surah !== 1 && n === 1) text = text.replace(/^بِسْمِ\s+\S+\s+\S+\s+\S+\s*/, '');
    text = ayahText(text);
    const toks = tokens(text); if (!toks.length) return;
    const wt = (P.words && P.words[i]) || null;
    const W = wordTimes(toks, wt, s, e);
    // «كاملة / أجزاء» is chosen per ayah of the main surah; the others follow «قسّم الكل»
    const mk = P.surah === C.surah ? n : `${P.surah}:${n}`, sur = P.surah;
    if ((C.modes[mk] || 'whole') === 'whole' || toks.length <= per) segs.push({ n, sur, mk, toks, wordT: W.start, start: s, end: e, last: true, first: true });
    else {
      // even parts (no lonely last word): 9 words with 4 a part → 4 + 5, not 4 + 4 + 1
      const cnt = Math.max(1, Math.round(toks.length / per)), size = toks.length / cnt;
      for (let p = 0; p < cnt; p++) {
        const k = Math.round(p * size), j = Math.round((p + 1) * size);
        segs.push({ n, sur, mk, toks: toks.slice(k, j), wordT: W.start.slice(k, j), start: p === 0 ? s : W.start[k], end: j === toks.length ? e : W.end[j - 1], first: p === 0, last: j === toks.length });
      }
    }
  }));
  segs.sort((x, y) => x.start - y.start);
  // each part stays until the next one starts (or a moment after its own end when a pause follows)
  segs.forEach((g, i) => { const nx = segs[i + 1]; g.show = g.start - .15; g.hide = nx ? Math.min(nx.start - .15, Math.max(g.end + 1.2, nx.start - .15)) : g.end + 1.2; });
  C.segs = segs;
}

/* ---------------------------------------------------------------- drawing one frame */
const tiny = document.createElement('canvas'), tctx = tiny.getContext('2d');
const mid = document.createElement('canvas'), mctx = mid.getContext('2d');
function geometry(W, H, vw, vh) {
  const o = C.o, fill = o.layout === 'fill';
  let w = W * Math.min(100, o.vscale) / 100, h = w * vh / vw;
  if (h > H * (fill ? 9 : .92)) { h = H * .92; w = h * vw / vh; }
  if (fill) { const s = Math.max(W / vw, H / vh); w = vw * s; h = vh * s; }
  if (o.vscale > 100) { const z = o.vscale / 100; w *= z; h *= z; }
  const free = H - h;
  let y = fill ? (H - h) / 2 : (sizeKey() === 'wide' ? (H - h) / 2 : Math.max(0, free * .42));
  let x = (W - w) / 2;
  // moved by the finger (or zoomed past the frame to hide a printed name or logo)
  x += (o.vx || 0) * W; y += (o.vy || 0) * H;
  return { x, y, w, h };
}
function defaultTy(W, H, g) {
  if (C.o.layout === 'fill' || sizeKey() === 'wide') return .8;
  const below = (g.y + g.h + H) / 2 / H;
  return Math.min(.86, below);
}
function drawFrame(ctx, W, H, src, t, sw, sh, preview = false) {
  const o = C.o;
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const vw = sw || 16, vh = sh || 9;
  const g = geometry(W, H, vw, vh);
  if (src) {
    // soft background: the frame, made tiny and stretched back (a smooth blur that costs almost nothing)
    if (o.layout !== 'fill' && (g.w < W - 2 || g.h < H - 2)) {
      const k = 1 - o.blur / 100, tw = Math.max(8, Math.round(12 + 340 * k * k)), th = Math.max(8, Math.round(tw * H / W));
      tiny.width = tw; tiny.height = th;
      const cs = Math.max(tw / vw, th / vh);
      tctx.drawImage(src, (tw - vw * cs) / 2, (th - vh * cs) / 2, vw * cs, vh * cs);
      mid.width = Math.min(W, tw * 4); mid.height = Math.round(mid.width * H / W);
      mctx.imageSmoothingQuality = 'high'; mctx.drawImage(tiny, 0, 0, mid.width, mid.height);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(mid, 0, 0, W, H);
    }
    ctx.drawImage(src, g.x, g.y, g.w, g.h);
  }
  ctx.fillStyle = `rgba(0,0,0,${o.dark / 100 * (o.layout === 'fill' ? .9 : 1)})`;
  if (o.layout === 'fill') ctx.fillRect(0, 0, W, H);
  else { ctx.fillRect(0, 0, W, H); if (src) ctx.drawImage(src, g.x, g.y, g.w, g.h); }
  C.box = { video: { x: g.x / W, y: g.y / H, w: g.w / W, h: g.h / H }, ayah: o.show ? C.lastAyah : null };
  if (o.show) drawAyah(ctx, W, H, t, g);
  const info = o.isplit ? '' : infoText();
  C.infoY = -1;
  if (o.isplit && o.name) IKEYS.forEach(k => {
    const txt = o[k] && nameOf(k); if (!txt) return;
    const L = lay(k), f = ifontList()[L.font || o.ifont] || IFONTS.plex, fs = Math.round(Math.min(W, H) * .028 * (o.ifs || 100) / 100 * L.fs / 100);
    ctx.font = `${f[1]} ${fs}px ${f[2]}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = Math.min(ctx.measureText(txt).width, W * .94);
    const cx = Math.max(tw / 2 + W * .02, Math.min(W - tw / 2 - W * .02, (L.x >= 0 ? L.x : .5) * W));
    const y = Math.max(fs, Math.min(H - fs, (L.y >= 0 ? L.y : IDEF[k].y) * H));
    ctx.fillStyle = L.color || o.icolor || 'rgba(241,217,160,.92)'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = fs * .6;
    ctx.fillText(txt, cx, y, W * .94);
    C.box['i_' + k] = { x: (cx - tw / 2) / W, y: (y - fs) / H, w: tw / W, h: fs * 2 / H, cy: y / H };
    ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
  });
  if (info) {
    const f = ifontList()[o.ifont] || IFONTS.plex, fs = Math.round(Math.min(W, H) * .028 * (o.ifs || 100) / 100);
    ctx.font = `${f[1]} ${fs}px ${f[2]}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = Math.min(ctx.measureText(info).width, W * .94);
    const cx = Math.max(tw / 2 + W * .02, Math.min(W - tw / 2 - W * .02, (o.ix >= 0 ? o.ix : .5) * W));
    const y = o.iy >= 0 ? o.iy * H : (o.ipos === 'top' ? Math.max(fs * 2.6, H * .055) : H - Math.max(fs * 2.6, H * .055));
    ctx.fillStyle = o.icolor || 'rgba(241,217,160,.92)'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = fs * .6;
    ctx.fillText(info, cx, y, W * .94); C.infoY = y / H;
    C.box.info = { x: (cx - tw / 2) / W, y: (y - fs) / H, w: tw / W, h: fs * 2 / H };
    ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
  }
  // the clip comes out of black and goes back to black
  const bk = Math.max(o.vfi > 0 ? 1 - smooth((t - C.t0) / o.vfi) : 0, o.vfo > 0 ? 1 - smooth((C.t1 - t) / o.vfo) : 0);
  if (bk > 0.001) { ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = `rgba(0,0,0,${bk.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  if (preview) drawGuides(ctx, W, H);
  ctx.restore();
}
/** A fade the ear hears as even: the level moves steadily in decibels (about −40 dB → full, then to silence), instead of staying
 *  loud and then dropping all at once at the end. */
const fadeCurve = x => x <= 0 ? 0 : x >= 1 ? 1 : Math.max(0, (Math.pow(10, 2 * (x - 1)) - .01) / .99);
/** Where the voice starts and ends inside the clip: the clip opens a moment before the first ayah and closes a moment
 *  after the last, so the fades are measured on the voice — not spent on the silence around it. */
function voiceSpan() {
  const A = C.times ? C.times.ayahs : [];
  const f = A.find(([, s]) => s / 1000 >= C.t0 - .05 && s / 1000 <= C.t0 + 2), l = [...A].reverse().find(([, , e]) => e / 1000 <= C.t1 + .05 && e / 1000 >= C.t1 - 2.5);
  return [f ? Math.max(C.t0, f[1] / 1000) : C.t0, l ? Math.min(C.t1, l[2] / 1000) : C.t1];
}
/** the recitation's loudness at time t: rises at the start, falls at the end */
function gainAt(t, span = voiceSpan()) {
  const o = C.o, [vs, ve] = span; let g = 1;
  if (o.afi > 0) g = Math.min(g, fadeCurve((t - C.t0) / (vs - C.t0 + o.afi)));
  if (o.afo > 0) g = Math.min(g, t >= ve + .15 ? 0 : fadeCurve((ve + .15 - t) / (o.afo + .15)));
  return Math.max(0, Math.min(1, g));
}
/** The preview's sound goes through a gain node: an iPhone ignores a video's volume, so fades set there were never heard. */
function previewAudio() {
  const v = vid(); if (!v || C.pgFail) return null;
  if (C.pg) { if (C.ac && C.ac.state !== 'running') C.ac.resume().catch(() => {}); return C.pg; }
  try {
    const src = v.currentSrc || v.src || ''; if (src && new URL(src, location.href).origin !== location.origin) { C.pgFail = true; return null; }   // a file elsewhere may forbid it (silence)
    const ac = C.ac || (C.ac = new (window.AudioContext || window.webkitAudioContext)());
    const n = C.audioNode || (C.audioNode = ac.createMediaElementSource(v));
    try { n.disconnect(); } catch {}
    C.pg = ac.createGain(); n.connect(C.pg); C.pg.connect(ac.destination); ac.resume().catch(() => {});
    return C.pg;
  } catch { C.pgFail = true; return null; }
}
/** On the preview only: a frame around the chosen layer, and the centre lines while it snaps to them. */
function drawGuides(ctx, W, H) {
  const b = C.sel && C.box[C.sel]; if (!b) return;
  ctx.save(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  const u = Math.max(1, Math.min(W, H) / 540);
  ctx.strokeStyle = 'rgba(241,217,160,.95)'; ctx.lineWidth = 1.5 * u; ctx.setLineDash([6 * u, 5 * u]);
  const pad = 8 * u; ctx.strokeRect(b.x * W - pad, b.y * H - pad, b.w * W + pad * 2, b.h * H + pad * 2);
  ctx.setLineDash([]); ctx.fillStyle = '#f1d9a0';
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j]) => { ctx.beginPath(); ctx.arc(b.x * W - pad + i * (b.w * W + pad * 2), b.y * H - pad + j * (b.h * H + pad * 2), 4.5 * u, 0, 7); ctx.fill(); });
  ctx.strokeStyle = 'rgba(159,227,217,.9)'; ctx.lineWidth = 1 * u;
  if (C.snapX) { ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); }
  if (C.snapY) { ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke(); }
  ctx.restore();
}
function lines(ctx, toks, maxW, numFont, numAt) {
  const out = []; let cur = [], w = 0; const sp = ctx.measureText(' ').width;
  toks.forEach((tk, i) => { let tw; if (numFont && i === numAt) { const f0 = ctx.font; ctx.font = numFont; tw = ctx.measureText(tk).width; ctx.font = f0; } else tw = ctx.measureText(tk).width; if (cur.length && w + sp + tw > maxW) { out.push({ items: cur, w }); cur = []; w = 0; } cur.push({ tk, tw, i }); w += (cur.length > 1 ? sp : 0) + tw; });
  if (cur.length) out.push({ items: cur, w });
  return out;
}
/** A colour with its strength folded in. The iPhone's canvas draws text that has a shadow at full strength whatever
 *  globalAlpha says, so the fades are carried by the colours themselves (text, shadow, outline and band). */
function withAlpha(c, a) {
  a = Math.max(0, Math.min(1, a));
  let m = /^#([0-9a-f]{3})$/i.exec(c); if (m) c = '#' + m[1].split('').map(x => x + x).join('');
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
  if (m) { const n = parseInt(m[1], 16), base = m[2] ? parseInt(m[2], 16) / 255 : 1; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${(base * a).toFixed(3)})`; }
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(c);
  if (m) return `rgba(${m[1]},${m[2]},${m[3]},${((m[4] == null ? 1 : +m[4]) * a).toFixed(3)})`;
  return c;
}
const smooth = x => (x = Math.max(0, Math.min(1, x)), x * x * x * (x * (x * 6 - 15) + 10));   // gentler than ease at both ends
function drawAyah(ctx, W, H, t, g) {
  // one part at a time: it fades out, then the next one fades in — two texts never sit on top of each other
  const seg = C.segs.find(s => t >= s.show && t < s.hide); if (seg) drawSeg(ctx, W, H, t, g, seg);
}
function drawSeg(ctx, W, H, t, g, seg) {
  const o = C.o;
  const fd = Math.max(.15, Math.min(1.2, Number(o.tfade) || .5)), len = seg.hide - seg.show;
  const fIn = Math.min(fd, len * .4), fOut = Math.min(fd * .8, len * .35);
  const inK = smooth((t - seg.show) / fIn), outK = smooth((seg.hide - t) / fOut), a = Math.min(inK, outK);
  if (a <= 0) return;
  const scale = Math.min(W, H) / 1080, fs = o.fs * scale * (sizeKey() === 'wide' ? .9 : 1);
  ctx.save();
  ctx.font = `${fs}px ${(fontList()[o.font] || FONTS.uthmani)[1]}`; ctx.direction = 'rtl'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  const toks = String(o.font || '').startsWith('c:') && window.bzFit ? seg.toks.map(tk => window.bzFit(o.font.slice(2), tk)) : seg.toks.slice(); if (o.num && seg.last) toks.push(`﴿${AR(seg.n)}﴾`);
  // a font whose digits are a demo placeholder: the number in Amiri, as before
  const numAt = o.num && seg.last ? toks.length - 1 : -1, numFont = numAt >= 0 && String(o.font || '').startsWith('c:') && window.bzRealDigits && !window.bzRealDigits(o.font.slice(2)) ? `${fs}px "Amiri Quran", serif` : null;
  const L = lines(ctx, toks, W * (o.wmax || 86) / 100, numFont, numAt), lh = fs * (o.lh || 175) / 100, total = L.length * lh;
  const maxW = Math.max(...L.map(l => l.w));
  const ty = (o.ty >= 0 ? o.ty : defaultTy(W, H, g)) * H;
  const cx = Math.max(maxW / 2 + W * .02, Math.min(W - maxW / 2 - W * .02, (o.tx >= 0 ? o.tx : .5) * W));
  let y = Math.min(H - total / 2 - H * .03, Math.max(total / 2 + H * .03, ty)) - total / 2 + lh / 2;
  const top = y - lh / 2;
  const dy = o.anim === 'slide' ? (1 - inK) * fs * .8 : 0;
  if (o.anim === 'zoom' && inK < 1) { const z = .86 + .14 * inK; ctx.translate(cx, top + total / 2); ctx.scale(z, z); ctx.translate(-cx, -(top + total / 2)); }
  if (o.anim === 'blur' && inK < 1 && 'filter' in ctx) ctx.filter = `blur(${((1 - inK) * fs * .18).toFixed(1)}px)`;
  if (o.band) {
    const bw = maxW + fs * 1.4, bh = total + fs * .6;
    ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${(a * .55).toFixed(3)})`; roundRect(ctx, cx - bw / 2, top - fs * .3 + dy, bw, bh, fs * .5); ctx.fill();
  }
  const glow = (o.glow == null ? 35 : o.glow) / 100;
  const shA = .35 + .5 * glow;
  ctx.shadowBlur = fs * (.1 + .6 * glow); ctx.shadowOffsetY = fs * .05;
  const sp = ctx.measureText(' ').width;
  L.forEach(l => {
    let x = cx + l.w / 2;
    l.items.forEach(it => {
      let col = o.color, al = a;
      if (o.anim === 'words' && it.i < seg.wordT.length) { const said = t >= seg.wordT[it.i] - .05; al = a * (said ? 1 : .32); if (said && t < seg.wordT[it.i] + .45) col = '#f1d9a0'; }
      ctx.globalAlpha = 1; ctx.shadowColor = `rgba(0,0,0,${(shA * al).toFixed(3)})`;
      if (o.stroke) { ctx.save(); ctx.shadowBlur = 0; ctx.lineJoin = 'round'; ctx.lineWidth = fs * .08; ctx.strokeStyle = o.color === '#111111' ? `rgba(255,255,255,${(.9 * al).toFixed(3)})` : `rgba(0,0,0,${(.85 * al).toFixed(3)})`; ctx.strokeText(it.tk, x, y + dy); ctx.restore(); }
      const f0 = ctx.font; if (numFont && it.i === numAt) ctx.font = numFont;
      ctx.fillStyle = withAlpha(col, al); ctx.fillText(it.tk, x, y + dy); ctx.font = f0;
      x -= it.tw + sp;
    });
    y += lh;
  });
  ctx.restore();
  if (outK >= 1) C.box.ayah = C.lastAyah = { x: (cx - maxW / 2) / W, y: top / H, w: maxW / W, h: total / H };
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

/* ---------------------------------------------------------------- the page */
const root = () => $('#clip');
const vid = () => $('#clVideo');
function html() {
  const t = C.t, r = reciterOf(t);
  return `<header class="cl-head">
      <button class="icon-btn" id="clBack" aria-label="رجوع">${icon('chev-r')}</button>
      <div class="cl-ttl"><h1>اصنع مقطعًا</h1><p>${esc(t.title)} · ${esc(r.name || '')}</p></div>
      <button class="btn gold" id="clExport">${icon('download')}<span>تصدير</span></button>
    </header>
    <div class="cl-grid">
      <div class="cl-stage-wrap"><div class="cl-stage" id="clStage"><canvas id="clCanvas"></canvas><span class="cl-drag" id="clDragHint">اسحب الآيات أو الأسماء أو الفيديو في أي اتجاه · قرّب أو باعد بإصبعين للتكبير</span>
          <button class="cl-xfull icon-btn" id="clFullX" aria-label="إغلاق">${icon('close')}</button></div>
        <div class="cl-ctrl"><button class="cl-pp" id="clPlay" aria-label="تشغيل">${icon('play')}</button><span id="clTime" dir="ltr">0:00 / 0:00</span><div class="cl-hist"><button class="icon-btn" id="clUndo" aria-label="تراجع" title="تراجع" disabled>${icon('undo')}</button><button class="icon-btn" id="clRedo" aria-label="إعادة" title="إعادة" disabled>${icon('redo')}</button></div><button class="icon-btn" id="clFull" aria-label="تكبير المعاينة" title="تكبير المعاينة">${icon('expand')}</button></div>
        <div class="cl-layer" id="clLayer" hidden></div></div>
      <div class="cl-side">
        <div class="cl-tabs" role="tablist">${[['range', 'المقطع'], ['ayahs', 'الآيات'], ['text', 'شكل النص'], ['info', 'البيانات'], ['look', 'الإطار والخلفية']].map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="cl-panel" id="clPanel"></div>
      </div>
    </div>
    <video id="clVideo" playsinline webkit-playsinline preload="auto" crossorigin="anonymous"></video>`;
}
function panel() {
  const o = C.o, p = $('#clPanel'); if (!p) return;
  document.querySelectorAll('.cl-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === C.tab)));
  const chips = (key, list) => `<div class="cl-chips">${list.map(([v, l, st]) => `<button data-set="${key}" data-v="${v}" class="${String(key === 'isplit' ? (o.isplit ? 1 : 0) : key === 'ied' ? C.ied : o[key]) === String(v) ? 'on' : ''}"${st ? ` style="${esc(st)}"` : ''}>${l}</button>`).join('')}</div>`;
  const slider = (key, l, min, max, unit = '', step = 1) => { const v = Number(o[key]); const shown = step < 1 ? AR(v.toFixed(1).replace(/\.0$/, '')) : AR(v); return `<label class="cl-sl"><span>${l}</span><input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${v}"><b>${shown}${unit}</b></label>`; };
  const sw = (key, l, sub = '') => `<label class="cl-sw"><span>${l}${sub ? ` <small>${sub}</small>` : ''}</span><input type="checkbox" data-set="${key}" ${o[key] ? 'checked' : ''}><i></i></label>`;
  // each tab is a few small cards, one subject each — not one long list
  const card = (title, body, hint = '') => `<section class="cl-card"><h4>${title}${hint ? `<small>${hint}</small>` : ''}</h4>${body}</section>`;
  if (C.tab === 'range') {
    // an ayah counts as in the clip when most of it is inside (not one that only touches an edge by a fraction of a second)
    const inRange = C.times ? C.times.ayahs.filter(([, s, e]) => Math.min(e / 1000, C.t1) - Math.max(s / 1000, C.t0) > Math.max(.6, .5 * (e - s) / 1000)) : [];
    p.innerHTML = card('مدة المقطع', `<div class="cl-strip" id="clStrip">${C.thumbs.map(u => `<img src="${u}" alt="">`).join('')}<div class="cl-sel" id="clSel"><i data-h="s"></i><i data-h="e"></i></div><div class="cl-head-line" id="clHeadLine"></div></div>
      <div class="cl-rng" dir="ltr"><span>0:00</span><span>${fmt(C.dur)}</span></div>
      <div class="cl-big"><div><b dir="ltr">${fmt(C.t0)}</b><small>البداية</small></div><i></i><div><b>${AR(Math.round(C.t1 - C.t0))} ث</b><small>المدة (حتى دقيقتين)</small></div><i></i><div><b dir="ltr">${fmt(C.t1)}</b><small>النهاية</small></div></div>
      ${C.times ? `<div class="cl-row2"><button class="chip" id="clSnapS">ابدأ من بداية الآية</button><button class="chip" id="clSnapE">انتهِ عند نهاية الآية</button></div>` : ''}`, 'اسحب الطرفين')
      + (C.times ? card('اختر الآيات', `<div class="cl-ay-chips">${C.times.ayahs.map(([n]) => `<button data-n="${n}" class="${inRange.some(x => x[0] === n) ? 'on' : ''}">${AR(n)}</button>`).join('')}</div>`, 'آية واحدة، أو اضغط آية ثم آية أخرى لتحديد من… إلى…') : '')
      + card('البداية والنهاية', `${slider('vfi', 'دخول من الأسود', 0, 3, ' ث', .1)}${slider('vfo', 'خروج إلى الأسود', 0, 3, ' ث', .1)}
        ${slider('afi', 'دخول الصوت', 0, 4, ' ث', .1)}${slider('afo', 'خروج الصوت', 0, 4, ' ث', .1)}`, 'صفر = بدون');
    bindStrip();
  } else if (C.tab === 'ayahs') {
    if (!C.times) { p.innerHTML = `<div class="cl-empty">${icon('book')}<b>لم تُجهَّز آيات هذه التلاوة بعد</b><small>تظهر الآيات تلقائيًا بعد تحليل التلاوة من لوحة التحكم. يمكنك الآن صنع المقطع بدون آيات.</small></div>`; return; }
    const list = [...new Set(C.segs.filter(s => s.sur === C.surah).map(s => s.n))];
    p.innerHTML = sw('show', 'إظهار الآيات على الفيديو')
      + card('كاملة أو أجزاء', `<div class="cl-ays">${list.map(n => { const a = C.quran && C.quran.ayahs.find(x => x.ayah === n); const m = C.modes[n] || 'whole'; const s = C.times.ayahs.find(x => x[0] === n);
        return `<div class="cl-ay"><span class="t" dir="ltr">${fmt(Math.max(0, s[1] / 1000 - C.t0))}</span><span class="q">${esc(a ? ayahText(a.text, 'uthmani') : '')}</span><span class="seg"><button data-mode="${n}" data-v="whole" class="${m === 'whole' ? 'on' : ''}">كاملة</button><button data-mode="${n}" data-v="split" class="${m === 'split' ? 'on' : ''}">أجزاء</button></span></div>`; }).join('') || '<div class="cl-empty"><small>لا توجد آيات داخل هذا المقطع.</small></div>'}</div>
        <div class="cl-row2"><button class="chip" data-all="whole">كلها كاملة</button><button class="chip" data-all="split">قسّم الكل</button></div>
        ${slider('per', 'كلمات كل جزء', 2, 8)}${sw('num', 'رقم الآية في نهايتها')}`)
      + card('ظهور الآيات', `${chips('anim', [['fade', 'تلاشٍ ناعم'], ['words', 'كلمة كلمة'], ['slide', 'انزلاق'], ['zoom', 'تكبير'], ['blur', 'من الضباب']])}
        ${slider('tfade', 'نعومة الظهور والاختفاء', .2, 1.2, ' ث', .1)}`, 'تختفي الآية ثم تظهر التالية');
  } else if (C.tab === 'text') {
    p.innerHTML = card('خط الآيات', `${chips('font', Object.entries(fontList()).map(([k, v]) => [k, v[0], `font-family:${v[1]};font-size:17px`]))}${slider('fs', 'الحجم', 24, 160)}
        <div class="cl-colors">${COLORS.map(c => `<button data-set="color" data-v="${c}" class="${o.color === c ? 'on' : ''}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>`)
      + card('المكان', `${chips('pos', [['top', 'أعلى'], ['mid', 'وسط'], ['bot', 'أسفل'], ['auto', 'تلقائي']])}${chips('hpos', [['r', 'يمين'], ['c', 'وسط'], ['l', 'يسار']])}
        ${slider('lh', 'تباعد الأسطر', 120, 260, '٪')}${slider('wmax', 'عرض النص', 50, 96, '٪')}<div class="cl-row2"><button class="chip" data-reset="ayah">إعادة الآيات لمكانها</button></div>`, 'أو اسحبها على المعاينة')
      + card('لمسات', `${slider('glow', 'ظل النص', 0, 100, '٪')}${sw('stroke', 'إطار حول الحروف')}${sw('band', 'شريط خلف النص')}`);
  } else if (C.tab === 'look') {
    const ak = sizeKey.call(null), auto = o.size === 'auto';
    p.innerHTML = card('المقاس', `<div class="cl-sizes"><button data-set="size" data-v="auto" class="${auto ? 'on' : ''}"><i style="aspect-ratio:${SIZES[auto ? ak : 'wide'][0]}/${SIZES[auto ? ak : 'wide'][1]}"></i><b>ملاءمة الفيديو</b><small>تلقائي حسب الفيديو</small></button>${Object.entries(SIZES).map(([k, [w, h, l, rr]]) => `<button data-set="size" data-v="${k}" class="${o.size === k ? 'on' : ''}"><i style="aspect-ratio:${w}/${h}"></i><b>${l}</b><small dir="ltr">${rr}</small></button>`).join('')}</div>`)
      + card('الفيديو', `${chips('layout', [['center', 'في الوسط مع خلفية ضبابية'], ['fill', 'ملء الإطار']])}${slider('vscale', 'تكبير الفيديو', o.layout === 'center' ? 60 : 100, 250, '٪')}
        <p class="cl-help">كبّر الفيديو واسحبه على المعاينة لإخفاء اسم أو شعار مطبوع عليه.</p><div class="cl-row2"><button class="chip" data-reset="video">إعادة الفيديو لمكانه</button></div>`)
      + card('الخلفية', `${slider('blur', 'ضبابية الخلفية', 0, 100, '٪')}${slider('dark', 'تعتيم', 0, 80, '٪')}`);
  } else if (C.tab === 'info') {
    const r = reciterOf(C.t) || {};
    let h = sw('name', 'إظهار البيانات على المقطع') + `<div class="cl-info ${o.name ? '' : 'off'}">`
      + card('النص', `${[['sh', 'اسم الشيخ', r.name || ''], ['sur', 'السورة', surahLabel()], ['brand', 'اسم الموقع', site().title || 'بدر التلاوات']].map(([k, l, d]) => `<div class="cl-name">${sw(k, l)}
        <div class="cl-name-in"><input type="text" data-name="${k}" value="${esc(C.names[k] != null ? C.names[k] : d)}" placeholder="${esc(d)}" maxlength="80" dir="rtl">${C.names[k] != null && C.names[k] !== d ? `<button class="icon-btn" data-name-reset="${k}" title="الاسم الأصلي" aria-label="الاسم الأصلي">${icon('undo')}</button>` : ''}</div></div>`).join('')}`, 'اكتبه كما تحب')
      + card('طريقة العرض', chips('isplit', [['0', 'معًا في سطر واحد'], ['1', 'كل واحدة في مكانها']]), o.isplit ? 'اسحب كل واحدة على المعاينة' : '');
    const ICOLS = ['#f1d9a0', '#fff7e6', '#ffffff', '#9fe3d9', '#111111'];
    const fontChips = (key, cur) => `<div class="cl-chips">${Object.entries(ifontList()).map(([k, v]) => `<button data-set="${key}" data-v="${k}" class="${cur === k ? 'on' : ''}" style="${esc(`font-family:${v[2]};font-weight:${v[1]};font-size:15px`)}">${v[0]}</button>`).join('')}</div>`;
    if (!o.isplit) {
      h += card('الخط', fontChips('ifont', o.ifont))
        + card('الشكل والمكان', `${slider('ifs', 'الحجم', 60, 220, '٪')}
        <div class="cl-colors">${ICOLS.map(c => `<button data-set="icolor" data-v="${c}" class="${(o.icolor || '#f1d9a0') === c ? 'on' : ''}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        ${chips('ipos', [['top', 'أعلى المقطع'], ['bot', 'أسفل المقطع']])}<div class="cl-row2"><button class="chip" data-reset="info">إعادة البيانات لمكانها</button></div>`, 'أو اسحبها على المعاينة');
    } else {
      if (!IKEYS.includes(C.ied)) C.ied = 'sh';
      const L = lay(C.ied), lf = L.font || o.ifont, lc = L.color || o.icolor || '#f1d9a0';
      h += card('تنسيق كل واحدة', `${chips('ied', IKEYS.map(k => [k, INAME[k]]))}
        <p class="cl-help">الخط</p>${fontChips('lfont', lf)}
        <label class="cl-sl"><span>الحجم</span><input type="range" data-set="lfs" min="40" max="260" step="1" value="${L.fs}"><b>${AR(L.fs)}٪</b></label>
        <div class="cl-colors">${ICOLS.map(c => `<button data-set="lcolor" data-v="${c}" class="${lc === c ? 'on' : ''}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="cl-row2"><button class="chip" data-reset="i_${C.ied}">إعادة ${INAME[C.ied]} لمكانه</button><button class="chip" data-reset="iall">إعادة الكل</button></div>`, 'أو اختَرها على المعاينة');
    }
    p.innerHTML = h + `</div>`;
  }
}
function setOpt(key, v) {
  const o = C.o;
  if (key === 'pos') { o.pos = v; o.ty = { top: .18, mid: .5, bot: .8, auto: -1 }[v]; }
  else if (key === 'hpos') { o.hpos = v; o.tx = { r: .72, c: -1, l: .28 }[v]; }
  else if (key === 'ipos') { o.ipos = v; o.iy = -1; }
  else if (key === 'isplit') { o.isplit = String(v) === '1'; C.sel = ''; layerUi(); saveOpts(); panel(); draw(); return; }
  else if (key === 'ied') { C.ied = v; panel(); return; }
  else if (key === 'lfont' || key === 'lfs' || key === 'lcolor') {
    const L = lay(C.ied || 'sh');
    if (key === 'lfont') { L.font = v; if (v.startsWith('c:')) loadCustom(v.slice(2)).then(() => draw()); else { const f = IFONTS[v]; if (f && document.fonts) document.fonts.load(`${f[1]} 30px ${f[2]}`, 'بدر بن محمد التركي').then(() => draw()).catch(() => {}); } }
    else if (key === 'lfs') L.fs = Number(v); else L.color = v;
    saveOpts(); draw(); if (key !== 'lfs') panel(); return;
  }
  else if (key === 'ifont' || key === 'font') {
    o[key] = v;
    if (v.startsWith('c:')) loadCustom(v.slice(2)).then(() => draw());
    else loadFonts();
    if (key === 'font') buildSegs();   // the KFGQPC font takes its own text encoding
  }
  else if (['show', 'num', 'band', 'name', 'sh', 'sur', 'brand', 'stroke'].includes(key)) o[key] = !!v;
  else if (['per', 'fs', 'blur', 'dark', 'vscale', 'ifs', 'lh', 'wmax', 'glow', 'tfade', 'vfi', 'vfo', 'afi', 'afo'].includes(key)) o[key] = Number(v);
  else o[key] = v;
  if (key === 'size') { o.ty = -1; sizeCanvas(); }
  if (key === 'per') buildSegs();
  saveOpts(); draw();
}
function sizeCanvas() {
  const [W, H] = sizeOf(), cv = $('#clCanvas'); if (!cv) return;
  const scale = Math.min(1, 720 / Math.max(W, H)); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  $('#clStage').style.aspectRatio = `${W} / ${H}`;
  $('#clStage').classList.toggle('is-wide', W >= H);   // landscape / square: as wide as the panel (not as tall as a story)
}
function draw() {
  const cv = $('#clCanvas'), v = vid(); if (!cv || !v) return;
  const t = v.readyState >= 2 ? v.currentTime : C.t0;
  drawFrame(cv.getContext('2d'), cv.width, cv.height, v.readyState >= 2 ? v : null, t, v.videoWidth, v.videoHeight, v.paused);
  if (!v.paused) { const g = gainAt(t), pg = previewAudio(); if (pg) { v.volume = 1; pg.gain.setTargetAtTime(g, C.ac.currentTime, .012); } else v.volume = g; }
  $('#clTime').textContent = `${fmt(Math.max(0, t - C.t0))} / ${fmt(C.t1 - C.t0)}`;
  const hl = $('#clHeadLine'); if (hl && C.dur) hl.style.left = `${100 * t / C.dur}%`;
}
function loop() {
  cancelAnimationFrame(C.raf);
  const step = () => {
    const v = vid(); if (!v || !root() || root().hidden) return;
    if (!v.paused && v.currentTime >= C.t1) { v.currentTime = C.t0; }
    draw(); C.raf = v.paused ? 0 : requestAnimationFrame(step);   // idle while paused: no work between taps
  };
  C.raf = requestAnimationFrame(step);
}
/** «اختر الآيات»: one tap = that ayah alone; a second tap on another ayah = from the first to it (up to two minutes). */
function pickAyah(n) {
  const A = C.times.ayahs, i = A.findIndex(x => x[0] === n); if (i < 0) return;
  let a = i, b = i;
  if (C.pick && C.pick[0] === C.pick[1] && C.pick[0] !== i && C.pickT0 === C.t0) { a = Math.min(C.pick[0], i); b = Math.max(C.pick[0], i); }
  const s0 = Math.max(0, A[a][1] / 1000 - .25), endOf = k => A[k][2] / 1000 + .35;
  if (endOf(b) - s0 > MAX) { while (b > a && endOf(b) - s0 > MAX) b--; toast('أقصى مدة للمقطع دقيقتان — توقف عند الآية ' + AR(A[b][0])); }
  setRange(s0, Math.min(endOf(b), s0 + MAX), 's');
  C.pick = [a, b]; C.pickT0 = C.t0;
  vid().currentTime = C.t0; panel();
}
function setRange(a, b, which, light = false) {
  a = Math.max(0, Math.min(a, C.dur - MIN)); b = Math.min(C.dur, Math.max(b, a + MIN));
  if (b - a > MAX) { if (which === 's') b = a + MAX; else a = b - MAX; }
  C.t0 = a; C.t1 = b;
  if (!light) buildSegs();        // while dragging: only the handles move; the ayahs are worked out when the finger lifts
  const sel = $('#clSel'); if (sel && C.dur) { sel.style.left = `${100 * a / C.dur}%`; sel.style.width = `${100 * (b - a) / C.dur}%`; }
  const big = document.querySelectorAll('.cl-big b'); if (big.length === 3) { big[0].textContent = fmt(a); const L = Math.round(b - a); big[1].textContent = L >= 60 ? `${AR(Math.floor(L / 60))}:${AR(String(L % 60).padStart(2, '0'))} د` : `${AR(L)} ث`; big[2].textContent = fmt(b); }
}
function bindStrip() {
  const strip = $('#clStrip'); if (!strip) return;
  setRange(C.t0, C.t1);
  let drag = null;
  const tAt = e => { const r = strip.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * C.dur; }; // the strip runs left→right like the video's clock
  strip.onpointerdown = e => {
    const h = e.target.closest('[data-h]'), t = tAt(e);
    drag = h ? h.dataset.h : (t > C.t0 && t < C.t1 ? 'm' : 's');
    drag === 'm' && (drag = { m: true, off: t - C.t0, len: C.t1 - C.t0 });
    if (drag === 's') setRange(t, Math.max(C.t1, t + MIN), 's');
    strip.setPointerCapture(e.pointerId); e.preventDefault();
  };
  // smooth: the handles follow the finger every frame; the video seeks at most ~8 times a second
  let pend = null, raf = 0, lastSeek = 0;
  const apply = () => {
    raf = 0; if (!pend || !drag) return; const t = pend; pend = null;
    if (drag.m) { const a = Math.max(0, Math.min(C.dur - drag.len, t - drag.off)); setRange(a, a + drag.len, 's', true); }
    else if (drag === 's') setRange(t, C.t1, 's', true); else setRange(C.t0, t, 'e', true);
    const now = performance.now(), v = vid();
    if (v && now - lastSeek > 120) { lastSeek = now; const at = drag === 'e' ? Math.max(C.t0, C.t1 - .05) : C.t0; if (v.fastSeek) v.fastSeek(at); else v.currentTime = at; }
  };
  strip.onpointermove = e => { if (!drag) return; pend = tAt(e); if (!raf) raf = requestAnimationFrame(apply); };
  const end = () => { if (!drag) return; if (pend) apply(); drag = null; buildSegs(); panel(); const v = vid(); if (v) v.currentTime = C.t0; draw(); };
  strip.onpointerup = end; strip.onpointercancel = end;
}
async function makeThumbs() {
  const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto'; v.src = C.url;
  await new Promise(r => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 8000); });
  if (!v.duration) return;
  const n = 8, cv = document.createElement('canvas'); cv.width = 160; cv.height = 90; const g = cv.getContext('2d');
  for (let i = 0; i < n; i++) {
    await new Promise(r => { v.onseeked = r; v.currentTime = (i + .5) * v.duration / n; setTimeout(r, 2500); });
    try { g.drawImage(v, 0, 0, 160, 90); C.thumbs[i] = cv.toDataURL('image/jpeg', .6); } catch { C.thumbs[i] = ''; }
    if (C.tab === 'range' && i % 2 === 1) { const s = $('#clStrip'); if (s) { s.querySelectorAll('img').forEach(x => x.remove()); s.insertAdjacentHTML('afterbegin', C.thumbs.filter(Boolean).map(u => `<img src="${u}" alt="">`).join('')); } }
  }
  v.removeAttribute('src'); v.load();
}

/* ---------------------------------------------------------------- export */
async function exportMp4(onP, ctl) {
  const M = await mb();
  const VC = window.BZ_TEST_VCODEC || 'avc', AC = window.BZ_TEST_ACODEC || 'aac';
  let [W, H] = sizeOf();
  if (!(await M.canEncodeVideo(VC, { width: W, height: H }).catch(() => false))) { W = Math.round(W * 2 / 3 / 16) * 16; H = Math.round(H * 2 / 3 / 16) * 16; if (!(await M.canEncodeVideo(VC, { width: W, height: H }).catch(() => false))) throw new Error('no_encoder'); }
  const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.UrlSource(C.url) });
  const vt = await input.getPrimaryVideoTrack(); if (!vt || !(await vt.canDecode())) throw new Error('no_decoder');
  const at = await input.getPrimaryAudioTrack();
  // AAC when the device can make it (plays everywhere); otherwise Opus, still inside the MP4
  let AC2 = AC; if (at && !(await M.canEncodeAudio(AC2).catch(() => false))) AC2 = 'opus';
  const canA = at && (await at.canDecode()) && (await M.canEncodeAudio(AC2).catch(() => false));
  if (at && !canA) throw new Error('no_audio');
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  const out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
  const vs = new M.CanvasSource(cv, { codec: VC, bitrate: W * H > 1.5e6 ? 9e6 : 5e6, keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: FPS });
  let as = null; if (canA) { as = new M.AudioBufferSource({ codec: AC2, bitrate: 160e3 }); out.addAudioTrack(as); }
  await out.start();
  const sink = new M.CanvasSink(vt, { poolSize: 2 });
  const N = Math.max(1, Math.round((C.t1 - C.t0) * FPS)), ts = Array.from({ length: N }, (_, k) => C.t0 + k / FPS);
  let k = 0, last = null;
  for await (const wc of sink.canvasesAtTimestamps(ts)) {
    if (ctl.stop) throw new Error('canceled');
    if (wc) last = wc.canvas;
    drawFrame(ctx, W, H, last, C.t0 + k / FPS, vt.displayWidth, vt.displayHeight);
    await vs.add(k / FPS, 1 / FPS);
    k++; onP(.92 * k / N);
  }
  if (as) {
    // the recitation for exactly the chosen part (pieces joined, the ends trimmed), with a short fade at each end
    const bs = new M.AudioBufferSink(at), parts = [];
    for await (const { buffer, timestamp } of bs.buffers(C.t0, C.t1)) parts.push({ buffer, timestamp });
    if (parts.length) {
      const sr = parts[0].buffer.sampleRate, ch = parts[0].buffer.numberOfChannels, len = Math.round((C.t1 - C.t0) * sr);
      const ab = new AudioBuffer({ length: len, sampleRate: sr, numberOfChannels: ch });
      for (const { buffer, timestamp } of parts) for (let c = 0; c < ch; c++) {
        const src = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)), dst = ab.getChannelData(c);
        const off = Math.round((timestamp - C.t0) * sr);
        for (let i = Math.max(0, -off); i < src.length && off + i < len; i++) dst[off + i] = src[i];
      }
      // the fades chosen by the person (in / out), smooth curves; a tiny one at least, so no click
      const span = voiceSpan(), mf = Math.round(sr * .02), gs = new Float32Array(len);
      for (let i = 0; i < len; i++) gs[i] = gainAt(C.t0 + i / sr, span) * Math.min(1, i / mf, (len - 1 - i) / mf);   // + 20 ms at the very ends, so no click
      for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < len; i++) d[i] *= gs[i]; }
      await as.add(ab);
    }
  }
  onP(.97);
  await out.finalize();
  onP(1);
  return new Blob([out.target.buffer], { type: 'video/mp4' });
}
/* phones without WebCodecs: record the preview in real time */
async function exportRecorder(onP, ctl) {
  const [W0, H0] = sizeOf(), s = 720 / Math.max(W0, H0), W = Math.round(W0 * s / 2) * 2, H = Math.round(H0 * s / 2) * 2;
  const v = vid(), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime || !cv.captureStream) throw new Error('no_encoder');
  const stream = cv.captureStream(FPS);
  // one AudioContext for every export (the video's audio node belongs to it; a new one each time left later exports silent)
  const ac = C.ac || (C.ac = new (window.AudioContext || window.webkitAudioContext)()); try { await ac.resume(); } catch {}
  const dest = ac.createMediaStreamDestination();
  let gn = null;
  try { const pg = previewAudio(); if (pg) { gn = pg; gn.connect(dest); } else { const srcN = C.audioNode || (C.audioNode = ac.createMediaElementSource(v)); gn = ac.createGain(); srcN.connect(gn); gn.connect(dest); gn.connect(ac.destination); } dest.stream.getAudioTracks().forEach(tk => stream.addTrack(tk)); } catch {}
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 }); const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  v.pause(); v.currentTime = C.t0; await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
  const span = voiceSpan(); if (gn) gn.gain.value = gainAt(C.t0, span);
  rec.start(250); await v.play();
  await new Promise(res => { const tick = () => { if (ctl.stop || v.currentTime >= C.t1 || v.ended) return res(); drawFrame(ctx, W, H, v, v.currentTime, v.videoWidth, v.videoHeight); if (gn) gn.gain.setTargetAtTime(gainAt(v.currentTime, span), ac.currentTime, .012); onP((v.currentTime - C.t0) / (C.t1 - C.t0)); requestAnimationFrame(tick); }; tick(); });
  v.pause(); rec.stop(); await new Promise(r => { rec.onstop = r; });
  try { if (gn && gn === C.pg) gn.disconnect(dest); else if (gn) { gn.disconnect(); C.audioNode.disconnect(); C.audioNode.connect(ac.destination); } } catch {}
  if (ctl.stop) throw new Error('canceled');
  return new Blob(chunks, { type: mime.split(';')[0] });
}
async function doExport() {
  if (C.busy) return; C.busy = true;
  const v = vid(); v.pause();
  const ctl = { stop: false };
  const sheet = () => $('#sheetBody');
  (app().openSheet || (() => {}))('تصدير المقطع', `<div class="cl-exp"><b id="clExpT">يُجهَّز المقطع على جهازك…</b><div class="bar"><i id="clExpBar"></i></div><small id="clExpS">لا يُرفع المقطع إلى أي مكان</small><button class="btn ghost" id="clExpStop">إيقاف</button></div>`);
  $('#clExpStop').onclick = () => { ctl.stop = true; };
  const onP = p => { const b = $('#clExpBar'); if (b) b.style.width = `${Math.round(p * 100)}%`; const s = $('#clExpS'); if (s) s.textContent = `${AR(Math.round(p * 100))}٪ · ${AR(Math.round(C.t1 - C.t0))} ثانية بصوت التلاوة`; };
  let blob = null;
  try {
    try { blob = await exportMp4(onP, ctl); }
    catch (e) { if (e.message === 'canceled') throw e; console.warn('webcodecs export', e); $('#clExpT') && ($('#clExpT').textContent = 'يُسجَّل المقطع… أبقِ الصفحة مفتوحة'); blob = await exportRecorder(onP, ctl); }
  } catch (e) {
    C.busy = false;
    if (e.message === 'canceled') { (app().closeLayer || (() => {}))($('#sheet')); return; }
    if (sheet()) sheet().innerHTML = `<div class="cl-exp"><b>تعذّر تجهيز المقطع على هذا الجهاز</b><small>جرّب متصفح Chrome أو Safari حديثًا.</small></div>`;
    return;
  }
  C.busy = false;
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const name = `${(C.t.title || 'مقطع').replace(/[\\/:*?"<>|]/g, ' ')} - بدر التلاوات.${ext}`;
  const url = URL.createObjectURL(blob), file = new File([blob], name, { type: blob.type });
  const canShare = navigator.canShare && navigator.canShare({ files: [file] });
  if (!sheet()) return;
  if (NATIVE) {   // inside the Android app: hand the file to the app, which shares it or saves it to the gallery
    sheet().innerHTML = `<div class="cl-done"><video src="${url}" controls playsinline></video>
      <div class="cl-done-acts"><button class="btn gold" data-native="share">${icon('share')}<span>مشاركة</span></button><button class="btn ghost" data-native="save">${icon('download')}<span>حفظ في المعرض</span></button></div>
      <small>${(blob.size / 1048576).toFixed(1)} ميجابايت · ${ext.toUpperCase()}</small></div>`;
    sheet().querySelectorAll('[data-native]').forEach(b => { b.onclick = async () => {
      if (b.disabled) return; b.disabled = true; const lbl = b.querySelector('span'), was = lbl.textContent; lbl.textContent = 'لحظة…';
      try { await toApp(blob, name, b.dataset.native); } catch { NATIVE.toast && NATIVE.toast('تعذّر إرسال المقطع، حاول مرة أخرى.'); }
      lbl.textContent = was; b.disabled = false;
    }; });
    return;
  }
  sheet().innerHTML = `<div class="cl-done"><video src="${url}" controls playsinline></video>
    <div class="cl-done-acts">${canShare ? `<button class="btn gold" id="clShare">${icon('share')}<span>مشاركة</span></button>` : ''}<a class="btn ${canShare ? 'ghost' : 'gold'}" href="${url}" download="${esc(name)}">${icon('download')}<span>حفظ على الجهاز</span></a></div>
    <small>${(blob.size / 1048576).toFixed(1)} ميجابايت · ${ext.toUpperCase()}</small></div>`;
  const sb = $('#clShare'); if (sb) sb.onclick = () => navigator.share({ files: [file], title: C.t.title, text: `${C.t.title} — ${reciterOf(C.t).name || ''}` }).catch(() => {});
}

/* ---------------------------------------------------------------- open / close */
async function show(id) {
  const data = (app().S || {}).data || {};
  const t = (data.recitations || []).find(x => String(x.id) === String(id));
  const el = root(); if (!el) return;
  if (!t || !t.video || !t.video.q || !t.video.q.length) { el.innerHTML = '<div class="empty">هذه التلاوة غير متاحة.</div>'; return; }
  if (C.id === t.id && el.querySelector('#clCanvas')) { sizeCanvas(); panel(); loop(); return; }
  Object.assign(C, { id: t.id, t, url: pickUrl(t), times: null, quran: null, surah: 0, segs: [], thumbs: [], modes: {}, tab: 'range', sel: '', lastAyah: null,
    names: Object.assign({}, ((store.get('bzClipNames', {}) || {})[t.id]) || {}) });
  HIST.list = []; HIST.at = -1;
  el.innerHTML = html();
  sizeCanvas();
  const v = vid(); v.src = C.url;
  await new Promise(r => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 10000); });
  if (C.o.size === 'auto') sizeCanvas();   // now the video's own shape is known
  C.dur = v.duration || t.durationSec || 30;
  try { const j = await api('track_times', { id: t.id }); if (j && j.ok && j.ayahs && j.ayahs.length) { C.times = j; C.surah = j.surah; } } catch {}
  // the text of every surah heard in the clip (the main one, the next ones, al-Fatiha)
  C.qby = {};
  if (C.times) {
    const need = [...new Set([C.surah, ...(C.times.extra || []).map(x => Number(x.surah)), ...((C.times.fatiha || []).length ? [1] : [])].filter(n => n >= 1 && n <= 114))];
    await Promise.all(need.map(async n => { try { const q = await api('quran_surah', { surah: n }); if (q && q.ok) C.qby[n] = q.data; } catch {} }));
    C.quran = C.qby[C.surah] || null;
  }
  if (!C.quran) C.times = null;
  // start at the first recited ayah, and end at the last ayah that fits in 30 seconds
  if (C.times) {
    const a = C.times.ayahs, s0 = a[0][1] / 1000; let e = a[0][2] / 1000;
    for (const x of a) if (x[2] / 1000 - s0 <= FIRST) e = x[2] / 1000;
    if (e - s0 < MIN) e = Math.min(C.dur, s0 + FIRST);
    C.t0 = Math.max(0, s0 - .25); C.t1 = Math.min(C.dur, e + .35, C.t0 + MAX);
    C.t1 > C.t0 + MAX && (C.t1 = C.t0 + MAX);
  } else { C.t0 = 0; C.t1 = Math.min(C.dur, FIRST); }
  buildSegs(); loadFonts();
  ['font', 'ifont'].forEach(k => { const v = String(C.o[k] || ''); if (v.startsWith('c:')) { if (!(k === 'font' ? fontList() : ifontList())[v]) C.o[k] = k === 'font' ? 'uthmani' : 'plex'; else loadCustom(v.slice(2)).then(() => draw()); } });
  v.currentTime = C.t0;
  bind(); panel(); loop(); makeThumbs(); remember();
}
function bind() {
  const el = root();
  el.querySelector('#clBack').onclick = () => NATIVE ? NATIVE.close() : history.length > 1 ? history.back() : (app().go || (() => {}))(`watch/${C.id}`);
  // iPhone: the audio for the export must be started inside the tap itself
  el.querySelector('#clExport').onclick = () => { try { if (!C.ac) C.ac = new (window.AudioContext || window.webkitAudioContext)(); C.ac.resume(); } catch {} doExport(); };
  el.querySelector('#clPlay').onclick = () => { const v = vid(); previewAudio(); if (v.paused) { if (v.currentTime < C.t0 || v.currentTime >= C.t1) v.currentTime = C.t0; v.play().catch(() => {}); } else v.pause(); };
  const v = vid();
  if (!v.bzDraw) { v.bzDraw = 1; ['seeked', 'loadeddata', 'pause'].forEach(ev => v.addEventListener(ev, () => draw())); }
  setTimeout(() => { const h = el.querySelector('#clDragHint'); h && h.classList.add('gone'); }, 3500);
  v.onplay = () => { loop(); el.querySelector('#clPlay').innerHTML = icon('pause'); const a = document.getElementById('audio'); if (a && !a.paused) a.pause(); };
  v.onpause = () => { el.querySelector('#clPlay').innerHTML = icon('play'); };
  el.querySelector('.cl-tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; C.tab = b.dataset.tab; panel(); const pn = el.querySelector('#clPanel'); pn.classList.remove('swap-in'); void pn.offsetWidth; pn.classList.add('swap-in'); };
  const p = el.querySelector('#clPanel');
  p.onclick = e => {
    const s = e.target.closest('button[data-set]'); if (s) { setOpt(s.dataset.set, s.dataset.v); panel(); return; }
    const m = e.target.closest('[data-mode]'); if (m) { C.modes[m.dataset.mode] = m.dataset.v; buildSegs(); panel(); draw(); return; }
    const all = e.target.closest('[data-all]'); if (all) { C.segs.forEach(g => { C.modes[g.mk] = all.dataset.all; }); (C.times ? C.times.ayahs : []).forEach(([n]) => { C.modes[n] = all.dataset.all; }); buildSegs(); panel(); draw(); return; }
    const at = e.target.closest('[data-n]'); if (at) { pickAyah(Number(at.dataset.n)); return; }
    if (e.target.closest('#clSnapS')) { const a = C.times.ayahs.filter(x => x[1] / 1000 <= C.t0 + .5).pop() || C.times.ayahs[0]; setRange(Math.max(0, a[1] / 1000 - .25), C.t1, 's'); vid().currentTime = C.t0; panel(); }
    if (e.target.closest('#clSnapE')) { const a = C.times.ayahs.filter(x => x[2] / 1000 <= C.t0 + MAX && x[2] / 1000 > C.t0).pop(); if (a) setRange(C.t0, a[2] / 1000 + .35, 'e'); panel(); }
  };
  p.oninput = e => { const s = e.target.closest('input[data-set]'); if (!s) return; if (s.type === 'checkbox') { setOpt(s.dataset.set, s.checked); if (s.dataset.set === 'show' || s.dataset.set === 'name') panel(); } else { setOpt(s.dataset.set, s.value); const b = s.parentElement.querySelector('b'); if (b) { const k = s.dataset.set, sec = ['tfade', 'vfi', 'vfo', 'afi', 'afo'].includes(k); b.textContent = (sec ? AR(Number(s.value).toFixed(1).replace(/\.0$/, '')) : AR(s.value)) + (['blur', 'dark', 'vscale', 'ifs', 'lh', 'wmax', 'glow', 'lfs'].includes(k) ? '٪' : sec ? ' ث' : ''); } } };
  // the preview works like a design app: tap a layer to choose it, drag it in any direction (it snaps to the centre),
  // pinch with two fingers to make it bigger or smaller, double-tap to put it back
  const st = el.querySelector('#clStage'), P = new Map(); let g = null, lastTap = { t: 0, k: '' };
  const pt = e => { const r = st.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const inBox = (b, q, m) => b && q.x >= b.x - m && q.x <= b.x + b.w + m && q.y >= b.y - m && q.y <= b.y + b.h + m;
  const pick = q => {
    const B = C.box || {};
    if (C.o.isplit && C.o.name) { const hit = IKEYS.find(k => inBox(B['i_' + k], q, .025)); if (hit) return 'i_' + hit; }
    if (!C.o.isplit && infoText() && inBox(B.info, q, .04)) return 'info';
    if (C.o.show && inBox(B.ayah, q, .03)) return 'ayah';
    if (inBox(B.video, q, 0)) return 'video';
    return C.o.show ? 'ayah' : '';
  };
  const posOf = k => { const o = C.o, B = C.box || {};
    if (k === 'ayah') { const b = B.ayah; return { x: o.tx >= 0 ? o.tx : .5, y: o.ty >= 0 ? o.ty : (b ? b.y + b.h / 2 : .8) }; }
    if (k === 'info') return { x: o.ix >= 0 ? o.ix : .5, y: o.iy >= 0 ? o.iy : (C.infoY >= 0 ? C.infoY : .94) };
    if (isLayerKey(k)) { const L = lay(k.slice(2)), b = B[k]; return { x: L.x >= 0 ? L.x : .5, y: L.y >= 0 ? L.y : (b ? b.cy : IDEF[k.slice(2)].y) }; }
    return { x: o.vx || 0, y: o.vy || 0 }; };
  const sizeKeyOf = k => k === 'ayah' ? 'fs' : k === 'info' ? 'ifs' : isLayerKey(k) ? 'lfs' : 'vscale';
  const LIM = { fs: [24, 160], ifs: [50, 260], vscale: [40, 300], lfs: [40, 260] };
  st.onpointerdown = e => {
    try { st.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, pt(e));
    el.querySelector('#clDragHint').classList.add('gone');
    if (P.size === 1) {
      const q = pt(e), k = pick(q); if (!k) return;
      const now = Date.now();
      if (lastTap.k === k && now - lastTap.t < 320) { resetLayer(k); lastTap = { t: 0, k: '' }; return; }
      lastTap = { t: now, k };
      C.sel = k; g = { k, q0: q, p0: posOf(k) }; if (isLayerKey(k) && C.ied !== k.slice(2)) { C.ied = k.slice(2); if (C.tab === 'info') panel(); } layerUi(); draw();
    } else if (P.size === 2 && C.sel) {
      const [a, b] = [...P.values()], key = sizeKeyOf(C.sel);
      g = { pinch: true, k: C.sel, d0: Math.hypot(a.x - b.x, a.y - b.y) || .01, s0: getSize(C.sel) || 100, key };
    }
  };
  st.onpointermove = e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, pt(e)); if (!g) return;
    const o = C.o;
    if (g.pinch && P.size >= 2) {
      const [a, b] = [...P.values()], f = Math.hypot(a.x - b.x, a.y - b.y) / g.d0, [lo, hi] = LIM[g.key];
      setSize(g.k, Math.round(Math.max(lo, Math.min(hi, g.s0 * f))));
      if (g.key === 'vscale' && o.layout === 'fill' && o.vscale < 100) o.vscale = 100;
      draw(); return;
    }
    if (g.pinch) return;
    const q = pt(e), dx = q.x - g.q0.x, dy = q.y - g.q0.y;
    if (g.k === 'video') { o.vx = Math.max(-.6, Math.min(.6, g.p0.x + dx)); o.vy = Math.max(-.6, Math.min(.6, g.p0.y + dy)); C.snapX = Math.abs(o.vx) < .012; C.snapY = Math.abs(o.vy) < .012; if (C.snapX) o.vx = 0; if (C.snapY) o.vy = 0; }
    else {
      let x = Math.max(.04, Math.min(.96, g.p0.x + dx)), y = Math.max(.04, Math.min(.96, g.p0.y + dy));
      C.snapX = Math.abs(x - .5) < .02; C.snapY = Math.abs(y - .5) < .02; if (C.snapX) x = .5; if (C.snapY) y = .5;
      if (g.k === 'ayah') { o.tx = x; o.ty = y; } else if (isLayerKey(g.k)) { const L = lay(g.k.slice(2)); L.x = x; L.y = y; } else { o.ix = x; o.iy = y; o.ipos = 'free'; }
    }
    draw();
  };
  const up = e => { P.delete(e.pointerId); if (P.size === 0 && g) { g = null; C.snapX = C.snapY = false; saveOpts(); draw(); if (C.tab === 'text' || C.tab === 'info' || C.tab === 'look') panel(); } else if (P.size === 1 && g && g.pinch) g = null; };
  st.onpointerup = up; st.onpointercancel = up;
  // the mouse wheel on a computer: bigger / smaller, like the pinch
  st.onwheel = e => { if (!C.sel) return; e.preventDefault(); const key = sizeKeyOf(C.sel), [lo, hi] = LIM[key]; setSize(C.sel, Math.round(Math.max(lo, Math.min(hi, (getSize(C.sel) || 100) * (e.deltaY < 0 ? 1.05 : .95))))); draw(); clearTimeout(st._w); st._w = setTimeout(saveOpts, 300); };
  el.querySelector('#clUndo').onclick = () => histGo(-1);
  el.querySelector('#clRedo').onclick = () => histGo(1);
  const full = on => { el.querySelector('.cl-stage-wrap').classList.toggle('cl-full', on); document.body.classList.toggle('cl-fullscreen', on); setTimeout(draw, 30); };
  el.querySelector('#clFull').onclick = () => full(!el.querySelector('.cl-stage-wrap').classList.contains('cl-full'));
  el.querySelector('#clFullX').onclick = () => full(false);
  el.querySelector('#clLayer').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; const a = b.dataset.l;
    if (a === 'reset') resetLayer(C.sel); else if (a === 'done') { C.sel = ''; layerUi(); draw(); }
    else { const key = sizeKeyOf(C.sel), [lo, hi] = LIM[key]; setSize(C.sel, Math.round(Math.max(lo, Math.min(hi, (getSize(C.sel) || 100) * (a === '+' ? 1.08 : .92))))); saveOpts(); draw(); } };
  p.addEventListener('input', e => { const n = e.target.closest('input[data-name]'); if (!n) return; C.names[n.dataset.name] = n.value; draw(); clearTimeout(p._n); p._n = setTimeout(saveNames, 400); });
  p.addEventListener('click', e => {
    const nr = e.target.closest('[data-name-reset]'); if (nr) { delete C.names[nr.dataset.nameReset]; saveNames(); panel(); draw(); return; }
    const rs = e.target.closest('[data-reset]'); if (rs) resetLayer(rs.dataset.reset);
  });
}
const LAYER_NAME = { ayah: 'الآيات', info: 'البيانات', video: 'الفيديو', i_sh: 'اسم الشيخ', i_sur: 'السورة', i_brand: 'اسم الموقع' };
const SIZE_KEY = { ayah: 'fs', info: 'ifs', video: 'vscale' };
function getSize(k) { return isLayerKey(k) ? lay(k.slice(2)).fs : Number(C.o[SIZE_KEY[k]]); }
function setSize(k, v) { if (isLayerKey(k)) lay(k.slice(2)).fs = v; else C.o[SIZE_KEY[k]] = v; }
function layerUi() {
  const b = $('#clLayer'); if (!b) return;
  b.hidden = !C.sel;
  if (C.sel) b.innerHTML = `<b>${LAYER_NAME[C.sel]}</b><button data-l="-" aria-label="تصغير">−</button><button data-l="+" aria-label="تكبير">+</button><button data-l="reset">إعادة</button><button data-l="done">تم</button>`;
}
function resetLayer(k) {
  const o = C.o;
  if (k === 'ayah') { o.tx = -1; o.ty = -1; o.pos = 'auto'; o.hpos = 'c'; }
  else if (k === 'info') { o.ix = -1; o.iy = -1; o.ipos = 'bot'; }
  else if (k === 'video') { o.vx = 0; o.vy = 0; o.vscale = 100; }
  else if (isLayerKey(k)) { const L = lay(k.slice(2)); L.x = -1; L.y = -1; L.fs = IDEF[k.slice(2)].fs; }
  else if (k === 'iall') { o.L = {}; }
  saveOpts(); panel(); draw();
}
function hide() { cancelAnimationFrame(C.raf); const v = vid(); if (v) v.pause(); }
window.BZClip = { show, hide, get state() { return C; } };
})();
