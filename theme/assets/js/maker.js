/* Bawazir Library — ayah design maker: share-ready images and videos (with recitation & ayah tracking). */
(() => {
'use strict';
const CFG = window.BZ || {};
/* The iPhone's canvas draws text at full strength whatever globalAlpha says, so words that should fade in and out (and the
   ayah number of the part leaving) were drawn solid on top of each other. Text is drawn with the strength folded into its
   colours instead — the same picture everywhere else. */
(() => {
  const P = CanvasRenderingContext2D.prototype; if (P.__bzAlphaText) return; P.__bzAlphaText = true;
  const withAlpha = (c, a) => {
    if (typeof c !== 'string') return null;
    let m = /^#([0-9a-f]{3,4})$/i.exec(c); if (m) c = '#' + m[1].split('').map(x => x + x).join('');
    m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
    if (m) { const n = parseInt(m[1], 16), b = m[2] ? parseInt(m[2], 16) / 255 : 1; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${(b * a).toFixed(4)})`; }
    m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(c);
    if (m) { const b = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]; return `rgba(${m[1]},${m[2]},${m[3]},${(b * a).toFixed(4)})`; }
    return null;
  };
  const wrap = (name, styleKey) => {
    const orig = P[name];
    P[name] = function (...args) {
      const a = this.globalAlpha;
      if (!(a < 1)) return orig.apply(this, args);
      const st = withAlpha(this[styleKey], a); if (!st) return orig.apply(this, args);   // a gradient or pattern: left as it was
      const s0 = this[styleKey], sh0 = this.shadowColor, sh = withAlpha(sh0, a);
      this.globalAlpha = 1; this[styleKey] = st; if (sh) this.shadowColor = sh;
      try { return orig.apply(this, args); } finally { this.globalAlpha = a; this[styleKey] = s0; this.shadowColor = sh0; }
    };
  };
  wrap('fillText', 'fillStyle'); wrap('strokeText', 'strokeStyle');
})();
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const SIZES = { story: [1080, 1920], square: [1080, 1080], post: [1080, 1350], wide: [1920, 1080] };
const TEMPLATES = [
  { id: 'emerald', name: 'زمردي ذهبي' }, { id: 'night', name: 'ليل كحلي' }, { id: 'parchment', name: 'رقّ قديم' },
  { id: 'black', name: 'أسود بسيط' }, { id: 'dawn', name: 'فجر' }, { id: 'kaaba', name: 'الكعبة المشرفة' },
  { id: 'nabawi', name: 'المسجد النبوي' }, { id: 'ramadan', name: 'رمضان' }, { id: 'eid', name: 'عيد مبارك' }, { id: 'sky', name: 'سماء وغيوم (متحرك)' }, { id: 'sea', name: 'بحر عند الغروب (متحرك)' },
  { id: 'stars', name: 'ليل ونجوم (متحرك)' },
  { id: 'gray', name: 'رمادي هادئ' }, { id: 'mist', name: 'رمادي فاتح' }, { id: 'babyblue', name: 'سماء زرقاء' }, { id: 'nightblue', name: 'ليل أزرق' },
  { id: 'olive', name: 'ورق زيتوني' }, { id: 'geo', name: 'زخرفة هندسية' },
  { id: 'video', name: 'فيديو متحرك' }, { id: 'photo', name: 'صورة خلفية' },
];
const ANIMATED = ['sky', 'sea', 'stars', 'video'];
const SCENIC = ['dawn', 'kaaba', 'nabawi'];
/** light designs: dark text, and dark dust / progress bar on them */
const LIGHT = ['parchment', 'mist', 'babyblue'];
/** Arabic sample for font loading: without it only the Latin part of a font loads, and the canvas draws the ayat in a fallback font (marks like ۭ ۜ vanish). */
const AR_SAMPLE = 'بِسْمِ ٱللَّهِ قَيِّمًۭا ۜ ٱلْحَمْدُ';
/** Current Quran font (built-in choices + fonts uploaded from the dashboard). */
function qfont() { const v = ($('#mkFontFamily') || {}).value || 'amiri'; return ({ amiri: '"Amiri Quran", "Amiri", serif', scheherazade: '"Scheherazade New", "Amiri Quran", serif', naskh: '"Noto Naskh Arabic", "Amiri Quran", serif' })[v] || `"${v}", "Amiri Quran", serif`; }
const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const MAX_AYAHS = 20;

const M = {
  ready: false, surah: 67, from: 1, to: 2, data: null, ayahs: [], tpl: 'emerald', size: 'story', anim: 'fade',
  bg: null, playing: null, recording: false, cache: {}, statics: {}, particles: [],
};
const opt = id => { const el = $('#' + id); return el ? el.checked : false; };
const toast = (m, ms) => { const el = $('#toast'); if (!el) return; el.textContent = m; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), ms || 3000); };
function site() { return (window.BZApp && window.BZApp.S.data && window.BZApp.S.data.site) || (window.BZ_DATA && window.BZ_DATA.site) || {}; }

/* ------------------------------------------------------------------ data */
async function surahData(n) {
  if (M.cache[n]) return M.cache[n];
  const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'quran_surah'); u.searchParams.set('surah', n);
  try {
    const j = await (await fetch(u)).json();
    if (j.ok) return (M.cache[n] = j.data);
  } catch {}
  // Fallback: fetch straight from the Quran API in the visitor's browser.
  const r = await (await fetch(`https://api.alquran.cloud/v1/surah/${n}/quran-uthmani`)).json();
  if (!r || r.code !== 200) throw new Error('quran');
  return (M.cache[n] = { number: r.data.number, name: r.data.name, numberOfAyahs: r.data.numberOfAyahs, ayahs: r.data.ayahs.map(a => ({ ayah: a.numberInSurah, text: a.text })) });
}
function cleanText(s, n, a) {
  let t = String(s || '').trim();
  // the first ayah of every surah but al-Fatihah comes with the basmala in front; it is taken off whatever order the
  // marks on its letters come in (the Quran sources differ: shadda before or after the fatha)
  if (n !== 1 && a === 1) {
    const w = t.split(/\s+/), bare = x => x.replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/ٱ/g, 'ا');
    if (w.length > 4 && bare(w.slice(0, 4).join(' ')) === 'بسم الله الرحمن الرحيم') t = w.slice(4).join(' ');
  }
  return t;
}
async function loadRange() {
  try { M.data = await surahData(M.surah); }
  catch { M.data = null; M.ayahs = []; toast('تعذّر تحميل نص السورة — تحقق من الاتصال'); return; }
  const n = M.data.numberOfAyahs;
  M.from = Math.min(Math.max(1, M.from), n); M.to = Math.min(Math.max(M.from, M.to), n, M.from + MAX_AYAHS - 1);
  M.ayahs = M.data.ayahs.filter(x => x.ayah >= M.from && x.ayah <= M.to).map(x => ({ n: x.ayah, text: cleanText(x.text, M.surah, x.ayah) }));
}

/* ------------------------------------------------------------------ drawing helpers */
function rnd(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function star8(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let k = 0; k < 2; k++) { const o = k * Math.PI / 4; ctx.moveTo(cx + r * Math.cos(o), cy + r * Math.sin(o)); for (let i = 1; i <= 4; i++) ctx.lineTo(cx + r * Math.cos(o + i * Math.PI / 2), cy + r * Math.sin(o + i * Math.PI / 2)); }
  ctx.stroke();
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function archPath(ctx, x, y, w, h) {
  const top = y, sh = h * .3;
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, top + sh);
  ctx.bezierCurveTo(x, top + sh * .45, x + w * .2, top + sh * .18, x + w / 2, top);
  ctx.bezierCurveTo(x + w * .8, top + sh * .18, x + w, top + sh * .45, x + w, top + sh);
  ctx.lineTo(x + w, y + h);
}
function wrapLines(ctx, text, maxW) {
  const words = text.split(/\s+/).filter(Boolean), lines = [];
  let cur = [];
  for (const w of words) {
    const test = [...cur, w].join(' ');
    if (cur.length && ctx.measureText(test).width > maxW) { lines.push(cur); cur = [w]; } else cur.push(w);
  }
  if (cur.length) lines.push(cur);
  return lines;
}
const ayahMark = n => ` ﴿${AR(n)}﴾`;

/* palette & layout per template */
function theme(tpl) {
  return ({
    emerald: { text: '#f3ead6', accent: '#d9b56f', soft: 'rgba(217,181,111,.75)', shadow: 'rgba(0,0,0,.45)' },
    night: { text: '#eef7f7', accent: '#6fd0c7', soft: 'rgba(111,208,199,.8)', shadow: 'rgba(0,0,0,.5)' },
    parchment: { text: '#3a2914', accent: '#8a6a2e', soft: 'rgba(110,80,30,.8)', shadow: 'rgba(0,0,0,0)' },
    black: { text: '#ffffff', accent: '#d4b26a', soft: 'rgba(255,255,255,.6)', shadow: 'rgba(0,0,0,0)' },
    dawn: { text: '#fff8ee', accent: '#ffd59a', soft: 'rgba(255,240,220,.85)', shadow: 'rgba(30,10,30,.55)' },
    photo: { text: '#ffffff', accent: '#f0d293', soft: 'rgba(255,255,255,.85)', shadow: 'rgba(0,0,0,.7)' },
    kaaba: { text: '#fbf4e4', accent: '#e8c77e', soft: 'rgba(251,244,228,.85)', shadow: 'rgba(0,0,0,.6)' },
    nabawi: { text: '#f8f6ee', accent: '#9fe0b8', soft: 'rgba(248,246,238,.85)', shadow: 'rgba(0,10,5,.6)' },
    ramadan: { text: '#fff4dc', accent: '#f2c46b', soft: 'rgba(255,240,210,.85)', shadow: 'rgba(20,0,30,.6)' },
    sky: { text: '#ffffff', accent: '#ffe2a8', soft: 'rgba(255,255,255,.9)', shadow: 'rgba(10,30,60,.55)' },
    sea: { text: '#fff8ee', accent: '#ffd28a', soft: 'rgba(255,244,230,.9)', shadow: 'rgba(30,10,20,.6)' },
    stars: { text: '#f4f1ff', accent: '#c9b8ff', soft: 'rgba(230,225,255,.85)', shadow: 'rgba(0,0,10,.7)' },
    video: { text: '#ffffff', accent: '#f0d293', soft: 'rgba(255,255,255,.9)', shadow: 'rgba(0,0,0,.75)' },
    eid: { text: '#fffaf0', accent: '#ffd88a', soft: 'rgba(255,248,232,.88)', shadow: 'rgba(0,30,40,.55)' },
    gray: { text: '#f2f1ee', accent: '#c9ced6', soft: 'rgba(226,229,234,.82)', shadow: 'rgba(0,0,0,.45)' },
    mist: { text: '#25282c', accent: '#6b7380', soft: 'rgba(40,44,50,.78)', shadow: 'rgba(0,0,0,0)' },
    babyblue: { text: '#14324f', accent: '#2f7dbb', soft: 'rgba(20,50,79,.8)', shadow: 'rgba(0,0,0,0)' },
    nightblue: { text: '#eaf4fb', accent: '#8fcaf2', soft: 'rgba(205,230,248,.86)', shadow: 'rgba(0,8,20,.55)' },
    olive: { text: '#f1ead8', accent: '#d4b26a', soft: 'rgba(241,234,216,.82)', shadow: 'rgba(0,0,0,.45)' },
    geo: { text: '#f3ead6', accent: '#d9b56f', soft: 'rgba(217,181,111,.8)', shadow: 'rgba(0,0,0,.5)' },
  })[tpl];
}

/** Static background layer (cached per template/size) — drawn once, transformed per frame. */
function background(tpl, W, H) {
  const key = `${tpl}|${W}x${H}|${M.bg ? M.bg.src.length : 0}`;
  if (M.statics[key]) return M.statics[key];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), u = Math.min(W, H) / 1080, R = rnd(7);
  if (tpl === 'emerald') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1815'); g.addColorStop(.5, '#10261f'); g.addColorStop(1, '#081311');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, Math.max(W, H) * .6); rg.addColorStop(0, 'rgba(201,164,92,.16)'); rg.addColorStop(1, 'rgba(201,164,92,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(201,164,92,.08)'; ctx.lineWidth = 1.5 * u;
    const step = 150 * u; for (let y = 0; y < H + step; y += step) for (let x = 0; x < W + step; x += step) star8(ctx, x + ((y / step) % 2 ? step / 2 : 0), y, 46 * u);
    ctx.strokeStyle = 'rgba(217,181,111,.75)'; ctx.lineWidth = 3 * u; roundRect(ctx, 44 * u, 44 * u, W - 88 * u, H - 88 * u, 26 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,181,111,.35)'; ctx.lineWidth = 1.5 * u; roundRect(ctx, 64 * u, 64 * u, W - 128 * u, H - 128 * u, 18 * u); ctx.stroke();
    const aw = W * .78, ah = H * (H > W ? .7 : .78); archPath(ctx, (W - aw) / 2, (H - ah) / 2 - 10 * u, aw, ah); ctx.strokeStyle = 'rgba(217,181,111,.42)'; ctx.lineWidth = 2 * u; ctx.stroke();
  } else if (tpl === 'night') {
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#050f16'); g.addColorStop(.6, '#0b1f2b'); g.addColorStop(1, '#06121a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { ctx.fillStyle = `rgba(255,255,255,${.15 + R() * .5})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * .9, (R() * 1.6 + .4) * u, 0, 7); ctx.fill(); }
    const rg = ctx.createRadialGradient(W * .5, H * .5, 0, W * .5, H * .5, W * .8); rg.addColorStop(0, 'rgba(94,194,187,.12)'); rg.addColorStop(1, 'rgba(94,194,187,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  } else if (tpl === 'parchment') {
    ctx.fillStyle = '#efe3c8'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = `rgba(120,85,35,${R() * .05})`; ctx.fillRect(R() * W, R() * H, (R() * 3 + 1) * u, (R() * 3 + 1) * u); }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(90,60,20,0)'); vg.addColorStop(1, 'rgba(90,60,20,.35)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8a6a2e'; ctx.lineWidth = 4 * u; ctx.strokeRect(50 * u, 50 * u, W - 100 * u, H - 100 * u);
    ctx.lineWidth = 1.5 * u; ctx.strokeRect(66 * u, 66 * u, W - 132 * u, H - 132 * u);
    ctx.lineWidth = 2 * u; [[66, 66], [W / u - 66, 66], [66, H / u - 66], [W / u - 66, H / u - 66]].forEach(([x, y]) => star8(ctx, x * u, y * u, 30 * u));
  } else if (tpl === 'gray' || tpl === 'mist' || tpl === 'olive') {
    // stone / paper with a fine grain, soft light in the middle, a thin double frame
    const P = { gray: ['#2c2e32', '#1f2124', '#151618', 'rgba(255,255,255,', 'rgba(201,206,214,'], mist: ['#f1f2f4', '#e4e7ea', '#d9dde2', 'rgba(60,66,75,', 'rgba(107,115,128,'], olive: ['#2a3423', '#1f281a', '#161d12', 'rgba(255,248,220,', 'rgba(212,178,106,'] }[tpl];
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P[0]); g.addColorStop(.55, P[1]); g.addColorStop(1, P[2]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 5200; i++) { ctx.fillStyle = `${P[3]}${R() * (tpl === 'mist' ? .05 : .045)})`; ctx.fillRect(R() * W, R() * H, (R() * 2.4 + .6) * u, (R() * 2.4 + .6) * u); }
    const rg = ctx.createRadialGradient(W / 2, H * .46, 0, W / 2, H * .46, Math.max(W, H) * .62); rg.addColorStop(0, tpl === 'mist' ? 'rgba(255,255,255,.55)' : `${P[4]}.14)`); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, tpl === 'mist' ? 'rgba(60,66,75,.16)' : 'rgba(0,0,0,.42)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // the same ornament as the other designs: a faint eight-point star lattice and the arch around the ayah
    ctx.strokeStyle = `${P[4]}${tpl === 'mist' ? .14 : .1})`; ctx.lineWidth = 1.5 * u;
    { const step = 150 * u; for (let y = 0; y < H + step; y += step) for (let x = 0; x < W + step; x += step) star8(ctx, x + ((y / step) % 2 ? step / 2 : 0), y, 46 * u); }
    { const rg2 = ctx.createRadialGradient(W / 2, H * .47, 0, W / 2, H * .47, Math.max(W, H) * .45); rg2.addColorStop(0, tpl === 'mist' ? 'rgba(236,238,241,.85)' : tpl === 'olive' ? 'rgba(31,40,26,.8)' : 'rgba(31,33,36,.8)'); rg2.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H); }
    { const aw = W * .78, ah = H * (H > W ? .7 : .78); archPath(ctx, (W - aw) / 2, (H - ah) / 2 - 10 * u, aw, ah); ctx.strokeStyle = `${P[4]}.45)`; ctx.lineWidth = 2 * u; ctx.stroke(); }
    ctx.strokeStyle = `${P[4]}.7)`; ctx.lineWidth = 2.5 * u; roundRect(ctx, 50 * u, 50 * u, W - 100 * u, H - 100 * u, 22 * u); ctx.stroke();
    ctx.strokeStyle = `${P[4]}.32)`; ctx.lineWidth = 1.2 * u; roundRect(ctx, 68 * u, 68 * u, W - 136 * u, H - 136 * u, 16 * u); ctx.stroke();
    ctx.strokeStyle = `${P[4]}.6)`; ctx.lineWidth = 1.6 * u; [[68, 68], [W / u - 68, 68], [68, H / u - 68], [W / u - 68, H / u - 68]].forEach(([x, y]) => star8(ctx, x * u, y * u, 24 * u));
  } else if (tpl === 'babyblue') {
    // a clear baby-blue sky with soft white clouds
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#bcdcf5'); g.addColorStop(.5, '#dcecfa'); g.addColorStop(1, '#f2f8fd'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    [[.18, .12, .62, .1], [.78, .24, .5, .08], [.3, .78, .7, .11], [.85, .9, .55, .09]].forEach(([x, y, w, h]) => { const cx = x * W, cy = y * H, rw = w * W, rh = h * H; const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw / 2); cg.addColorStop(0, 'rgba(255,255,255,.95)'); cg.addColorStop(.55, 'rgba(255,255,255,.45)'); cg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.save(); ctx.translate(cx, cy); ctx.scale(1, rh / rw * 2.2); ctx.translate(-cx, -cy); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, rw / 2, 0, 7); ctx.fill(); ctx.restore(); });
    const rg = ctx.createRadialGradient(W / 2, H * .46, 0, W / 2, H * .46, Math.max(W, H) * .5); rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(47,125,187,.55)'; ctx.lineWidth = 2.5 * u; roundRect(ctx, 50 * u, 50 * u, W - 100 * u, H - 100 * u, 28 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(47,125,187,.22)'; ctx.lineWidth = 1.2 * u; roundRect(ctx, 68 * u, 68 * u, W - 136 * u, H - 136 * u, 20 * u); ctx.stroke();
  } else if (tpl === 'nightblue') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#163352'); g.addColorStop(.55, '#0e2032'); g.addColorStop(1, '#0a1828'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(220,238,255,${.12 + R() * .45})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * .85, (R() * 1.5 + .4) * u, 0, 7); ctx.fill(); }
    [[.2, -.05, .7, .22], [.9, 1.02, .6, .14]].forEach(([x, y, r, a]) => { const rg = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, Math.max(W, H) * r); rg.addColorStop(0, `rgba(143,202,242,${a})`); rg.addColorStop(1, 'rgba(143,202,242,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); });
    // a thin crescent high up
    ctx.save(); ctx.translate(W * .8, H * .1); ctx.fillStyle = 'rgba(222,238,252,.85)'; ctx.shadowColor = 'rgba(143,202,242,.7)'; ctx.shadowBlur = 24 * u; ctx.beginPath(); ctx.arc(0, 0, 34 * u, 0, 7); ctx.arc(12 * u, -8 * u, 30 * u, 0, 7, true); ctx.fill('evenodd'); ctx.restore();
    const aw = W * .78, ah = H * (H > W ? .7 : .78); archPath(ctx, (W - aw) / 2, (H - ah) / 2 - 10 * u, aw, ah); ctx.strokeStyle = 'rgba(143,202,242,.35)'; ctx.lineWidth = 2 * u; ctx.stroke();
  } else if (tpl === 'geo') {
    // an eight-point star lattice in gold, strong at the edges and fading towards the ayah
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0f1b18'); g.addColorStop(.5, '#0c1613'); g.addColorStop(1, '#09110f'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(217,181,111,.32)'; ctx.lineWidth = 1.4 * u;
    const step = 96 * u; for (let y = 0; y < H + step; y += step) for (let x = 0; x < W + step; x += step) { star8(ctx, x, y, 30 * u); ctx.beginPath(); ctx.arc(x, y, 7 * u, 0, 7); ctx.stroke(); }
    const rg = ctx.createRadialGradient(W / 2, H * .47, 0, W / 2, H * .47, Math.max(W, H) * .55); rg.addColorStop(0, 'rgba(12,22,19,1)'); rg.addColorStop(.55, 'rgba(12,22,19,.92)'); rg.addColorStop(1, 'rgba(12,22,19,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(217,181,111,.7)'; ctx.lineWidth = 2.5 * u; roundRect(ctx, 46 * u, 46 * u, W - 92 * u, H - 92 * u, 24 * u); ctx.stroke();
  } else if (tpl === 'black') {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  } else if (tpl === 'dawn') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141631'); g.addColorStop(.45, '#523a6e'); g.addColorStop(.75, '#c97a6a'); g.addColorStop(1, '#f2b77a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sg = ctx.createRadialGradient(W / 2, H * .92, 0, W / 2, H * .92, W * .7); sg.addColorStop(0, 'rgba(255,214,150,.75)'); sg.addColorStop(1, 'rgba(255,214,150,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${R() * .6})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * .4, R() * 1.5 * u + .3, 0, 7); ctx.fill(); }
    // Mosque silhouette.
    ctx.fillStyle = '#120c1c'; const base = H - 30 * u, cx = W / 2;
    ctx.fillRect(0, base - 40 * u, W, 80 * u);
    ctx.beginPath(); ctx.ellipse(cx, base - 40 * u, 170 * u, 150 * u, 0, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 4 * u, base - 240 * u, 8 * u, 60 * u); ctx.beginPath(); ctx.arc(cx, base - 246 * u, 10 * u, 0, 7); ctx.fill();
    [[-1, 320], [1, 320]].forEach(([d, off]) => { const mx = cx + d * off * u; ctx.fillRect(mx - 18 * u, base - 330 * u, 36 * u, 330 * u); ctx.beginPath(); ctx.moveTo(mx - 24 * u, base - 330 * u); ctx.lineTo(mx, base - 400 * u); ctx.lineTo(mx + 24 * u, base - 330 * u); ctx.fill(); ctx.fillRect(mx - 26 * u, base - 250 * u, 52 * u, 10 * u); });
    [-1, 1].forEach(d => { ctx.beginPath(); ctx.ellipse(cx + d * 190 * u, base - 40 * u, 70 * u, 70 * u, 0, Math.PI, 0); ctx.fill(); });
  } else if (tpl === 'kaaba') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05070d'); g.addColorStop(.55, '#0d1a2a'); g.addColorStop(1, '#2a2a2a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,255,255,${R() * .55})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * .45, (R() * 1.4 + .3) * u, 0, 7); ctx.fill(); }
    const base = H * (H > W ? .92 : .95), cx = W / 2, s = (H > W ? 1.15 : .8) * u;
    // Arcades of the Masjid al-Haram on the horizon.
    ctx.fillStyle = 'rgba(225,215,190,.16)'; const ah = 150 * s, ay = base - 340 * s;
    for (let x = -40 * s; x < W + 80 * s; x += 80 * s) { ctx.beginPath(); ctx.moveTo(x, ay + ah); ctx.lineTo(x, ay + 50 * s); ctx.quadraticCurveTo(x + 40 * s, ay, x + 80 * s, ay + 50 * s); ctx.lineTo(x + 80 * s, ay + ah); ctx.lineTo(x + 70 * s, ay + ah); ctx.lineTo(x + 70 * s, ay + 56 * s); ctx.quadraticCurveTo(x + 40 * s, ay + 18 * s, x + 10 * s, ay + 56 * s); ctx.lineTo(x + 10 * s, ay + ah); ctx.fill(); }
    [-1, 1].forEach(d => { const mx = cx + d * 430 * s; ctx.fillStyle = 'rgba(225,215,190,.22)'; ctx.fillRect(mx - 9 * s, base - 720 * s, 18 * s, 520 * s); ctx.beginPath(); ctx.moveTo(mx - 12 * s, base - 720 * s); ctx.lineTo(mx, base - 790 * s); ctx.lineTo(mx + 12 * s, base - 720 * s); ctx.fill(); });
    // Marble courtyard + glow.
    const fl = ctx.createLinearGradient(0, ay + ah, 0, H); fl.addColorStop(0, '#cfc9bb'); fl.addColorStop(1, '#8f8a7f'); ctx.fillStyle = fl; ctx.fillRect(0, ay + ah, W, H - ay - ah);
    const glow = ctx.createRadialGradient(cx, base - 160 * s, 0, cx, base - 160 * s, 420 * s); glow.addColorStop(0, 'rgba(255,230,170,.35)'); glow.addColorStop(1, 'rgba(255,230,170,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    // The Kaaba in two-point view: front face + side face, gold band (hizam) and door.
    const fw = 230 * s, sw = 120 * s, kh = 260 * s, kx = cx - (fw + sw) / 2, ky = base - kh - 40 * s;
    ctx.fillStyle = '#0b0b0c'; ctx.fillRect(kx, ky, fw, kh);
    ctx.fillStyle = '#060607'; ctx.beginPath(); ctx.moveTo(kx + fw, ky); ctx.lineTo(kx + fw + sw, ky - 26 * s); ctx.lineTo(kx + fw + sw, ky + kh - 26 * s); ctx.lineTo(kx + fw, ky + kh); ctx.fill();
    ctx.fillStyle = '#121214'; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + sw, ky - 26 * s); ctx.lineTo(kx + fw + sw, ky - 26 * s); ctx.lineTo(kx + fw, ky); ctx.fill();
    const by = ky + kh * .2, bh = 24 * s; const gold = ctx.createLinearGradient(kx, 0, kx + fw + sw, 0); gold.addColorStop(0, '#9c7a35'); gold.addColorStop(.5, '#f3d78e'); gold.addColorStop(1, '#8a6a2e');
    ctx.fillStyle = gold; ctx.fillRect(kx, by, fw, bh); ctx.beginPath(); ctx.moveTo(kx + fw, by); ctx.lineTo(kx + fw + sw, by - 26 * s); ctx.lineTo(kx + fw + sw, by - 26 * s + bh); ctx.lineTo(kx + fw, by + bh); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,10,.6)'; ctx.lineWidth = 1 * s; for (let x = kx + 8 * s; x < kx + fw; x += 16 * s) { ctx.beginPath(); ctx.moveTo(x, by + 5 * s); ctx.lineTo(x + 6 * s, by + bh - 5 * s); ctx.stroke(); }
    ctx.fillStyle = gold; ctx.fillRect(kx + fw * .62, ky + kh * .42, fw * .22, kh * .46);
    ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(kx, ky, fw * .08, kh);
  } else if (tpl === 'nabawi') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c1b2b'); g.addColorStop(.6, '#2b4d5c'); g.addColorStop(1, '#d9a36a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(255,255,255,${R() * .5})`; ctx.beginPath(); ctx.arc(R() * W, R() * H * .4, (R() * 1.3 + .3) * u, 0, 7); ctx.fill(); }
    const base = H - 30 * u, cx = W / 2, s = (H > W ? 1.1 : .8) * u;
    const sil = '#14231f';
    ctx.fillStyle = sil; ctx.fillRect(0, base - 110 * s, W, H);
    for (let x = 0; x < W; x += 70 * s) { ctx.beginPath(); ctx.moveTo(x, base - 110 * s); ctx.quadraticCurveTo(x + 35 * s, base - 150 * s, x + 70 * s, base - 110 * s); ctx.fill(); }
    // Green dome on its drum.
    const dx = cx - 120 * s, dg = ctx.createLinearGradient(dx - 110 * s, 0, dx + 110 * s, 0); dg.addColorStop(0, '#0f5a36'); dg.addColorStop(.45, '#2fa66a'); dg.addColorStop(1, '#0c4a2d');
    ctx.fillStyle = sil; ctx.fillRect(dx - 95 * s, base - 230 * s, 190 * s, 125 * s);
    ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(dx - 105 * s, base - 225 * s); ctx.bezierCurveTo(dx - 105 * s, base - 380 * s, dx - 10 * s, base - 400 * s, dx, base - 430 * s); ctx.bezierCurveTo(dx + 10 * s, base - 400 * s, dx + 105 * s, base - 380 * s, dx + 105 * s, base - 225 * s); ctx.fill();
    ctx.fillStyle = '#e8c77e'; ctx.fillRect(dx - 2 * s, base - 470 * s, 4 * s, 42 * s); ctx.beginPath(); ctx.arc(dx, base - 476 * s, 7 * s, 0, 7); ctx.fill();
    // Minarets with balconies and pointed tops.
    [[cx + 140 * s, 560], [cx + 330 * s, 500], [cx - 380 * s, 520]].forEach(([mx, h]) => {
      ctx.fillStyle = '#e9e1cf'; ctx.fillRect(mx - 14 * s, base - h * s, 28 * s, h * s - 100 * s);
      [.35, .6].forEach(k => { ctx.fillRect(mx - 24 * s, base - h * s + (h * s - 100 * s) * k, 48 * s, 12 * s); });
      ctx.beginPath(); ctx.moveTo(mx - 16 * s, base - h * s); ctx.lineTo(mx, base - (h + 80) * s); ctx.lineTo(mx + 16 * s, base - h * s); ctx.fill();
      ctx.fillStyle = '#e8c77e'; ctx.fillRect(mx - 1.5 * s, base - (h + 104) * s, 3 * s, 26 * s);
    });
    const glow = ctx.createRadialGradient(dx, base - 300 * s, 0, dx, base - 300 * s, 360 * s); glow.addColorStop(0, 'rgba(120,220,160,.18)'); glow.addColorStop(1, 'rgba(120,220,160,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  } else if (tpl === 'ramadan') {
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#120a2a'); g.addColorStop(.6, '#2a1748'); g.addColorStop(1, '#0d0a1f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { ctx.fillStyle = `rgba(255,236,200,${R() * .6})`; ctx.beginPath(); ctx.arc(R() * W, R() * H, (R() * 1.6 + .3) * u, 0, 7); ctx.fill(); }
    // Crescent.
    const mx = W * .78, my = H * (H > W ? .1 : .16), mr = 70 * u;
    ctx.save(); ctx.fillStyle = '#f2c46b'; ctx.shadowColor = 'rgba(242,196,107,.7)'; ctx.shadowBlur = 40 * u; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill(); ctx.restore();
    ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(mx + mr * .42, my - mr * .18, mr * .9, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    // Hanging lanterns (fanous).
    [[.14, .2, 1], [.28, .12, .75], [.86, .26, .85]].forEach(([fx, fl, sc]) => {
      const x = W * fx, len = H * fl, z = sc * u;
      ctx.strokeStyle = 'rgba(242,196,107,.6)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, len); ctx.stroke();
      const y = len; ctx.save(); ctx.translate(x, y);
      const lg = ctx.createRadialGradient(0, 70 * z, 0, 0, 70 * z, 150 * z); lg.addColorStop(0, 'rgba(255,200,110,.55)'); lg.addColorStop(1, 'rgba(255,200,110,0)'); ctx.fillStyle = lg; ctx.fillRect(-150 * z, -80 * z, 300 * z, 300 * z);
      ctx.fillStyle = '#c8963e'; ctx.beginPath(); ctx.moveTo(-18 * z, 0); ctx.lineTo(18 * z, 0); ctx.lineTo(34 * z, 26 * z); ctx.lineTo(-34 * z, 26 * z); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,140,.92)'; ctx.beginPath(); ctx.moveTo(-34 * z, 26 * z); ctx.lineTo(34 * z, 26 * z); ctx.lineTo(28 * z, 112 * z); ctx.lineTo(-28 * z, 112 * z); ctx.fill();
      ctx.strokeStyle = '#9c6f28'; ctx.lineWidth = 3 * z; [-12, 12].forEach(dxl => { ctx.beginPath(); ctx.moveTo(dxl * z, 26 * z); ctx.lineTo(dxl * .8 * z, 112 * z); ctx.stroke(); });
      ctx.fillStyle = '#c8963e'; ctx.beginPath(); ctx.moveTo(-28 * z, 112 * z); ctx.lineTo(28 * z, 112 * z); ctx.lineTo(12 * z, 136 * z); ctx.lineTo(-12 * z, 136 * z); ctx.fill();
      ctx.restore();
    });
    ctx.font = `700 ${Math.round(34 * u)}px "Amiri", serif`; ctx.fillStyle = 'rgba(242,196,107,.9)'; ctx.textAlign = 'center'; ctx.direction = 'rtl';
    ctx.fillText('رمضان كريم', W / 2, H - (H > W ? 110 : 70) * u);
  } else if (tpl === 'eid') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#06323a'); g.addColorStop(.6, '#0b4b52'); g.addColorStop(1, '#1d6a5c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,216,138,.13)'; ctx.lineWidth = 2 * u; const st = 170 * u;
    for (let y = 0; y < H + st; y += st) for (let x = 0; x < W + st; x += st) star8(ctx, x + ((y / st) % 2 ? st / 2 : 0), y, 54 * u);
    const cols = ['#ffd88a', '#f6a96b', '#ffffff', '#9fe0d0'];
    for (let i = 0; i < 160; i++) { ctx.save(); ctx.translate(R() * W, R() * H); ctx.rotate(R() * 6.28); ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = .25 + R() * .45; ctx.fillRect(-4 * u, -1.5 * u, 8 * u, 3 * u); ctx.restore(); }
    ctx.strokeStyle = 'rgba(255,216,138,.8)'; ctx.lineWidth = 3 * u; roundRect(ctx, 50 * u, 50 * u, W - 100 * u, H - 100 * u, 30 * u); ctx.stroke();
    ctx.font = `700 ${Math.round(46 * u)}px "Amiri", serif`; ctx.fillStyle = '#ffd88a'; ctx.textAlign = 'center'; ctx.direction = 'rtl';
    ctx.fillText('عيدكم مبارك', W / 2, H - (H > W ? 290 : 190) * u);
    ctx.font = `400 ${Math.round(26 * u)}px "IBM Plex Sans Arabic", sans-serif`; ctx.fillStyle = 'rgba(255,248,232,.85)';
    ctx.fillText('تقبّل الله منا ومنكم صالح الأعمال', W / 2, H - (H > W ? 240 : 145) * u);
  } else if (tpl === 'sky') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c6fb3'); g.addColorStop(.55, '#7fb3de'); g.addColorStop(1, '#f2d9b8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (tpl === 'sea') {
    const g = ctx.createLinearGradient(0, 0, 0, H * .62); g.addColorStop(0, '#2a1846'); g.addColorStop(.45, '#a8436a'); g.addColorStop(.8, '#f08a4b'); g.addColorStop(1, '#ffc982');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sea = ctx.createLinearGradient(0, H * .62, 0, H); sea.addColorStop(0, '#5a2c4c'); sea.addColorStop(1, '#120c24'); ctx.fillStyle = sea; ctx.fillRect(0, H * .62, W, H * .38);
  } else if (tpl === 'stars') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05061a'); g.addColorStop(.6, '#121638'); g.addColorStop(1, '#2a1f3d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H * .4); ctx.rotate(-.5); const mw = ctx.createLinearGradient(0, -160 * u, 0, 160 * u); mw.addColorStop(0, 'rgba(160,140,255,0)'); mw.addColorStop(.5, 'rgba(190,170,255,.16)'); mw.addColorStop(1, 'rgba(160,140,255,0)'); ctx.fillStyle = mw; ctx.fillRect(-W * 1.2, -160 * u, W * 2.4, 320 * u); ctx.restore();
    ctx.fillStyle = '#0a0a16'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * .86);
    for (let x = 0; x <= W; x += W / 8) ctx.quadraticCurveTo(x + W / 16, H * (.8 + R() * .06), x + W / 8, H * (.84 + R() * .04));
    ctx.lineTo(W, H); ctx.fill();
  } else if (tpl === 'video') {
    ctx.fillStyle = '#0b0f10'; ctx.fillRect(0, 0, W, H);
  } else if (tpl === 'photo') {
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H);
    const img = M.bg;
    if (img && img.naturalWidth) {
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      ctx.filter = `blur(${3 * u}px)`; ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih); ctx.filter = 'none';
    }
    const ov = ctx.createLinearGradient(0, 0, 0, H); ov.addColorStop(0, 'rgba(0,0,0,.55)'); ov.addColorStop(.5, 'rgba(0,0,0,.4)'); ov.addColorStop(1, 'rgba(0,0,0,.7)'); ctx.fillStyle = ov; ctx.fillRect(0, 0, W, H);
  }
  M.statics[key] = c;
  return c;
}

function initParticles(W, H) {
  const R = rnd(42); M.particles = Array.from({ length: 70 }, () => ({ x: R() * W, y: R() * H, r: (R() * 2.4 + .6) * Math.min(W, H) / 1080, s: R() * .6 + .2, p: R() * 6.28 }));
}

/**
 * Draw one frame.
 * f.items: ayahs to show; f.t: seconds since start; f.p: progress in the current ayah (0..1);
 * f.enter / f.exit: 0..1 transition amounts; f.total: overall progress (0..1); f.static: image mode.
 */
/** Lay out and draw one ayah block (layout is cached; it is the same on every frame). */
const layoutCache = new Map();
function layoutText(ctx, text0, W, H, u) {
  const fam = ($('#mkFontFamily') || {}).value || 'amiri', text = window.bzFit ? window.bzFit(fam, text0) : text0;
  const scale = Number(($('#mkFont') || {}).value || 100) / 100, withT = !!M.tafsirEd, scenic = SCENIC.includes(M.tpl), key = `${text}|${W}x${H}|${scale}|${qfont()}|${withT}|${scenic}|${M.tpl}`;
  if (layoutCache.has(key)) return layoutCache.get(key);
  // inside the arch on the templates that draw one, so the ayahs never cover its sides
  const arch = ['emerald', 'gray', 'mist', 'olive', 'nightblue'].includes(M.tpl), boxW = W * (arch ? (W > H ? .64 : .66) : (W > H ? .72 : .78)), maxH = H * (H > W ? .52 : .5) * (withT ? .66 : 1) * (scenic ? .82 : 1);
  let fs = Math.round((W > H ? 64 : H > W * 1.5 ? 80 : 70) * u * scale * (text.length < 60 ? 1.25 : text.length > 260 ? .8 : 1));
  ctx.direction = 'rtl';
  let lines, lh;
  for (let i = 0; i < 40; i++) { ctx.font = `${fs}px ${qfont()}`; lines = wrapLines(ctx, text, boxW); lh = fs * 2.05; if (lines.length * lh <= maxH || fs < 26 * u) break; fs = Math.round(fs * .93); }
  const out = { fs, lines, lh, boxW };
  if (layoutCache.size > 200) layoutCache.clear();
  layoutCache.set(key, out);
  return out;
}
function drawText(ctx, W, H, f, layer, th, tpl, u) {
  const text = layer.items.map(x => x.text + ayahMark(x.n)).join(' ');
  const { fs, lines, lh, boxW } = layoutText(ctx, text, W, H, u);
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tafsir = tafsirFor(layer.items);
  const scenic = SCENIC.includes(tpl);
  const blockH = lines.length * lh, cy = H * (scenic ? (H > W ? .42 : .4) : .5) + (opt('mkMeta') ? 20 * u : 0) - (tafsir ? H * .06 : 0), y0 = cy - blockH / 2 + lh / 2;

  // Night template: blurred echo of the ayah behind the card (like popular story designs).
  if (tpl === 'night') {
    ctx.save(); ctx.globalAlpha = .18 * (f.static ? 1 : layer.alpha); ctx.filter = `blur(${14 * u}px)`; ctx.font = `${fs * 2.3}px "Amiri Quran", serif`; ctx.fillStyle = '#9fd8d2';
    wrapLines(ctx, text, W * 1.4).slice(0, 4).forEach((l, i) => ctx.fillText(l.join(' '), W / 2, H * .18 + i * fs * 3.4 + (H > W ? 0 : -H * .1))); ctx.restore();
    const pad = 54 * u; ctx.save(); ctx.globalAlpha = f.static ? 1 : layer.alpha; roundRect(ctx, (W - boxW) / 2 - pad, cy - blockH / 2 - pad, boxW + pad * 2, blockH + pad * 2, 40 * u);
    ctx.fillStyle = 'rgba(14,38,50,.72)'; ctx.fill(); ctx.strokeStyle = 'rgba(111,208,199,.28)'; ctx.lineWidth = 2 * u; ctx.stroke(); ctx.restore();
  }

  // Text with entrance animation.
  const enter = f.static ? 1 : layer.enter, anim = f.static ? 'none' : M.anim;
  let alpha = f.static ? 1 : layer.alpha, dy = 0;
  if (!f.static) dy = (layer.drift || 0) * (anim === 'rise' ? 46 : 22) * u;
  if (anim === 'drop') dy = -(1 - enter) * 44 * u;
  // line by line / writing from the right: how far the ayah has been revealed (over up to ~2.4 s of it)
  const seg = layer.seg, local = seg ? f.t - seg.start : 9, reveal = f.static ? 1 : Math.max(0, Math.min(1, local / Math.min(2.4, Math.max(.9, ((seg && seg.dur) || 3) * .45))));
  const lineP = li => { const k = Math.max(0, Math.min(1, reveal * lines.length * 1.15 - li)); return k * k * (3 - 2 * k); };
  const totalWords = lines.reduce((a, l) => a + l.length, 0);
  // Word-by-word: follow the real word timings measured from this reciter's audio (see wordTimes()).
  let shown = totalWords, hl = -1;
  if (anim === 'words') {
    const wt = layer.seg && layer.seg.words;
    // k = words already started. The highlight stays on the word being recited (the last word until the ayah ends);
    // the ayah number after the words is shown with them, never highlighted as if it were recited.
    if (wt && wt.length) { let k = 0; while (k < wt.length && wt[k] <= f.t) k++; shown = k >= wt.length ? totalWords : Math.max(0, k); hl = Math.min(k, wt.length) - 1; }
    else { shown = Math.ceil(Math.min(1, layer.p) * totalWords); hl = shown - 1; }
    const flat = lines.flat(); while (hl > 0 && !/[\u0621-\u063A\u0641-\u064A\u0671]/.test(flat[hl] || '')) hl--;   // not on a pause mark or the number
  }
  ctx.save();
  if (anim === 'blur' && enter < 1) ctx.filter = `blur(${(1 - enter) * 14 * u}px)`;
  if (anim === 'scale' && enter < 1) { const z = .9 + .1 * enter; ctx.translate(W / 2, cy); ctx.scale(z, z); ctx.translate(-W / 2, -cy); }
  if (anim === 'pop' && enter < 1) { const z = 1.12 - .12 * enter; ctx.translate(W / 2, cy); ctx.scale(z, z); ctx.translate(-W / 2, -cy); }
  ctx.font = `${fs}px ${qfont()}`;
  if (th.shadow !== 'rgba(0,0,0,0)') { ctx.shadowColor = th.shadow; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 3 * u; }
  if (anim === 'glow') { ctx.shadowColor = th.accent; ctx.shadowBlur = (16 + 14 * Math.sin(f.t * 2.2) ** 2) * u; }
  let wi = 0;
  lines.forEach((l, li) => {
    const y = y0 + li * lh + dy;
    if (anim === 'words') {
      // Draw word by word from the right edge so revealed words stay in place.
      const full = l.join(' '), wFull = ctx.measureText(full).width; let x = W / 2 + wFull / 2;
      ctx.textAlign = 'right';
      l.forEach(w => {
        const ww = ctx.measureText(w + ' ').width, vis = wi < shown, isLast = wi === hl && /[\u0621-\u063A\u0641-\u064A\u0671]/.test(w);
        ctx.globalAlpha = alpha * (vis ? 1 : .16); ctx.fillStyle = isLast ? th.accent : th.text;
        ctx.fillText(w, x, y); x -= ww; wi++;
      });
      ctx.textAlign = 'center';
    } else if (anim === 'shine') {
      ctx.globalAlpha = alpha; const full = l.join(' '), wFull = ctx.measureText(full).width;
      const sx = W / 2 + wFull / 2 - ((f.t * .35 + li * .12) % 1.4) * (wFull + 300 * u);
      const g = ctx.createLinearGradient(sx - 140 * u, 0, sx + 140 * u, 0); g.addColorStop(0, th.text); g.addColorStop(.5, '#fff6d8'); g.addColorStop(1, th.text);
      ctx.fillStyle = g; ctx.fillText(full, W / 2, y);
    } else if (anim === 'lines') {
      const k = lineP(li); ctx.globalAlpha = alpha * k; ctx.fillStyle = th.text; ctx.fillText(l.join(' '), W / 2, y + (1 - k) * 24 * u);
    } else if (anim === 'wipe') {
      // written from the right, line after line, with a soft edge
      const k = lineP(li), full = l.join(' '), wFull = ctx.measureText(full).width, xr = W / 2 + wFull / 2, edge = 70 * u;
      if (k > 0) {
        ctx.save(); const x0 = xr - (wFull + edge) * k;
        ctx.beginPath(); ctx.rect(x0 + edge, y - lh, W, lh * 1.6); ctx.clip();
        ctx.globalAlpha = alpha; ctx.fillStyle = th.text; ctx.fillText(full, W / 2, y); ctx.restore();
        if (k < 1) { ctx.save(); ctx.beginPath(); ctx.rect(x0, y - lh, edge, lh * 1.6); ctx.clip(); for (let s2 = 0; s2 < 4; s2++) { ctx.save(); ctx.beginPath(); ctx.rect(x0 + edge * s2 / 4, y - lh, edge / 4 + 1, lh * 1.6); ctx.clip(); ctx.globalAlpha = alpha * (s2 + 1) / 5; ctx.fillStyle = th.text; ctx.fillText(full, W / 2, y); ctx.restore(); } ctx.restore(); }
      }
    } else {
      ctx.globalAlpha = alpha; ctx.fillStyle = th.text; ctx.fillText(l.join(' '), W / 2, y);
    }
  });
  ctx.filter = 'none';
  // Optional tafsir / translation under the ayah.
  if (tafsir) {
    const en = /^en\./.test(M.tafsirEd), tfs = Math.round((W > H ? 26 : 30) * u * (en ? .95 : 1));
    ctx.shadowBlur = 0; ctx.globalAlpha = alpha * .92; ctx.fillStyle = th.soft;
    ctx.font = en ? `italic ${tfs}px Georgia, "Times New Roman", serif` : `400 ${tfs}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.direction = en ? 'ltr' : 'rtl';
    let tl = wrapLines(ctx, tafsir, boxW * .96);
    const maxL = H > W ? 6 : 4;
    if (tl.length > maxL) { tl = tl.slice(0, maxL); tl[maxL - 1] = [...tl[maxL - 1], '…']; }
    const ty = y0 + lines.length * lh + 26 * u + dy;
    ctx.strokeStyle = th.accent; ctx.globalAlpha = alpha * .5; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(W / 2 - 50 * u, ty - 14 * u); ctx.lineTo(W / 2 + 50 * u, ty - 14 * u); ctx.stroke();
    ctx.globalAlpha = alpha * .92;
    tl.forEach((l, i) => ctx.fillText(l.join(' '), W / 2, ty + 22 * u + i * tfs * 1.75));
    ctx.direction = 'rtl';
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ animated scenes & extra effects */
const sprites = {};
function cloudSprite(u) {
  const k = Math.round(u * 100); if (sprites['c' + k]) return sprites['c' + k];
  const c = document.createElement('canvas'); c.width = 700 * u; c.height = 300 * u; const x = c.getContext('2d'), R = rnd(11);
  for (let i = 0; i < 26; i++) { const cx = (120 + R() * 460) * u, cy = (120 + R() * 90) * u, r = (50 + R() * 70) * u; const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  return (sprites['c' + k] = c);
}
function animScene(ctx, W, H, tpl, t, u, f) {
  if (tpl === 'sky') {
    const sun = ctx.createRadialGradient(W * .78, H * .16, 0, W * .78, H * .16, 380 * u); sun.addColorStop(0, 'rgba(255,248,220,.95)'); sun.addColorStop(.12, 'rgba(255,240,200,.6)'); sun.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
    const sp = cloudSprite(u), R = rnd(5);
    for (let i = 0; i < 9; i++) { const sc = .6 + R() * .9, sw = sp.width * sc, y = H * (.05 + R() * .75), sp0 = (8 + R() * 18) * u; const x = ((R() * (W + sw) + t * sp0) % (W + sw)) - sw; ctx.globalAlpha = .55 + R() * .4; ctx.drawImage(sp, x, y, sw, sp.height * sc); }
    ctx.globalAlpha = 1;
  } else if (tpl === 'sea') {
    const hz = H * .62, sx = W * .5, sy = hz - 40 * u;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 520 * u); glow.addColorStop(0, 'rgba(255,220,150,.75)'); glow.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, hz);
    ctx.fillStyle = '#ffe7b0'; ctx.beginPath(); ctx.arc(sx, sy, 90 * u, Math.PI, 0); ctx.fill();
    for (let i = 0; i < 70; i++) {
      const k = i / 70, y = hz + Math.pow(k, 1.6) * (H - hz), amp = (2 + k * 10) * u, wl = (0.004 + (1 - k) * .01) / u;
      ctx.strokeStyle = `rgba(255,${190 - k * 80},${140 - k * 60},${.10 + (1 - k) * .22})`; ctx.lineWidth = (1 + k * 3) * u; ctx.beginPath();
      for (let x = 0; x <= W; x += 24 * u) { const yy = y + Math.sin(x * wl + t * (1.2 + k) + i) * amp; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke();
    }
    const R = rnd(3); for (let i = 0; i < 90; i++) { const y = hz + R() * (H - hz) * .7, w = (20 + R() * 80) * u * (1 - (y - hz) / (H - hz) * .3), a = (.15 + .5 * Math.sin(t * 2 + i) ** 2) * (1 - (y - hz) / (H - hz)); ctx.fillStyle = `rgba(255,225,170,${a})`; ctx.fillRect(sx - w / 2 + Math.sin(t + i) * 60 * u * R(), y, w, 3 * u); }
  } else if (tpl === 'stars') {
    const R = rnd(21);
    for (let i = 0; i < 260; i++) { const x = R() * W, y = R() * H * .85, r = (R() * 1.8 + .3) * u, ph = R() * 6.28, sp = .6 + R() * 2.2; ctx.fillStyle = `rgba(255,255,255,${.25 + .75 * Math.abs(Math.sin(t * sp + ph))})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    const cyc = 6, k = (t % cyc) / 1.1; if (k < 1) { const x0 = W * (.15 + .5 * ((Math.floor(t / cyc) * .37) % 1)), y0 = H * .12, x = x0 + k * 420 * u, y = y0 + k * 240 * u; const g = ctx.createLinearGradient(x - 160 * u, y - 92 * u, x, y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${.9 * (1 - k)})`); ctx.strokeStyle = g; ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.moveTo(x - 160 * u, y - 92 * u); ctx.lineTo(x, y); ctx.stroke(); }
  } else if (tpl === 'video') {
    // A playlist of backgrounds (uploaded videos and/or drawn scenes) that cross-fade into each other.
    const items = M.sel.filter(Boolean), n = items.length;
    if (!n) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.font = `600 ${Math.round(34 * u)}px "IBM Plex Sans Arabic", sans-serif`; ctx.textAlign = 'center'; ctx.direction = 'rtl'; ctx.fillText('اختر خلفيات الفيديو', W / 2, H * .82); }
    else {
      const X = Math.max(.3, Number(($('#mkTransLen') || {}).value || 1.4)), mode = ($('#mkVidMode') || {}).value || 'time';
      let idx = 0, prevIdx = -1, k = 1;
      if (!f || f.static || mode === 'none' || n === 1) idx = 0;
      else if (mode === 'ayah') { const si = f.segIndex || 0; idx = si % n; if (si > 0) { prevIdx = (si - 1) % n; k = Math.min(1, (t - (f.segStart || 0) + X / 2) / X); } }
      else { const N = Math.max(2, Number(($('#mkEvery') || {}).value || 8)), slot = Math.floor(t / N); idx = slot % n; if (slot > 0) { prevIdx = (slot - 1) % n; k = Math.min(1, (t - slot * N) / X); } }
      if (prevIdx >= 0 && prevIdx !== idx && k < 1) transition(ctx, W, H, items[prevIdx], items[idx], Math.max(0, k), t, u, ($('#mkTrans') || {}).value || 'fade');
      else drawBgItem(ctx, W, H, items[idx], t, u, 1);
    }
    const ov = ctx.createLinearGradient(0, 0, 0, H); ov.addColorStop(0, 'rgba(0,0,0,.5)'); ov.addColorStop(.5, 'rgba(0,0,0,.32)'); ov.addColorStop(1, 'rgba(0,0,0,.65)'); ctx.fillStyle = ov; ctx.fillRect(0, 0, W, H);
  }
}
/** Transition between two backgrounds; k goes 0 → 1. */
function transition(ctx, W, H, from, to, k, t, u, type) {
  const e = k * k * (3 - 2 * k);
  if (type === 'black' || type === 'white') {
    const c = type === 'black' ? '0,0,0' : '255,255,255';
    if (k < .5) { drawBgItem(ctx, W, H, from, t, u, 1); ctx.fillStyle = `rgba(${c},${Math.min(1, k * 2)})`; }
    else { drawBgItem(ctx, W, H, to, t, u, 1); ctx.fillStyle = `rgba(${c},${Math.min(1, (1 - k) * 2)})`; }
    ctx.fillRect(0, 0, W, H);
  } else if (type === 'slide') {
    ctx.save(); ctx.translate(W * e, 0); drawBgItem(ctx, W, H, from, t, u, 1); ctx.restore();
    ctx.save(); ctx.translate(-W * (1 - e), 0); drawBgItem(ctx, W, H, to, t, u, 1); ctx.restore();
  } else if (type === 'zoom') {
    ctx.save(); const z1 = 1 + .35 * e; ctx.translate(W / 2, H / 2); ctx.scale(z1, z1); ctx.translate(-W / 2, -H / 2); drawBgItem(ctx, W, H, from, t, u, 1); ctx.restore();
    ctx.save(); const z2 = 1.25 - .25 * e; ctx.translate(W / 2, H / 2); ctx.scale(z2, z2); ctx.translate(-W / 2, -H / 2); drawBgItem(ctx, W, H, to, t, u, e); ctx.restore();
  } else if (type === 'blur') {
    ctx.save(); ctx.filter = `blur(${e * 30 * u}px)`; drawBgItem(ctx, W, H, from, t, u, 1); ctx.restore();
    ctx.save(); ctx.filter = `blur(${(1 - e) * 30 * u}px)`; drawBgItem(ctx, W, H, to, t, u, e); ctx.restore();
  } else if (type === 'circle') {
    drawBgItem(ctx, W, H, from, t, u, 1);
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e, 0, 7); ctx.clip(); drawBgItem(ctx, W, H, to, t, u, 1); ctx.restore();
  } else if (type === 'wipe') {
    drawBgItem(ctx, W, H, from, t, u, 1);
    ctx.save(); ctx.beginPath(); ctx.rect(W * (1 - e), 0, W * e + 1, H); ctx.clip(); drawBgItem(ctx, W, H, to, t, u, 1); ctx.restore();
    ctx.fillStyle = `rgba(255,236,190,${.5 * Math.sin(Math.PI * e)})`; ctx.fillRect(W * (1 - e) - 3 * u, 0, 6 * u, H);
  } else { drawBgItem(ctx, W, H, from, t, u, 1); drawBgItem(ctx, W, H, to, t, u, e); }
}
function drawBgItem(ctx, W, H, item, t, u, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  if (item.startsWith('scene:')) { const sc = item.slice(6); ctx.drawImage(background(sc, W, H), 0, 0); animScene(ctx, W, H, sc, t, u); }
  else {
    const v = M.vel.get(item);
    if (v && v.readyState >= 2 && v.videoWidth) { const s = Math.max(W / v.videoWidth, H / v.videoHeight), vw = v.videoWidth * s, vh = v.videoHeight * s; ctx.drawImage(v, (W - vw) / 2, (H - vh) / 2, vw, vh); }
    else { ctx.fillStyle = '#0b0f10'; ctx.fillRect(0, 0, W, H); }
  }
  ctx.restore();
}
function effects(ctx, W, H, t, u, tpl) {
  if (opt('mkRays')) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(W * .5, -H * .08);
    for (let i = 0; i < 7; i++) { const a = -.55 + i * .18 + Math.sin(t * .25 + i) * .05; ctx.save(); ctx.rotate(a); const g = ctx.createLinearGradient(0, 0, 0, H * 1.1); g.addColorStop(0, `rgba(255,236,190,${.10 + .06 * Math.sin(t * .8 + i * 1.7)})`); g.addColorStop(1, 'rgba(255,236,190,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-18 * u, 0); ctx.lineTo(18 * u, 0); ctx.lineTo(120 * u, H * 1.1); ctx.lineTo(-120 * u, H * 1.1); ctx.fill(); ctx.restore(); }
    ctx.restore();
  }
  if (opt('mkBokeh')) {
    const R = rnd(77); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) { const r = (30 + R() * 90) * u, x = (R() * W + Math.sin(t * .2 + i) * 60 * u), y = ((R() * H - t * (6 + R() * 14) * u) % (H + 2 * r) + H + 2 * r) % (H + 2 * r) - r; const g = ctx.createRadialGradient(x, y, 0, x, y, r); const c = tpl === 'night' || tpl === 'stars' ? '170,220,255' : '255,214,150'; g.addColorStop(0, `rgba(${c},.14)`); g.addColorStop(.7, `rgba(${c},.07)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  if (opt('mkRain')) {
    const R = rnd(9); ctx.save(); ctx.strokeStyle = 'rgba(210,225,255,.28)'; ctx.lineWidth = 1.6 * u; ctx.beginPath();
    for (let i = 0; i < 180; i++) { const sp = (900 + R() * 600) * u, x = R() * W * 1.2 - W * .1, y = ((R() * H + t * sp) % (H + 60 * u)) - 30 * u, len = (22 + R() * 26) * u; ctx.moveTo(x, y); ctx.lineTo(x - len * .18, y + len); }
    ctx.stroke(); ctx.restore();
  }
  if (opt('mkVignette')) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

function drawFrame(ctx, W, H, f) {
  const tpl = M.tpl, th = theme(tpl), u = Math.min(W, H) / 1080, bg = background(tpl, W, H);
  ctx.save();
  if (opt('mkZoom') && !f.static) { const z = 1 + .07 * f.total; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); }
  ctx.drawImage(bg, 0, 0);
  if (ANIMATED.includes(tpl)) animScene(ctx, W, H, tpl, f.static ? 3 : f.t, u, f);
  ctx.restore();
  effects(ctx, W, H, f.static ? 3 : f.t, u, tpl);
  if (opt('mkParticles')) {
    if (!M.particles.length || M.particles.W !== W) { initParticles(W, H); M.particles.W = W; }
    M.particles.forEach(pt => {
      const y = ((pt.y - f.t * 22 * pt.s * u) % H + H) % H, x = pt.x + Math.sin(f.t * .6 + pt.p) * 14 * u;
      const a = .25 + .35 * Math.sin(f.t * 1.4 + pt.p) ** 2;
      ctx.fillStyle = tpl === 'parchment' ? `rgba(138,106,46,${a * .6})` : tpl === 'mist' ? `rgba(90,98,110,${a * .55})` : tpl === 'babyblue' ? `rgba(255,255,255,${a})` : tpl === 'night' ? `rgba(180,240,235,${a})` : tpl === 'nightblue' ? `rgba(190,225,250,${a})` : tpl === 'gray' ? `rgba(225,228,234,${a * .8})` : `rgba(240,210,150,${a})`;
      ctx.beginPath(); ctx.arc(x, y, pt.r, 0, 7); ctx.fill();
    });
  }
  const layers = f.layers || [{ items: f.items, p: f.p, alpha: Math.min(f.enter, f.exit), enter: f.enter }];
  layers.forEach(layer => { if (layer.alpha > .003 || f.static) drawText(ctx, W, H, f, layer, th, tpl, u); });

  // Meta: surah & ayah, reciter, watermark.
  ctx.save(); ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.globalAlpha = f.static ? 1 : Math.min(1, f.t / .8);
  const top = H * (H > W ? .2 : .13);
  const metaItems = f.layers ? f.layers[f.layers.length - 1].items : f.items;
  if (opt('mkMeta') && metaItems.length) {
    const a = metaItems[0].n, b = metaItems[metaItems.length - 1].n;
    ctx.font = `700 ${Math.round(44 * u)}px "Amiri", serif`; ctx.fillStyle = th.accent;
    ctx.fillText(`سورة ${SURAHS[M.surah - 1]}`, W / 2, top);
    ctx.font = `500 ${Math.round(28 * u)}px "IBM Plex Sans Arabic", sans-serif`; ctx.fillStyle = th.soft;
    if (f.layers && !f.static) {
      const base = ctx.globalAlpha;
      f.layers.forEach(L => { ctx.globalAlpha = base * L.alpha; ctx.fillText(`الآية ${AR(L.items[0].n)}`, W / 2, top + 54 * u); });
      ctx.globalAlpha = base;
    } else ctx.fillText(f.static && a !== b ? `الآيات ${AR(a)}–${AR(b)}` : `الآية ${AR(a)}`, W / 2, top + 54 * u);
    ctx.strokeStyle = th.accent; ctx.globalAlpha *= .6; ctx.lineWidth = 1.5 * u; ctx.beginPath(); ctx.moveTo(W / 2 - 70 * u, top + 92 * u); ctx.lineTo(W / 2 + 70 * u, top + 92 * u); ctx.stroke();
    ctx.globalAlpha = f.static ? 1 : Math.min(1, f.t / .8);
  }
  const bottom = SCENIC.includes(tpl) ? H - (H > W ? 560 : 470) * u : ['ramadan', 'eid'].includes(tpl) ? H - (H > W ? 190 : 120) * u - (tpl === 'eid' ? 130 * u : 40 * u) : H - (H > W ? 190 : 120) * u;
  const rSel = $('#mkReciter');
  if (opt('mkRName') && rSel && rSel.value) {
    const rn = rSel.selectedOptions[0].textContent.trim(), own = (($('#mkRText') || {}).value || '').trim();
    const sz = Math.round(30 * u * (Number(($('#mkRSize') || {}).value) || 100) / 100);
    ctx.font = `${nameFont(sz)}`; ctx.fillStyle = th.soft;
    ctx.fillText(own || (/^(الشيخ|الإمام|القارئ)\s/.test(rn) ? `بصوت ${rn}` : `بصوت الشيخ ${rn}`), W / 2, bottom);
  }
  if (opt('mkMark')) {
    // the site's name under the design: own wording («تطبيق بدر التلاوات»…), font and size, or the dashboard's text
    const wm = (($('#mkMText') || {}).value || '').trim() || (site().maker || {}).watermark || site().title || '';
    const ms = Number(($('#mkMSize') || {}).value) || 100;
    ctx.font = fontOf('#mkMFont', Math.round(24 * u * ms / 100), '400'); ctx.fillStyle = th.soft; ctx.globalAlpha *= .8; ctx.fillText(wm, W / 2, bottom + 52 * u * Math.max(1, (Number(($('#mkRSize') || {}).value) || 100) / 100 * .9));
  }
  ctx.restore();
  if (opt('mkBar') && !f.static) {
    const bw = W * .5, bx = (W - bw) / 2, by = H - (H > W ? 96 : 60) * u;
    ctx.fillStyle = LIGHT.includes(tpl) ? 'rgba(30,40,55,.16)' : 'rgba(255,255,255,.18)'; roundRect(ctx, bx, by, bw, 6 * u, 3 * u); ctx.fill();
    ctx.fillStyle = th.accent; roundRect(ctx, bx + bw * (1 - f.total), by, bw * f.total, 6 * u, 3 * u); ctx.fill();
  }
}

/* ------------------------------------------------------------------ tafsir under the ayah */
M.tafsirEd = ''; M.tafsirData = {};
function tafsirFor(items) {
  if (!M.tafsirEd) return '';
  const d = M.tafsirData[`${M.surah}:${M.tafsirEd}`]; if (!d) return '';
  return items.map(x => (d.ayahs.find(y => Number(y.ayah) === Number(x.n)) || {}).text || '').filter(Boolean).join(' • ');
}
async function loadTafsir() {
  if (!M.tafsirEd) return;
  const k = `${M.surah}:${M.tafsirEd}`; if (M.tafsirData[k]) return;
  const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'quran_edition'); u.searchParams.set('kind', 'surah'); u.searchParams.set('n', M.surah); u.searchParams.set('edition', M.tafsirEd);
  try { const j = await (await fetch(u)).json(); if (j.ok) { M.tafsirData[k] = j.data; return; } } catch {}
  try { const r = await (await fetch(`https://api.alquran.cloud/v1/surah/${M.surah}/${M.tafsirEd}`)).json(); if (r.code === 200) { M.tafsirData[k] = { ayahs: r.data.ayahs.map(a => ({ ayah: a.numberInSurah, text: a.text })) }; return; } } catch {}
  toast('تعذّر تحميل التفسير الآن');
}
/* ------------------------------------------------------------------ fonts */
/** The reciter's name: the chosen font (the site's Arabic fonts or one uploaded in the dashboard). */
const NAME_FONTS = { plex: ['600', '"IBM Plex Sans Arabic", sans-serif'], amiri: ['700', '"Amiri", serif'], ruqaa: ['700', '"Aref Ruqaa", "Amiri", serif'], kufi: ['600', '"Reem Kufi", "IBM Plex Sans Arabic", sans-serif'], tajawal: ['700', '"Tajawal", "IBM Plex Sans Arabic", sans-serif'], lateef: ['400', '"Lateef", "Amiri", serif'] };
function fontOf(sel, px, w0 = '') { const v = ($(sel) || {}).value || 'plex', f = NAME_FONTS[v]; return f ? `${v === 'plex' && w0 ? w0 : f[0]} ${px * (v === 'lateef' ? 1.25 : 1)}px ${f[1]}` : `400 ${px}px "${v}", "IBM Plex Sans Arabic", sans-serif`; }
function nameFont(px) { return fontOf('#mkRFont', px); }
async function ensureNameFont(sel = '#mkRFont') {
  const v = ($(sel) || {}).value || 'plex';
  if (!NAME_FONTS[v] && !fontReady['n:' + v]) { const f = ((site().maker || {}).fonts || []).find(x => x.family === v); if (f) { try { const ff = new FontFace(v, `url("${f.url}")`); await ff.load(); document.fonts.add(ff); } catch { toast('تعذّر تحميل الخط المخصص'); } } fontReady['n:' + v] = true; }
  await document.fonts.load(fontOf(sel, 40), 'بصوت الشيخ ٠١٢ بدر').catch(() => {});
}
const fontReady = {};
async function ensureFont() {
  const v = ($('#mkFontFamily') || {}).value || 'amiri';
  if (fontReady[v]) return;
  if (v === 'scheherazade' || v === 'naskh') {
    if (!document.querySelector('link[data-mkfonts]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.mkfonts = '1'; l.href = 'https://fonts.googleapis.com/css2?family=Scheherazade+New:wght@400;700&family=Noto+Naskh+Arabic:wght@500&display=swap'; document.head.appendChild(l); await new Promise(r => { l.onload = r; l.onerror = r; }); }
    await document.fonts.load(`60px ${qfont()}`, AR_SAMPLE).catch(() => {});
  } else if (v !== 'amiri') {
    const f = ((site().maker || {}).fonts || []).find(x => x.family === v);
    if (f) { try { const ff = new FontFace(v, `url("${f.url}")`); await ff.load(); document.fonts.add(ff); } catch { toast('تعذّر تحميل الخط المخصص'); } if (window.bzReadCmap) await window.bzReadCmap(v, f.url); }
  }
  fontReady[v] = true; layoutCache.clear();
}

/* ------------------------------------------------------------------ preview & thumbnails */
function fitCanvas() {
  const c = $('#mkCanvas'), box = $('#mkBox'); if (!c || !box) return;
  const cs = getComputedStyle(box), bw = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bh = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const s = Math.min(bw / c.width, bh / c.height);
  c.style.width = Math.floor(c.width * s) + 'px'; c.style.height = Math.floor(c.height * s) + 'px';
}
window.addEventListener('resize', fitCanvas);
function canvasSize() { const [w, h] = SIZES[M.size]; const c = $('#mkCanvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } fitCanvas(); return [w, h]; }
function drawStatic() {
  if (M.playing || M.recording) return;
  const [W, H] = canvasSize(), ctx = $('#mkCanvas').getContext('2d');
  ctx.clearRect(0, 0, W, H);
  if (!M.ayahs.length) { ctx.fillStyle = '#13241f'; ctx.fillRect(0, 0, W, H); return; }
  drawFrame(ctx, W, H, { items: M.ayahs, t: 2, p: 1, enter: 1, exit: 1, total: 0, static: true });
  // the Arabic part of the Quran font may still be loading: draw again once it is in (otherwise marks like ۭ ۜ break)
  const qf = `60px ${qfont()}`;
  if (document.fonts && !document.fonts.check(qf, AR_SAMPLE) && !drawStatic.wait) { drawStatic.wait = true; document.fonts.load(qf, AR_SAMPLE).catch(() => {}).then(() => { drawStatic.wait = false; layoutCache.clear(); drawStatic(); }); }
}
function drawThumbs() {
  const box = $('#mkTemplates');
  box.innerHTML = TEMPLATES.map(t => `<button class="mk-tpl" role="radio" data-tpl="${t.id}" aria-checked="${t.id === M.tpl}"><canvas width="270" height="390"></canvas><span>${t.name}</span></button>`).join('');
  const saved = M.tpl, savedAyahs = M.ayahs;
  $$('.mk-tpl').forEach(b => {
    M.tpl = b.dataset.tpl;
    const c = b.querySelector('canvas'), ctx = c.getContext('2d');
    const off = document.createElement('canvas'); off.width = 1080; off.height = 1560; const octx = off.getContext('2d');
    drawFrame(octx, 1080, 1560, { items: [{ n: 35, text: 'ٱللَّهُ نُورُ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ' }], t: 2, p: 1, enter: 1, exit: 1, total: 0, static: true, thumb: true });
    ctx.drawImage(off, 0, 0, 270, 390);
  });
  M.tpl = saved; M.ayahs = savedAyahs;
  box.onclick = e => {
    const b = e.target.closest('[data-tpl]'); if (!b) return;
    M.tpl = b.dataset.tpl; $$('.mk-tpl').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    $('#mkBgWrap').hidden = M.tpl !== 'photo';
    if (M.tpl === 'photo' && !M.bg) useDefaultPhoto();
    showVideoPicker();
    drawStatic();
  };
}
/* ------------------------------------------------------------------ video backgrounds (library from the dashboard + visitor's own file) */
const VCATS = [['all', 'الكل'], ['haram', 'الحرم المكي'], ['nabawi', 'المسجد النبوي'], ['nature', 'مناظر طبيعية'], ['scene', 'مشاهد مرسومة'], ['mine', 'من جهازي']];
const SCENE_ITEMS = [['scene:sky', 'سماء وغيوم'], ['scene:sea', 'بحر عند الغروب'], ['scene:stars', 'ليل ونجوم']];
M.sel = []; M.vel = new Map(); M.mine = []; M.vcat = 'all';
function libItems() {
  const vids = ((site().maker || {}).videos || []).filter(v => v && v.url).map(v => ({ id: v.url, name: v.name || 'فيديو', cat: v.cat || 'nature', url: v.url }));
  return [...vids, ...M.mine, ...SCENE_ITEMS.map(([id, name]) => ({ id, name, cat: 'scene' }))];
}
function showVideoPicker() {
  const wrap = $('#mkVidWrap'); if (!wrap) return;
  wrap.hidden = M.tpl !== 'video'; if (wrap.hidden) return;
  const all = libItems(), cats = VCATS.filter(([k]) => k === 'all' || all.some(x => x.cat === k));
  const list = all.filter(x => M.vcat === 'all' || x.cat === M.vcat);
  $('#mkVCats').innerHTML = cats.map(([k, l]) => `<button type="button" data-c="${k}" aria-pressed="${M.vcat === k}">${l}</button>`).join('');
  $('#mkVList').innerHTML = list.map(x => { const on = M.sel.indexOf(x.id); return `<button type="button" data-v="${x.id}" aria-pressed="${on >= 0}">${x.url ? `<video src="${x.url}#t=1" muted playsinline preload="metadata"></video>` : `<canvas width="90" height="140" data-scene="${x.id.slice(6)}"></canvas>`}${on >= 0 ? `<i class="mk-vnum">${on + 1}</i>` : ''}<span>${x.name}</span></button>`; }).join('');
  $$('#mkVList canvas[data-scene]').forEach(c => { const off = document.createElement('canvas'); off.width = 540; off.height = 840; const o = off.getContext('2d'); o.drawImage(background(c.dataset.scene, 540, 840), 0, 0); animScene(o, 540, 840, c.dataset.scene, 3, .5); c.getContext('2d').drawImage(off, 0, 0, 90, 140); });
  $('#mkVCats').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { M.vcat = b.dataset.c; showVideoPicker(); } };
  $('#mkVList').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; toggleBg(b.dataset.v); showVideoPicker(); drawStatic(); };
  $('#mkVHint').textContent = M.sel.length > 1 ? `${M.sel.length} خلفيات — تتبدّل بتلاشٍ ناعم بالترتيب المرقّم` : 'اختر خلفية أو أكثر — مع أكثر من خلفية تتبدّل بتلاشٍ ناعم';
  if (!M.sel.length && all.length) { toggleBg(all[0].id); showVideoPicker(); }
}
function toggleBg(id) {
  const k = M.sel.indexOf(id);
  if (k >= 0) { M.sel.splice(k, 1); return; }
  M.sel.push(id);
  if (!id.startsWith('scene:') && !M.vel.has(id)) {
    const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    if (!/^blob:/.test(id)) v.crossOrigin = 'anonymous';
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch {} };
    v.onseeked = () => { if (!M.playing && !M.recording) drawStatic(); };
    v.onerror = () => toast('تعذّر تشغيل أحد الفيديوهات — جرّب ملف MP4');
    v.src = id; M.vel.set(id, v);
  }
}
function setVideo(url) { M.mine.push({ id: url, url, name: 'فيديو من جهازي', cat: 'mine' }); M.vcat = 'mine'; toggleBg(url); showVideoPicker(); }
function useDefaultPhoto() {
  const src = CFG.banner || '';
  if (!src) return;
  const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { M.bg = img; M.statics = {}; drawStatic(); }; img.src = src;
}

/* ------------------------------------------------------------------ ambient sounds (rain, wind, sea…) mixed into the video */
function noiseBuf(ac, kind) {
  const len = ac.sampleRate * 4, b = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .11; }
      else d[i] = w * .5;
    }
  }
  return b;
}
function startAmbient(ac, dest, at, to = ac.destination) {
  const kind = ($('#mkAmb') || {}).value || '';
  if (!kind) return null;
  const vol = Number(($('#mkAmbVol') || {}).value || 35) / 100;
  const out = ac.createGain(); out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(vol, at + 2.5);
  out.connect(to); if (dest) out.connect(dest);
  const nodes = [];
  const src = type => { const s = ac.createBufferSource(); s.buffer = noiseBuf(ac, type); s.loop = true; s.start(at); nodes.push(s); return s; };
  const lfo = (freq, depth, target) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start(at); nodes.push(o); };
  if (kind === 'rain') {
    const s = src('pink'), hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    s.connect(hp); hp.connect(lp); lp.connect(out);
    const d = src('white'), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = .8; const dg = ac.createGain(); dg.gain.value = .25; d.connect(bp); bp.connect(dg); dg.connect(out); lfo(7, .12, dg.gain);
  } else if (kind === 'wind') {
    const s = src('brown'), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 450; lp.Q.value = 3; const g = ac.createGain(); g.gain.value = .9;
    s.connect(lp); lp.connect(g); g.connect(out); lfo(.08, 260, lp.frequency); lfo(.13, .35, g.gain);
  } else if (kind === 'waves') {
    const s = src('brown'), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; const g = ac.createGain(); g.gain.value = .6;
    s.connect(lp); lp.connect(g); g.connect(out); lfo(.1, .55, g.gain); lfo(.1, 300, lp.frequency);
  } else if (kind === 'stream') {
    const s = src('white'), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = .6; const g = ac.createGain(); g.gain.value = .5;
    s.connect(bp); bp.connect(g); g.connect(out); lfo(3.3, 600, bp.frequency); lfo(.4, .15, g.gain);
  } else if (kind === 'night') {
    const s = src('brown'), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const g = ac.createGain(); g.gain.value = .35; s.connect(lp); lp.connect(g); g.connect(out);
    const o = ac.createOscillator(); o.frequency.value = 4400; const og = ac.createGain(); og.gain.value = 0; o.connect(og); og.connect(out); o.start(at); nodes.push(o);
    const chirp = ac.createOscillator(); chirp.type = 'square'; chirp.frequency.value = 18; const cg = ac.createGain(); cg.gain.value = .02; chirp.connect(cg); cg.connect(og.gain); chirp.start(at); nodes.push(chirp);
    lfo(.25, .02, og.gain);
  }
  return { stop() { const n = ac.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0, n + .4); setTimeout(() => nodes.forEach(x => { try { x.stop(); } catch {} }), 500); } };
}

/* ------------------------------------------------------------------ audio */
let actx = null;
function audioCtx() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
const bufCache = new Map();
async function fetchAyahBuffer(folders, s, a) {
  const key = String(s).padStart(3, '0') + String(a).padStart(3, '0');
  const ck = folders.join('|') + key;
  if (bufCache.has(ck)) return bufCache.get(ck);
  const buf = await fetchAyahBufferRaw(folders, key);
  if (bufCache.size > 60) bufCache.clear();
  bufCache.set(ck, buf);
  return buf;
}
async function fetchAyahBufferRaw(folders, key, to = 0) {
  for (const f of folders) {
    if (f.startsWith('sr:')) {
      const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'ayah_audio'); u.searchParams.set('r', f); u.searchParams.set('k', key); if (to) u.searchParams.set('to', to);
      const r = await fetch(u); if (!r.ok) continue; return await audioCtx().decodeAudioData(await r.arrayBuffer());
    }
    const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'ayah_audio'); u.searchParams.set('r', f); u.searchParams.set('k', key);
    for (const url of [u.href, `https://everyayah.com/data/${f}/${key}.mp3`]) {
      try { const r = await fetch(url); if (!r.ok) continue; const buf = await r.arrayBuffer(); return await audioCtx().decodeAudioData(buf); } catch { }
    }
  }
  throw new Error('audio');
}
/** Build the timeline: per-ayah start/duration (+ decoded audio when a reciter is chosen). */
async function buildTimeline(status) {
  const folders = ($('#mkReciter').value || '').split('|').filter(Boolean);
  const lead = .6, gap = .12, tail = 1.6;
  // Whole-surah reciter: one continuous cut from the original recording, ayahs followed by their timings.
  // A recitation uploaded to the site (analysed in the dashboard): one continuous cut + measured word times.
  if (folders.length && folders[0].startsWith('tkr:')) {
    const first = M.ayahs[0].n, last = M.ayahs[M.ayahs.length - 1].n, rid = folders[0].slice(4);
    const hit = ownTracks(rid).find(x => x.s === M.surah && first >= x.from && last <= x.to);
    if (!hit) { toast(`${rName(rid)} متاح في: ${ownSummary(rid)} — اختر آيات من هذه المواضع`, 7000); throw new Error('times'); }
    folders[0] = 'tk:' + hit.id;
  }
  if (folders.length && folders[0].startsWith('tk:')) {
    const id = folders[0].slice(3), first = M.ayahs[0].n, last = M.ayahs[M.ayahs.length - 1].n;
    status(`جارٍ تحميل التلاوة من الآية ${AR(first)} إلى ${AR(last)}…`);
    const q = (d, extra = {}) => { const u = new URL(CFG.ajax, location.href); Object.entries({ action: 'bz', do: d, id, ...extra }).forEach(([k, v]) => u.searchParams.set(k, v)); return u; };
    const times = await (await fetch(q('track_times'))).json();
    if (!times.ok || times.surah !== M.surah || !times.ayahs.some(a => a[0] === first) || !times.ayahs.some(a => a[0] === last)) { toast('هذه التلاوة لا تحتوي على الآيات المختارة — اختر آيات من نطاقها', 6000); throw new Error('times'); }
    const res = await fetch(q('track_clip', { from: first, to: last })); if (!res.ok) throw new Error('audio');
    let t0, buf;
    if ((res.headers.get('content-type') || '').includes('json')) {
      // Not an MP3 (m4a…): decode the whole recording once and cut the ayahs out of it here.
      const j = await res.json(); if (!j.url) throw new Error('audio');
      status('جارٍ تحميل التلاوة كاملة (ملف ليس MP3)…');
      const full = await audioCtx().decodeAudioData(await (await fetch(j.url)).arrayBuffer());
      const sr = full.sampleRate, i0 = Math.max(0, Math.round((j.start - 300) / 1000 * sr)), i1 = Math.min(full.length, Math.round((j.end + 300) / 1000 * sr));
      buf = audioCtx().createBuffer(full.numberOfChannels, Math.max(1, i1 - i0), sr);
      for (let c = 0; c < full.numberOfChannels; c++) buf.copyToChannel(full.getChannelData(c).subarray(i0, i1), c);
      t0 = i0 / sr * 1000;
    } else {
      t0 = Number(res.headers.get('X-BZ-Start') || 0);
      try { buf = await audioCtx().decodeAudioData(await res.arrayBuffer()); }
      catch {
        // the server took the file for an MP3 but the cut piece does not decode: cut it here from the whole file
        const tr = ((window.BZApp && window.BZApp.S.data && window.BZApp.S.data.recitations) || []).find(x => String(x.id) === String(id).replace(/__s\d{1,3}$/, "")) || {};
        if (!tr.audio) throw new Error('audio');
        status('جارٍ تحميل التلاوة كاملة…');
        const full = await audioCtx().decodeAudioData(await (await fetch(tr.audio)).arrayBuffer());
        const st = times.ayahs.find(a => a[0] === first)[1], en = times.ayahs.find(a => a[0] === last)[2];
        const sr = full.sampleRate, i0 = Math.max(0, Math.round((st - 300) / 1000 * sr)), i1 = Math.min(full.length, Math.round((en + 300) / 1000 * sr));
        buf = audioCtx().createBuffer(full.numberOfChannels, Math.max(1, i1 - i0), sr);
        for (let c = 0; c < full.numberOfChannels; c++) buf.copyToChannel(full.getChannelData(c).subarray(i0, i1), c);
        t0 = i0 / sr * 1000;
      }
    }
    const at = n => times.ayahs.find(a => a[0] === n), wi = n => times.ayahs.findIndex(a => a[0] === n);
    const segs = M.ayahs.map((a, i) => {
      const A = at(a.n), st = (A[1] - t0) / 1000, en = i + 1 < M.ayahs.length ? (at(M.ayahs[i + 1].n)[1] - t0) / 1000 : Math.min(buf.duration, (A[2] - t0) / 1000);
      return { a, start: lead + Math.max(0, st), dur: Math.max(.5, en - Math.max(0, st)), buf: i === 0 ? buf : null, bufAt: lead };
    });
    segs.forEach(sg => { const wt = times.words && times.words[wi(sg.a.n)]; if (wt && wt.length) aiWordTimes(sg, wt, x => lead + (x - t0) / 1000); else wordTimes(sg, buf, sg.start - lead, sg.dur, sg.start); });
    return { segs, total: lead + buf.duration + .8 };
  }
  if (folders.length && folders[0].startsWith('sr:')) {
    const first = M.ayahs[0].n, last = M.ayahs[M.ayahs.length - 1].n;
    status(M.ayahs.length > 1 ? `جارٍ تحميل التلاوة من الآية ${AR(first)} إلى ${AR(last)}…` : `جارٍ تحميل صوت الآية ${AR(first)}…`);
    const slow = setTimeout(() => status('جارٍ تجهيز تلاوة السورة لأول مرة… لحظات'), 4000);
    try {
      const tu = new URL(CFG.ajax, location.href); tu.searchParams.set('action', 'bz'); tu.searchParams.set('do', 'ayah_times'); tu.searchParams.set('r', folders[0]); tu.searchParams.set('s', M.surah);
      const times = await (await fetch(tu)).json(); if (!times.ok) { if (times.error === 'not_ready') toast(`سورة ${SURAHS[M.surah - 1]} لم تُجهَّز بعد بصوت ${$('#mkReciter').selectedOptions[0].textContent} — اختر قارئًا آخر أو سورة أخرى`, 6000); throw new Error('times'); }
      const key = String(M.surah).padStart(3, '0') + String(first).padStart(3, '0');
      const ck = folders[0] + key + '-' + last;
      let buf = bufCache.get(ck);
      if (!buf) { buf = await fetchAyahBufferRaw(folders, key, last > first ? last : 0); bufCache.set(ck, buf); }
      const per = times.per, t0 = Math.floor(times.ayahs[first - 1][0] / per) * per; // where the cut audio begins (ms)
      const segs = M.ayahs.map((a, i) => {
        const st = (times.ayahs[a.n - 1][0] - t0) / 1000, en = i + 1 < M.ayahs.length ? (times.ayahs[M.ayahs[i + 1].n - 1][0] - t0) / 1000 : Math.min(buf.duration, (times.ayahs[a.n - 1][1] - t0) / 1000);
        return { a, start: lead + Math.max(0, st), dur: Math.max(.5, en - Math.max(0, st)), buf: i === 0 ? buf : null, bufAt: lead };
      });
      segs.forEach(sg => {
        const wt = times.words && times.words[sg.a.n - 1];
        if (wt && wt.length) aiWordTimes(sg, wt, t => lead + (t - t0) / 1000);   // measured by the speech model in the dashboard
        else wordTimes(sg, buf, sg.start - lead, sg.dur, sg.start);
      });
      return { segs, total: lead + buf.duration + .8 };
    } finally { clearTimeout(slow); }
  }
  const segs = []; let t = lead;
  for (let i = 0; i < M.ayahs.length; i++) {
    const a = M.ayahs[i];
    let buf = null, d;
    if (folders.length) {
      status(`جارٍ تحميل صوت الآية ${AR(a.n)} (${AR(i + 1)} من ${AR(M.ayahs.length)})…`);
      buf = await fetchAyahBuffer(folders, M.surah, a.n);
      d = buf.duration;
    } else d = Math.max(4, a.text.split(/\s+/).length * .62);
    segs.push({ a, start: t, dur: d, buf });
    t += d + gap;
  }
  segs.forEach(sg => { if (sg.buf) wordTimes(sg, sg.buf, 0, sg.buf.duration, sg.start); });
  return { segs, total: t - gap + tail };
}
/** Word starts from the AI timing: map each displayed word to the measured words by its position in the ayah's letters. */
function aiWordTimes(seg, wt, toTimeline) {
  const toks = String(seg.a.text || '').split(/\s+/).filter(Boolean);
  const nLet = t => (t.match(/[\u0621-\u063A\u0641-\u064A\u0671]/g) || []).length;
  const total = toks.reduce((s, t) => s + nLet(t), 0) || 1;
  let acc = 0, prevT = null;
  seg.words = toks.map(t => {
    const f = acc / total * 1000; acc += nLet(t);
    if (!nLet(t) && prevT != null) return prevT;           // pause marks (ۚ ۖ …) share the previous word's time
    let k = 0; while (k + 1 < wt.length && wt[k + 1][0] <= f + 8) k++;
    let ms = wt[k][1];
    if (k + 1 < wt.length && f > wt[k][0]) { const [f0, m0] = wt[k], [f1, m1] = wt[k + 1]; ms = m0 + (m1 - m0) * Math.min(1, (f - f0) / Math.max(1, f1 - f0)); }
    prevT = toTimeline(ms) - .06;                           // light up a hair before the word is heard
    return prevT;
  });
}
/**
 * When does each word start? Measured from the reciter's own audio: find where speech really starts and ends
 * in this ayah, find the pauses inside it, then spread the words by their letter count between those anchors.
 * seg.words = absolute timeline seconds of each word's start.
 */
function wordTimes(seg, buf, b0, dur, t0) {
  const words = String(seg.a.text || '').split(/\s+/).filter(Boolean); if (!words.length) return;
  const d = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.round(sr * .02), i0 = Math.max(0, Math.round(b0 * sr)), i1 = Math.min(d.length, Math.round((b0 + dur) * sr));
  const L = []; for (let i = i0; i + hop <= i1; i += hop) { let s = 0; for (let j = i; j < i + hop; j += 2) s += d[j] * d[j]; L.push(10 * Math.log10(s / (hop / 2) + 1e-12)); }
  if (L.length < 10) return;
  const sm = L.map((_, k) => { let a = 0, c = 0; for (let j = Math.max(0, k - 2); j <= Math.min(L.length - 1, k + 2); j++) { a += L[j]; c++; } return a / c; });
  const sorted = [...sm].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * .05)], loud = sorted[Math.floor(sorted.length * .8)];
  const thr = floor + .3 * (loud - floor);
  let on = 0; while (on < sm.length && sm[on] < thr) on++;
  let off = sm.length - 1; while (off > on && sm[off] < thr) off--;
  if (off - on < 10) return;
  // Pauses inside the ayah (≥ 160 ms clearly below speech level) become anchors at word boundaries.
  const pth = floor + .18 * (loud - floor), pauses = [];
  for (let k = on + 5; k < off - 5;) { if (sm[k] >= pth) { k++; continue; } let j = k; while (j < off && sm[j] < pth) j++; if (j - k >= 8) pauses.push([k, j]); k = j; }
  const wts = words.map(w => Math.max(1.5, w.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').length));
  const cum = [0]; wts.forEach(w => cum.push(cum[cum.length - 1] + w)); const total = cum[cum.length - 1];
  const anchors = [[0, on]]; let lastK = 0;
  pauses.forEach(([a, b]) => {
    // expected word boundary for the pause start, by speaking time so far (excluding earlier pauses)
    const prevPause = pauses.filter(p => p[1] <= a).reduce((s, p) => s + (p[1] - p[0]), 0);
    const frac = (a - on - prevPause) / Math.max(1, off - on - pauses.reduce((s, p) => s + (p[1] - p[0]), 0));
    let best = -1, bd = 1e9; for (let k = lastK + 1; k < words.length; k++) { const dd = Math.abs(cum[k] / total - frac); if (dd < bd) { bd = dd; best = k; } }
    if (best > 0 && bd < .18) { anchors.push([best, b]); lastK = best; }
  });
  anchors.push([words.length, off]);
  const st = new Array(words.length);
  for (let a = 0; a < anchors.length - 1; a++) {
    const [k0, f0] = anchors[a], [k1, f1] = anchors[a + 1], span = cum[k1] - cum[k0];
    for (let k = k0; k < k1; k++) st[k] = f0 + (f1 - f0) * (span ? (cum[k] - cum[k0]) / span : 0);
  }
  seg.words = st.map(fr => t0 + fr * .02 - .12);   // slight lead: a word lighting up just before it is heard feels in sync
}
/**
 * Current ayah with a clean hand-over from the previous one: the old ayah fades out completely just before the
 * new one is heard, then the new one fades in — the two are never drawn on top of each other.
 */
function frameAt(tl, t) {
  const segs = tl.segs, OUT = .45, IN = .45, PRE = .05;   // seconds
  const ease = k => k * k * (3 - 2 * k);       // smoothstep
  let i = 0;
  for (let k = 0; k < segs.length; k++) if (t >= segs[k].start - PRE) i = k;
  // still showing the previous ayah while it fades out
  if (i + 1 < segs.length && t >= segs[i + 1].start - PRE - OUT) {
    const nx = segs[i + 1], k = Math.min(1, Math.max(0, (t - (nx.start - PRE - OUT)) / OUT));
    const cur = segs[i], e = ease(k);
    const layers = [{ items: [cur.a], seg: cur, p: 1, alpha: 1 - e, enter: 1, drift: -e }];
    return { layers, items: [cur.a], t, segIndex: i, segStart: cur.start, p: 1, enter: 1, exit: 1, total: Math.min(1, t / tl.total) };
  }
  const cur = segs[i], local = t - cur.start;
  const kIn = i === 0 ? Math.min(1, Math.max(0, (t + .1) / .9)) : Math.min(1, Math.max(0, (local + PRE) / IN));
  const eIn = ease(kIn);
  const outK = i === segs.length - 1 ? ease(Math.max(0, Math.min(1, (tl.total - t) / 1.1))) : 1;
  const layers = [{ items: [cur.a], seg: cur, p: Math.max(0, Math.min(1, local / cur.dur)), alpha: eIn * outK, enter: eIn, drift: 1 - eIn }];
  return { layers, items: [cur.a], t, segIndex: i, segStart: cur.start, p: layers[0].p, enter: 1, exit: 1, total: Math.min(1, t / tl.total) };
}

/** Play the timeline on the canvas (and optionally record it). Resolves when finished or stopped. */
/* ------------------------------------------------------------------ start & end: the picture from / to black, the sound in / out */
/** a fade length in seconds from its box (empty or 0 = none) */
const fadeLen = (id, max) => { const v = Number(($('#' + id) || {}).value); return isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; };
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/** A fade the ear hears as even: the level moves steadily in decibels (about −40 dB → full, then to silence). */
const fadeCurve = x => x <= 0 ? 0 : x >= 1 ? 1 : Math.max(0, (Math.pow(10, 2 * (x - 1)) - .01) / .99);
/** how dark the picture is at time t: from black at the start, to black at the end */
function blackAt(tl, t) {
  const vi = fadeLen('mkVfi', 3), vo = fadeLen('mkVfo', 3);
  return Math.max(vi > 0 ? 1 - smooth(t / vi) : 0, vo > 0 ? 1 - smooth((tl.total - t) / vo) : 0);
}
/** The sound's level over the whole video, measured on the voice: it rises into the first words and falls after the last
 *  ones, instead of being spent on the silence around them. null = no fades. */
function audioFades(tl) {
  const ai = fadeLen('mkAfi', 4), ao = fadeLen('mkAfo', 4);
  if ((!ai && !ao) || !(tl.total > 0)) return null;
  const segs = tl.segs.filter(s => s.dur > 0), vs = segs.length ? segs[0].start : 0, ve = segs.length ? Math.min(tl.total, Math.max(...segs.map(s => s.start + s.dur))) : tl.total;
  const n = Math.max(2, Math.ceil(tl.total * 60)), c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = tl.total * i / (n - 1); let g = 1;
    if (ai > 0) g = Math.min(g, fadeCurve(t / (vs + ai)));
    if (ao > 0) g = Math.min(g, t >= ve + .15 ? 0 : fadeCurve((ve + .15 - t) / (ao + .15)));
    c[i] = Math.max(0, Math.min(1, g));
  }
  return c;
}

async function run({ record = false } = {}) {
  if (!M.ayahs.length) { toast('اختر السورة والآيات أولًا'); return null; }
  if (M.busy || M.playing || M.recording) return null;
  M.busy = true; setButtons();
  try { return await runInner(record); } finally { M.busy = false; setButtons(); }
}
async function runInner(record) {
  if (window.BZApp) { const a = document.getElementById('audio'); if (a && !a.paused) a.pause(); }
  const status = m => { $('#mkRecText').textContent = m; };
  $('#mkRec').hidden = false; status('جارٍ التجهيز…');
  await document.fonts.load('60px "Amiri Quran"', AR_SAMPLE); await document.fonts.load('700 40px "Amiri"', AR_SAMPLE); await document.fonts.load('500 30px "IBM Plex Sans Arabic"', AR_SAMPLE);
  let tl;
  try { tl = await buildTimeline(status); }
  catch (e) { $('#mkRec').hidden = true; if (e.message !== 'times') toast('تعذّر تحميل صوت التلاوة لهذا القارئ — جرّب قارئًا آخر أو «بدون صوت»', 5000); return null; }
  const [W, H] = canvasSize(), canvas = $('#mkCanvas'), ctx = canvas.getContext('2d');
  const ac = audioCtx(), dest = record ? ac.createMediaStreamDestination() : null;
  if (M.tpl === 'video') for (const id of M.sel) { const v = M.vel.get(id); if (v) { try { v.currentTime = 0; await v.play(); } catch {} } }
  const startAt = ac.currentTime + .25, sources = [];
  // the recitation and the nature sound go through one gain: it brings the sound in at the start and takes it out at the end
  const mix = ac.createGain(); mix.connect(ac.destination); if (dest) mix.connect(dest);
  const curve = audioFades(tl); if (curve) mix.gain.setValueCurveAtTime(curve, startAt, tl.total);
  tl.segs.forEach(s => { if (!s.buf) return; const src = ac.createBufferSource(); src.buffer = s.buf; src.connect(mix); src.start(startAt + (s.bufAt != null ? s.bufAt : s.start)); sources.push(src); });
  // A silent oscillator keeps the audio clock (and the recorded audio track) running even without a reciter.
  const amb = startAmbient(ac, null, startAt, mix);
  const keep = ac.createGain(); keep.gain.value = 0; const osc = ac.createOscillator(); osc.connect(keep); keep.connect(ac.destination); if (dest) keep.connect(dest); osc.start();
  let rec = null, chunks = [], mime = '';
  if (record) {
    const stream = canvas.captureStream(30);
    dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12000000, audioBitsPerSecond: 160000 }); }
    catch { $('#mkRec').hidden = true; toast('المتصفح لا يدعم إنشاء الفيديو — جرّب Chrome أو Safari حديث'); return null; }
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(250);
    M.recording = true;
  } else M.playing = true;
  const label = record ? 'جارٍ التسجيل — اترك الصفحة مفتوحة' : 'معاينة';
  return new Promise(resolve => {
    const stop = async (aborted) => {
      cancelAnimationFrame(M.raf); clearInterval(M.bgTick);
      sources.forEach(s => { try { s.stop(); } catch {} }); try { osc.stop(); } catch {}
      amb && amb.stop();
      M.vel.forEach(v => v.pause());
      M.playing = false; M.recording = false; M.stop = null; $('#mkRec').hidden = true; setButtons();
      if (!rec) { drawStatic(); return resolve(null); }
      rec.onstop = () => { const type = (mime || 'video/webm').split(';')[0]; const blob = new Blob(chunks, { type }); drawStatic(); resolve(aborted ? null : { blob, type, h264: /avc1/.test(mime) || (type === 'video/mp4' && MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) }); };
      rec.stop();
    };
    M.stop = () => stop(true);
    const tick = () => {
      const t = ac.currentTime - startAt;
      if (t >= tl.total) { stop(false); return; }
      ctx.clearRect(0, 0, W, H);
      drawFrame(ctx, W, H, frameAt(tl, Math.max(0, t)));
      const bk = blackAt(tl, Math.max(0, t)); if (bk > .002) { ctx.save(); ctx.globalAlpha = bk; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
      status(`${label} — ${Math.max(0, Math.round(tl.total - t))} ث`);
    };
    const loop = () => { tick(); if (M.playing || M.recording) M.raf = requestAnimationFrame(loop); };
    // Fallback ticker while the tab is in the background (rAF pauses there).
    M.bgTick = setInterval(() => { if (document.hidden && (M.playing || M.recording)) tick(); }, 100);
    setButtons();
    loop();
  });
}

/* ------------------------------------------------------------------ export */
function fileBase() { return `ayah-${SURAHS[M.surah - 1]}-${M.from}${M.to > M.from ? '-' + M.to : ''}`; }
function showResult(blob, name, kind, h264 = false) {
  const url = URL.createObjectURL(blob), file = new File([blob], name, { type: blob.type });
  const canShare = navigator.canShare && navigator.canShare({ files: [file] });
  const box = $('#mkResult'); box.hidden = false;
  box.innerHTML = `${kind === 'video' ? `<video src="${url}" controls playsinline style="width:120px;border-radius:10px"></video>` : `<img src="${url}" alt="" style="width:90px;border-radius:10px">`}
    <p>${kind === 'video' ? (h264 ? 'الفيديو جاهز بصيغة MP4 — مناسب لتيك توك وإنستغرام وواتساب.' : 'الفيديو جاهز. إن لم يقبله تطبيق ما، أنشئه من Safari على آيفون أو Google Chrome المحدّث للحصول على MP4 متوافق مع كل التطبيقات.') : 'الصورة جاهزة بجودة عالية.'}</p>
    <a class="btn gold" href="${url}" download="${name}">تنزيل</a>${window.BZCommunity && ((window.BZApp && window.BZApp.S.data && window.BZApp.S.data.site.sections) || {}).community !== false ? '<button class="btn ghost" id="mkCm">انشر في المجتمع</button>' : ''}${canShare ? '<button class="btn ghost" id="mkShare">مشاركة</button>' : ''}`;
  $('#mkCm') && ($('#mkCm').onclick = () => { const r = M.from === M.to ? `الآية ${AR(M.from)}` : `الآيات ${AR(M.from)}–${AR(M.to)}`; window.BZCommunity.compose({ files: [file], text: `سورة ${SURAHS[M.surah - 1]} — ${r}` }); });
  $('#mkShare') && ($('#mkShare').onclick = () => navigator.share({ files: [file], title: `سورة ${SURAHS[M.surah - 1]}` }).catch(() => {}));
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function exportPng() {
  if (!M.ayahs.length) return;
  await document.fonts.load('60px "Amiri Quran"', AR_SAMPLE); await document.fonts.load('700 40px "Amiri"', AR_SAMPLE);
  drawStatic();
  $('#mkCanvas').toBlob(b => { if (b) showResult(b, fileBase() + '.png', 'image'); }, 'image/png');
}
function setButtons() {
  const busy = M.playing || M.recording || M.busy;
  const loading = M.busy && !M.playing && !M.recording;
  $('#mkPlay').querySelector('span').textContent = M.playing ? 'إيقاف المعاينة' : loading ? 'جارٍ التحميل…' : 'معاينة بالصوت';
  $('#mkVideo').querySelector('span').textContent = M.recording ? 'إيقاف التسجيل' : 'إنشاء فيديو';
  $('#mkPng').disabled = busy; $('#mkPlay').disabled = M.recording || loading; $('#mkVideo').disabled = M.playing || loading;
  $$('.mk-panel select, .mk-panel input').forEach(el => { el.disabled = busy; });
}

/* ------------------------------------------------------------------ controls */
function fillAyahSelects() {
  const n = M.data ? M.data.numberOfAyahs : 0;
  const opts = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  $('#mkFrom').innerHTML = opts; $('#mkTo').innerHTML = opts;
  $('#mkFrom').value = M.from; $('#mkTo').value = M.to;
}
async function setSurah(s, from = 1, to = null) {
  M.surah = s; $('#mkSurah').value = s;
  if (M.tafsirEd) loadTafsir().then(drawStatic);
  try { M.data = await surahData(s); } catch { toast('تعذّر تحميل السورة'); return; }
  M.from = from; M.to = to || Math.min(M.data.numberOfAyahs, from + (M.data.numberOfAyahs > 6 ? 1 : M.data.numberOfAyahs - 1));
  fillAyahSelects(); await loadRange(); fillAyahSelects(); drawStatic();
}
/* The site's own reciters (Sheikh Khalid…): available for the ayahs their analysed recitations cover. */
const appData = () => (window.BZApp && window.BZApp.S.data) || {};
function ownTracks(rid) {
  const d = appData(), out = [];
  Object.entries((d.readable || {}).tracks || {}).forEach(([id, [sn, from, to]]) => { const t = (d.recitations || []).find(x => String(x.id) === id.replace(/__s\d{1,3}$/, "")); if (t && String(t.reciterId) === String(rid)) out.push({ id, s: sn, from, to }); });
  return out.sort((a, b) => a.s - b.s || a.from - b.from);
}
const rName = rid => ((appData().reciters || []).find(r => String(r.id) === String(rid)) || {}).name || '';
const ownSummary = rid => ownTracks(rid).map(x => `${SURAHS[x.s - 1]} (${AR(x.from)}–${AR(x.to)})`).filter((v, i, a) => a.indexOf(v) === i).join('، ');
function addOwnReciters(rs) {
  (appData().reciters || []).forEach(r => {
    if (!ownTracks(r.id).length) return;
    const v = 'tkr:' + r.id;
    if (!rs.querySelector(`option[value="${v}"]`)) { const o = document.createElement('option'); o.value = v; o.textContent = r.name; rs.insertBefore(o, rs.firstChild); }
  });
}
/** Picking the Sheikh while the chosen ayahs are not in his recitations: jump to the nearest ayahs he recited. */
async function fitOwnReciter() {
  const v = $('#mkReciter').value || ''; if (!v.startsWith('tkr:')) return;
  const list = ownTracks(v.slice(4)); if (!list.length) return;
  if (list.some(x => x.s === M.surah && M.from >= x.from && M.to <= x.to)) return;
  const same = list.find(x => x.s === M.surah && M.from >= x.from && M.from <= x.to);
  if (same) { M.to = Math.min(M.to, same.to); fillAyahSelects(); await loadRange(); fillAyahSelects(); drawStatic(); return; }
  const x = list.find(y => y.s === M.surah) || list[0];
  await setSurah(x.s, x.from, Math.min(x.to, x.from + 2));
  toast(`${rName(v.slice(4))} متاح في: ${ownSummary(v.slice(4))}`, 6000);
}
async function init() {
  if (M.ready) return;
  M.ready = true;
  // no template chosen in the dashboard: follow the colours the visitor is using (navy → «ليل كحلي» …)
  M.tpl = (site().maker || {}).defaultTemplate || ({ navy: 'night', black: 'black', parchment: 'parchment', marble: 'parchment', stars: 'stars', silver: 'gray', maroon: 'black', nightblue: 'nightblue', sky: 'babyblue' })[document.documentElement.dataset.theme] || 'emerald';
  const rs = $('#mkReciter'), allData = (window.BZApp && window.BZApp.S.data) || {};
  (allData.surahReciters || CFG.surahReciters || [{ id: 'badr', name: 'بدر التركي' }]).forEach(r => { const v = 'sr:' + r.id; if (!rs.querySelector(`option[value="${v}"]`)) { const o = document.createElement('option'); o.value = v; o.textContent = r.name; const none = rs.querySelector('option[value=""]'); rs.insertBefore(o, none || null); } });
  addOwnReciters(rs);
  if (window.BZApp && window.BZApp.applyReciterNames) window.BZApp.applyReciterNames(rs, 'maker');
  rs.addEventListener('change', fitOwnReciter);
  const defR = (site().maker || {}).defaultReciter;
  if (defR === '__none') rs.value = '';
  else if (defR && [...rs.options].some(o => o.value === defR)) rs.value = defR;
  if (window.BZApp && window.BZApp.reciterPicker) window.BZApp.reciterPicker(rs, { label: 'صوت القارئ', title: 'اختر صوت القارئ' });
  $('#mkSurah').innerHTML = SURAHS.map((n, i) => `<option value="${i + 1}">${i + 1}. ${n}</option>`).join('');
  $('#mkSurah').onchange = () => setSurah(Number($('#mkSurah').value));
  $('#mkFrom').onchange = async () => { M.from = Number($('#mkFrom').value); if (M.to < M.from) M.to = M.from; if (M.to - M.from >= MAX_AYAHS) { M.to = M.from + MAX_AYAHS - 1; toast(`الحد الأقصى ${MAX_AYAHS} آية في التصميم الواحد`); } await loadRange(); fillAyahSelects(); drawStatic(); };
  $('#mkTo').onchange = async () => { M.to = Number($('#mkTo').value); if (M.to < M.from) M.from = M.to; if (M.to - M.from >= MAX_AYAHS) { M.from = M.to - MAX_AYAHS + 1; toast(`الحد الأقصى ${MAX_AYAHS} آية في التصميم الواحد`); } await loadRange(); fillAyahSelects(); drawStatic(); };
  $('#mkSize').onclick = e => { const b = e.target.closest('[data-size]'); if (!b) return; M.size = b.dataset.size; $$('#mkSize button').forEach(x => x.setAttribute('aria-selected', String(x === b))); M.particles = []; drawStatic(); };
  $$('#mkSize button').forEach(x => x.setAttribute('aria-selected', String(x.dataset.size === M.size)));
  $('#mkAnim').onchange = () => { M.anim = $('#mkAnim').value; };
  ['mkParticles', 'mkZoom', 'mkBar', 'mkMeta', 'mkRName', 'mkMark', 'mkFont', 'mkReciter', 'mkRays', 'mkBokeh', 'mkRain', 'mkVignette'].forEach(id => $('#' + id).addEventListener('input', drawStatic));
  $('#mkVid').onchange = e => { [...e.target.files].forEach(f => setVideo(URL.createObjectURL(f))); e.target.value = ''; };
  $('#mkVidMode').onchange = drawStatic;
  const fsel = $('#mkFontFamily');
  ((site().maker || {}).fonts || []).filter(f => f.use !== 'info').forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.name; fsel.appendChild(o); });
  fsel.onchange = async () => { await ensureFont(); drawStatic(); drawThumbs(); };
  // the reciter's name: own wording, font and size (uploaded fonts are offered too)
  const nsel = $('#mkRFont');
  if (nsel) {
    ((site().maker || {}).fonts || []).forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.name; nsel.appendChild(o); });
    nsel.onchange = async () => { await ensureNameFont(); drawStatic(); };
    const msel = $('#mkMFont');
    if (msel) {
      ((site().maker || {}).fonts || []).forEach(f => { const o = document.createElement('option'); o.value = f.family; o.textContent = f.name; msel.appendChild(o); });
      msel.onchange = async () => { await ensureNameFont('#mkMFont'); drawStatic(); };
      $('#mkMText').placeholder = (site().maker || {}).watermark || site().title || 'اسم الموقع';
      $('#mkMText').addEventListener('input', drawStatic); $('#mkMSize').addEventListener('input', drawStatic);
    }
    $('#mkRText').addEventListener('input', drawStatic); $('#mkRSize').addEventListener('input', drawStatic);
    ensureNameFont().then(drawStatic);
  }
  $('#mkTafsir').onchange = async () => { M.tafsirEd = $('#mkTafsir').value; layoutCache.clear(); await loadTafsir(); drawStatic(); };
  $('#mkBg').onchange = e => { const f = e.target.files[0]; if (!f) return; const img = new Image(); img.onload = () => { M.bg = img; M.statics = {}; drawStatic(); }; img.src = URL.createObjectURL(f); };
  $('#mkPng').onclick = exportPng;
  // iPhone: the audio has to be started inside the tap itself, before anything is loaded
  $('#mkPlay').onclick = () => { if (M.playing && M.stop) return M.stop(); try { audioCtx(); } catch {} run({ record: false }); };
  $('#mkVideo').onclick = async () => {
    try { audioCtx(); } catch {}
    if (M.recording && M.stop) return M.stop();
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('المتصفح لا يدعم إنشاء الفيديو — جرّب Chrome أو Safari حديث', 5000); return; }
    $('#mkResult').hidden = true;
    const r = await run({ record: true });
    if (r) showResult(r.blob, fileBase() + (r.type.includes('mp4') ? '.mp4' : '.webm'), 'video', r.h264);
  };
  // a web font that finishes loading after the first draw: draw again with it (the canvas does not repaint by itself)
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { layoutCache.clear(); drawStatic(); drawThumbs(); });
  await document.fonts.load('60px "Amiri Quran"', AR_SAMPLE).catch(() => {});
  await document.fonts.load('700 40px "Amiri"', AR_SAMPLE).catch(() => {});
  layoutCache.clear(); drawStatic();
  drawThumbs();
  $('#mkBgWrap').hidden = M.tpl !== 'photo';
  if (M.tpl === 'photo') useDefaultPhoto();
  showVideoPicker();
  // Opened from the dashboard («مقطع للسوشيال»): /maker?clip=TRACK_ID&from=1&to=3
  const qs = new URLSearchParams(location.search), tid = qs.get('clip');
  if (tid) {
    try {
      const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'track_times'); u.searchParams.set('id', tid);
      const tm = await (await fetch(u)).json();
      if (tm.ok) {
        const tr = ((window.BZApp && window.BZApp.S.data && window.BZApp.S.data.recitations) || []).find(x => String(x.id) === String(tid).replace(/__s\d{1,3}$/, "")) || {};
        const rname = (((window.BZApp && window.BZApp.S.data && window.BZApp.S.data.reciters) || []).find(r => String(r.id) === String(tr.reciterId)) || {}).name || 'التلاوة';
        const rs = $('#mkReciter'), v = 'tk:' + tid;
        if (!rs.querySelector(`option[value="${v}"]`)) { const o = document.createElement('option'); o.value = v; o.textContent = rname; rs.insertBefore(o, rs.firstChild); }
        rs.value = v;
        const f = Number(qs.get('from')) || tm.ayahs[0][0], t = Number(qs.get('to')) || f;
        M.pending = { s: tm.surah, a: f, to: t };
      }
    } catch {}
  }
  if (!M.pending) {
    const mk = site().maker || {}, ds = Math.min(114, Math.max(1, Number(mk.defaultSurah) || 67));
    const df = Math.max(1, Number(mk.defaultFrom) || 1), dt = Math.max(df, Number(mk.defaultTo) || df + 1);
    M.surah = ds; M.from = df; M.to = Math.min(dt, df + MAX_AYAHS - 1);
  }
  await setSurah(M.pending ? M.pending.s : M.surah, M.pending ? M.pending.a : M.from, M.pending ? (M.pending.to || M.pending.a) : M.to);
  M.pending = null;
  if (!tid) await fitOwnReciter();
}

window.BZMaker = {
  show() { init().then(drawStatic); },
  hide() { if (M.playing && M.stop) M.stop(); },
  preset(s, a) { if (M.ready) setSurah(s, a, a); else M.pending = { s, a }; },
};
})();
