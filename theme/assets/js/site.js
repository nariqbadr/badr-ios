/* Bawazir Library — public site v2 */
(() => {
'use strict';
const LOC = () => (window.BZL ? BZL.loc : 'ar-EG');

const CFG = window.BZ || {};
/** A dashboard font rarely has the Uthmani signs (small high sukun, open tanween, small waw and yeh, pause signs, sometimes
 *  alef wasla). Drawn from another font they broke the words apart and spread them, so a sign the font lacks is written with
 *  the ordinary one it has (ۡ → ْ, ࣰ → ً, ٱ → ا) or left out — as in the apps. The font's characters come from its cmap. */
const bzCmaps = {};
window.bzReadCmap = function (fam, url) {
  if (bzCmaps[fam] !== undefined) return Promise.resolve();
  bzCmaps[fam] = null;
  return fetch(url).then(r => r.arrayBuffer()).then(buf => {
    const v = new DataView(buf), u16 = o => v.getUint16(o), u32 = o => v.getUint32(o), out = new Set();
    let cm = -1; for (let i = 0; i < u16(4); i++) { const r = 12 + i * 16; if (u32(r) === 0x636D6170) cm = u32(r + 8); }
    if (cm < 0) return;
    let best = -1, bf = 0;
    for (let i = 0; i < u16(cm + 2); i++) { const r = cm + 4 + i * 8, pid = u16(r), eid = u16(r + 2), off = cm + u32(r + 4), fmt = u16(off);
      if ((pid === 3 && (eid === 1 || eid === 10)) || pid === 0) { if (fmt === 12 || (fmt === 4 && bf !== 12)) { best = off; bf = fmt; } } }
    if (best < 0) return;
    if (bf === 4) { const seg = u16(best + 6) / 2, ends = best + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
      for (let i = 0; i < seg; i++) { const e = u16(ends + i * 2), st = u16(starts + i * 2), d = u16(deltas + i * 2), ro = u16(ranges + i * 2);
        for (let cp = st; cp <= e; cp++) { if (cp === 0xFFFF) continue; let g; if (ro === 0) g = (cp + d) & 0xFFFF; else { const gv = u16(ranges + i * 2 + ro + (cp - st) * 2); g = gv === 0 ? 0 : (gv + d) & 0xFFFF; } if (g) out.add(cp); } } }
    else { for (let i = 0; i < u32(best + 12); i++) { const r = best + 16 + i * 12, st = u32(r), e = u32(r + 4); if (e - st < 0x30000) for (let cp = st; cp <= e; cp++) out.add(cp); } }
    bzCmaps[fam] = out;
  }).catch(() => {});
};
/** real digits differ in shape; a demo font draws the same placeholder (a «personal use» banner) for every one */
const bzDigits = {};
window.bzRealDigits = function (fam) {
  if (bzDigits[fam] !== undefined) return bzDigits[fam];
  const c = bzCmaps[fam]; if (!c) return true;
  let ok = false;
  if ([...'٠١٢٣٤٥٦٧٨٩'].every(d => c.has(d.codePointAt(0)))) {
    const x = document.createElement('canvas').getContext('2d'); x.font = `100px "${fam}"`;
    const w = [...'٠١٢٣٤٥٦٧٨٩'].map(d => { const m = x.measureText(d); return (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0); });
    ok = Math.max(...w) - Math.min(...w) > 2 && Math.max(...w) < 120;
  }
  return (bzDigits[fam] = ok);
};
const bzFitMap = { 0x06E1: 0x0652, 0x08F0: 0x064B, 0x08F1: 0x064C, 0x08F2: 0x064D, 0x0671: 0x0627 };
window.bzFit = function (fam, t) {
  const c = bzCmaps[fam]; if (!c || !t) return t;
  let r = '';
  for (const ch of t) { const v = ch.codePointAt(0);
    if (v === 0x20 || c.has(v)) { r += ch; continue; }
    const m = bzFitMap[v]; if (m && c.has(m)) { r += String.fromCodePoint(m); continue; }
    if ((v >= 0x0610 && v <= 0x061A) || (v >= 0x064B && v <= 0x065F) || v === 0x0670 || (v >= 0x06D6 && v <= 0x06ED) || (v >= 0x08D3 && v <= 0x08FF)) continue;
    r += ch; }
  return r.split(' ').filter(Boolean).join(' ') || t;
};
const AJAX = CFG.ajax || '/wp-admin/admin-ajax.php';
const HOME = CFG.home || '/';
const BASE = (() => { try { return new URL(HOME, location.href).pathname.replace(/\/?$/, '/'); } catch { return '/'; } })();
const ROUTES = ['about', 'recitations', 'reciter', 'collection', 'live', 'mushaf', 'adhkar', 'fiqh', 'library', 'maker', 'timeline', 'track', 'read', 'listen', 'watch', 'clip', 'community', 'mosques'];
const href = p => BASE + String(p || '').replace(/^\/+/, '');
const APP = document.documentElement.classList.contains('app-mode');
const isIOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* iPhones before iOS 16.2 don't know color-mix(), which the site's stylesheet uses for most of its soft gold borders,
   tints and backgrounds — there those would simply vanish. On such a browser the stylesheet is read once more, every
   color-mix() is worked out into a plain colour for the current theme, and that copy takes the original's place (again on
   every theme change). Browsers that know color-mix() never run any of this. */
(() => {
  try { if (!window.CSS || !CSS.supports || CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) return; } catch { return; }
  const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(l => /\/assets\/css\/site\.css/.test(l.href)); if (!link) return;
  const cv = document.createElement('canvas').getContext('2d');
  const rgba = c => { if (!c || !c.trim()) return null; cv.fillStyle = '#010203'; cv.fillStyle = c.trim(); const v = cv.fillStyle; if (v === '#010203' && !/^#010203$/i.test(c.trim())) return null; let m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
    m = /rgba?\(([^)]+)\)/.exec(v); if (m) { const a = m[1].split(',').map(Number); return [a[0], a[1], a[2], a[3] == null ? 1 : a[3]]; } return null; };
  const close = (t, i) => { let d = 0; for (let j = i; j < t.length; j++) { if (t[j] === '(') d++; else if (t[j] === ')' && --d === 0) return j; } return -1; };
  const splitTop = t => { const out = []; let d = 0, a = 0; for (let j = 0; j < t.length; j++) { const c = t[j]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(t.slice(a, j)); a = j + 1; } } out.push(t.slice(a)); return out.map(x => x.trim()); };
  let rootCS = null;
  const varOf = (t, depth = 0) => {   // var(--x, fallback) → its value for the current theme
    for (let i = t.lastIndexOf('var('); i >= 0 && depth < 20; i = t.lastIndexOf('var(')) {
      const j = close(t, i + 3); if (j < 0) break;
      const [name, ...fb] = splitTop(t.slice(i + 4, j)); let v = rootCS.getPropertyValue(name).trim();
      if (!v) v = fb.join(',');
      t = t.slice(0, i) + v + t.slice(j + 1); depth++;
    }
    return t;
  };
  const mix = body => {
    const parts = splitTop(body); if (!/^in\s+srgb$/i.test(parts[0]) || parts.length !== 3) return null;
    const stop = x => { const m = /(^|\s)(\d+(?:\.\d+)?)%(\s|$)/.exec(x); return { c: rgba(evalAll(m ? x.replace(m[0], ' ').trim() : x)), p: m ? +m[2] : null }; };
    const A = stop(parts[1]), B = stop(parts[2]); if (!A.c || !B.c) return null;
    let p1 = A.p, p2 = B.p; if (p1 == null && p2 == null) p1 = p2 = 50; else if (p1 == null) p1 = 100 - p2; else if (p2 == null) p2 = 100 - p1;
    const sum = p1 + p2; if (sum <= 0) return null; const w1 = p1 / sum, w2 = p2 / sum, k = Math.min(1, sum / 100);
    const a = A.c[3] * w1 + B.c[3] * w2;
    const ch = i => a ? Math.round((A.c[i] * A.c[3] * w1 + B.c[i] * B.c[3] * w2) / a) : 0;
    return `rgba(${ch(0)},${ch(1)},${ch(2)},${+(a * k).toFixed(4)})`;
  };
  function evalAll(t) {
    for (let i = t.lastIndexOf('color-mix('); i >= 0; i = t.lastIndexOf('color-mix(')) {
      const j = close(t, i + 9); if (j < 0) break;
      const r = mix(varOf(t.slice(i + 10, j))); t = t.slice(0, i) + (r || 'transparent') + t.slice(j + 1);
    }
    return t;
  }
  let src = '', style = null;
  const render = () => {
    rootCS = getComputedStyle(document.documentElement);
    const out = evalAll(src);
    if (!style) { style = document.createElement('style'); style.id = 'bzMixFallback'; link.after(style); }
    style.textContent = out; link.disabled = true;
  };
  fetch(link.href, { credentials: 'same-origin' }).then(r => r.ok ? r.text() : '').then(t => {
    if (!t) return;
    const base = link.href;
    src = t.replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/|\/)([^'")]+)\1\s*\)/g, (m, q, u) => `url("${new URL(u, base).href}")`);
    render();
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }).catch(() => {});
})();
/* Canvas text with numbers in right-to-left mode (ayah numbers ﴿١٢٨﴾, «الآية ١٢٨»). Safari gets this wrong in more than one
   way — newer versions draw the digits backwards (١٢٨ → ٨٢١), older iPhones put the number on top of the word next to it or
   outside its ﴿ ﴾. So such text is drawn piece by piece: every word, number, bracket and space is measured on its own and
   placed from right to left, each drawn left-aligned and left-to-right — the plainest kind of canvas text, which every
   browser draws the same. The picture is the one a correct browser draws for the whole line. */
(() => {
  const P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype; if (!P || P.__bzBidi) return; P.__bzBidi = true;
  const NUM = /^[0-9٠-٩۰-۹]+(?:[.,:٫٬][0-9٠-٩۰-۹]+)*$/;
  const HAS_NUM = /[0-9٠-٩۰-۹]/, HAS_AR = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
  // numbers and brackets are pieces of their own; the words between them stay whole (so a pause mark keeps its place),
  // only spaces and punctuation at their two ends are taken off, since those would sit on the wrong side when drawn alone
  const PIECES = /([0-9٠-٩۰-۹]+(?:[.,:٫٬][0-9٠-٩۰-۹]+)*|[()[\]{}«»<>﴾﴿])/;
  const EDGE = /[\s"'“”‘’:;,.،؛؟!\-–—/|·•]/;
  const peel = s => {
    if (NUM.test(s) || s.length === 1) return [s];
    let a = 0, b = s.length; const head = [], tail = [];
    while (a < b && EDGE.test(s[a])) head.push(s[a++]);
    while (b > a && EDGE.test(s[b - 1])) tail.unshift(s[--b]);
    return [...head, ...(a < b ? [s.slice(a, b)] : []), ...tail];
  };
  const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '«': '»', '»': '«', '<': '>', '>': '<' };
  const pageRtl = () => (document.documentElement.dir || getComputedStyle(document.documentElement).direction) === 'rtl';
  const wrap = orig => function (text, x, y, maxW) {
    const t = String(text), d = this.direction;
    const rtl = d === 'rtl' || ((d === undefined || d === 'inherit') && pageRtl());
    if (!rtl || !HAS_NUM.test(t) || !HAS_AR.test(t)) return maxW === undefined ? orig.call(this, t, x, y) : orig.call(this, t, x, y, maxW);
    // in right-to-left text ( shows as ); a word run is held between two right-to-left marks (zero width), so a pause mark
    // after a space inside it stays on its left even though the run is drawn left-to-right
    const parts = t.split(PIECES).filter(s => s !== '').flatMap(peel).map(s => MIRROR[s] || (HAS_AR.test(s) && !NUM.test(s) && s.length > 1 ? `\u200F${s}\u200F` : s));
    this.save();
    try { this.direction = 'ltr'; } catch {}
    this.textAlign = 'left';
    const ws = parts.map(s => this.measureText(s).width), total = ws.reduce((a, b) => a + b, 0);
    const k = maxW !== undefined && total > maxW ? maxW / total : 1;
    this.restore(); this.save();
    const a = this.textAlign;
    // where the right edge of the whole line goes
    const right = a === 'center' ? x + total * k / 2 : (a === 'left' || a === 'end') ? x + total * k : x;
    if (k !== 1) { this.translate(right, 0); this.scale(k, 1); this.translate(-right, 0); }
    try { this.direction = 'ltr'; } catch {}
    this.textAlign = 'left';
    let r = right;
    parts.forEach((s, i) => { r -= ws[i]; if (s.trim()) orig.call(this, s, r, y); });
    this.restore();
  };
  P.fillText = wrap(P.fillText); P.strokeText = wrap(P.strokeText);
})();
/** Tanzil Uthmani text (the ayah API) → the encoding the KFGQPC HAFS font expects. Without it that font draws the small
   rounded zero over a silent alif (ءَامَنُوا۟) as a big circle, and pause marks after a space as loose symbols.
   Text already in the KFGQPC encoding (the mushaf pages) is left as it is. */
function qpcText(t) {
  t = String(t || '').replace(/﻿/g, '');
  if (/[ࣰۡ-ࣲ]/.test(t)) return t;
  return t.replace(/\s*ۙ/g, '').replace(/\s+([ۖ-ۜ])/g, '$1')
    .replace(/ْ/g, 'ۡ').replace(/۟/g, 'ْ').replace(/۫/g, '۬').replace(/۪/g, 'ٜ')
    .replace(/ًۭ/g, 'ࣰ').replace(/ٌۭ/g, 'ࣱ').replace(/ٍۢ/g, 'ࣲ');
}
/** Clean-URL navigation (bawazirquran.com/maker) without reloading the page. */
function go(path, replace = false) {
  const url = href(path);
  if (location.pathname + location.search !== url) history[replace ? 'replaceState' : 'pushState'](null, '', url);
  onRoute();
}
const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const icon = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc = (v = '') => String(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
/** Links typed in the dashboard: only web, mail, phone or site-relative addresses (never javascript: and the like). */
const safeUrl = (v = '') => { const u = String(v).trim(), bare = u.replace(/[\s\x00-\x1f]+/g, ''); return !/^[a-z][a-z0-9+.-]*:/i.test(bare) || /^(https?|mailto|tel):/i.test(bare) ? u : '#'; };
if (!Array.prototype.findLastIndex) Array.prototype.findLastIndex = function (f) { for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i; return -1; };
const store = {
  get(k, fb) { try { const v = localStorage.getItem(k); return v === null ? fb : JSON.parse(v); } catch { return fb; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const K = { theme: 'bzTheme', favs: 'quranFavs', later: 'quranListenLater', recent: 'quranRecent', queue: 'quranQueue', playlists: 'quranPlaylists', resume: 'bzResume', offline: 'quranOfflineIds', loc: 'bzPrayerLoc', prayerNotify: 'quranPrayerNotify', dhikr: 'bzDhikr', marks: 'bzMushafMarks', mpage: 'mushafPage', vol: 'bzVolume', speed: 'bzSpeed', seenNotices: 'bzSeenNotices', annClosed: 'bzAnnClosed', visitor: 'quranVisitor', ayahReciter: 'bzAyahReciter' };
// v1 stored arrays as plain JSON too, so the same keys keep favourites/history after the upgrade.
const list = k => { const a = store.get(k, []); return Array.isArray(a) ? a.map(String) : []; };
const setList = (k, a) => store.set(k, [...new Set(a.map(String))]);

const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const SURAH_PAGE = [1,2,50,77,106,128,151,177,187,208,221,235,249,255,262,267,282,293,305,312,322,332,342,350,359,367,377,385,396,404,411,415,418,428,434,440,446,453,458,467,477,483,489,496,499,502,507,511,515,518,520,523,526,528,531,534,537,542,545,549,551,553,554,556,558,560,562,564,566,568,570,572,574,575,577,578,580,582,583,585,586,587,587,589,590,591,591,592,593,594,595,595,596,596,597,597,598,598,599,599,600,600,601,601,601,602,602,602,603,603,603,604,604,604];
const AYAH_COUNT = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
/** A random ayah, uniform over the whole Quran (6236 ayahs). */
function randomAyahRef() { let k = Math.floor(Math.random() * 6236); for (let i = 0; i < 114; i++) { if (k < AYAH_COUNT[i]) return { s: i + 1, a: k + 1 }; k -= AYAH_COUNT[i]; } return { s: 1, a: 1 }; }
const JUZ_PAGE = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
const AYAH_RECITERS = { yasser: ['Yasser_Ad-Dussary_128kbps'], maher: ['MaherAlMuaiqly128kbps', 'Maher_AlMuaiqly_64kbps'], ali: ['Ali_Jaber_64kbps'], qatami: ['Nasser_Alqatami_128kbps'], alafasy: ['Alafasy_128kbps', 'Alafasy_64kbps'], ayyoub: ['Muhammad_Ayyoub_128kbps', 'Muhammad_Ayyoub_64kbps'], husary: ['Husary_128kbps', 'Husary_64kbps'], minshawi: ['Minshawy_Murattal_128kbps'] };
const DUAS = [
  'اللهم إني أسألك علمًا نافعًا، ورزقًا طيبًا، وعملًا متقبلًا.',
  'ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار.',
  'اللهم اجعل القرآن ربيع قلبي، ونور صدري، وجلاء حزني، وذهاب همّي.',
  'يا مقلّب القلوب ثبّت قلبي على دينك.',
  'اللهم أعنّي على ذكرك وشكرك وحسن عبادتك.',
  'اللهم إني أسألك العفو والعافية في الدنيا والآخرة.',
  'رب اشرح لي صدري ويسّر لي أمري.',
  'اللهم إنك عفوّ كريم تحب العفو فاعفُ عنّي.',
  'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم.',
  'اللهم اغفر لي ولوالديّ وللمؤمنين يوم يقوم الحساب.',
  'لا إله إلا أنت سبحانك إني كنت من الظالمين.',
  'اللهم بارك لنا فيما رزقتنا، وقنا عذاب النار.',
  'رضيت بالله ربًّا، وبالإسلام دينًا، وبمحمد ﷺ نبيًّا.',
  'اللهم إني أعوذ بك من الهم والحزن، والعجز والكسل.',
];
const FALLBACK_AYAHS = [
  { s: 13, a: 28, t: 'ٱلَّذِينَ ءَامَنُوا۟ وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ ٱللَّهِ ۗ أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ' },
  { s: 2, a: 152, t: 'فَٱذْكُرُونِىٓ أَذْكُرْكُمْ وَٱشْكُرُوا۟ لِى وَلَا تَكْفُرُونِ' },
  { s: 94, a: 5, t: 'فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا' },
  { s: 20, a: 114, t: 'وَقُل رَّبِّ زِدْنِى عِلْمًا' },
  { s: 65, a: 3, t: 'وَمَن يَتَوَكَّلْ عَلَى ٱللَّهِ فَهُوَ حَسْبُهُۥٓ' },
];

const IMG_FALLBACK = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#183029"/><path d="M50 18 58 42 82 50 58 58 50 82 42 58 18 50 42 42Z" fill="none" stroke="#c9a45c" stroke-opacity=".6"/></svg>');

/* ------------------------------------------------------------------ state */
const S = {
  data: window.BZ_DATA || null,
  route: { name: 'home', arg: '' },
  current: null, context: [], ctxIndex: -1,
  queue: list(K.queue),
  shuffle: false, repeat: 'off', repN: 3, repDone: 0,
  recFilter: '', recSort: 'new', recQuery: '', recKind: 'all',
  libTab: 'favs',
  prayers: null, prayerTz: null, loc: null,
  dhikrKind: null, dhikrIndex: 0,
  ayah: null, ayahRepeatLeft: 0,
  sleepTimer: 0, sleepEnd: 0,
  installPrompt: null, onesignal: null,
};
/* The newest copy of the site data wins: the page's own (fresh when online) or the one saved on this device
   (newer when the app opens offline from an older cached page). Tracks the person keeps (favourites, saved
   offline, listen later, playlists, history) are also remembered one by one, so they never vanish offline. */
const DATA_KEY = 'bzDataCache', META_KEY = 'bzTrackMeta';
{ const c = store.get(DATA_KEY, null); if (c && c.d && c.d.site && Array.isArray(c.d.recitations) && (!S.data || (c.ts || 0) > (window.BZ_DATA_TS || 0))) S.data = c.d; }
function keptIds() {
  const ids = [K.favs, K.later, K.offline, K.recent, K.queue].flatMap(k => list(k));
  const pl = store.get(K.playlists, {}) || {};
  Object.values(pl).forEach(v => (Array.isArray(v) ? v : (v && Array.isArray(v.ids) ? v.ids : [])).forEach(x => ids.push(String(x))));
  return new Set(ids);
}
function saveData() {
  if (!S.data) return;
  try { localStorage.setItem(DATA_KEY, JSON.stringify({ ts: Date.now(), d: S.data })); } catch {}
  const meta = store.get(META_KEY, {}) || {}, keep = keptIds(), next = {};
  keep.forEach(id => { const t = (S.data.recitations || []).find(x => String(x.id) === id) || meta[id]; if (t) next[id] = t; });
  store.set(META_KEY, next);
}
function rememberTrack(id) {
  const t = (tracks() || []).find(x => String(x.id) === String(id)); if (!t) return;
  const meta = store.get(META_KEY, {}) || {}; meta[String(id)] = t; store.set(META_KEY, meta);
}
const site = () => (S.data && S.data.site) || {};
const feat = n => (site().features || {})[n] !== false;
/** «بيوت الله» is off for now, whatever the dashboard says (its code stays for a better version later) */
const MOSQUES_ON = false;
const sec = n => (n !== 'mosques' || MOSQUES_ON) && (site().sections || {})[n] !== false;

/* ------------------------------------------------------------------ helpers */
function toast(msg, ms = 2600) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), ms);
}
function mediaUrl(u) {
  const raw = String(u || '').trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  if (raw.startsWith('//')) return location.protocol + raw;
  try { return new URL(raw.replace(/^\.\//, ''), HOME).href; } catch { return raw; }
}
function fmt(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function ytId(url = '') { const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/))([\w-]{6,})/); return m ? m[1] : (String(url).match(/[?&]v=([\w-]{6,})/) || [])[1] || ''; }
function norm(s) { return String(s || '').toLowerCase().replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي'); }
function copy(text, ok = 'تم النسخ') { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(ok)).catch(() => toast('تعذّر النسخ')); }
function setRange(el, pct) { el.style.setProperty('--p', `${Math.max(0, Math.min(100, pct))}%`); }
/** «title — reciter», without the name twice when the title already has it («… بصوت الشيخ …»). */
const withName = (title, name) => !name || String(title).includes(name) ? String(title) : `${title} — ${name}`;
async function share(data) {
  try {
    // the link goes inside the text: WhatsApp, Instagram and others keep only the text when a page shares both
    if (navigator.share) await navigator.share(data.url ? { title: data.title, text: [data.text, data.url].filter(Boolean).join('\n') } : data);
    else { await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join('\n')); toast('تم نسخ الرابط'); }
  } catch (e) { if (e && e.name !== 'AbortError') toast('تعذّرت المشاركة'); }
}
function api(action, params = {}, opts = {}) {
  const url = new URL(AJAX, location.href);
  url.searchParams.set('action', 'bz'); url.searchParams.set('do', action);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return fetch(url, { cache: 'no-store', credentials: 'same-origin', ...opts }).then(r => r.json());
}

/* ------------------------------------------------------------------ data */
const reciters = () => (S.data && S.data.reciters) || [];
const tracks = () => (S.data && S.data.recitations) || [];
const reciterById = id => reciters().find(r => String(r.id) === String(id));
/* one surah inside a longer analysed recording (a whole juz…) is listed as "<id>__s<surah>": it is that same recording */
const partBase = id => String(id).replace(/__s\d{1,3}$/, '');
const trackById = id => { id = partBase(id); return tracks().find(t => String(t.id) === id) || quranTrack(id) || (store.get(META_KEY, {}) || {})[id]; };
const tracksOf = id => tracks().filter(t => String(t.reciterId) === String(id));
const stamp = t => { const d = Date.parse(t.createdAt || t.publishAt || ''); return Number.isFinite(d) ? d : 0; };
const plays = id => Number(((S.data || {}).plays || {})[id] || 0);
function sortTracks(arr, mode) {
  const a = [...arr];
  if (mode === 'popular') a.sort((x, y) => plays(y.id) - plays(x.id) || stamp(y) - stamp(x));
  else if (mode === 'order') a.sort((x, y) => (x.order || 0) - (y.order || 0));
  else if (mode === 'az') a.sort((x, y) => String(x.title).localeCompare(String(y.title), 'ar'));
  else a.sort((x, y) => stamp(y) - stamp(x) || (y.order || 0) - (x.order || 0));
  return a;
}
/** restarts a short fade on content that was just swapped by a tab */
const swapFx = el => { if (!el) return; el.classList.remove('swap-in'); void el.offsetWidth; el.classList.add('swap-in'); };
const isNew = t => { const s = stamp(t), n = Number(site().newBadgeDays ?? 14); return s && n > 0 && Date.now() - s < n * 864e5; };
const trackDuration = t => t.duration || (t.durationSec ? fmt(t.durationSec) : '');
/** A short name for lists: the title without the reciter's name (shown under it anyway) and without «تلاوة من».
 *  «تلاوة من سورة القيامة لفضيلة الشيخ محمد عبادة» → «سورة القيامة». The full title stays on the recitation's own page. */
/** The surah(s) named in a title, wherever they are in it: «تلاوة من سورة الزمر», «تلاوة من سورتي يونس وهود», «تلاوة من سورة الجن إلى المرسلات». */
function surahMatch(title) {
  const N = x => x.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const T = N(String(title || '')), names = SURAHS.map((n, i) => [N(n), i]).sort((a, b) => b[0].length - a[0].length);
  const at = pos => { const rest = T.slice(pos); for (const [n, i] of names) if (rest.startsWith(n) && !/[\u0621-\u064A]/.test(rest.charAt(n.length))) return [i, n.length]; return null; };
  const m = /سور(ه|تي|تا)\s+/.exec(T); if (!m) return null;
  const p1 = m.index + m[0].length, a = at(p1); if (!a) return null;
  const after = T.slice(p1 + a[1]), j = /^\s*(و|الي|إلى|حتي|حتى)\s*(?:سوره\s+)?/.exec(after);
  const b = j ? at(p1 + a[1] + j[0].length) : null;
  const end = b ? p1 + a[1] + j[0].length + b[1] : p1 + a[1];
  // «تلاوة من» / «من» just before the surah belongs to it
  const pre = T.slice(0, m.index), before = /ل$/.test(pre) ? /ل$/.exec(pre) : /(?:تلاوه\s+)?(?:من\s+)?$/.exec(pre);   // «لسورة» too
  const start = m.index - (before ? before[0].length : 0);
  const text = b && j[1] === 'و' ? `تلاوة من سورتي ${SURAHS[a[0]]} و${SURAHS[b[0]]}` : b ? `تلاوة من سورة ${SURAHS[a[0]]} إلى ${SURAHS[b[0]]}` : `تلاوة من سورة ${SURAHS[a[0]]}`;
  return { text, start, end };
}
const surahPhrase = title => (surahMatch(title) || {}).text || '';
/** The rest of the title, shown smaller under it: the night, the date, the prayer, «من أروع ما قرأ»…
 *  — without the surah (it is the title) and without the reciter's name (it has its own line). */
function titleDetail(t) {
  const raw = String(t.title || '').replace(/\s+/g, ' ').trim(); if (!raw) return '';
  const sm = surahMatch(raw);
  let s = sm ? raw.slice(0, sm.start) + ' ' + raw.slice(sm.end) : raw.replace(shortTitle(t), ' | ');
  // the reciter: «لفضيلة الشيخ …», «بصوت الشيخ …», «الشيخ …», or two or more words of his name together
  const name = ((reciterById(t.reciterId) || {}).name || '').replace(/^الشيخ\s+/, '');
  const words = new Set(name.split(' ').filter(w => w.length > 1).concat(['بن', 'ابن', 'آل']));
  const HON = new Set(['الشيخ', 'للشيخ', 'لفضيلة', 'فضيلة', 'بصوت', 'القارئ', 'للقارئ', 'لشيخ']);
  const tk = s.split(' '), keep = tk.map(() => true);
  for (let i = 0; i < tk.length; i++) {
    if (HON.has(tk[i])) { let k = i; while (k < tk.length && HON.has(tk[k])) k++; let e = k; while (e < tk.length && words.has(tk[e])) e++; if (e > k || k > i + 1) { for (let x = i; x < e; x++) keep[x] = false; i = e - 1; } else if (tk[i] === 'الشيخ' || tk[i] === 'للشيخ') { keep[i] = false; } }
    else if (words.has(tk[i]) && words.has(tk[i + 1] || '') && tk[i] !== 'بن') { let e = i; while (e < tk.length && words.has(tk[e])) e++; for (let x = i; x < e; x++) keep[x] = false; i = e - 1; }
  }
  s = tk.filter((_, i) => keep[i]).join(' ').replace(/\s+/g, ' ');
  const parts = s.split(/\s+[-–—]\s+|\s*[|:،]\s*/).map(x => x.trim().replace(/^(?:تلاوة|تلاوه)(?:\s+من)?$/, '').replace(/^(?:تلاوة|تلاوه)\s+(?=(?:من\s+)?(?:تراويح|صلاة|قيام|ليلة|فجرية|عشائية))/, '').replace(/^من\s+(?=تراويح|صلاة|قيام|ليلة)/, '').replace(/\s+(?:من|في|و|عام)$/, '').replace(/^(?:من|في|و)$/, '').trim()).filter(x => x.length > 1);
  const d = parts.join(' · ');
  return d && d !== shortTitle(t) ? d : '';
}
function shortTitle(t) {
  const sp = surahPhrase(t.title);
  if (sp) return sp;
  let s = String(t.title || t.surah || 'تلاوة').replace(/\s+/g, ' ').trim();
  const r = (reciterById(t.reciterId) || {}).name || '';
  const cut = s.search(/\s(?:ل|ب|لـ)?(?:فضيلة\s+)?(?:الشيخ|للشيخ|بصوت|لفضيلة|القارئ)\s|\s[-–—|]\s/);
  if (cut > 6) s = s.slice(0, cut).trim();
  if (r) { const bare = r.replace(/^الشيخ\s+/, ''); if (bare.length > 3 && s.includes(bare) && s.replace(bare, '').trim().length > 6) s = s.replace(bare, '').replace(/\s+(?:الشيخ|للشيخ|لفضيلة الشيخ)\s*$/, '').trim(); }
  const bare2 = s.replace(/^تلاوة\s+(?:من\s+)?(?=سور|من\s|تراويح|جزء|آيات)/, '').replace(/^من\s+(?=سور)/, '');
  return (bare2.length > 2 ? bare2 : s).replace(/[\s،,:\-–|]+$/, '');
}
/** «منذ ٣ أيام» from the date it was added. */
function relAgo(t) {
  const d = stamp(t); if (!d) return '';
  const days = Math.floor((Date.now() - d) / 864e5), n = toArabicNum;
  if (days < 1) return 'اليوم'; if (days < 2) return 'أمس'; if (days < 3) return 'منذ يومين'; if (days < 7) return `منذ ${n(days)} أيام`;
  const w = Math.floor(days / 7); if (days < 30) return w === 1 ? 'منذ أسبوع' : w === 2 ? 'منذ أسبوعين' : `منذ ${n(w)} أسابيع`;
  const m = Math.floor(days / 30); if (days < 365) return m === 1 ? 'منذ شهر' : m === 2 ? 'منذ شهرين' : m <= 10 ? `منذ ${n(m)} أشهر` : `منذ ${n(m)} شهرًا`;
  const y = Math.floor(days / 365); return y === 1 ? 'منذ سنة' : y === 2 ? 'منذ سنتين' : `منذ ${n(y)} سنوات`;
}
const trackImg = t => mediaUrl(t.image || (t.video && t.video.poster) || (reciterById(t.reciterId) || {}).image) || IMG_FALLBACK;
const canDownload = t => site().allowDownloads !== false && t.downloadable !== false;

function appUpdated() {
  let key = 'bzReloaded'; try { if (sessionStorage.getItem(key) === String(S.data.rev)) return; sessionStorage.setItem(key, String(S.data.rev)); } catch {}
  const go = () => location.reload();
  const a = document.getElementById('audio');
  if (a && !a.paused) { toast('يتوفر تحديث للموقع — سيُطبَّق بعد انتهاء التلاوة', 5000); a.addEventListener('pause', go, { once: true }); a.addEventListener('ended', go, { once: true }); }
  else go();
}
async function refreshData() {
  if (document.hidden) return;
  try {
    const j = await api('data', { rev: (S.data && S.data.rev) || '' });
    if (!j || j.same || !j.site) return;
    // a new version of the site (theme) was uploaded: this page still runs the old code — reload it (not in the middle of a recitation)
    if (CFG.version && j.rev && !String(j.rev).includes('-' + CFG.version + '-')) { S.data = j; saveData(); appUpdated(); return; }
    S.data = j; saveData();
    try { navigator.serviceWorker && navigator.serviceWorker.controller && navigator.serviceWorker.controller.postMessage('bz-refresh-shell'); } catch {}
    applySite();
    render();
  } catch {}
}

/* ------------------------------------------------------------------ site chrome */
function applySite() {
  const s = site();
  document.title = s.title ? `${s.title}${s.tagline ? ' | ' + s.tagline : s.subtitle ? ' — ' + s.subtitle : ''}` : document.title;
  $('#brandTitle').textContent = s.title || '';
  $('#brandTag').textContent = s.tagline || s.subtitle || '';
  $('#heroKicker').textContent = s.subtitle || '';
  { const ht = s.heroTitle || s.title || ''; $('#heroTitle').textContent = (window.BZL && !BZL.ar ? BZL.T(ht) : ht).replace(/\s*\|\s*/g, '\n'); }
  $('#heroText').textContent = s.heroText || '';
  $('#footTitle').textContent = s.title || '';
  const f = s.footer || {};
  $('#footAbout').textContent = f.about || '';
  const links = [];
  if (f.email) links.push(`<a href="mailto:${esc(f.email)}">${icon('mail')}${esc(f.email)}</a>`);
  if (f.instagram) links.push(`<a href="${esc(safeUrl(f.instagram))}" target="_blank" rel="noopener">${icon('insta')}Instagram</a>`);
  if (f.youtube) links.push(`<a href="${esc(safeUrl(f.youtube))}" target="_blank" rel="noopener">${icon('yt')}YouTube</a>`);
  if (f.telegram) links.push(`<a href="${esc(safeUrl(f.telegram))}" target="_blank" rel="noopener">${icon('send')}Telegram</a>`);
  if (f.whatsapp) links.push(`<a href="${esc(safeUrl(/^https?:/.test(f.whatsapp) ? f.whatsapp : 'https://wa.me/' + f.whatsapp.replace(/\D/g, '')))}" target="_blank" rel="noopener">${icon('chat')}واتساب</a>`);
  if (f.x) links.push(`<a href="${esc(safeUrl(f.x))}" target="_blank" rel="noopener">${icon('x')}X</a>`);
  $('#footLinks').innerHTML = links.join('');
  $('#footCredit').textContent = f.credit ? `إعداد وتطوير: ${f.credit}` : '';
  const al = $('#adminLink');
  al.hidden = !(s.showAdminLink || window.BZ_ADMIN);
  al.href = CFG.dashboard || '/dashboard/';

  // Maintenance (signed-in dashboard staff still see the site).
  const m = s.maintenance || {};
  $('#maintenance').hidden = !(m.enabled && !window.BZ_ADMIN);
  $('#maintenanceText').textContent = m.message || '';
  if (m.enabled && window.BZ_ADMIN && !applySite.warned) { applySite.warned = true; setTimeout(() => toast('وضع الصيانة مفعّل — الزوار يرون صفحة الصيانة', 5000), 800); }

  // Announcement
  const annKey = String(s.announcement || '').slice(0, 80);
  const ann = $('#announce');
  ann.hidden = !(s.showAnnouncement && s.announcement && store.get(K.annClosed, '') !== annKey);
  $('#announceText').textContent = s.announcement || '';
  const link = $('#announceLink'); link.hidden = !s.announcementLink; if (s.announcementLink) link.href = s.announcementLink;
  $('#announceClose').onclick = () => { store.set(K.annClosed, annKey); ann.hidden = true; };
  appBanner(s); appTabs();

  // Section & feature visibility
  const live = sec('live') && (s.live || {}).enabled !== false;
  $$('[data-sec]').forEach(el => { const k = el.dataset.sec; el.hidden = k === 'live' ? !live : !sec(k); });
  balanceTiles();
  $$('[data-feature]').forEach(el => { el.hidden = !feat(el.dataset.feature); });
  const lv = s.live || {}, style = lv.homeStyle || 'stage';
  $('#liveBand').hidden = !(live && lv.showOnHome !== false && style === 'band');
  $('#liveStage').hidden = !(live && lv.showOnHome !== false && style === 'stage');
  $('#themePop').hidden = !feat('themeSwitcher');
  updateBell();
}

const THEME_BG = { dark: '#0f1d1b', light: '#f3eee3', parchment: '#efe5d2', navy: '#0b1a22', black: '#0a0a0a', stars: '#070920', dawn: '#140f2c', marble: '#f4f2ee', maroon: '#1d0a10', silver: '#16191d', sky: '#cfe6f8', nightblue: '#0e2032', turquoise: '#0b2e33', copper: '#2b1a0e' };
function setTheme(t, save = true) {
  if (!THEME_BG[t]) t = 'dark';
  document.documentElement.dataset.theme = t;
  if (save) store.set(K.theme, t);
  const m = $('meta[name="theme-color"]'); if (m && !document.documentElement.classList.contains('show-intro')) m.content = THEME_BG[t];
  $$('[data-theme-set]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeSet === t)));
}
function initIntro() {
  const root = document.documentElement, el = $('#intro');
  if (!root.classList.contains('show-intro') || !el) return;
  try { sessionStorage.setItem('bzIntro', '1'); } catch {}
  const nm = String(store.get('bzVisitorName', '') || '').trim();
  if (nm && feat('greeting')) $('.intro-sub').textContent = `أهلًا بك يا ${nm}`;
  // the opening is always dark: the phone's top bar (status bar, Safari's tint) follows it, then the theme again
  const meta = $('meta[name="theme-color"]'); if (meta) meta.content = '#070d0c';
  const done = () => {
    if (el.classList.contains('out')) return;
    el.classList.add('out');
    // the page fades in with its own colours from the first moment (no dark page that turns light at the end)
    root.classList.add('intro-leaving'); if (meta) meta.content = THEME_BG[root.dataset.theme] || meta.content;
    setTimeout(() => root.classList.remove('show-intro', 'intro-leaving'), 750);
  };
  $('#introSkip').onclick = done;
  el.addEventListener('click', done);
  document.addEventListener('keydown', done, { once: true });
  // the drawing starts once the page has finished its own start-up work (which would freeze it half-way on a phone):
  // until then the opening shows only its background, the same as the iPhone launch screen
  setTimeout(() => requestAnimationFrame(() => { root.classList.add('intro-go'); setTimeout(done, 3900); }), 0);
}

/* ------------------------------------------------------------------ track rows */
function trackRow(t, opts = {}) {
  const r = reciterById(t.reciterId) || {};
  const fav = list(K.favs).includes(String(t.id));
  const later = list(K.later).includes(String(t.id));
  const cur = S.current && String(S.current.id) === String(t.id);
  const playing = cur && !$('#audio').paused;
  void later;
  // one clear line: a short title (the reciter is under it), then the reciter, then duration · how long ago
  const title = shortTitle(t), sub = opts.hideReciter ? '' : (r.name || '');
  const meta = [trackDuration(t), relAgo(t), opts.count ? `${toArabicNum(opts.count)} استماع` : ''].filter(Boolean);
  const art = `<div class="track-art${isVideo(t) ? ' is-video' : ''}"><img src="${esc(trackImg(t))}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'">${isVideo(t) ? `<span class="vbadge">${icon('film')}</span>` : ''}</div>`;
  return `<div class="track${cur ? ' current' : ''}${playing ? ' playing' : ''}" data-id="${esc(t.id)}" title="${esc(t.title || '')}">
    <button class="hit" data-act="play" aria-label="تشغيل ${esc(t.title)}"></button>
    ${opts.rank ? `<span class="rank">${toArabicNum(opts.rank)}</span>` : ''}${art}
    <div class="track-main"><b>${esc(title)}${(c => c && !opts.inCol ? `<span class="col-tag" data-notr>${esc(colShort(c))}</span>` : '')(colOf(t))}<span class="eq"><i></i><i></i><i></i></span></b>${(d => d ? `<span class="track-d">${esc(d)}</span>` : '')(titleDetail(t))}${sub ? `<small>${esc(sub)}</small>` : ''}<span class="track-meta">${isNew(t) ? '<i class="new-dot" title="جديد"></i>' : ''}${meta.map(m => `<span>${esc(m)}</span>`).join('<span class="sep">·</span>')}${fav ? `<span class="favd">${icon('heart-f')}</span>` : ''}</span></div>
    <div class="track-side">
      <button class="pbtn" data-act="play" aria-label="${playing ? 'إيقاف مؤقت' : 'تشغيل'}">${icon(playing ? 'pause' : 'play')}</button>
      ${opts.extra || ''}
      <button class="icon-btn" data-act="more" aria-label="خيارات أخرى">${icon('dots')}</button>
    </div>
  </div>`;
}

/** «أحدث التلاوات» on the home page: a card with the reciter's picture and the surah on it. */
function trackCard(t) {
  const r = reciterById(t.reciterId) || {};
  const cur = S.current && String(S.current.id) === String(t.id), playing = cur && !$('#audio').paused;
  return `<div class="track tcard${cur ? ' current' : ''}${playing ? ' playing' : ''}" data-id="${esc(t.id)}" title="${esc(t.title || '')}">
    <button class="hit" data-act="play" aria-label="تشغيل ${esc(t.title)}"></button>
    <div class="tc-art"><img src="${esc(trackImg(t))}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'">
      ${trackDuration(t) ? `<span class="tc-dur">${esc(trackDuration(t))}</span>` : ''}${isNew(t) ? '<span class="tc-new">جديد</span>' : ''}
      <span class="tc-play">${icon(playing ? 'pause' : 'play')}</span>${(() => { const st = shortTitle(t), m = /^(تلاوة من)\s+(.+)$/.exec(st); return `<span class="tc-cap">${m ? `<span class="tc-k">${m[1]}</span><b class="tc-t">${esc(m[2])}</b>` : `<b class="tc-t">${esc(st)}</b>`}</span>`; })()}</div>
    <div class="tc-line"><small class="tc-r">${esc(r.name || '')}</small><button class="icon-btn tc-more" data-act="more" aria-label="خيارات أخرى">${icon('dots')}</button></div>${(d => d ? `<span class="tc-d">${esc(d)}</span>` : '')(titleDetail(t))}<span class="tc-a">${esc(relAgo(t))}</span>
  </div>`;
}
function bindTrackList(container, ids) {
  container.onclick = e => {
    const btn = e.target.closest('[data-act]'); const row = e.target.closest('.track');
    if (!btn || !row) return;
    const id = row.dataset.id, act = btn.dataset.act;
    if (act === 'play') {
      if (isVideo(trackById(id))) go(`watch/${id}`);
      else if (S.current && String(S.current.id) === id) togglePlay();
      else playTrack(id, { context: typeof ids === 'function' ? ids() : ids });
    } else trackAction(act, id, btn);
  };
}

function trackAction(act, id, btn) {
  const t = trackById(id); if (!t) return;
  if (act === 'fav') { toggleIn(K.favs, id, 'المفضلة'); refreshRows(); }
  else if (act === 'later') { toggleIn(K.later, id, 'استمع لاحقًا'); refreshRows(); }
  else if (act === 'queue') addToQueue(id);
  else if (act === 'playnext') { S.queue = [String(id), ...S.queue.filter(x => x !== String(id))]; setList(K.queue, S.queue); toast('ستُشغَّل بعد التلاوة الحالية'); }
  else if (act === 'share') shareTrack(t);
  else if ((act === 'download' || act === 'offline') && isVideo(t)) vDownloadSheet(t);
  else if (act === 'download') downloadTrack(t);
  else if (act === 'offline') toggleOffline(t);
  else if (act === 'playlist') addToPlaylistSheet(id);
  else if (act === 'reciter') go(`reciter/${encodeURIComponent(t.reciterId)}`);
  else if (act === 'more') moreSheet(t);
  else if (act === 'qremove') { S.queue = S.queue.filter(x => x !== String(id)); setList(K.queue, S.queue); renderLibrary(); }
  else if (act === 'qup' || act === 'qdown') {
    const i = S.queue.indexOf(String(id)), j = act === 'qup' ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < S.queue.length) { [S.queue[i], S.queue[j]] = [S.queue[j], S.queue[i]]; setList(K.queue, S.queue); renderLibrary(); }
  } else if (act === 'plremove') {
    const p = store.get(K.playlists, {}); const n = btn.dataset.pl;
    p[n] = (p[n] || []).filter(x => String(x) !== String(id)); store.set(K.playlists, p); renderLibrary();
  } else if (act === 'histremove') { setList(K.recent, list(K.recent).filter(x => x !== String(id))); renderLibrary(); }
}

function moreSheet(t) {
  const r = reciterById(t.reciterId) || {};
  const offline = list(K.offline).includes(String(t.id));
  const opts = [
    ['fav', list(K.favs).includes(String(t.id)) ? 'heart-f' : 'heart', list(K.favs).includes(String(t.id)) ? 'إزالة من المفضلة' : 'إضافة للمفضلة'],
    ['playnext', 'next', 'تشغيل بعد الحالية'],
    ['queue', 'queue', 'إضافة لقائمة الانتظار'],
    feat('playlists') && ['playlist', 'playlist', 'إضافة لقائمة تشغيل'],
    feat('listenLater') && ['later', 'clock', list(K.later).includes(String(t.id)) ? 'إزالة من «استمع لاحقًا»' : 'استمع لاحقًا'],
    feat('shareLinks') && ['share', 'share', 'مشاركة'],
    canDownload(t) && ['download', 'download', 'تنزيل الملف'],
    feat('offline') && ['offline', 'offline', offline ? 'حذف من «بدون إنترنت»' : 'حفظ للاستماع بدون إنترنت'],
    ['reciter', 'mic', `صفحة ${r.name || 'القارئ'}`],
  ].filter(Boolean);
  openSheet(t.title, `${t.description ? `<p class="hint" style="margin-bottom:12px">${esc(t.description)}</p>` : ''}<div class="row-list">${opts.map(([a, i, l]) => `<button class="opt" data-a="${a}"><span>${l}</span>${icon(i)}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; closeSheet(); trackAction(b.dataset.a, t.id, b); };
}

function toggleIn(key, id, label) {
  let a = list(key); const sid = String(id);
  if (a.includes(sid)) { a = a.filter(x => x !== sid); toast(`أُزيلت من ${label}`); }
  else { a.unshift(sid); rememberTrack(sid); toast(`أُضيفت إلى ${label}`); }
  setList(key, a); syncPlayerButtons();
}
function addToQueue(id) {
  const sid = String(id);
  if (S.queue.includes(sid)) { toast('موجودة بالفعل في قائمة الانتظار'); return; }
  S.queue.push(sid); setList(K.queue, S.queue); toast('أُضيفت إلى قائمة الانتظار');
}
function shareTrack(t) {
  const url = new URL(href(`track/${encodeURIComponent(t.id)}`), location.origin);
  const r = reciterById(t.reciterId) || {};
  share({ title: t.title, text: withName(t.title, r.name), url: url.href });
}
function downloadTrack(t) {
  if (!canDownload(t)) { toast('التنزيل غير متاح لهذه التلاوة'); return; }
  const a = document.createElement('a'); a.href = mediaUrl(t.audio); a.download = ''; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
async function toggleOffline(t) {
  if (!('caches' in window)) { toast('المتصفح لا يدعم الحفظ بدون إنترنت'); return; }
  const ids = list(K.offline), sid = String(t.id), url = mediaUrl(t.audio);
  const cache = await caches.open('cms-offline-audio-v2');
  if (ids.includes(sid)) { await cache.delete(url); setList(K.offline, ids.filter(x => x !== sid)); toast('حُذفت من «بدون إنترنت»'); refreshRows(); return; }
  toast('جارٍ حفظ التلاوة على الجهاز…', 8000);
  try {
    let r = await fetch(url, { cache: 'no-store' }).catch(() => null);
    if (!r || !r.ok) r = await fetch(url, { mode: 'no-cors', cache: 'no-store' }); // another host without CORS (e.g. the Quran CDN)
    if (!r || (!r.ok && r.type !== 'opaque')) throw 0;
    await cache.put(url, r); rememberTrack(sid); setList(K.offline, [sid, ...ids]); toast('حُفظت — يمكنك سماعها بدون إنترنت');
  } catch { toast('تعذّر حفظ الملف على الجهاز'); }
  refreshRows();
}
function refreshRows() { render(true); syncPlayerButtons(); }

/* ------------------------------------------------------------------ playlists */
function addToPlaylistSheet(id) {
  const p = store.get(K.playlists, {}); const names = Object.keys(p);
  openSheet('إضافة إلى قائمة تشغيل', `<div class="row-list">${names.map(n => `<button class="opt" data-pl="${esc(n)}"><span>${esc(n)}</span><small>${(p[n] || []).length} تلاوة</small></button>`).join('')}</div>
    <form class="form" id="newPl" style="margin-top:14px"><input type="text" id="newPlName" placeholder="اسم قائمة جديدة" maxlength="40" required><button class="btn gold">إنشاء وإضافة</button></form>`);
  const add = n => { const q = store.get(K.playlists, {}); q[n] = Array.isArray(q[n]) ? q[n] : []; if (!q[n].includes(String(id))) q[n].push(String(id)); store.set(K.playlists, q); rememberTrack(id); closeSheet(); toast(`أُضيفت إلى «${n}»`); };
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-pl]'); if (b) add(b.dataset.pl); };
  $('#newPl').onsubmit = e => { e.preventDefault(); const n = $('#newPlName').value.trim(); if (n) add(n); };
}

/* ------------------------------------------------------------------ overlays */
let lastFocus = null;
function openLayer(el) { lastFocus = document.activeElement; el.hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => { const f = el.querySelector('input,button:not([data-close]),a,[tabindex]'); (f || el.querySelector('[data-close]'))?.focus(); }, 30); }
function closeLayer(el) { if (el.hidden) return; el.hidden = true; if (el.id === 'sheet') $$('#mqBook .mq-a.sel').forEach(x => x.classList.remove('sel')); if ($$('.drawer:not([hidden]),.sheet:not([hidden]),.search-layer:not([hidden])').length === 0 && !$('#player').classList.contains('expanded')) document.body.style.overflow = ''; lastFocus?.focus?.(); }
/* «حمّل التطبيق»: the Android app, offered to Android visitors (a card once in a while, and always in the menu). */
const isAndroid = /Android/i.test(navigator.userAgent);
/** Huawei / Honor phones (many have no Google Play): by the browser's name, or by the model code Chrome reports (ELS-NX9, NOH-AN00…). */
let hwModel = false;
if (isAndroid && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['model']).then(v => { hwModel = /^[A-Z]{3}\d?-[A-Z]{1,2}\d{1,2}[A-Z]?$/.test(String(v.model || '')); }).catch(() => {});
const isHuawei = () => isAndroid && (/huawei|honor|harmonyos|hmscore|huaweibrowser/i.test(navigator.userAgent) || hwModel);
const NOPLAY = 'bzNoPlay';   // the visitor's answer: true = no Google Play on this phone (gets the APK), false = has it
function appDl(s) { const d = ((s || site() || {}).app || {}).download || {}; return d.enabled === false ? null : d; }
/** The install cards (timing set in «التحكم في التطبيق ← التحميل من الموقع»): wait, show, hide after N seconds,
 *  come back N days after closing, at most N times, on every page or the home page only. */
const cardsDone = new Set();
function installCard(key, cfg, el, onTap) {
  if (cardsDone.has(key)) return; cardsDone.add(key);
  const n = k => Number(cfg[k]) || 0;
  const count = Number(store.get(key + 'N', 0)) || 0;
  if (n('maxTimes') && count >= n('maxTimes')) return;
  if (Date.now() < (Number(store.get(key + 'Hide', 0)) || 0)) return;
  if (cfg.pages === 'home' && S.route.name !== 'home') return;
  document.body.appendChild(el);
  const out = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 500); };
  const hide = days => { if (days > 0) store.set(key + 'Hide', Date.now() + days * 864e5); out(); };
  setTimeout(function show() {
    if (!el.isConnected) return;
    const sh = $('#sheet'); if (sh && !sh.hidden) { setTimeout(show, 4000); return; }   // never on top of an open sheet
    el.classList.add('on'); store.set(key + 'N', count + 1);
    if (n('duration')) setTimeout(() => { if (el.isConnected) out(); }, n('duration') * 1000);
  }, Math.max(0, cfg.delay == null ? 3 : n('delay')) * 1000);
  el.querySelector('[data-x]').onclick = () => hide(n('closeDays'));
  if (onTap) el.querySelector('[data-go]').onclick = e => { e.preventDefault(); hide(n('tapDays')); onTap(); };
}
function appBanner(s) {
  const d = appDl(s); const dr = $('#drawerApp'); if (dr) dr.hidden = !d;
  if (APP) return;
  iosAdd(s);
  if (!d || !isAndroid || $('#appdl')) return;
  if (store.get(NOPLAY, null) === true) {   // a phone without Google Play: the APK card, as before the closed test
    const el = document.createElement('div'); el.className = 'appdl'; el.id = 'appdl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'تطبيق أندرويد');
    el.innerHTML = `<img src="${esc(window.BZ_APK_ICON || '')}" alt=""><div class="t"><b>${esc(d.title || 'تطبيقنا متاح على أندرويد')}</b><small>${esc(d.text || '')}</small></div><a class="go" href="#" data-go>تحميل</a><button class="icon-btn x" data-x aria-label="إغلاق">${icon('close')}</button>`;
    installCard('bzAppApk', d, el, appSheet);
    return;
  }
  // already asked to join: no «انضم» card — instead, once they are added, one card saying so (checked in the background)
  const me = store.get(TESTER, null);
  if (me && me.token) {
    const added = () => {
      if (store.get('bzTesterToldAdded', 0) || $('#appdl')) return;
      const el = document.createElement('div'); el.className = 'appdl'; el.id = 'appdl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'تمت إضافتك لاختبار التطبيق');
      el.innerHTML = `<img src="${esc(window.BZ_APK_ICON || '')}" alt=""><div class="t"><b>تمت إضافتك لاختبار التطبيق</b><small>نزّل التطبيق الآن من جوجل بلاي.</small></div><a class="go" href="#" data-go>قم بالتنزيل</a><button class="icon-btn x" data-x aria-label="إغلاق">${icon('close')}</button>`;
      const done = () => { store.set('bzTesterToldAdded', Date.now()); el.classList.remove('on'); setTimeout(() => el.remove(), 500); };
      el.querySelector('[data-x]').onclick = done;
      el.querySelector('[data-go]').onclick = e => { e.preventDefault(); done(); appSheet(); };
      document.body.appendChild(el);
      setTimeout(function show() { if (!el.isConnected) return; const sh = $('#sheet'); if (sh && !sh.hidden) { setTimeout(show, 4000); return; } el.classList.add('on'); }, 2500);
    };
    if (me.status === 'added') added();
    else if (Date.now() - (Number(store.get('bzTesterAsked', 0)) || 0) > 5 * 60e3) {   // at most every 5 minutes
      store.set('bzTesterAsked', Date.now());
      api('tester_status', { token: me.token }).then(j => {
        if (j && j.ok && j.status === 'added') { store.set(TESTER, { ...me, status: 'added' }); added(); }
        else if (j && j.ok && j.status === 'none') store.set(TESTER, null);
      }).catch(() => {});
    }
    return;
  }
  const el = document.createElement('div'); el.className = 'appdl'; el.id = 'appdl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'تطبيق أندرويد');
  el.innerHTML = `<img src="${esc(window.BZ_APK_ICON || '')}" alt=""><div class="t"><b>${esc(d.title || 'تطبيقنا متاح على أندرويد')}</b><small>${esc(d.text || '')}</small><small class="dl-how">على جوجل بلاي للاختبار — انضم ببريدك</small></div><a class="go" href="#" data-go>انضم</a><button class="icon-btn x" data-x aria-label="إغلاق">${icon('close')}</button>`;
  installCard('bzAppJoin', d, el, appSheet);   // a new key: those who closed the old «تحميل» card still see the new «انضم» card
}
/** iPhone Safari: how to add «بدر التلاوات» to the home screen (never inside the app itself). */
function iosAdd(s) {
  const c = (((s || site() || {}).app || {}).ios) || {};
  if (c.enabled === false || !isIOS || APP || $('#iosAdd')) return;
  const ua = navigator.userAgent, inApp = /Instagram|FBAN|FBAV|FB_IAB|Snapchat|TikTok|musical_ly|Twitter|Line\/|WhatsApp|GSA\//.test(ua) || !/Safari/.test(ua);
  const chrome = /CriOS/.test(ua), other = /FxiOS|EdgiOS|OPiOS/.test(ua);
  const shareIc = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const plusIc = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/></svg>';
  const el = document.createElement('div'); el.className = 'ios-add'; el.id = 'iosAdd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'تثبيت التطبيق على الآيفون');
  el.innerHTML = `<button class="icon-btn sm ia-x" data-x aria-label="إغلاق"><svg class="ic"><use href="#i-close"/></svg></button>
    <div class="ia-top"><img src="${esc(window.BZ_APK_ICON || '')}" alt=""><div><b>${esc(c.title || 'ثبّت «بدر التلاوات» على الآيفون')}</b>${c.text ? `<small>${esc(c.text)}</small>` : ''}</div></div>
    <ol>${inApp
      // inside Instagram, Facebook, WhatsApp… the page cannot be added to the home screen: open it in Safari first
      ? `<li><span>اضغط ⋯ أعلى الصفحة ثم «فتح في Safari» (أو «فتح في المتصفح»)</span></li><li><span>في Safari اضغط زر المشاركة ${shareIc}</span></li><li><span>اختر «إضافة إلى الشاشة الرئيسية» ${plusIc} ثم «إضافة»</span></li>`
      : chrome || other
      ? `<li><span>اضغط زر المشاركة ${shareIc} بجوار شريط العنوان${other ? ' (أو ☰ ثم «مشاركة»)' : ''}</span></li><li><span>اختر «إضافة إلى الشاشة الرئيسية» ${plusIc}</span></li><li><span>اضغط «إضافة»، ثم افتحه من أيقونته — وإن لم يظهر الخيار فافتح الموقع في Safari</span></li>`
      : `<li><span>اضغط زر المشاركة ${shareIc} أسفل Safari (أو ⋯ ثم «مشاركة»)</span></li><li><span>اختر «إضافة إلى الشاشة الرئيسية» ${plusIc}</span></li><li><span>اضغط «إضافة»، ثم افتحه من أيقونته</span></li>`}</ol>`;
  installCard('bzIosAdd', c, el);
}
function themeSheet() {
  const cur = document.documentElement.dataset.theme;
  openSheet('المظهر', `<div class="theme-grid">${$$('#themeMenu [data-theme-set]').map(b => `<button class="theme-opt${b.dataset.themeSet === cur ? ' on' : ''}" data-theme-set="${b.dataset.themeSet}">${b.innerHTML}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-theme-set]'); if (!b) return; setTheme(b.dataset.themeSet); closeLayer($('#sheet')); };
}
function shareApp() {
  const d = { title: 'بدر التلاوات', text: 'تلاوات الشيخ خالد بن سالم باوزير والمصحف والأذكار في تطبيق واحد', url: location.origin + BASE };
  if (navigator.share) navigator.share(d).catch(() => {}); else { navigator.clipboard?.writeText(d.url); toast('تم نسخ الرابط'); }
}
/** App mode: the bottom tabs chosen in the dashboard («التحكم في التطبيق»), then «القائمة». */
function appTabs() {
  if (!APP) return;
  const defs = { home: ['', 'الرئيسية', 'home'], recitations: ['recitations', 'التلاوات', 'mic', 'recitations'], quran: ['mushaf', 'المصحف', 'book', 'mushaf'], adhkar: ['adhkar', 'الأذكار', 'beads', 'adhkar'],
    community: ['community', 'المجتمع', 'chat', 'community'], library: ['library', 'مكتبتي', 'library'], fiqh: ['fiqh', 'الفقه', 'scroll', 'fiqh'], live: ['live', 'البث', 'live', 'live'],
    maker: ['maker', 'صمّم آية', 'image', 'maker'], timeline: ['timeline', 'الخط الزمني', 'clock', 'timeline'], about: ['about', 'عن الشيخ', 'user', 'about'], prayer: [null, 'الصلاة', 'clock', 'prayer'] };
  const s = site(), want = ((s.app || {}).tabs || ['home', 'recitations', 'quran', 'adhkar', 'community']);
  const ic = n => `<span class="tb-ic"><svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg></span>`;
  const tabs = want.map(k => defs[k] ? [k, ...defs[k]] : null).filter(t => t && (!t[4] || sec(t[4])) && (t[0] !== 'live' || (s.live || {}).enabled !== false)).slice(0, 5);
  const html = tabs.map(([k, path, label, icon]) => path === null ? `<button type="button" data-tab-action="prayer">${ic(icon)}<span>${label}</span></button>` : `<a href="${href(path)}" data-route="${path || 'home'}">${ic(icon)}<span>${label}</span></a>`).join('')
    + `<button type="button" data-tab-action="menu" aria-label="القائمة">${ic('menu')}<span>القائمة</span></button>`;
  const bar = $('#tabbar'); if (bar.dataset.sig === html) return; bar.dataset.sig = html; bar.innerHTML = html;
  bar.onclick = e => { const b = e.target.closest('[data-tab-action]'); if (!b) return; if (b.dataset.tabAction === 'menu') openLayer($('#drawer')); else prayerSheet(); };
  $$('#tabbar [data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === S.route.name || (['reciter', 'collection'].includes(S.route.name) && a.dataset.route === 'recitations') || (['read', 'listen'].includes(S.route.name) && a.dataset.route === 'mushaf')));
}
/** Android: the app is in closed testing on Google Play — the visitor leaves the e-mail of their Play account, we add it
 *  in Play Console, and this sheet then shows «تمت إضافتك» with the testing link (the link is shown from the start too). */
const PLAY_TEST = 'https://play.google.com/apps/testing/com.bawazirquran.app';
const TESTER = 'bzTester';
function appSheet() {
  const d = appDl() || {}; const ic = window.BZ_APK_ICON || '';
  const me = store.get(TESTER, null);
  const card = $('#appdl'); if (card) card.classList.remove('on');   // the small card would sit over the sheet
  const head = `<div class="dl-head">${ic ? `<img src="${esc(ic)}" alt="">` : ''}<div><b>${esc(d.title || 'تطبيق بدر التلاوات')}</b><p class="dl-note">${esc(d.text || '')}${d.version ? ` — الإصدار ${esc(d.version)}` : ''}</p></div></div>`;
  const noPlay = store.get(NOPLAY, null);
  // Huawei / Honor: ask first whether the phone has Google Play (someone who already asked to join has it)
  if (!me && noPlay === null && isHuawei()) {
    openSheet('تطبيق أندرويد', `${head}
      <div class="hw-ask"><b>هل يوجد على هاتفك متجر Google Play؟</b><small>بعض هواتف هواوي وهونر لا يوجد عليها جوجل بلاي، ولها طريقة تنزيل مختلفة.</small>
        <div class="hw-btns"><button class="btn gold lg" data-hw="yes">${icon('play')}نعم، يوجد</button><button class="btn ghost lg" data-hw="no">لا، لا يوجد</button></div></div>`);
    $$('[data-hw]').forEach(b => b.onclick = () => { store.set(NOPLAY, b.dataset.hw === 'no'); appSheet(); });
    return;
  }
  if (noPlay === true && !me) {   // no Google Play: the APK, as before the closed test
    const apk = (CFG.home || '/') + 'app.apk';   // always the newest file (the one uploaded in the dashboard)
    openSheet('تطبيق أندرويد', `${head}
      <div class="dl-actions"><a class="btn gold lg" href="${esc(safeUrl(apk))}" download="badr-al-tilawat.apk" id="dlApk">${icon('download')}تحميل ملف التطبيق (APK)</a></div>
      <p class="dl-note" style="margin-top:16px">طريقة التثبيت:</p>
      <ol class="dl-steps"><li><span>اضغط «تحميل ملف التطبيق» وانتظر حتى ينتهي التنزيل.</span></li><li><span>افتح الملف من الإشعار أو من «التنزيلات».</span></li><li><span>إن ظهرت رسالة أن التثبيت من هذا المصدر غير مسموح: اضغط «الإعدادات» وفعّل «السماح من هذا المصدر»، ثم ارجع.</span></li><li><span>اضغط «تثبيت»، ثم افتح التطبيق.</span></li></ol>
      <button class="link-btn ts-change" id="hwBack">يوجد على هاتفي جوجل بلاي</button>`);
    const a = $('#dlApk'); if (a) a.onclick = () => { try { track('page', { pageLabel: 'تحميل تطبيق أندرويد (بدون جوجل بلاي)' }); } catch {} };
    $('#hwBack').onclick = () => { store.set(NOPLAY, false); const c = $('#appdl'); if (c) c.remove(); appSheet(); };
    return;
  }
  const linkBtn = (gold) => `<a class="btn ${gold ? 'gold' : 'ghost'} lg" href="${PLAY_TEST}" target="_blank" rel="noopener" id="tsLink">${icon('play')}رابط الاختبار على جوجل بلاي</a>`;
  const steps = `<ol class="dl-steps"><li><span>افتح رابط الاختبار، واضغط «<bdi dir="ltr">Become a tester</bdi>» (أصبح مختبِرًا).</span></li><li><span>اضغط «<bdi dir="ltr">Download it on Google Play</bdi>»، ثم «تثبيت».</span></li><li><span>إن كان عندك التطبيق من ملف APK سابق: احذفه أولًا ثم ثبّته من جوجل بلاي.</span></li></ol>`;
  const state = !me ? `
      <form class="ts-form" id="tsForm" novalidate>
        <label for="tsEmail">اكتب بريدك (Gmail) المسجّل على جوجل بلاي ليصل إليك التطبيق للاختبار</label>
        <details class="ts-help"><summary>كيف أعرف بريدي على جوجل بلاي؟</summary><div class="ts-how">
          <figure><img src="${esc((CFG.theme || '') + 'assets/img/help/gplay-email-1.webp?v=1')}" alt="" width="735" height="660" loading="lazy"><figcaption><b>١</b>افتح متجر Google Play، واضغط على صورة حسابك في أعلى الشاشة.</figcaption></figure>
          <figure><img src="${esc((CFG.theme || '') + 'assets/img/help/gplay-email-2.webp?v=1')}" alt="" width="735" height="660" loading="lazy"><figcaption><b>٢</b>بريدك مكتوب تحت اسمك، انسخه كما هو. وإن كان على هاتفك أكثر من حساب، فاختر الحساب الذي تنزّل به التطبيقات.</figcaption></figure>
        </div></details>
        <input id="tsEmail" type="email" dir="ltr" inputmode="email" autocomplete="email" placeholder="name@gmail.com" required>
        <button class="btn gold lg" type="submit">${icon('send')}إرسال</button>
        <p class="ts-msg" id="tsMsg" role="status"></p>
      </form>`
    : me.status === 'added' ? `
      <div class="ts-state ok"><b>تمت إضافتك للاختبار ✓</b><span dir="ltr">${esc(me.email)}</span></div>
      <div class="dl-actions">${linkBtn(true)}</div>${steps}`
    : `
      <div class="ts-state wait"><b>تم استلام بريدك — انتظر حتى تتم إضافتك</b><span dir="ltr">${esc(me.email)}</span><small>سيظهر لك هنا «تمت إضافتك» فور إضافتك، ثم افتح رابط الاختبار.</small></div>
      <button class="link-btn ts-change" id="tsChange">تغيير البريد</button>`;
  openSheet('تطبيق أندرويد', `<div class="dl-head">${ic ? `<img src="${esc(ic)}" alt="">` : ''}<div><b>${esc(d.title || 'تطبيق بدر التلاوات')}</b><p class="dl-note">التطبيق الآن على جوجل بلاي في مرحلة الاختبار.</p></div></div>
    ${state}
    ${me && me.status === 'added' ? '' : `<div class="ts-link"><p class="dl-note">رابط الاختبار:</p>${linkBtn(false)}<p class="dl-note">إذا ظهرت لك رسالة أنك غير مؤهل أو لا يمكنك الانضمام، فلم تتم إضافتك بعد — انتظر قليلًا ثم افتح الرابط مرة أخرى.</p></div>`}
    ${isAndroid ? '' : '<p class="dl-note" style="margin-top:14px">التطبيق لأجهزة أندرويد. على الآيفون: أضف الموقع إلى الشاشة الرئيسية من Safari.</p>'}`);
  const f = $('#tsForm');
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const em = $('#tsEmail').value.trim(), msg = $('#tsMsg'), btn = f.querySelector('button');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { msg.textContent = 'اكتب بريدًا صحيحًا، مثل name@gmail.com'; msg.className = 'ts-msg bad'; return; }
    btn.disabled = true; msg.textContent = 'جارٍ الإرسال…'; msg.className = 'ts-msg';
    try {
      const fd = new FormData(); fd.append('email', em); fd.append('name', String(store.get(NAME_KEY, '') || ''));
      const j = await api('tester_join', {}, { method: 'POST', body: fd });
      if (!j.ok) throw j;
      store.set(TESTER, { token: j.token, email: j.email, status: j.status });
      try { track('page', { pageLabel: 'طلب الانضمام لاختبار التطبيق' }); } catch {}
      appSheet();
    } catch (er) { btn.disabled = false; msg.className = 'ts-msg bad'; msg.textContent = er && er.error === 'too_many' ? 'محاولات كثيرة — حاول بعد قليل.' : 'تعذّر الإرسال — تحقق من الاتصال وحاول مرة أخرى.'; }
  };
  const ch = $('#tsChange'); if (ch) ch.onclick = () => { store.set(TESTER, null); appSheet(); };
  const l = $('#tsLink'); if (l) l.onclick = () => { try { track('page', { pageLabel: 'فتح رابط اختبار التطبيق' }); } catch {} };
  // waiting: ask whether we were added (each time the sheet opens)
  if (me && me.status !== 'added' && me.token && !appSheet.asking) {
    appSheet.asking = true;
    api('tester_status', { token: me.token }).then(j => {
      if (j && j.ok && j.status === 'added') { store.set(TESTER, { ...me, status: 'added' }); if (!$('#sheet').hidden && $('.ts-state.wait')) appSheet(); }
      else if (j && j.ok && j.status === 'none') { store.set(TESTER, null); if ($('.ts-state.wait')) appSheet(); }
    }).catch(() => {}).finally(() => { appSheet.asking = false; });
  }
}
function openSheet(title, html) { $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = html; $('#sheetBody').onclick = null; openLayer($('#sheet')); }
function closeSheet() { closeLayer($('#sheet')); }
['#drawer', '#sheet', '#searchLayer'].forEach(sel => {
  const el = $(sel);
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) closeLayer(el); });
});

/* ------------------------------------------------------------------ router */
function parseRoute() {
  // Old links (#/maker) become clean URLs (/maker).
  if (/^#\/./.test(location.hash)) history.replaceState(null, '', href(location.hash.slice(2)));
  else if (location.hash === '#/') history.replaceState(null, '', BASE);
  let path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname.replace(/^\//, '');
  path = decodeURIComponent(path).replace(/\/+$/, '');
  const [name, ...rest] = path.split('/');
  return { name: name || 'home', arg: rest.join('/') };
}
const ROUTE_LABEL = { collection: 'مجموعة', watch: 'تلاوة مرئية', clip: 'اصنع مقطعًا', community: 'المجتمع', read: 'اقرأ واستمع', listen: 'القرآن كاملًا', about: 'عن الشيخ', timeline: 'الخط الزمني', maker: 'صانع التصاميم', home: 'الرئيسية', recitations: 'التلاوات', reciter: 'القارئ', live: 'البث المباشر', mushaf: 'المصحف', adhkar: 'الأذكار', fiqh: 'الفقه', library: 'مكتبتي', mosques: 'بيوت الله' };
function onRoute() {
  // going to another page (the tab bar, a link…) while the full-screen player is open: it folds down by itself
  if ($('#player') && $('#player').classList.contains('expanded')) expandPlayer(false);
  let r = parseRoute();
  if (r.name === 'track' && isVideo(trackById(r.arg))) { history.replaceState(null, '', href(`watch/${encodeURIComponent(r.arg)}`)); r = { name: 'watch', arg: r.arg }; }
  if (r.name === 'track') { const t = trackById(r.arg); history.replaceState(null, '', BASE); r = { name: 'home', arg: '' }; if (t) setTimeout(() => playTrack(t.id, { context: sortTracks(tracksOf(t.reciterId), 'new').map(x => x.id), autoplay: false, open: true }), 300); }
  const valid = ['home', 'recitations', 'reciter', 'collection', 'live', 'mushaf', 'adhkar', 'fiqh', 'library', 'maker', 'timeline', 'about', 'read', 'listen', 'watch', 'clip', 'community', 'mosques'];
  if (!valid.includes(r.name)) r = { name: 'home', arg: '' };
  const secMap = { community: 'community', read: 'mushaf', listen: 'mushaf', about: 'about', timeline: 'timeline', maker: 'maker', recitations: 'recitations', reciter: 'recitations', collection: 'recitations', watch: 'recitations', clip: 'recitations', mushaf: 'mushaf', adhkar: 'adhkar', fiqh: 'fiqh', live: 'live', mosques: 'mosques' };
  const blocked = (secMap[r.name] && !sec(secMap[r.name])) || (r.name === 'live' && (site().live || {}).enabled === false);
  if (blocked) r = { name: 'home', arg: '' };
  if (r.name === 'reciter' && !reciterById(r.arg)) r = { name: 'recitations', arg: '' };
  if (r.name === 'collection' && !colShown().some(c => c.id === r.arg)) r = { name: 'recitations', arg: '' };
  if (r.name === 'listen' && (!QF() || !QFS().length)) r = { name: 'mushaf', arg: '' };   // no whole-Quran reciter shown (all hidden)
  if ((r.name === 'watch' || r.name === 'clip') && !isVideo(trackById(r.arg))) r = { name: 'recitations', arg: '' };
  const prev = S.route.name;
  S.route = r;
  $$('.view').forEach(v => { v.hidden = v.dataset.view !== r.name; });
  $$('[data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === r.name || (['reciter', 'collection', 'watch', 'clip'].includes(r.name) && a.dataset.route === 'recitations') || (['read', 'listen'].includes(r.name) && a.dataset.route === 'mushaf')));
  $$('.mf-tabs [data-tab]').forEach(a => a.setAttribute('aria-selected', String(a.dataset.tab === r.name)));
  $$('.mf-tabs [data-tab="listen"]').forEach(a => { a.hidden = !QF() || !QFS().length; });
  $$('.drawer-nav a').forEach(a => a.classList.toggle('active', new URL(a.href).pathname === href(r.name === 'home' ? '' : r.name)));
  closeLayer($('#drawer'));
  if (APP) { const t = $('#appTitle'); if (t) t.textContent = r.name === 'home' ? 'بدر التلاوات' : (ROUTE_LABEL[r.name] || 'بدر التلاوات'); if (prev && prev !== r.name) window.scrollTo(0, 0); }
  if (prev === 'live' && r.name !== 'live') stopLive();
  if (prev === 'watch' && r.name !== 'watch') { vSaveResume(true); vEl().pause(); }
  if (prev === 'clip' && r.name !== 'clip' && window.BZClip) window.BZClip.hide();
  if (prev === 'maker' && r.name !== 'maker' && window.BZMaker) window.BZMaker.hide();
  if (prev === 'read' && r.name !== 'read') readStop();
  if (prev === 'mushaf' && r.name !== 'mushaf' && MQ.g) mqStop();
  if (prev === 'home' && r.name !== 'home' && stage.loaded) { stageMute(); stageCmd('pauseVideo'); }
  render();
  if (prev !== r.name || r.name === 'reciter' || r.name === 'collection' || r.name === 'watch' || r.name === 'clip' || r.name === 'community') window.scrollTo({ top: 0, behavior: prev === r.name ? 'smooth' : 'auto' });
  if (r.name !== 'home') $('#main').focus({ preventScroll: true });
  const label = r.name === 'reciter' ? `القارئ — ${(reciterById(r.arg) || {}).name || ''}` : r.name === 'collection' ? `مجموعة — ${(colShown().find(c => c.id === r.arg) || {}).name || ''}` : ROUTE_LABEL[r.name];
  track('page', { pageLabel: label });
}

function render(soft = false) {
  if (!S.data) return;
  const n = S.route.name;
  if (n === 'home') renderHome();
  else if (n === 'recitations') renderRecitations();
  else if (n === 'reciter') renderReciter(S.route.arg);
  else if (n === 'collection') renderCollection(S.route.arg);
  else if (n === 'library') renderLibrary();
  else if (n === 'mosques' && !soft) { if (!MSQ.pos) mqLocate().then(() => S.route.name === 'mosques' && renderMosques()); renderMosques(); }
  else if (n === 'listen') renderListen();
  else if (n === 'watch') renderWatch(S.route.arg);
  else if (n === 'clip' && !soft) loadClip().then(() => S.route.name === 'clip' && window.BZClip && window.BZClip.show(S.route.arg));
  else if (!soft) {
    if (n === 'live') renderLive();
    else if (n === 'mushaf') renderMushaf();
    else if (n === 'adhkar') renderAdhkar();
    else if (n === 'fiqh') renderFiqh();
    else if (n === 'maker' && window.BZMaker) window.BZMaker.show();
    else if (n === 'timeline') renderTimeline();
    else if (n === 'about') renderAbout();
    else if (n === 'read') renderRead(S.route.arg);
  }
  if (n === 'community' && window.BZCommunity && !soft) window.BZCommunity.show(S.route.arg);
}

/* ------------------------------------------------------------------ the whole Quran, surah after surah (Sheikh Badr) */
const MEDINAN = new Set([2, 3, 4, 5, 8, 9, 13, 22, 24, 33, 47, 48, 49, 55, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 76, 98, 99, 110]);
const QDUR = 'bzQuranDur';
const QF = () => (S.data && S.data.quranFull && S.data.quranFull.base) ? S.data.quranFull : null;
const quranReciter = () => { const q = QF(); return (q && (reciterById(q.id) || reciters().find(r => /بدر/.test(r.name) && /التركي/.test(r.name)))) || null; };
const quranImg = () => mediaUrl((quranReciter() || {}).image) || IMG_FALLBACK;
/** Every whole-Quran recording (Sheikh Badr first, then the ones added in the dashboard). */
const QFS = () => { const l = S.data && Array.isArray(S.data.quranFulls) ? S.data.quranFulls : null; if (l) return l; /* an empty list: every reciter is hidden */ const q = QF(); return q ? [{ id: q.id, name: q.name, src: 'mp3', pat: q.base + '{s}.mp3', pad: 3, dur: q.dur, builtin: true }] : []; };
const qfById = id => QFS().find(r => r.id === id) || null;
const qfCur = () => qfById(QS.rid) || QFS()[0] || null;
const qfJuz = q => !!q && q.src === 'yt' && q.ytKind === 'juz';
const qfNums = q => !q ? [] : q.src === 'files' ? Object.keys(q.files || {}).map(Number).filter(n => n >= 1 && n <= 114).sort((x, y) => x - y) : Array.isArray(q.only) && q.only.length ? q.only.map(Number).filter(n => n >= 1 && n <= 114).sort((x, y) => x - y) : Array.from({ length: qfJuz(q) ? 30 : 114 }, (_, i) => i + 1);
const quranIds = (q = qfCur()) => qfNums(q).map(n => `quran-${q.id}-${n}`);
const qfDurKey = id => (id === 'badr' ? QDUR : `${QDUR}:${id}`);
const qfPic = q => (q ? (mediaUrl(q.image) || (q.builtin ? mediaUrl((quranReciter() || {}).image) : '')) : '');
const qfInitial = q => (String((q && q.name) || '').replace(/^(الشيخ|القارئ)\s+/, '').trim().charAt(0) || 'ق');
const qfAvatar = (q, cls = '') => { const p = qfPic(q); return p ? `<img class="qf-av ${cls}" src="${esc(p)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;qf-av qf-ini ${cls}&quot;>${esc(qfInitial(q))}</span>'">` : `<span class="qf-av qf-ini ${cls}">${esc(qfInitial(q))}</span>`; };
const qfCountLabel = q => { if (qfJuz(q)) return '٣٠ جزءًا'; const n = qfNums(q).length; return n === 1 ? 'سورة واحدة' : n === 2 ? 'سورتان' : `${toArabicNum(n)} ${n <= 10 ? 'سور' : 'سورة'}`; };
/* «بصمة الصوت»: every reciter has his own tone and his own wave (drawn from his id, so it never changes); the gold part is what was heard */
const QF_TONES = ['#2f8a64', '#9a3a4c', '#3a62a0', '#9a7a32', '#6a4aa0', '#2a8a8a', '#a0582e', '#5e8a2e'];
const qfHash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const qfTone = q => { const i = QFS().findIndex(x => q && x.id === q.id); return QF_TONES[(i < 0 ? qfHash((q && q.id) || '') : i) % QF_TONES.length]; };
function qfWave(seed, p = 0, k = 48) {
  let h = qfHash(seed) || 1, o = '';
  const ph = (h % 100) / 30, sp = 2.6 + (h % 7) / 4;
  for (let i = 0; i < k; i++) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const v = 22 + 78 * Math.abs(Math.sin(i / sp + ph)) * (0.45 + ((h >>> 9) % 100) / 180);
    o += `<i${p && (i + 0.5) / k <= p ? ' class="p"' : ''} style="height:${Math.min(100, Math.round(v))}%"></i>`;
  }
  return o;
}
const qfWaveFill = (el, p) => { if (!el) return; const b = el.children, n = Math.round(p * b.length); if (el._n === n) return; el._n = n; for (let i = 0; i < b.length; i++) b[i].classList.toggle('p', i < n); };
/** How far into this reciter's mushaf you are (0–1), the surah you stopped at, and its time. */
function qfProg(q) {
  const now = qfNowId(), id = now && now.startsWith(`quran-${q.id}-`) ? now : qfLast(q);
  if (!id) return { p: 0, id: '' };
  const ids = quranIds(q), i = ids.indexOf(id), r = (store.get(K.resume, {}) || {})[id] || {};
  const live = id === now && !YTS.on && S.current && String(S.current.id) === id, a = audio();
  const time = live ? a.currentTime || 0 : r.time || 0, dur = live ? a.duration || r.dur || 0 : r.dur || 0;
  return { p: i < 0 ? 0 : Math.min(1, (i + (dur ? Math.min(1, time / dur) : 0)) / ids.length), id, time };
}
const qfJuzOfSurah = n => juzOf(SURAH_PAGE[n - 1]);
function quranTrack(id) {
  const m = /^quran-([a-z0-9_-]+)-(\d{1,3})$/.exec(String(id || '')); if (!m) return null;
  const q = qfById(m[1]); if (!q) return null;
  const s = Number(m[2]), juz = qfJuz(q);
  if (s < 1 || s > (juz ? 30 : 114)) return null;
  if (Array.isArray(q.only) && q.only.length && !juz && !q.only.map(Number).includes(s)) return null; // a recording without this surah
  let audio = '';
  if (q.src === 'files') { audio = (q.files || {})[s] || ''; if (!audio) return null; }
  else if (q.src !== 'yt') audio = String(q.pat || '').replace('{s}', String(s).padStart(q.pad || 3, '0'));
  const rc = q.builtin ? (quranReciter() || {}) : {}, title = juz ? `الجزء ${toArabicNum(s)}` : `سورة ${SURAHS[s - 1]}`;
  return { id: `quran-${q.id}-${s}`, qid: q.id, num: s, reciterId: rc.id || q.id, reciterName: q.name, title, surah: juz ? title : SURAHS[s - 1], surahNumber: juz ? 0 : s,
    audio, image: q.image || rc.image || '', durationSec: [Number((q.dur || {})[s]), Number((store.get(qfDurKey(q.id), {}) || {})[s])].find(x => x > 20) || 0,
    downloadable: q.src !== 'yt', quran: true, yt: q.src === 'yt' ? { list: q.yt, index: s - 1 } : null };
}
const QS = { rid: '', filter: 'all', select: false, picked: new Set(), run: false, stop: false, cur: '', pct: 0, done: 0, total: 0 };
const YTS = { p: null, qid: '', list: '', ctx: [], cur: '', idx: -1, on: false, playing: false, lock: 0, saveT: 0 };
const QQ_KEY = 'bzQuranQueue'; // surahs still waiting to be saved (survives closing the app)
const qfSaved = (q = qfCur()) => new Set(list(K.offline).filter(id => q && id.startsWith(`quran-${q.id}-`)));
/** Save one surah to the device. Reads the stream when the host allows it (for a % bar), else stores the file as-is. */
async function qfSave(t, onPct) {
  const url = mediaUrl(t.audio), cache = await caches.open('cms-offline-audio-v2');
  let r = await fetch(url, { cache: 'no-store' }).catch(() => null);
  if (r && r.ok && r.body) {
    const total = Number(r.headers.get('content-length')) || 0;
    const [keep, watch] = r.body.tee();
    const put = cache.put(url, new Response(keep, { headers: { 'Content-Type': r.headers.get('content-type') || 'audio/mpeg', ...(total ? { 'Content-Length': String(total) } : {}) } }));
    const rd = watch.getReader(); let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; if (total) onPct(got / total); if (QS.stop) { rd.cancel().catch(() => {}); throw new Error('stopped'); } }
    await put;
  } else {
    r = await fetch(url, { mode: 'no-cors', cache: 'no-store' }); // the Quran CDN without CORS: kept whole, no progress
    if (!r || (!r.ok && r.type !== 'opaque')) throw new Error('net');
    await cache.put(url, r);
  }
  setList(K.offline, [t.id, ...list(K.offline).filter(x => x !== t.id)]);
}
/** Queue surahs for saving, one after the other. */
function qfDownload(ids) {
  if (!('caches' in window)) { toast('المتصفح لا يدعم الحفظ بدون إنترنت'); return; }
  const saved = qfSaved(), q = [...new Set([...(store.get(QQ_KEY, []) || []), ...ids])].filter(id => !saved.has(id) && quranTrack(id));
  if (!q.length) { toast('هذه السور محفوظة على جهازك بالفعل'); return; }
  store.set(QQ_KEY, q);
  if (!QS.run) qfRun(); else qfBar();
}
async function qfRun() {
  if (QS.run) return; QS.run = true; QS.stop = false; QS.done = 0; QS.total = (store.get(QQ_KEY, []) || []).length;
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {}
  while (!QS.stop) {
    const q = store.get(QQ_KEY, []) || []; if (!q.length) break;
    const id = q[0], t = quranTrack(id); QS.cur = id; QS.pct = 0; qfBar();
    try { if (t) await qfSave(t, p => { QS.pct = p; qfBar(); }); store.set(QQ_KEY, (store.get(QQ_KEY, []) || []).filter(x => x !== id)); QS.done++; }
    catch (e) { if (QS.stop) break; toast(`تعذّر حفظ ${t ? t.title : 'السورة'} — تحقق من الاتصال، ثم اضغط «استكمال»`, 5000); QS.stop = true; break; }
    if (S.route.name === 'listen') renderListen();
  }
  const left = (store.get(QQ_KEY, []) || []).length;
  QS.run = false; QS.cur = '';
  if (!left && QS.done) toast(QS.done > 1 ? `حُفظت ${toArabicNum(QS.done)} سورة — تعمل الآن دون إنترنت` : 'حُفظت السورة — تعمل الآن دون إنترنت', 4000);
  qfBar(); if (S.route.name === 'listen') renderListen();
}
function qfBar() {
  const bar = $('#qfDlBar'); if (!bar) return;
  const left = (store.get(QQ_KEY, []) || []).length;
  if (!QS.run && !left) { bar.hidden = true; return; }
  bar.hidden = false;
  if (QS.run) {
    const t = quranTrack(QS.cur);
    $('#qfDlT').textContent = `جارٍ الحفظ: ${t ? t.title : ''}${QS.pct ? ` — ${toArabicNum(Math.round(QS.pct * 100))}٪` : ''}`;
    $('#qfDlS').textContent = `تبقّى ${toArabicNum(left)} سورة · يمكنك متابعة الاستماع أثناء الحفظ`;
    $('#qfDlP').style.width = `${QS.total ? 100 * (QS.done + QS.pct) / Math.max(QS.total, QS.done + left) : 0}%`;
    $('#qfDlBtn').textContent = 'إيقاف'; $('#qfDlBtn').onclick = () => { QS.stop = true; };
  } else {
    $('#qfDlT').textContent = 'توقّف الحفظ'; $('#qfDlS').textContent = `تبقّى ${toArabicNum(left)} سورة لم تُحفظ بعد`; $('#qfDlP').style.width = '0';
    $('#qfDlBtn').textContent = 'استكمال'; $('#qfDlBtn').onclick = () => qfRun();
  }
}
async function qfDlSheet() {
  const saved = qfSaved(), ids = quranIds(), amma = ids.filter(id => Number(id.split('-').pop()) >= 78), left = (store.get(QQ_KEY, []) || []).length;
  let used = '';
  try { const e = navigator.storage && await navigator.storage.estimate(); if (e && e.usage) used = ` · المساحة المستخدمة ${toArabicNum((e.usage / 1048576).toFixed(0))} ميجا`; } catch {}
  const opt = (a, i, l, sub) => `<button class="opt" data-a="${a}"><span><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</span>${icon(i)}</button>`;
  openSheet('تحميل للاستماع دون إنترنت', `<p class="hint" style="margin-bottom:12px">المحفوظ على جهازك: ${toArabicNum(saved.size)} من ١١٤ سورة${used}</p><div class="row-list">
    ${saved.size < 114 ? opt('all', 'download', 'تحميل القرآن الكريم كاملًا', `${toArabicNum(114 - saved.size)} سورة · الحجم كبير، يُفضَّل الاتصال بشبكة Wi-Fi`) : ''}
    ${amma.some(id => !saved.has(id)) ? opt('amma', 'download', 'تحميل جزء عمّ', 'من سورة النبأ إلى سورة الناس · ٣٧ سورة') : ''}
    ${ids.slice(0, 5).some(id => !saved.has(id)) ? opt('first', 'download', 'تحميل أول خمس سور', 'الفاتحة والبقرة وآل عمران والنساء والمائدة') : ''}
    ${opt('pick', 'check', 'اختيار سور معيّنة', 'حدّد السور التي تريدها ثم اضغط «تحميل»')}
    ${left && !QS.run ? opt('resume', 'download', 'استكمال الحفظ المتوقف', `${toArabicNum(left)} سورة متبقية`) : ''}
    ${saved.size ? opt('clear', 'trash', 'حذف السور المحفوظة', 'لتوفير مساحة على جهازك') : ''}</div>`);
  $('#sheetBody').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; closeSheet();
    if (a === 'all') qfDownload(ids); else if (a === 'amma') qfDownload(amma); else if (a === 'first') qfDownload(ids.slice(0, 5));
    else if (a === 'pick') { QS.select = true; QS.picked.clear(); renderListen(); }
    else if (a === 'resume') qfRun();
    else if (a === 'clear') { const c = await caches.open('cms-offline-audio-v2'); for (const id of saved) { const t = quranTrack(id); if (t) await c.delete(mediaUrl(t.audio)); } setList(K.offline, list(K.offline).filter(x => !saved.has(x))); toast('حُذفت السور المحفوظة'); renderListen(); }
  };
}
function qfMore(id) {
  const t = quranTrack(id); if (!t) return; const sv = qfSaved().has(id);
  const opt = (a, i, l) => `<button class="opt" data-a="${a}"><span>${l}</span>${icon(i)}</button>`;
  openSheet(t.title, `<div class="row-list">${opt('rep', 'repeat', t.surahNumber ? 'تكرار هذه السورة' : 'تكرار هذا الجزء')}${t.yt ? '' : opt('next', 'next', 'تشغيل بعد الحالية') + opt('queue', 'queue', 'إضافة إلى قائمة الانتظار') + opt('pl', 'playlist', 'إضافة إلى قائمة تشغيل')}${canDownload(t) ? opt('dl', sv ? 'trash' : 'download', sv ? 'حذف من الجهاز' : 'حفظ للاستماع دون إنترنت') : ''}${sec('mushaf') && t.surahNumber ? opt('mushaf', 'book', 'اقرأها في المصحف') : ''}${opt('share', 'share', 'مشاركة')}</div>`);
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; closeSheet();
    if (a === 'rep') { S.repeat = 'one'; S.repDone = 0; syncPlayerButtons(); if (qfNowId() !== id) playTrack(id, { context: quranIds(qfById(t.qid)) }); toast(`ستُكرَّر ${t.title}`); renderListen(); }
    else if (a === 'next') { S.queue = [id, ...S.queue.filter(x => x !== id)]; setList(K.queue, S.queue); toast('ستُشغَّل بعد التلاوة الحالية'); }
    else if (a === 'queue') addToQueue(id); else if (a === 'pl') addToPlaylistSheet(id);
    else if (a === 'dl') { if (qfSaved().has(id)) toggleOffline(t); else qfDownload([id]); }
    else if (a === 'mushaf') mqFollowOpen(t);
    else if (a === 'share') share({ title: t.title, text: `${t.title} — ${t.reciterName} · القرآن الكريم كاملًا`, url: new URL(href(`listen/${t.qid}`), location.origin).href });
  };
}
/** The whole-Quran track playing now (site player or the YouTube player), and whether it is playing. */
const qfNowId = () => (YTS.cur && YTS.on ? YTS.cur : (S.current && S.current.quran ? String(S.current.id) : ''));
const qfNowPlaying = () => (YTS.cur && YTS.on ? YTS.playing : !!(S.current && S.current.quran) && !audio().paused);
/** The surah listened to most recently (one reciter, or all of them). */
function qfLast(q) {
  const res = store.get(K.resume, {}) || {}, pre = q ? `quran-${q.id}-` : 'quran-';
  return Object.keys(res).filter(id => id.startsWith(pre) && res[id] && res[id].time > 10 && quranTrack(id)).sort((a, b) => (res[b].at || 0) - (res[a].at || 0))[0] || '';
}
/** «اختر القارئ»: more than one reciter — a row for each one with his wave, or (while searching) one surah in every voice. */
function renderQfLib() {
  const all = QFS(), now = qfNowId(), playing = qfNowPlaying(), inp = $('#qfLibQ'), qq = norm(inp.value.trim());
  if (!inp.dataset.on) { inp.dataset.on = '1'; inp.oninput = () => { QS.libS = 0; renderQfLib(); }; }
  const g = $('#qfGrid'), chips = $('#qfLibS'), lbl = $('#qfLibL');
  const pl = on => `<span class="qf-vp-pl" data-play>${icon(on ? 'pause' : 'play')}</span>`;
  let html;
  if (qq) {
    const n0 = Number(qq.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))), hits = SURAHS.map((x, i) => i + 1).filter(n => (n0 && n === n0) || norm(SURAHS[n - 1]).includes(qq.replace(/^سوره\s*/, ''))).slice(0, 8);
    if (!hits.length) { chips.hidden = true; lbl.textContent = 'لا توجد سورة بهذا الاسم'; g.innerHTML = ''; g.dataset.sig = ''; return; }
    const sn = hits.includes(QS.libS) ? QS.libS : hits[0];
    chips.hidden = hits.length < 2;
    chips.innerHTML = hits.map(n => `<button class="chip${n === sn ? ' active' : ''}" data-s="${n}">${esc(SURAHS[n - 1])}</button>`).join('');
    chips.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { QS.libS = Number(b.dataset.s); renderQfLib(); } };
    lbl.textContent = `سورة ${SURAHS[sn - 1]} · اختر بصوت مَن تسمعها`;
    html = all.map(q => {
      const juz = qfJuz(q), n = juz ? qfJuzOfSurah(sn) : sn, id = `quran-${q.id}-${n}`, t = quranTrack(id);
      if (!t) return '';
      const on = id === now, sub = juz ? `الجزء ${toArabicNum(n)} (فيه السورة)` : t.durationSec ? fmt(t.durationSec) : qfCountLabel(q);
      return `<button class="qf-res${on ? ' on' : ''}" data-id="${esc(id)}" data-q="${esc(q.id)}" style="--qh:${qfTone(q)}">${qfAvatar(q)}<span class="qf-vp-t"><b>${esc(q.name.replace(/^الشيخ\s+/, ''))}</b><small>${esc(sub)}</small></span><span class="qf-wave sm" aria-hidden="true">${qfWave(q.id + ':' + n, 0, 22)}</span>${pl(on && playing)}</button>`;
    }).join('') || '<p class="muted small">هذه السورة غير متاحة عند القرّاء.</p>';
  } else {
    chips.hidden = true; lbl.textContent = 'اختر القارئ';
    html = all.map(q => {
      const pr = qfProg(q), lt = quranTrack(pr.id), mine = !!(now && now.startsWith(`quran-${q.id}-`));
      const sub = mine && playing ? `يُشغَّل الآن · ${lt ? lt.title : ''}` : lt ? `وصلت إلى ${lt.title}${pr.time ? `، ${fmt(pr.time)}` : ''}` : qfCountLabel(q);
      return `<a class="qf-vp${mine ? ' on' : ''}${q.featured ? ' fav' : ''}" href="${esc(href(`listen/${q.id}`))}" data-q="${esc(q.id)}" style="--qh:${qfTone(q)}">
        <span class="qf-vp-top">${qfAvatar(q)}<span class="qf-vp-t"><b>${esc(q.name)}</b><small>${q.featured ? '<span class="qf-pill">مميّز</span> ' : ''}${esc(sub)}</small></span>${pl(mine && playing)}</span>
        <span class="qf-wave" data-w="${esc(q.id)}" aria-hidden="true">${qfWave(q.id, pr.p)}</span></a>`;
    }).join('');
  }
  if (g.dataset.sig !== html) { g.dataset.sig = html; g.innerHTML = html; }
  g.onclick = e => {
    const res = e.target.closest('.qf-res');
    if (res) { const q = qfById(res.dataset.q), id = res.dataset.id; if (id === now) qfToggle(); else playTrack(id, { context: quranIds(q) }); setTimeout(renderQfLib, 60); return; }
    const a = e.target.closest('[data-q]'); if (!a) return; e.preventDefault();
    const q = qfById(a.dataset.q); if (!q) return;
    if (e.target.closest('[data-play]')) {
      const mine = now && now.startsWith(`quran-${q.id}-`), last = qfLast(q), ids = quranIds(q);
      if (mine) qfToggle(); else if (last) playTrack(last, { context: ids }); else { S.shuffle = false; playTrack(ids[0], { context: ids, from0: true }); }
      setTimeout(renderQfLib, 60); return;
    }
    go(`listen/${q.id}`);
  };
}
function qfToggle() { if (YTS.cur && YTS.on) ytToggle(); else togglePlay(); }
function renderListen() {
  const all = QFS(); if (!all.length) return;
  const arg = S.route.name === 'listen' ? S.route.arg : '', lib = all.length > 1 && !qfById(arg);
  $('#qfLib').hidden = !lib; $('#qfRec').hidden = lib;
  if (lib) { renderQfLib(); return; }
  const q = qfById(arg) || all[0];
  if (QS.rid !== q.id) { QS.rid = q.id; QS.select = false; QS.picked.clear(); if (QS.filter !== 'all' && QS.filter !== 'saved') QS.filter = 'all'; }
  const juz = qfJuz(q), isYt = q.src === 'yt';
  $('#qfBack').hidden = all.length < 2;
  $('#qfAvBox').innerHTML = qfAvatar(q, 'hero');
  $('#qfName').textContent = q.builtin && !q.nameSet ? ((quranReciter() || {}).name || q.name) : q.name;
  const pr = qfProg(q), plt = quranTrack(pr.id), hero = $('#qfHero');
  $('#qfSub').textContent = plt ? `وصلت إلى ${plt.title}${pr.time ? `، ${fmt(pr.time)}` : ''}` : q.builtin ? 'المصحف المرتّل · ١١٤ سورة · رواية حفص عن عاصم' : qfCountLabel(q);
  hero.style.setProperty('--qh', qfTone(q)); hero.classList.toggle('on', !!pr.id);
  const wv = $('#qfWave'); if (wv.dataset.q !== q.id) { wv.dataset.q = q.id; wv._n = -1; wv.innerHTML = qfWave(q.id, 0, 56); } qfWaveFill(wv, pr.p);
  $('#qfYtNote').hidden = !isYt;
  if (!isYt || YTS.qid !== q.id) $('#qfYt').hidden = true; else { $('#qfYt').hidden = !YTS.cur; ytInfo(q); }
  const ids = quranIds(q), cur = qfNowId(), playing = qfNowPlaying();
  const offline = qfSaved(q), qq = norm($('#qfSearch').value.trim()), pending = new Set(store.get(QQ_KEY, []) || []);
  const AR = n => window.BZL ? BZL.digits(n) : String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  // the two buttons: carry on from where you stopped (with this reciter), or start from the beginning
  const res = store.get(K.resume, {}) || {}, last = qfLast(q), lt = quranTrack(last), mine = cur && ids.includes(cur);
  $('#qfResume').hidden = true;
  const first = ids[0], firstT = quranTrack(first);
  if (mine) {
    const ct = quranTrack(cur);
    $('#qfAll').innerHTML = `${icon(playing ? 'pause' : 'play')}${playing ? 'إيقاف مؤقت' : `أكمل ${esc(ct.title)}`}`; $('#qfAll').onclick = qfToggle;
    $('#qfShuffle').innerHTML = `${icon('play')}${juz ? 'من الجزء الأول' : 'من الفاتحة'}`; $('#qfShuffle').onclick = () => { S.shuffle = false; playTrack(first, { context: ids, from0: true }); };
  } else if (lt && !QS.select) {
    $('#qfAll').innerHTML = `${icon('play')}أكمل من ${esc(lt.surah)}`; $('#qfAll').onclick = () => playTrack(last, { context: ids });
    $('#qfShuffle').innerHTML = `${icon('play')}${juz ? 'من الجزء الأول' : 'من الفاتحة'}`; $('#qfShuffle').onclick = () => { S.shuffle = false; playTrack(first, { context: ids, from0: true }); };
  } else {
    $('#qfAll').innerHTML = `${icon('play')}${juz ? 'تشغيل من الجزء الأول' : firstT && firstT.surahNumber === 1 ? 'تشغيل من الفاتحة' : `تشغيل من ${esc(firstT ? firstT.title : '')}`}`; $('#qfAll').onclick = () => { S.shuffle = false; playTrack(first, { context: ids, from0: true }); };
    $('#qfShuffle').innerHTML = `${icon('shuffle')}عشوائي`; $('#qfShuffle').onclick = () => { S.shuffle = true; syncPlayerButtons(); playTrack(ids[Math.floor(Math.random() * ids.length)], { context: ids }); };
  }
  $('#qfRep').classList.toggle('on', S.repeat !== 'off'); $('#qfRep').setAttribute('aria-pressed', String(S.repeat !== 'off'));
  $('#qfRep').innerHTML = icon('repeat') + (S.repeat === 'one' ? '<small>١</small>' : S.repeat === 'n' ? `<small>${AR(S.repN)}</small>` : '');
  $('#qfRep').onclick = () => repeatSheet(q);
  // filters
  const F = [['all', 'الكل'], ...(isYt ? [] : [['saved', `المحفوظة${offline.size ? ` (${AR(offline.size)})` : ''}`]]), ...(juz ? [] : [['makki', 'مكية'], ['madani', 'مدنية']])];
  if (!F.some(f => f[0] === QS.filter)) QS.filter = 'all';
  const fh = F.map(([k, l]) => `<button class="chip" role="tab" data-f="${k}" aria-selected="${QS.filter === k}">${l}</button>`).join('');
  if ($('#qfFilter').dataset.sig !== fh) { $('#qfFilter').dataset.sig = fh; $('#qfFilter').innerHTML = fh; }
  $('#qfFilter').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { QS.filter = b.dataset.f; renderListen(); } };
  $('#qfDl').hidden = isYt; $('#qfSelDl').hidden = isYt;
  $('#qfSearch').placeholder = juz ? 'ابحث برقم الجزء' : 'ابحث عن سورة بالاسم أو الرقم';
  const keep = (id, s) => (QS.filter !== 'saved' || offline.has(id)) && (QS.filter !== 'makki' || !MEDINAN.has(s)) && (QS.filter !== 'madani' || MEDINAN.has(s));
  const repTag = on => (on && (S.repeat === 'one' || S.repeat === 'n') ? `<span class="qf-rep">${icon('repeat')}${S.repeat === 'n' ? `${AR(Math.min(S.repDone + 1, S.repN))}/${AR(S.repN)}` : 'تكرار'}</span>` : '');
  const rows = ids.map(id => {
    const t = quranTrack(id), s = t.num, name = juz ? `الجزء ${AR(s)}` : SURAHS[s - 1];
    if (!keep(id, s) || (qq && !norm(name).includes(qq) && String(s) !== qq && AR(s) !== qq)) return '';
    const on = id === cur, d = t.durationSec, sv = offline.has(id), dl = QS.cur === id, wait = pending.has(id) && !dl;
    const pick = QS.picked.has(id);
    const dlBtn = dl ? `<span class="qf-ring" style="--p:${Math.round(QS.pct * 100)}%" aria-label="جارٍ الحفظ"></span>` : wait ? `<span class="qf-wait" aria-label="في انتظار الحفظ">${icon('clock')}</span>`
      : canDownload(t) ? `<button class="icon-btn qf-dl${sv ? ' on' : ''}" data-a="dl" aria-label="${sv ? 'محفوظة على جهازك' : 'احفظ للاستماع دون إنترنت'}">${icon(sv ? 'check' : 'download')}</button>` : '';
    const end = QS.select ? `<span class="qf-pick${pick ? ' on' : ''}">${pick ? icon('check') : ''}</span>`
      : `${dlBtn}<button class="icon-btn" data-a="more" aria-label="خيارات ${esc(t.title)}">${icon('dots')}</button><button class="icon-btn qf-pl${on && playing ? ' is-on' : ''}" data-a="play" aria-label="${on && playing ? 'إيقاف مؤقت' : 'تشغيل'} ${esc(t.title)}">${icon(on && playing ? 'pause' : 'play')}</button>`;
    const sub = juz ? (d ? fmt(d) : '') : `${MEDINAN.has(s) ? 'مدنية' : 'مكية'} · ${AR(AYAH_COUNT[s - 1])} آية${d ? ` · ${fmt(d)}` : ''}${sv ? ' · محفوظة' : ''}`;
    return `<div class="qf-row${on ? ' on' : ''}${pick ? ' picked' : ''}" data-id="${id}"><span class="qf-n">${AR(s)}</span><button class="qf-t" data-a="${QS.select ? 'pick' : 'play'}"><b>${esc(t.title)}${on && playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}${repTag(on)}</b>${sub ? `<small>${sub}</small>` : ''}</button>${end}</div>`;
  }).join('');
  const box = $('#qfList'), html = rows || `<div class="empty">${QS.filter === 'saved' ? 'لم تحفظ أي سورة بعد. اضغط «التحميل» لحفظ القرآن كاملًا أو بعض السور.' : 'لا توجد نتيجة بهذا الاسم.'}</div>`;
  if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html; }
  box.onclick = e => {
    const b = e.target.closest('[data-a]'); const row = e.target.closest('[data-id]'); if (!row) return; const id = row.dataset.id;
    if (QS.select) { QS.picked.has(id) ? QS.picked.delete(id) : QS.picked.add(id); renderListen(); return; }
    if (!b) return;
    if (b.dataset.a === 'dl') { if (qfSaved().has(id)) toggleOffline(quranTrack(id)); else qfDownload([id]); return; }
    if (b.dataset.a === 'more') { qfMore(id); return; }
    if (qfNowId() === id) qfToggle(); else playTrack(id, { context: ids });
  };
  // selection mode
  $('#qfSelBar').hidden = !QS.select; document.body.classList.toggle('qf-selecting', QS.select);
  $('#qfSelN').textContent = QS.picked.size ? `تم تحديد ${AR(QS.picked.size)}` : (juz ? 'اختر الأجزاء' : 'اختر السور');
  $('#qfSel').classList.toggle('on', QS.select);
  $('#qfSel').onclick = () => { QS.select = !QS.select; QS.picked.clear(); renderListen(); };
  $('#qfSelX').onclick = () => { QS.select = false; QS.picked.clear(); renderListen(); };
  $('#qfSelDl').onclick = () => { if (!QS.picked.size) return toast('اختر سورة واحدة على الأقل'); qfDownload(ids.filter(id => QS.picked.has(id))); QS.select = false; QS.picked.clear(); renderListen(); };
  $('#qfSelPlay').onclick = () => { if (!QS.picked.size) return toast('اختر سورة واحدة على الأقل'); const ctx = ids.filter(id => QS.picked.has(id)); QS.select = false; QS.picked.clear(); playTrack(ctx[0], { context: ctx }); renderListen(); };
  $('#qfDl').onclick = qfDlSheet;
  $('#qfSearch').oninput = debounce(renderListen, 120);
  qfBar();
  if (!QS.run && !QS.stop && (store.get(QQ_KEY, []) || []).length && navigator.onLine) qfRun(); // carry on a download left half-way
}

/* ------------------------------------------------------------------ repeat: off / one forever / each N times / the list / a range of surahs */
function repeatSheet(qHint) {
  const nowId = qfNowId(), t = quranTrack(nowId) || (S.current && !S.current.quran ? S.current : null);
  const isQ = !!(qHint || (t && t.quran)), q = qHint || (t && t.qid ? qfById(t.qid) : null) || qfCur();
  const juz = qfJuz(q), unit = isQ ? (juz ? 'الجزء' : 'السورة') : 'التلاوة', name = t ? t.title : '';
  const opt = (a, l, sub, on) => `<button class="opt${on ? ' on' : ''}" data-a="${a}"><span><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</span>${on ? icon('check') : ''}</button>`;
  openSheet('التكرار', `<div class="row-list rep-list">
    ${opt('off', 'بدون تكرار', isQ ? `تنتقل إلى ${juz ? 'الجزء التالي' : 'السورة التالية'} تلقائيًا` : 'تنتقل إلى التلاوة التالية', S.repeat === 'off')}
    ${opt('one', `تكرار ${unit} دائمًا`, name ? `تُعاد ${esc(name)} حتى توقفها` : `تُعاد ${unit} الحالية حتى توقفها`, S.repeat === 'one')}
    <div class="opt rep-n${S.repeat === 'n' ? ' on' : ''}"><span><b>تكرار عددًا محددًا</b><small>${isQ ? `كل ${juz ? 'جزء' : 'سورة'} تُعاد بالعدد الذي تختاره ثم تنتقل للتالية — للحفظ والمراجعة` : 'تُعاد التلاوة بالعدد الذي تختاره ثم تنتقل للتالية'}</small></span><span class="rep-ns">${[3, 5, 7, 10].map(n => `<button class="chip" data-n="${n}" aria-pressed="${S.repeat === 'n' && S.repN === n}">${toArabicNum(n)}</button>`).join('')}</span></div>
    ${opt('all', 'تكرار القائمة كاملة', isQ ? `بعد ${juz ? 'آخر جزء' : 'آخر سورة'} يبدأ من أول القائمة` : 'بعد آخر تلاوة يبدأ من أول القائمة', S.repeat === 'all')}
    ${isQ && !juz && q ? opt('range', 'تكرار نطاق من السور', 'مثال: من الملك إلى الناس', false) : ''}</div>`);
  $('#sheetBody').onclick = e => {
    const nb = e.target.closest('[data-n]'), b = e.target.closest('[data-a]');
    if (nb) { S.repeat = 'n'; S.repN = Number(nb.dataset.n); S.repDone = 0; closeSheet(); toast(`ستُعاد كل ${isQ ? (juz ? 'جزء' : 'سورة') : 'تلاوة'} ${toArabicNum(S.repN)} مرات`); }
    else if (b) {
      const a = b.dataset.a; closeSheet();
      if (a === 'range') { qfRangeSheet(q); return; }
      S.repeat = a; S.repDone = 0;
      toast(a === 'off' ? 'التكرار متوقف' : a === 'all' ? 'تكرار القائمة كاملة' : name ? `ستُكرَّر ${name}` : `ستُكرَّر ${unit} الحالية`);
    } else return;
    syncPlayerButtons(); if (S.route.name === 'listen') renderListen();
  };
}
function qfRangeSheet(q) {
  const nums = qfNums(q).filter(n => n <= 114), cur = quranTrack(qfNowId()), a0 = cur && cur.qid === q.id ? cur.num : 67;
  const opts = sel => nums.map(n => `<option value="${n}"${n === sel ? ' selected' : ''}>${toArabicNum(n)}. ${SURAHS[n - 1]}</option>`).join('');
  openSheet('تكرار نطاق من السور', `<p class="hint" style="margin-bottom:12px">تُشغَّل السور من الأولى إلى الأخيرة، ثم تبدأ من جديد حتى توقفها.</p>
    <div class="rep-range"><label><span>من سورة</span><select id="rrA">${opts(nums.includes(a0) ? a0 : nums[0])}</select></label><label><span>إلى سورة</span><select id="rrB">${opts(nums[nums.length - 1])}</select></label></div>
    <button class="btn gold" id="rrGo" style="width:100%;justify-content:center;margin-top:14px">${icon('repeat')}تشغيل وتكرار</button>`);
  $('#rrGo').onclick = () => {
    let a = Number($('#rrA').value), b = Number($('#rrB').value); if (a > b) [a, b] = [b, a];
    const ctx = nums.filter(n => n >= a && n <= b).map(n => `quran-${q.id}-${n}`); if (!ctx.length) return;
    closeSheet(); S.repeat = 'all'; S.shuffle = false; S.repDone = 0; syncPlayerButtons();
    playTrack(ctx[0], { context: ctx, from0: true });
    toast(a === b ? `ستُكرَّر سورة ${SURAHS[a - 1]}` : `تكرار من سورة ${SURAHS[a - 1]} إلى سورة ${SURAHS[b - 1]}`, 4000);
  };
}

/* ------------------------------------------------------------------ a whole Quran from a YouTube playlist (plays on the page, not in the background) */
function ytApi() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  return ytApi.p || (ytApi.p = new Promise(res => {
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch {} res(); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.async = true; sc.onerror = () => { ytApi.p = null; res(); }; document.head.appendChild(sc);
  }));
}
/** «مرئي»: the video at full width · «صوتي»: a small square player beside the surah name (YouTube needs its player visible). */
function ytInfo(q) {
  const box = $('#qfYt'); if (!box || !q) return;
  box.classList.toggle('audio', q.ytView !== 'video');
  const t = quranTrack(YTS.cur);
  $('#qfYtI').innerHTML = t ? `<small>${YTS.playing ? 'يُشغَّل الآن' : 'متوقف'}</small><b>${esc(t.title)}</b><span>${esc(q.name)}</span>` : '';
}
async function ytPlay(t, opts = {}) {
  const q = qfById(t.qid); if (!q || !q.yt) return;
  try { if (!audio().paused) audio().pause(); } catch {}
  if (S.route.name !== 'listen' || S.route.arg !== q.id) go(`listen/${q.id}`);
  YTS.ctx = (opts.context && opts.context.length ? opts.context : quranIds(q)).map(String);
  if (YTS.cur !== t.id) S.repDone = 0;
  YTS.qid = q.id; YTS.cur = t.id; YTS.idx = t.num - 1; YTS.on = true; YTS.lock = Date.now();
  $('#qfYt').hidden = false; ytInfo(q);
  await ytApi();
  if (!(window.YT && window.YT.Player)) { toast('تعذّر تحميل مشغّل يوتيوب — تحقق من الاتصال'); return; }
  const r = (store.get(K.resume, {}) || {})[t.id], start = !opts.from0 && feat('rememberPosition') && r && r.time > 10 && (!r.dur || r.time < r.dur - 10) ? Math.floor(r.time) : 0;
  if (!YTS.p) {
    YTS.p = await new Promise(res => { const p = new window.YT.Player('qfYtP', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, modestbranding: 1 }, events: { onReady: () => res(p), onStateChange: ytState, onError: () => { toast('تعذّر تشغيل هذا المقطع من يوتيوب'); } } }); });
  }
  YTS.list = q.yt;
  YTS.p.loadPlaylist({ list: q.yt, listType: 'playlist', index: YTS.idx, startSeconds: start });
  if (start) toast(`متابعة من ${fmt(start)}`);
  renderListen();
}
function ytSave(force = false) {
  const p = YTS.p; if (!p || !YTS.cur || !p.getCurrentTime || !feat('rememberPosition')) return;
  if (!force && Date.now() - YTS.saveT < 5000) return; YTS.saveT = Date.now();
  const c = p.getCurrentTime() || 0, d = p.getDuration() || 0; if (c < 5) return;
  const all = store.get(K.resume, {}) || {}; all[YTS.cur] = { time: Math.floor(c), dur: Math.floor(d), at: Date.now() }; store.set(K.resume, all);
  if (d > 20) { const k = qfDurKey(YTS.qid), m = store.get(k, {}) || {}; const n = YTS.idx + 1; if (m[n] !== Math.round(d)) { m[n] = Math.round(d); store.set(k, m); } }
}
function ytGo(idx) { YTS.idx = idx; YTS.cur = `quran-${YTS.qid}-${idx + 1}`; YTS.lock = Date.now(); YTS.p.playVideoAt(idx); }
function ytState(e) {
  const st = e.data, p = YTS.p; if (!p) return;
  if (st === 1) {
    const i = p.getPlaylistIndex();
    if (i >= 0 && i !== YTS.idx) {
      if (Date.now() - YTS.lock < 5000) { p.playVideoAt(YTS.idx); return; }  // YouTube moved on by itself: our repeat / range decides
      YTS.idx = i; YTS.cur = `quran-${YTS.qid}-${i + 1}`; S.repDone = 0;     // the person used YouTube's own next/previous
    }
    YTS.playing = true; clearInterval(ytState.t); ytState.t = setInterval(() => ytSave(), 2000); ytInfo(qfById(YTS.qid));
  } else if (st === 2) { YTS.playing = false; ytSave(true); clearInterval(ytState.t); ytInfo(qfById(YTS.qid)); }
  else if (st === 0) {
    YTS.playing = false; clearInterval(ytState.t);
    const all = store.get(K.resume, {}) || {}; delete all[YTS.cur]; store.set(K.resume, all);
    if (S.repeat === 'one' || (S.repeat === 'n' && ++S.repDone < S.repN)) { ytGo(YTS.idx); }
    else {
      S.repDone = 0;
      const k = YTS.ctx.indexOf(YTS.cur), n = YTS.ctx.length;
      let j = S.shuffle && n > 1 ? Math.floor(Math.random() * n) : k + 1;
      if (j >= n) j = S.repeat === 'all' ? 0 : -1;
      if (j >= 0 && YTS.ctx[j]) ytGo(Number(YTS.ctx[j].split('-').pop()) - 1); else { p.stopVideo(); toast('انتهت القائمة'); }
    }
  }
  if (S.route.name === 'listen') renderListen();
}
function ytToggle() { const p = YTS.p; if (!p) return; if (YTS.playing) p.pauseVideo(); else p.playVideo(); }
function ytStop() { if (YTS.p && YTS.on) { ytSave(true); try { YTS.p.pauseVideo(); } catch {} } YTS.on = false; YTS.playing = false; const b = $('#qfYt'); if (b) b.hidden = true; }

/* ------------------------------------------------------------------ home */
/** «اصنع مقطعًا» is loaded only when someone opens it, so the rest of the site never carries its weight. */
let clipP = null;
function loadClip() {
  if (window.BZClip) return Promise.resolve();
  return clipP || (clipP = new Promise(res => { const sc = document.createElement('script'); sc.src = (CFG.theme || '/') + 'assets/js/clip.js?v=' + (CFG.version || ''); sc.onload = res; sc.onerror = () => { clipP = null; res(); }; document.head.appendChild(sc); }));
}
/* ------------------------------------------------------------------ video recitations */
const isVideo = t => !!(t && t.video && t.video.q && t.video.q.length);
const videoTracks = () => tracks().filter(isVideo);
const VQ = 'bzVideoQ', VQDL = 'bzVideoQDl', VSAVED = 'bzVideoSaved';
const qLabel = h => (h ? `${h}p` : 'صوت فقط');
const qName = h => (h >= 1080 ? 'Full HD' : h >= 720 ? 'HD' : '');
const vPoster = t => mediaUrl(t.image || (t.video || {}).poster) || trackImg(t);
const vSaved = () => store.get(VSAVED, {}) || {};
const vSizeTxt = b => (b ? (b >= 1e9 ? `${(b / 1e9).toFixed(1)} غيغابايت` : `${Math.max(1, Math.round(b / 1048576))} ميجابايت`) : '');
const watchHref = t => href(`watch/${encodeURIComponent(t.id)}`);
/** The copy to play: a saved one first (no data used), then the person's choice, then what suits the screen and connection. */
function vPickQ(t) {
  const hs = t.video.q.map(x => x.h), s = vSaved()[t.id];
  if (s && hs.includes(s.h)) return s.h;
  const pref = Number(store.get(VQ, 0));
  if (pref) return hs.find(h => h <= pref) || hs[hs.length - 1];
  const c = navigator.connection || {};
  if (c.saveData || /2g/.test(c.effectiveType || '')) return hs[hs.length - 1];
  // 1080p only on a big screen with a connection known to be fast; otherwise 720p, which starts much sooner (1080p stays one tap away)
  const want = innerWidth >= 900 && Math.min(screen.width, screen.height) * (devicePixelRatio || 1) >= 1000 && (c.downlink || 0) >= 8 ? 1080 : 720;
  return hs.find(h => h <= want) || hs[hs.length - 1];
}
function vidCard(t, cls = '') {
  const r = reciterById(t.reciterId) || {}, saved = vSaved()[t.id], top = t.video.q[0].h;
  return `<a class="vcard ${cls}" href="${esc(watchHref(t))}" data-vid="${esc(t.id)}">
    <span class="vthumb"><img src="${esc(vPoster(t))}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'">${top >= 720 ? `<span class="vhd">${top >= 1080 ? '1080p' : 'HD'}</span>` : ''}${isNew(t) && cls === 'hero' ? '<span class="vnew">جديد</span>' : ''}<span class="vdur">${esc(trackDuration(t))}</span><span class="vplay">${icon('play', 'pl')}</span></span>
    <span class="vtext"><b>${esc(t.title)}</b><small><img src="${esc(mediaUrl(r.image) || IMG_FALLBACK)}" alt="" loading="lazy">${esc((r.name || '').replace(/^الشيخ\s+/, ''))}${saved ? `<i class="vok">${icon('check')}محفوظة</i>` : ''}</small>${cls === 'hero' && (t.location || t.description) ? `<small class="vloc">${esc(t.location || t.description)}</small>` : ''}</span>
  </a>`;
}
function renderVidBand() {
  const b = $('#vidBand'); if (!b) return;
  const v = sortTracks(videoTracks(), 'new');
  b.hidden = !v.length || !sec('recitations');
  if (!v.length) return;
  $('#vidRow').innerHTML = v.slice(0, 10).map(t => vidCard(t)).join('');
  $('#vidMore').onclick = e => { e.preventDefault(); S.recKind = 'video'; go('recitations'); };
}

/* the watch page */
const W = { id: '', h: 0, counted: false, ui: 0, saveAt: 0 };
const vEl = () => $('#vpVideo');
function vLoad(t, h, at = null, play = true) {
  const v = vEl(), q = t.video.q.find(x => x.h === h) || t.video.q[0];
  if (SY.on && SY.id !== String(t.id)) syOff();
  W.id = String(t.id); W.h = q.h; W.counted = false;
  $('#vpQ').textContent = qLabel(q.h);
  v.poster = vPoster(t);
  const res = store.get(K.resume, {})[t.id];
  const startAt = at != null ? at : (feat('rememberPosition') && res && res.time > 10 && (!res.dur || res.time < res.dur - 10) ? res.time : 0);
  $('#vp').classList.add('loading');
  v.preload = (navigator.connection || {}).saveData ? 'metadata' : 'auto'; // the watch page is open: start fetching now, so pressing play starts at once (not when saving data)
  v.src = mediaUrl(q.url);
  v.onloadedmetadata = () => { v.onloadedmetadata = null; if (startAt && startAt < v.duration - 3) v.currentTime = startAt; vTick(); };
  if (play) v.play().catch(() => vUi(true));
}
function vSaveResume(force = false) {
  const v = vEl(); if (!W.id || !v || !Number.isFinite(v.duration)) return;
  if (!force && Date.now() - W.saveAt < 5000) return; W.saveAt = Date.now();
  const all = store.get(K.resume, {}) || {};
  all[W.id] = { time: Math.floor(v.currentTime), dur: Math.floor(v.duration), at: Date.now() };
  store.set(K.resume, all);
}
function vTick() {
  const v = vEl(); const d = Number.isFinite(v.duration) ? v.duration : 0;
  const bar = $('#vpBar'); if (!bar.dataset.drag) { bar.value = d ? Math.round(1000 * v.currentTime / d) : 0; setRange(bar, d ? 100 * v.currentTime / d : 0); }
  $('#vpTime').textContent = `${fmt(v.currentTime)} / ${fmt(d)}`;
}
function vUi(show) {
  const p = $('#vp'); clearTimeout(W.ui);
  p.classList.toggle('ui', show);
  if (show && !vEl().paused) W.ui = setTimeout(() => p.classList.remove('ui'), 2800);
}
function vNextList(t) {
  const all = sortTracks(videoTracks(), 'new').filter(x => String(x.id) !== String(t.id));
  return [...all.filter(x => x.reciterId === t.reciterId), ...all.filter(x => x.reciterId !== t.reciterId)];
}
function renderWatch(id) {
  const t = trackById(id);
  if (!t || !isVideo(t)) { go('recitations', true); return; }
  const r = reciterById(t.reciterId) || {};
  if (W.id !== String(t.id)) vLoad(t, vPickQ(t), null, false);
  $('#wTitle').textContent = t.title;
  $('#wSub').textContent = [t.location, t.recordedAt ? fmtDay(t.recordedAt) : '', t.surah ? `سورة ${String(t.surah).replace(/^سورة\s*/, '')}` : ''].filter(Boolean).join(' · ');
  $('#wWhoImg').src = mediaUrl(r.image) || IMG_FALLBACK;
  $('#wWhoName').textContent = r.name || '';
  const nv = videoTracks().filter(x => x.reciterId === t.reciterId).length;
  $('#wWhoCount').textContent = `${nv} ${nv === 1 ? 'تلاوة مرئية' : 'تلاوات مرئية'}`;
  $('#wWho').href = href(`reciter/${encodeURIComponent(t.reciterId)}`);
  const d = $('#wDesc'); d.hidden = !t.description || t.description === t.location; d.textContent = t.description || '';
  const fav = list(K.favs).includes(String(t.id));
  const fb = $('#wActs [data-w="fav"]'); fb.classList.toggle('on', fav); fb.querySelector('span').textContent = fav ? 'في المفضلة' : 'المفضلة';
  $('#wActs [data-w="dl"]').hidden = !(canDownload(t) || feat('offline'));
  const saved = vSaved()[t.id];
  $('#wActs [data-w="dl"] span').textContent = saved ? 'محفوظة' : 'تحميل';
  $('#wActs [data-w="dl"]').classList.toggle('saved', !!saved);
  const nx = vNextList(t);
  $('#wNext').innerHTML = nx.map(x => vidCard(x, 'row')).join('') || '<div class="empty">لا توجد تلاوات مرئية أخرى بعد.</div>';
  $('.watch-next').hidden = !nx.length;
}
const fmtDay = s => { try { return new Date(s).toLocaleDateString(window.BZL && !BZL.ar ? BZL.loc : 'ar-EG-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };
function vQualitySheet(t) {
  const pref = Number(store.get(VQ, 0));
  openSheet('جودة الفيديو', `<div class="row-list">
    <button class="opt qrow${!pref ? ' on' : ''}" data-h="0"><span><b>تلقائي</b><small>حسب الشاشة والاتصال</small></span>${!pref ? icon('check') : ''}</button>
    ${t.video.q.map(x => `<button class="opt qrow${W.h === x.h && pref ? ' on' : ''}" data-h="${x.h}"><span><b dir="ltr">${qLabel(x.h)}</b><small>${qName(x.h)}${vSaved()[t.id] && vSaved()[t.id].h === x.h ? ' · محفوظة على الجهاز' : ''}</small></span>${W.h === x.h && pref ? icon('check') : ''}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    const h = Number(b.dataset.h); store.set(VQ, h); closeSheet();
    const v = vEl(), want = h ? h : vPickQ(t);
    if (want !== W.h) vLoad(t, want, v.currentTime, !v.paused);
    toast(h ? `الجودة: ${qLabel(h)}` : 'الجودة: تلقائي');
  };
}
function vDownloadSheet(t) {
  const saved = vSaved()[t.id];
  const opts = t.video.q.map(x => ({ h: x.h, url: x.url, size: x.size }));
  if (t.audio && !t.video.q.some(x => x.url === t.audio)) opts.push({ h: 0, url: t.audio, size: t.video.audioSize });
  const remembered = store.get(VQDL, null);
  let sel = saved ? saved.h : (remembered != null && opts.some(o => o.h === Number(remembered)) ? Number(remembered) : (opts.find(o => o.h === 720) || opts[Math.min(1, opts.length - 1)]).h);
  const off = feat('offline') && 'caches' in window, dl = canDownload(t);
  const draw = () => `${saved ? `<div class="v-saved">${icon('check')}<span>محفوظة على هذا الجهاز بجودة <b dir="ltr">${qLabel(saved.h)}</b></span><button class="chip" data-a="rm">${icon('trash')}حذف</button></div>` : ''}
    <div class="qo-list">${opts.map(o => `<button class="qo${o.h === sel ? ' on' : ''}" data-h="${o.h}"><span class="r"></span><b${o.h ? ' dir="ltr"' : ''}>${qLabel(o.h)}${o.h ? `<em>${qName(o.h)}</em>` : ''}</b>${o.h === 720 && opts.length > 2 ? '<span class="tg">موصى بها</span>' : ''}${o.h && o.h === opts[opts.length - (opts[opts.length - 1].h ? 1 : 2)].h && opts.length > 2 ? '<span class="tg soft">توفير البيانات</span>' : ''}<span class="sz">${vSizeTxt(o.size)}</span></button>`).join('')}</div>
    <label class="qo-rem"><span>تذكّر اختياري للتحميلات القادمة</span><input type="checkbox" id="qoRem" ${remembered != null ? 'checked' : ''}><i></i></label>
    <div class="qo-go">${off ? `<button class="btn gold" data-a="save">${icon('offline')}<span>حفظ للمشاهدة دون إنترنت</span></button>` : ''}${dl ? `<button class="btn ghost" data-a="file">${icon('download')}<span>تنزيل الملف على الجهاز</span></button>` : ''}</div>
    <div class="qo-prog" hidden><div class="bar"><i></i></div><small></small></div>`;
  openSheet('تحميل التلاوة', draw());
  const body = $('#sheetBody');
  const pick = () => opts.find(o => o.h === sel);
  body.onclick = async e => {
    const q = e.target.closest('.qo'); if (q) { sel = Number(q.dataset.h); body.querySelectorAll('.qo').forEach(x => x.classList.toggle('on', Number(x.dataset.h) === sel)); return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if ($('#qoRem')) { if ($('#qoRem').checked) store.set(VQDL, sel); else store.del ? store.del(VQDL) : store.set(VQDL, null); }
    const o = pick();
    if (a.dataset.a === 'file') { const l = document.createElement('a'); l.href = mediaUrl(o.url); l.download = ''; l.rel = 'noopener'; document.body.appendChild(l); l.click(); l.remove(); closeSheet(); return; }
    if (a.dataset.a === 'rm') { await vUnsave(t); closeSheet(); renderWatch(t.id); toast('حُذفت من الجهاز'); return; }
    if (a.dataset.a === 'save') {
      if (W.saving) { toast('يجري حفظ تلاوة أخرى الآن'); return; }
      const pg = body.querySelector('.qo-prog'); pg.hidden = false; a.disabled = true;
      const show = p => { pg.querySelector('i').style.width = `${Math.round(p * 100)}%`; pg.querySelector('small').textContent = `جارٍ الحفظ ${Math.round(p * 100)}٪${o.size ? ` · ${vSizeTxt(o.size * p)} من ${vSizeTxt(o.size)}` : ''}`; };
      show(0);
      try { await vSave(t, o, show); toast('حُفظت — يمكنك مشاهدتها بدون إنترنت'); closeSheet(); renderWatch(t.id); render(true); }
      catch { toast('تعذّر حفظ الملف على الجهاز. تأكد من المساحة والاتصال.'); a.disabled = false; pg.hidden = true; }
    }
  };
}
async function vSave(t, o, onPct) {
  W.saving = true;
  try {
    const url = mediaUrl(o.url), cache = await caches.open('cms-offline-audio-v2');
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('net');
    const total = Number(r.headers.get('content-length')) || o.size || 0;
    if (r.body && total) {
      const [keep, watch] = r.body.tee();
      const put = cache.put(url, new Response(keep, { headers: { 'Content-Type': r.headers.get('content-type') || (o.h ? 'video/mp4' : 'audio/mp4'), 'Content-Length': String(total) } }));
      const rd = watch.getReader(); let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; onPct(Math.min(1, got / total)); }
      await put;
    } else await cache.put(url, r);
    const old = vSaved()[t.id];
    if (old && old.url !== o.url) await cache.delete(mediaUrl(old.url));
    const m = vSaved(); m[t.id] = { h: o.h, url: o.url }; store.set(VSAVED, m);
    rememberTrack(t.id); setList(K.offline, [String(t.id), ...list(K.offline).filter(x => x !== String(t.id))]);
  } finally { W.saving = false; }
}
async function vUnsave(t) {
  const s = vSaved()[t.id]; if (!s) return;
  try { const c = await caches.open('cms-offline-audio-v2'); await c.delete(mediaUrl(s.url)); } catch {}
  const m = vSaved(); delete m[t.id]; store.set(VSAVED, m);
  setList(K.offline, list(K.offline).filter(x => x !== String(t.id)));
}
/* ------------------------------------------------------------------ a video recitation keeps sounding when the phone is locked or the person leaves the site
   The phone pauses a <video> once the page is hidden (unless it is in a floating window). So the same recitation goes on as sound
   in a quiet audio element of its own, from the same second, and coming back the picture continues from where the sound reached. */
const BG = { el: null, on: false, primed: false, id: '', pauseAt: 0, wasPlaying: false };
const SY = { on: false, id: '', src: '', srcs: [], i: 0, userPaused: false, timer: 0 };
const BG_SILENT = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
function bgEl() { if (!BG.el) { const a = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', ''); BG.el = a;
  a.addEventListener('timeupdate', () => { if (!(BG.on || (SY.on && document.hidden)) || !Number.isFinite(a.duration)) return; if (Date.now() - (BG.saved || 0) < 5000) return; BG.saved = Date.now();
    const all = store.get(K.resume, {}) || {}; all[BG.id] = { time: Math.floor(a.currentTime), dur: Math.floor(a.duration), at: Date.now() }; store.set(K.resume, all); });
} return BG.el; }
// a phone lets a sound start by itself only on an element that already played after a tap: play a silent moment on the first tap
function bgPrime() { const v = vEl(); if (BG.primed || BG.on || (v && !v.paused)) return;   // only while the picture is still, so nothing interrupts it
  BG.primed = true; const a = bgEl(); a.src = BG_SILENT; const p = a.play(); if (p) p.then(() => { if (a.src === BG_SILENT) a.pause(); }).catch(() => { BG.primed = false; }); }
function vInPip(v) { return document.pictureInPictureElement === v || v.webkitPresentationMode === 'picture-in-picture'; }
function bgStart() {
  const v = vEl(), t = trackById(W.id); if (!v || !t || BG.on) return;
  const at = v.currentTime || 0, a = bgEl();
  const srcs = [...new Set([t.audio ? mediaUrl(t.audio) : '', v.currentSrc || v.src].filter(Boolean))]; let i = 0;
  BG.on = true; BG.id = String(t.id); BG.userPaused = false;
  const tryOne = () => {
    if (i >= srcs.length) { BG.on = false; return; }
    a.onerror = () => { i++; tryOne(); };
    a.src = `${srcs[i]}#t=${at.toFixed(1)}`; a.playbackRate = v.playbackRate || 1;
    a.onloadedmetadata = () => { a.onloadedmetadata = null; if (Math.abs(a.currentTime - at) > 1.5 && at < a.duration - 2) a.currentTime = at; };
    const n = i; a.play().catch(e => { if (n === i && e && e.name === 'NotAllowedError') BG.on = false; });   // a file that fails moves on to the next one
  };
  tryOne();
  if ('mediaSession' in navigator) { try { ['play', 'pause'].forEach(k => navigator.mediaSession.setActionHandler(k, () => { if (k === 'play') { BG.userPaused = false; a.play().catch(() => {}); } else { BG.userPaused = true; a.pause(); } }));
    ['seekbackward', 'seekforward'].forEach(k => navigator.mediaSession.setActionHandler(k, () => { a.currentTime = Math.max(0, a.currentTime + (k === 'seekforward' ? 10 : -10)); })); } catch {} }
  track('heartbeat');
}
function bgStop() {
  if (!BG.on) return; BG.on = false;
  const a = bgEl(), v = vEl(), at = a.currentTime, played = a.currentTime > 0, go = !a.paused && !BG.userPaused;
  a.onerror = null; a.pause();
  if (v && String(W.id) === BG.id) {
    if (played && Math.abs(v.currentTime - at) > .6) { try { v.currentTime = at; } catch {} }
    if (go) v.play().catch(() => vUi(true)); else vUi(true);
  }
  if ('mediaSession' in navigator && v) { try { ['play', 'pause'].forEach(k => navigator.mediaSession.setActionHandler(k, () => (k === 'play' ? v.play() : v.pause()))); ['seekbackward', 'seekforward'].forEach(k => navigator.mediaSession.setActionHandler(k, null)); } catch {} }
  a.removeAttribute('src'); a.load();   // it stays readied: it played after a tap once
}
function bgWatchVisibility() {
  document.addEventListener('visibilitychange', () => {
    const v = vEl(); if (!v || !W.id) return;
    if (document.hidden) {
      // playing now, or paused by the phone a moment ago as the page was being hidden
      const playing = !v.paused || (BG.wasPlaying && Date.now() - BG.pauseAt < 900);
      if (!playing || S.route.name !== 'watch') return;
      setTimeout(() => { if (document.hidden && v.paused && !vInPip(v) && !BG.on && !SY.on) { vSaveResume(true); bgStart(); } }, 450);
    } else if (SY.on) syReturn();
    else if (BG.on) bgStop();
  });
  window.addEventListener('pageshow', () => { if (!document.hidden && BG.on) bgStop(); });
}

/* On the iPhone a sound can't be started once the page is hidden, so there the sound of a video recitation always comes from
   the companion audio element, with the picture muted and kept in step with it. Locking the phone or leaving stops only the
   picture; the sound goes on (with lock-screen controls), and coming back the picture joins it at the same second. */
const syWanted = () => (window.BZ_TEST_IOS || isIOS) && !window.BadrApp;
function sySources(t, v) { return [...new Set([t.audio ? mediaUrl(t.audio) : '', v.currentSrc || v.src].filter(Boolean))]; }
function syOff(unmute = true) {
  if (!SY.on) return; SY.on = false; clearInterval(SY.timer);
  const a = bgEl(), v = vEl(); a.onerror = null; a.pause();
  if (unmute && v) v.muted = false;
}
function syStart() {
  const v = vEl(), t = trackById(W.id); if (!v || !t || !syWanted() || BG.on) return;
  const a = bgEl();
  if (SY.id !== String(t.id) || !SY.src) { SY.id = String(t.id); SY.srcs = sySources(t, v); SY.i = 0; SY.src = ''; }
  const load = () => {
    if (SY.i >= SY.srcs.length) { syOff(); return; }   // no sound file plays here: the picture keeps its own sound
    SY.src = SY.srcs[SY.i]; a.src = SY.src;
  };
  a.onerror = () => { if (!SY.on) return; SY.i++; load(); if (SY.on && !v.paused) { a.currentTime = v.currentTime; a.play().catch(() => {}); } };
  if (!a.src || a.src === BG_SILENT || a.src.split('#')[0] !== SY.src) load();
  if (!SY.on) {
    SY.on = true; clearInterval(SY.timer); SY.timer = setInterval(syKeep, 400);
  }
  SY.userPaused = false; v.muted = true;
  a.playbackRate = v.playbackRate || 1;
  try { if (Math.abs(a.currentTime - v.currentTime) > .3) a.currentTime = v.currentTime; } catch {}
  a.play().catch(e => { if (e && e.name === 'NotAllowedError') syOff(); });
}
// while the picture shows, the sound follows it
function syKeep() {
  const v = vEl(), a = bgEl(); if (!SY.on || !v || document.hidden) return;
  if (v.paused || v.ended) { if (!a.paused) a.pause(); return; }
  if (v.readyState < 3) { if (!a.paused) a.pause(); return; }   // the picture is waiting for data
  if (a.paused) { try { a.currentTime = v.currentTime; } catch {} a.play().catch(() => {}); return; }
  if (a.readyState >= 3 && !a.seeking && Math.abs(a.currentTime - v.currentTime) > .3) { try { a.currentTime = v.currentTime + .05; } catch {} }
}
// back from the lock screen or another app: the picture joins the sound
function syReturn() {
  const v = vEl(), a = bgEl(); if (!SY.on || !v) return;
  const at = a.currentTime, go = !a.paused && !SY.userPaused;
  if (at > 0 && Math.abs(v.currentTime - at) > .4) { try { v.currentTime = at; } catch {} }
  if (go) v.play().catch(() => vUi(true)); else { a.pause(); vUi(true); }
}
function syBind(v) {
  if (!syWanted()) return;
  v.addEventListener('play', () => { if (!document.hidden) syStart(); });
  v.addEventListener('pause', () => { setTimeout(() => { if (SY.on && !document.hidden && v.paused) bgEl().pause(); }, 250); });   // the phone hiding the page pauses only the picture
  v.addEventListener('seeked', () => { if (SY.on && !document.hidden) { try { bgEl().currentTime = v.currentTime; } catch {} } });
  v.addEventListener('ratechange', () => { if (SY.on) bgEl().playbackRate = v.playbackRate; });
  v.addEventListener('ended', () => { if (SY.on) bgEl().pause(); });
  v.addEventListener('volumechange', () => { if (SY.on && !v.muted) syOff(false); });   // the sound turned on in the phone's own full-screen player
  window.addEventListener('pageshow', () => { if (!document.hidden && SY.on) syReturn(); });
  if ('mediaSession' in navigator) {
    const a = bgEl();
    const act = (k, f) => { try { navigator.mediaSession.setActionHandler(k, f); } catch {} };
    v.addEventListener('play', () => {
      if (!SY.on) return;
      act('play', () => { SY.userPaused = false; if (document.hidden) a.play().catch(() => {}); else v.play().catch(() => {}); });
      act('pause', () => { SY.userPaused = true; if (document.hidden) a.pause(); else v.pause(); });
      ['seekbackward', 'seekforward'].forEach(k => act(k, () => { const d = k === 'seekforward' ? 10 : -10; if (document.hidden) a.currentTime = Math.max(0, a.currentTime + d); else v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); }));
    });
  }
}

function bindWatch() {
  const v = vEl(), p = $('#vp'); if (!v) return;
  const cur = () => trackById(W.id);
  v.addEventListener('timeupdate', () => { vTick(); vSaveResume(); });
  v.addEventListener('durationchange', vTick);
  v.addEventListener('waiting', () => p.classList.add('loading'));
  ['playing', 'canplay', 'loadeddata'].forEach(ev => v.addEventListener(ev, () => p.classList.remove('loading')));
  v.addEventListener('play', () => {
    p.classList.add('playing'); vUi(true); BG.wasPlaying = true;
    const a = audio(); if (a && !a.paused) a.pause();
    stopAyah(); stopLive(); if (MQ.g) mqStop();
    const t = cur(); if (t && W.counted) track('heartbeat'); if (t && !W.counted) { W.counted = true; track('play', { id: t.id }); setList(K.recent, [String(t.id), ...list(K.recent).filter(x => x !== String(t.id))].slice(0, 50)); rememberTrack(t.id); }
    if (t && 'mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: (reciterById(t.reciterId) || {}).name || '', album: site().title || '', artwork: [{ src: vPoster(t), sizes: '1280x720' }] }); ['play', 'pause'].forEach(k => navigator.mediaSession.setActionHandler(k, () => (k === 'play' ? v.play() : v.pause()))); } catch {} }
  });
  v.addEventListener('pause', () => { BG.wasPlaying = !v.ended; BG.pauseAt = Date.now(); p.classList.remove('playing'); vUi(true); vSaveResume(true); if (W.id) track('heartbeat'); });
  v.addEventListener('ended', () => {
    const t = cur(); if (!t) return;
    const all = store.get(K.resume, {}) || {}; delete all[t.id]; store.set(K.resume, all);
    if ($('#wAuto').checked) { const n = vNextList(t)[0]; if (n) { go(`watch/${n.id}`); setTimeout(() => vEl().play().catch(() => {}), 60); } }
  });
  v.addEventListener('error', () => { p.classList.remove('loading'); if (v.src) toast(navigator.onLine ? 'تعذّر تشغيل الفيديو. جرّب جودة أقل.' : 'لا يوجد اتصال. احفظ التلاوة لتشاهدها بدون إنترنت.', 4000); });
  const toggle = () => { if (v.paused) v.play().catch(() => {}); else v.pause(); };
  // the first tap on the picture also readies the sound that carries on with the phone locked
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => p.addEventListener(ev, bgPrime, { passive: true }));
  bgWatchVisibility();
  syBind(v);
  // leaving the site while it plays: a floating window where the browser offers one (Chrome; iPhone in full screen)
  try { v.autoPictureInPicture = true; v.setAttribute('autopictureinpicture', ''); } catch {}
  if ('mediaSession' in navigator) { try { navigator.mediaSession.setActionHandler('enterpictureinpicture', () => { if (!v.paused && v.requestPictureInPicture) v.requestPictureInPicture().catch(() => {}); }); } catch {} }
  $('#vpPlay').onclick = e => { e.stopPropagation(); toggle(); };
  $('#vpBack').onclick = e => { e.stopPropagation(); v.currentTime = Math.max(0, v.currentTime - 10); vUi(true); };
  $('#vpFwd').onclick = e => { e.stopPropagation(); v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); vUi(true); };
  // a tap shows or hides the controls; on a computer moving the pointer shows them and a click plays/pauses
  p.addEventListener('click', e => { if (e.target.closest('button,input')) return; if (matchMedia('(hover:hover)').matches) toggle(); else vUi(!p.classList.contains('ui')); });
  p.addEventListener('mousemove', () => vUi(true));
  p.addEventListener('dblclick', e => { if (e.target.closest('button,input')) return; const r = p.getBoundingClientRect(); const left = e.clientX - r.left < r.width / 2; v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + (left ? 10 : -10))); vUi(true); });   // right to left like the bar: the right half goes back
  const bar = $('#vpBar');
  bar.addEventListener('input', () => { bar.dataset.drag = '1'; setRange(bar, bar.value / 10); if (v.duration) $('#vpTime').textContent = `${fmt(v.duration * bar.value / 1000)} / ${fmt(v.duration)}`; vUi(true); });
  bar.addEventListener('change', () => { delete bar.dataset.drag; if (v.duration) v.currentTime = v.duration * bar.value / 1000; });
  $('#vpQ').onclick = e => { e.stopPropagation(); const t = cur(); if (t) vQualitySheet(t); };
  const pip = $('#vpPip');
  pip.hidden = !(document.pictureInPictureEnabled || v.webkitSupportsPresentationMode);
  pip.onclick = e => { e.stopPropagation(); try { if (document.pictureInPictureElement) document.exitPictureInPicture(); else if (v.requestPictureInPicture) v.requestPictureInPicture(); else if (v.webkitSetPresentationMode) v.webkitSetPresentationMode('picture-in-picture'); } catch {} };
  $('#vpFull').onclick = e => {
    e.stopPropagation();
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (p.requestFullscreen) p.requestFullscreen().then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }).catch(() => {});
    else if (p.webkitRequestFullscreen) p.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
  };
  document.addEventListener('fullscreenchange', () => p.classList.toggle('fs', document.fullscreenElement === p));
  $('#wClip').onclick = () => { const t = cur(); if (t) { v.pause(); go(`clip/${t.id}`); } };
  $('#wActs').onclick = e => {
    const b = e.target.closest('[data-w]'); const t = cur(); if (!b || !t) return;
    const a = b.dataset.w;
    if (a === 'q') vQualitySheet(t);
    else if (a === 'dl') vDownloadSheet(t);
    else if (a === 'fav') { toggleIn(K.favs, t.id, 'المفضلة'); renderWatch(t.id); }
    else if (a === 'share') { const r = reciterById(t.reciterId) || {}; share({ title: t.title, text: withName(t.title, r.name), url: new URL(watchHref(t), location.origin).href }); }
    else if (a === 'audio') {
      // keep listening to the same recitation as sound only, from where the video is
      vSaveResume(true); v.pause();
      playTrack(t.id, { context: [String(t.id)], open: true });
    }
  };
  document.addEventListener('keydown', e => {
    if (S.route.name !== 'watch' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.code === 'Space' || e.key === 'k') { e.preventDefault(); e.stopImmediatePropagation(); toggle(); }
    else if (e.key === 'ArrowRight' && !e.shiftKey) { e.stopImmediatePropagation(); v.currentTime = Math.max(0, v.currentTime - 10); vUi(true); }
    else if (e.key === 'ArrowLeft' && !e.shiftKey) { e.stopImmediatePropagation(); v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); vUi(true); }
    else if (e.key === 'f') $('#vpFull').click();
  }, true);
}

function renderHome() {
  const s = site();
  const all = sortTracks(tracks(), 'new');
  const featured = reciterById(s.featuredReciterId) || reciters()[0];
  const banner = CFG.banner && !s.heroImage ? CFG.banner : (s.heroImage ? mediaUrl(s.heroImage) : '');
  $('#heroBanner').hidden = !banner; $('#heroArch').hidden = !!banner;
  if (banner && $('#heroBannerImg').dataset.src !== banner) { $('#heroBannerImg').dataset.src = banner; $('#heroBannerImg').src = banner; }
  const heroImg = (featured && mediaUrl(featured.image)) || IMG_FALLBACK;
  const img = $('#heroImg'); if (img.dataset.src !== heroImg) { img.dataset.src = heroImg; img.src = heroImg; img.onerror = () => { img.src = IMG_FALLBACK; }; }
  if (featured) {
    $('#heroReciter').textContent = featured.name;
    $('#heroCount').textContent = `${tracksOf(featured.id).length} تلاوة`;
    $('#heroArch').onclick = () => go(`reciter/${encodeURIComponent(featured.id)}`);
    $('#heroArch').style.cursor = 'pointer';
  }
  const latest = all[0];
  const hl = $('#heroLatest');
  hl.hidden = !latest;
  if (latest) hl.innerHTML = `<span>أحدث إضافة:</span><b>${esc(latest.title)}</b>`;
  $('#heroPlay').onclick = () => { if (latest) playTrack(latest.id, { context: all.map(t => t.id) }); };

  const ll = $('#latestList');
  const latestSix = all.slice(0, 10);
  ll.className = 'tcards';
  ll.innerHTML = latestSix.map(t => trackCard(t)).join('') || '<div class="empty">لم تُضف تلاوات بعد.</div>';
  bindTrackList(ll, all.map(t => t.id));

  // weekly popular
  const wb = $('#weeklyBlock');
  let weekly = ((S.data.weeklyPopular) || []).map(x => ({ t: trackById(x.id), c: x.count })).filter(x => x.t);
  if (!weekly.length) weekly = sortTracks(tracks(), 'popular').filter(t => plays(t.id) > 0).slice(0, 5).map(t => ({ t, c: plays(t.id) }));
  wb.hidden = !sec('recitations') || !feat('weeklyPopular') || !weekly.length;
  const wl = $('#weeklyList');
  wl.innerHTML = weekly.slice(0, 5).map((x, i) => `<li>${trackRow(x.t, { rank: i + 1, compact: true })}</li>`).join('');
  wl.style.setProperty('--rows', Math.ceil(Math.min(5, weekly.length) / 2));
  bindTrackList(wl, weekly.map(x => x.t.id));

  // resume
  const res = store.get(K.resume, {});
  const last = Object.entries(res).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).map(([id, v]) => ({ t: trackById(id), v })).find(x => x.t && x.v.time > 20 && (!x.v.dur || x.v.time < x.v.dur - 15));
  const rb = $('#resumeBlock');
  rb.hidden = !last || !feat('rememberPosition') || (S.current && String(S.current.id) === String(last.t.id));
  if (last) {
    const pct = last.v.dur ? Math.round(100 * last.v.time / last.v.dur) : 0;
    $('#resumeBox').innerHTML = `<div class="resume-card"><img src="${esc(trackImg(last.t))}" alt=""><div style="min-width:0"><b title="${esc(last.t.title)}">${esc(shortTitle(last.t))}</b><small>توقفت عند ${fmt(last.v.time)}${last.v.dur ? ` من ${fmt(last.v.dur)}` : ''}</small><div class="bar"><i style="width:${pct}%"></i></div></div><button class="play-circle sm" aria-label="متابعة الاستماع">${icon('play', 'pl')}</button></div>`;
    $('#resumeBox button').onclick = () => playTrack(last.t.id, { context: sortTracks(tracksOf(last.t.reciterId), 'new').map(t => t.id) });
  }

  $('.home-grid').classList.toggle('solo', wb.hidden && rb.hidden);
  renderReciterRow($('#reciterRow'), reciters());
  $('#liveThumb').style.backgroundImage = livePoster(liveMosque());
  $('#liveBandTitle').textContent = liveOf().title;
  renderStage();
  renderGreeting();
  renderVidBand();
}

/* ------------------------------------------------------------------ the Two Holy Mosques: streams + imams */
const MOSQUE = { mk: { name: 'المسجد الحرام', city: 'مكة المكرمة', short: 'الحرم المكي', lat: 21.4225, lon: 39.8262, fallback: 'eC4LfEVxvKg' }, md: { name: 'المسجد النبوي', city: 'المدينة المنورة', short: 'المسجد النبوي', lat: 24.4672, lon: 39.6111, fallback: '' } };
const IMAM_PRAYERS = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
function madinahOn() { const m = (site().live || {}).madinah; return !!(m && m.enabled !== false && m.url); }
function liveMosque() { let m = 'mk'; try { m = localStorage.getItem('bzLiveM') || 'mk'; } catch {} return m === 'md' && madinahOn() ? 'md' : 'mk'; }
function setLiveMosque(m) { try { localStorage.setItem('bzLiveM', m); } catch {} }
function liveOf(m = liveMosque()) {
  const l = site().live || {}, x = m === 'md' ? (l.madinah || {}) : l;
  const id = x.videoId || ytId(x.url) || (m === 'mk' ? MOSQUE.mk.fallback : '');
  return { title: x.title || 'البث المباشر من ' + MOSQUE[m].name, url: x.url || '', id, channel: x.channel || '' };
}
function liveEmbed(m, params) { const v = liveOf(m); return v.id ? `https://www.youtube.com/embed/${v.id}?${params}` : `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(v.channel)}&${params}`; }
function livePoster(m) { const v = liveOf(m); return v.id ? `url(https://i.ytimg.com/vi/${v.id}/maxresdefault_live.jpg), url(https://i.ytimg.com/vi/${v.id}/hqdefault_live.jpg), url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)` : ''; }
const imams = () => ((site().live || {}).imams) || { people: [] };
/** An imam, with the English names from the dashboard in every language but Arabic, Urdu and Persian. */
const imamById = id => { const p = (imams().people || []).find(x => x.id === id); const L = window.BZL; if (!p || !L || L.ar || L.code === 'ur' || L.code === 'fa') return p; return { ...p, name: p.nameEn || p.name, full: p.fullEn || p.nameEn || p.full }; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The Makkah/Madinah calendar day now (both cities are UTC+3 all year). */
function haramDay(off = 0) { const d = new Date(Date.now() + (3 * 60 + new Date().getTimezoneOffset()) * 60000); d.setDate(d.getDate() + off); return d; }
/** Who leads each prayer on a given day: the week's schedule, then that day's changes. */
function imamsFor(m, day = ymd(haramDay())) {
  const w = imams()[m]; if (!w || !w.from || !w.to || day < w.from || day > w.to) return null;
  const out = {}; Object.entries(w.slots || {}).forEach(([k, v]) => { out[k] = { ...v }; });
  (imams().overrides || []).forEach(o => { if (o.mosque === m && o.date === day) out[o.prayer] = { imam: o.imam, backup: o.backup }; });
  const fri = haramDay().getDay() === 5 && day === ymd(haramDay());
  if (fri && out.jumuah && out.jumuah.imam) out.dhuhr = out.jumuah;
  return out;
}
/** Prayer times in Makkah and Madinah (Umm al-Qura), cached for the day. */
const haramTimes = { mk: null, md: null };
async function loadHaramTimes(m) {
  const day = ymd(haramDay()), key = 'bzHT-' + m;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.day === day) return (haramTimes[m] = c.t); } catch {}
  try {
    const [y, mo, d] = day.split('-');
    const j = await (await fetch(`https://api.aladhan.com/v1/timings/${d}-${mo}-${y}?latitude=${MOSQUE[m].lat}&longitude=${MOSQUE[m].lon}&method=4&timezonestring=Asia/Riyadh`)).json();
    const t = {}; IMAM_PRAYERS.forEach(([k]) => { const cap = k[0].toUpperCase() + k.slice(1); t[k] = String(j.data.timings[cap === 'Dhuhr' ? 'Dhuhr' : cap]).slice(0, 5); });
    haramTimes[m] = t; try { localStorage.setItem(key, JSON.stringify({ day, t })); } catch {}
  } catch {}
  return haramTimes[m];
}
const hm12 = hm => { if (!hm) return ''; let [h, mi] = hm.split(':').map(Number); const am = h < 12; h = h % 12 || 12; return `${arNum(h)}:${arNum(String(mi).padStart(2, '0'))} ${window.BZL && !BZL.ar ? (am ? 'AM' : 'PM') : (am ? 'ص' : 'م')}`; };
function arNum(v) { return window.BZL ? BZL.digits(v) : String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }
/** The next prayer at the mosque (by Makkah time) with its imam, or null. */
function nextImam(m) {
  const t = haramTimes[m], sl = imamsFor(m); if (!t || !sl) return null;
  const now = haramDay(), mins = now.getHours() * 60 + now.getMinutes();
  const fri = now.getDay() === 5;
  for (const [k, n] of IMAM_PRAYERS) { const [h, mi] = (t[k] || '0:0').split(':').map(Number); const jum = fri && k === 'dhuhr', tm = haramTiming(m); if (h * 60 + mi + (jum ? tm.khutbah : tm.iqama[k]) + tm.pray[k] > mins && sl[k] && sl[k].imam) return { key: k, name: jum ? 'الجمعة' : n, time: t[k], ...sl[k] }; }
  return null;
}
/** What is happening in the mosque now (Makkah time): the adhan, the wait for the iqama, the prayer, Friday's khutbah, or the next adhan. */
const HARAM_IQAMA = { fajr: 25, dhuhr: 20, asr: 20, maghrib: 10, isha: 20 };
const HARAM_PRAY = { fajr: 12, dhuhr: 10, asr: 10, maghrib: 9, isha: 10 };
/** The minutes set in the dashboard (adhan → iqama, the prayer, the adhan, Friday's khutbah), or the usual ones. */
function haramTiming(m) {
  const t = imams().timing || {}, x = t[m] || {};
  return { iqama: { ...HARAM_IQAMA, ...(x.iqama || {}) }, pray: { ...HARAM_PRAY, ...(x.pray || {}) }, adhan: +t.adhan || 4, khutbah: +t.khutbah || 30, before: t.before == null || t.before === '' ? 30 : +t.before };
}
const hms = v => `${String(Math.floor(v / 3600)).padStart(2, '0')}:${String(Math.floor(v % 3600 / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
function haramState(m) {
  const t = haramTimes[m]; if (!t) return null;
  const now = haramDay(), sec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(), fri = now.getDay() === 5;
  const at = k => { const [h, mi] = String(t[k] || '0:0').split(':').map(Number); return h * 3600 + mi * 60; };
  const who = (k, jum) => { const sl = imamsFor(m); const p = sl && sl[k] && imamById(sl[k].imam); return p ? `${jum ? 'يخطب' : 'بإمامة'} الشيخ ${p.name}` : ''; };
  // step: 1 = the adhan, 2 = waiting for the iqama (or the khutbah), 3 = the prayer
  const tm = haramTiming(m), ad = tm.adhan * 60;
  for (const [k, n] of IMAM_PRAYERS) {
    const p = at(k), jum = fri && k === 'dhuhr', name = jum ? 'الجمعة' : n;
    const iq = (jum ? tm.khutbah : tm.iqama[k]) * 60, end = p + iq + tm.pray[k] * 60;
    if (sec >= p && sec < p + ad) return { kind: 'now', step: 1, key: k, label: `يُرفع الآن أذان ${name}`, value: 'حيّ على الصلاة', sub: '' };
    if (sec >= p + ad && sec < p + iq) return jum ? { kind: 'now', step: 2, key: k, label: 'خطبة الجمعة', value: 'تُلقى الآن', sub: who(k, true) }
      : { kind: 'wait', step: 2, key: k, label: `تُقام صلاة ${name} بعد`, value: hms(p + iq - sec), sub: who(k) };
    if (sec >= p + iq && sec < end) return { kind: 'now', step: 3, key: k, label: `صلاة ${name}`, value: 'أُقيمت الصلاة', sub: who(k) };
  }
  for (const [k, n] of IMAM_PRAYERS) { const p = at(k); if (p > sec) return { kind: 'next', step: 0, key: k, label: `أذان ${fri && k === 'dhuhr' ? 'الجمعة' : n} في ${MOSQUE[m].short} بعد`, value: hms(p - sec), remain: p - sec, sub: '' }; }
  return { kind: 'next', step: 0, key: 'fajr', label: `أذان الفجر في ${MOSQUE[m].short} بعد`, value: hms(86400 - sec + at('fajr')), remain: 86400 - sec + at('fajr'), sub: '' };
}
const STEPS = ['الأذان', 'الإقامة', 'الصلاة'];
const stepsHtml = st => `<span class="hs-steps" aria-hidden="true">${STEPS.map((x, i) => `<em class="${st.step > i ? 'done' : ''}${st.step === i + 1 ? ' cur' : ''}">${x}</em>`).join('')}</span>`;
/** Every second: the stream's box (adhan / iqama / prayer / next adhan in the mosque) and the live page's card. */
function tickHaram() {
  const m = liveMosque(), st = haramState(m);
  const box = $('#stagePrayer');
  if (box && st) {
    box.hidden = (site().live || {}).showPrayer === false || $('#liveStage').hidden;
    box.classList.toggle('now', st.kind !== 'next'); box.classList.toggle('word', st.kind === 'now');
    $('#stagePrayerName').textContent = st.label; $('#stagePrayerLeft').textContent = st.value;
    let sp = $('#stageSteps'); if (!sp) { sp = document.createElement('span'); sp.id = 'stageSteps'; box.appendChild(sp); }
    sp.innerHTML = st.step ? stepsHtml(st) : '';
  }
  const ln = $('#liveState');
  if (ln) {
    ln.hidden = !st;
    if (st) { ln.classList.toggle('now', st.kind !== 'next'); ln.classList.toggle('word', st.kind === 'now'); ln.innerHTML = `<span class="hs-dot" aria-hidden="true"></span><span class="hs-copy"><span>${esc(st.label)}</span>${st.sub ? `<small>${esc(st.sub)}</small>` : ''}</span><b dir="${st.kind === 'wait' || st.kind === 'next' ? 'ltr' : 'auto'}">${esc(st.value)}</b>${st.step ? stepsHtml(st) : ''}`; }
  }
  imamLine(m, st);
  if (st && tickHaram.k !== st.kind + st.key) { const first = tickHaram.k === undefined; tickHaram.k = st.kind + st.key; if (!first) { stageImam(); if (S.route && S.route.name === 'live') renderImams(m); } }
}
setInterval(tickHaram, 1000);

const imamPic = (p, cls = '') => p && p.photo ? `<span class="arch ${cls}"><img src="${esc(p.photo)}" alt="" loading="lazy"></span>` : `<span class="arch ${cls} empty"><b>${esc((p?.name || '؟').replace(/^(أ\.د\.|د\.)\s*/, '').charAt(0))}</b></span>`;
function mosqueChips(id, onPick) {
  const box = $(id); if (!box) return;
  box.hidden = !madinahOn();
  const cur = liveMosque();
  box.innerHTML = Object.entries(MOSQUE).map(([k, v]) => `<button type="button" data-m="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${k === 'mk' ? 'الحرم المكي' : 'المسجد النبوي'}</button>`).join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.m === liveMosque()) return; setLiveMosque(b.dataset.m); onPick(b.dataset.m); });
}

/* ------------------------------------------------------------------ live stage on the home page */
const stage = { loaded: false, sound: false, src: '' };
function stageCmd(func, args = []) { const f = $('#stageVideo iframe'); try { f && f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch {} }
let adhanHold = (() => {   // opened from an adhan notification: keep the live stream still from the first moment
  try { if (new URLSearchParams(location.search).get('adhan')) return true;
    const t = Number(localStorage.getItem('bzAdhanTestAt')) || 0; return t > 0 && Math.abs(Date.now() - t) < 3 * 60000; } catch (e) { return false; }
})();   // the adhan is about to play / playing: keep the live stream still
function stageLoad(play) {
  // the adhan is about to start: the stream waits until the adhan is sounding (adhanLive), then plays silently
  if (adhanHold && play && !(adhan && !adhan.paused)) return;
  if (adhanHold) stageMute();
  const live = liveOf();
  const p = new URLSearchParams({ autoplay: '1', mute: stage.sound ? '0' : '1', playsinline: '1', rel: '0', modestbranding: '1', enablejsapi: '1', controls: '0', iv_load_policy: '3', disablekb: '1' });
  const src = liveEmbed(liveMosque(), p);
  if (stage.src === src) { if (play) stageCmd('playVideo'); return; }
  stage.src = src; stage.loaded = true; stage.m = liveMosque();
  const box = $('#stageVideo'); box.querySelector('iframe')?.remove();
  const f = document.createElement('iframe');
  f.title = live.title || 'البث المباشر'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = src;
  f.onload = () => { setTimeout(() => $('#stagePoster').classList.add('gone'), 1200); if (adhanHold) setTimeout(() => stageCmd('mute'), 300); };
  box.appendChild(f);
}
/** «العشاء الليلة: الشيخ …» under the stream title. */
async function stageImam() {
  const el = $('#stageImam'); if (!el) return;
  const m = liveMosque(); await loadHaramTimes(m);
  if (m !== liveMosque()) return;
  tickHaram();
  imamLine(m, haramState(m));
}
/** The stream's line «who leads the prayer»: it appears a while before the adhan (the dashboard's «before», 0 = always)
 *  with the prayer's time, stays through the adhan, the iqama and the prayer, then moves to the next prayer. */
function imamLine(m, st) {
  const el = $('#stageImam'); if (!el) return;
  const n = nextImam(m), p = n && imamById(n.imam);
  if (!p || !st) { el.hidden = true; return; }
  const before = haramTiming(m).before, during = st.kind !== 'next' && st.key === n.key;
  const [h, mi] = String(n.time || '0:0').split(':').map(Number), d = haramDay(), left = (h * 60 + mi) * 60 - (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds());
  const show = during || before === 0 || (left > 0 && left <= before * 60);
  el.hidden = !show; if (!show) return;
  const txt = during ? `يؤم صلاة ${n.name} الآن: الشيخ ${p.name}` : `يؤم صلاة ${n.name} الساعة ${hm12(n.time)}: الشيخ ${p.name}`;
  if (el.textContent !== txt) el.textContent = txt;
}
function renderStage() {
  const el = $('#liveStage'); if (!el || el.hidden) return;
  const live = site().live || {}, m = liveMosque(), lv = liveOf(m);
  $('#stageTitle').textContent = lv.title;
  $('#stageCity').textContent = MOSQUE[m].city;
  $('#stagePoster').style.backgroundImage = livePoster(m);
  $('#stagePrayer').hidden = live.showPrayer === false || !S.prayers;
  mosqueChips('#stageMosque', () => { $('#stagePoster').classList.remove('gone'); stage.src = ''; renderStage(); stageLoad(true); });
  stageImam();
  if (stage.bound) { if (stage.loaded && stage.m && stage.m !== m) { stage.src = ''; stageLoad(true); } return; }
  stage.bound = true;
  $('#stagePlay').onclick = () => { stageLoad(true); $('#stagePoster').classList.add('gone'); };
  $('#stageSound').onclick = () => {
    if (!stage.loaded) stageLoad(true);
    stage.sound = !stage.sound;
    if (stage.sound && adhan && !adhan.paused) stopAdhan();
    if (stage.sound) { if (!audio().paused) audio().pause(); stopAyah(); setTimeout(() => { stageCmd('unMute'); stageCmd('setVolume', [100]); stageCmd('playVideo'); }, stage.loaded ? 0 : 1500); }
    else stageCmd('mute');
    $('#stageSound').setAttribute('aria-pressed', String(stage.sound));
    $('#stageSound span').textContent = stage.sound ? 'كتم الصوت' : 'تشغيل الصوت';
  };
  $('#stageFull').onclick = () => { const fr = $('.stage-frame'); fr.classList.add('interactive'); (fr.requestFullscreen || fr.webkitRequestFullscreen || (() => {})).call(fr); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) $('.stage-frame').classList.remove('interactive'); });
  // Load the stream only when it is on screen (and after the intro), to keep the first paint fast.
  const auto = live.autoplayHome !== false;
  const start = () => { if (!auto) return; const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting && S.route.name === 'home') { stageLoad(true); } else if (stage.loaded && !e.isIntersecting) stageCmd('pauseVideo'); }); }, { threshold: .25 }); io.observe(el); };
  if (document.documentElement.classList.contains('show-intro')) setTimeout(start, 3600); else start();
}
function stageMute() { if (stage.sound) { stage.sound = false; stageCmd('mute'); $('#stageSound').setAttribute('aria-pressed', 'false'); $('#stageSound span').textContent = 'تشغيل الصوت'; } }

/* ------------------------------------------------------------------ greeting by name */
const NAME_KEY = 'bzVisitorName';
function greetWord() { const h = new Date().getHours(); return h >= 4 && h < 12 ? 'صباح الخير' : h >= 12 && h < 17 ? 'طاب يومك' : 'مساء الخير'; }
function renderGreeting() {
  const el = $('#greet'); if (!el) return;
  if (!feat('greeting')) { el.hidden = true; return; }
  const name = String(store.get(NAME_KEY, '') || '').trim();
  el.hidden = false;
  el.innerHTML = name ? `${greetWord()}، ${esc(name)}<button type="button" data-name-edit>تغيير</button>` : `${greetWord()}، أهلًا بك<button type="button" data-name-edit>عرّفنا باسمك</button>`;
  el.querySelector('[data-name-edit]').onclick = nameSheet;
  const g = $('#hqGreet');
  if (g) { g.textContent = name ? `${greetWord()} يا ${name}` : `${greetWord()}، أهلًا بك`; g.onclick = nameSheet; }
  const dt = $('#hqDate'); if (dt) dt.textContent = [$('#hijriDate') ? $('#hijriDate').textContent : '', S.loc ? (S.loc.label || S.loc.city || '').split('،')[0] : ''].filter(Boolean).join(' · ');
  mqHome();
}
/** In the app the home page reads top to bottom: live, greeting + next prayer, shortcuts, «تابع»، videos, latest, weekly,
    reciters, ayah & dua, then more to explore. The website keeps its hero layout. */
/** home shortcuts: always full rows of four. The visitor can pick their own (4 or 8, in their order); otherwise the
    defaults, with stand-ins filling in for sections that are turned off. */
const tileAvail = el => { if (el.hidden) return false; const was = el.className; el.classList.remove('hq-cut', 'hq-off'); el.classList.add('hq-on'); const ok = getComputedStyle(el).display !== 'none'; el.className = was; return ok; };
function balanceTiles() {
  const nav = $('#homeTiles .hq-tiles'); if (!nav) return;
  const tiles = $$('#homeTiles .hq-tiles > *');
  tiles.forEach(el => { el.classList.remove('hq-on', 'hq-cut', 'hq-off'); el.style.order = ''; });
  const mine = (store.get('bzTiles', null) || []).filter(k => typeof k === 'string');
  const vis = el => !el.hidden && getComputedStyle(el).display !== 'none';
  if (mine.length) {
    const byKey = Object.fromEntries(tiles.map(el => [el.dataset.t, el]));
    let chosen = mine.map(k => byKey[k]).filter(el => el && tileAvail(el));
    // a section the visitor picked was turned off: fill from the defaults so rows stay even
    if (chosen.length % 4) tiles.filter(el => !chosen.includes(el) && tileAvail(el)).forEach(el => { if (chosen.length % 4) chosen.push(el); });
    tiles.forEach(el => el.classList.add('hq-off'));
    chosen.slice(0, 8).forEach((el, i) => { el.classList.remove('hq-off'); el.classList.add('hq-on'); el.style.order = i; });
    return;
  }
  let n = tiles.filter(el => !el.classList.contains('hq-x') && vis(el)).length;
  tiles.filter(el => el.classList.contains('hq-x')).forEach(el => { if (n >= 8) return; el.classList.add('hq-on'); if (vis(el)) n++; else el.classList.remove('hq-on'); });
  const shown = tiles.filter(vis); if (shown.length > 4 && shown.length % 4) shown.slice(shown.length - shown.length % 4).forEach(el => el.classList.add('hq-cut'));
}
function tilesSheet() {
  const tiles = $$('#homeTiles .hq-tiles > *').filter(tileAvail);
  const cur = tiles.filter(el => !el.classList.contains('hq-off') && !el.classList.contains('hq-cut') && getComputedStyle(el).display !== 'none')
    .sort((x, y) => (Number(x.style.order) || 0) - (Number(y.style.order) || 0)).map(el => el.dataset.t);
  let pick = cur.slice();
  const info = el => ({ k: el.dataset.t, label: el.querySelector('span').textContent, ic: el.querySelector('i').innerHTML });
  const all = tiles.map(info);
  const draw = () => {
    const n = pick.length, ok = n === 4 || n === 8;
    $('#sheetBody').innerHTML = `<p class="hint">اختر ٤ أو ٨ اختصارات بالترتيب الذي تفضّله، ليبقى الشكل متساويًا.</p>
      <div class="hq-pick">${all.map(t => { const i = pick.indexOf(t.k); return `<button type="button" data-k="${esc(t.k)}" class="${i >= 0 ? 'on' : ''}" aria-pressed="${i >= 0}"><i>${t.ic}</i><span>${esc(t.label)}</span>${i >= 0 ? `<b>${(i + 1).toLocaleString(LOC())}</b>` : ''}</button>`; }).join('')}</div>
      <div class="actions hq-pick-acts"><button class="btn gold" id="hqSave" ${ok ? '' : 'disabled'}>${ok ? 'حفظ' : `اخترت ${n.toLocaleString(LOC())} — اختر ٤ أو ٨`}</button><button class="btn ghost" id="hqReset">استعادة الافتراضي</button></div>`;
  };
  openSheet('تخصيص الاختصارات', ''); draw();
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-k]');
    if (b) { const k = b.dataset.k, i = pick.indexOf(k); if (i >= 0) pick.splice(i, 1); else if (pick.length < 8) pick.push(k); else toast('الحد الأقصى ٨ اختصارات'); draw(); return; }
    if (e.target.closest('#hqSave')) { store.set('bzTiles', pick); balanceTiles(); swapFx($('#homeTiles .hq-tiles')); closeSheet(); toast('حُفظت اختصاراتك'); return; }
    if (e.target.closest('#hqReset')) { store.del('bzTiles'); balanceTiles(); swapFx($('#homeTiles .hq-tiles')); closeSheet(); toast('عادت الاختصارات الافتراضية'); }
  };
}
function arrangeAppHome() {
  const home = document.querySelector('[data-view="home"]'); if (!home || !APP || home.dataset.arranged) return;
  home.dataset.arranged = '1';
  const pick = sel => { const el = $(sel); if (el && !el.classList.contains('wrap')) el.classList.add('wrap'); return el; };
  const order = ['#liveStage', '#homeQuick', '#prayerBand', '#homeTiles', '#resumeBlock', '#vidBand', '.latest-block', '#weeklyBlock', '.reciters-block', '.daily-grid', '#homeExplore'].map(pick).filter(Boolean);
  const tail = $('#liveBand');
  order.forEach(el => home.insertBefore(el, tail));
  $('.home-grid') && ($('.home-grid').hidden = true);
  home.addEventListener('click', e => { if (e.target.closest('#hqEdit')) { tilesSheet(); return; } const q = e.target.closest('[data-quick]'); if (q) { if (q.dataset.quick === 'prayer') prayerSheet(); else if (q.dataset.quick === 'qibla') qiblaSheet(); } });
}
function nameSheet() {
  openSheet('اسمك في الموقع', `<form class="form" id="nameForm"><p class="hint">اكتب اسمك هنا للترحيب بك.</p><input type="text" id="nameIn" maxlength="30" placeholder="مثال: أحمد" value="${esc(store.get(NAME_KEY, '') || '')}"><div class="actions"><button class="btn gold">حفظ</button>${store.get(NAME_KEY, '') ? '<button type="button" class="btn ghost" id="nameDel">حذف الاسم</button>' : ''}</div></form>`);
  $('#nameForm').onsubmit = e => { e.preventDefault(); const v = $('#nameIn').value.trim().slice(0, 30); store.set(NAME_KEY, v); closeSheet(); renderGreeting(); if (v) { toast(`أهلًا ${v}`); track('name', { visitorName: v }); } };
  $('#nameDel') && ($('#nameDel').onclick = () => { store.del(NAME_KEY); closeSheet(); renderGreeting(); });
}

/* ------------------------------------------------------------------ timeline */
const hijriFmt = (() => { try { return new Intl.DateTimeFormat(window.BZL ? BZL.intl('ca-islamic-umalqura-nu-latn') : 'ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return null; } })();
const hijriYear = (() => { try { return new Intl.DateTimeFormat(window.BZL ? BZL.intl('ca-islamic-umalqura-nu-latn') : 'ar-SA-u-ca-islamic-umalqura-nu-latn', { year: 'numeric' }); } catch { return null; } })();
const gregFmt = new Intl.DateTimeFormat(window.BZL && !BZL.ar ? BZL.code : 'ar', { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn' });
function renderTimeline() {
  const f = S.tlFilter || 'all';
  $$('#tlFilter [data-f]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.f === f)));
  $('#tlFilter').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { S.tlFilter = b.dataset.f; renderTimeline(); } };
  const items = [];
  if (f !== 'tracks') (S.data.events || []).forEach(ev => { const d = Date.parse(ev.date || ev.publishAt || ev.createdAt || ''); if (Number.isFinite(d)) items.push({ d, ev }); });
  if (f !== 'events') tracks().forEach(t => { const d = Date.parse(t.recordedAt || t.createdAt || ''); if (Number.isFinite(d)) items.push({ d, t }); });
  items.sort((a, b) => b.d - a.d);
  let lastYear = '', html = '';
  items.forEach(x => {
    const date = new Date(x.d);
    const yr = hijriYear ? hijriYear.format(date) : String(date.getFullYear());
    if (yr !== lastYear) { html += `<li class="tl-year">${esc(yr)}</li>`; lastYear = yr; }
    const when = `${hijriFmt ? hijriFmt.format(date) : ''} — ${gregFmt.format(date)}`;
    if (x.ev) {
      const ev = x.ev;
      html += `<li class="tl-item"><div class="tl-card event"><div><time>${esc(when)}</time><b>${esc(ev.title)}</b>${ev.body ? `<p>${esc(ev.body)}</p>` : ''}${ev.link ? `<div class="tl-actions"><a class="chip" href="${esc(safeUrl(ev.link))}">التفاصيل</a></div>` : ''}</div>${ev.image ? `<img src="${esc(mediaUrl(ev.image))}" alt="" loading="lazy">` : ''}</div></li>`;
    } else {
      const t = x.t, r = reciterById(t.reciterId) || {};
      html += `<li class="tl-item"><div class="tl-card"><div><time>${esc(when)}</time><b>${esc(t.title)}</b><p>${esc([r.name, t.location].filter(Boolean).join(' — '))}</p><div class="tl-actions"><button class="chip" data-tl-play="${esc(t.id)}">${icon('play')}استماع</button></div></div><img src="${esc(trackImg(t))}" alt="" loading="lazy"></div></li>`;
    }
  });
  $('#timeline').innerHTML = html || '<li class="empty">لا توجد عناصر بعد.</li>';
  $('#timeline').onclick = e => { const b = e.target.closest('[data-tl-play]'); if (b) { const t = trackById(b.dataset.tlPlay); playTrack(t.id, { context: [t.id] }); } };
}

function renderReciterRow(el, rs, activeId = '') {
  el.innerHTML = rs.map(r => `<a class="reciter${String(r.id) === String(activeId) ? ' active' : ''}" href="${href('reciter/' + encodeURIComponent(r.id))}">
    <figure class="mini-arch"><div class="arch-mask"><img src="${esc(mediaUrl(r.image) || IMG_FALLBACK)}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'"></div><svg class="arch-line" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg></figure>
    <span><b>${esc(r.name)}</b><br><small>${tracksOf(r.id).length} تلاوة</small></span></a>`).join('') || '<div class="empty">لا يوجد قرّاء بعد.</div>';
}

/* ------------------------------------------------------------------ recitations */
// «الكل · سمعي · مرئي» shows under the reciters only when the chosen one (or all of them) has both kinds
function recScope() { return S.recFilter ? tracks().filter(t => String(t.reciterId) === S.recFilter) : tracks(); }
function recBoth() { const sc = recScope(), v = sc.filter(isVideo).length; return v > 0 && v < sc.length; }
function recKindNow() { return recBoth() ? S.recKind : 'all'; }
// a reciter's name in two words under his photo: «بدر بن محمد التركي - تلاوات الحرم المكي» → «بدر التركي»
/** a reciter's whole name under his photo (without «الشيخ», a « - …» after it, or «د.»): one line when it fits, else two */
function circleName(n) {
  return String(n || '').replace(/^\s*الشيخ\s+/, '').split(' - ')[0].replace('د.', '').trim().split(/\s+/).filter(Boolean).join(' ');
}
function recFiltered() {
  const kind = recKindNow(), kv = kind === 'video';
  // «الكل»: audio and video together (a video opens its page; «تشغيل الكل» plays the audio ones)
  let a = kind === 'all' ? tracks().slice() : tracks().filter(t => isVideo(t) === kv);
  if (S.recFilter) a = a.filter(t => String(t.reciterId) === S.recFilter);
  const q = norm(S.recQuery.trim());
  if (q) a = a.filter(t => norm(`${t.title} ${t.surah} ${(reciterById(t.reciterId) || {}).name} ${(t.tags || []).join(' ')} ${t.description}`).includes(q));
  return sortTracks(a, S.recSort);
}
function renderRecitations() {
  { const q = QF(), b = $('#qfBanner'); if (b) { const all = QFS(); b.hidden = !all.length || !sec('mushaf'); if (all.length) {
      // one reciter: his picture and name · several: «N مصاحف مرتّلة» and a chip for each reciter, straight to his page
      const n = all.length, short = r => String(r.name || '').replace(/^الشيخ\s+/, '');
      b.classList.toggle('many', n > 1);
      $('#qfBannerAv').innerHTML = n > 1 ? '' : (qfPic(all[0]) ? `<img src="${esc(qfPic(all[0]))}" alt="">` : qfAvatar(all[0]));
      const cnt = n === 2 ? 'مصحفان مرتّلان' : n <= 10 ? `${toArabicNum(n)} مصاحف مرتّلة` : `${toArabicNum(n)} مصحفًا مرتّلًا`;
      $('#qfBannerSub').textContent = n > 1 ? `${cnt} بأصوات مختلفة` : `بصوت ${all[0].builtin && !all[0].nameSet ? ((quranReciter() || {}).name || all[0].name) : all[0].name} · ${qfCountLabel(all[0])} متتابعة`;
      $('#qfBannerGo').innerHTML = n > 1 ? `<span>اختر القارئ</span>${icon('chev-l')}` : icon('play');
      $('#qfBannerGo').classList.toggle('txt', n > 1);
      const recs = $('#qfBannerRecs'); recs.hidden = n < 2;
      if (n > 1) recs.innerHTML = all.map(r => `<a class="qf-bn-r${r.featured ? ' fav' : ''}" href="${esc(href(`listen/${r.id}`))}" data-q="${esc(r.id)}" style="--qh:${qfTone(r)}">${qfAvatar(r)}<span>${esc(short(r))}</span></a>`).join('');
      const w = $('#qfBannerWave'); if (!w.firstChild) w.innerHTML = qfWave('banner', 0, 72);
      b.onclick = e => { const r = e.target.closest('[data-q]'); e.preventDefault(); go(r ? `listen/${r.dataset.q}` : 'listen'); };
      b.onkeydown = e => { if (e.key === 'Enter' && !e.target.closest('[data-q]')) go('listen'); };
    } } }
  const sc = recScope(), nsv = sc.filter(isVideo).length, both = recBoth(), kind = recKindNow(), kv = kind === 'video';
  { const k = $('#recKind'); k.hidden = !both; $('#recNA').textContent = sc.length - nsv; $('#recNV').textContent = nsv; $('#recNT').textContent = sc.length;
    k.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === kind)));
    k.onclick = e => { const b = e.target.closest('[data-k]'); if (!b || b.dataset.k === kind) return; S.recKind = b.dataset.k; renderRecitations(); swapFx($(S.recKind === 'video' ? '#recVideo' : '#recList')); }; }
  if (kv) { const b = $('#qfBanner'); if (b) b.hidden = true; }
  renderColRow($('#recCols'), kv ? [] : colShown(S.recFilter));
  $('#recPlayAll').hidden = kv; $('#recList').hidden = kv; $('#recVideo').hidden = !kv;
  // the reciters as round photos (as stories), «الكل» first; the chosen one has a ring
  const chips = $('#recReciters');
  const nOf = r => tracks().filter(t => t.reciterId === r.id).length;
  const grid = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2"/></g></svg>';
  chips.innerHTML = `<button class="rcirc all" role="tab" data-r="" aria-selected="${!S.recFilter}"><span class="ph">${grid}</span><b>الكل</b><small>${tracks().length} تلاوة</small></button>` + reciters().filter(r => nOf(r)).map(r => `<button class="rcirc" role="tab" data-r="${esc(r.id)}" aria-selected="${S.recFilter === String(r.id)}" title="${esc(r.name)}"><span class="ph"><img src="${esc(mediaUrl(r.image) || IMG_FALLBACK)}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'"></span><b>${esc(circleName(r.name))}</b><small>${nOf(r)} تلاوة</small></button>`).join('');
  chips.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; S.recFilter = b.dataset.r === S.recFilter ? '' : b.dataset.r; renderRecitations(); swapFx($(recKindNow() === 'video' ? '#recVideo' : '#recList')); };
  const a = recFiltered();
  if (kv) {
    $('#recCount').textContent = `${a.length} ${a.length === 1 ? 'تلاوة مرئية' : 'تلاوات مرئية'}${S.recFilter ? ` للشيخ ${((reciterById(S.recFilter) || {}).name || '').replace(/^الشيخ\s+/, '')}` : ''}`;
    const [first, ...rest] = a;
    $('#recVideo').innerHTML = a.length ? `${vidCard(first, 'hero')}<div class="vgrid">${rest.map(t => vidCard(t)).join('')}</div>` : `<div class="empty">لا توجد نتائج${S.recQuery ? ` لـ «${esc(S.recQuery)}»` : ''}.</div>`;
    return;
  }
  $('#recCount').textContent = `${a.length} تلاوة${S.recFilter ? ` للشيخ ${((reciterById(S.recFilter) || {}).name || '').replace(/^الشيخ\s+/, '')}` : ` من ${reciters().length} قارئ`}`;
  const el = $('#recList');
  // newest first: in groups — this week, this month, earlier
  const grp = t => { const d = (Date.now() - stamp(t)) / 864e5; return d < 7 ? 'هذا الأسبوع' : d < 31 ? 'هذا الشهر' : 'قبل ذلك'; };
  // headings only when the list really spans more than one period (all old → no «قبل ذلك» on top of a plain list)
  const useG = S.recSort === 'new' && !S.recQuery.trim() && a.length > 6 && new Set(a.map(grp)).size > 1;
  let lastG = '', html = '';
  for (const t of a) { if (useG) { const g = grp(t); if (g !== lastG) { html += `<h3 class="rec-grp">${g}</h3>`; lastG = g; } } html += trackRow(t); }
  el.innerHTML = html || `<div class="empty">لا توجد نتائج${S.recQuery ? ` لـ «${esc(S.recQuery)}»` : ''}.</div>`;
  bindTrackList(el, () => recFiltered().filter(t => !isVideo(t)).map(t => t.id));
  $('#recPlayAll').onclick = () => { const l = recFiltered().filter(t => !isVideo(t)); if (l.length) playTrack(l[0].id, { context: l.map(t => t.id) }); };
}

/* ------------------------------------------------------------------ collections («المجموعات») */
/** Recitations grouped from the dashboard (a year, a Ramadan, a mosque…): their own row and page. */
const COLS = () => ((site().collections) || []).filter(c => c && c.id && String(c.name || '').trim());
const colTracks = id => tracks().filter(t => t.collection === id);
/** the collections that have recitations: the featured first, then the dashboard's order */
const colShown = (rid = '') => { const l = COLS().filter(c => colTracks(c.id).some(t => !rid || t.reciterId === rid)); return [...l.filter(c => c.featured), ...l.filter(c => !c.featured)]; };
const colOf = t => t && t.collection ? COLS().find(c => c.id === t.collection) : null;
/** «تلاوات ١٤٢٥هـ» → «١٤٢٥هـ» on a recitation's line (the reciter is already written there) */
const colShort = c => String(c.name).replace(/^(تلاوات|مجموعة)\s+/, '');
const colDur = l => l.reduce((n, t) => n + (Number(t.durationSec) || 0), 0);
const colDurText = s => { const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? (h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : `${toArabicNum(h)} ${h <= 10 ? 'ساعات' : 'ساعة'}`) : m ? `${toArabicNum(m)} دقيقة` : ''; };
const colIcon = c => ['calendar', 'moon', 'book', 'mic', 'heart', 'bookmark'].includes(c.icon) ? c.icon : 'calendar';
function colCard(c) {
  const l = colTracks(c.id), rc = reciterById(c.reciterId), fresh = l.some(isNew);
  // each piece in its own span, so the translation can match each one
  const sub = [rc && !S.route.name.startsWith('reciter') ? rc.name.replace(/^الشيخ\s+/, '') : c.desc, `${toArabicNum(l.length)} تلاوة`].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(' · ');
  return `<a class="col-card${c.featured ? ' fav' : ''}" href="${esc(href(`collection/${c.id}`))}" data-col="${esc(c.id)}">${fresh ? '<span class="col-new">جديد</span>' : ''}
    ${c.cover ? `<img class="col-cover" src="${esc(mediaUrl(c.cover))}" alt="" loading="lazy">` : `<span class="col-ic">${icon(colIcon(c))}</span>`}<b data-notr>${esc(c.name)}</b><small>${sub}</small></a>`;
}
function renderColRow(el, list) {
  if (!el) return;
  el.hidden = !list.length; if (!list.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<header class="block-head"><h2>المجموعات</h2></header><div class="col-row">${list.map(colCard).join('')}</div>`;
  el.onclick = e => { const a = e.target.closest('[data-col]'); if (!a) return; e.preventDefault(); go(`collection/${a.dataset.col}`); };
}
const COLV = { f: 'mushaf' };
function renderCollection(id) {
  const c = COLS().find(x => x.id === id), el = $('#colView'); if (!c || !el) return;
  const all = colTracks(id), rc = reciterById(c.reciterId), saved = new Set(list(K.offline));
  const prayerTag = t => (t.tags || []).includes('في الصلاة');
  const byMushaf = (a, b) => (Number(a.surahNumber) || 999) - (Number(b.surahNumber) || 999) || stamp(a) - stamp(b);
  const l = (COLV.f === 'prayer' ? all.filter(prayerTag) : COLV.f === 'saved' ? all.filter(t => saved.has(String(t.id))) : all).slice().sort(COLV.f === 'new' ? (a, b) => stamp(b) - stamp(a) : byMushaf);
  const who = rc ? rc.name : (c.desc || '');
  el.innerHTML = `<a class="back-link" href="${esc(href(rc ? `reciter/${rc.id}` : 'recitations'))}">${icon('chev-r')}${rc ? esc(rc.name) : 'كل التلاوات'}</a>
    <header class="col-hero${c.cover ? ' has-cover' : ''}">${c.cover ? `<img class="col-hero-img" src="${esc(mediaUrl(c.cover))}" alt="">` : ''}<small>مجموعة</small><h1 data-notr>${esc(c.name)}</h1>
      <p>${[who, `${toArabicNum(all.length)} تلاوة`, colDurText(colDur(all))].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(' · ')}</p>
      <div class="col-actions"><button class="btn gold" id="colPlay">${icon('play')}تشغيل الكل</button>${feat('offline') && site().allowDownloads !== false ? `<button class="btn ghost" id="colSave">${icon('download')}حفظ الكل</button>` : ''}<button class="btn ghost" id="colShare">${icon('share')}مشاركة</button></div></header>
    <div class="chips-row" id="colF" role="tablist" aria-label="ترتيب وتصفية">${[['mushaf', 'بترتيب المصحف'], ['new', 'الأحدث'], ...(all.some(prayerTag) ? [['prayer', 'في الصلاة']] : []), ...(all.some(t => saved.has(String(t.id))) ? [['saved', 'المحفوظة']] : [])].map(([k, n]) => `<button class="chip" role="tab" data-f="${k}" aria-selected="${COLV.f === k}">${n}</button>`).join('')}</div>
    <div class="track-list" id="colList">${l.map(t => trackRow(t, { hideReciter: !!rc, inCol: true })).join('') || '<div class="empty">لا توجد تلاوات هنا.</div>'}</div>`;
  bindTrackList($('#colList'), l.map(t => t.id));
  $('#colF').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; COLV.f = b.dataset.f; renderCollection(id); };
  $('#colPlay').onclick = () => { const p = l.filter(t => !isVideo(t)); if (p.length) playTrack(p[0].id, { context: p.map(t => t.id) }); };
  $('#colShare').onclick = () => share({ title: c.name, text: `${c.name}${rc ? ' — ' + rc.name : ''}`, url: new URL(href(`collection/${id}`), location.origin).href });
  $('#colSave') && ($('#colSave').onclick = async () => {
    const todo = all.filter(t => !isVideo(t) && t.downloadable !== false && !list(K.offline).includes(String(t.id)));
    if (!todo.length) { toast('كل تلاوات المجموعة محفوظة'); return; }
    const b = $('#colSave'); b.disabled = true;
    for (let i = 0; i < todo.length; i++) { if (b.isConnected) b.textContent = `جارٍ الحفظ ${toArabicNum(i + 1)} من ${toArabicNum(todo.length)}`; await toggleOffline(todo[i]); }
    toast(`حُفظت ${toArabicNum(todo.length)} تلاوة — تعمل بدون إنترنت`);
  });
}

/* ------------------------------------------------------------------ reciter page */
function renderReciter(id) {
  const r = reciterById(id); if (!r) return;
  const list_ = sortTracks(tracksOf(id), 'new');
  $('#rcImg').src = mediaUrl(r.image) || IMG_FALLBACK;
  $('#rcImg').onerror = () => { $('#rcImg').src = IMG_FALLBACK; };
  $('#rcName').textContent = r.name;
  $('#rcBio').textContent = r.bio || `${list_.length} تلاوة متاحة للاستماع والتنزيل.`;
  renderColRow($('#rcCols'), colShown(id));
  const el = $('#rcList');
  el.innerHTML = list_.map(t => trackRow(t, { hideReciter: true })).join('') || '<div class="empty">لا توجد تلاوات منشورة لهذا القارئ بعد.</div>';
  bindTrackList(el, list_.map(t => t.id));
  $('#rcPlay').onclick = () => list_.length && playTrack(list_[0].id, { context: list_.map(t => t.id) });
  $('#rcShuffle').onclick = () => { if (!list_.length) return; S.shuffle = true; syncPlayerButtons(); const i = Math.floor(Math.random() * list_.length); playTrack(list_[i].id, { context: list_.map(t => t.id) }); };
  $('#rcShare').onclick = () => { const u = new URL(href(`reciter/${encodeURIComponent(id)}`), location.origin); share({ title: r.name, text: `تلاوات ${r.name}`, url: u.href }); };
  renderReciterRow($('#rcOthers'), reciters().filter(x => String(x.id) !== String(id)));
}

/* ------------------------------------------------------------------ library */
function renderLibrary() {
  $$('#libTabs [data-lib]').forEach(b => {
    b.setAttribute('aria-selected', String(b.dataset.lib === S.libTab));
    const f = { later: 'listenLater', playlists: 'playlists', offline: 'offline', recent: 'recentlyPlayed' }[b.dataset.lib];
    b.hidden = f ? !feat(f) : false;
  });
  const body = $('#libBody');
  const rows = (ids, extra) => { const ts = ids.map(trackById).filter(Boolean); return ts.length ? `<div class="track-list">${ts.map(t => trackRow(t, { extra: extra ? extra(t) : '' })).join('')}</div>` : ''; };
  const empty = (msg) => `<div class="empty">${msg}<br><a class="btn ghost" href="${href('recitations')}">تصفّح التلاوات</a></div>`;
  let html = '', ctx = [];
  const tab = S.libTab;
  if (tab === 'favs') { ctx = list(K.favs); html = rows(ctx) || empty('اضغط على القلب بجانب أي تلاوة لتظهر هنا.'); }
  else if (tab === 'later') { ctx = list(K.later); html = rows(ctx) || empty('أضف تلاوات لتسمعها لاحقًا.'); }
  else if (tab === 'recent') { ctx = list(K.recent); html = ctx.length ? `<div class="lib-tools"><button class="chip" id="clearHist">${icon('trash')}مسح السجل</button></div>` + rows(ctx, () => `<button class="icon-btn" data-act="histremove" aria-label="حذف من السجل">${icon('close')}</button>`) : empty('لم تستمع لأي تلاوة بعد.'); }
  else if (tab === 'offline') { ctx = list(K.offline); html = rows(ctx) || empty('احفظ تلاوة من قائمة «خيارات أخرى» لتسمعها بدون إنترنت.'); }
  else if (tab === 'queue') {
    ctx = S.queue;
    html = ctx.length ? `<div class="lib-tools"><button class="chip" id="playQueue">${icon('play')}تشغيل القائمة</button><button class="chip" id="clearQueue">${icon('trash')}مسح القائمة</button></div>` + rows(ctx, () => `<button class="icon-btn" data-act="qup" aria-label="تحريك لأعلى">${icon('up')}</button><button class="icon-btn" data-act="qremove" aria-label="إزالة">${icon('close')}</button>`) : empty('قائمة الانتظار فارغة. أضف تلاوات من «خيارات أخرى».');
  } else if (tab === 'playlists') {
    const p = store.get(K.playlists, {}); const open = S.openPlaylist;
    if (open && p[open]) {
      ctx = p[open].map(String);
      html = `<div class="lib-tools"><button class="chip" id="plBack">${icon('chev-r')}كل القوائم</button><button class="chip" id="plPlay">${icon('play')}تشغيل</button><button class="chip" id="plDel">${icon('trash')}حذف القائمة</button></div><h2 style="margin:10px 0 12px">${esc(open)}</h2>` + (rows(ctx, () => `<button class="icon-btn" data-act="plremove" data-pl="${esc(open)}" aria-label="إزالة من القائمة">${icon('close')}</button>`) || '<div class="empty">القائمة فارغة.</div>');
    } else {
      S.openPlaylist = '';
      const names = Object.keys(p);
      html = `<form class="lib-tools" id="plNewForm"><input type="text" id="plNewName" placeholder="اسم قائمة جديدة" maxlength="40" style="flex:1;min-width:180px"><button class="btn gold">${icon('plus')}إنشاء</button></form>` +
        (names.length ? `<div class="pl-list">${names.map(n => `<div class="pl-item"><button data-open="${esc(n)}"><b>${esc(n)}</b><small>${(p[n] || []).length} تلاوة</small></button>${icon('chev-l')}</div>`).join('')}</div>` : '<div class="empty">أنشئ قائمة تشغيل خاصة بك، ثم أضف إليها من «خيارات أخرى» بجانب أي تلاوة.</div>');
    }
  }
  body.innerHTML = html;
  const tl = body.querySelector('.track-list'); if (tl) bindTrackList(tl, ctx);
  $('#clearHist')?.addEventListener('click', () => { setList(K.recent, []); renderLibrary(); });
  $('#clearQueue')?.addEventListener('click', () => { S.queue = []; setList(K.queue, []); renderLibrary(); });
  $('#playQueue')?.addEventListener('click', () => { const q = [...S.queue]; if (q.length) playTrack(q[0], { context: q }); });
  $('#plBack')?.addEventListener('click', () => { S.openPlaylist = ''; renderLibrary(); });
  $('#plPlay')?.addEventListener('click', () => ctx.length && playTrack(ctx[0], { context: ctx }));
  $('#plDel')?.addEventListener('click', () => { const p = store.get(K.playlists, {}); delete p[S.openPlaylist]; store.set(K.playlists, p); S.openPlaylist = ''; renderLibrary(); toast('حُذفت القائمة'); });
  $('#plNewForm')?.addEventListener('submit', e => { e.preventDefault(); const n = $('#plNewName').value.trim(); if (!n) return; const p = store.get(K.playlists, {}); p[n] = p[n] || []; store.set(K.playlists, p); renderLibrary(); });
  body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { S.openPlaylist = b.dataset.open; renderLibrary(); });
}

/* ------------------------------------------------------------------ player */
const audio = () => $('#audio');
let gainNode = null, audioCtx = null;
/* The volume boost above 100% routes the player through Web Audio. A recitation served by another site (the whole
   Quran from mp3quran.net) plays SILENT through Web Audio unless that site allows it (CORS) — so such a file always
   plays on a plain player element, and the boost is used only for this site's own files. */
const isExternal = u => { try { return new URL(u, location.href).origin !== location.origin; } catch { return false; } };
function recordListeners(el) {
  if (el._ls) return el; el._ls = [];
  const add = el.addEventListener.bind(el);
  el.addEventListener = (t, f, o) => { el._ls.push([t, f, o]); add(t, f, o); };
  return el;
}
/** A live view of the current player element (closures keep working after the element is replaced). */
const AU = new Proxy({}, { get: (_, k) => { const el = audio(); const v = el[k]; return typeof v === 'function' ? v.bind(el) : v; }, set: (_, k, v) => { audio()[k] = v; return true; } });
/** Leave Web Audio: a fresh player element with the same listeners (the old one stays wired to the boost). */
function plainAudio() {
  const old = audio(); if (!gainNode) return old;
  const el = recordListeners(document.createElement('audio'));
  el.id = 'audio'; el.preload = old.preload || 'metadata'; el.muted = old.muted;
  (old._ls || []).forEach(([t, f, o]) => el.addEventListener(t, f, o));
  try { old.pause(); old.removeAttribute('src'); old.load(); } catch {}
  old.replaceWith(el);
  try { audioCtx && audioCtx.close(); } catch {}
  gainNode = null; audioCtx = null;
  el.volume = Math.min(1, volLevel());
  return el;
}
function volLevel() { return Number(store.get(K.vol, (site().player || {}).defaultVolume ?? 100)) / 100; }
function applyVolume(level, announce = false) {
  level = Math.max(0, Math.min(2, level));
  store.set(K.vol, Math.round(level * 100));
  const a = audio();
  if (level > 1 && !gainNode && !(a.src && isExternal(a.src))) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC(); const src = audioCtx.createMediaElementSource(a); gainNode = audioCtx.createGain();
      src.connect(gainNode); gainNode.connect(audioCtx.destination);
      if (announce) toast('تم تعزيز الصوت فوق 100%');
    } catch { gainNode = null; }
  }
  if (gainNode) { a.volume = 1; gainNode.gain.value = level; if (audioCtx.state === 'suspended') audioCtx.resume(); }
  else a.volume = Math.min(1, level);
  const pct = Math.round(level * 100);
  $('#plVol').value = String(pct); setRange($('#plVol'), pct / 2);
  $('#plVolVal').textContent = pct + '%';
  $('.vol').classList.toggle('muted', a.muted || level === 0);
}

function playTrack(id, opts = {}) {
  const t = trackById(id); if (!t) { toast('هذه التلاوة غير متاحة الآن'); return; }
  if (t.yt) { ytPlay(t, opts); return; }
  if (YTS.on) ytStop();
  if (!S.current || String(S.current.id) !== String(id)) S.repDone = 0;
  let a = audio();
  if (opts.context) { S.context = opts.context.map(String); }
  if (!S.context.includes(String(id))) S.context = [String(id)];
  S.ctxIndex = S.context.indexOf(String(id));
  S.current = t;
  stopAyah(); stopLive();
  { const vv = $('#vpVideo'); if (vv && !vv.paused) vv.pause(); }
  if (isExternal(mediaUrl(t.audio)) && gainNode) a = plainAudio();
  // a long VBR recording with its exact copy (made in the dashboard): play that one, so starting in the middle — resume,
  // «أكمل التلاوة من هنا», a surah in «سور هذه التلاوة» — lands on the right second; the original stays as a fallback
  const exact = ((readable().play || {})[t.id]) ? `${AJAX}?action=bz&do=track_audio&id=${encodeURIComponent(t.id)}&v=${readable().play[t.id]}` : '';
  const candidates = [...new Set([exact, mediaUrl(t.audio), mediaUrl(String(t.audio).normalize('NFC')), mediaUrl(String(t.audio).normalize('NFD'))].filter(Boolean))];
  let ci = 0;
  const resume = store.get(K.resume, {})[t.id];
  const startAt = !opts.from0 && feat('rememberPosition') && resume && resume.time > 10 && (!resume.dur || resume.time < resume.dur - 10) ? resume.time : 0;
  const tryNext = () => {
    if (ci >= candidates.length) { a.onerror = null; toast('تعذّر تشغيل ملف الصوت. جرّب لاحقًا.', 4000); setPlayingUi(false); return; }
    a.onerror = () => { ci++; tryNext(); };
    a.preload = 'auto';
    a.src = candidates[ci];
    a.playbackRate = Number(store.get(K.speed, (site().player || {}).defaultSpeed || 1));
    a.onloadedmetadata = () => { a.onloadedmetadata = null; if (t.quran && Number.isFinite(a.duration)) { const k = qfDurKey(t.qid), m = store.get(k, {}) || {}; m[t.num] = Math.round(a.duration); store.set(k, m); } if (startAt && startAt < a.duration - 5) { a.currentTime = startAt; toast(`متابعة من ${fmt(startAt)}`); } };
    if (opts.autoplay !== false) a.play().catch(err => { if (err && err.name === 'NotAllowedError') { setPlayingUi(false); toast('اضغط زر التشغيل للبدء'); } });
  };
  tryNext();
  if (volLevel() > 1 && !gainNode && !isExternal(candidates[0] || '')) applyVolume(volLevel());   // this site's file: the boost again
  if (opts.autoplay !== false) setPlayingUi(true);
  $('#player').hidden = false; document.body.classList.add('has-player');
  $('#plImg').src = trackImg(t); $('#plImg').onerror = () => { $('#plImg').src = IMG_FALLBACK; };
  $('#plTitle').textContent = t.title;
  { const pw = $('#plWave'); $('#player').classList.toggle('qwave', !!t.quran); if (t.quran) { pw._n = -1; pw.innerHTML = qfWave(`${t.qid}:${t.num}`, 0, 64); } else pw.innerHTML = ''; }
  $('#plReciter').textContent = (reciterById(t.reciterId) || {}).name || t.reciterName || '';
  syncPlayerButtons();
  setList(K.recent, [String(t.id), ...list(K.recent).filter(x => x !== String(t.id))].slice(0, 50));
  rememberTrack(t.id);
  track('play', { id: t.id });
  loadChapters(t);
  mediaSession(t);
  if (opts.open) expandPlayer(true);
  render(true);
}

function togglePlay() {
  const a = audio();
  if (!a.src) { if (S.current) playTrack(S.current.id); return; }
  if (a.paused) { const vv = vEl(); if (vv && !vv.paused) vv.pause(); a.play().catch(() => {}); } else a.pause();
}
function nextIndex(step) {
  const n = S.context.length; if (!n) return -1;
  if (S.shuffle && n > 1) { let i; do { i = Math.floor(Math.random() * n); } while (i === S.ctxIndex); return i; }
  const i = S.ctxIndex + step;
  if (i >= n) return S.repeat === 'all' ? 0 : -1;
  if (i < 0) return S.repeat === 'all' ? n - 1 : 0;
  return i;
}
function playNext(auto = false) {
  if (S.queue.length) {
    const id = S.queue.shift(); setList(K.queue, S.queue);
    if (trackById(id)) { if (!S.context.includes(id)) S.context.splice(S.ctxIndex + 1, 0, id); playTrack(id); return; }
  }
  const i = nextIndex(1);
  if (i < 0) {
    // the end of the list (or a recitation played on its own): the sheikh's next recitation, then the site's next one — as in the apps
    const t = S.current, all = tracks().filter(x => !x.video && x.audio), mine = t ? all.filter(x => x.reciterId === t.reciterId) : [];
    const k = t ? mine.findIndex(x => String(x.id) === String(t.id)) : -1, j = t ? all.findIndex(x => String(x.id) === String(t.id)) : -1;
    const n = (k >= 0 && mine[k + 1] && !S.context.includes(String(mine[k + 1].id)) ? mine[k + 1] : null)
      || (t && all.length > 1 ? Array.from({ length: all.length - 1 }, (_, m) => all[(j + 1 + m + all.length) % all.length]).find(x => String(x.id) !== String(t.id) && !S.context.includes(String(x.id))) : null);
    if (n) { S.context.splice(S.ctxIndex + 1, 0, String(n.id)); playTrack(n.id); return; }
    if (auto) { setPlayingUi(false); toast('انتهت القائمة'); }
    return;
  }
  playTrack(S.context[i]);
}
function playPrev() {
  const a = audio();
  if (a.currentTime > 5) { a.currentTime = 0; return; }
  const i = nextIndex(-1); if (i >= 0) playTrack(S.context[i]);
}
function setPlayingUi(playing) {
  $$('#plPlay,#plPlayMobile').forEach(b => { b.classList.toggle('is-playing', playing); b.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل'); });
  $$('.track').forEach(row => {
    const cur = S.current && row.dataset.id === String(S.current.id);
    row.classList.toggle('current', !!cur); row.classList.toggle('playing', !!cur && playing);
    const ov = row.querySelector('.play-overlay, .pbtn, .tc-play'); if (ov) ov.innerHTML = icon(cur && playing ? 'pause' : 'play');
  });
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  if (S.route.name === 'listen') renderListen();
}
/** ✕ in the small player: stop, remember where it stopped, and hide the player until something is played again. */
function closePlayer() {
  try { saveResume(true); } catch {}
  if (YTS.on) { try { ytStop(); } catch {} }
  const a = audio(); if (a && !a.paused) a.pause();
  if ($('#player').classList.contains('expanded')) expandPlayer(false);
  $('#player').hidden = true; document.body.classList.remove('has-player');
  render(true);
}
function syncPlayerButtons() {
  const t = S.current;
  const fav = t && list(K.favs).includes(String(t.id));
  $('#plFav').classList.toggle('on', !!fav); $('#plFav').setAttribute('aria-pressed', String(!!fav));
  $('#plShuffle').setAttribute('aria-pressed', String(S.shuffle));
  $('#plRepeat').setAttribute('aria-pressed', String(S.repeat !== 'off'));
  $('#plRepeat').setAttribute('aria-label', S.repeat === 'one' ? 'تكرار التلاوة الحالية' : S.repeat === 'n' ? `تكرار ${S.repN} مرات` : S.repeat === 'all' ? 'تكرار القائمة' : 'التكرار متوقف');
  $('#plRepeat').innerHTML = icon('repeat') + (S.repeat === 'one' ? '<small style="position:absolute;font-size:10px;font-weight:700;bottom:4px">1</small>' : S.repeat === 'n' ? `<small style="position:absolute;font-size:10px;font-weight:700;bottom:4px">${S.repN}</small>` : '');
  $('#plSpeed').textContent = `${Number(audio().playbackRate || 1)}×`;
  $('#plSleep').classList.toggle('on', !!S.sleepEnd);
}
function saveResume(force = false) {
  const a = audio(); const t = S.current;
  if (!t || !feat('rememberPosition') || !a.src || a.currentTime < 5) return;
  const now = Date.now(); if (!force && now - (saveResume.at || 0) < 4000) return; saveResume.at = now;
  const r = store.get(K.resume, {});
  r[t.id] = { time: Math.floor(a.currentTime), dur: Math.floor(a.duration || 0), at: now };
  const keys = Object.keys(r).sort((x, y) => r[y].at - r[x].at); keys.slice(25).forEach(k => delete r[k]);
  store.set(K.resume, r);
}
function mediaSession(t) {
  if (!('mediaSession' in navigator)) return;
  const r = reciterById(t.reciterId) || {};
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: r.name || t.reciterName || '', album: site().title || '', artwork: [{ src: trackImg(t), sizes: '512x512' }] });
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => audio().play());
    ms.setActionHandler('pause', () => audio().pause());
    ms.setActionHandler('nexttrack', () => playNext());
    ms.setActionHandler('previoustrack', () => playPrev());
    ms.setActionHandler('seekbackward', d => { audio().currentTime -= d.seekOffset || 10; });
    ms.setActionHandler('seekforward', d => { audio().currentTime += d.seekOffset || 10; });
    ms.setActionHandler('seekto', d => { audio().currentTime = d.seekTime; });
  } catch {}
}
function expandPlayer(on) {
  if (!window.matchMedia('(max-width: 860px)').matches) return;
  $('#player').classList.toggle('expanded', on);
  document.body.style.overflow = on ? 'hidden' : '';
}
function sleepSheet() {
  const opts = [[0, 'إيقاف المؤقت'], [10, '10 دقائق'], [15, '15 دقيقة'], [30, '30 دقيقة'], [45, '45 دقيقة'], [60, 'ساعة'], [-1, 'عند نهاية التلاوة الحالية']];
  const left = S.sleepEnd > 0 ? Math.max(0, Math.round((S.sleepEnd - Date.now()) / 60000)) : 0;
  openSheet('مؤقت الإيقاف', `${S.sleepEnd ? `<p class="hint" style="margin-bottom:10px">${S.sleepEnd === -1 ? 'سيتوقف التشغيل بنهاية التلاوة الحالية.' : `سيتوقف التشغيل بعد ${left} دقيقة تقريبًا.`}</p>` : ''}<div class="row-list">${opts.map(([m, l]) => `<button class="opt" data-m="${m}"><span>${l}</span>${icon('timer')}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = Number(b.dataset.m); clearTimeout(S.sleepTimer); S.sleepEnd = 0;
    if (m > 0) { S.sleepEnd = Date.now() + m * 60000; S.sleepTimer = setTimeout(() => { audio().pause(); ambientStop(); S.sleepEnd = 0; syncPlayerButtons(); toast('أُوقف التشغيل حسب المؤقت'); }, m * 60000); toast(`سيتوقف التشغيل بعد ${m} دقيقة`); }
    else if (m === -1) { S.sleepEnd = -1; toast('سيتوقف التشغيل بنهاية التلاوة'); }
    else toast('أُلغي المؤقت');
    closeSheet(); syncPlayerButtons();
  };
}
function speedSheet() {
  const sp = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const cur = Number(audio().playbackRate || 1);
  openSheet('سرعة التشغيل', `<div class="row-list">${sp.map(v => `<button class="opt" data-v="${v}"><span>${v}×${v === 1 ? ' (عادية)' : ''}</span>${v === cur ? icon('check') : ''}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; audio().playbackRate = Number(b.dataset.v); store.set(K.speed, Number(b.dataset.v)); syncPlayerButtons(); closeSheet(); };
}

function bindPlayer() {
  recordListeners(audio());
  const a = AU, seek = $('#plSeek');
  let seeking = false;
  // the recitation's sound starts (also resumed from the player bar): a playing video stops, as playing a video stops the recitation
  a.addEventListener('play', () => { stopAyah(); stageMute(); if (MQ.g) mqStop(); { const vv = vEl(); if (vv && !vv.paused) vv.pause(); } setPlayingUi(true); track('heartbeat'); });
  a.addEventListener('pause', () => { setPlayingUi(false); saveResume(true); track('heartbeat'); });
  const loadingUi = on => { $$('#plPlay,#plPlayMobile').forEach(b => b.classList.toggle('loading', on)); document.querySelectorAll('.track.current').forEach(r => r.classList.toggle('loading', on)); };
  a.addEventListener('waiting', () => loadingUi(true));
  a.addEventListener('loadstart', () => loadingUi(true));
  ['playing', 'canplay', 'pause', 'error', 'ended'].forEach(ev => a.addEventListener(ev, () => loadingUi(false)));
  a.addEventListener('timeupdate', () => {
    mqFollowTick();
    const d = a.duration || 0, c = a.currentTime || 0, pct = d ? 100 * c / d : 0;
    if (!seeking) { seek.value = String(Math.round(pct * 10)); setRange(seek, pct); $('#plCur').textContent = fmt(c); }
    $('#plDur').textContent = fmt(d); $('#plMiniBar').style.width = pct + '%'; if (S.current && S.current.quran) { qfWaveFill($('#plWave'), pct / 100); if (S.route && S.route.name === 'listen') { const w = document.querySelector(`#qfGrid [data-w="${S.current.qid}"]`); if (w) qfWaveFill(w, qfProg(qfById(S.current.qid)).p); if (QS.rid === S.current.qid) qfWaveFill($('#qfWave'), qfProg(qfById(S.current.qid)).p); } }
    chapterTick();
    saveResume();
    if ('mediaSession' in navigator && d && navigator.mediaSession.setPositionState) { try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(c, d), playbackRate: a.playbackRate }); } catch {} }
  });
  a.addEventListener('ended', () => {
    const t = S.current;
    if (t) { const r = store.get(K.resume, {}); delete r[t.id]; store.set(K.resume, r); }
    // the last surah of the recording is being repeated: start it again instead of going on
    if (CH.loop >= 0 && CH.list[CH.loop] && S.current && String(S.current.id) === CH.id) { a.currentTime = CH.list[CH.loop].at / 1000 + (CH.loop ? .05 : 0); a.play().catch(() => {}); return; }
    if (S.sleepEnd === -1) { S.sleepEnd = 0; setPlayingUi(false); syncPlayerButtons(); toast('أُوقف التشغيل حسب المؤقت'); return; }
    if (S.repeat === 'one') { a.currentTime = 0; a.play(); return; }
    if (S.repeat === 'n') { if (++S.repDone < S.repN) { a.currentTime = 0; a.play(); syncPlayerButtons(); if (S.route.name === 'listen') renderListen(); return; } S.repDone = 0; }
    if (feat('autoPlayNext') || S.queue.length) playNext(true); else setPlayingUi(false);
  });
  seek.addEventListener('input', () => { seeking = true; const d = a.duration || 0; setRange(seek, seek.value / 10); $('#plCur').textContent = fmt(d * seek.value / 1000); });
  seek.addEventListener('change', () => { const d = a.duration || 0; if (d) a.currentTime = d * seek.value / 1000; seeking = false; });
  $('#plPlay').onclick = togglePlay; $('#plPlayMobile').onclick = e => { e.stopPropagation(); togglePlay(); };
  // ±10 seconds in the small player at the bottom (a YouTube recitation seeks inside its own player)
  const skip10 = d => {
    if (YTS.on && YTS.p && YTS.p.getCurrentTime) { try { YTS.p.seekTo(Math.max(0, YTS.p.getCurrentTime() + d), true); } catch {} return; }
    const a = audio(); if (!a.src) return;
    const end = a.duration && isFinite(a.duration) ? a.duration - .5 : Infinity;
    a.currentTime = Math.max(0, Math.min(end, (a.currentTime || 0) + d));
  };
  $('#plBack10').onclick = e => { e.stopPropagation(); skip10(-10); };
  $('#plFwd10').onclick = e => { e.stopPropagation(); skip10(10); };
  $('#plBack10d').onclick = () => skip10(-10); $('#plFwd10d').onclick = () => skip10(10);   // the full player (laptop, and the opened player on phones)
  $('#plNext').onclick = () => playNext(); $('#plPrev').onclick = playPrev;
  // the small player on phones: previous / next too, and ✕ stops the recitation and hides the player
  $('#plNextM').onclick = e => { e.stopPropagation(); playNext(); }; $('#plPrevM').onclick = e => { e.stopPropagation(); playPrev(); };
  $('#plX').onclick = e => { e.stopPropagation(); closePlayer(); };
  $('#plShuffle').onclick = () => { S.shuffle = !S.shuffle; syncPlayerButtons(); toast(S.shuffle ? 'التشغيل العشوائي مفعّل' : 'التشغيل العشوائي متوقف'); };
  $('#plRepeat').onclick = () => repeatSheet();
  $('#plFav').onclick = () => { if (S.current) { toggleIn(K.favs, S.current.id, 'المفضلة'); render(true); } };
  $('#plSpeed').onclick = speedSheet; $('#plSleep').onclick = sleepSheet;
  $('#plAmb').onclick = ambientSheet; $('#ambBtn2').onclick = ambientSheet;
  $('#plQueue').onclick = () => { expandPlayer(false); S.libTab = 'queue'; go('library'); renderLibrary(); };
  $('#plMore').onclick = () => S.current && moreSheet(S.current);
  $('#plCh').onclick = chaptersSheet; $('#plNow').onclick = chaptersSheet;
  audio().addEventListener('loadedmetadata', () => drawChapters());
  $('#plVol').addEventListener('input', e => applyVolume(Number(e.target.value) / 100, true));
  $('#plMute').onclick = () => { a.muted = !a.muted; applyVolume(volLevel()); };
  $('#plExpand').onclick = () => { if (window.matchMedia('(max-width: 860px)').matches) expandPlayer(!$('#player').classList.contains('expanded')); else if (S.current) go(`reciter/${encodeURIComponent(S.current.reciterId)}`); };
  $('#plCollapse').onclick = () => expandPlayer(false);
  applyVolume(volLevel());
}

/* ------------------------------------------------------------------ ayah of the day */
function dayIndex() { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); }
const surahCache = {};
async function fetchSurah(n) {
  if (surahCache[n]) return surahCache[n];
  try {
    const j = await api('quran_surah', { surah: n });
    if (j && j.ok) return (surahCache[n] = j.data);
  } catch {}
  try {
    const r = await (await fetch(`https://api.alquran.cloud/v1/surah/${n}/quran-uthmani`)).json();
    if (r && r.code === 200) return (surahCache[n] = { number: r.data.number, name: r.data.name, numberOfAyahs: r.data.numberOfAyahs, ayahs: r.data.ayahs.map(a => ({ ayah: a.numberInSurah, text: a.text })) });
  } catch {}
  return null;
}
async function setAyah(s, a, status = '') {
  const data = await fetchSurah(s);
  let text = '', name = `سورة ${SURAHS[s - 1]}`;
  if (data) { const x = data.ayahs.find(y => Number(y.ayah) === Number(a)) || data.ayahs[0]; text = x.text; a = x.ayah; }
  else { const f = FALLBACK_AYAHS[dayIndex() % FALLBACK_AYAHS.length]; s = f.s; a = f.a; text = f.t; name = `سورة ${SURAHS[s - 1]}`; }
  if (s !== 1 && a === 1) text = text.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '');
  S.ayah = { s, a, text, name };
  ayahNote('');
  $('#ayahText').textContent = `﴿${text}﴾`;
  $('#ayahMeta').textContent = `${name} — الآية ${a}`;
  stopAyah(true);
  $('#ayahStatus').textContent = status || 'اختر القارئ واضغط تشغيل';
}
/** Whole-surah reciters (cut into ayahs on the server) join the ayah reciter list as "sr:<id>". */
/** The site's own reciters (e.g. Sheikh Khalid) join «آية اليوم» for the ayahs covered by their analysed recitations. */
const readable = () => (S.data && S.data.readable) || { sr: {}, tracks: {} };
function coveredBy(reciterId) {
  const out = [];
  Object.entries(readable().tracks || {}).forEach(([id, [sn, from, to]]) => { const t = trackById(id); if (t && String(t.reciterId) === String(reciterId)) out.push({ id, s: sn, from, to }); });
  return out;
}
function trackFor(reciterId, sn, a) { return coveredBy(reciterId).find(x => x.s === sn && a >= x.from && a <= x.to); }
function addOwnReciters(sel) {
  reciters().forEach(r => {
    if (!coveredBy(r.id).length) return;
    const v = 'tk:' + r.id;
    if (!sel.querySelector(`option[value="${v}"]`)) { const o = document.createElement('option'); o.value = v; o.textContent = r.name; sel.insertBefore(o, sel.firstChild); }
  });
}
function addSurahReciters(sel) {
  ((S.data && S.data.surahReciters) || CFG.surahReciters || [{ id: 'badr', name: 'بدر التركي' }]).forEach(r => {
    const v = 'sr:' + r.id; AYAH_RECITERS[v] = [v, 'Yasser_Ad-Dussary_128kbps']; // fallback while a surah is not prepared yet
    if (sel && !sel.querySelector(`option[value="${v}"]`)) { const o = document.createElement('option'); o.value = v; o.textContent = r.name; sel.appendChild(o); }
  });
}
function ayahAudioUrl(folder, key, to = 0) {
  const u = new URL(CFG.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'ayah_audio'); u.searchParams.set('r', folder); u.searchParams.set('k', key); if (to) u.searchParams.set('to', to);
  return u.href;
}
/* Reciter names in «آية اليوم» and the maker: one canonical id per reciter, full names with «الشيخ»,
   editable (and hideable per place) from the dashboard → site.reciterNames = { id: { name, hideAyah, hideMaker } }. */
const RCANON = { yasser: 'yasser', 'Yasser_Ad-Dussary_128kbps': 'yasser', maher: 'maher', 'MaherAlMuaiqly128kbps|Maher_AlMuaiqly_64kbps': 'maher', ali: 'ali', Ali_Jaber_64kbps: 'ali', qatami: 'qatami', Nasser_Alqatami_128kbps: 'qatami', 'Saood_ash-Shuraym_128kbps': 'shuraym', 'Abdurrahmaan_As-Sudais_192kbps': 'sudais', alafasy: 'alafasy', 'Alafasy_128kbps|Alafasy_64kbps': 'alafasy', ayyoub: 'ayyoub', 'Muhammad_Ayyoub_128kbps|Muhammad_Ayyoub_64kbps': 'ayyoub', minshawi: 'minshawi', Minshawy_Murattal_128kbps: 'minshawi', husary: 'husary', 'Husary_128kbps|Husary_64kbps': 'husary', Abdul_Basit_Murattal_192kbps: 'basit' };
const RNAMES = { yasser: 'الشيخ ياسر الدوسري', maher: 'الشيخ ماهر المعيقلي', ali: 'الشيخ علي جابر', qatami: 'الشيخ ناصر القطامي', shuraym: 'الشيخ سعود الشريم', sudais: 'الشيخ عبدالرحمن السديس', alafasy: 'الشيخ مشاري العفاسي', ayyoub: 'الشيخ محمد أيوب', minshawi: 'الشيخ محمد صديق المنشاوي', husary: 'الشيخ محمود خليل الحصري', basit: 'الشيخ عبدالباسط عبدالصمد', 'sr:badr': 'الشيخ بدر التركي' };
const withSheikh = n => { n = String(n || '').trim(); return !n || /^(الشيخ|الإمام|القارئ|د\.|الدكتور)/.test(n) ? n : 'الشيخ ' + n; };
function applyReciterNames(sel, where) {
  if (!sel) return;
  const cfg = (site().reciterNames || {}), hideKey = where === 'maker' ? 'hideMaker' : 'hideAyah';
  [...sel.options].forEach(o => {
    const v = o.value; if (!v) return;
    if (v.startsWith('tk:') || v.startsWith('tkr:')) { const own = reciters().find(r => 'tk:' + r.id === v || 'tkr:' + r.id === v); if (own) o.textContent = withSheikh(own.name); return; }
    const id = v.startsWith('sr:') ? v : RCANON[v]; if (!id) return;
    const c = cfg[id] || {};
    if (c[hideKey]) { o.remove(); return; }
    o.textContent = withSheikh(c.name || RNAMES[id] || o.textContent);
  });
}
/* ---- choosing a reciter with his photo (آية اليوم، المصحف، صانع التصاميم): the <select> stays the source of truth */
const normName = n => String(n || '').replace(/^\s*(الشيخ|الإمام|القارئ|فضيلة)\s+/, '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
/** A reciter's photo for an option: the site's own reciters, the whole-Quran ones, or a site reciter with the same name. */
function optImg(v, label) {
  // a photo chosen in the dashboard («القرّاء» → قرّاء الآيات) comes first
  { const id = v.startsWith('sr:') ? v : RCANON[v], im = id && ((site().reciterNames || {})[id] || {}).image; if (im) return mediaUrl(im); }
  if (/^tkr?:/.test(v)) { const id = v.replace(/^tkr?:/, ''), r = reciterById(id), t = r ? null : trackById(id); return r ? mediaUrl(r.image) || '' : t ? trackImg(t) : ''; }   // tk:<reciter> or, from a clip, tk:<recitation>
  if (v.startsWith('sr:')) return srImg(v.slice(3)) || '';
  const w = normName(label).split(/\s+/); if (w.length < 2) return '';
  const r = reciters().find(x => { const y = normName(x.name).split(/\s+/); return y[0] === w[0] && y[y.length - 1] === w[w.length - 1]; });
  return r ? mediaUrl(r.image) || '' : '';
}
const isOwnOpt = v => /^(tkr?|sr):/.test(v);
/**
 * opts.mode: 'row' (photos side by side, for آية اليوم) or 'field' (one button that opens a sheet of photos);
 * opts.mount(ui) places it; opts.ok() → { value: false } dims reciters without the current ayah.
 */
function reciterPicker(sel, opts = {}) {
  if (!sel) return null; if (sel._pick) { sel._pick.refresh(); return sel._pick; }
  const mode = opts.mode || 'field', host = opts.host || sel.closest('label') || sel;
  const ui = document.createElement('div'); ui.className = `rpick ${mode === 'row' ? 'rpick-row' : 'rpick-one'}${opts.cls ? ' ' + opts.cls : ''}`;
  host.classList.add('rpick-src');
  if (opts.mount) opts.mount(ui); else host.after(ui);
  const short = n => String(n || '').replace(/^\s*الشيخ\s+/, '');
  // reciters with a photo first, then the ones without (the list keeps its order inside each group)
  const items = () => { const l = [...sel.options].map((o, i) => ({ i, v: o.value, name: o.textContent.trim(), img: o.value ? optImg(o.value, o.textContent) : '' })); return l.sort((a, b) => (!a.v - !b.v) || (!a.img - !b.img) || a.i - b.i); };
  const okMap = () => { try { return opts.ok ? opts.ok() || null : null; } catch { return null; } };
  const keyNow = () => `${sel.value}|${sel.options.length}|${JSON.stringify(okMap())}`;
  let last = '', lastV = null;
  const cell = (x, ok) => `<button type="button" class="rpick-av${x.v === sel.value ? ' on' : ''}${ok && ok[x.v] === false ? ' off' : ''}" data-v="${esc(x.v)}" data-q="${esc(normName(x.name))}" aria-pressed="${x.v === sel.value}">${x.v ? avatar(x.img, x.name) : `<span class="av">${icon('volume-x')}</span>`}<span>${esc(short(x.name))}</span></button>`;
  const refresh = () => {
    last = keyNow();
    const list = items(), ok = okMap(), c = list.find(x => x.v === sel.value) || list[0] || { v: '', name: '—' };
    if (mode === 'row') {
      const sc = ui.querySelector('.rpick-scroll'), keep = sc ? sc.scrollLeft : 0;
      ui.innerHTML = `<div class="rpick-lbl"><span>${esc(opts.label || 'بصوت')}</span><b>${esc(c.name)}</b></div><div class="rpick-scroll">${list.filter(x => x.v).map(x => cell(x, ok)).join('')}</div>`;
      const s2 = ui.querySelector('.rpick-scroll'); dragScroll(s2);
      if (lastV === sel.value) s2.scrollLeft = keep; else { const on = s2.querySelector('.on'); if (on) s2.scrollLeft += on.getBoundingClientRect().left - s2.getBoundingClientRect().left - (s2.clientWidth - on.offsetWidth) / 2; }
    } else {
      ui.innerHTML = `<button type="button" class="rpick-field" aria-label="${esc(opts.label || 'القارئ')}: ${esc(c.name)} — تغيير">${c.v ? avatar(c.img, c.name) : `<span class="av">${icon('volume-x')}</span>`}<span class="rpick-t">${opts.label ? `<small>${esc(opts.label)}</small>` : ''}<b>${esc(opts.cls === 'rpick-mini' ? short(c.name) : c.name)}</b></span><span class="rpick-chg">${opts.cls === 'rpick-mini' ? icon('chev-d') : 'تغيير'}</span></button>`;
    }
    lastV = sel.value;
  };
  const pickV = v => {
    if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
    refresh();
  };
  const openPick = () => {
    const list = items(), ok = okMap();
    const own = list.filter(x => isOwnOpt(x.v)), oth = list.filter(x => x.v && !isOwnOpt(x.v)), none = list.find(x => x.v === '');
    openSheet(opts.title || 'اختر القارئ', `<div class="rpick-sheet">${list.length > 8 ? `<label class="search-field rpick-q">${icon('search')}<input type="search" id="rpQ" placeholder="ابحث باسم القارئ" aria-label="ابحث باسم القارئ"></label>` : ''}
      ${own.length ? `${oth.length ? '<p class="rpick-h">من تلاوات الموقع</p>' : ''}<div class="rpick-grid">${own.map(x => cell(x, ok)).join('')}</div>` : ''}
      ${oth.length ? `${own.length ? '<p class="rpick-h">قرّاء آخرون</p>' : ''}<div class="rpick-grid">${oth.map(x => cell(x, ok)).join('')}</div>` : ''}
      ${none ? `<div class="rpick-grid rpick-none">${cell(none, ok)}</div>` : ''}</div>`);
    $('#sheetBody').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; pickV(b.dataset.v); closeSheet(); };
    const q = $('#rpQ'); if (q) q.oninput = () => { const v = normName(q.value); $$('#sheetBody .rpick-av').forEach(b => { b.hidden = !!v && !b.dataset.q.includes(v); }); $$('#sheetBody .rpick-h').forEach(h => { const g = h.nextElementSibling; h.hidden = !!v && ![...g.children].some(b => !b.hidden); }); };
  };
  ui.onclick = e => { if (e.target.closest('.rpick-field')) { openPick(); return; } const b = e.target.closest('[data-v]'); if (b) pickV(b.dataset.v); };
  new MutationObserver(refresh).observe(sel, { childList: true });
  sel.addEventListener('change', () => { if (keyNow() !== last) refresh(); });
  // values set from code (a saved choice, «اختر آية» on another surah…) show up too
  setInterval(() => { if (ui.isConnected && !document.hidden && keyNow() !== last) refresh(); }, 700);
  refresh();
  return (sel._pick = { refresh, open: openPick, ui });
}
function initAyah() {
  const sel = $('#ayahReciter');
  addSurahReciters(sel); addOwnReciters(sel); applyReciterNames(sel, 'ayah');
  sel.value = store.get(K.ayahReciter, (site().dailyAyah || {}).defaultReciter || 'yasser');
  if (!sel.value) sel.value = (site().dailyAyah || {}).defaultReciter || 'yasser';
  if (!sel.value) sel.value = 'yasser';
  if (!sel.value && sel.options.length) sel.value = sel.options[0].value;
  sel.onchange = () => { store.set(K.ayahReciter, sel.value); stopAyah(true); fitAyah(); ayahAvail(); };
  reciterPicker(sel, { mode: 'row', label: 'بصوت', mount: ui => { const ctl = sel.closest('.ayah-controls'); (ctl || sel.closest('label')).before(ui); } });
  // A fresh ayah on every visit/refresh; very long ayahs are skipped so the card stays readable.
  // Fridays open on «إنّ الله وملائكته يصلّون على النبي» (الأحزاب ٥٦); «آية أخرى» and «اختر آية» still change it.
  if (new Date().getDay() === 5 && inScope(ayahScope(sel.value), 33, 56)) setAyah(33, 56); else pickRandomAyah();
  ayahAvail();
  const au = $('#ayahAudio'), seek = $('#ayahSeek');
  $('#ayahPlay').onclick = async () => {
    if (!S.ayah) return;
    if (!au.paused) { au.pause(); return; }
    if (au.src && au.currentTime > 0 && !au.ended && !S.ayahDone) { au.play(); return; }
    // a voice that has not recited this ayah: one he did, chosen at random, plays in his own voice
    await fitAyah();
    S.ayahRepeatLeft = Number($('#ayahRepeat').value);
    loadAyahAudio(0);
  };
  au.addEventListener('play', () => { if (!audio().paused) audio().pause(); $('#ayahPlay').classList.add('is-playing'); });
  au.addEventListener('pause', () => $('#ayahPlay').classList.remove('is-playing'));
  // S.ayahWin: the ayah's [start, end] seconds when it plays inside a whole recording (m4a and similar files).
  const ayahEnded = () => {
    const rep = Number($('#ayahRepeat').value);
    if (rep === 0 || --S.ayahRepeatLeft > 0) { S.ayahDone = false; au.currentTime = S.ayahWin ? S.ayahWin.a : 0; au.play(); $('#ayahStatus').textContent = rep === 0 ? 'تكرار مستمر' : `متبقٍ ${S.ayahRepeatLeft} من ${rep}`; }
    else $('#ayahStatus').textContent = 'انتهت التلاوة';
  };
  au.addEventListener('timeupdate', () => {
    const w = S.ayahWin;
    if (w && !S.ayahDone && au.currentTime >= w.b) { S.ayahDone = true; au.pause(); ayahEnded(); return; }
    const cur = w ? Math.max(0, au.currentTime - w.a) : au.currentTime, len = w ? w.b - w.a : au.duration;
    const p = len ? Math.min(100, 100 * cur / len) : 0; seek.value = String(p * 10); setRange(seek, p); $('#ayahCur').textContent = fmt(cur);
  });
  au.addEventListener('ended', ayahEnded);
  seek.addEventListener('change', () => { const w = S.ayahWin; if (w) { S.ayahDone = false; au.currentTime = w.a + (w.b - w.a) * seek.value / 1000; } else if (au.duration) au.currentTime = au.duration * seek.value / 1000; });
  $('#ayahRandom').onclick = () => pickRandomAyah();
  $('#ayahCopy').onclick = () => S.ayah && copy(`﴿${S.ayah.text}﴾ [${S.ayah.name}: ${S.ayah.a}]`, 'نُسخت الآية');
  $('#ayahShare').onclick = () => S.ayah && share({ title: 'آية', text: `﴿${S.ayah.text}﴾ [${S.ayah.name}: ${S.ayah.a}]`, url: HOME });
  $('#ayahPick').onclick = ayahPicker;
  $('#ayahTafsir').onclick = () => S.ayah && tafsirSheet(S.ayah.s, S.ayah.a, S.ayah.text);
  $('#ayahPost') && ($('#ayahPost').onclick = () => { if (S.ayah && window.BZCommunity) window.BZCommunity.compose({ embed: `ayah:${S.ayah.s}:${S.ayah.a}|${$('#ayahReciter').value || 'yasser'}` }); });
  $('#ayahDesign').onclick = () => { if (S.ayah && window.BZMaker) window.BZMaker.preset(S.ayah.s, S.ayah.a); go('maker'); };
}
async function pickRandomAyah() {
  $('#ayahText').classList.add('swap');
  const rv = ($('#ayahReciter') || {}).value || '';
  const sc = ayahScope(rv);
  if (sc && sc.length) { await ayahFromScope(sc); $('#ayahText').classList.remove('swap'); return; }
  for (let tries = 0; tries < 5; tries++) {
    const r = randomAyahRef(), data = await fetchSurah(r.s);
    if (!data) break;
    const x = data.ayahs.find(y => Number(y.ayah) === r.a);
    if (x && (x.text.length <= 230 || tries === 4)) { await setAyah(r.s, r.a); $('#ayahText').classList.remove('swap'); return; }
  }
  const f = FALLBACK_AYAHS[Math.floor(Math.random() * FALLBACK_AYAHS.length)];
  await setAyah(f.s, f.a); $('#ayahText').classList.remove('swap');
}
async function loadAyahAudio(i) {
  const au = $('#ayahAudio'), rv = $('#ayahReciter').value;
  if (rv.startsWith('tk:')) {
    // Sheikh's own recitation: only ayahs he has recited (and that were analysed) — pick one if needed.
    const rid = rv.slice(3);
    let hit = trackFor(rid, S.ayah.s, S.ayah.a);
    if (!hit) {
      // chosen by hand outside what he recited: it plays in Sheikh Yasser's voice, with what is in his
      S.ayahWin = null; S.ayahDone = false;
      const key = String(S.ayah.s).padStart(3, '0') + String(S.ayah.a).padStart(3, '0');
      au.onerror = () => { $('#ayahStatus').textContent = 'تعذّر تحميل الصوت — جرّب قارئًا آخر'; };
      au.src = `https://everyayah.com/data/${AYAH_RECITERS.yasser[0]}/${key}.mp3`;
      au.play().then(() => { track('ayah', { s: S.ayah.s, a: S.ayah.a }); $('#ayahStatus').textContent = `هذه الآية غير متاحة بصوت ${$('#ayahReciter').selectedOptions[0].textContent} — تُشغَّل بصوت الشيخ ياسر الدوسري`; }).catch(() => {});
      return;
    }
    $('#ayahStatus').textContent = 'جارٍ التحميل…';
    const tm = await trackTimes(hit.id), A = tm && (tm.ayahs || []).find(x => x[0] === S.ayah.a);
    const orig = (tm && tm.url) || (trackById(hit.id) || {}).audio || '';
    S.ayahDone = false;
    // Not an MP3 (m4a…), or the cut piece cannot be played: play the original recording from this ayah's start to its end.
    const playWhole = async () => {
      S.ayahWin = { a: Math.max(0, A[1] / 1000 - .05), b: A[2] / 1000 };
      au.onerror = () => { S.ayahWin = null; $('#ayahStatus').textContent = 'تعذّر تحميل الصوت — جرّب قارئًا آخر'; };
      au.src = orig;
      await new Promise(r => { if (au.readyState >= 1) r(); else au.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 15000); });
      au.currentTime = S.ayahWin.a;
    };
    au.onerror = () => { if (A && orig && !S.ayahWin) playWhole().then(() => au.play()).catch(() => {}); else $('#ayahStatus').textContent = 'تعذّر تحميل الصوت — جرّب قارئًا آخر'; };
    if (tm && tm.whole && A) await playWhole();
    else {
      S.ayahWin = null;
      const u = new URL(AJAX, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'track_clip'); u.searchParams.set('id', hit.id); u.searchParams.set('from', S.ayah.a); u.searchParams.set('to', S.ayah.a);
      au.src = u.href;
    }
    au.play().then(() => { const r = Number($('#ayahRepeat').value); $('#ayahStatus').textContent = r === 0 ? 'تكرار مستمر' : r > 1 ? `التكرار 1 من ${r}` : $('#ayahReciter').selectedOptions[0].textContent; track('ayah', { s: S.ayah.s, a: S.ayah.a }); }).catch(() => {});
    return;
  }
  S.ayahWin = null; S.ayahDone = false;
  const folders = AYAH_RECITERS[rv] || AYAH_RECITERS.yasser;
  if (i >= folders.length) { $('#ayahStatus').textContent = 'تعذّر تحميل الصوت — جرّب قارئًا آخر'; return; }
  const key = String(S.ayah.s).padStart(3, '0') + String(S.ayah.a).padStart(3, '0');
  au.onerror = () => loadAyahAudio(i + 1);
  const whole = folders[i].startsWith('sr:');
  au.src = whole ? ayahAudioUrl(folders[i], key) : `https://everyayah.com/data/${folders[i]}/${key}.mp3`;
  $('#ayahStatus').textContent = 'جارٍ التحميل…';
  // The first request for a surah of a whole-surah reciter prepares it on the server, which can take a moment.
  if (whole) setTimeout(() => { if (au.readyState < 2 && au.src.includes(key)) $('#ayahStatus').textContent = 'جارٍ تجهيز تلاوة السورة لأول مرة… لحظات'; }, 3500);
  const fellBack = i > 0 && folders[0].startsWith('sr:');
  au.play().then(() => { track('ayah', { s: S.ayah.s, a: S.ayah.a }); if (fellBack) { $('#ayahStatus').textContent = `هذه السورة لم تُجهَّز بعد بصوت ${$('#ayahReciter').selectedOptions[0].textContent} — تُشغَّل بصوت ياسر الدوسري`; return; } const r = Number($('#ayahRepeat').value); $('#ayahStatus').textContent = r === 0 ? 'تكرار مستمر' : r > 1 ? `التكرار 1 من ${r}` : $('#ayahReciter').selectedOptions[0].textContent; }).catch(() => {});
}
/* For the community (and anything else): which reciters can play a given ayah, and where its audio is. */
function ayahReciterOptions(sn, a) {
  const sel = $('#ayahReciter'); if (!sel) return [];
  return [...sel.options].filter(o => o.value).map(o => {
    const v = o.value;
    let ok = true;
    if (v.startsWith('tk:')) ok = !!trackFor(v.slice(3), sn, a);
    else if (v.startsWith('sr:')) ok = ((readable().sr || {})[v.slice(3)] || []).includes(sn);
    return { value: v, label: o.textContent, ok };
  });
}
const reciterLabel = v => { const o = $('#ayahReciter') && [...$('#ayahReciter').options].find(x => x.value === v); return o ? o.textContent : ''; };
/** { url, start, end } (seconds; start/end only when the ayah plays inside a whole recording) or null. */
async function ayahSource(v, sn, a) {
  const key = String(sn).padStart(3, '0') + String(a).padStart(3, '0');
  if (v && v.startsWith('tk:')) {
    const hit = trackFor(v.slice(3), sn, a); if (!hit) return null;
    const tm = await trackTimes(hit.id), A = tm && (tm.ayahs || []).find(x => x[0] === a); if (!A) return null;
    if (tm.whole) return { url: tm.url, start: Math.max(0, A[1] / 1000 - .05), end: A[2] / 1000 };
    const u = new URL(AJAX, location.href); Object.entries({ action: 'bz', do: 'track_clip', id: hit.id, from: a, to: a }).forEach(([k, x]) => u.searchParams.set(k, x));
    return { url: u.href };
  }
  if (v && v.startsWith('sr:')) return ((readable().sr || {})[v.slice(3)] || []).includes(sn) ? { url: ayahAudioUrl(v, key) } : null;
  const folders = AYAH_RECITERS[v] || AYAH_RECITERS.yasser;
  return { url: `https://everyayah.com/data/${folders[0]}/${key}.mp3` };
}
const TT = {};
/* ---- «سور هذه التلاوة»: a recording with several surahs (a juz, a whole night of taraweeh…) that was prepared in the
 *  dashboard (📖) knows where each surah starts: the player shows the surah being recited and jumps straight to any of them */
const CH = { id: '', list: [], total: 0 };
async function loadChapters(t) {
  CH.id = t ? String(t.id) : ''; CH.list = []; CH.total = 0; CH.loop = -1; drawChapters();
  if (!t || isVideo(t) || !(readable().tracks || {})[t.id]) return;
  const j = await trackTimes(t.id);
  if (!j || !S.current || String(S.current.id) !== String(t.id)) return;
  const parts = [j, ...(Array.isArray(j.extra) ? j.extra : [])].filter(p => p && p.surah && (p.ayahs || []).length);
  const list = parts.map(p => ({ s: Number(p.surah), at: Math.min(...p.ayahs.map(a => Number(a[1]) || 0)), end: Math.max(...p.ayahs.map(a => Number(a[2]) || 0)), from: Math.min(...p.ayahs.map(a => a[0])), to: Math.max(...p.ayahs.map(a => a[0])) }))
    .sort((x, y) => x.at - y.at);
  // a surah the dashboard's analysis did not find between two it did (al-Qalam between al-Mulk and al-Haqqah in a juz):
  // still in the list, in the time between them — shared by length when more than one is missing (as in the apps)
  const have = new Set(list.map(c => c.s));
  for (let i = list.length - 2; i >= 0; i--) {
    const a = list[i], b = list[i + 1], gap = b.s - a.s;
    if (gap < 2 || gap > 6 || b.at - a.end < 45000) continue;
    const miss = []; for (let s = a.s + 1; s < b.s; s++) if (!have.has(s)) miss.push(s);
    if (!miss.length) continue;
    const w = miss.map(s => Math.max(.5, (s < 114 ? SURAH_PAGE[s] : 605) - SURAH_PAGE[s - 1])), sum = w.reduce((x, y) => x + y, 0), span = b.at - a.end;
    let t = a.end; const add = miss.map((s, k) => { const d = span * w[k] / sum, c = { s, at: t, end: t + d, from: 1, to: AYAH_COUNT[s - 1] || 1 }; t += d; return c; });
    list.splice(i + 1, 0, ...add);
  }
  if (list.length < 2) return;
  list[0].at = 0;   // the opening (isti'adha, takbeer…) belongs to the first surah
  CH.list = list; CH.total = Math.max(...list.map(x => x.end));
  drawChapters();
}
function chapterAt(sec) { let k = -1; CH.list.forEach((c, i) => { if (sec * 1000 >= c.at - 300) k = i; }); return k; }
const plReciterName = () => S.current ? ((reciterById(S.current.reciterId) || {}).name || S.current.reciterName || '') : '';
function drawChapters() {
  const on = CH.list.length > 1 && S.current && String(S.current.id) === CH.id;
  if (!on && S.current && !(S.route.name === 'read' && readMine())) $('#plReciter').textContent = plReciterName();
  $('#plCh').hidden = !on; $('#plNow').hidden = !on;
  const m = $('#plMarks'); if (!m) return;
  const a = audio(), tot = (a.duration && isFinite(a.duration) ? a.duration * 1000 : 0) || CH.total;
  m.innerHTML = on && tot ? CH.list.slice(1).map(c => `<i style="inset-inline-start:${(100 * c.at / tot).toFixed(2)}%"></i>`).join('') : '';
  if (on) chapterTick(true);
}
/** «كرّر هذه السورة»: when the surah being repeated ends, it starts again (until it is turned off or another recitation plays). */
function chapterLoopEnd(k) { const a = audio(), dur = a.duration && isFinite(a.duration) ? a.duration * 1000 : Infinity; return Math.min(CH.list[k + 1] ? CH.list[k + 1].at : CH.list[k].end + 600, dur - 350); }
function chapterTick(force = false) {
  if (!CH.list.length || !S.current || String(S.current.id) !== CH.id) return;
  if (CH.loop >= 0 && CH.list[CH.loop]) { const a = audio(), ms = (a.currentTime || 0) * 1000; if (ms >= chapterLoopEnd(CH.loop) - 120 || ms < CH.list[CH.loop].at - 1500) { a.currentTime = CH.list[CH.loop].at / 1000 + (CH.loop ? .05 : 0); if (a.paused) a.play().catch(() => {}); } }
  const k = chapterAt(audio().currentTime || 0); if (k < 0 || (!force && k === CH.cur)) return;
  CH.cur = k; const c = CH.list[k];
  $('#plNowT').textContent = `سورة ${SURAHS[c.s - 1]} (${toArabicNum(k + 1)} من ${toArabicNum(CH.list.length)})${CH.loop === k ? ' · تكرار' : ''}`;
  if (!(S.route.name === 'read' && readMine())) $('#plReciter').textContent = `${plReciterName()} · سورة ${SURAHS[c.s - 1]}`;   // the read page shows the ayah there
  $$('#chList [data-k]').forEach(b => b.classList.toggle('on', Number(b.dataset.k) === k));
}
function chaptersSheet() {
  if (!CH.list.length) return;
  const k = chapterAt(audio().currentTime || 0);
  openSheet('سور هذه التلاوة', `<p class="hint">اضغط على أي سورة للانتقال إليها، أو على ${icon('repeat')} لتكرارها.</p><div class="ch-list" id="chList">${CH.list.map((c, i) => `<div class="ch-row${i === k ? ' on' : ''}${i === CH.loop ? ' loop' : ''}" data-k="${i}"><button class="ch-go" data-go="${i}">
    <span class="ch-n">${toArabicNum(i + 1)}</span><span class="ch-t"><b>سورة ${SURAHS[c.s - 1]}</b><small>${c.from === 1 && c.to >= (AYAH_COUNT[c.s - 1] || 999) ? 'كاملة' : `الآيات ${toArabicNum(c.from)}–${toArabicNum(c.to)}`}</small></span><span class="ch-at" dir="ltr">${fmt(c.at / 1000)}</span></button>
    <button class="icon-btn sm ch-rep" data-rep="${i}" aria-pressed="${i === CH.loop}" aria-label="${i === CH.loop ? 'إيقاف تكرار' : 'تكرار'} سورة ${SURAHS[c.s - 1]}" title="${i === CH.loop ? 'إيقاف التكرار' : 'كرّر هذه السورة'}">${icon('repeat')}</button></div>`).join('')}</div>`);
  $('#sheetBody').onclick = e => {
    const a = audio(), r = e.target.closest('[data-rep]');
    if (r) {
      const i = Number(r.dataset.rep);
      if (CH.loop === i) { CH.loop = -1; toast('أُوقف تكرار السورة'); }
      else { CH.loop = i; const ms = (a.currentTime || 0) * 1000; if (ms < CH.list[i].at || ms >= chapterLoopEnd(i)) a.currentTime = CH.list[i].at / 1000 + (i ? .05 : 0); if (a.paused) a.play().catch(() => {}); toast(`ستتكرر سورة ${SURAHS[CH.list[i].s - 1]} حتى توقفها`); }
      chapterTick(true); closeLayer($('#sheet')); return;
    }
    const b = e.target.closest('[data-go]'); if (!b) return; const i = Number(b.dataset.go), c = CH.list[i];
    if (CH.loop >= 0 && CH.loop !== i) CH.loop = -1;   // going to another surah ends the repeat
    a.currentTime = c.at / 1000 + (i ? .05 : 0); if (a.paused) a.play().catch(() => {}); chapterTick(true); closeLayer($('#sheet'));
  };
}
async function trackTimes(id) {
  if (!TT[id]) TT[id] = (async () => { try { const u = new URL(AJAX, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'track_times'); u.searchParams.set('id', id); const j = await (await fetch(u)).json(); return j.ok ? j : null; } catch { return null; } })();
  const r = await TT[id]; if (!r) delete TT[id]; return r;
}
function stopAyah(reset = false) {
  const au = $('#ayahAudio'); if (!au) return;
  if (reset) { S.ayahWin = null; S.ayahDone = false; }
  if (!au.paused) au.pause();
  if (reset) { au.removeAttribute('src'); au.load(); setRange($('#ayahSeek'), 0); $('#ayahSeek').value = '0'; $('#ayahCur').textContent = '0:00'; }
}
/* ---- what a voice can say in «آية اليوم» ---- */
/** [{s, from, to}] for a voice that has only part of the Quran (his own analysed recitations «tk:», whole prepared
 *  surahs «sr:»), surah order; null for the everyayah voices, which have every ayah. */
function ayahScope(v) {
  if (!v) return null;
  if (v.startsWith('tk:')) { const m = new Map(); coveredBy(v.slice(3)).forEach(c => m.set(`${c.s}:${c.from}:${c.to}`, { s: c.s, from: c.from, to: c.to })); return [...m.values()].sort((x, y) => x.s - y.s || x.from - y.from); }
  if (v.startsWith('sr:')) return [...new Set(((readable().sr || {})[v.slice(3)] || []).map(Number))].sort((x, y) => x - y).map(sn => ({ s: sn, from: 1, to: AYAH_COUNT[sn - 1] }));
  return null;
}
const inScope = (sc, s, a) => !sc || sc.some(c => c.s === s && a >= c.from && a <= c.to);
const curRec = () => ($('#ayahReciter') || {}).value || '';
const recName = () => { const o = $('#ayahReciter') && $('#ayahReciter').selectedOptions[0]; return o ? o.textContent : ''; };
/** A random ayah he recited (in one surah when sn is given). */
async function ayahFromScope(sc, sn = 0) {
  const l = sn ? sc.filter(c => c.s === sn) : sc, c = l[Math.floor(Math.random() * l.length)];
  if (!c) return false;
  await setAyah(c.s, c.from + Math.floor(Math.random() * (c.to - c.from + 1)));
  return true;
}
/** The voice changed: the ayah shown stays if he recited it, else one he did is chosen, and it says so. */
async function fitAyah() {
  const sc = ayahScope(curRec());
  if (!S.ayah || inScope(sc, S.ayah.s, S.ayah.a) || !sc || !sc.length) return;
  await ayahFromScope(sc);
  ayahNote(`اخترنا لك آية من المتاح بصوت ${recName()}`);
}
function ayahNote(t) { const n = $('#ayahNote'); if (!n) return; n.hidden = !t; n.innerHTML = t ? `${icon('info')}<span>${esc(t)}</span>` : ''; }
/** «المتاح بصوته»: his surahs (with the ayahs), a tap gives an ayah from it. */
function ayahAvail() {
  const box = $('#ayahAvail'); if (!box) return;
  const sc = ayahScope(curRec());
  if (!sc || !sc.length) { box.hidden = true; box.innerHTML = ''; return; }
  const range = c => c.from === 1 && c.to >= AYAH_COUNT[c.s - 1] ? 'كاملة' : `${toArabicNum(c.from)}–${toArabicNum(c.to)}`;
  box.hidden = false;
  box.innerHTML = `<small>المتاح بصوته</small><div class="aa-chips">${sc.map(c => `<button type="button" class="chip" data-as="${c.s}" data-af="${c.from}" data-at="${c.to}">${esc(SURAHS[c.s - 1])} <em>${range(c)}</em></button>`).join('')}</div>`;
  box.onclick = async e => { const b = e.target.closest('[data-as]'); if (!b) return; const f = +b.dataset.af, t = +b.dataset.at; await setAyah(+b.dataset.as, f + Math.floor(Math.random() * (t - f + 1))); };
}
/** «اختر آية»: the voice, his surahs (or all of them), every ayah of the surah as a number, a preview, then show it. */
function ayahPicker() {
  const v = curRec(), sc = ayahScope(v);
  const st = { all: !sc || !sc.length, s: S.ayah ? S.ayah.s : 1, a: S.ayah ? S.ayah.a : 1, q: '' };
  if (!st.all && !sc.some(c => c.s === st.s)) { st.s = sc[0].s; st.a = sc[0].from; }
  const opt = sel => { const o = $('#ayahReciter') && [...$('#ayahReciter').options].find(x => x.value === sel); return o ? o.textContent : ''; };
  openSheet('اختر آية', `<div class="apk">
    <div class="apk-rec"><span class="apk-av">${esc((opt(v).replace(/^الشيخ\s*/, '') || 'ق').charAt(0))}</span><span class="apk-rt"><small>بصوت</small><b>${esc(opt(v))}</b></span><button type="button" class="chip" id="apkChg">تغيير</button></div>
    ${sc && sc.length ? `<div class="apk-tabs"><button type="button" class="chip" data-tab="mine">المتاح بصوته (${toArabicNum(new Set(sc.map(c => c.s)).size)})</button><button type="button" class="chip" data-tab="all">كل السور</button></div>` : ''}
    <label class="apk-search">${icon('search')}<input id="apkQ" type="search" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off"></label>
    <div class="apk-surahs" id="apkS"></div>
    <div class="apk-ah"><b>اختر الآية</b><small id="apkInfo"></small></div>
    <div class="apk-grid" id="apkA"></div>
    <p class="apk-prev" id="apkP">…</p>
    <button type="button" class="btn gold apk-go" id="apkGo">${icon('check')}<span>عرض الآية</span></button></div>`);
  const body = $('#sheetBody');
  const surahs = () => {
    const list = st.all ? SURAHS.map((n, i) => ({ s: i + 1, from: 1, to: AYAH_COUNT[i] })) : [...new Map(sc.map(c => [c.s, { s: c.s, from: Math.min(...sc.filter(x => x.s === c.s).map(x => x.from)), to: Math.max(...sc.filter(x => x.s === c.s).map(x => x.to)) }])).values()];
    const q = st.q.trim();
    return q ? list.filter(c => SURAHS[c.s - 1].includes(q) || String(c.s) === q.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : list;
  };
  const preview = async () => { const d = await fetchSurah(st.s); const x = d && d.ayahs.find(y => Number(y.ayah) === st.a); $('#apkP').textContent = x ? `﴿${x.text}﴾` : ''; };
  const draw = (scroll = true) => {
    body.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', (b.dataset.tab === 'all') === st.all));
    const l = surahs();
    $('#apkS').innerHTML = l.length ? l.map(c => `<button type="button" class="apk-sc${c.s === st.s ? ' on' : ''}" data-s="${c.s}"><b>${esc(SURAHS[c.s - 1])}</b><small>${st.all ? `${toArabicNum(c.s)} · ${toArabicNum(AYAH_COUNT[c.s - 1])} آية` : `الآيات ${toArabicNum(c.from)}–${toArabicNum(c.to)}`}</small></button>`).join('') : '<p class="muted">لا توجد سورة بهذا الاسم</p>';
    const n = AYAH_COUNT[st.s - 1], mine = c => inScope(sc, st.s, c);
    $('#apkInfo').textContent = `سورة ${SURAHS[st.s - 1]} · ${toArabicNum(n)} آية`;
    $('#apkA').innerHTML = Array.from({ length: n }, (_, i) => i + 1).map(k => `<button type="button" class="${k === st.a ? 'on' : ''}${sc && !mine(k) ? ' off' : ''}" data-a="${k}">${toArabicNum(k)}</button>`).join('');
    if (scroll) { const on = $('#apkS .on'); on && on.scrollIntoView({ inline: 'center', block: 'nearest' }); const oa = $('#apkA .on'); oa && oa.scrollIntoView({ block: 'nearest' }); }
    preview();
  };
  body.onclick = e => {
    const t = e.target.closest('[data-tab]'); if (t) { st.all = t.dataset.tab === 'all'; if (!st.all && !sc.some(c => c.s === st.s)) { st.s = sc[0].s; st.a = sc[0].from; } draw(); return; }
    const sb = e.target.closest('[data-s]'); if (sb) { st.s = +sb.dataset.s; const c = sc && sc.find(x => x.s === st.s); st.a = c && !st.all ? c.from : 1; draw(false); return; }
    const ab = e.target.closest('[data-a]'); if (ab) { st.a = +ab.dataset.a; body.querySelectorAll('#apkA .on').forEach(x => x.classList.remove('on')); ab.classList.add('on'); preview(); return; }
    if (e.target.closest('#apkChg')) { closeSheet(); const p = $('#ayahReciter')._pick; p && p.open && setTimeout(p.open, 250); return; }
    if (e.target.closest('#apkGo')) { setAyah(st.s, st.a); ayahNote(''); closeSheet(); }
  };
  $('#apkQ').oninput = e => { st.q = e.target.value; draw(false); };
  draw();
}
function initDua() {
  let i = dayIndex() % DUAS.length;
  const show = () => { $('#duaText').textContent = DUAS[i]; };
  show();
  $('#duaNext').onclick = () => { i = (i + 1) % DUAS.length; show(); };
  $('#duaCopy').onclick = () => copy(DUAS[i], 'نُسخ الدعاء');
}

/* ------------------------------------------------------------------ prayer times */
const PRAYER_NAMES = [['Fajr', 'الفجر'], ['Sunrise', 'الشروق'], ['Dhuhr', 'الظهر'], ['Asr', 'العصر'], ['Maghrib', 'المغرب'], ['Isha', 'العشاء']];
function methodFor(cc = '', country = '') {
  const c = String(cc).toUpperCase(), n = String(country);
  if (c === 'SA' || /سعود|saudi/i.test(n)) return 4;
  if (c === 'EG' || /مصر|egypt/i.test(n)) return 5;
  if (c === 'AE' || /إمارات|emirates/i.test(n)) return 16;
  if (c === 'KW' || /كويت|kuwait/i.test(n)) return 9;
  if (c === 'QA' || /قطر|qatar/i.test(n)) return 10;
  if (c === 'TR' || /ترك|turk/i.test(n)) return 13;
  if (['JO', 'PS', 'SY', 'LB', 'IQ', 'YE', 'OM', 'BH'].includes(c)) return 4;
  return 3;
}
/** Friday (in the prayer place's own time zone): the noon prayer is «الجمعة». */
const isFridayNow = () => { try { return new Date(nowInTz().date + 'T12:00:00Z').getUTCDay() === 5; } catch { return new Date().getDay() === 5; } };
function jumuah() { if (!S.prayers) return; const fri = isFridayNow(); S.prayers.forEach(p => { if (p.key === 'Dhuhr') p.name = fri ? 'الجمعة' : 'الظهر'; }); }
const prayerName = k => { const p = (S.prayers || []).find(x => x.key === k); if (p) return p.name; const n = (PRAYER_NAMES.find(x => x[0] === k) || [])[1] || ''; return k === 'Dhuhr' && new Date().getDay() === 5 ? 'الجمعة' : n; };
function apiDate() { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`; }
async function loadPrayer(loc, save = false) {
  try {
    const m = methodFor(loc.cc, loc.country);
    const u = loc.lat != null
      ? `https://api.aladhan.com/v1/timings/${apiDate()}?latitude=${loc.lat}&longitude=${loc.lon}&method=${m}`
      : `https://api.aladhan.com/v1/timingsByCity/${apiDate()}?city=${encodeURIComponent(loc.city)}&country=${encodeURIComponent(loc.country)}&method=${m}`;
    const j = await (await fetch(u)).json();
    if (!j || !j.data || !j.data.timings) throw 0;
    const t = j.data.timings;
    S.prayers = PRAYER_NAMES.map(([k, n]) => ({ key: k, name: n, time: String(t[k]).slice(0, 5) }));
    S.prayerTz = j.data.meta && j.data.meta.timezone;
    jumuah();
    if (j.data.meta && loc.lat == null) { loc.lat = Number(j.data.meta.latitude); loc.lon = Number(j.data.meta.longitude); }
    S.loc = loc;
    if (save) { store.set(K.loc, loc); pushSyncNow(); }
    const h = j.data.date && j.data.date.hijri;
    const HM = ['محرّم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوّال', 'ذو القعدة', 'ذو الحجة'];
    $('#hijriDate').textContent = !h ? '' : window.BZL && !BZL.ar ? BZL.T('{0} {1} {2} هـ', String(h.day), HM[(h.month && h.month.number) - 1] || (h.month && h.month.en) || '', String(h.year)) : `${h.day} ${h.month.ar} ${h.year} هـ`;
    $('#prayerCity').textContent = loc.label || loc.city || 'موقعك';
    renderPrayerTimes(); tickPrayer();
    store.set('bzPrayerCache', { day: apiDate(), loc, prayers: S.prayers, tz: S.prayerTz, hijri: $('#hijriDate').textContent });
    return true;
  } catch {
    // offline: the last times fetched on this device (prayer times barely move from one day to the next)
    const c = store.get('bzPrayerCache', null);
    if (c && Array.isArray(c.prayers) && c.prayers.length) {
      S.prayers = c.prayers; S.prayerTz = c.tz; S.loc = c.loc; jumuah();
      $('#hijriDate').textContent = c.day === apiDate() ? (c.hijri || '') : '';
      $('#prayerCity').textContent = (c.loc && (c.loc.label || c.loc.city)) || 'موقعك';
      renderPrayerTimes(); tickPrayer();
      return true;
    }
    $('#prayerCity').textContent = 'حدّد مدينتك'; return false;
  }
}
function nowInTz() {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: S.prayerTz || undefined, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const o = {}; p.forEach(x => o[x.type] = x.value);
    return { sec: Number(o.hour) * 3600 + Number(o.minute) * 60 + Number(o.second), hhmm: `${o.hour}:${o.minute}`, date: `${o.year}-${o.month}-${o.day}` };
  } catch { const d = new Date(); return { sec: d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(), hhmm: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, date: d.toISOString().slice(0, 10) }; }
}
function nextPrayer() {
  if (!S.prayers) return null;
  const n = nowInTz();
  const list_ = S.prayers.filter(p => p.key !== 'Sunrise');
  for (const p of list_) { const [h, m] = p.time.split(':').map(Number); const s = h * 3600 + m * 60; if (s > n.sec) return { p, left: s - n.sec }; }
  const f = list_[0]; const [h, m] = f.time.split(':').map(Number);
  return { p: f, left: 86400 - n.sec + h * 3600 + m * 60 };
}
function to12(t) { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`; }
function renderPrayerTimes() {
  if (!S.prayers) return;
  const nx = nextPrayer();
  $('#prayerTimes').innerHTML = S.prayers.map(p => `<li class="${nx && nx.p.key === p.key ? 'next' : ''}${p.key === 'Sunrise' ? ' sun' : ''}"><span>${p.name}</span><b>${to12(p.time)}</b></li>`).join('');
}
function tickPrayer() {
  // a page left open past midnight: fetch the new day's times (and Hijri date)
  const day = apiDate(); if (tickPrayer.day && tickPrayer.day !== day && S.loc && !tickPrayer.loading) { tickPrayer.loading = true; Promise.resolve(loadPrayer(S.loc)).finally(() => { tickPrayer.loading = false; }); }
  tickPrayer.day = day;
  const nx = nextPrayer(); if (!nx) return;
  const s = nx.left;
  $('#nextPrayerLabel').textContent = `المتبقي على ${nx.p.name}`;
  if ($('#stagePrayerName') && !haramState(liveMosque())) { $('#stagePrayerName').textContent = `${nx.p.name} بعد`; $('#stagePrayerLeft').textContent = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; $('#stagePrayer').hidden = (site().live || {}).showPrayer === false || $('#liveStage').hidden; }
  $('#prayerCountdown').textContent = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  if (tickPrayer.last !== nx.p.key) { tickPrayer.last = nx.p.key; renderPrayerTimes(); }
  // Adhan alert while the page is open.
  if (store.get(K.prayerNotify, null) === '1' || store.get(K.prayerNotify, null) === 1) {
    const n = nowInTz();
    const hit = S.prayers.find(p => bellOn(p.key) && p.time === n.hhmm);
    const key = hit && `bzAdhan:${n.date}:${hit.key}`;
    if (hit && !store.get(key, false)) {
      store.set(key, true);
      if ('Notification' in window && Notification.permission === 'granted' && !pushCovers()) { try { new Notification(`حان الآن موعد صلاة ${hit.name}`, { body: S.loc ? S.loc.label : '', icon: CFG.icon, tag: key }); } catch {} }
      playAdhan({ key: hit.key, name: hit.name });
    }
  }
  pageReminders();
}
/** This phone gets the adhan and iqama from the server (registered with its subscription id): the page itself shows no second
   notification for them, only its bar and the adhan sound. */
const pushCovers = () => !!S.pushOn && !!store.get('bzAdhanSid', '') && store.get('bzAdhanPush', '0') === '1';
/** While the page is open (computers, or a phone with the site open): «حان وقت الإقامة» and the daily wird reminder. */
function pageReminders() {
  const n = nowInTz(), min = Math.floor(n.sec / 60);
  const say = (key, title, body, onTap, cls, pushed) => {
    if (store.get(key, false)) return; store.set(key, true);
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden && !pushed) { try { const x = new Notification(title, { body, icon: CFG.icon, tag: key }); x.onclick = () => { window.focus(); onTap && onTap(); x.close(); }; } catch {} }
    remindBar(title, body, onTap, cls);
  };
  const near = at => { const d = (min - at + 1440) % 1440; return d <= 1; };   // its minute, or the next (a background tab may tick once a minute)
  const iq = iqama();
  if (iq.on && S.prayers) for (const p of S.prayers) {
    if (p.key === 'Sunrise' || !bellOn(p.key) || (p.key === 'Dhuhr' && isFridayNow())) continue;
    const [h, m] = p.time.split(':').map(Number), at = (h * 60 + m + (Number(iq.m[p.key]) || 0)) % 1440;
    if (near(at)) {
      const key = `bzIqama:${at < h * 60 + m ? 'n' : ''}${n.date}:${p.key}`, first = !store.get(key, false);
      say(key, `حان وقت إقامة صلاة ${p.name}`, IQ_HADITH, null, 'rb-hadith', pushCovers());
      // the chosen iqama voice sounds with it (the usual alert sound: nothing more)
      const iv = iqamaVoice(); if (first && iv && !(adhan && !adhan.paused)) playAdhan({ iq: iv, name: p.name });
    }
  }
  const w = wird(), d = new Date(), today = localDate();
  if (w.on && w.remind !== false && w.doneDay !== today) {
    const [h, m] = String(w.time || '21:00').split(':').map(Number), dm = d.getHours() * 60 + d.getMinutes();
    if (dm - (h * 60 + m) >= 0 && dm - (h * 60 + m) <= 1) say(`bzWirdAt:${today}`, 'وردك من القرآن', wirdText(w), () => wirdSheet(), '', !!store.get('bzAdhanSid', '') && wirdPushOn());
  }
}
/** A short bar at the bottom (the same place as the adhan bar) that closes itself after a minute. */
/** Full screen «حان وقت إقامة صلاة …» with the hadith (opened from the iqama notification). */
function iqamaScreen(name) {
  const old = $('#iqamaScreen'); if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'iqamaScreen'; el.className = 'adhan-screen iq-screen'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'حان وقت الإقامة');
  el.innerHTML = `<button class="icon-btn as-x" aria-label="إغلاق">${icon('close')}</button>
    <div class="iq-in"><div class="iq-bell">${icon('bell')}</div><small>حان وقت إقامة صلاة</small><h2>${esc(name || '')}</h2>
    <div class="iq-h"><b>قال رسول الله ﷺ:</b> «إذا أُقيمَت الصلاةُ فلا تأتوها تَسْعَوْن، وأْتوها تمشون، وعليكم السَّكينة، فما أدركتم فصلُّوا، وما فاتكم فأتِمُّوا»</div>
    <span class="iq-src">متفق عليه</span>${iqamaVoice() ? `<button class="btn ghost iq-play">${icon('play')}استماع للإقامة</button>` : ''}<button class="btn gold iq-ok">حسنًا</button></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const iv = iqamaVoice();
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); if (iv && adhan && !adhan.paused && adhan.dataset.voice === iv.id) stopAdhan(); };
  el.querySelector('.as-x').onclick = close; el.querySelector('.iq-ok').onclick = close;
  if (iv) {
    const pb = el.querySelector('.iq-play');
    pb.onclick = () => { if (adhan && !adhan.paused && adhan.dataset.voice === iv.id) stopAdhan(); else playAdhan({ iq: iv, name, tap: true }); };
    playAdhan({ iq: iv, name });   // opened from the notification: it sounds at once when the browser allows it, else the button
  }
}
/** Said with the iqama alert (متفق عليه). */
const IQ_HADITH = 'قال رسول الله صلى الله عليه وسلم: «إذا أُقيمَت الصلاةُ فلا تأتوها تَسْعَوْن، وأْتوها تمشون، وعليكم السَّكينة، فما أدركتم فصلُّوا، وما فاتكم فأتِمُّوا»';
function remindBar(title, body, onTap, cls = '') {
  let el = $('#remindBar');
  if (!el) {
    el = document.createElement('div'); el.id = 'remindBar'; el.className = 'adhan-bar remind-bar'; el.setAttribute('role', 'status');
    el.innerHTML = `<span class="ab-ic">${icon('bell')}</span><span class="ab-t"><b></b><small></small></span><button class="ab-stop rb-x" aria-label="إغلاق">${icon('close')}</button>`;
    document.body.appendChild(el);
  }
  const sm = el.querySelector('small');
  el.querySelector('b').textContent = title; sm.className = cls; el.hidden = false;
  // the iqama hadith: «قال رسول الله ﷺ» in gold, the words of the hadith in a classical naskh
  if (cls === 'rb-hadith') sm.innerHTML = `<em>قال رسول الله ﷺ:</em> «إذا أُقيمَت الصلاةُ فلا تأتوها تَسْعَوْن، وأْتوها تمشون، وعليكم السَّكينة، فما أدركتم فصلُّوا، وما فاتكم فأتِمُّوا»<i>متفق عليه</i>`;
  else sm.textContent = body;
  el.querySelector('.rb-x').onclick = e => { e.stopPropagation(); el.hidden = true; };
  el.onclick = () => { el.hidden = true; onTap && onTap(); };
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {}
  clearTimeout(remindBar.t); remindBar.t = setTimeout(() => { el.hidden = true; }, 60000);
}
let adhan = null;
const ADHANS = () => ((S.data && S.data.adhans) || [{ id: 'makkah', name: 'أذان الحرم المكي', muezzin: 'الشيخ هاشم السقاف', url: site().adhanUrl || '/Makaah Azan.mp3', fajr: '' }]);
const adhanVoice = () => { const id = store.get('bzAdhanVoice', 'makkah'); return ADHANS().find(a => a.id === id) || ADHANS()[0]; };
/** The iqama voices uploaded from the dashboard; '' = the usual alert sound (nothing played). */
const IQAMAS = () => ((S.data && S.data.iqamas) || []);
const iqamaVoice = () => { const id = store.get('bzIqamaVoice', ''); return id ? IQAMAS().find(a => a.id === id) || null : null; };
const BELLS = 'bzPrayerBells';
const bellOn = key => key !== 'Sunrise' && (store.get(BELLS, {}) || {})[key] !== false;
/** Plays the chosen adhan (the full one with «الصلاة خير من النوم» at fajr), with a bar to stop it. */
/* iPhone (Safari) lets a page play sound by itself only from a player the person has already started with a tap.
   So one adhan player is kept, and "unlocked" silently at the first tap on the page; at prayer time it is that player
   that plays. If the phone still refuses (another app holding the sound), the bar asks for one tap to play. */
let ADH_EL = null;
/* The adhan file goes straight to the network, never through the offline service worker: on iPhone a sound handed over
   by the service worker could stop after a few seconds while still showing as playing. */
function adhanUrl(u) { const m = mediaUrl(u); if (!m || /^(data|blob):/i.test(m)) return m; try { const x = new URL(m, location.href); x.searchParams.set('bzadhan', '1'); return x.href; } catch { return m; } }
function adhanEl() { if (!ADH_EL) { ADH_EL = new Audio(); ADH_EL.preload = 'auto'; ADH_EL.setAttribute('playsinline', ''); } return ADH_EL; }
function unlockAdhan() {
  const el = adhanEl(); if (el.dataset.unlocked || adhan === el || adhanHold || document.getElementById('adhanScreen')) return;
  if (document.documentElement.classList.contains('show-intro') && store.get('bzAdhanPush', '0') === '1') return;   // a tap on the opening logo («تخطي»): leave the player alone
  // (adhanHold: opened from an adhan notification — the adhan screen's own button is the only thing that touches the
  //  player then; a silent warm-up from the «تخطي» tap left the iPhone's player unable to start the adhan afterwards)   // the adhan itself (playing or paused) is never touched
  const v = adhanVoice(); if (!el.src) el.src = adhanUrl(v.url);
  el.muted = true;
  // if the adhan itself started meanwhile (the same tap pressed «تشغيل الأذان»), playAdhan unmuted it: leave it playing
  el.play().then(() => { if (el.muted) { el.pause(); el.currentTime = 0; el.muted = false; } el.dataset.unlocked = '1'; }).catch(() => { el.muted = false; });
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAdhan, { passive: true, capture: true }));
/* ---- adhan notifications that reach the phone with the site closed (OneSignal + the every-minute cron, inc/adhan.php) */
const ADHAN_PUSH = 'bzAdhanPush';
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Tag this phone's subscription with its place and the prayers whose bell is on (or remove the tags). */
/** The wird reminder reaches this phone as a notification (the same subscription as the adhan). */
const WIRD_PUSH = 'bzWirdPush';
// the wird rides on the same notification subscription as the adhan: a phone with adhan notifications on gets it too
const wirdPushOn = () => { const w = wird(); return (store.get(WIRD_PUSH, '0') === '1' || store.get(ADHAN_PUSH, '0') === '1') && w.on && w.remind !== false; };
const wirdWhen = t => wird().doneDay === localDate() ? `أتممت ورد اليوم، فسيصلك التذكير غدًا الساعة ${to12(t)}` : `سيصلك التذكير الساعة ${to12(t)}`;
const pushSyncNow = () => { clearTimeout(pushSyncNow.t); pushSyncNow.t = setTimeout(() => { if (store.get(ADHAN_PUSH, '0') === '1' || store.get(WIRD_PUSH, '0') === '1') adhanPushSync(store.get(ADHAN_PUSH, '0') === '1'); }, 1500); };
/** Register this phone with the server: [on] = adhan/iqama notifications; the wird reminder rides along when it is on. */
async function adhanPushSync(on) {
  const OS = S.onesignal; if (!OS) return false;
  const wOn = wirdPushOn();
  const keys = PRAYER_NAMES.map(p => p[0]).filter(k => k !== 'Sunrise');
  // the phone's subscription id: the server sends the adhan to it directly (tags are kept as a second way)
  let sid = '';
  for (let i = 0; i < 20 && !(sid = (OS.User && OS.User.PushSubscription && OS.User.PushSubscription.id) || ''); i++) await new Promise(r => setTimeout(r, 250));
  try {
    if (!on && !wOn) { if (sid) api('adhan_reg', { sid, off: '1' }, { method: 'POST' }).catch(() => {}); await OS.User.removeTags(['az', 'r', ...keys.map(k => 'a_' + k)]); return true; }
    const l = S.loc; if (!l || l.lat == null) return false;
    const iq = iqama(), w = wird();
    const pr = on ? keys.filter(bellOn) : [];
    // this phone, so the server keeps one subscription per phone (never two or three copies of each adhan)
    let dev = store.get('bzDev', ''); if (!dev) { dev = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/gi, '').toLowerCase(); store.set('bzDev', dev); }
    let ep = '';
    try { const reg = await navigator.serviceWorker.ready, ps = reg && await reg.pushManager.getSubscription(); if (ps && ps.endpoint && crypto.subtle) ep = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ps.endpoint)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(''); } catch {}
    const prev = store.get('bzAdhanSid', '');
    const olds = (Array.isArray(store.get('bzAdhanSids', [])) ? store.get('bzAdhanSids', []) : []).filter(x => x && x !== sid);
    const r = await api('adhan_reg', { dev, ep, prev: prev !== sid ? prev : '', old: olds.join(','), lat: l.lat, lon: l.lon, method: methodFor(l.cc, l.country), label: l.label || l.city || '', sid, prayers: pr.join(','),
      iq: iq.on ? pr.map(k => `${k}:${Number(iq.m[k]) || 0}`).join(',') : '',
      w: wOn ? w.time || '21:00' : '', wt: wOn ? wirdText(w) : '', wp: wOn ? String(w.next) : '', wd: wOn ? w.doneDay || '' : '',
      wz: wOn ? (Intl.DateTimeFormat().resolvedOptions().timeZone || '') : '' }, { method: 'POST' });
    if (!r || !r.ok || !r.key) return false;
    const tags = { az: r.key }; keys.forEach(k => { tags['a_' + k] = on && bellOn(k) ? '1' : '0'; });
    if (sid) tags.r = '2';   // registered by id: the server's tag-only send skips this phone (no double adhan)
    try { await OS.User.addTags(tags); } catch {}
    store.set('bzAdhanPushDay', apiDate()); if (sid) { store.set('bzAdhanPushV', 6); store.set('bzAdhanSid', sid); store.set('bzAdhanSids', [...new Set([sid, prev, ...olds].filter(Boolean))].slice(0, 20)); }
    return true;
  } catch { return false; }
}
/** Opened from an adhan notification (?adhan=Dhuhr): the adhan plays right away. */
function adhanFromPush() {
  const qs = new URLSearchParams(location.search), k = qs.get('adhan'), p = PRAYER_NAMES.find(x => x[0] === k && k !== 'Sunrise'); if (!p) return;
  qs.delete('adhan'); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash);
  store.set('bzAdhanTestAt', 0); store.set(`bzAdhanSeen:${nowInTz().date}:${p[0]}`, true);
  adhanOpen([p[0], prayerName(p[0])]);
}
/** The phone sometimes opens the web app at its start page instead of the notification's link (?adhan=… lost):
   opened within a few minutes of an adhan notification (a prayer whose bell is on, or the test), show the adhan screen anyway. */
function adhanCatchUp() {
  adhanCatchUp1();
  if (adhanHold && !adhan && !$('#adhanScreen') && !adhanOpening) adhanHold = false;
}
/** The wird reminder went out in the last 10 minutes (or the page was opened from it): the app opening now is for the wird. */
function wirdJustReminded() {
  try { if (new URLSearchParams(location.search).has('wird') || wirdOpenedAt && Date.now() - wirdOpenedAt < 10 * 60000) return true; } catch {}
  if (!wirdPushOn()) return false;
  const w = wird(); if (w.doneDay === localDate()) return false;
  const [h, m] = String(w.time || '21:00').split(':').map(Number), d = new Date(), t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  return Date.now() >= t && Date.now() - t < 10 * 60000;
}
let wirdOpenedAt = 0;
function adhanCatchUp1() {
  if (store.get(ADHAN_PUSH, '0') !== '1' || $('#adhanScreen') || (adhan && !adhan.paused)) return;
  const now = Date.now(), t = Number(store.get('bzAdhanTestAt', 0)) || 0;
  if (t && now >= t - 2000 && now - t < 3 * 60000) { store.set('bzAdhanTestAt', 0); adhanScreen({ key: 'Dhuhr', name: 'الظهر' }); return; }
  if (!S.prayers) return;
  if (wirdJustReminded()) return;   // opened from the wird reminder: that is the wird, not an adhan
  const n = nowInTz();
  for (const p of S.prayers) {
    if (p.key === 'Sunrise' || !bellOn(p.key)) continue;
    const [h, m] = p.time.split(':').map(Number), d = n.sec - (h * 3600 + m * 60);
    if (d < 0 || d >= 8 * 60) continue;
    const k = `bzAdhanSeen:${n.date}:${p.key}`; if (store.get(k, false)) return;
    store.set(k, true); adhanScreen({ key: p.key, name: p.name }); return;
  }
}
/** Run after the opening logo animation (when it shows), so the adhan never starts on top of it. */
function afterIntro(fn) {
  const r = document.documentElement;
  if (!r.classList.contains('show-intro')) { fn(); return; }
  const t = setInterval(() => { if (!r.classList.contains('show-intro')) { clearInterval(t); setTimeout(fn, 250); } }, 150);
}
let adhanOpening = false;
function adhanOpen(p) {
  adhanOpening = true; setTimeout(() => { adhanOpening = false; }, 15000);
  adhanHold = true; stageMute(); stageCmd('mute');
  // iPhone: a sound may start only from a tap, and whether a tap on «تخطي» counts differs between iOS versions —
  // so always the adhan screen, after the logo, and the adhan plays from its big button (never a silent miss)
  if (isIOS) { afterIntro(() => adhanScreen({ key: p[0], name: p[1] })); return; }
  // load the adhan first, then start it in one go (starting while the page and the sound are still loading made it stutter);
  // if the phone refuses to start sound by itself, a full screen with one big button plays it
  const el = adhanEl(), v = adhanVoice(), url = adhanUrl(p[0] === 'Fajr' && v.fajr ? v.fajr : v.url);
  if (el.src !== new URL(url, location.href).href) { el.src = url; el.preload = 'auto'; try { el.load(); } catch {} }
  let started = false;
  const go = () => { if (started) return; started = true; playAdhan({ key: p[0], name: p[1], screen: true }); };
  // the sound loads while the logo animation plays; the adhan starts once both are done
  const ready = new Promise(res => { if (el.readyState >= 3) res(); else { el.addEventListener('canplaythrough', res, { once: true }); setTimeout(res, 3000); } });
  afterIntro(() => ready.then(() => setTimeout(go, 150)));
}
/** Full screen «حان الآن موعد صلاة …» with one big button, when the phone will not start the adhan by itself
   (opened from the notification with the site closed). */
function adhanScreen(opts) {
  adhanHold = true; stageMute(); stageCmd('mute');
  const old = $('#adhanScreen'); if (old) old.remove();
  const v = adhanVoice(), el = document.createElement('div');
  el.id = 'adhanScreen'; el.className = 'adhan-screen'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'حان وقت الصلاة');
  el.innerHTML = `<button class="icon-btn as-x" aria-label="إغلاق">${icon('close')}</button>
    <div class="as-in"><small>حان الآن موعد صلاة</small><h2>${esc(opts.name || '')}</h2><p>${esc(S.loc ? S.loc.label || S.loc.city || '' : '')}</p>
    <button class="as-play" aria-label="تشغيل الأذان">${icon('play')}</button><span class="as-l">اضغط لسماع الأذان</span><em>${esc(v.name)} · ${esc(v.muezzin)}</em>
    <div class="iq-h as-h"><b>قال رسول الله ﷺ:</b> «إذا سَمِعتُمُ النِّداءَ، فقولوا مِثلَ ما يقولُ المُؤَذِّنُ»</div><span class="iq-src">متفق عليه</span></div>`;
  document.body.appendChild(el);
  { const a = adhanEl(), vv = adhanVoice(), u = adhanUrl(opts.key === 'Fajr' && vv.fajr ? vv.fajr : vv.url); if (a.src !== new URL(u, location.href).href) { a.src = u; a.preload = 'auto'; try { a.load(); } catch {} } }
  requestAnimationFrame(() => el.classList.add('on'));
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); };
  // the screen stays while the adhan plays (with the hadith); its button then stops it
  const btn = el.querySelector('.as-play'), lbl = el.querySelector('.as-l');
  let was = null;
  const sync = () => { if (!el.isConnected) { clearInterval(t); return; } const on = !!(adhan && !adhan.paused); if (on === was) return; was = on; btn.innerHTML = icon(on ? 'pause' : 'play'); btn.classList.toggle('on', on); btn.setAttribute('aria-label', on ? 'إيقاف الأذان' : 'تشغيل الأذان'); lbl.textContent = on ? 'إيقاف الأذان' : 'اضغط لسماع الأذان'; };
  const t = setInterval(sync, 400);
  el.querySelector('.as-x').onclick = () => { if (!adhan || adhan.paused) adhanHold = false; close(); };
  btn.onclick = () => { if (adhan && !adhan.paused) stopAdhan(); else playAdhan({ key: opts.key, name: opts.name, tap: true }); setTimeout(sync, 60); };
  try { navigator.vibrate && navigator.vibrate([400, 200, 400]); } catch {}
}
function playAdhan(opts = {}) {
  // opts.iq: an iqama voice, played through the same player (and the same bar) as the adhan
  const v = opts.iq || (opts.voice ? (ADHANS().find(a => a.id === opts.voice) || adhanVoice()) : adhanVoice());
  const url = adhanUrl(opts.key === 'Fajr' && v.fajr ? v.fajr : v.url);
  const what = opts.iq ? `حان وقت إقامة صلاة ${opts.name || ''}` : `حان الآن وقت صلاة ${opts.name || ''}`;
  stopAdhan(true);
  adhan = adhanEl(); adhan.muted = false; if (adhan.src !== new URL(url, location.href).href) adhan.src = url; adhan.currentTime = 0; adhan.dataset.voice = v.id;
  if (!audio().paused) audio().pause();
  adhanHold = true; stageMute(); stageCmd('mute');
  const a = adhan, title = opts.test ? `تجربة: ${v.name}` : what;
  adhan.onended = () => { adhanHold = false; adhanBar(null); syncAdhanPreview(); };
  // paused by the phone or another sound (not by «إيقاف»): keep the bar with a button to go on
  adhan.onpause = () => { if (a.ended || adhan !== a) return; stageCmd('pauseVideo'); adhanBar({ title, sub: 'توقّف الأذان — اضغط للمتابعة', play: () => { a.muted = false; a.play().catch(() => {}); adhanBar({ title, sub: `${v.name} · ${v.muezzin}` }); } }); syncAdhanPreview(); };
  if (opts.tap) adhanBar({ title, sub: `${v.name} · ${v.muezzin}` });
  adhanWatch(a);
  adhan.play().then(() => { adhanLive(a); adhanBar({ title, sub: `${v.name}${v.muezzin ? ' · ' + v.muezzin : ''}` }); syncAdhanPreview(); })
    .catch(() => {
      // the phone refused to start the sound by itself: show the prayer time with one button to hear the adhan
      if (opts.test) { toast(opts.iq ? 'اضغط زر التشغيل مرة أخرى لسماع الإقامة' : 'اضغط زر التشغيل مرة أخرى لسماع الأذان'); return; }
      if (opts.iq) { adhanBar({ title, sub: 'اضغط لسماع الإقامة', play: () => playAdhan(opts) }); return; }
      if (opts.screen) { adhanScreen(opts); return; }
      adhanBar({ title: `حان الآن وقت صلاة ${opts.name || ''}`, sub: 'اضغط لسماع الأذان', play: () => playAdhan(opts) });
      try { navigator.vibrate && navigator.vibrate([400, 200, 400]); } catch {}
    });
}
/** The adhan is sounding: the live stream on the home page may play along, silent. If the phone pauses the adhan
   because of it, the stream stops and the bar offers to go on. */
function adhanLive(a) {
  setTimeout(() => { if (adhan !== a || a.paused || S.route.name !== 'home') return; const el = $('#liveStage'); if (!el || el.hidden || (site().live || {}).autoplayHome === false) return;
    stageMute(); stageLoad(true); setTimeout(() => stageCmd('mute'), 400); }, 1500);
}
function adhanWatch(a) {
  clearInterval(adhanWatch.t); let last = -1, still = 0;
  adhanWatch.t = setInterval(() => {
    if (adhan !== a || a.ended) { clearInterval(adhanWatch.t); return; }
    if (a.paused) { still = 0; last = a.currentTime; return; }
    if (a.currentTime === last) { if (++still >= 3) {   // ~6 s without moving: reload the file and go on from where it stopped
        still = 0; const t = a.currentTime, op = a.onpause; a.onpause = null;
        a.addEventListener('loadedmetadata', () => { try { a.currentTime = t; } catch {} a.onpause = op; }, { once: true });
        try { a.load(); } catch {} a.play().catch(() => { a.onpause = op; });
      } }
    else { still = 0; last = a.currentTime; }
  }, 2000);
}
function stopAdhan(silent) { clearInterval(adhanWatch.t); adhanHold = false; if (adhan) { adhan.onpause = adhan.onended = null; adhan.pause(); try { adhan.currentTime = 0; } catch {} adhan = null; } if (!silent) { adhanBar(null); syncAdhanPreview(); } }
function adhanBar(info) {
  { const b = $('#prayerAdhanBtn'); if (b) setTimeout(() => { const on = !!(adhan && !adhan.paused); b.classList.toggle('playing', on); b.querySelector('span').textContent = on ? 'إيقاف الأذان' : 'الأذان'; }, 60); }
  let el = $('#adhanBar');
  if (!info) { if (el) el.hidden = true; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'adhanBar'; el.className = 'adhan-bar'; el.setAttribute('role', 'status');
    el.innerHTML = `<span class="ab-ic">${icon('volume')}</span><span class="ab-t"><b></b><small></small></span><button class="ab-stop">${icon('close')}<span>إيقاف</span></button>`;
    document.body.appendChild(el); el.querySelector('.ab-stop').onclick = () => stopAdhan();
  }
  el.querySelector('b').textContent = info.title; el.querySelector('small').textContent = info.sub; el.hidden = false;
  // when the adhan could not start by itself: the button plays it (a tap is always allowed)
  const stop = el.querySelector('.ab-stop');
  if (info.play) { stop.classList.add('ab-play'); stop.innerHTML = `${icon('play')}<span>تشغيل الأذان</span>`; stop.onclick = () => { stop.classList.remove('ab-play'); stop.innerHTML = `${icon('close')}<span>إيقاف</span>`; stop.onclick = () => stopAdhan(); info.play(); }; }
  else if (stop.classList.contains('ab-play')) { stop.classList.remove('ab-play'); stop.innerHTML = `${icon('close')}<span>إيقاف</span>`; stop.onclick = () => stopAdhan(); }
}
function syncAdhanPreview() {
  $$('#sheetBody [data-adhan-play]').forEach(b => { const on = adhan && !adhan.paused && adhan.dataset.voice === b.dataset.adhanPlay; b.classList.toggle('on', !!on); b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'إيقاف' : 'استماع'); });
}
/** The device's own position (GPS / Wi-Fi) → prayer times for where the person really is. Silent when already allowed;
    asks at most once a week otherwise. A city typed by hand is never overridden. */
async function geoPlace() {
  if (!navigator.geolocation) return false;
  let state = 'prompt';
  try { if (navigator.permissions && navigator.permissions.query) state = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch {}
  if (state === 'denied') return false;
  if (state === 'prompt') { const at = Number(store.get('bzGeoAsked', 0)) || 0; if (Date.now() - at < 7 * 864e5) return false; store.set('bzGeoAsked', Date.now()); }
  const pos = await new Promise(res => navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60000 }));
  if (!pos) return false;
  const { latitude: lat, longitude: lon } = pos.coords;
  const old = store.get(K.loc, null);
  // same place as before (within ~3 km): keep the name, just refresh
  // (names found before 2.21.64 are looked up once more: the city on the card, the district and street for the settings)
  if (old && old.lat != null && Math.abs(old.lat - lat) < .01 && Math.abs(old.lon - lon) < .01 && old.label && old.lv === 4) return loadPrayer({ ...old, lat, lon, by: 'gps' }, true);
  return loadPrayer({ lat, lon, ...(await placeName(lat, lon)), by: 'gps', lv: 4 }, true);
}
/** The city and its country for the prayer card («القاهرة، مصر»), with the district and street kept for the settings, as in the apps. */
async function placeName(lat, lon) {
  const strip = x => String(x || '').replace(/^(محافظة|مدينة|إمارة|منطقة)\s+/, '').trim();
  try {
    // OpenStreetMap at city zoom: the city itself, whatever district the phone is in
    const j = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&accept-language=ar`)).json();
    const a = (j && j.address) || {}, city = strip(a.city || a.town || a.village || a.municipality || a.county || a.state);
    const area = strip(a.suburb || a.city_district || a.quarter || a.neighbourhood);
    const street = [a.road, a.house_number].filter(Boolean).join(' ');
    // the card shows the city; the district (as the maps name it) and the street only in the prayer settings
    if (city && a.country) return { label: `${city}، ${a.country}`, cc: String(a.country_code || '').toUpperCase(), country: a.country, city, street, area: area && area !== city ? area : '' };
  } catch {}
  try {
    const g = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ar`)).json();
    const city = strip(g.city || g.locality || g.principalSubdivision);
    return { label: [city, g.countryName].filter(Boolean).join('، ') || 'موقعي الحالي', cc: g.countryCode || '', country: g.countryName || '' };
  } catch {}
  return { label: 'موقعي الحالي', cc: '', country: '' };
}
async function initPrayer() {
  setInterval(tickPrayer, 1000);
  const saved = store.get(K.loc, null) || (() => { const o = store.get('quranPrayerLocation', null); return o ? (o.mode === 'coords' ? { lat: o.lat, lon: o.lon, label: o.label, cc: o.countryCode, country: o.country } : { city: o.city, country: o.country, label: o.label }) : null; })();
  const manual = saved && (saved.by === 'manual' || (saved.lat == null && saved.city));
  if (saved && await loadPrayer(saved)) { if (!manual) geoPlace(); return; } // show the saved place now, then refresh it from the device
  if (!manual && await geoPlace()) return;
  const p = site().prayer || {};
  if (p.defaultCity && p.defaultCountry && await loadPrayer({ city: p.defaultCity, country: p.defaultCountry, label: p.defaultCity })) return;
  try {
    const j = await (await fetch('https://ipapi.co/json/')).json();
    if (j && j.latitude) { await loadPrayer({ lat: j.latitude, lon: j.longitude, label: [j.city, j.country_name].filter(Boolean).join('، '), cc: j.country_code, country: j.country_name }); return; }
  } catch {}
  await loadPrayer({ city: 'Makkah', country: 'Saudi Arabia', label: 'مكة المكرمة', cc: 'SA' });
}
/** «HH:MM» of the iqama for a prayer row, or '' (off, sunrise, its bell off, or friday's jumuah: the khutbah sets its time). */
function iqShow(p) {
  const iq = iqama(); if (!iq.on || p.key === 'Sunrise' || !bellOn(p.key) || (p.key === 'Dhuhr' && isFridayNow())) return '';
  const [h, m] = p.time.split(':').map(Number), t = (h * 60 + m + (Number(iq.m[p.key]) || 0)) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
/** A text in the visitor's language, {0}… filled (the page's own texts are swapped by i18n.js as they appear). */
const TL = (s, ...a) => (window.BZL && window.BZL.T) ? window.BZL.T(s, ...a) : a.reduce((r, v, i) => r.split('{' + i + '}').join(v), s);
/** Every country in the visitor's language, alphabetically, for the manual choice. */
function countryOptions(cur) {
  const lang = document.documentElement.lang || 'ar';
  let dn; try { dn = new Intl.DisplayNames([lang], { type: 'region' }); } catch { return ''; }
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', out = [];
  // Palestine by its name; Israel is not listed
  for (const a of A) for (const b of A) { const code = a + b; let n; try { n = dn.of(code); } catch { continue; } if (n && n !== code && !/^[A-Z]{2}$/.test(n) && !['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AA', 'XK', 'IL'].includes(code) && !/^(Q[M-Z]|X[A-Z])$/.test(code)) out.push([code, code === 'PS' ? TL('فلسطين') : n]); }
  // in Arabic the article «ال» is not counted: «المملكة العربية السعودية» stands under «م»
  const key = n => { const t = n.replace(/[أإآ]/g, 'ا'); return lang === 'ar' && t.startsWith('ال') ? t.slice(2) : t; };
  out.sort((x, y) => key(x[1]).localeCompare(key(y[1]), lang));
  // the suggested ones first, after the visitor's own
  const top = [String(cur).toUpperCase(), 'SA', 'EG', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'PS', 'MA', 'DZ', 'IQ'].filter((c, i, l) => c && l.indexOf(c) === i).map(c => out.find(x => x[0] === c)).filter(Boolean);
  const opt = ([c, n], sel) => `<option value="${c}"${sel && c === String(cur).toUpperCase() ? ' selected' : ''}>${esc(n)}</option>`;
  return `<option value="">${TL('اختر الدولة')}</option><optgroup label="${TL('المقترحة')}">${top.map(x => opt(x, true)).join('')}</optgroup><optgroup label="${TL('كل الدول')}">${out.map(x => opt(x, false)).join('')}</optgroup>`;
}
function prayerSheet() {
  const nx = nextPrayer();
  const notify = String(store.get(K.prayerNotify, '')) === '1';
  const can = feat('prayerNotifications');
  const vid = adhanVoice().id;
  const hms = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  openSheet('مواقيت الصلاة والأذان', `
    ${nx ? `<div class="ps-hero"><div class="ps-ring" style="--k:${Math.max(.02, 1 - nx.left / 21600)}"><small>الصلاة القادمة</small><b>${nx.p.name}</b><small dir="ltr">${to12(nx.p.time)}</small></div>
      <div class="ps-tx"><small>${icon('pin')}${esc(S.loc ? S.loc.label || S.loc.city : 'حدّد مدينتك')}</small><b id="psCd" dir="ltr">${hms(nx.left)}</b><small>${esc($('#hijriDate') ? $('#hijriDate').textContent : '')}</small></div></div>` : ''}
    <div class="ps-list">${(S.prayers || []).map(p => `<div class="ps-row${nx && nx.p.key === p.key ? ' next' : ''}"><span class="n"><b>${p.name}</b>${p.key === 'Sunrise' ? '<small class="ps-sun">لا يُرفع له أذان</small>' : ''}${iqShow(p) ? `<small class="ps-iqt">الإقامة ${to12(iqShow(p))}</small>` : ''}</span><b class="ps-t">${to12(p.time)}</b>${p.key === 'Sunrise' ? (can ? '<i class="ps-bell ps-gap"></i>' : '') : can ? `<button class="ps-bell${bellOn(p.key) ? '' : ' off'}" data-bell="${p.key}" aria-label="${bellOn(p.key) ? 'إيقاف أذان' : 'تفعيل أذان'} ${p.name}" aria-pressed="${bellOn(p.key)}">${icon(bellOn(p.key) ? 'bell' : 'mute')}</button>` : ''}</div>`).join('') || '<p class="hint">لم تُحمّل المواقيت بعد.</p>'}</div>
    ${can ? `<h3 class="ps-h">صوت الأذان</h3>
    <div class="ps-voices">${ADHANS().map(a => `<label class="ps-voice${a.id === vid ? ' on' : ''}"><input type="radio" name="adhanVoice" value="${a.id}" ${a.id === vid ? 'checked' : ''}><button type="button" class="ps-play" data-adhan-play="${a.id}" aria-label="استماع">${icon('play')}</button><span><b>${esc(a.name)}</b><small>${esc(a.muezzin)}${a.fajr ? ' · في الفجر كاملًا بـ«الصلاة خير من النوم»' : ''}</small></span><i class="rd"></i></label>`).join('')}</div>
    <label class="ps-toggle"><span><b>رفع الأذان عند دخول الوقت</b><small>للصلوات المفعّل جرسها، ما دامت الصفحة مفتوحة</small></span><input type="checkbox" id="pNotifyT" ${notify ? 'checked' : ''}><i></i></label>
    ${(S.pushOn || S.onesignal) && !isAndroid && !window.BadrApp ? `<label class="ps-toggle"><span><b>الإشعارات حتى والموقع مغلق</b><small>${isIOS && !standalone() ? 'على الآيفون: أضف الموقع إلى الشاشة الرئيسية، ثم فعّلها من هناك' : 'الأذان والإقامة لكل صلاة مفعّل جرسها'}</small></span><input type="checkbox" id="pPushT" ${store.get(ADHAN_PUSH, '0') === '1' ? 'checked' : ''}><i></i></label>
      <button class="btn ghost sm" id="pPushTest" ${store.get(ADHAN_PUSH, '0') === '1' ? '' : 'hidden'} style="margin-top:8px">${icon('bell')}إرسال إشعار تجريبي</button>` : ''}
    <h3 class="ps-h">الإقامة</h3>
    <label class="ps-toggle"><span><b>تنبيه وقت الإقامة</b><small>بعد الأذان بالمدة التي تختارها، للصلوات المفعّل جرسها${isFridayNow() ? ' (عدا صلاة الجمعة)' : ''}</small></span><input type="checkbox" id="pIqT" ${iqama().on ? 'checked' : ''}><i></i></label>
    <div class="ps-iq" id="psIq" ${iqama().on ? '' : 'hidden'}>${PRAYER_NAMES.filter(x => x[0] !== 'Sunrise').map(([k, n]) => `<label><span>${n}</span><select data-iq="${k}">${[5, 10, 15, 20, 25, 30, 40].map(v => `<option value="${v}"${Number(iqama().m[k]) === v ? ' selected' : ''}>بعد ${toArabicNum(v)} د</option>`).join('')}</select></label>`).join('')}</div>
    <div id="psIqV" ${iqama().on ? '' : 'hidden'}><h3 class="ps-h">صوت الإقامة</h3>
    <div class="ps-voices">${[{ id: '', name: 'الصوت العادي', muezzin: 'صوت التنبيه المعتاد' }, ...IQAMAS()].map(a => { const on = a.id === (iqamaVoice() || { id: '' }).id; return `<label class="ps-voice${on ? ' on' : ''}"><input type="radio" name="iqamaVoice" value="${a.id}" ${on ? 'checked' : ''}>${a.id ? `<button type="button" class="ps-play" data-iq-play="${a.id}" aria-label="استماع">${icon('play')}</button>` : `<span class="ps-play" aria-hidden="true">${icon('bell')}</span>`}<span><b>${esc(a.name)}</b><small>${esc(a.muezzin || '')}</small></span><i class="rd"></i></label>`; }).join('')}</div>
    <button class="btn ghost sm" id="pIqTest" style="margin-top:8px">${icon('bell')}تجربة الإقامة</button></div>` : ''}
    <h3 class="ps-h">الموقع</h3>
    <div class="ps-loc"><div><small>موقعك الحالي</small><b>${esc(S.loc ? (S.loc.by === 'gps' && S.loc.area ? `${S.loc.area}، ${S.loc.city || ''}` : S.loc.label || S.loc.city || '') : 'لم يُحدَّد بعد')}</b>${S.loc && S.loc.by === 'gps' && S.loc.street ? `<span>${esc(S.loc.street)}</span>` : ''}${S.loc && S.loc.lat != null ? `<em dir="rtl">${TL('خط الطول: {0}   خط العرض: {1}', Number(S.loc.lon).toFixed(4), Number(S.loc.lat).toFixed(4))}</em>` : ''}<em>${S.loc ? (S.loc.by === 'gps' ? 'محدَّد من موقع جهازك' : S.loc.by === 'manual' ? 'مختار يدويًا' : '') : ''}</em></div>${S.loc && S.loc.by === 'gps' ? icon('check') : ''}</div>
    <div class="actions" style="margin-top:10px"><button class="btn ghost" id="pGps">${icon('pin')}حدّد موقعي تلقائيًا</button><button class="btn ghost" id="pQibla">${icon('compass')}اتجاه القبلة</button></div>
    <h3 class="ps-h">اختيار يدوي</h3>
    <div class="ps-pick"><label><span>الدولة</span><select id="pCountrySel">${countryOptions((S.loc && S.loc.cc) || '')}</select></label>
      <label><span>المدينة</span><input type="search" id="pCitySearch" placeholder="اكتب اسم مدينتك ثم اخترها من النتائج" autocomplete="off"></label>
      <div class="ps-hits" id="pHits"></div></div>
    <button class="btn primary" id="pSave" style="margin-top:16px;width:100%">${icon('check')}حفظ</button>`);
  syncAdhanPreview();
  clearInterval(prayerSheet.t); prayerSheet.t = setInterval(() => { const el = $('#psCd'), n = nextPrayer(); if (!el || $('#sheet').hidden) { clearInterval(prayerSheet.t); return; } if (n) el.textContent = hms(n.left); }, 1000);
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-bell]');
    if (b) { const m = store.get(BELLS, {}) || {}; m[b.dataset.bell] = !bellOn(b.dataset.bell); store.set(BELLS, m); pushSyncNow(); const on = bellOn(b.dataset.bell); b.classList.toggle('off', !on); b.innerHTML = icon(on ? 'bell' : 'mute'); b.setAttribute('aria-pressed', String(on)); toast(on ? 'سيُرفع الأذان لهذه الصلاة' : 'لن يُرفع الأذان لهذه الصلاة'); return; }
    const pl = e.target.closest('[data-adhan-play]');
    if (pl) { e.preventDefault(); if (adhan && !adhan.paused && adhan.dataset.voice === pl.dataset.adhanPlay) stopAdhan(); else playAdhan({ voice: pl.dataset.adhanPlay, test: true }); return; }
    const ip = e.target.closest('[data-iq-play]');
    if (ip) { e.preventDefault(); const v = IQAMAS().find(x => x.id === ip.dataset.iqPlay); if (!v) return; if (adhan && !adhan.paused && adhan.dataset.voice === v.id) stopAdhan(); else playAdhan({ iq: v, test: true }); return; }
    if (e.target.closest('#pIqTest')) {
      // the notification itself when this phone gets them, and on the page the iqama screen with the chosen voice
      const sid = S.onesignal && S.onesignal.User && S.onesignal.User.PushSubscription && S.onesignal.User.PushSubscription.id;
      if (sid && store.get(ADHAN_PUSH, '0') === '1') api('adhan_test', { sid, kind: 'iqama' }, { method: 'POST' }).then(r => toast(r && r.ok ? 'أُرسل إشعار الإقامة الآن' : 'تعذّر إرسال الإشعار')).catch(() => toast('تعذّر إرسال الإشعار'));
      const nx2 = nextPrayer(); closeSheet(); iqamaScreen(nx2 ? nx2.p.name : 'الظهر');
      return;
    }
    if (e.target.closest('#pQibla')) { closeSheet(); qiblaSheet(); }
    const tb = e.target.closest('#pPushTest');
    if (tb) {
      const sid = S.onesignal && S.onesignal.User && S.onesignal.User.PushSubscription && S.onesignal.User.PushSubscription.id;
      if (!sid) { toast('فعّل «إشعار الأذان» أولًا واسمح بالإشعارات'); return; }
      tb.disabled = true; store.set('bzAdhanTestAt', Date.now() + 10000);
      api('adhan_test', { sid }, { method: 'POST' }).then(r => toast(r && r.ok ? 'سيصلك الإشعار بعد ١٠ ثوانٍ — أغلق الموقع واقفل الشاشة الآن' : 'تعذّر الإرسال', 7000)).catch(() => toast('تعذّر الإرسال')).finally(() => { tb.disabled = false; });
    }
  };
  $('#sheetBody').onchange = async e => {
    if (e.target.id === 'pIqT' || e.target.dataset.iq) {
      const v = iqama(); if (e.target.id === 'pIqT') v.on = e.target.checked; else v.m[e.target.dataset.iq] = Number(e.target.value);
      store.set(IQAMA, v); if ($('#psIq')) $('#psIq').hidden = !v.on; if ($('#psIqV')) $('#psIqV').hidden = !v.on;
      $$('#sheetBody .ps-row').forEach((row, i) => { const p = (S.prayers || [])[i]; const t = p && iqShow(p); let sm = row.querySelector('.ps-iqt'); if (!t) { sm && sm.remove(); return; } if (!sm) { sm = document.createElement('small'); sm.className = 'ps-iqt'; row.querySelector('.n').appendChild(sm); } sm.textContent = `الإقامة ${to12(t)}`; });
      pushSyncNow();
      if (e.target.id === 'pIqT') toast(v.on ? 'سيصلك تنبيه وقت الإقامة' : 'أُوقف تنبيه الإقامة');
      return;
    }
    if (e.target.name === 'iqamaVoice') { store.set('bzIqamaVoice', e.target.value); $$('#sheetBody input[name="iqamaVoice"]').forEach(i => i.closest('.ps-voice').classList.toggle('on', i.checked)); toast(e.target.value ? 'حُفظ صوت الإقامة' : 'ستصلك الإقامة بصوت التنبيه العادي'); return; }
    if (e.target.name === 'adhanVoice') { store.set('bzAdhanVoice', e.target.value); $$('#sheetBody .ps-voice').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); toast('حُفظ صوت الأذان'); }
    if (e.target.id === 'pNotifyT') {
      if (!e.target.checked) { store.set(K.prayerNotify, '0'); toast('أُوقف رفع الأذان'); return; }
      if ('Notification' in window && Notification.permission !== 'granted') { try { await Notification.requestPermission(); } catch {} }
      store.set(K.prayerNotify, '1'); toast('سيُرفع الأذان عند دخول الوقت ما دامت الصفحة مفتوحة');
    }
    if (e.target.id === 'pPushT') {
      const box = e.target, on = box.checked;
      if (on && isIOS && !standalone()) { box.checked = false; toast('على الآيفون: أضف الموقع إلى الشاشة الرئيسية أولًا، ثم فعّل الإشعار من هناك', 6000); return; }
      if (on && !S.onesignal) { box.disabled = true; for (let i = 0; i < 40 && !S.onesignal; i++) await new Promise(r => setTimeout(r, 250)); box.disabled = false; }
      if (!S.onesignal) { box.checked = false; toast('خدمة الإشعارات لم تُحمَّل بعد — أعد المحاولة بعد لحظات'); return; }
      if (on) { try { await S.onesignal.Notifications.requestPermission(); } catch {} if (!S.onesignal.Notifications.permission) { box.checked = false; toast('لم يُسمح بالإشعارات — فعّلها من إعدادات المتصفح'); return; } }
      box.disabled = true; const ok = await adhanPushSync(on); box.disabled = false;
      if (!ok) { box.checked = !on; toast(on ? 'تعذّر التفعيل — حدّد مدينتك أولًا ثم أعد المحاولة' : 'تعذّر الإيقاف'); return; }
      store.set(ADHAN_PUSH, on ? '1' : '0'); toast(on ? 'سيصلك إشعار الأذان في وقت كل صلاة مفعّل جرسها' : 'أُوقف إشعار الأذان');
      if ($('#pPushTest')) $('#pPushTest').hidden = !on;
    }
  };
  $('#pGps').onclick = () => {
    if (!navigator.geolocation) { toast('المتصفح لا يدعم تحديد الموقع'); return; }
    toast('جارٍ تحديد موقعك…');
    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude: lat, longitude: lon } = pos.coords;
      if (await loadPrayer({ lat, lon, ...(await placeName(lat, lon)), by: 'gps', lv: 4 }, true)) { toast('تم تحديث المواقيت حسب موقعك'); prayerSheet(); }
    }, () => toast('لم يُسمح بالوصول للموقع — اكتب مدينتك يدويًا'), { timeout: 10000, maximumAge: 3600000 });
  };
  // by hand: the country from the list, then the city from the search results; «حفظ» keeps it (the other settings are kept as they change)
  let picked = null, st = 0;
  const hits = $('#pHits');
  $('#pCitySearch').oninput = () => {
    const q = $('#pCitySearch').value.trim(), cc = $('#pCountrySel').value, my = ++st;
    if (q.length < 2) { hits.innerHTML = ''; return; }
    hits.innerHTML = `<p class="hint">${TL('جارٍ البحث…')}</p>`;
    setTimeout(async () => {
      if (my !== st) return;
      let list = [];
      try {
        const lang = document.documentElement.lang || 'ar';
        const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&featureType=settlement&accept-language=${lang}${cc ? '&countrycodes=' + cc.toLowerCase() : ''}&q=${encodeURIComponent(q)}`)).json();
        const seen = new Set();
        list = (r || []).map(x => { const a = x.address || {}; const name = a.city || a.town || a.village || a.municipality || a.county || a.state || x.name; return { name, sub: [a.state !== name ? a.state : '', a.country].filter(Boolean).join('، '), lat: Number(x.lat), lon: Number(x.lon), cc: String(a.country_code || cc).toUpperCase(), country: a.country || '' }; })
          .filter(h => h.name && !seen.has(h.name + '|' + h.sub) && seen.add(h.name + '|' + h.sub));
      } catch {}
      if (my !== st) return;
      hits.innerHTML = list.length ? list.map((h, i) => `<button type="button" class="ps-hit" data-hit="${i}">${icon('pin')}<span><b>${esc(h.name)}</b><small>${esc(h.sub)}</small></span></button>`).join('') : `<p class="hint">${TL('لا نتائج — جرّب اسمًا آخر')}</p>`;
      hits.onclick = e => { const b = e.target.closest('[data-hit]'); if (!b) return; picked = list[Number(b.dataset.hit)]; $$('#pHits .ps-hit').forEach(x => x.classList.toggle('on', x === b)); $('#pCitySearch').value = picked.name; };
    }, 450);
  };
  $('#pCountrySel').onchange = () => { picked = null; $('#pCitySearch').value = ''; hits.innerHTML = ''; $('#pCitySearch').focus(); };
  $('#pSave').onclick = async () => {
    if (picked && !(await loadPrayer({ lat: picked.lat, lon: picked.lon, label: `${picked.name}، ${picked.country}`, city: picked.name, cc: picked.cc, country: picked.country, by: 'manual' }, true))) { toast('تعذّر حفظ المدينة'); return; }
    toast('تم الحفظ'); closeSheet();
  };
}

/* ------------------------------------------------------------------ daily Quran portion (الورد) and iqama */
const WIRD = 'bzWird', IQAMA = 'bzIqama';
const WIRD_AMOUNTS = [[1, 'صفحة'], [2, 'صفحتان'], [5, 'ربع جزء'], [10, 'حزب'], [20, 'جزء'], [40, 'جزءان']];
const IQ_DEF = { Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 10, Isha: 15 };
const wird = () => ({ on: false, remind: true, pages: 5, time: '21:00', next: 1, khatmas: 0, doneDay: '', ...(store.get(WIRD, {}) || {}) });
const iqama = () => { const v = store.get(IQAMA, null) || {}; return { on: v.on !== false, m: { ...IQ_DEF, ...(v.m || {}) } }; };
const setWird = (v, sync = true) => { store.set(WIRD, { ...wird(), ...v }); if (sync) pushSyncNow(); renderWirdStrip(); };
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const juzOf = p => p < 22 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1);
const surahAt = p => SURAHS[Math.max(0, SURAH_PAGE.findLastIndex(x => x <= p))];
const wirdRange = (w = wird()) => ({ from: w.next, to: Math.min(604, w.next + w.pages - 1) });
function wirdText(w = wird()) { const r = wirdRange(w); return (r.from === r.to ? `صفحة ${toArabicNum(r.from)}` : `من صفحة ${toArabicNum(r.from)} إلى ${toArabicNum(r.to)}`) + ` — ${surahAt(r.from)}`; }
/** «الورد اليومي» above the mushaf: today's portion with its progress, «اقرأ الورد», «أتممت» and the settings. */
function renderWirdStrip(page) {
  const el = $('#wdStrip'); if (!el) return;
  if (page) renderWirdStrip.page = page;
  const w = wird(), cur = renderWirdStrip.page || 0;
  if (!w.on) {
    el.innerHTML = `<div class="wd-ic">${icon('calendar')}</div><div class="wd-tx"><b>الورد اليومي</b><small>اجعل لك وردًا ثابتًا من القرآن كل يوم، مع تذكير في الوقت الذي تختاره</small></div><div class="wd-act"><button class="btn gold sm" data-wd="setup">${icon('plus')}ابدأ وردك</button></div>`;
  } else {
    const r = wirdRange(w), done = w.doneDay === localDate(), pct = Math.round((w.next - 1) / 604 * 100), inside = cur >= r.from && cur <= r.to;
    el.innerHTML = `<div class="wd-ic">${icon('calendar')}</div>
      <div class="wd-tx"><small>${done ? 'أتممت ورد اليوم — وردك القادم' : inside ? `أنت في وردك الآن · صفحة ${toArabicNum(cur - r.from + 1)} من ${toArabicNum(r.to - r.from + 1)}` : 'ورد اليوم'}</small>
        <b>${r.from === r.to ? `صفحة ${toArabicNum(r.from)}` : `من صفحة ${toArabicNum(r.from)} إلى ${toArabicNum(r.to)}`}</b>
        <span class="wd-meta">سورة ${surahAt(r.from)} · الجزء ${toArabicNum(juzOf(r.from))}</span>
        <span class="wd-bar" title="أنجزت ${toArabicNum(pct)}٪ من الختمة"><i style="width:${Math.max(1.5, pct)}%"></i></span><span class="wd-meta">الختمة ${toArabicNum(pct)}٪${w.khatmas ? ` · ختمات: ${toArabicNum(w.khatmas)}` : ''}</span></div>
      <div class="wd-act">${inside ? '' : `<button class="btn gold sm" data-wd="read">${icon('book')}اقرأ الورد</button>`}${done ? '' : `<button class="btn ghost sm" data-wd="done">${icon('check')}أتممت</button>`}<button class="icon-btn" data-wd="setup" aria-label="إعدادات الورد" title="إعدادات الورد">${icon('gear')}</button></div>`;
  }
  el.classList.toggle('on', !!w.on);
  el.onclick = e => {
    const b = e.target.closest('[data-wd]'); if (!b) return;
    if (b.dataset.wd === 'setup') wirdSheet();
    else if (b.dataset.wd === 'read') mqOpen(wirdRange().from);
    else if (b.dataset.wd === 'done') { const x = wird(), rr = wirdRange(x); let next = rr.to + 1, k = x.khatmas || 0; const kh = next > 604; if (kh) { next = 1; k++; } setWird({ next, khatmas: k, doneDay: localDate(), prev: x.next }); toast(kh ? 'مبارك! أتممت ختم القرآن الكريم — تقبّل الله منك' : 'تقبّل الله منك — حُفظ موضع وردك القادم', 4000); }
  };
}
function wirdSheet() {
  const w = wird(), r = wirdRange(w), today = localDate(), done = w.doneDay === today;
  const pct = Math.round((w.next - 1) / 604 * 100);
  const push = (S.pushOn || S.onesignal) && !isAndroid && !window.BadrApp, pushOn = store.get(ADHAN_PUSH, '0') === '1';
  openSheet('الورد اليومي', `
    <div class="wd-card"><small>${done ? 'وردك القادم' : 'وردك اليوم'}</small><b>${esc(wirdText(w))}</b>
      <small>الجزء ${toArabicNum(juzOf(r.from))}${done ? ' · أتممت ورد اليوم، بارك الله فيك' : ''}</small>
      <div class="wd-prog" aria-label="التقدم في الختمة"><i style="width:${pct}%"></i></div>
      <small>أنجزت ${toArabicNum(pct)}٪ من الختمة${w.khatmas ? ` · الختمات: ${toArabicNum(w.khatmas)}` : ''}</small></div>
    <div class="actions"><button class="btn gold" id="wdRead">${icon('book')}اقرأ الورد</button><button class="btn ghost" id="wdDone" ${done ? 'disabled' : ''}>${icon('check')}أتممت ورد اليوم</button></div>
    ${w.prev && done ? '<button class="btn ghost sm" id="wdUndo" style="margin-top:8px">تراجع عن «أتممت»</button>' : ''}
    <h3 class="ps-h">مقدار الورد كل يوم</h3>
    <div class="wd-amt">${WIRD_AMOUNTS.map(([n, l]) => `<button class="chip${w.pages === n ? ' active' : ''}" data-pages="${n}">${l}<small>${n === 1 ? '' : toArabicNum(n) + ' صفحة'}</small></button>`).join('')}</div>
    <h3 class="ps-h">التذكير</h3>
    <label class="ps-toggle"><span><b>ذكّرني بوردي كل يوم</b></span><input type="checkbox" id="wdOn" ${w.on && w.remind !== false ? 'checked' : ''}><i></i></label>
    <label class="wd-time"><span>وقت التذكير</span><input type="time" id="wdTime" value="${esc(w.time || '21:00')}"></label>
    <details class="wd-more"><summary>ابدأ من موضع آخر</summary>
      <div class="form"><label class="hint">السورة</label><select id="wdS">${SURAHS.map((n, i) => `<option value="${SURAH_PAGE[i]}"${surahAt(w.next) === n ? ' selected' : ''}>${i + 1}. ${n}</option>`).join('')}</select>
      <label class="hint">أو رقم الصفحة (١–٦٠٤)</label><input type="number" id="wdP" min="1" max="604" value="${w.next}" inputmode="numeric"><button class="btn ghost" id="wdSet">حفظ الموضع</button></div></details>`);
  $('#wdRead').onclick = () => { if (!w.on) setWird({ on: true }); closeSheet(); mqOpen(wirdRange().from); };
  $('#wdDone').onclick = () => {
    const x = wird(), rr = wirdRange(x); let next = rr.to + 1, k = x.khatmas || 0; const khatma = next > 604;
    if (khatma) { next = 1; k++; }
    setWird({ on: true, next, khatmas: k, doneDay: today, prev: x.next });
    toast(khatma ? 'مبارك! أتممت ختم القرآن الكريم — تقبّل الله منك' : 'تقبّل الله منك — حُفظ موضع وردك القادم', 4000); wirdSheet();
  };
  $('#wdUndo') && ($('#wdUndo').onclick = () => { const x = wird(); setWird({ next: x.prev, doneDay: '', prev: 0, khatmas: x.next === 1 && x.prev > 1 ? Math.max(0, (x.khatmas || 0) - 1) : x.khatmas }); wirdSheet(); });
  $('#sheetBody').querySelectorAll('[data-pages]').forEach(b => b.onclick = () => { setWird({ on: true, pages: Number(b.dataset.pages) }); wirdSheet(); });
  $('#wdOn').onchange = async e => {
    const box = e.target, on = box.checked;
    // iPhone (home screen): the reminder comes as a notification even with the site closed, like the adhan
    if (push && (!isIOS || standalone())) {
      if (on) {
        box.disabled = true;
        for (let i = 0; i < 40 && !S.onesignal; i++) await new Promise(r => setTimeout(r, 250));
        if (S.onesignal) { try { await S.onesignal.Notifications.requestPermission(); } catch {} if (S.onesignal.Notifications.permission) store.set(WIRD_PUSH, '1'); }
        box.disabled = false;
      } else store.set(WIRD_PUSH, '0');
    } else if (on && !window.BadrApp && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
    setWird({ on: true, remind: on });
    if (!on && store.get(ADHAN_PUSH, '0') !== '1' && S.onesignal) adhanPushSync(false);
    toast(on ? (wird().doneDay === localDate() ? wirdWhen(wird().time) : `سيصلك التذكير كل يوم الساعة ${to12(wird().time)}`) : 'أُوقف تذكير الورد', 4000);
  };
  $('#wdTime').onchange = e => {
    if (!/^\d\d:\d\d$/.test(e.target.value)) return;
    // notifications already allowed on this phone (e.g. for the adhan): the reminder uses them
    try { if (push && S.onesignal && S.onesignal.Notifications.permission && wird().remind !== false) store.set(WIRD_PUSH, '1'); } catch {}
    setWird({ on: true, time: e.target.value }); toast(wirdWhen(e.target.value), 4000);
  };
  $('#wdS').onchange = e => { $('#wdP').value = e.target.value; };
  $('#wdSet').onclick = () => { const p = Math.round(Number($('#wdP').value)); if (!(p >= 1 && p <= 604)) { toast('اكتب رقم صفحة من ١ إلى ٦٠٤'); return; } setWird({ on: true, next: p, doneDay: '', prev: 0 }); toast('حُفظ موضع الورد'); wirdSheet(); };
}

/* ------------------------------------------------------------------ qibla */
/* Qibla finder like the official apps: the dial turns with the phone, the Kaaba sits on the rim at the qibla bearing,
   a big instruction says which way to turn, and when the phone lines up the ring glows (and vibrates where the browser can). */
/* Magnetic declination (WMM-2025 for 2027, every 5°, latitudes −60…70): phone compasses point to magnetic north —
 * iOS gives webkitCompassHeading (magnetic), Android the rotation vector (magnetic) — so the qibla needs this added to be true. */
const DECL = 'ƁƀſſžŽżŻźźŹŸŷŶŴųűŮŬũŦţŠŝŚŗŔőŏōŋŉņńłĿļĸĵıĭĩĥġĝĚĖēĐčċĉćąĄăăĄĆĊĒģĿŜůŸŽƀƁƂƂƁŷŷŶŶŶŵŵŴŴŴųųŲŲűůŮŬŪŧŤŠŝřŖœŐōŋŉňņŅŃŁľĻĸĵıĭĩĥġĞěĘĕēđĐďďďĐĒĕęĠĩĵłŏśţŪŮŲŴŵŶŷŰŰŰŰŰůůůůŮŮŮŮŮŭŬūũŧŤšŞŚŖŒŏŌŉŇņńŃłŁĿĽĻĸĵıĭĩĦĢğĝĚĘėĖĖĖėęĜĠĥīĳĻŃŌœřşţŧŪŬŮůůūūūūūūūūŪŪŪŪŪŪŪũŨŧťŢşśŗœŏŋňŅŃŁŀŀĿĿľļĻĸĵĲĮīħĤġğĝĜĜĜĝĞĠĤĨĬĲĸľńŊŏŔŘŜŠŢťŧŨŪŪŧŧŧŨŧŧŧŧŧŧŧŧŧŧŦŦťŤŢşŜŘŔŏŋŇńŁĿľĽļļļļĻĺĸĶĳİĭĪħĥģĢġĢģĤħĪĮĲķļŁŅŊōőŔŗŚŝşšţťŦŦŤŤŤŤŤŤŤŤŤŤŤţţţţţŢšşŝřŕŐŌŇŃŀľļĻĺĺĺĺĺĺĺĺĸĶĳıĮĬĪĩĨĨĩĪĬįĲĶĺĿŃŇŊōŏŒŔŗřśŝşŠŢţţšŢŢŢŢŢŢŢššššššŠŠŠŞŝŚŖŒōŉńŁľĻĺĹĸĸĸĹĹĺĻļļĻĹķĴĲıİįİİĲĴķĺĽŁńňŊōŏőŒŔŖŗřśŝŞşŠšşşŠŠŠŠŠŠşşşşŞŞŞŞŝŜŚŗŔŏŋņłĿļĺĹĸĸĸĸĹĺļľŀŁŁŀľļĺĹĸķķĸĹĻĽŀŃņŉŋōŏŐőŒœŕŖŘřśŜŝŞşŞŞŞŞŞŞŞŞŞŝŝŝŜŜŜŜśŚŘŕőōŉńŀĽĻĹĸĸĸĸĹĻĽĿŁńŅņņŅńłŀĿľľľĿŁłŅŇŉŋōŏŐőőŒœŔŕŗŘŚśŜŝŝŜŜŜŜŜŜŜŜŜŜŜśśśŚŚřŘŖœŐŋŇŃĿĽĺĹĹĹĹĺļľŀłŅŇŉŊŋŋŊňņŅńŃŃńŅņňŊŋōŏŐőőőŒŒœŕŖŗřŚśśŜśśśśśśśśśśŚŚŚřřřŘŗŔŒŎŊņłĿļĻĺĺĺĻĽĿŁŃņňŊŌōŎŎŎŌŋŉňňŇňňŉŊŋōŎŐŐőőőőŒœŔŕŖŘřŚśśśŚŚŚŚŚŚŚŚŚřřřřŘŘŗŕœŐōŉŅłĿĽĻĻĻļľŀłńņňŊŌŎŏŐŐŐŏŎōŋŋŊŊŊŋŌōŎŏŐőőőŐŐőŒœŔŖŗŘřŚŚŚŚŚŚřřřřřřřřŘŘŘŗŖŔŒŏŌňŅłĿĽļļĽľŀłńŇŉŋŌŎŏŐőŒŒőŐŏŎōŌŌŌŌōŎŎŏŐŐŐŐŐŐŐőŒœŕŖŗŘřŚŚŚřřřřřřřřřŘŘŘŗŖŕŔőŎŋňŅłĿľĽĽľŀłńņŉŋŌŎŏŐőŒœœŒőŐŏŎŎŎŎŎŎŎŏŏŐŐŐŏŏŏŏŐőŒŔŕŗŘřřřřřřřřřřřřřřŘŘŗŖŕœŐŎŊŇńłŀĿľĿŀłńņňŊŌōŏŐőŒœœœœŒőŐŐŏŏŏŏŏŏŏŏŐŐŏŏŎŎŎŏŐőœŔŖŗŘřřřřřřřřřřřřřřŘŗŖŔŒŐōŊŇńłŀĿĿŀŁŃŅŇŉŋōŎŐŐőŒœœŔœœŒőőŐŐŏŏŏŏŏŏŏŏŏŎōōōŎŏŐőœŔŖŗŘŘřřřřřŚŚŚŚŚŚřŘŗŖŔŒŏŌŉņńłŁŀŀŁŃńņňŊŌŎŏŐőŒœœŔŔŔœœŒőőőŐŐŐŐŏŏŏŎŎōŌŌŌŌōŎŐőœŕŖŗŗŘřřřŚŚśśśśśŚřŘŖŔŒŏŌŉņńłŁŁŁłńŅŇŉŋōŎŐőŒŒœŔŔŔŔŔœœŒŒőőőőŐŐŏŏŎōŌŋŋŊŋŌōŎŐőœŕŖŖŗŘřŚŚśśŜŜŜŜśŚŘŗŔőŎŋňŅŃłŁŁłŃńņňŉŋōŏŐőŒœœŔŔŕŕŕŔŔœœœŒŒőőŐŏŎōŌŋŊŉŉŉŊŋŌŎŐőœŕŕŖŘřŚśŜŜŝŝŝŝŜśřŗŔőŎŋŇŅŃŁŁŁłŃńņňŊŋōŏŐőŒœŔŔŕŕŕŕŕŕŕŔŔŔœŒŒőŏŎōŋŊŉňňňňŉŋŌŎŐŒœŔŖŗřŚśŜŝŞŞŞŞŝŜŚŘŕőŎŊŇńłŁŁŁłŃńņňŉŋōŏŐŒœŔŔŕŖŖŖŖŖŖŖŖŖŕŔŔŒőŐŎŌŊŉŇŇņņŇňŉŋŌŎŐŒœŕŗŘŚŜŝŞşşşşŞŜśŘŕőōŉņŃŁŀŀŀŁłńŅŇŉŋōŏŐŒœŔŕŖŖŗŘŘŘŘŘŘŘŗŖŕŔŒŐŎŌŊňņŅŅŅŅņňŉŋōŏőŒŔŖŘŚŜŝŞşŠŠŠşŝśŘŕőōňŅłŀĿľĿŀŁłńņňŊŌŎŐőœŔŕŖŗŘřŚŚśśśŚŚřŗŕœŐŎŋŉņŅńŃŃńŅņňŊŌŎŐőŔŖŘŚŜŞşŠšššŠŞŜřŕŐŌŇŃŀľĽļĽľĿŁŃŅŇŉŋōŏőœŔŖŗřŚśŜŝŞŞŞŞŝśŚŗŔőŎŊňŅŃłłłłńŅŇŉŋōŏőœŕŘŚŜŞşšŢŢŢšşŝřŕŏŊŅŁĽĻĺĺĺĻĽĿŁŃŅŇŊŌŎőœŕŗřŚŜŞşŠšŢŢŢšşŝŚŖŒŎŊŇńłŁŀŀŁłńņŇŊŌŎŐŒŕŗŚŜŞŠšŢţţŢŠŝřœōŇŁĽĺĸķĶķĸĺļľŁŃņňŋŎŐœŕŘŚŜşšţŤŦŦŧŧŦŤŢŞŚŕŐŋņŃŁĿĿĿŀŁłńņňŋōŎőŔŖřśŝşšŢţŢšşŜŗŐŉłļĸĵĳĲĳĴĵķĹļĿŁńŇŊōŐœŖřŜşšŤŦŨŪŬŭŭŭūũťŠŚœōŇŃŀľĽĽľĿŁłŅŇŉŌ';
function declination(lat, lon) {
  const y = (Math.max(-60, Math.min(70, lat)) + 60) / 5, x = (((lon + 180) % 360) + 360) % 360 / 5;
  const y0 = Math.min(26, Math.floor(y)), x0 = Math.floor(x) % 72, y1 = Math.min(26, y0 + 1), x1 = (x0 + 1) % 72, fy = y - y0, fx = x - Math.floor(x);
  const v = (i, j) => DECL.charCodeAt(i * 72 + j) - 0x100 - 80;
  return (v(y0, x0) * (1 - fx) + v(y0, x1) * fx) * (1 - fy) + (v(y1, x0) * (1 - fx) + v(y1, x1) * fx) * fy;
}
function qiblaSheet() {
  const loc = S.loc;
  if (!loc || loc.lat == null) { openSheet('اتجاه القبلة', '<p class="hint">حدّد موقعك من «مواقيت الصلاة» أولًا لحساب اتجاه القبلة.</p><div class="actions"><button class="btn gold" id="qGo">مواقيت الصلاة والموقع</button></div>'); $('#qGo').onclick = () => { closeSheet(); prayerSheet(); }; return; }
  const r = d => d * Math.PI / 180, kLat = r(21.422487), kLon = r(39.826206), la = r(loc.lat), dl = kLon - r(loc.lon);
  const b = (Math.atan2(Math.sin(dl) * Math.cos(kLat), Math.cos(la) * Math.sin(kLat) - Math.sin(la) * Math.cos(kLat) * Math.cos(dl)) * 180 / Math.PI + 360) % 360;
  const km = Math.round(2 * 6371 * Math.asin(Math.sqrt(Math.sin((kLat - la) / 2) ** 2 + Math.cos(la) * Math.cos(kLat) * Math.sin((kLon - r(loc.lon)) / 2) ** 2)));
  const AR = n => window.BZL ? BZL.digits(n) : String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ticks = Array.from({ length: 72 }, (_, i) => { const major = i % 6 === 0; return `<line x1="100" y1="${major ? 9 : 10}" x2="100" y2="${major ? 21 : 15}" transform="rotate(${i * 5} 100 100)" class="${i === 0 ? 'n' : major ? 'mj' : ''}"/>`; }).join('');
  const kaaba = `<g class="qb-kaaba" transform="translate(100 27)"><circle r="15" class="qb-halo"/><path d="M-10 -6 0 -10 10 -6 0 -2Z" fill="#3a3a3a"/><path d="M-10 -6 0 -2 0 10 -10 6Z" fill="#151515"/><path d="M10 -6 0 -2 0 10 10 6Z" fill="#0b0b0b"/><path d="M-10 -3.4 0 .6 0 2.6 -10 -1.4Z" fill="#d9b56d"/><path d="M10 -3.4 0 .6 0 2.6 10 -1.4Z" fill="#c9a45c"/><path d="M2.8 4 6 2.4 6 6.8 2.8 8.4Z" fill="#d9b56d"/></g>`;
  openSheet('اتجاه القبلة', `<div class="qb">
    <div class="qb-head"><span>${esc(loc.label || 'موقعك')} · ${AR(km.toLocaleString('en'))} كم إلى مكة المكرمة</span><b>${AR(Math.round(b))}°</b></div>
    <div class="qb-msg" id="qbMsg"><span class="qb-ic" id="qbIc">${icon('compass')}</span><span><b id="qbT">اضغط «تشغيل البوصلة» ثم أمسك الجوال مسطّحًا</b><small id="qbS">القبلة على ${AR(Math.round(b))}° من الشمال باتجاه عقارب الساعة</small></span></div>
    <div class="qb-dial-wrap"><svg class="qb-dial" viewBox="-14 -14 228 228" aria-hidden="true">
      <circle cx="100" cy="100" r="96" class="qb-face"/><circle cx="100" cy="100" r="96" class="qb-ring" id="qbRing"/>
      <g id="qbRot" style="transform-origin:100px 100px">${ticks}
        <text x="100" y="36" class="qb-l n">ش</text><text x="168" y="104" class="qb-l">ق</text><text x="100" y="172" class="qb-l">ج</text><text x="32" y="104" class="qb-l">غ</text>
        <path d="M100 58 108 92 142 100 108 108 100 142 92 108 58 100 92 92Z" class="qb-star"/>
        <g transform="rotate(${b.toFixed(1)} 100 100)"><line x1="100" y1="100" x2="100" y2="46" class="qb-line"/>${kaaba}</g>
      </g>
      <path d="M100 -9 108 -1 100 6 92 -1Z" class="qb-ptr" transform="translate(0 2)"/><circle cx="100" cy="100" r="5" class="qb-hub"/>
    </svg></div>
    <button class="btn gold" id="qLive">${icon('compass')}تشغيل البوصلة</button>
    <p class="hint qb-tip" id="qbTip" hidden></p></div>`);
  let heading = null, locked = false, raf = 0;
  const decl = declination(Number(loc.lat), Number(loc.lon)) || 0;
  const draw = () => {
    raf = 0; const rot = $('#qbRot'); if (!rot || heading == null) return;
    rot.style.transform = `rotate(${-heading}deg)`;
    $$('#qbRot .qb-l').forEach(t => t.setAttribute('transform', `rotate(${heading} ${t.getAttribute('x')} ${Number(t.getAttribute('y')) - 4})`)); // letters stay upright
    const diff = ((b - heading + 540) % 360) - 180, ok = Math.abs(diff) <= 3;
    $('.qb').classList.toggle('ok', ok);
    $('#qbIc').innerHTML = ok ? icon('check') : `<span class="qb-arrow ${diff > 0 ? 'r' : 'l'}">${diff > 0 ? '↻' : '↺'}</span>`;
    $('#qbT').textContent = ok ? 'أنت الآن باتجاه القبلة' : diff > 0 ? (diff < 20 ? 'أدِر الجوال يمينًا قليلًا' : 'أدِر الجوال إلى اليمين') : (diff > -20 ? 'أدِر الجوال يسارًا قليلًا' : 'أدِر الجوال إلى اليسار');
    $('#qbS').textContent = ok ? 'ثبّت الجوال على هذا الاتجاه' : `باقي ${AR(Math.round(Math.abs(diff)))}°`;
    if (ok && !locked) { locked = true; try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch {} }
    else if (Math.abs(diff) > 8) locked = false;
  };
  const onOri = e => {
    if (!$('#qbRot')) { window.removeEventListener('deviceorientation', onOri, true); window.removeEventListener('deviceorientationabsolute', onOri, true); return; }
    // iOS reports accuracy −1 when it has no heading at all (it then sends 0°): don't point anywhere, ask to calibrate
    if (e.webkitCompassHeading != null && e.webkitCompassAccuracy < 0) { const tp = $('#qbTip'); if (tp) { tp.hidden = false; tp.textContent = 'البوصلة تحتاج معايرة: حرّك الجوال في الهواء على شكل الرقم ٨، وابتعد عن المعادن.'; } return; }
    let h = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.absolute || e.type === 'deviceorientationabsolute') && e.alpha != null ? 360 - e.alpha : null;
    if (h == null) return;
    // the screen may be rotated; magnetic north → true north (the bearing to Makkah is from true north)
    h = (h + ((screen.orientation && screen.orientation.angle) || 0) + decl + 720) % 360;
    if (heading == null) heading = h; else { let d = h - heading; if (d > 180) d -= 360; if (d < -180) d += 360; heading = (heading + d * .25 + 360) % 360; }
    const tip = $('#qbTip'), flat = e.beta == null || (Math.abs(e.beta) < 40 && Math.abs(e.gamma || 0) < 40);
    if (tip) { const acc = e.webkitCompassAccuracy; tip.hidden = flat && !(acc != null && (acc < 0 || acc > 20)); tip.textContent = !flat ? 'ضع الجوال بشكل مسطّح على كفّك لدقّة أعلى.' : 'البوصلة تحتاج معايرة: حرّك الجوال في الهواء على شكل الرقم ٨، وابتعد عن المعادن.'; }
    if (!raf) raf = requestAnimationFrame(draw);
  };
  $('#qLive').onclick = async () => {
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') { const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') { toast('اسمح للموقع باستخدام حساسات الحركة لتعمل البوصلة'); return; } } } catch {}
    if (!('DeviceOrientationEvent' in window)) { toast('جهازك أو متصفحك لا يدعم البوصلة'); return; }
    window.addEventListener('deviceorientationabsolute', onOri, true); window.addEventListener('deviceorientation', onOri, true);
    $('#qLive').hidden = true; $('#qbT').textContent = 'أمسك الجوال مسطّحًا وأدِره ببطء…';
    setTimeout(() => { if (heading == null && $('#qbRot') && $('#qbTip').hidden) { $('#qbT').textContent = 'لا تتوفر بوصلة على هذا الجهاز'; $('#qLive').hidden = false; } }, 3500);
  };
}

/* ------------------------------------------------------------------ live */
function liveSrc(sound) {
  const p = new URLSearchParams({ autoplay: '1', mute: sound ? '0' : '1', playsinline: '1', rel: '0', modestbranding: '1', enablejsapi: '1' });
  return liveEmbed(liveMosque(), p);
}
function ytCmd(func, args = []) { try { $('#liveFrame').contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch {} }
function renderLive() {
  const m = liveMosque(), lv = liveOf(m);
  $('#liveTitle').textContent = lv.title;
  $('#liveYt').href = lv.url || 'https://www.youtube.com/live/' + MOSQUE.mk.fallback;
  // the other mosque (or a reload) starts in the sound the visitor chose
  const f = $('#liveFrame'); const key = liveSrc(false);
  if (f.dataset.src !== key) { f.dataset.src = key; f.src = liveSrc(!!S.liveSound); }
  $('#liveSound span').textContent = S.liveSound ? 'كتم الصوت' : 'تشغيل الصوت';
  mosqueChips('#liveMosque', () => renderLive());
  renderImams(m);
}
/** The imams of this week at the chosen mosque: the next prayer's imam, then the five prayers. */
async function renderImams(m) {
  const box = $('#liveImams'); if (!box) return;
  const w0 = imams()[m], today = ymd(haramDay()), cur0 = imamsFor(m);
  // a week published ahead of time: before it starts it is shown as «next week» (the server keeps today's week as the main one)
  const up = w0 && (w0.next && w0.next.from > today ? w0.next : (w0.from > today ? w0 : null));
  const w = cur0 ? w0 : up, sl = cur0 || (up ? { ...(up.slots || {}) } : null);
  if (!sl) { box.innerHTML = w0 && w0.from ? `<p class="muted im-wait">جدول أئمة ${MOSQUE[m].name} لهذا الأسبوع لم يُنشر بعد.</p>` : ''; return; }
  await loadHaramTimes(m);
  if (m !== liveMosque()) return;
  tickHaram();
  const t = haramTimes[m] || {}, n = cur0 ? nextImam(m) : null, cur = n && imamById(n.imam), bk = n && imamById(n.backup);
  const hijri = d => { try { return new Intl.DateTimeFormat(window.BZL ? BZL.intl('ca-islamic-umalqura') : 'ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d + 'T12:00:00')); } catch { return d; } };
  const wday = d => { try { return new Intl.DateTimeFormat(window.BZL && !BZL.ar ? BZL.code : 'ar', { weekday: 'long' }).format(new Date(d + 'T12:00:00')); } catch { return ''; } };
  box.innerHTML = `${cur ? `<div class="im-now">${imamPic(cur, 'lg glow')}<div class="im-now-copy"><span class="im-k">يؤم صلاة ${n.name} · ${hm12(n.time)} بتوقيت ${MOSQUE[m].city.split(' ')[0]}</span><small>${esc(cur.title)}</small><b>${esc(cur.full)}</b>${bk ? `<span class="im-bk">${imamPic(bk, 'xs')}الاحتياطي: الشيخ ${esc(bk.name)}</span>` : ''}</div></div>` : ''}
    <div class="im-head"><span class="im-orn" aria-hidden="true"></span><div><small>${cur0 ? 'الجدول الأسبوعي لأئمة' : 'جدول الأسبوع القادم لأئمة'}</small><h2>${MOSQUE[m].name}</h2></div><span class="im-orn" aria-hidden="true"></span></div>
    <div class="im-range"><span>من يوم ${wday(w.from)}<b>${hijri(w.from)}</b></span><i aria-hidden="true"></i><span>إلى يوم ${wday(w.to)}<b>${hijri(w.to)}</b></span></div>
    <div class="im-list">${IMAM_PRAYERS.map(([k, name]) => { const s = sl[k] || {}, p = imamById(s.imam), b = imamById(s.backup); if (!p) return ''; const on = n && n.key === k;
      return `<div class="im-card${on ? ' on' : ''}">${on ? '<span class="im-tag">الصلاة القادمة</span>' : ''}<div class="im-pr"><b>${name}</b><small>${hm12(t[k])}</small></div>${imamPic(p, on ? 'glow' : '')}<div class="im-who"><small>${esc(p.title)}</small><b>${esc(p.full)}</b>${b ? `<span class="im-bk">${imamPic(b, 'xs')}الاحتياطي: الشيخ ${esc(b.name)}</span>` : ''}</div></div>`; }).join('')}</div>
    ${!cur0 ? `<p class="muted small im-wait">يبدأ هذا الجدول يوم ${wday(w.from)}.</p>` : w0.next && w0.next.from > today ? `<p class="muted small im-wait">نُشر جدول الأسبوع القادم، ويظهر هنا من يوم ${wday(w0.next.from)}.</p>` : ''}
    <p class="muted small im-src">المواعيد بتوقيت ${MOSQUE[m].city.split(' ')[0]} · تابع أئمتك المفضلين في تطبيق «بدر التلاوات» ليصلك تنبيه قبل صلاتهم.</p>`;
}
function stopLive() { S.liveSound = false; const f = $('#liveFrame'); if (f && f.src && f.src !== 'about:blank') { f.src = 'about:blank'; f.dataset.src = ''; } }
function bindLive() {
  $('#liveSound').onclick = () => {
    S.liveSound = !S.liveSound;
    if (S.liveSound) { if (!audio().paused) audio().pause(); stopAyah(); ytCmd('unMute'); ytCmd('setVolume', [100]); ytCmd('playVideo'); }
    else ytCmd('mute');
    $('#liveSound span').textContent = S.liveSound ? 'كتم الصوت' : 'تشغيل الصوت';
  };
  $('#liveReload').onclick = () => { const f = $('#liveFrame'); f.dataset.src = ''; renderLive(); };
  $('#liveFull').onclick = () => { const b = $('#liveBox'); (b.requestFullscreen || b.webkitRequestFullscreen || (() => {})).call(b); };
}

/* ------------------------------------------------------------------ mushaf
   The Uthmani text laid out on the 604 pages of the Madani mushaf (same page numbers), each page fitted to its frame.
   Text: Tanzil (tanzil.net). Loaded in small chunks of 20 pages, so it opens at once and works offline once read. */
function mfOffset() { const o = Number(site().mushafOffset); return Number.isFinite(o) ? o : 0; }
const MQ = { idx: null, chunks: {}, page: 0, size: 1, step: 1, rv: '', g: 0, src: null, ready: false, target: 0, busy: 0 };
const MQ_LAST = 'bzMqLast', MQ_MARKS = 'bzMqMarks', MQ_SIZE = 'bzMqSize', MQ_REC = 'bzMqRec';
const AYAH_BEFORE = (() => { const a = [0]; AYAH_COUNT.forEach((n, i) => a.push(a[i] + n)); return a; })();
const mqGid = (s, a) => AYAH_BEFORE[s - 1] + a;
function mqSA(g) { let s = 1; while (s < 114 && AYAH_BEFORE[s] < g) s++; return [s, g - AYAH_BEFORE[s - 1]]; }
// the Quran text never changes: a fixed address keeps the copy saved on the device valid across site updates
const mqUrl = f => (CFG.theme || '/') + 'assets/quran/' + f + '?v=q1';
function mqLoad(key, f) {
  if (!MQ.chunks[key]) MQ.chunks[key] = fetch(mqUrl(f)).then(r => { if (!r.ok) throw new Error('q'); return r.json(); });
  return MQ.chunks[key].catch(e => { delete MQ.chunks[key]; throw e; });
}
const mqIndex = () => mqLoad('i', 'index.json');
const mqChunk = k => mqLoad('c' + k, 'c' + k + '.json');
function mqPageOf(ix, g) { let lo = 1, hi = 604; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ix.p[m] <= g) lo = m; else hi = m - 1; } return lo; }
function mqJuzOf(ix, g) { let j = 1; while (j < 30 && ix.j[j + 1] <= g) j++; return j; }
function mqQuarterOf(ix, g) { let q = 1; while (q < 240 && ix.r[q + 1] <= g) q++; return q; }
async function mqLines(p) { const c = await mqChunk(Math.floor((p - 1) / 20)); return c.pages[p - 1 - (c.from - 1)] || []; }
const MQ_BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ';
const MQ_MADANI = new Set([2,3,4,5,8,9,22,24,33,47,48,49,55,57,58,59,60,61,62,63,64,65,66,76,98,99,110]);
/** One printed page: its 15 lines exactly as in the Madinah mushaf (surah title and basmala take a line each). */
function mqPageHTML(p, lines, ix) {
  let firstG = 0, prevOpen = 0; // prevOpen: the ayah that ran on from the previous line
  const rows = lines.map(ln => {
    if (ln[0] === 'h') { const sn = ln[1]; return `<div class="mq-l mq-title"><span class="mq-tn">سورة ${SURAHS[sn - 1]}</span><small>${MQ_MADANI.has(sn) ? 'مدنية' : 'مكية'} · ${toArabicNum(AYAH_COUNT[sn - 1])} آية</small></div>`; }
    if (ln[0] === 'b') return `<div class="mq-l mq-bsm">${MQ_BASMALA}</div>`;
    return `<div class="mq-l">${ln.map(([g, t, end], i) => { if (!firstG) firstG = g; const sj = ix.sj.includes(g) && end; const cls = `${!end ? ' cont' : ''}${i === 0 && prevOpen === g ? ' tail' : ''}`; prevOpen = end ? 0 : g; return `<span class="mq-a${cls}" data-g="${g}">${esc(t)}${end ? `<span class="mq-n"> ۝${toArabicNum(mqSA(g)[1])}</span>` : ' '}</span>${sj ? '<i class="mq-sjl" title="موضع سجدة">۩</i>' : ''}`; }).join(' ')}</div>`;
  }).join('');
  const [fs] = mqSA(firstG || ix.p[p]);
  const q = mqQuarterOf(ix, firstG || ix.p[p]);
  return `<article class="mq-page ${p <= 2 ? 'mq-open' : ''} ${p % 2 ? 'odd' : 'even'}" data-p="${p}">
    <header class="mq-ph"><span>${SURAHS[fs - 1]}</span><span>الجزء ${toArabicNum(mqJuzOf(ix, firstG || ix.p[p]))} · الحزب ${toArabicNum(Math.ceil(q / 4))}</span></header>
    <div class="mq-body"><div class="mq-lines" style="--rows:${lines.length}">${rows}</div></div>
    <footer class="mq-pf">${toArabicNum(p)}</footer></article>`;
}
/** Fit the pages again a moment later and whenever their box changes size (the phone turns, the app's bars settle, the
 *  mushaf font arrives late on iPhone): a page measured too early could keep lines that wrap onto each other. */
let mqRO = null;
function mqRefitSoon() {
  const all = () => { if (S.route.name === 'mushaf') $$('#mqBook .mq-page').forEach(mqFit); };
  clearTimeout(mqRefitSoon.t); mqRefitSoon.t = setTimeout(all, 450);
  clearTimeout(mqRefitSoon.t2); mqRefitSoon.t2 = setTimeout(all, 1600);
  if (!mqRefitSoon.fonts && document.fonts && document.fonts.addEventListener) { mqRefitSoon.fonts = true; document.fonts.addEventListener('loadingdone', () => setTimeout(all, 50)); }
  if ('ResizeObserver' in window) {
    if (!mqRO) mqRO = new ResizeObserver(es => { for (const e of es) { const pg = e.target.closest('.mq-page'), w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height); if (pg && w && (pg._w !== w || pg._h !== h)) { const first = pg._w == null; pg._w = w; pg._h = h; if (!first) mqFit(pg); } } });
    mqRO.disconnect(); $$('#mqBook .mq-body').forEach(b => mqRO.observe(b));
  }
}
/** One font size for the page: the widest line fills the width, every line is then justified edge to edge like the print. */
function mqFit(page) {
  const body = page.querySelector('.mq-body'), box = page.querySelector('.mq-lines'); if (!body || !box) return;
  const W = body.clientWidth, H = body.clientHeight; if (!W || !H) return;
  box.classList.add('measure'); box.style.fontSize = '100px';
  const ls = $$('.mq-l:not(.mq-title):not(.mq-bsm)', box), ws = ls.map(l => l.scrollWidth);
  const max = Math.max(1, ...ws);
  ls.forEach((l, i) => l.classList.toggle('short', ws[i] < max * .55));
  box.classList.remove('measure');
  const rows = Number(box.style.getPropertyValue('--rows')) || 15;
  const byW = 100 * (W - 2) / max, byH = (page.classList.contains('mq-open') ? H / 9 : H / 15) / 1.9;
  const flow = MQ.size > 1.01;
  // enlarged: the ayat flow and wrap (not the printed lines), so nothing overlaps or is cut; the page scrolls
  box.classList.toggle('flow', flow); body.classList.toggle('scroll', flow);
  let px = Math.min(byW, byH) * MQ.size;
  box.style.fontSize = px.toFixed(2) + 'px';
  if (!flow) {
    // the printed layout: if a line still does not fit (a late font, a narrow screen), step down until every line is whole
    for (let i = 0; i < 14; i++) {
      const bad = ls.some(l => l.scrollWidth > l.clientWidth + 1 || l.getClientRects().length > 1 || l.offsetHeight > px * 2.1);
      if (!bad) break;
      px *= .95; box.style.fontSize = px.toFixed(2) + 'px';
    }
  }
}
async function renderMushaf() {
  renderWirdStrip();
  if (!MQ.ready) {
    MQ.ready = true;
    // carry over the old PDF reader's last page and bookmarks (PDF page − pages before al-Fatiha)
    if (store.get(MQ_LAST, null) == null && store.get(K.mpage, null) != null) store.set(MQ_LAST, { p: Math.min(604, Math.max(1, Number(store.get(K.mpage, 1)) - mfOffset())) });
    if (store.get(MQ_MARKS, null) == null && Array.isArray(store.get(K.marks, null))) store.set(MQ_MARKS, store.get(K.marks, []).map(x => x - mfOffset()).filter(x => x >= 1 && x <= 604));
    MQ.size = Number(store.get(MQ_SIZE, 1)) || 1;
    const sel = $('#mqReciter'), src = $('#ayahReciter');
    if (src && src.options.length) sel.innerHTML = src.innerHTML;
    MQ.rv = store.get(MQ_REC, '') || (src && src.value) || 'yasser';
    sel.value = MQ.rv; if (sel.value !== MQ.rv) { MQ.rv = sel.options[0] ? sel.options[0].value : 'yasser'; sel.value = MQ.rv; }
    sel.onchange = () => { MQ.rv = sel.value; store.set(MQ_REC, MQ.rv); if (MQ.g && !$('#mqAudio').paused) mqPlay(MQ.g); };
    // always in sight next to «الفهرس», so the reciter can be chosen before an ayah or the page is played
    reciterPicker(sel, { cls: 'rpick-mini', label: 'بصوت', title: 'القارئ في المصحف', mount: ui => $('#mqIndexBtn').after(ui) });
    $('#mqNext').onclick = () => mqGo(MQ.page + MQ.step, 1);
    $('#mqPrev').onclick = () => mqGo(MQ.page - MQ.step, -1);
    $('#mqIndexBtn').onclick = mqIndexSheet;
    $('#mqTafsir').onclick = () => pageTafsirSheet(MQ.page);
    $('#mqWird') && ($('#mqWird').onclick = () => wirdSheet());
    // two pages open: the button is lit when either has a mark, so tapping it removes the marks of both
    $('#mqMark').onclick = () => { const m = store.get(MQ_MARKS, []), vis = MQ.pages || [MQ.page]; if (m.some(x => vis.includes(x))) { store.set(MQ_MARKS, m.filter(x => !vis.includes(x))); toast('أُزيلت العلامة'); } else { store.set(MQ_MARKS, [...m, MQ.page].sort((a, b) => a - b)); toast('حُفظت علامة على هذه الصفحة'); } mqMarks(); };
    $('#mqBigger').onclick = () => { MQ.size = Math.min(2.6, +(MQ.size + .2).toFixed(2)); store.set(MQ_SIZE, MQ.size); $$('#mqBook .mq-page').forEach(mqFit); };
    $('#mqSmaller').onclick = () => { MQ.size = Math.max(1, +(MQ.size - .2).toFixed(2)); store.set(MQ_SIZE, MQ.size); $$('#mqBook .mq-page').forEach(mqFit); };
    $('#mqFull').onclick = () => { const st = $('#mq'); if (document.fullscreenElement) document.exitFullscreen(); else (st.requestFullscreen || st.webkitRequestFullscreen || (() => toast('ملء الشاشة غير متاح هنا'))).call(st); };
    document.addEventListener('fullscreenchange', () => { if (S.route.name === 'mushaf') setTimeout(() => mqGo(MQ.page, 0, true), 150); });
    window.addEventListener('resize', debounce(() => { if (S.route.name === 'mushaf') mqGo(MQ.page, 0, true); }, 200));
    $('#mqListen').onclick = () => { const au = $('#mqAudio'); if (MQ.g && au.src && au.paused && !au.ended) { mqPause(); au.play(); } else if (!au.paused) au.pause(); else mqPlay(MQ.g && mqVisible(MQ.g) ? MQ.g : null); };
    $('#mqStop').onclick = mqStop;
    const au = $('#mqAudio');
    au.onplay = () => { $('#mqListen').classList.add('playing'); $('#mqPlayer').hidden = false; document.body.classList.add('mq-playing'); };
    au.onpause = () => { $('#mqListen').classList.remove('playing'); };
    au.onended = () => mqNextAyah();
    au.ontimeupdate = () => { if (MQ.src && MQ.src.end && au.currentTime >= MQ.src.end) mqNextAyah(); };
    au.onerror = () => { if (MQ.g) { toast('تعذّر تشغيل هذه الآية — جرّب قارئًا آخر'); mqStop(); } };
    const book = $('#mqBook'); let x0 = null, y0 = null;
    book.addEventListener('touchstart', e => { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    book.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) mqGo(MQ.page + (dx > 0 ? MQ.step : -MQ.step), dx > 0 ? 1 : -1); });
    book.onclick = e => { const a = e.target.closest('.mq-a'); if (a) mqAyahMenu(Number(a.dataset.g), a); };
  }
  { const sel = $('#mqReciter'), src = $('#ayahReciter'); if (!sel.options.length && src && src.options.length) { sel.innerHTML = src.innerHTML; sel.value = MQ.rv; } }
  const want = MQ.target || (store.get(MQ_LAST, null) || {}).p || 1; MQ.target = 0;
  await mqGo(want, 0, true);
  mqMarks();
  mqFollowTick();
}
function mqVisible(g) { return !!$(`#mqBook .mq-a[data-g="${g}"]`); }
/** Show page p (and its facing page on wide screens). dir: 1 next, −1 previous, 0 jump. */
async function mqGo(p, dir = 0, force = false) {
  const wide = $('#mqStage').clientWidth >= 860;
  MQ.step = wide ? 2 : 1;
  p = Math.min(604, Math.max(1, Math.round(p) || 1));
  if (wide && p % 2 === 0) p -= 1;                     // spreads: odd page on the right, as in the printed mushaf
  if (p === MQ.page && !force && $('#mqBook').childElementCount) return;
  const ticket = ++MQ.busy;
  const pages = wide ? [p, p + 1].filter(x => x <= 604) : [p];
  let html;
  try {
    const ix = await mqIndex();
    if (document.fonts && document.fonts.load) {
      const fl = document.fonts.load('30px "KFGQPC HAFS"', 'بِسۡمِ ٱللَّهِ');
      await Promise.race([fl, new Promise(r => setTimeout(r, 1500))]);
      // the mushaf font came late: fit the pages again with it (measured with another font, words could be cut)
      fl.then(() => { if (S.route.name === 'mushaf') $$('#mqBook .mq-page').forEach(mqFit); }).catch(() => {});
    }
    const lists = await Promise.all(pages.map(mqLines));
    if (ticket !== MQ.busy) return;
    html = pages.map((x, i) => mqPageHTML(x, lists[i], ix)).join('');
  } catch { if (ticket === MQ.busy) $('#mqBook').innerHTML = '<div class="empty">تعذّر تحميل المصحف — تحقق من الاتصال وحاول مرة أخرى.</div>'; return; }
  const book = $('#mqBook');
  book.classList.remove('turn-next', 'turn-prev'); void book.offsetWidth;
  book.classList.toggle('spread', pages.length > 1);
  book.innerHTML = html;
  $$('.mq-page', book).forEach(mqFit);
  mqRefitSoon();
  if (dir) book.classList.add(dir > 0 ? 'turn-next' : 'turn-prev');
  MQ.page = p;
  if (MQ.g) $$(`.mq-a[data-g="${MQ.g}"]`, book).forEach(x => x.classList.add('on')); // every part of the ayah, on every line
  mqFollowMark(false);
  const ix = await mqIndex(), first = ix.p[p], [s] = mqSA(first);
  renderWirdStrip(p);
  $('#mqWhere').innerHTML = `<b>سورة ${SURAHS[s - 1]}</b><span>الجزء ${toArabicNum(mqJuzOf(ix, first))} · صفحة ${toArabicNum(p)}${pages.length > 1 ? '–' + toArabicNum(p + 1) : ''} من ٦٠٤</span>`;
  MQ.pages = pages;
  $('#mqMark').classList.toggle('on', store.get(MQ_MARKS, []).some(x => pages.includes(x)));
  store.set(MQ_LAST, { p, s, at: Date.now() });
  const k = Math.floor((p - 1) / 20); [k - 1, k + 1].filter(x => x >= 0 && x <= 30).forEach(x => mqChunk(x).catch(() => {}));
}
/* ---- the mushaf follows the recitation that is playing: the ayah being read is marked, and the pages turn by themselves */
const FT = {};
async function followTimes(t) {
  if (!t) return null;
  if (!(t.id in FT)) FT[t.id] = (async () => {
    try {
      if (t.quran) {
        // any whole-Quran reciter whose ayat the site times (Sheikh Badr, and the MP3 ones added in the dashboard)
        if (!t.surahNumber || !((S.data && S.data.surahReciters) || []).some(r => r.id === t.qid)) return null;
        const j = await api('ayah_times', { r: 'sr:' + t.qid, s: t.surahNumber });
        return j && j.ok && j.ayahs ? { s: t.surahNumber, ayahs: j.ayahs.map((a, i) => [i + 1, a[0], a[1]]) } : null;
      }
      const j = await trackTimes(t.id);
      if (!(j && j.surah && j.ayahs && j.ayahs.length)) return null;
      // a recording with more than one surah (a prayer going on to the next surah, a whole juz): one timeline, in time order
      // [surah, ayah, start, end, first word]: the first word is where the voice really starts the ayah
      const tl = [j, ...(Array.isArray(j.extra) ? j.extra : []), ...(Array.isArray(j.fatiha) ? j.fatiha.map(f => ({ ...f, surah: 1 })) : [])].flatMap(p => (p.ayahs || []).map(([n, a, b], i) => { const w = p.words && p.words[i] && p.words[i][0]; return [p.surah, n, a, b, w ? Number(w[1]) || 0 : 0]; })).sort((x, y) => x[2] - y[2]);
      return { s: j.surah, ayahs: j.ayahs, tl };
    } catch { return null; }
  })();
  const r = await FT[t.id]; if (!r) delete FT[t.id]; return r;
}
const MF = { g: 0, tm: null, id: '' };
/** The ayah heard now in the main player (0 when unknown). */
function followAyah() {
  const a = audio(), tm = MF.tm; if (!tm || !S.current || MF.id !== S.current.id || !a || !a.src) return 0;
  const ms = a.currentTime * 1000;
  const tl = tm.tl || tm.ayahs.map(([n, st, en]) => [tm.s, n, st, en]);
  if (!tl.length) return 0;
  // past the end of the last timed ayah (the imam went on to a surah that was not timed): nothing is marked, instead of holding the last ayah
  const L = tl[tl.length - 1]; if (L[3] && ms > L[3] + 2000) return 0;
  let hit = null;
  // an ayah is marked when its voice starts — not at the start of the pause before it (where an analysis sometimes puts it),
  // and not while the previous ayah is still being recited: no jumping one ayah ahead and waiting there
  for (let i = 0; i < tl.length; i++) {
    const x = tl[i], prev = tl[i - 1];
    const go = Math.max(x[2], x[4] ? x[4] - 250 : 0, prev && prev[0] === x[0] && prev[3] ? prev[3] - 250 : 0);
    if (go <= ms + 150) hit = x; else if (x[2] > ms + 150) break;
  }
  // between two surahs (al-Fatiha of the next rak'ah, the takbir, ruku'): nothing marked until the next ayah starts
  if (hit && hit[3] && ms > hit[3] + 4000 && tl.indexOf(hit) < tl.length - 1 && tl[tl.indexOf(hit) + 1][0] !== hit[0]) return 0;
  if (!hit) hit = tl[0];   // before the first ayah (the isti'adha, a pause): where the recitation starts
  return mqGid(hit[0], hit[1]);
}
async function mqFollowOpen(t) {
  const playing = S.current && S.current.id === t.id && !audio().paused;
  if (playing) { MF.tm = await followTimes(t); MF.id = t.id; const g = followAyah(); if (g) { const ix = await mqIndex(); mqOpen(mqPageOf(ix, g)); toast('المصحف يتابع التلاوة الآن'); return; } }
  mqOpen(SURAH_PAGE[(t.surahNumber || 1) - 1]);
}
function mqFollowMark(turn = true) {
  if (S.route.name !== 'mushaf' || MQ.g) return;                       // the mushaf's own ayah player comes first
  const g = followAyah();
  $$('#mqBook .mq-a.flw').forEach(x => { if (Number(x.dataset.g) !== g) x.classList.remove('flw'); });
  // an ayah tapped earlier (its menu is closed now) no longer looks marked: only the ayah being read is
  if ($('#sheet').hidden) $$('#mqBook .mq-a.sel, #mqBook .mq-a.on').forEach(x => x.classList.remove('sel', 'on'));
  if (!g) return;
  const els = $$(`#mqBook .mq-a[data-g="${g}"]`);
  if (els.length) {
    els.forEach(x => x.classList.add('flw'));
    MF.g = g;
    // the ayah being read stays in sight: when it changes (or the page just turned to it) and it is off the screen —
    // below the fold of a long page, or inside an enlarged page that scrolls — the page scrolls to it by itself
    if (g !== MF.sg) {
      const r = els[0].getBoundingClientRect(), body = els[0].closest('.mq-body'), br = body && body.classList.contains('scroll') ? body.getBoundingClientRect() : null;
      const bar = ($('#player') && !$('#player').hidden ? $('#player').offsetHeight : 0) + 70;
      const off = r.top < 70 || r.bottom > innerHeight - bar || (br && (r.top < br.top || r.bottom > br.bottom));
      if (off && r.height) { els[0].scrollIntoView({ block: 'center', behavior: MF.sg ? 'smooth' : 'auto' }); }
      if (r.height) MF.sg = g;
    }
  } else if (turn && g !== MF.g && !MQ.busyTurn) {
    MF.g = g; MQ.busyTurn = true;
    mqIndex().then(ix => mqGo(mqPageOf(ix, g), 1, true)).catch(() => {}).finally(() => { MQ.busyTurn = false; if (!mqVisible(g) && (MF.retry = MF.retryG === g ? (MF.retry || 0) + 1 : 1, MF.retryG = g, MF.retry) < 3) MF.g = 0; });
  }
}
/** the mushaf's voice of a recitation's sheikh: his analysed recitations («tk:»), his whole surahs («sr:»), or a voice of the same name */
function mqVoice(t) {
  const sel = $('#mqReciter'); if (!sel || !t) return '';
  const vals = [...sel.options].map(o => o.value).filter(Boolean), want = [];
  if (t.quran && t.qid) want.push('sr:' + t.qid, String(t.qid));
  if (t.reciterId) want.push('tk:' + t.reciterId, 'sr:' + t.reciterId, String(t.reciterId));
  const hit = want.find(w => vals.includes(w)); if (hit) return hit;
  const key = x => String(x || '').replace(/^(الشيخ|فضيلة الشيخ)\s+/, '').trim(), n = (reciterById(t.reciterId) || {}).name;
  if (!key(n)) return '';
  const o = [...sel.options].find(o => o.value && (key(o.textContent) === key(n) || key(o.textContent) === key(withSheikh(n))));
  return o ? o.value : '';
}
function mqFollowTick() {
  if (S.route.name !== 'mushaf' || !S.current) return;
  if (MF.id !== S.current.id) {
    // a new recitation (the next one in the list, or one chosen now): the mushaf moves to it right away
    MF.id = S.current.id; MF.tm = null; MF.g = 0; MF.sg = 0; const t = S.current;
    // «بصوت» shows the sheikh of the recitation playing below (his voice for the ayahs tapped, too), when he has one here
    if (!MQ.g) { const v = mqVoice(t), sel = $('#mqReciter'); if (v && v !== MQ.rv && sel) { MQ.rv = v; sel.value = v; store.set(MQ_REC, v); sel._pick && sel._pick.refresh(); } }
    followTimes(t).then(tm => {
      if (!S.current || MF.id !== t.id || S.route.name !== 'mushaf' || MQ.g) return;
      MF.tm = tm;
      if (tm) { mqFollowMark(); return; }
      // no ayah timings for this one: at least open its surah
      const sn = Number(t.surahNumber) || 0;
      if (sn >= 1 && sn <= 114 && !MQ.busyTurn && !audio().paused) mqIndex().then(ix => { const [cur] = mqSA(ix.p[MQ.page]); if (cur !== sn) mqGo(SURAH_PAGE[sn - 1], SURAH_PAGE[sn - 1] > MQ.page ? 1 : -1, true); }).catch(() => {});
    });
    return;
  }
  mqFollowMark();
}
function mqOpen(page) { if (S.route.name === 'mushaf' && MQ.ready) { mqGo(page, 0, true); return; } MQ.target = page; go('mushaf'); }
function mqMarks() {
  const m = store.get(MQ_MARKS, []);
  $('#mqMark') && $('#mqMark').classList.toggle('on', m.some(x => (MQ.pages || [MQ.page]).includes(x)));
  $('#mqMarks').innerHTML = m.length ? `<span class="hint">علاماتك:</span>${m.map(p => `<button class="chip" data-p="${p}">${icon('bookmark')}صفحة ${toArabicNum(p)} · ${SURAHS[Math.max(0, SURAH_PAGE.findLastIndex(x => x <= p))]}</button>`).join('')}` : '';
  $('#mqMarks').onclick = e => { const b = e.target.closest('[data-p]'); if (b) mqGo(Number(b.dataset.p), 0, true); };
}
function mqIndexSheet() {
  const num = toArabicNum;
  openSheet('فهرس المصحف', `<div class="seg" id="mqiTabs"><button data-t="s" aria-selected="true">السور</button><button data-t="j">الأجزاء</button></div>
    <div class="mqi-tools"><label class="search-field">${icon('search')}<input type="search" id="mqiQ" placeholder="اسم السورة أو رقمها" aria-label="بحث في السور"></label>
    <label class="mqi-page">صفحة <input type="number" id="mqiP" min="1" max="604" inputmode="numeric" placeholder="١–٦٠٤"></label></div>
    <button class="mqi-off${store.get('bzMqOffline', '') ? ' done' : ''}" id="mqiOff">${icon('download')}<span>${store.get('bzMqOffline', '') ? 'المصحف محفوظ على جهازك — يعمل بدون إنترنت' : 'احفظ المصحف كاملًا للقراءة بدون إنترنت (حوالي ٢ ميجا)'}</span></button>
    <ol class="mqi-list" id="mqiS">${SURAHS.map((n, i) => `<li><button data-p="${SURAH_PAGE[i]}" data-q="${i + 1} ${n}"><span class="rdx-medal"><i>${num(i + 1)}</i></span><b>${n}</b><small>${num(AYAH_COUNT[i])} آية · ص ${num(SURAH_PAGE[i])}</small></button></li>`).join('')}</ol>
    <ol class="mqi-list" id="mqiJ" hidden>${JUZ_PAGE.map((p, i) => `<li><button data-p="${p}"><span class="rdx-medal"><i>${num(i + 1)}</i></span><b>الجزء ${num(i + 1)}</b><small>ص ${num(p)}</small></button></li>`).join('')}</ol>`);
  $('#sheetBody').onclick = e => {
    const t = e.target.closest('[data-t]'); if (t) { $$('#mqiTabs [data-t]').forEach(b => b.setAttribute('aria-selected', String(b === t))); $('#mqiS').hidden = t.dataset.t !== 's'; $('#mqiJ').hidden = t.dataset.t !== 'j'; return; }
    const b = e.target.closest('[data-p]'); if (b) { closeLayer($('#sheet')); mqGo(Number(b.dataset.p), 0, true); }
  };
  $('#mqiOff').onclick = mqSaveOffline;
  $('#mqiQ').oninput = () => { const v = $('#mqiQ').value.trim(); $$('#mqiS li').forEach(li => { li.hidden = !!v && !li.firstElementChild.dataset.q.includes(v); }); };
  $('#mqiP').onchange = () => { const v = Number($('#mqiP').value); if (v >= 1 && v <= 604) { closeLayer($('#sheet')); mqGo(v, 0, true); } };
}
/** Puts all 604 pages and the font in the same cache the service worker reads, so the mushaf opens without internet. */
async function mqSaveOffline() {
  const b = $('#mqiOff'); if (!b || b.disabled) return;
  if (!('caches' in window)) { toast('المتصفح لا يدعم الحفظ بدون إنترنت'); return; }
  b.disabled = true; const label = b.querySelector('span');
  try {
    const c = await caches.open('bz-quran-1');
    const urls = [mqUrl('index.json'), ...Array.from({ length: 31 }, (_, k) => mqUrl('c' + k + '.json')), (CFG.theme || '/') + 'assets/fonts/UthmanicHafs-v-3.0.ttf?v=q1'];
    let n = 0;
    for (const u of urls) { const r = await fetch(u, { cache: 'reload' }); if (!r.ok) throw new Error('x'); await c.put(u, r); n++; label.textContent = `جارٍ الحفظ… ${toArabicNum(Math.round(100 * n / urls.length))}٪`; }
    store.set('bzMqOffline', 'q1');
    b.classList.add('done'); label.textContent = 'المصحف محفوظ على جهازك — يعمل بدون إنترنت'; toast('حُفظ المصحف كاملًا');
  } catch { label.textContent = 'تعذّر الحفظ — تحقق من الاتصال وحاول مرة أخرى'; }
  b.disabled = false;
}
/** The recitation playing now has ayah [g]: where it starts in it (seconds), else null. An ayah heard twice (al-Fatiha in each
 *  rak'ah): the next time it comes, else the first. */
function mqTrackStart(g) {
  const a = audio(), tm = MF.tm;
  if (!tm || !S.current || MF.id !== S.current.id || !a || !a.src || a.paused || MQ.g) return null;
  const [s, n] = mqSA(g), tl = tm.tl || tm.ayahs.map(([k, st, en]) => [tm.s, k, st, en]);
  const hits = tl.filter(x => x[0] === s && x[1] === n); if (!hits.length) return null;
  const now = a.currentTime * 1000, h = hits.find(x => x[2] >= now - 1000) || hits[0];
  return Math.max(0, (h[2] - 80) / 1000);
}
function mqAyahMenu(g, el) {
  $$('#mqBook .mq-a.sel').forEach(x => x.classList.remove('sel')); $$(`#mqBook .mq-a[data-g="${g}"]`).forEach(x => x.classList.add('sel'));
  const seek = mqTrackStart(g);   // a recitation is playing and has this ayah: «from here» carries on in the same voice
  const [s, a] = mqSA(g), text = $$(`#mqBook .mq-a[data-g="${g}"]`).map(x => [...x.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('')).join(' ').replace(/\s+/g, ' ').trim();
  const pg = Number(el.closest('.mq-page').dataset.p);
  store.set(MQ_LAST, { p: MQ.page, s, g, at: Date.now() });
  openSheet(`سورة ${SURAHS[s - 1]} — الآية ${toArabicNum(a)}`, `<p class="tafsir-ayah">﴿${esc(text)}﴾</p>
    <div class="mq-acts">${seek != null ? `<button class="btn gold" data-x="track">${icon('play')}<span>أكمل التلاوة من هنا</span></button><button class="btn ghost" data-x="play">${icon('play')}<span>استمع لهذه الآية بصوت قارئ المصحف</span></button>` : `<button class="btn gold" data-x="play">${icon('play')}<span>استمع من هنا</span></button>`}<button class="btn ghost" data-x="tafsir">${icon('scroll')}<span>التفسير</span></button>
    <button class="btn ghost" data-x="copy">${icon('copy')}<span>نسخ</span></button><button class="btn ghost" data-x="mark">${icon('bookmark')}<span>علامة على الصفحة</span></button>
    ${navigator.share ? `<button class="btn ghost" data-x="share">${icon('share')}<span>مشاركة</span></button>` : ''}</div>`);
  $('#sheetBody').onclick = e => {
    const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x;
    const cite = `﴿${text}﴾ [${SURAHS[s - 1]}: ${a}]`;
    if (x === 'track') { closeLayer($('#sheet')); const au = audio(); if (au) { au.currentTime = seek; MF.g = 0; if (au.paused) au.play().catch(() => {}); setTimeout(() => mqFollowMark(), 250); } }
    else if (x === 'play') { closeLayer($('#sheet')); mqPlay(g); }
    else if (x === 'tafsir') tafsirSheet(s, a, text);
    else if (x === 'copy') copy(cite, 'نُسخت الآية');
    else if (x === 'share') navigator.share({ text: cite }).catch(() => {});
    else if (x === 'mark') { const m = store.get(MQ_MARKS, []); if (!m.includes(pg)) store.set(MQ_MARKS, [...m, pg].sort((p1, p2) => p1 - p2)); mqMarks(); $('#mqMark').classList.add('on'); toast('حُفظت علامة على هذه الصفحة'); closeLayer($('#sheet')); }
  };
}
function mqPause() { if (window.BZApp && audio() && !audio().paused) audio().pause(); stopAyah(); readStop(); }
async function mqPlay(g) {
  const ix = await mqIndex();
  if (!g) g = ix.p[MQ.page];
  MQ.g = g; mqPause();
  const [s, a] = mqSA(g);
  let src = await ayahSource(MQ.rv, s, a); if (!src) src = await ayahSource('yasser', s, a);
  if (MQ.g !== g || !src) return;
  MQ.src = src;
  const pg = mqPageOf(ix, g); if (!mqVisible(g)) await mqGo(pg, pg > MQ.page ? 1 : -1, true);
  $$('#mqBook .mq-a.on').forEach(x => x.classList.remove('on'));
  // the whole ayah: an ayah that runs over two or three printed lines has a part on each
  const els = $$(`#mqBook .mq-a[data-g="${g}"]`), el = els[0]; els.forEach(x => x.classList.add('on'));
  if (el) { const body = el.closest('.mq-body'); if (body && body.classList.contains('scroll')) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  $('#mqPlT').textContent = `${SURAHS[s - 1]} · ${toArabicNum(a)}`;
  const au = $('#mqAudio'); au.src = src.url;
  if (src.start) au.addEventListener('loadedmetadata', () => { au.currentTime = src.start; }, { once: true });
  // iPhone: if the browser wants a fresh tap, the ayah is ready — one more tap on ▶ plays it
  au.play().catch(e => { if (e && e.name === 'NotAllowedError') { $('#mqPlayer').hidden = false; toast('اضغط ▶ للاستماع'); } });
  store.set(MQ_LAST, { p: pg, s, g, at: Date.now() });
}
function mqNextAyah() { const g = MQ.g; if (!g) return; if (g >= 6236) { mqStop(); return; } mqPlay(g + 1); }
function mqStop() { const au = $('#mqAudio'); au.pause(); au.removeAttribute('src'); MQ.g = 0; MQ.src = null; $('#mqPlayer').hidden = true; document.body.classList.remove('mq-playing'); $$('#mqBook .mq-a.on').forEach(x => x.classList.remove('on')); }

/* ------------------------------------------------------------------ adhkar */
function adhkar() { return window.QURAN_ADHKAR || { morning: [], evening: [], sleep: [] }; }
function todayKey() { const n = new Date(); return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`; }
function dhikrState() { const s = store.get(K.dhikr, {}); if (s.day !== todayKey()) return { day: todayKey(), left: {} }; return s; }
function renderAdhkar() {
  if (!S.dhikrKind) { const h = new Date().getHours(); S.dhikrKind = h >= 3 && h < 13 ? 'morning' : h >= 13 && h < 21 ? 'evening' : 'sleep'; }
  $$('#dhikrTabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.kind === S.dhikrKind)));
  const arr = adhkar()[S.dhikrKind] || []; if (!arr.length) return;
  S.dhikrIndex = (S.dhikrIndex + arr.length) % arr.length;
  const item = arr[S.dhikrIndex], st = dhikrState(), key = `${S.dhikrKind}:${S.dhikrIndex}`;
  const left = st.left[key] ?? Number(item.count || 1);
  // Quran passages written in the Madani (Uthmani) script use marks many fonts lack (ۡ ۥ ۢ …): show those in the
  // King Fahd Complex font that ships with the site, with the mushaf's own ayah-end marks.
  const dt = String(item.text || '').trim(), uth = /[\u06D6-\u06ED]/.test(dt) && /\(\d+\)/.test(dt) && !/[،؛]/.test(dt);
  const num = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  $('#dhikrText').classList.toggle('uthmani', uth);
  $('#dhikrText').textContent = dt.replace(/\s*\((\d+)\)/g, (m, n) => uth ? ` \u06DD${num(n)}` : ` ﴿${num(n)}﴾`);
  $('#dhikrLeft').textContent = left;
  $('#dhikrCount').classList.toggle('done', left === 0);
  $('#dhikrCount small').textContent = left === 0 ? 'اكتمل' : 'اضغط للعدّ';
  const done = arr.filter((x, i) => (st.left[`${S.dhikrKind}:${i}`] ?? 1) === 0).length;
  $('#dhikrPos').textContent = `${S.dhikrIndex + 1} من ${arr.length} — أنجزت ${done}`;
  // one segment for each dhikr: done in gold, the open one half gold
  $('#dhikrSegs').innerHTML = arr.map((x, i) => `<i class="${(st.left[`${S.dhikrKind}:${i}`] ?? 1) === 0 ? 'done' : i === S.dhikrIndex ? 'cur' : ''}"></i>`).join('');
  // where it is narrated and how many times
  const c = Number(item.count || 1), times = c === 1 ? 'مرة واحدة' : c === 2 ? 'مرتان' : c <= 10 ? `${num(c)} مرات` : `${num(c)} مرة`;
  $('#dhikrNote').textContent = [item.src || '', times].filter(Boolean).join(' · ');
  // «فضله»: the dhikr's virtue opens under it
  const fb = $('#dhikrFadlBtn'), fx = $('#dhikrFadl');
  fb.hidden = !item.fadl; fx.textContent = item.fadl || '';
  const open = !!item.fadl && S.fadlOpen === key; fx.hidden = !open; fb.setAttribute('aria-expanded', String(open));
}
function bindAdhkar() {
  $('#dhikrTabs').onclick = e => { const b = e.target.closest('[data-kind]'); if (!b) return; S.dhikrKind = b.dataset.kind; S.dhikrIndex = 0; renderAdhkar(); };
  $('#dhikrCount').onclick = () => {
    const arr = adhkar()[S.dhikrKind] || [], item = arr[S.dhikrIndex]; if (!item) return;
    const st = dhikrState(), key = `${S.dhikrKind}:${S.dhikrIndex}`;
    let left = st.left[key] ?? Number(item.count || 1);
    if (left === 0) { S.dhikrIndex++; renderAdhkar(); return; }
    left = Math.max(0, left - 1); st.left[key] = left; store.set(K.dhikr, st);
    if (navigator.vibrate) navigator.vibrate(left === 0 ? [30, 40, 30] : 12);
    renderAdhkar();
    if (left === 0 && S.dhikrIndex < arr.length - 1) setTimeout(() => { S.dhikrIndex++; renderAdhkar(); }, 450);
  };
  $('#dhikrFadlBtn').onclick = () => { const k = `${S.dhikrKind}:${S.dhikrIndex}`; S.fadlOpen = S.fadlOpen === k ? null : k; renderAdhkar(); };
  // the dhikr itself counts too
  $('#dhikrText').onclick = () => $('#dhikrCount').click();
  $('#dhikrPrev').onclick = () => { S.dhikrIndex--; renderAdhkar(); };
  $('#dhikrNext').onclick = () => { S.dhikrIndex++; renderAdhkar(); };
  $('#dhikrReset').onclick = () => { const st = dhikrState(); delete st.left[`${S.dhikrKind}:${S.dhikrIndex}`]; store.set(K.dhikr, st); renderAdhkar(); };
  $('#dhikrCopy').onclick = () => copy($('#dhikrText').textContent, 'نُسخ الذكر');
}

/* ------------------------------------------------------------------ fiqh */
function renderFiqh() {
  const arr = (S.data.fiqh || []);
  $('#fiqhCount').textContent = arr.length ? `${arr.length} درسًا` : '';
  $('#fiqhGrid').innerHTML = arr.map(x => {
    const id = ytId(x.video);
    return `<article class="lesson"><button class="lesson-media" data-yt="${esc(id)}" data-url="${esc(x.video || '')}" style="background-image:url(https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg)" aria-label="تشغيل الدرس: ${esc(x.title)}"><span class="play-circle">${icon('play', 'pl')}</span></button><div class="lesson-body"><b>${esc(x.title)}</b><small>${esc(x.teacher || '')}</small></div></article>`;
  }).join('') || '<div class="empty">لا توجد دروس منشورة حاليًا.</div>';
  $('#fiqhGrid').onclick = e => {
    const b = e.target.closest('.lesson-media'); if (!b || b.querySelector('iframe')) return;
    if (!audio().paused) audio().pause();
    const id = b.dataset.yt;
    if (!id) { window.open(b.dataset.url, '_blank', 'noopener'); return; }
    b.innerHTML = `<iframe src="https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="درس"></iframe>`;
  };
}

/* ------------------------------------------------------------------ search */
function runSearch(q) {
  const box = $('#searchResults'); const n = norm(q.trim());
  if (!n) { box.innerHTML = '<p class="hint">ابحث باسم السورة أو القارئ أو عنوان الدرس.</p>'; return; }
  const hl = s => esc(s);
  const rs = reciters().filter(r => norm(r.name).includes(n)).slice(0, 5);
  const ts = tracks().filter(t => norm(`${t.title} ${t.surah} ${(reciterById(t.reciterId) || {}).name} ${(t.tags || []).join(' ')}`).includes(n)).slice(0, 12);
  const fs = (S.data.fiqh || []).filter(f => norm(f.title).includes(n)).slice(0, 5);
  const sNum = SURAHS.findIndex(s => norm(s) === n.replace(/^سوره\s*/, ''));
  let html = '';
  if (rs.length) html += '<h3>القرّاء</h3>' + rs.map(r => `<a class="s-row" href="${href('reciter/' + encodeURIComponent(r.id))}"><img src="${esc(mediaUrl(r.image) || IMG_FALLBACK)}" alt=""><span><b>${hl(r.name)}</b><small>${tracksOf(r.id).length} تلاوة</small></span></a>`).join('');
  if (ts.length) html += '<h3>التلاوات</h3>' + ts.map(t => `<button class="s-row" data-t="${esc(t.id)}"><img src="${esc(trackImg(t))}" alt=""><span><b>${hl(t.title)}</b><small>${esc((reciterById(t.reciterId) || {}).name || '')}</small></span></button>`).join('');
  if (fs.length) html += '<h3>دروس الفقه</h3>' + fs.map(f => `<a class="s-row" href="${href('fiqh')}"><img src="https://i.ytimg.com/vi/${esc(ytId(f.video))}/default.jpg" alt=""><span><b>${hl(f.title)}</b><small>${esc(f.teacher || '')}</small></span></a>`).join('');
  if (sNum >= 0 && sec('mushaf')) html += `<h3>المصحف</h3><button class="s-row" data-mushaf="${sNum}"><span><b>افتح سورة ${SURAHS[sNum]} في المصحف</b><small>صفحة ${SURAH_PAGE[sNum]}</small></span></button>`;
  box.innerHTML = html || `<p class="hint">لا نتائج لـ «${esc(q)}».</p>`;
  searchTrack(q);
}
const searchTrack = debounce(q => { if (q.trim().length >= 2) track('search', { q: q.trim() }); }, 1200);
function bindSearch() {
  const open = () => { openLayer($('#searchLayer')); $('#searchInput').value = ''; runSearch(''); setTimeout(() => $('#searchInput').focus(), 40); };
  $('#searchBtn').onclick = open;
  $('#searchInput').addEventListener('input', debounce(e => runSearch(e.target.value), 120));
  $('#searchResults').onclick = e => {
    const t = e.target.closest('[data-t]'); const m = e.target.closest('[data-mushaf]'); const a = e.target.closest('a');
    if (t) { const tr = trackById(t.dataset.t); playTrack(tr.id, { context: sortTracks(tracksOf(tr.reciterId), 'new').map(x => x.id) }); closeLayer($('#searchLayer')); }
    else if (m) { closeLayer($('#searchLayer')); mqOpen(SURAH_PAGE[m.dataset.mushaf]); }
    else if (a) closeLayer($('#searchLayer'));
  };
  $('#recSearch').addEventListener('input', debounce(e => { S.recQuery = e.target.value; renderRecitations(); searchTrack(e.target.value); }, 150));
  $('#recSort').onchange = e => { S.recSort = e.target.value; renderRecitations(); };
}

/* ------------------------------------------------------------------ notices & push */
function updateBell() {
  const n = (S.data && S.data.notices) || []; const seen = list(K.seenNotices);
  $('#bellDot').hidden = !n.some(x => !seen.includes(String(x.id)));
}
function noticesSheet() {
  const n = [...((S.data && S.data.notices) || [])].sort((a, b) => String(b.publishAt || b.createdAt || '').localeCompare(String(a.publishAt || a.createdAt || '')));
  const pushOn = S.onesignal && S.onesignal.Notifications && S.onesignal.Notifications.permission;
  openSheet('التنبيهات', (n.length ? n.map(x => `<div class="notice-item"><b>${esc(x.title)}</b>${x.body || x.text ? `<p>${esc(x.body || x.text)}</p>` : ''}${x.link ? `<a class="more" href="${esc(safeUrl(x.link))}">التفاصيل ${icon('chev-l')}</a>` : ''}</div>`).join('') : '<p class="hint">لا توجد تنبيهات جديدة.</p>') +
    (feat('notifications') && S.onesignal && !pushOn ? `<div class="actions"><button class="btn gold" id="pushOn">${icon('bell')}فعّل إشعارات التلاوات الجديدة</button></div>` : ''));
  setList(K.seenNotices, n.map(x => String(x.id))); updateBell();
  $('#pushOn') && ($('#pushOn').onclick = async () => { try { await S.onesignal.Notifications.requestPermission(); toast(S.onesignal.Notifications.permission ? 'تم تفعيل الإشعارات' : 'لم يُسمح بالإشعارات'); } catch { toast('تعذّر تفعيل الإشعارات'); } closeSheet(); });
}
async function initPush() {
  if (!feat('realPush') || !feat('notifications')) return;
  // web push is for the iPhone only (the site on its home screen); Android gets its notifications and adhan from the app
  if (!isIOS || window.BadrApp) return;
  try {
    const j = await api('push_public'); if (!j.enabled) return;
    S.pushOn = true;   // the push service is set up (its script may still be loading)
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    const s = document.createElement('script'); s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; s.defer = true; document.head.appendChild(s);
    window.OneSignalDeferred.push(async OS => { await OS.init({ appId: j.appId, serviceWorkerPath: '/OneSignalSDKWorker.js', serviceWorkerParam: { scope: '/' } }); S.onesignal = OS;
      // keep the place fresh on the server (places nobody opened for two months are dropped)
      // …and at once when this phone's subscription id changed (an old id left on the server would ring the phone twice)
      const sidNow = () => (OS.User && OS.User.PushSubscription && OS.User.PushSubscription.id) || '';
      const pushOnHere = () => store.get(ADHAN_PUSH, '0') === '1' || store.get(WIRD_PUSH, '0') === '1';
      if (pushOnHere() && (store.get('bzAdhanPushDay', '') !== apiDate() || store.get('bzAdhanPushV', 0) !== 6 || (sidNow() && sidNow() !== store.get('bzAdhanSid', '')))) setTimeout(pushSyncNow, 4000);
      try { OS.User.PushSubscription.addEventListener('change', () => { if (pushOnHere() && sidNow() && sidNow() !== store.get('bzAdhanSid', '')) pushSyncNow(); }); } catch {} });
  } catch {}
}

/* ------------------------------------------------------------------ analytics beacon */
function visitorId() { let v = store.get(K.visitor, ''); if (!v || typeof v !== 'string') { v = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random()).replace(/[^a-zA-Z0-9-]/g, ''); store.set(K.visitor, v); } return v; }
// what this visitor is listening to or watching, for «الزوار الآن»: a video recitation (playing, or open on its page) counts
// like the audio player — unless an audio recitation is playing at the same moment
function nowPlaying(a, t) {
  const v = W.id ? vEl() : null;
  const vt = v && v.getAttribute('src') && (!v.paused || S.route.name === 'watch') ? trackById(W.id) : null;
  const audioOn = t && a && a.src && !a.paused;
  if (vt && !audioOn) return { audioState: v.paused ? 'paused' : 'playing', listeningTitle: vt.title || '', listeningReciter: (reciterById(vt.reciterId) || {}).name || '' };
  return { audioState: t && a.src ? (a.paused ? 'paused' : 'playing') : 'idle', listeningTitle: t ? t.title : '', listeningReciter: t ? ((reciterById(t.reciterId) || {}).name || '') : '' };
}
function track(type, extra = {}) {
  try {
    const a = audio(); const t = S.current;
    const fd = new FormData();
    const label = extra.pageLabel || (S.route.name === 'reciter' ? `القارئ — ${(reciterById(S.route.arg) || {}).name || ''}` : ROUTE_LABEL[S.route.name]);
    const data = {
      action: 'bz', do: 'track', type, visitor: visitorId(), ts: Date.now(),
      device: /iPad|Tablet/i.test(navigator.userAgent) ? 'tablet' : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '', country: (S.loc && S.loc.country) || '', city: (S.loc && (S.loc.city || S.loc.label)) || '',
      pageLabel: label || '', referrer: document.referrer || '', visitorName: String(store.get(NAME_KEY, '') || '').trim(),
      ...nowPlaying(a, t),
      ...extra,
    };
    Object.entries(data).forEach(([k, v]) => fd.append(k, String(v ?? '')));
    if (type === 'leave' && navigator.sendBeacon) { navigator.sendBeacon(AJAX, fd); return; }
    fetch(AJAX, { method: 'POST', body: fd, credentials: 'same-origin', keepalive: true }).then(r => r.json()).then(j => {
      // the server was busy writing another visitor: send it once more, so «الزوار الآن» shows the change (a new recitation…)
      if (j && j.busy && !extra._retry && ['heartbeat', 'play', 'page', 'view'].includes(type)) setTimeout(() => track('heartbeat', { _retry: 1 }), 2500);
    }).catch(() => {});
  } catch {}
}

/* ------------------------------------------------------------------ tafsir & translation */
/** The translation of the Quran's meanings in the visitor's language (alquran.cloud editions, through the site). */
const LANG_ED = { en: ['en.sahih', 'Saheeh International'], ur: ['ur.jalandhry', 'فتح محمد جالندھری'], hi: ['hi.hindi', 'सुहेल फ़ारूक़ ख़ान'], bn: ['bn.bengali', 'মুহিউদ্দীন খান'], id: ['id.indonesian', 'Kementerian Agama RI'], tr: ['tr.diyanet', 'Diyanet İşleri'], fr: ['fr.hamidullah', 'Muhammad Hamidullah'], ms: ['ms.basmeih', 'Abdullah Muhammad Basmeih'], fa: ['fa.khorramdel', 'مصطفی خرمدل'], ru: ['ru.kuliev', 'Эльмир Кулиев'] };
const langEd = () => (window.BZL && !BZL.ar && LANG_ED[BZL.code]) || null;
const EDITIONS = (() => { const l = langEd(), base = [['ar.muyassar', 'التفسير الميسّر', 'rtl'], ['ar.jalalayn', 'الجلالين', 'rtl'], ['en.sahih', 'English', 'ltr']];
  return l && l[0] !== 'en.sahih' ? [[l[0], l[1], BZL.rtl ? 'rtl' : 'ltr'], ...base] : l ? [base[2], base[0], base[1]] : base; })();
const defaultEd = () => store.get('bzTafsirEd', langEd() ? langEd()[0] : 'ar.muyassar');
const edCache = {};
async function fetchEdition(kind, n, ed) {
  const k = `${kind}:${n}:${ed}`; if (edCache[k]) return edCache[k];
  try { const j = await api('quran_edition', { kind, n, edition: ed }); if (j && j.ok) return (edCache[k] = j.data); } catch {}
  try {
    const r = await (await fetch(`https://api.alquran.cloud/v1/${kind}/${n}/${ed}`)).json();
    if (r && r.code === 200) return (edCache[k] = { ayahs: r.data.ayahs.map(a => ({ surah: a.surah ? a.surah.number : n, surahName: a.surah ? a.surah.name : '', ayah: a.numberInSurah, text: a.text })) });
  } catch {}
  return null;
}
async function tafsirSheet(s, a, text) {
  let ed = defaultEd(); if (!EDITIONS.some(x => x[0] === ed)) ed = EDITIONS[0][0];
  openSheet(`تفسير ${SURAHS[s - 1]} — الآية ${a}`, `<p class="tafsir-ayah">﴿${esc(qpcText(text))}﴾</p><div class="seg tafsir-tabs" id="tfTabs">${EDITIONS.map(([k, l]) => `<button data-ed="${k}">${l}</button>`).join('')}</div><div class="tafsir-text" id="tfText">جارٍ التحميل…</div><div class="actions"><button class="chip" id="tfCopy">${icon('copy')}نسخ</button></div>`);
  const show = async () => {
    $$('#tfTabs [data-ed]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ed === ed)));
    const box = $('#tfText'); box.dir = EDITIONS.find(x => x[0] === ed)[2]; box.textContent = 'جارٍ التحميل…';
    const d = await fetchEdition('surah', s, ed);
    const x = d && d.ayahs.find(y => Number(y.ayah) === Number(a));
    if (!$('#tfText')) return;
    box.textContent = x ? x.text : 'تعذّر تحميل التفسير الآن. تحقق من الاتصال وحاول مرة أخرى.';
  };
  $('#tfTabs').onclick = e => { const b = e.target.closest('[data-ed]'); if (!b) return; ed = b.dataset.ed; store.set('bzTafsirEd', ed); show(); };
  $('#tfCopy').onclick = () => copy(`﴿${text}﴾ [${SURAHS[s - 1]}: ${a}]\n\n${$('#tfText').textContent}`, 'نُسخ');
  show();
}
async function pageTafsirSheet(page) {
  let ed = defaultEd(); if (!EDITIONS.some(x => x[0] === ed)) ed = EDITIONS[0][0];
  openSheet(`تفسير الصفحة ${page}`, `<div class="seg tafsir-tabs" id="tfTabs">${EDITIONS.map(([k, l]) => `<button data-ed="${k}">${l}</button>`).join('')}</div><div class="tafsir-list" id="tfList"><p class="hint">جارٍ التحميل…</p></div>`);
  const show = async () => {
    $$('#tfTabs [data-ed]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ed === ed)));
    $('#tfList').innerHTML = '<p class="hint">جارٍ التحميل…</p>';
    const [q, t] = await Promise.all([fetchEdition('page', page, 'quran-uthmani'), fetchEdition('page', page, ed)]);
    if (!$('#tfList')) return;
    if (!q || !t) { $('#tfList').innerHTML = '<p class="hint">تعذّر تحميل التفسير الآن.</p>'; return; }
    const dir = EDITIONS.find(x => x[0] === ed)[2];
    $('#tfList').innerHTML = q.ayahs.map((x, i) => `<div class="tafsir-item"><q>﴿${esc(x.text)}﴾</q><small>${esc(SURAHS[x.surah - 1] || x.surahName)} ${x.ayah}</small><p class="tafsir-text" dir="${dir}">${esc((t.ayahs[i] || {}).text || '')}</p></div>`).join('');
  };
  $('#tfTabs').onclick = e => { const b = e.target.closest('[data-ed]'); if (!b) return; ed = b.dataset.ed; store.set('bzTafsirEd', ed); show(); };
  show();
}

/* ------------------------------------------------------------------ ambient sounds (generated, no files) */
const AMB = { ctx: null, master: null, nodes: [], type: '', timers: [] };
const AMB_TYPES = [['rain', 'rain', 'مطر', 'زخات هادئة'], ['wind', 'wind', 'رياح', 'نسيم في الصحراء'], ['waves', 'wave', 'أمواج', 'بحر هادئ'], ['brown', 'noise', 'عزل الضوضاء', 'ضوضاء بنية ناعمة']];
function noiseBuffer(ctx, kind) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .11; }
      else d[i] = w * .5;
    }
  }
  return buf;
}
function ambientStop() {
  AMB.timers.forEach(clearInterval); AMB.timers = [];
  AMB.nodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch {} });
  AMB.nodes = []; AMB.type = '';
  if (AMB.ctx) { AMB.ctx.close().catch(() => {}); AMB.ctx = null; }
  $$('#plAmb,#ambBtn2').forEach(b => b.classList.remove('on'));
}
function ambientStart(type) {
  ambientStop();
  const ctx = new (window.AudioContext || window.webkitAudioContext)(); AMB.ctx = ctx; AMB.type = type;
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); AMB.master = master;
  master.gain.linearRampToValueAtTime(Number(store.get('bzAmbVol', 45)) / 100, ctx.currentTime + 2.5);
  const src = kind => { const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, kind); s.loop = true; s.start(); AMB.nodes.push(s); return s; };
  const filter = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const lfo = (rate, depth, target, offset) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); if (offset != null) target.value = offset; o.start(); AMB.nodes.push(o); };
  if (type === 'rain') {
    const hiss = src('white'), bp = filter('bandpass', 2600, .4), g = ctx.createGain(); g.gain.value = .55;
    hiss.connect(bp); bp.connect(g); g.connect(master);
    const rumble = src('brown'), lp = filter('lowpass', 500), g2 = ctx.createGain(); g2.gain.value = .5;
    rumble.connect(lp); lp.connect(g2); g2.connect(master);
    // Individual drops: tiny filtered noise bursts at random times.
    const drop = ctx.createBufferSource(); drop.buffer = noiseBuffer(ctx, 'white'); drop.loop = true; drop.start(); AMB.nodes.push(drop);
    const dhp = filter('highpass', 3500), dg = ctx.createGain(); dg.gain.value = 0; drop.connect(dhp); dhp.connect(dg); dg.connect(master);
    AMB.timers.push(setInterval(() => { if (!AMB.ctx) return; const t = ctx.currentTime; for (let k = 0; k < 3; k++) { const at = t + Math.random() * .12; dg.gain.setValueAtTime(.0001, at); dg.gain.linearRampToValueAtTime(.25 + Math.random() * .35, at + .004); dg.gain.exponentialRampToValueAtTime(.0001, at + .05 + Math.random() * .05); } }, 130));
  } else if (type === 'wind') {
    const n = src('pink'), lp = filter('lowpass', 600, 1.2), g = ctx.createGain(); g.gain.value = .8;
    n.connect(lp); lp.connect(g); g.connect(master);
    lfo(.07, 380, lp.frequency, 650); lfo(.11, .35, g.gain, .7);
  } else if (type === 'waves') {
    const n = src('pink'), lp = filter('lowpass', 900), g = ctx.createGain();
    n.connect(lp); lp.connect(g); g.connect(master);
    lfo(.085, .55, g.gain, .6); lfo(.085, 500, lp.frequency, 1000);
  } else {
    const n = src('brown'), lp = filter('lowpass', 900), g = ctx.createGain(); g.gain.value = .9;
    n.connect(lp); lp.connect(g); g.connect(master);
  }
  $$('#plAmb,#ambBtn2').forEach(b => b.classList.add('on'));
}
function ambientSheet() {
  const vol = Number(store.get('bzAmbVol', 45));
  openSheet('أصوات هادئة مع الاستماع', `<p class="hint" style="margin-bottom:12px">تعمل مع التلاوة وتساعد على التركيز وعزل الضوضاء حولك.</p><div class="amb-grid">${AMB_TYPES.map(([k, ic, l, sub]) => `<button class="amb-opt" data-amb="${k}" aria-pressed="${AMB.type === k}">${icon(ic)}<span>${l}</span><small>${sub}</small></button>`).join('')}</div>
    <label class="amb-vol">${icon('volume')}<span>مستوى الصوت</span><input type="range" id="ambVol" min="5" max="100" value="${vol}"></label>
    <div class="actions"><button class="btn ghost" id="ambStop"${AMB.type ? '' : ' hidden'}>إيقاف الأصوات</button></div>`);
  setRange($('#ambVol'), vol);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-amb]'); if (!b) return; if (AMB.type === b.dataset.amb) ambientStop(); else ambientStart(b.dataset.amb); $$('[data-amb]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.amb === AMB.type))); $('#ambStop').hidden = !AMB.type; };
  $('#ambVol').oninput = e => { const v = Number(e.target.value); store.set('bzAmbVol', v); setRange(e.target, v); if (AMB.master) AMB.master.gain.setTargetAtTime(v / 100, AMB.ctx.currentTime, .1); };
  $('#ambStop').onclick = () => { ambientStop(); closeSheet(); };
}

/* ------------------------------------------------------------------ about the sheikh */
function renderAbout() {
  const ab = site().about || {}, featured = reciterById(site().featuredReciterId) || reciters()[0] || {};
  const img = mediaUrl(ab.image) || mediaUrl(featured.image) || (CFG.banner ? CFG.banner : IMG_FALLBACK);
  $('#abImg').src = img; $('#abImg').onerror = () => { $('#abImg').src = IMG_FALLBACK; };
  $('#abTitle').textContent = ab.title || 'عن الشيخ';
  $('#abName').textContent = ab.name || featured.name || '';
  $('#abIntro').textContent = ab.intro || '';
  $('#abListen').href = href(`reciter/${encodeURIComponent(featured.id || '')}`);
  const bio = String(ab.bio || featured.bio || '').trim();
  $('#abBio').innerHTML = bio ? bio.split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('') : '<p class="empty">ستُضاف السيرة قريبًا بإذن الله.</p>';
  const ms = (ab.milestones || []).filter(m => m && (m.year || m.text));
  const n = tracksOf(featured.id).length;
  $('#abSide').innerHTML = `${ms.length ? '<h3>محطات</h3>' + ms.map(m => `<div class="milestone"><b>${esc(m.year || '')}</b><span>${esc(m.text || '')}</span></div>`).join('') : ''}<div class="milestone"><b>${n}</b><span>تلاوة منشورة على الموقع</span></div>`;
  const gal = (ab.gallery || []).filter(Boolean);
  $('#abGalleryBlock').hidden = !gal.length;
  $('#abGallery').innerHTML = gal.map((g, i) => `<button data-g="${i}" aria-label="عرض الصورة"><img src="${esc(mediaUrl(g))}" alt="" loading="lazy"></button>`).join('');
  $('#abGallery').onclick = e => { const b = e.target.closest('[data-g]'); if (b) openSheet(ab.name || 'صورة', `<div class="lightbox"><img src="${esc(mediaUrl(gal[b.dataset.g]))}" alt=""></div>`); };
}

/* ------------------------------------------------------------------ read along · memorise (اقرأ واستمع واحفظ) */
const RD = { src: null, items: [], idx: -1, raf: 0, size: 1, hifz: false, rep: 0, round: 0, hide: 'none', lastUser: 0, logged: new Set(), tid: '' };
const fmtT = ms => { const x = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
/** A reciter's photo in a circle; without one (or if it fails to load) the first letter of the name. */
const nameInitial = n => (String(n || '').replace(/^\s*(الشيخ|القارئ|فضيلة)\s+/, '').trim()[0] || '؟');
const avatar = (img, name, cls = 'av') => `<span class="${cls}"><b>${esc(nameInitial(name))}</b>${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
/** A whole-Quran reciter (Sheikh Badr, the ones added in the dashboard): its photo. */
const srImg = id => { const t = quranTrack(`quran-${id}-1`) || quranTrack(`quran-${id}-${((readable().sr || {})[id] || [1])[0]}`); return t ? mediaUrl(t.image) || '' : ''; };
/** Every place a surah can be read along: the site's analysed recitations, then whole-surah reciters (Badr…). */
function readSources(sn) {
  const out = [];
  Object.entries(readable().tracks || {}).forEach(([id, [s2, from, to]]) => { const t = trackById(id); if (t && s2 === sn) { const r = reciterById(t.reciterId) || {}; out.push({ kind: 'track', id, name: r.name || t.reciterName || '', title: t.title || '', img: trackImg(t), label: `${r.name || ''} — ${t.title}`, from, to }); } });
  (S.data.surahReciters || []).forEach(r => { if (((readable().sr || {})[r.id] || []).includes(sn)) out.push({ kind: 'sr', id: r.id, name: r.name, title: 'المصحف المرتّل', img: srImg(r.id), label: r.name }); });
  return out;
}
function readSurahs() {
  const set = new Set();
  Object.values(readable().tracks || {}).forEach(([sn]) => set.add(sn));
  Object.values(readable().sr || {}).forEach(list => list.forEach(sn => set.add(sn)));
  return [...set].sort((a, b) => a - b);
}
const RD_LAST = 'bzReadLast';
const rangeText = (from, to) => from === to ? `الآية ${toArabicNum(from)}` : `الآيات ${toArabicNum(from)} – ${toArabicNum(to)}`;
function renderReadIndex() {
  $('#rdWrap').hidden = true; $('#rdIndex').hidden = false;
  const own = [];
  Object.entries(readable().tracks || {}).forEach(([id, [sn, from, to]]) => { const t = trackById(id); if (t) own.push({ id, t, sn, from, to, rid: String(t.reciterId || '') }); });
  own.sort((a, b) => a.sn - b.sn || a.from - b.from);
  // the reciters of these recitations, the one with the most first
  const who = []; own.forEach(x => { const w = who.find(y => y.rid === x.rid); if (w) w.n++; else who.push({ rid: x.rid, n: 1, r: reciterById(x.rid) || { name: x.t.reciterName || '' } }); });
  who.sort((a, b) => b.n - a.n);
  if (RD.idxWho && !who.some(w => w.rid === RD.idxWho)) RD.idxWho = '';
  const shown = RD.idxWho ? own.filter(x => x.rid === RD.idxWho) : own;
  const srs = (S.data.surahReciters || []).map(r => ({ r, list: (readable().sr || {})[r.id] || [] })).filter(x => x.list.length);
  const cur = srs.find(x => x.r.id === RD.idxRec) || srs[0];
  const last = store.get(RD_LAST, null);
  const lastSn = last && last.path && cur ? (new RegExp(`^read/(\\d+)/${cur.r.id}$`).exec(last.path) || [])[1] : '';
  const num = n => toArabicNum(n);
  $('#rdIndex').innerHTML = `
    ${last && last.path ? `<a class="rdx-continue" href="${href(last.path)}" data-go="${esc(last.path)}"><span class="rdx-cont-ic">${icon('play')}</span><span><small>تابع من حيث توقفت</small><b>${esc(last.title || '')}</b><em>${esc(last.sub || '')}</em></span>${icon('chev-l')}</a>` : ''}
    ${own.length ? `<section class="rdx-sec">
      <div class="rdx-head"><h2>من تلاوات الموقع</h2><span>${num(own.length)} تلاوة</span></div>
      ${who.length > 1 ? `<div class="rdx-who" id="rdxWho" role="tablist" aria-label="القارئ">
        <button class="rdx-av${RD.idxWho ? '' : ' on'}" data-who="" aria-selected="${!RD.idxWho}"><span class="av all">${icon('user')}</span>الكل</button>
        ${who.map(w => `<button class="rdx-av${RD.idxWho === w.rid ? ' on' : ''}" data-who="${esc(w.rid)}" aria-selected="${RD.idxWho === w.rid}">${avatar(mediaUrl(w.r.image), w.r.name)}${esc(String(w.r.name || '').replace(/^\s*الشيخ\s+/, ''))}</button>`).join('')}
      </div>` : ''}
      <div class="tcards rdx-cards" id="rdxCards">${shown.map(x => { const r = reciterById(x.t.reciterId) || {}; const p = `read/track/${encodeURIComponent(x.id)}`, d = titleDetail(x.t); const cur = S.current && String(S.current.id) === String(partBase(x.id)); return `<a class="track tcard rdx-tc${cur ? ' current' : ''}" href="${href(p)}" data-go="${p}" title="سورة ${esc(SURAHS[x.sn - 1])} — ${esc(r.name || '')}">
        <div class="tc-art"><img src="${esc(trackImg(x.t))}" alt="" loading="lazy" onerror="this.src='${IMG_FALLBACK}'"><span class="tc-play">${icon('play')}</span>
        <span class="tc-cap"><span class="tc-k">${rangeText(x.from, x.to)}</span><b class="tc-t">سورة ${esc(SURAHS[x.sn - 1])}</b></span></div>
        <div class="tc-line"><small class="tc-r">${esc(r.name || x.t.reciterName || '')}</small></div>${d ? `<span class="tc-d">${esc(d)}</span>` : ''}</a>`; }).join('')}</div>
    </section>` : ''}
    ${cur ? `<section class="rdx-sec">
      <div class="rdx-head"><h2>المصحف المرتّل</h2><span>${num(cur.list.length)} سورة</span></div>
      ${srs.length > 1 ? `<div class="rdx-recs" id="rdxRec">${srs.map(x => `<button class="rdx-rec${x === cur ? ' on' : ''}" data-rec="${esc(x.r.id)}" aria-pressed="${x === cur}">${avatar(srImg(x.r.id), x.r.name)}<span><b>${esc(x.r.name)}</b><small>${x.list.length >= 114 ? 'المصحف كاملًا' : `${num(x.list.length)} سورة`}</small></span></button>`).join('')}</div>` : ''}
      <label class="search-field rdx-search">${icon('search')}<input type="search" id="rdxQ" placeholder="ابحث باسم السورة أو رقمها" aria-label="ابحث عن سورة"></label>
      <ol class="rdx-grid" id="rdxList">${cur.list.map(sn => `<li><a class="${String(sn) === lastSn ? 'last' : ''}" href="${href(`read/${sn}/${cur.r.id}`)}" data-go="read/${sn}/${cur.r.id}" data-q="${sn} ${esc(SURAHS[sn - 1])}"><em>${num(sn)}</em><b>${esc(SURAHS[sn - 1])}</b><small>${num(AYAH_COUNT[sn - 1])} آية</small></a></li>`).join('')}</ol>
    </section>` : ''}
    ${!own.length && !cur ? '<div class="empty-state"><p>لا توجد تلاوات جاهزة للمتابعة بعد.</p></div>' : ''}`;
  dragScroll($('#rdxCards')); dragScroll($('#rdxWho'));
  $('#rdIndex').onclick = e => {
    const wb = e.target.closest('[data-who]'); if (wb) { RD.idxWho = wb.dataset.who; renderReadIndex(); return; }
    const rb = e.target.closest('[data-rec]'); if (rb) { RD.idxRec = rb.dataset.rec; renderReadIndex(); return; }
    const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); go(a.dataset.go); }
  };
  const q = $('#rdxQ'); if (q) q.oninput = () => { const v = q.value.trim(); $$('#rdxList li').forEach(li => { li.hidden = !!v && !li.firstElementChild.dataset.q.includes(v); }); };
}
/** The recording that the bottom player plays for this source (the exact copy of a VBR file comes with it). */
const readTid = (src, sn) => src.kind === 'track' ? String(partBase(src.id)) : `quran-${src.id}-${sn}`;
const readMine = () => !!(RD.tid && S.current && String(S.current.id) === RD.tid);
async function renderRead(arg) {
  const parts = String(arg || '').split('/').filter(Boolean);
  if (!parts.length) { readStop(); return renderReadIndex(); }
  $('#rdIndex').hidden = true; $('#rdWrap').hidden = false;
  let src = null, sn = 0;
  if (parts[0] === 'track') { const ix = (readable().tracks || {})[parts[1]]; if (ix) { sn = ix[0]; src = readSources(sn).find(x => x.kind === 'track' && x.id === parts[1]); } }
  else { sn = Number(parts[0]); const all = readSources(sn); src = all.find(x => x.kind === 'sr' && x.id === parts[1]) || all[0]; }
  if (!src) { readStop(); return renderReadIndex(); }
  const key = `${src.kind}:${src.id}:${sn}`;
  if (RD.key === key) return;            // already showing it
  readStop(); RD.key = key; RD.src = src; RD.sn = sn; RD.tid = readTid(src, sn);
  const surahs = readSurahs();
  $('#rdSurah').innerHTML = surahs.map(n => `<option value="${n}"${n === sn ? ' selected' : ''}>${n}. ${esc(SURAHS[n - 1])}</option>`).join('');
  $('#rdSurah').onchange = () => go(`read/${$('#rdSurah').value}`);
  $('#rdSnNum').textContent = toArabicNum(sn); $('#rdSnName').textContent = SURAHS[sn - 1];
  $('#rdWhoAv').outerHTML = avatar(src.img, src.name).replace('class="av"', 'class="av" id="rdWhoAv"');
  $('#rdWhoName').textContent = String(src.name || '').replace(/^\s*الشيخ\s+/, '');
  $('#rdWhoSub').textContent = src.kind === 'track' ? rangeText(src.from, src.to) : 'المصحف المرتّل';
  $('#rdWhoBtn').onclick = () => readWhoSheet(sn);
  $('#rdTitle').textContent = `سورة ${SURAHS[sn - 1]}`;
  $('#rdText').innerHTML = '<div class="empty"><span class="spin"></span></div>';
  // Timings + text
  let tm = null;
  try {
    if (src.kind === 'track') tm = await api('track_times', { id: src.id });
    else { tm = await api('ayah_times', { r: 'sr:' + src.id, s: sn }); tm.ayahs = tm.ayahs.map((a, i) => [i + 1, a[0], a[1]]); }
  } catch { tm = null; }
  const data = await fetchSurah(sn);
  if (RD.key !== key) return;
  if (!tm || !tm.ok || !data || !trackById(RD.tid)) { $('#rdText').innerHTML = '<div class="empty">تعذّر تحميل التلاوة الآن. حاول مرة أخرى.</div>'; return; }
  RD.items = tm.ayahs.map(([n, st, en], i) => {
    let text = (data.ayahs.find(y => Number(y.ayah) === n) || {}).text || '';
    if (sn !== 1 && n === 1) text = text.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '');
    const toks = text.split(/\s+/).filter(Boolean), w = tm.words && tm.words[i];
    return { n, st, en, toks, wt: wordStarts(toks, w), w0: w && w[0] ? Number(w[0][1]) || 0 : 0 };
  });
  const showBasmala = sn !== 1 && sn !== 9 && RD.items[0] && RD.items[0].n === 1;
  $('#rdText').innerHTML = (showBasmala ? '<p class="rd-basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>' : '') + '<p class="rd-flow">' + RD.items.map((it, i) => `<span class="rd-ayah" data-i="${i}">${it.toks.map((w, k) => `<span class="w" data-k="${k}">${esc(w)}</span>`).join(' ')} <span class="rd-num">﴿${toArabicNum(it.n)}﴾</span></span>`).join(' ') + '</p>';
  // the meaning under each ayah, in the visitor's language
  { const l = langEd(); $('#rdText').classList.remove('with-tr');
    if (l) fetchEdition('surah', sn, l[0]).then(d => {
      if (RD.key !== key || !d) return;
      $$('#rdText .rd-ayah').forEach((el, i) => { const it = RD.items[i], x = it && d.ayahs.find(y => Number(y.ayah) === it.n); if (x) el.insertAdjacentHTML('afterend', `<span class="rd-tr" data-notr dir="${BZL.rtl ? 'rtl' : 'ltr'}" lang="${BZL.code}">${esc(x.text)}</span>`); });
      $('#rdText').classList.add('with-tr');
      $('#rdText').insertAdjacentHTML('beforeend', `<p class="rd-tr-credit" dir="${BZL.rtl ? 'rtl' : 'ltr'}">${esc(BZL.T('ترجمة المعاني'))}: ${esc(l[1])}</p>`);
    }); }
  $('#rdText').style.fontSize = `${RD.size * 100}%`;
  const opts = RD.items.map(it => `<option value="${it.n}">${it.n}</option>`).join('');
  $('#rdFrom').innerHTML = opts; $('#rdTo').innerHTML = opts; $('#rdTo').value = RD.items[Math.min(RD.items.length - 1, 4)].n;
  RD.path = src.kind === 'track' ? `read/track/${src.id}` : `read/${sn}/${src.id}`;
  bindRead();
}
/** «القارئ» on the read page: every recitation of this surah, with the reciter's photo. */
function readWhoSheet(sn) {
  const all = readSources(sn);
  openSheet('اختر التلاوة', `<div class="rd-who-list">${all.map((x, i) => `<button class="rd-who${x === RD.src || (x.kind === RD.src.kind && x.id === RD.src.id) ? ' on' : ''}" data-i="${i}">${avatar(x.img, x.name)}<span><b>${esc(x.name)}</b><small>${x.kind === 'track' ? `${esc(x.title)} · ${rangeText(x.from, x.to)}` : 'المصحف المرتّل — السورة كاملة'}</small></span>${x.kind === RD.src.kind && x.id === RD.src.id ? icon('check') : ''}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = all[Number(b.dataset.i)]; closeSheet(); go(x.kind === 'track' ? `read/track/${x.id}` : `read/${sn}/${x.id}`); };
}
const toArabicNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
/** Start time of each displayed word from the model's word timings (matched by position in the ayah's letters). */
function wordStarts(toks, wt) {
  if (!wt || !wt.length) return null;
  const nLet = t => (t.match(/[ء-غف-يٱ]/g) || []).length;
  const total = toks.reduce((s, t) => s + nLet(t), 0) || 1;
  let acc = 0, prevT = null;
  return toks.map(t => {
    const f = acc / total * 1000; acc += nLet(t);
    if (!nLet(t) && prevT != null) return prevT;
    let k = 0; while (k + 1 < wt.length && wt[k + 1][0] <= f + 8) k++;
    let ms = wt[k][1];
    if (k + 1 < wt.length && f > wt[k][0]) { const [f0, m0] = wt[k], [f1, m1] = wt[k + 1]; ms = m0 + (m1 - m0) * Math.min(1, (f - f0) / Math.max(1, f1 - f0)); }
    return (prevT = ms - 60);
  });
}
/** Load this page's recording into the bottom player (paused or playing), then run fn once it can seek. */
function readEnsure(fn, play = true) {
  const a = audio();
  if (readMine() && a.src) { fn && fn(); if (play && a.paused) a.play().catch(() => {}); return; }
  playTrack(RD.tid, { context: [RD.tid], from0: true, autoplay: play });
  const b = audio();
  if (fn) { if (b.readyState >= 1) fn(); else b.addEventListener('loadedmetadata', () => { if (readMine()) fn(); }, { once: true }); }
}
function bindRead() {
  $('#rdPlay').onclick = () => {
    const a = audio();
    if (readMine() && !a.paused) { a.pause(); return; }
    const fresh = !readMine();
    const start = () => {
      if (RD.hifz && (RD.hcur == null || RD.hcur < 0 || !inRange(RD.hcur))) seekAyah(rangeIdx()[0]);
      // one surah of a longer recording (a whole juz…): start where this surah starts, not at the top of the file
      else if (fresh && /__s\d+$/.test(String(RD.src.id)) && RD.items[0]) seekAyah(0);
    };
    readEnsure(start, true);
  };
  $('#rdText').onclick = e => {
    const w = e.target.closest('.w'); if (w && RD.hide === 'all') { w.classList.toggle('peek'); return; }
    const a = e.target.closest('.rd-ayah'); if (!a) return;
    const i = Number(a.dataset.i); RD.rep = 0;
    readEnsure(() => seekAyah(i), true);
  };
  window.addEventListener('wheel', () => { RD.lastUser = Date.now(); }, { passive: true }); window.addEventListener('touchmove', () => { RD.lastUser = Date.now(); }, { passive: true });
  $('#rdBigger').onclick = () => { RD.size = Math.min(1.8, RD.size + .1); $('#rdText').style.fontSize = `${RD.size * 100}%`; };
  $('#rdSmaller').onclick = () => { RD.size = Math.max(.7, RD.size - .1); $('#rdText').style.fontSize = `${RD.size * 100}%`; };
  const tog = () => { $('#rdWordsL').classList.toggle('on', $('#rdWords').checked); $('#rdFollowL').classList.toggle('on', $('#rdFollow').checked); if (!$('#rdWords').checked) $$('#rdText .w-on, #rdText .w-done').forEach(x => x.classList.remove('w-on', 'w-done')); };
  $('#rdWords').onchange = tog; $('#rdFollow').onchange = tog; tog();
  $('#rdHifzBtn').onclick = () => { RD.hifz = !RD.hifz; $('#rdHifzBtn').setAttribute('aria-pressed', String(RD.hifz)); $('#rdHifzBtn').classList.toggle('on', RD.hifz); $('#rdHifz').hidden = !RD.hifz; RD.rep = 0; RD.round = 0; applyHide(); hifzState(); };
  ['rdFrom', 'rdTo', 'rdRepA', 'rdRepR'].forEach(id => { $('#' + id).onchange = () => { RD.rep = 0; RD.round = 0; if (RD.hifz && readMine() && !inRange(RD.hcur)) seekAyah(rangeIdx()[0]); hifzState(); }; });
  $('#rdHide').onchange = () => { RD.hide = $('#rdHide').value; applyHide(); };
  RD.idxShown = undefined; RD.idx = -1;
  loop();
}
const rangeIdx = () => { let a = RD.items.findIndex(x => x.n === Number($('#rdFrom').value)), b = RD.items.findIndex(x => x.n === Number($('#rdTo').value)); if (b < a) [a, b] = [b, a]; return [Math.max(0, a), Math.max(0, b)]; };
const inRange = i => { const [a, b] = rangeIdx(); return i >= a && i <= b; };
function seekAyah(i) {
  const it = RD.items[i]; if (!it || !readMine()) return;
  const au = audio(), to = Math.max(0, it.st) / 1000;
  // Before the file's metadata is in, a seek is ignored — apply it once the audio can seek.
  if (au.readyState < 1) au.addEventListener('loadedmetadata', () => { if (readMine()) au.currentTime = to; }, { once: true });
  else au.currentTime = to;
  RD.idx = i; RD.hcur = i; draw(it.st);
}
function hifzState() {
  if (!RD.hifz) return;
  const repA = Number($('#rdRepA').value), repR = Number($('#rdRepR').value), it = RD.items[RD.hcur];
  $('#rdHifzState').textContent = it && inRange(RD.hcur) ? `الآية ${it.n} — التكرار ${RD.rep + 1} من ${repA}${repR !== 1 ? ` · الجولة ${RD.round + 1}${repR ? ` من ${repR}` : ''}` : ''}` : '';
}
/** Runs while the read page is open: follows the bottom player whenever it plays this page's recording. */
function loop() {
  const step = () => {
    if (S.route.name !== 'read' || $('#rdWrap').hidden) { RD.raf = 0; return; }
    const mine = readMine(), au = audio(), playing = mine && !au.paused;
    const pb = $('#rdPlay'); if (pb && pb.classList.contains('is-playing') !== playing) { pb.classList.toggle('is-playing', playing); pb.lastElementChild.textContent = playing ? 'إيقاف' : 'استمع'; }
    if (mine) {
      const t = au.currentTime * 1000;
      // Memorising: RD.hcur is the ayah being repeated (independent of what is highlighted).
      if (playing && RD.hifz && RD.hcur >= 0 && inRange(RD.hcur)) {
        const it = RD.items[RD.hcur], [a, b] = rangeIdx(), repA = Number($('#rdRepA').value), repR = Number($('#rdRepR').value);
        const nextStart = RD.items[RD.hcur + 1] ? RD.items[RD.hcur + 1].st : Infinity, end = Math.min(it.en, nextStart + 150);
        if (t >= end) {
          if (RD.rep + 1 < repA) { RD.rep++; seekAyah(RD.hcur); applyHide(); hifzState(); }
          else if (RD.hcur < b) { RD.rep = 0; seekAyah(RD.hcur + 1); applyHide(); hifzState(); }
          else { RD.rep = 0; RD.round++; if (repR && RD.round >= repR) { au.pause(); RD.round = 0; seekAyah(a); hifzState(); } else { seekAyah(a); applyHide(); hifzState(); } }
        }
      }
      draw(au.currentTime * 1000);
    } else if (RD.idxShown !== -1) draw(-1);
    RD.raf = requestAnimationFrame(step);
  };
  cancelAnimationFrame(RD.raf); RD.raf = requestAnimationFrame(step);
}
/** The ayah heard at t: marked when its voice starts (its first word), not in the pause before it. */
function ayahAt(t) {
  if (t < 0) return -1;
  let hit = -1;
  for (let k = 0; k < RD.items.length; k++) {
    const x = RD.items[k], prev = RD.items[k - 1];
    const go_ = Math.max(x.st, x.w0 ? x.w0 - 250 : 0, prev && prev.en ? prev.en - 250 : 0);
    if (go_ <= t + 120) hit = k; else if (x.st > t + 120) break;
  }
  return hit < 0 && RD.items.length && t >= 0 ? 0 : hit;
}
function draw(t) {
  const au = audio(), mine = readMine();
  let i = mine && t >= 0 ? ayahAt(t) : -1;
  if (RD.hifz && mine && RD.hcur >= 0 && inRange(RD.hcur) && Math.abs(i - RD.hcur) === 1 && t < RD.items[RD.hcur].en + 400) i = RD.hcur;
  if (i !== RD.idxShown) {
    $$('#rdText .rd-ayah.on').forEach(x => x.classList.remove('on'));
    $$('#rdText .w-on, #rdText .w-done').forEach(x => x.classList.remove('w-on', 'w-done'));
    const el = i >= 0 ? $(`#rdText .rd-ayah[data-i="${i}"]`) : null;
    if (el) { el.classList.add('on'); if ($('#rdFollow').checked && Date.now() - RD.lastUser > 4000 && !au.paused) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    RD.idxShown = i; if (i >= 0) RD.idx = i;
    if (RD.hide === 'until') applyHide();
    const it = RD.items[i];
    if (it && mine) $('#plReciter').textContent = `سورة ${SURAHS[RD.sn - 1]} · الآية ${toArabicNum(it.n)}`;
    if (it && !au.paused && !RD.logged.has(it.n)) { RD.logged.add(it.n); track('ayah', { s: RD.sn, a: it.n }); }
    if (it && !au.paused) store.set(RD_LAST, { path: RD.path, title: `سورة ${SURAHS[RD.sn - 1]} — الآية ${toArabicNum(it.n)}`, sub: RD.src.name || RD.src.label });
  }
  const it = RD.items[i], el = i >= 0 ? $(`#rdText .rd-ayah[data-i="${i}"]`) : null;
  if (it && el) {
    const words = $$('.w', el), track_ = $('#rdWords').checked && it.wt;
    let cur = -1; if (track_) { for (let k = 0; k < it.wt.length; k++) if (t >= it.wt[k]) cur = k; }
    // «إخفاء حتى تُقرأ»: word by word as the sheikh says it (estimated from the letters when the recitation has no word times), as in the apps
    let rv = cur;
    const until = RD.hifz && RD.hide === 'until';
    if (until && it.wt) { rv = -1; for (let k = 0; k < it.wt.length; k++) if (t >= it.wt[k]) rv = k; }
    else if (until) { rv = -1; if (t >= it.st && it.en > it.st) { const f = (t - it.st) / (it.en - it.st), lens = it.toks.map(x => Math.max(1, x.length)), all = lens.reduce((a, b) => a + b, 0); let acc = 0; rv = it.toks.length - 1; for (let j = 0; j < lens.length; j++) { if (f * all < acc + lens[j] * .35) { rv = j - 1; break; } acc += lens[j]; } } }
    words.forEach((w, k) => { w.classList.toggle('w-on', !!track_ && k === cur); w.classList.toggle('w-done', !!track_ && k < cur); if (until) w.classList.toggle('hid', k > rv); });
  }
}
function applyHide() {
  // the words are hidden only in memorizing mode: leaving it shows the whole text again
  const mode = RD.hifz ? RD.hide : 'none';
  $$('#rdText .rd-ayah').forEach((a, i) => {
    $$('.w', a).forEach((w, k) => {
      w.classList.remove('peek');
      let hid = false;
      if (mode === 'first') hid = k > 0;
      else if (mode === 'all') hid = true;
      else if (mode === 'until') hid = i > RD.idx;
      else if (mode === 'grow') { const repA = Math.max(1, Number($('#rdRepA').value)); hid = ((k * 7 + i * 3) % repA) < RD.rep; }
      w.classList.toggle('hid', hid);
    });
  });
}
/** Leaving a read page: the recitation goes on in the bottom player; only this page's follow stops. */
function readStop() {
  cancelAnimationFrame(RD.raf); RD.raf = 0;
  const was = readMine();
  RD.key = ''; RD.tid = ''; RD.logged = new Set(); RD.idxShown = undefined;
  if (was && $('#plReciter')) { $('#plReciter').textContent = plReciterName(); try { drawChapters(); } catch {} }   // back to «الشيخ … · سورة …»
}

/* ------------------------------------------------------------------ listening progress (how far people listen) */
function watchProgress() {
  if (!audio() || audio().dataset.bzProg) return; audio().dataset.bzProg = '1';
  const a = AU;
  let id = '', sent = new Set();
  a.addEventListener('timeupdate', () => {
    const t = S.current; if (!t || !a.duration || !isFinite(a.duration)) return;
    if (t.id !== id) { id = t.id; sent = new Set(); }
    const pc = a.currentTime / a.duration * 100;
    [25, 50, 75].forEach(m => { if (pc >= m && !sent.has(m)) { sent.add(m); track('progress', { id, pct: m }); } });
    if (pc >= 97 && !sent.has(100)) { sent.add(100); track('progress', { id, pct: 100 }); }
  });
}

/* ------------------------------------------------------------------ boot */
function dragScroll(el) {
  if (!el || el.dataset.drag) return; el.dataset.drag = '1';
  let down = false, x0 = 0, s0 = 0, moved = false;
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; s0 = el.scrollLeft; });
  window.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - x0; if (Math.abs(dx) > 4) { moved = true; el.classList.add('dragging'); } el.scrollLeft = s0 - dx; });
  window.addEventListener('pointerup', () => { down = false; setTimeout(() => el.classList.remove('dragging'), 0); });
  el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  el.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft -= e.deltaY; e.preventDefault(); } }, { passive: false });
}
/** The site's language: every language in its own name; choosing one loads the page again in it. */
function langSheet() {
  const L = window.BZL; if (!L) return;
  openSheet('اللغة', `<div class="lang-list" data-notr>${L.all.map(([c, n]) => `<button type="button" data-lang="${c}" class="${c === L.code ? 'on' : ''}" lang="${c}" dir="${['ar', 'ur', 'fa'].includes(c) ? 'rtl' : 'ltr'}"><span>${esc(n)}</span>${c === L.code ? icon('check') : ''}</button>`).join('')}</div>`);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) L.set(b.dataset.lang); };
}
function bindChrome() {
  ['#recReciters', '#reciterRow', '#rcOthers', '#libTabs'].forEach(sel => dragScroll($(sel)));
  const tm = $('#themeMenu'), tb = $('#themeBtn');
  tb.onclick = e => { e.stopPropagation(); tm.hidden = !tm.hidden; tb.setAttribute('aria-expanded', String(!tm.hidden)); };
  tm.onclick = e => { const b = e.target.closest('[data-theme-set]'); if (!b) return; setTheme(b.dataset.themeSet); tm.hidden = true; tb.setAttribute('aria-expanded', 'false'); };
  document.addEventListener('click', e => { if (!tm.hidden && !e.target.closest('#themePop')) { tm.hidden = true; tb.setAttribute('aria-expanded', 'false'); } });
  // a tab in the bottom bar (even the one already open) folds the full-screen player down
  document.addEventListener('click', e => { if (e.target.closest('#tabbar a, #tabbar button') && $('#player').classList.contains('expanded')) expandPlayer(false); });
  $('#menuBtn').onclick = () => openLayer($('#drawer'));
  $('#bellBtn').onclick = noticesSheet;
  if ($('#langBtn')) { $('#langBtn').onclick = langSheet; const L = window.BZL; if (L) { $('#langCode').textContent = L.code.toUpperCase(); const d = $('#drawerLang'); if (d) d.textContent = (L.all.find(x => x[0] === L.code) || [])[1] || ''; } }
  $$('[data-scroll]').forEach(b => { if (window.BZL && !BZL.rtl) b.dataset.dir = String(-Number(b.dataset.dir)); });
  $('#prayerPlaceBtn').onclick = prayerSheet;
  $('#prayerAdhanBtn') && ($('#prayerAdhanBtn').onclick = () => { if (adhan && !adhan.paused) { stopAdhan(); return; } prayerSheet(); });
  $('#qiblaBtn').onclick = qiblaSheet;
  $('#drawer').addEventListener('click', e => { const b = e.target.closest('[data-action]'); if (!b) return; closeLayer($('#drawer')); if (b.dataset.action === 'prayer') prayerSheet(); else if (b.dataset.action === 'lang') langSheet(); else if (b.dataset.action === 'theme') themeSheet(); else if (b.dataset.action === 'share') shareApp(); else if (b.dataset.action === 'name') nameSheet(); else if (b.dataset.action === 'ambient') ambientSheet(); else if (b.dataset.action === 'wird') wirdSheet(); else if (b.dataset.action === 'app') appSheet(); else qiblaSheet(); });
  $$('[data-scroll]').forEach(b => b.onclick = () => { const el = $('#' + b.dataset.scroll); el.scrollBy({ left: Number(b.dataset.dir) * el.clientWidth * .8 * -1, behavior: 'smooth' }); });
  $('#libTabs').onclick = e => { const b = e.target.closest('[data-lib]'); if (!b) return; S.libTab = b.dataset.lib; S.openPlaylist = ''; renderLibrary(); swapFx($('#libBody')); };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installPrompt = e; $('#installBtn').hidden = !(site().pwa || {}).enabled; });
  $('#installBtn').onclick = async () => { if (!S.installPrompt) return; S.installPrompt.prompt(); await S.installPrompt.userChoice; S.installPrompt = null; $('#installBtn').hidden = true; };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if ($('#player').classList.contains('expanded')) expandPlayer(false); ['#sheet', '#searchLayer', '#drawer'].forEach(s => closeLayer($(s))); return; }
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (typing) return;
    if (e.key === '/') { e.preventDefault(); $('#searchBtn').click(); }
    else if (e.code === 'Space' && S.current && S.route.name !== 'adhkar') { e.preventDefault(); togglePlay(); }
    else if (S.route.name === 'mushaf' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) mqGo(MQ.page + (e.key === 'ArrowLeft' ? MQ.step : -MQ.step), e.key === 'ArrowLeft' ? 1 : -1);
    else if (S.current && e.key === 'ArrowLeft' && e.shiftKey) playNext();
    else if (S.current && e.key === 'ArrowRight' && e.shiftKey) playPrev();
  });
  window.addEventListener('hashchange', onRoute);
  window.addEventListener('popstate', onRoute);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const u = new URL(a.getAttribute('href'), location.href);
    if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
    let rel = u.pathname.slice(BASE.length);
    if (rel === '' && /^#\//.test(u.hash)) rel = u.hash.slice(2);
    const clean = decodeURIComponent(rel).replace(/\/+$/, ''), first = clean.split('/')[0];
    if (clean !== '' && !ROUTES.includes(first)) return;
    e.preventDefault();
    go(clean);
  });
  window.addEventListener('pagehide', () => { saveResume(true); track('leave'); });
  // «الزوار الآن» in the dashboard: switching away (another app, another tab, the phone locked) counts as leaving unless a
  // recitation keeps playing; coming back counts again at once
  document.addEventListener('visibilitychange', () => { if (document.hidden) { saveResume(true); if (!(S.current && !audio().paused) && !(W.id && vEl() && !vEl().paused)) track('leave'); } else { track('heartbeat'); refreshData(); } });
}

function boot() {
  // added to the home screen it is «بدر التلاوات»: the header shows the app's own logo, as in the Android app
  if (APP) $$('.brand-logo[data-app]').forEach(l => { l.onerror = null; l.src = l.dataset.app; });
  initIntro();
  if (!store.get(K.theme, null) || !feat('themeSwitcher')) setTheme(site().defaultTheme || 'dark', false); else setTheme(store.get(K.theme, 'dark'), false);
  bindChrome(); bindPlayer(); bindLive(); bindAdhkar(); bindSearch(); bindWatch(); arrangeAppHome();
  // Legacy links: ?track=ID / ?reciter=ID
  const qs = new URLSearchParams(location.search);
  if (qs.get('track')) history.replaceState(null, '', href(`track/${encodeURIComponent(qs.get('track'))}`));
  else if (qs.get('reciter')) history.replaceState(null, '', href(`reciter/${encodeURIComponent(qs.get('reciter'))}`));
  if (!S.data) { $('#latestList').innerHTML = '<div class="empty">تعذّر تحميل البيانات. أعد تحميل الصفحة.</div>'; return; }
  window.BZApp = { S, qpcText, playTrack, playAdhan, render, applyReciterNames, withSheikh, toast, go, openSheet, closeLayer, openLayer, mediaUrl, copy, share, href, ayahReciterOptions, ayahSource, reciterLabel, reciterPicker, BG, SY, ayahReciter: () => ($('#ayahReciter') || {}).value || 'yasser' }; // before the first route: the maker reads site settings (fonts, defaults) through it
  saveData();
  applySite();
  // the reciters' names in Latin letters for the languages that don't read Arabic (the dashboard's English name when there is one)
  if (window.BZL && !BZL.ar) BZL.ready.then(() => { const d = S.data || {}; BZL.addNames([...(d.reciters || []).map(r => [r.name, r.nameEn]), ...(d.surahReciters || []).map(r => [r.name, '']), ...Object.values(site().reciterNames || {}).map(r => [r && r.name, ''])]); });
  onRoute();
  initAyah(); initDua(); watchProgress();
  if (sec('prayer')) initPrayer();
  initPush();
  adhanFromPush();
  // opened from the iqama notification (?iqama=Asr): the iqama screen with the hadith
  { const qs = new URLSearchParams(location.search), k = qs.get('iqama');
    if (k !== null) { qs.delete('iqama'); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash);
      if (PRAYER_NAMES.some(x => x[0] === k && k !== 'Sunrise')) afterIntro(() => setTimeout(() => iqamaScreen(prayerName(k)), 200)); } }
  // opened from the wird reminder (?wird=1): the wird card
  if (new URLSearchParams(location.search).has('wird')) { wirdOpenedAt = Date.now(); const qs = new URLSearchParams(location.search); qs.delete('wird'); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash); afterIntro(() => setTimeout(wirdSheet, 300)); }
  afterIntro(() => setTimeout(adhanCatchUp, 1200));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(adhanCatchUp, 600); });
  track('view');
  setInterval(() => { if (!document.hidden || (S.current && !audio().paused) || (W.id && vEl() && !vEl().paused)) track('heartbeat'); }, 25000);
  setInterval(refreshData, 90000);
  if ('serviceWorker' in navigator && (site().pwa || {}).enabled !== false) navigator.serviceWorker.register(CFG.sw || '/OneSignalSDKWorker.js', { scope: '/', updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}

document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();/* ------------------------------------------------------------------ «بيوت الله»: mosques near you, famous ones, any by name, the way there */
const MQ_FAMOUS = [
  ['المسجد الحرام', 'مكة المكرمة', 21.4225, 39.8262], ['المسجد النبوي', 'المدينة المنورة', 24.4672, 39.6111], ['المسجد الأقصى', 'القدس', 31.7761, 35.2358],
  ['مسجد قباء', 'المدينة المنورة', 24.4393, 39.6173], ['مسجد القبلتين', 'المدينة المنورة', 24.4842, 39.5789], ['الجامع الأزهر', 'القاهرة', 30.0457, 31.2627],
  ['مسجد الإمام الحسين', 'القاهرة', 30.0478, 31.263], ['مسجد عمرو بن العاص', 'القاهرة', 30.0103, 31.2333], ['مسجد محمد علي', 'قلعة صلاح الدين، القاهرة', 30.0287, 31.2599],
  ['الجامع الأموي', 'دمشق', 33.5117, 36.3064], ['جامع الشيخ زايد الكبير', 'أبوظبي', 24.4128, 54.475], ['جامع السلطان أحمد', 'إسطنبول', 41.0054, 28.9768],
  ['مسجد الحسن الثاني', 'الدار البيضاء', 33.6083, -7.6325], ['جامع القرويين', 'فاس', 34.0646, -4.9736], ['جامع الزيتونة', 'تونس', 36.7975, 10.1711]
].map(([name, area, lat, lng], i) => ({ id: 'f' + i, name, area, lat, lng }));
/** ﴿فِي بُيُوتٍ أَذِنَ اللَّهُ أَن تُرْفَعَ﴾ — النور ٣٦, opening the page (the mushaf text replaces this as soon as it loads) */
const MQ_AYAH = 'فِى بُيُوتٍ أَذِنَ ٱللَّهُ أَن تُرْفَعَ وَيُذْكَرَ فِيهَا ٱسْمُهُۥ يُسَبِّحُ لَهُۥ فِيهَا بِٱلْغُدُوِّ وَٱلْءَاصَالِ';
const MSQ = { pos: null, near: null, famous: null, famousAt: null, tab: 'near', results: null, sel: null, mode: 'foot', route: null, map: null, err: '' };
const mqSaved = () => store.get('bzMosqSaved', []) || [];
/** metres between two points */
function mqDist(a, b) { const R = 6371e3, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dn = r(b.lng - a.lng), h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const mqKm = m => m < 1000 ? `${toArabicNum(Math.round(m / 10) * 10)} م` : m < 100000 ? `${toArabicNum((m / 1000).toFixed(1)).replace('.', '٫')} كم` : `${toArabicNum(Math.round(m / 1000).toLocaleString('en').replace(/,/g, '٬'))} كم`;
const mqMin = s => s < 3600 ? `${toArabicNum(Math.max(1, Math.round(s / 60)))} د` : `${toArabicNum(Math.floor(s / 3600))} س ${toArabicNum(Math.round(s % 3600 / 60))} د`;
/** rough times before a real route is known: streets are not straight (×1.3), walking 80 m a minute, driving in town 25 km/h */
const mqWalk = m => m * 1.3 / 80 * 60, mqCar = m => m * 1.4 / 416 * 60 + 60;
/** where the person is: the GPS, else the last place the prayer card used */
async function mqLocate(fresh = false) {
  if (!fresh && MSQ.pos) return MSQ.pos;
  const p = navigator.geolocation && await new Promise(res => navigator.geolocation.getCurrentPosition(x => res(x), () => res(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }));
  if (p) MSQ.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
  else if (S.loc && S.loc.lat != null) MSQ.pos = { lat: S.loc.lat, lng: S.loc.lon };
  if (MSQ.pos) store.set('bzMosqPos', MSQ.pos);
  return MSQ.pos;
}
/** Our own tiles: every mosque in OpenStreetMap in 1-degree cells (built each month, served by jsDelivr) — the mosques
 *  around come from here at once and the same every time; the server's live search only when they cannot be reached. */
const MQ_TILES = ['https://cdn.jsdelivr.net/gh/nariqbadr/badr-ios@mosque-tiles/t/', 'https://raw.githubusercontent.com/nariqbadr/badr-ios/mosque-tiles/t/'];
async function mqCell(k) {
  for (const h of MQ_TILES) {
    try { const r = await fetch(h + k + '.json'); if (r.status === 404) return []; if (r.ok) return (await r.json()).map(a => ({ id: a[0], lat: a[1], lng: a[2], name: a[3] || '', ar: a[4] || '', en: a[5] || '', area: a[6] || '', street: a[7] || '' })); } catch {}
  }
  return null;
}
/** the tiles are there (their meta.json answers) — until then, or when they cannot be reached, a missing cell is not "no mosques" */
let MQ_META = null;
const mqMeta = () => MQ_META || (MQ_META = (async () => { for (const h of MQ_TILES) { try { const r = await fetch(h.replace(/t\/$/, 'meta.json'), { cache: 'no-cache' }); if (r.ok) { await r.json(); return true; } } catch {} } MQ_META = null; return false; })());
async function mqTiles(p) {
  if (!(await mqMeta())) return null;
  const la = Math.floor(p.lat), lo = Math.floor(p.lng), keys = new Set();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const cla = la + a, clo = ((lo + b + 180) % 360 + 360) % 360 - 180;
    const q = { lat: Math.min(Math.max(p.lat, cla), cla + 1), lng: Math.min(Math.max(p.lng, clo), clo + 1) };
    if ((a === 0 && b === 0) || mqDist(p, q) < 26000) keys.add(cla + '_' + clo);
  }
  const got = await Promise.all([...keys].map(mqCell));
  if (got.every(x => x === null)) return null;
  const all = got.filter(Boolean).flat().filter(x => mqDist(p, x) <= 3500);
  return all.sort((a, b) => (a.name || a.ar || a.en ? 0 : 1) - (b.name || b.ar || b.en ? 0 : 1)).filter((x, i, arr) => !arr.slice(0, i).some(y => mqDist(x, y) < (x.name || x.ar ? 12 : 45)));
}
async function mqLoadNear() {
  if (!MSQ.pos) return;
  const t = await mqTiles(MSQ.pos).catch(() => null);
  if (t) { MSQ.near = t; MSQ.err = ''; return; }
  try { const j = await api('mosques_near', { lat: MSQ.pos.lat.toFixed(5), lng: MSQ.pos.lng.toFixed(5) }); MSQ.near = j.ok ? j.items : []; MSQ.err = j.ok ? '' : 'تعذّر جلب المساجد الآن، حاول بعد قليل'; }
  catch { MSQ.near = []; MSQ.err = 'لا يوجد اتصال بالإنترنت'; }
}
/** «المشهورة»: the region's well-known mosques (the world's famous ones only when none is known around) */
async function mqLoadFamous() {
  const p = MSQ.pos; if (!p) return;
  if (MSQ.famous && MSQ.famousAt && Math.abs(MSQ.famousAt.lat - p.lat) < .05 && Math.abs(MSQ.famousAt.lng - p.lng) < .05) return;
  try { const j = await api('mosques_famous', { lat: p.lat.toFixed(4), lng: p.lng.toFixed(4) }); if (j.ok) { MSQ.famous = j.items; MSQ.famousAt = { ...p }; } } catch {}
}
const mqFamousHere = () => !!(MSQ.famous && MSQ.famous.length);
/** MapLibre (open maps, no key), loaded the first time the page opens */
let mlReady = null;
function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve();
  if (mlReady) return mlReady;
  mlReady = new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js'; js.onload = ok; js.onerror = () => { mlReady = null; no(); }; document.head.appendChild(js);
  });
  return mlReady;
}
const mqDark = () => !['light', 'parchment', 'marble', 'sky'].includes(document.documentElement.dataset.theme);
/** the map in the app's own colours: the page background, deep water, streets lit faintly in the theme's gold */
function mqRecolor(map) { try {
      const cs = getComputedStyle(document.documentElement), bg = cs.getPropertyValue('--bg').trim() || '#16191d', gold = cs.getPropertyValue('--gold').trim() || '#c9a45c', surf = cs.getPropertyValue('--surface').trim() || '#22262c';
      map.getStyle().layers.forEach(l => {
        const id = l.id;
        if (l.type === 'background') map.setPaintProperty(id, 'background-color', bg);
        else if (/water/.test(id) && l.type === 'fill') map.setPaintProperty(id, 'fill-color', mqDark() ? '#0d1218' : '#cfdde6');
        else if (/landuse|park|wood|grass/.test(id) && l.type === 'fill') map.setPaintProperty(id, 'fill-color', surf);
        else if (/building/.test(id) && l.type === 'fill') map.setPaintProperty(id, 'fill-color', surf);
        else if (l.type === 'line' && /road|street|highway|bridge|tunnel/.test(id)) map.setPaintProperty(id, 'line-color', mqDark() ? (/major|primary|trunk|motorway|secondary/.test(id) ? '#5a5240' : '#3a3833') : '#ffffff');
      });
} catch {} }
function mqPinEl(big) { const e = document.createElement('div'); e.className = 'bh-pin' + (big ? ' big' : ''); e.innerHTML = icon('mosque'); return e; }
async function mqMap() {
  const box = $('#mqMap'); if (!box) return;
  try { await loadMapLibre(); } catch { box.dataset.msg = (window.BZL ? BZL.T('تعذّر تحميل الخريطة') : 'تعذّر تحميل الخريطة'); box.classList.add('bh-nomap'); return; }
  if (MSQ.map && MSQ.map.getContainer() !== box) { MSQ.map.remove(); MSQ.map = null; }
  const c = MSQ.sel || MSQ.pos || { lat: 21.4225, lng: 39.8262 };
  if (!MSQ.map) {
    // no WebGL (old phones, some locked-down browsers): the list still works without the map
    try { MSQ.map = new maplibregl.Map({ container: box, style: `https://tiles.openfreemap.org/styles/${mqDark() ? 'dark' : 'positron'}`, center: [c.lng, c.lat], zoom: MSQ.pos ? 14.5 : 3, attributionControl: { compact: true } }); } catch { box.dataset.msg = (window.BZL ? BZL.T('تعذّر تحميل الخريطة') : 'تعذّر تحميل الخريطة'); box.classList.add('bh-nomap'); return; }
    MSQ.markers = [];
    // the map in the app's own colours: the page background, deep water, streets lit faintly in the theme's gold
    MSQ.map.on('load', () => mqRecolor(MSQ.map));
    // the place under the centre, in degrees, like a navigator's readout
    const rd = document.createElement('div'); rd.className = 'bh-coord'; box.appendChild(rd);
    const upd = () => { const ce = MSQ.map.getCenter(); rd.textContent = `${Math.abs(ce.lat).toFixed(4)}° ${ce.lat >= 0 ? 'N' : 'S'}  ·  ${Math.abs(ce.lng).toFixed(4)}° ${ce.lng >= 0 ? 'E' : 'W'}`; };
    MSQ.map.on('move', upd); upd();
    MSQ.map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-right');
    MSQ.map.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }), 'top-right');
  }
  mqDraw();
}
function mqDraw() {
  const m = MSQ.map; if (!m) return;
  (MSQ.markers || []).forEach(x => x.remove()); MSQ.markers = [];
  if (MSQ.pos) { const me = document.createElement('div'); me.className = 'bh-me'; MSQ.meMk = new maplibregl.Marker({ element: me }).setLngLat([MSQ.pos.lng, MSQ.pos.lat]).addTo(m); MSQ.markers.push(MSQ.meMk); }
  const list = MSQ.sel ? [MSQ.sel] : mqList().slice(0, 30);
  list.forEach(x => { const el = mqPinEl(MSQ.sel && x.id === MSQ.sel.id); el.title = mqName(x); el.onclick = () => msqOpen(x); MSQ.markers.push(new maplibregl.Marker({ element: el }).setLngLat([x.lng, x.lat]).addTo(m)); });
  const put = () => {
    if (m.getLayer('bh-route')) { m.removeLayer('bh-route'); m.removeLayer('bh-route-c'); m.removeSource('bh-route'); }
    if (MSQ.route && MSQ.route.line && MSQ.route.line.length > 1) {
      m.addSource('bh-route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: MSQ.route.line } } });
      m.addLayer({ id: 'bh-route-c', type: 'line', source: 'bh-route', paint: { 'line-color': '#6fb3ff', 'line-width': 14, 'line-opacity': .28 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      m.addLayer({ id: 'bh-route', type: 'line', source: 'bh-route', paint: { 'line-color': '#6fb3ff', 'line-width': 6 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    }
  };
  if (m.isStyleLoaded()) put(); else m.once('load', put);
  // everything in view
  const pts = [...(MSQ.pos ? [MSQ.pos] : []), ...(MSQ.route && MSQ.route.line ? MSQ.route.line.map(([lng, lat]) => ({ lat, lng })) : list)];
  if (pts.length > 1) { const b = new maplibregl.LngLatBounds(); pts.forEach(p => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 48, maxZoom: 16, duration: 600 }); }
  else if (pts.length === 1) m.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 15 });
}
/** the list shown under the map, nearest first */
function mqList() {
  const src = MSQ.results || (MSQ.tab === 'famous' ? (mqFamousHere() ? MSQ.famous : MQ_FAMOUS) : MSQ.tab === 'saved' ? mqSaved() : (MSQ.near || []));
  const out = src.map(x => ({ ...x, d: MSQ.pos ? mqDist(MSQ.pos, x) : null }));
  if (MSQ.pos && (MSQ.tab !== 'famous' || mqFamousHere()) && !MSQ.results) out.sort((a, b) => a.d - b.d);
  return out;
}
/** The name to show, in the visitor's language: the Arabic or English one OSM has, «مسجد …» before an Arabic name
 *  without it, and «مسجد في شارع …» for one with no name at all. */
/** «٨:٠٢ م» — the arrival time in the visitor's language and digits. */
function mqClock(secs) { const L = window.BZL; let t; try { t = new Date(Date.now() + secs * 1000).toLocaleTimeString(!L || L.ar ? 'ar-EG' : L.code, { hour: 'numeric', minute: '2-digit' }); } catch { t = ''; } return arNum(t); }
function mqName(x) {
  // only a name written in the visitor's own script: Arabic letters for Arabic, Urdu and Persian, Latin for the rest
  const L = window.BZL || { code: 'ar', T: s => s }, rtl = ['ar', 'ur', 'fa'].includes(L.code), fits = v => !!v && /[ء-يٱ-ۓ]/.test(v) === rtl;
  let n = String((rtl ? [x.ar, x.name, x.en] : [x.en, x.name, x.ar]).find(fits) || '').trim();
  if (!n || n === 'مسجد') return L.T('مسجد بلا اسم');
  if (L.code === 'ar' && !/مسجد|جامع|مصلى|مصلّى|زاوية|المسجد/.test(n)) n = 'مسجد ' + n;
  return n;
}
/** the place under the name, only in the visitor's own script */
function mqPlace(x) {
  const L = window.BZL || { code: 'ar', T: s => s }, rtl = ['ar', 'ur', 'fa'].includes(L.code), fits = v => !!v && /[ء-يٱ-ۓ]/.test(v) === rtl;
  const a = x.area ? L.T(x.area) : '';
  return fits(a) ? a : fits(x.street) ? x.street : '';
}
/** One step of the way, in the visitor's language (from the maneuver, not the server's Arabic sentence). */
function mqSay(st) {
  // a street name only in the visitor's own script (an Arabic name is left out in English, and the other way round)
  const T = (window.BZL && window.BZL.T) || (s => s), rtl = ['ar', 'ur', 'fa'].includes((window.BZL || { code: 'ar' }).code);
  const road = st.road && /[\u0621-\u064A\u0671-\u06D3]/.test(st.road) === rtl ? st.road : '', to = road ? T(' إلى {0}', road) : '';
  if (st.type === 'depart') return road ? T('انطلق عبر {0}', road) : T('انطلق');
  if (st.type === 'arrive') return T('وصلت إلى المسجد');
  if (st.type === 'roundabout' || st.type === 'rotary') return T('في الدوّار خذ المخرج') + to;
  const d = { uturn: 'استدر للخلف', 'sharp right': 'انعطف يمينًا بحدّة', right: 'انعطف يمينًا', 'slight right': 'اتجه قليلًا إلى اليمين', straight: 'تابع مباشرة', 'slight left': 'اتجه قليلًا إلى اليسار', left: 'انعطف يسارًا', 'sharp left': 'انعطف يسارًا بحدّة' }[st.mod] || 'تابع';
  return T(d) + to;
}
/** the arrow's turn for a maneuver (0 = straight ahead) */
const mqDeg = st => ({ uturn: 180, 'sharp right': 135, right: 90, 'slight right': 45, straight: 0, 'slight left': -45, left: -90, 'sharp left': -135 }[st && st.mod] || 0);
/** one of the others: its place in the order, the name, where it is, the times, and a bar for how far it is */
const mqRow = (x, i, far) => `<button type="button" class="bh-row" data-mq="${esc(x.id)}">
  <span class="bh-n">${toArabicNum(i + 1)}</span>
  <span class="bh-t"><span class="bh-top"><b>${esc(mqName(x))}</b><em>${x.d != null ? mqKm(x.d) : ''}</em></span>${mqPlace(x) ? `<small>${esc(mqPlace(x))}</small>` : ''}${x.d != null && x.d < 60000 ? `<span class="bh-eta"><i>${icon('walk')}${mqMin(mqWalk(x.d))}</i><i>${icon('car')}${mqMin(mqCar(x.d))}</i><span class="bh-bar"><span style="width:${Math.max(4, Math.min(100, x.d / far * 100)).toFixed(0)}%"></span></span></span>` : ''}</span></button>`;
/** the nearest mosque, large: its name, where it is, how far, on foot, by car — and the coming adhan */
const mqHero = (x, chosen) => `<div class="bh-hero">
  <div class="bh-hero-h"><span class="bh-archi">${icon('mosque')}</span><span><small>${mqMine() && mqMine().id === x.id ? 'مسجدي' : chosen ? 'المسجد الذي اخترته' : 'أقرب مسجد إليك'}</small><b>${esc(mqName(x))}</b>${mqPlace(x) ? `<em>${esc(mqPlace(x))}</em>` : ''}</span></div>
  <div class="bh-stats"><span><b>${mqKm(x.d)}</b><small>المسافة</small></span><span><b>${mqMin(mqWalk(x.d))}</b><small>${icon('walk')}مشيًا</small></span><span><b>${mqMin(mqCar(x.d))}</b><small>${icon('car')}بالسيارة</small></span></div>
  ${mqNextAdhan() ? `<p class="bh-adhan">${icon('clock')}${esc(mqNextAdhan())}</p>` : ''}
  <div class="bh-hero-a"><button type="button" class="bh-go${mqMine() && mqMine().id === x.id ? ' on' : ''}" data-mqmine="${esc(x.id)}">${icon(mqMine() && mqMine().id === x.id ? 'check' : 'mosque')}${mqMine() && mqMine().id === x.id ? 'مسجدي' : 'اجعله مسجدي'}</button><button type="button" class="bh-go" data-mqgo="${esc(x.id)}">${icon('walk')}انطلق</button><a class="bh-go" href="https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lng}" target="_blank" rel="noopener">${icon('pin')}الخرائط</a></div></div>`;
/** «مسجدي»: the mosque the visitor chose; «خطواتك إلى المسجد»: each walk to it */
const mqMine = () => store.get('bzMyMosque', null);
const mqWalks = () => store.get('bzMqWalks', []) || [];
const mqWeek = () => mqWalks().filter(w => w.t > Date.now() - 7 * 864e5).reduce((a, w) => a + (w.s || 0), 0);
const MQ_STEP = '«من تطهّر في بيته ثم مشى إلى بيت من بيوت الله ليقضي فريضة من فرائض الله، كانت خطوتاه إحداهما تحطّ خطيئة، والأخرى ترفع درجة» — رواه مسلم';
/** the next prayer with a congregation: its adhan and its iqama (the visitor's iqama minutes; Friday: the sermon at the time) */
function mqJamaah() {
  if (!S.prayers) return null;
  const n = nowInTz(), fri = new Date().getDay() === 5, iqm = iqama().m;
  for (const p of S.prayers.filter(p => p.key !== 'Sunrise')) {
    const [h, m] = p.time.split(':').map(Number), at = h * 3600 + m * 60, jum = fri && p.key === 'Dhuhr', iq = at + (jum ? 0 : (iqm[p.key] || 15)) * 60;
    if (iq + 360 > n.sec) return { p, adhan: at - n.sec, iq: iq - n.sec, jum };
  }
  const f = S.prayers.find(p => p.key === 'Fajr'); if (!f) return null;
  const [h, m] = f.time.split(':').map(Number), at = 86400 + h * 3600 + m * 60;
  return { p: f, adhan: at - n.sec, iq: at + (iqm.Fajr || 20) * 60 - n.sec, jum: false };
}
/** «تلحق الجماعة؟»: when to leave for my mosque (else the nearest) to be there before the iqama */
function mqCatch(x, mine) {
  const j = mqJamaah(); if (!j || x.d == null) return '';
  const walk = mqWalk(x.d), left = j.iq - walk - 120, far = j.adhan > 3 * 3600;
  const n = nowInTz().sec, hm = s => { s = ((Math.round(n + s) % 86400) + 86400) % 86400; return to12(`${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`); };
  const [cls, head, sub] = far ? ['', `الصلاة القادمة: ${j.p.name}`, `الأذان ${hm(j.adhan)} · الإقامة ${hm(j.iq)}`]
    : left > 60 ? ['ok', `اخرج خلال ${mqMin(left)} لتلحق الجماعة`, `إقامة ${j.p.name} ${hm(j.iq)} · المشي ${mqMin(walk)}`]
    : left > -240 ? ['', `اخرج الآن لتلحق ${j.p.name}`, `الإقامة ${hm(j.iq)} · المشي ${mqMin(walk)}`]
    : ['late', `قد تفوتك تكبيرة الإحرام في ${j.p.name}`, 'أسرع إن خرجت الآن — والصلاة في جماعة خير'];
  const frac = far ? 1 : Math.max(0, Math.min(1, left / 3600)), C = 2 * Math.PI * 34;
  return `<div class="bh-catch ${cls}"><div class="bh-catch-t"><small>${j.jum ? 'الجمعة' : 'تلحق الجماعة؟'}</small><b>${head}</b><span>${sub}</span><em>${mine ? 'مسجدي: ' : 'أقرب مسجد: '}${esc(mqName(x))}</em></div>
    <div class="bh-ring"><svg viewBox="0 0 76 76"><circle cx="38" cy="38" r="34" class="bh-ring-b"/><circle cx="38" cy="38" r="34" class="bh-ring-f" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}" transform="rotate(-90 38 38)"/></svg><span>${icon('walk')}<b>${mqMin(walk)}</b></span></div>
    <div class="bh-catch-a"><button type="button" class="btn gold" data-mqgo="${esc(x.id)}">${icon('walk')}انطلق إلى المسجد</button><a class="btn ghost" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}&travelmode=walking" target="_blank" rel="noopener">${icon('pin')}الخرائط</a></div></div>`;
}
/** the mosques around on a dial: north up, each one a dot at its bearing and distance, the Kaaba on the rim at the qibla */
function mqBearing(a, b) { const r = x => x * Math.PI / 180, y = Math.sin(r(b.lng - a.lng)) * Math.cos(r(b.lat)), z = Math.cos(r(a.lat)) * Math.sin(r(b.lat)) - Math.sin(r(a.lat)) * Math.cos(r(b.lat)) * Math.cos(r(b.lng - a.lng)); return (Math.atan2(y, z) * 180 / Math.PI + 360) % 360; }
function mqDial(list, sel) {
  if (!MSQ.pos) return '';
  const far = Math.max(600, Math.min(3500, Math.max(...list.slice(0, 12).map(x => x.d || 0))) * 1.12), R = 130, q = mqBearing(MSQ.pos, { lat: 21.4225, lng: 39.8262 });
  const pt = (b, f) => { const t = b * Math.PI / 180; return [150 + Math.sin(t) * R * f, 150 - Math.cos(t) * R * f]; };
  const rings = [500, 1000, 2000, 3000].filter(k => k < far).map(k => `<circle cx="150" cy="150" r="${R * k / far}" class="bh-dial-r"/>`).join('');
  const ticks = Array.from({ length: 72 }, (_, i) => { const a = pt(i * 5, 1), b = pt(i * 5, i % 18 ? .96 : .92); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${i ? 'bh-dial-t' : 'bh-dial-n'}"/>`; }).join('');
  const [qx, qy] = pt(q, 1);
  const dots = list.slice(0, 25).map(x => { const [dx, dy] = pt(mqBearing(MSQ.pos, x), Math.min(1, x.d / far)), on = x.id === sel; return `<circle cx="${dx}" cy="${dy}" r="${on ? 8 : 5}" class="bh-dial-m${on ? ' on' : ''}" data-mq="${esc(x.id)}"><title>${esc(mqName(x))}</title></circle>`; }).join('');
  return `<div class="bh-card bh-dial"><div class="bh-card-h"><b>المساجد حولك</b><small>الشمال أعلى</small></div>
    <svg viewBox="0 0 300 300"><circle cx="150" cy="150" r="${R}" class="bh-dial-bg"/>${rings}<circle cx="150" cy="150" r="${R}" class="bh-dial-o"/>${ticks}
    <line x1="150" y1="150" x2="${qx}" y2="${qy}" class="bh-dial-q"/><rect x="${qx - 9}" y="${qy - 9}" width="18" height="18" rx="3" class="bh-dial-k"/>${dots}<circle cx="150" cy="150" r="6" class="bh-dial-me"/></svg>
    <p class="bh-note">الخط الذهبي إلى الكعبة · النقاط مساجد · الدوائر ٥٠٠ م و١ كم و٢ كم</p></div>`;
}
/** «خطواتك إلى المسجد»: this week's steps and the last seven days */
function mqSteps() {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); const v = mqWalks().filter(w => w.t >= +d && w.t < +d + 864e5).reduce((a, w) => a + (w.s || 0), 0); return [v, d]; });
  const top = Math.max(1, ...days.map(x => x[0]));
  return `<div class="bh-card bh-stp"><div class="bh-card-h"><span><b>خطواتك إلى المسجد</b><small>هذا الأسبوع</small></span><strong>${toArabicNum(mqWeek())}<small> خطوة</small></strong></div>
    <div class="bh-bars">${days.map(([v, d]) => `<span><i style="height:${Math.max(3, 44 * v / top)}px" class="${v ? 'on' : ''}"></i><small>${d.toLocaleDateString(LOC(), { weekday: 'narrow' })}</small></span>`).join('')}</div>
    <p class="bh-note">${MQ_STEP}</p></div>`;
}
/** «الجمعة»: on Friday its sunnahs */
function mqJumuah() {
  const fri = new Date().getDay() === 5, m = mqMine(), dh = S.prayers && S.prayers.find(p => p.key === 'Dhuhr');
  return `<div class="bh-card bh-jum${fri ? ' on' : ''}"><div class="bh-card-h"><span><b>${fri ? 'اليوم الجمعة' : 'الجمعة'}</b><small>${fri && dh ? `الصلاة في وقت الظهر ${to12(dh.time)}` : m ? `في مسجدك: ${esc(mqName(m))}` : 'اختر مسجدك من القائمة'}</small></span>${icon('mosque')}</div>
    ${fri ? `<div class="bh-sunnah">${['الغسل والطيب', 'التبكير إلى المسجد', 'سورة الكهف', 'الإكثار من الصلاة على النبي ﷺ', 'ساعة الإجابة آخر العصر'].map(t => `<span>${t}</span>`).join('')}</div>` : ''}</div>`;
}
/** the chosen mosque (the nearest until another is tapped) large, the others ranked under it */
function mqTop(list) {
  const mine = mqMine(), mineHere = mine && (list.find(x => x.id === mine.id) || (MSQ.pos && mqDist(MSQ.pos, mine) < 6000 ? { ...mine, d: mqDist(MSQ.pos, mine) } : null));
  const target = mineHere || list[0];
  const top = list.find(x => x.id === MSQ.picked) || mineHere || list[0], far = Math.max(1, ...list.map(y => y.d || 0));
  const rest = list.map((x, i) => [x, i]).filter(([x]) => x.id !== top.id);
  const fri = new Date().getDay() === 5 || (new Date().getDay() === 4 && new Date().getHours() >= 17);
  return mqCatch(target, !!mineHere) + (fri ? mqJumuah() : '') + mqDial(list, MSQ.picked || target.id) + mqHero(top, top.id !== list[0].id) + mqSteps() + (fri ? '' : mqJumuah())
    + (rest.length ? `<h3 class="bh-h3">مساجد حولك</h3>` + rest.map(([x, i]) => mqRow(x, i, far)).join('') : '');
}
/** «في الطريق إلى المسجد»: the distance left and the steps (from the distance walked); it ends by itself near the mosque */
function mqWalkOpen(x) {
  let walked = 0, last = null, start = Date.now(), done = false;
  const box = document.createElement('div'); box.className = 'bh-walk'; document.body.appendChild(box);
  const steps = () => Math.round(walked / 0.72);
  const finish = () => { if (done) return; done = true; if (walked > 20) store.set('bzMqWalks', [...mqWalks(), { t: Date.now(), s: Math.max(1, steps()), m: Math.round(walked), n: mqName(x) }].slice(-400)); draw(); };
  const close = () => { if (!done) finish(); navigator.geolocation && id != null && navigator.geolocation.clearWatch(id); box.remove(); if (S.route.name === 'mosques') renderMosques(); };
  const draw = () => {
    const p = MSQ.pos, left = p ? mqDist(p, x) : x.d || 0, all = Math.max(1, x.d || left);
    box.innerHTML = `<div class="bh-walk-in"><button type="button" class="bh-walk-x" aria-label="إغلاق">${icon('close')}</button><small>في الطريق إلى المسجد</small><h3>${esc(mqName(x))}</h3>
      ${done ? `<p class="bh-walk-ok">${icon('mosque')}وصلت — كُتب لك بكل خطوة أجر بإذن الله</p>${steps() ? `<p>${toArabicNum(steps())} خطوة إلى بيت الله</p>` : ''}`
      : `<div class="bh-walk-s"><span><b>${toArabicNum(steps())}</b><small>خطوة</small></span><span><b>${mqKm(left)}</b><small>متبقٍّ</small></span><span><b>${mqMin(mqWalk(left))}</b><small>مشيًا</small></span></div>
      <div class="bh-walk-bar"><i style="width:${Math.max(2, Math.min(100, (1 - left / all) * 100))}%"></i></div><p class="bh-note">${MQ_STEP}</p><button type="button" class="btn gold" id="mqArrived">وصلت</button>`}</div>`;
    box.querySelector('.bh-walk-x').onclick = close; const a = box.querySelector('#mqArrived'); if (a) a.onclick = finish;
  };
  const id = navigator.geolocation ? navigator.geolocation.watchPosition(g => {
    const p = { lat: g.coords.latitude, lng: g.coords.longitude };
    if (last) walked += Math.min(80, mqDist(last, p)); last = p; MSQ.pos = p;
    if (!done && mqDist(p, x) < 35 && Date.now() - start > 20000) finish(); else draw();
  }, () => {}, { enableHighAccuracy: true, maximumAge: 3000 }) : null;
  draw();
}
/** «بيوت الله»: the nearby mosques only — nearest first, with the distance and the time on foot and by car */
function renderMosques() {
  const v = $('#mosquesView'); if (!v) return;
  MSQ.tab = 'near'; MSQ.results = null; MSQ.sel = null;
  const list = mqList();
  v.innerHTML = `<div class="bh-sheet bh-only">
      <div class="bh-list">${!MSQ.pos ? `<div class="bh-empty">${icon('pin')}<p>اسمح بتحديد موقعك لنعرض لك أقرب المساجد</p><button type="button" class="btn gold" id="mqAsk">تحديد موقعي</button></div>`
        : MSQ.near === null ? '<div class="bh-empty"><p>جارٍ البحث عن المساجد القريبة…</p></div>'
        : list.length ? mqTop(list)
        : `<div class="bh-empty"><p>${MSQ.err || 'لا توجد مساجد قريبة في نطاق ٣ كم'}</p></div>`}</div>
      ${MSQ.pos ? `<label class="ps-toggle bh-homesw"><span><b>إظهار أقرب مسجد في الرئيسية</b><small>أخفِه إن كنت ستصوّر الشاشة الرئيسية وتشاركها، حتى لا يُعرف مكانك</small></span><input type="checkbox" id="mqHomeT" ${store.get('bzHomeMosque', '1') !== '0' ? 'checked' : ''}><i></i></label>` : ''}
      ${list.length ? `<p class="bh-note" style="text-align:center"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">بيانات المساجد © مساهمو OpenStreetMap (ODbL)</a></p>` : ''}
    </div>`;
  const hs = $('#mqHomeT'); if (hs) hs.onchange = () => { store.set('bzHomeMosque', hs.checked ? '1' : '0'); mqHome(); };
  v.onclick = async e => {
    // a tap on a mosque shows it in the large card at the top
    const g = e.target.closest('[data-mqgo]'); if (g) { const x = mqList().find(y => y.id === g.dataset.mqgo) || mqMine(); if (x) mqWalkOpen({ ...x, d: MSQ.pos ? mqDist(MSQ.pos, x) : null }); return; }
    const mn = e.target.closest('[data-mqmine]'); if (mn) { const x = mqList().find(y => y.id === mn.dataset.mqmine); const cur = mqMine(); if (cur && x && cur.id === x.id) { store.set('bzMyMosque', null); toast('أُزيل «مسجدي»'); } else if (x) { store.set('bzMyMosque', { id: x.id, name: x.name, ar: x.ar, en: x.en, area: x.area, street: x.street, lat: x.lat, lng: x.lng }); toast(`صار «${mqName(x)}» مسجدك`); } renderMosques(); return; }
    const r = e.target.closest('[data-mq]'); if (r) { MSQ.picked = r.dataset.mq; renderMosques(); v.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('#mqAsk')) { await mqLocate(true); if (!MSQ.pos) { toast('تعذّر تحديد موقعك — فعّل خدمة الموقع'); return; } MSQ.near = null; renderMosques(); await mqLoadNear(); renderMosques(); }
  };
  if (MSQ.pos && MSQ.near === null) mqLoadNear().then(() => S.route.name === 'mosques' && renderMosques());
}
function msqOpen(x) { MSQ.sel = x; MSQ.route = null; renderMosques(); mqRoute(); window.scrollTo(0, 0); }
async function mqRoute(quiet = false) {
  const x = MSQ.sel; if (!x || !MSQ.pos) return;
  if (mqDist(MSQ.pos, x) > 300000) { MSQ.route = null; mqDetail(); return; } // another country: no walking route
  if (!quiet) { MSQ.route = 'loading'; mqDetail(); }
  try { const j = await api('mosque_route', { flat: MSQ.pos.lat.toFixed(5), flng: MSQ.pos.lng.toFixed(5), tlat: x.lat, tlng: x.lng, mode: MSQ.mode }); if (MSQ.sel !== x) return; if (j.ok || !quiet) MSQ.route = j.ok ? j : null; }
  catch { if (!quiet) MSQ.route = null; }
  if (!quiet) mqDetail();
}
/** the next prayer of the day, for «يُؤذَّن للعصر بعد …» */
function mqNextAdhan() { try { const n = nextPrayer(); if (!n) return ''; return n.left > 0 && n.left < 3 * 3600 ? `يُؤذَّن ل${n.p.name} بعد ${mqMin(n.left)}` : ''; } catch { return ''; } }
function mqDetail() {
  const v = $('#mosquesView'), x = MSQ.sel; if (!v || !x) return;
  const d = MSQ.pos ? mqDist(MSQ.pos, x) : null, r = MSQ.route && MSQ.route !== 'loading' ? MSQ.route : null;
  const saved = mqSaved().some(y => y.id === x.id), far = d != null && d > 300000;
  const dur = r ? r.dur : d != null ? (MSQ.mode === 'foot' ? mqWalk(d) : mqCar(d)) : 0, dist = r ? r.dist : d;
  const arrive = dur ? mqClock(dur) : '';
  const step = r && r.steps && r.steps[1];
  v.innerHTML = `<div class="bh-map tall" id="mqMap"><button type="button" class="bh-back" id="mqBack" aria-label="رجوع">${icon('chev-r')}</button>
      ${step ? `<div class="bh-step"><span class="bh-step-i">${mqArrow(mqDeg(step))}</span><span><b>${mqKm(r.steps[0].dist)}</b><small>${esc(mqSay(step))}</small></span></div>` : ''}</div>
    <div class="bh-sheet bh-det">
      <div class="bh-dh"><div><b>${esc(mqName(x))}</b><small>${esc([mqPlace(x), mqNextAdhan()].filter(Boolean).join(' · '))}</small></div><button type="button" class="chip icon-only${saved ? ' on' : ''}" id="mqSave" aria-label="حفظ">${icon(saved ? 'star-f' : 'star')}</button></div>
      ${far ? `<p class="bh-far">يبعد عنك ${mqKm(d)} — افتح الخريطة لمعرفة الطريق إليه</p>` : `<div class="bh-modes"><button type="button" data-mode="foot" class="${MSQ.mode === 'foot' ? 'on' : ''}">${icon('walk')}مشيًا</button><button type="button" data-mode="car" class="${MSQ.mode === 'car' ? 'on' : ''}">${icon('car')}بالسيارة</button></div>
      <div class="bh-stats"><div><b>${dur ? mqMin(dur) : '—'}</b><small>المدة</small></div><div><b>${dist != null ? mqKm(dist) : '—'}</b><small>المسافة</small></div><div><b>${arrive || '—'}</b><small>الوصول</small></div></div>
      ${MSQ.route === 'loading' ? '<p class="bh-wait">جارٍ رسم الطريق…</p>' : ''}`}
      <div class="bh-acts"><button type="button" class="btn gold" id="mqGo"${far || !MSQ.pos ? ' disabled' : ''}>${icon('nav')}<span>ابدأ الاتجاهات</span></button><button type="button" class="btn ghost icon-only" id="mqShare" aria-label="مشاركة">${icon('share')}</button></div>
      ${r && r.steps && r.steps.length > 2 ? `<details class="bh-steps"><summary><span>خطوات الطريق</span> <span dir="ltr">(${toArabicNum(r.steps.length)})</span></summary><ol>${r.steps.map(s => `<li><span>${esc(mqSay(s))}</span><small>${s.dist ? mqKm(s.dist) : ''}</small></li>`).join('')}</ol></details>` : ''}
    </div>`;
  mqMap();
  v.onclick = e => {
    if (e.target.closest('#mqBack')) { MSQ.sel = null; MSQ.route = null; renderMosques(); return; }
    const md = e.target.closest('[data-mode]'); if (md && md.dataset.mode !== MSQ.mode) { MSQ.mode = md.dataset.mode; mqRoute(); return; }
    if (e.target.closest('#mqSave')) { const l = mqSaved().filter(y => y.id !== x.id); if (!saved) l.unshift({ id: x.id, name: x.name, area: x.area, lat: x.lat, lng: x.lng }); store.set('bzMosqSaved', l.slice(0, 50)); toast(saved ? 'أُزيل من المحفوظة' : 'حُفظ المسجد'); mqDetail(); return; }
    if (e.target.closest('#mqGo')) { mqNav(); return; }
    if (e.target.closest('#mqShare')) share({ title: mqName(x), text: `${mqName(x)}${mqPlace(x) ? ' — ' + mqPlace(x) : ''}`, url: `https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lng}` });
  };
}
/* ---- «ابدأ الاتجاهات»: the way shown inside the page, as in Google Maps — the map follows you, the next turn at the top
   with the metres left to it along the road, the time left and the arrival (no voice) ---- */
const NAV = { on: false, watch: 0, off: 0, map: null, me: null, busy: false, along: 0, tk: null, follow: true };
/** a turn arrow (its own drawing, turned by the step's angle — never mirrored in Arabic) */
const mqArrow = deg => `<svg viewBox="-1 -1 2 2" width="30" height="30" aria-hidden="true"><path transform="rotate(${deg})" d="M0 -.92 L.68 -.12 L.24 -.12 L.24 .84 L-.24 .84 L-.24 -.12 L-.68 -.12 Z" fill="currentColor"/></svg>`;
/** where you are along the way: metres gone along the line, and how far off it */
function mqTrack(r) {
  const line = r.line, cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + mqDist({ lat: line[i - 1][1], lng: line[i - 1][0] }, { lat: line[i][1], lng: line[i][0] }));
  const at = []; let from = 0;
  for (const s of r.steps) { let best = from, bd = Infinity; for (let i = from; i < line.length; i++) { const d = mqDist({ lat: line[i][1], lng: line[i][0] }, s); if (d < bd) { bd = d; best = i; } } at.push(best); from = best; }
  const place = p => {
    const kx = Math.cos(p.lat * Math.PI / 180) * 111320, ky = 110540; let along = 0, off = Infinity;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], ax = (a[0] - p.lng) * kx, ay = (a[1] - p.lat) * ky, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < off) { off = d; along = cum[i] + t * (cum[i + 1] - cum[i]); }
    }
    return { along, off };
  };
  const ahead = g => { for (let i = 1; i < at.length; i++) if (cum[Math.min(at[i], cum.length - 1)] > g + 3) return i; return at.length - 1; };
  return { cum, at, place, ahead, total: cum[cum.length - 1] || r.dist || 0 };
}
function mqNavLine(p) {
  const r = MSQ.route; if (!NAV.map || !r) return;
  const src = NAV.map.getSource('bhroute'), lead = NAV.map.getSource('bhlead');
  if (src) src.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.line } });
  if (lead && p && r.line.length) lead.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: [[p.lng, p.lat], r.line[0]] } });
}
function mqNav() {
  const x = MSQ.sel, r = MSQ.route; if (!x || !r || r === 'loading' || !r.steps) return;
  NAV.on = true; NAV.off = 0; NAV.tk = mqTrack(r); NAV.along = NAV.tk.place(MSQ.pos).along; NAV.follow = true;
  const T = (window.BZL && window.BZL.T) || (q => q);
  document.body.insertAdjacentHTML('beforeend', `<div class="bh-nav" id="mqNav">
    <div class="mqn-map" id="mqnMap"></div>
    <div class="mqn-top"><span class="mqn-arrow" id="mqnArrow"></span><span class="mqn-t"><b id="mqnDist"></b><small id="mqnText"></small></span></div>
    <div class="mqn-bottom"><button type="button" class="mqn-btn" id="mqnStop" aria-label="${T('إنهاء')}">${icon('close')}</button>
      <div class="mqn-eta"><b id="mqnLeft"></b><small id="mqnInfo"></small></div>
      <button type="button" class="mqn-btn" id="mqnCenter" aria-label="${T('تحديد موقعي')}">${icon('locate')}</button></div></div>`);
  document.documentElement.classList.add('bh-nav-on');
  $('#mqnStop').onclick = mqNavStop;
  $('#mqnCenter').onclick = () => { NAV.follow = true; if (NAV.map && MSQ.pos) NAV.map.easeTo({ center: [MSQ.pos.lng, MSQ.pos.lat], zoom: 17, pitch: 45, duration: 600 }); };
  try {
    NAV.map = new maplibregl.Map({ container: 'mqnMap', style: `https://tiles.openfreemap.org/styles/${mqDark() ? 'dark' : 'positron'}`, center: [MSQ.pos.lng, MSQ.pos.lat], zoom: 17, pitch: 45 });
    NAV.map.on('dragstart', () => { NAV.follow = false; });
    NAV.map.on('load', () => {
      mqRecolor(NAV.map);
      NAV.map.addSource('bhroute', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: r.line } } });
      NAV.map.addSource('bhlead', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[MSQ.pos.lng, MSQ.pos.lat], r.line[0]] } } });
      NAV.map.addLayer({ id: 'rc', type: 'line', source: 'bhroute', paint: { 'line-color': '#6fb3ff', 'line-width': 16, 'line-opacity': .28 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      NAV.map.addLayer({ id: 'rl', type: 'line', source: 'bhroute', paint: { 'line-color': '#4d9dff', 'line-width': 7 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      NAV.map.addLayer({ id: 'rlead', type: 'line', source: 'bhlead', paint: { 'line-color': '#4d9dff', 'line-width': 4, 'line-dasharray': [0.5, 2] }, layout: { 'line-cap': 'round' } });
    });
    const me = document.createElement('div'); me.className = 'bh-me nav'; NAV.me = new maplibregl.Marker({ element: me }).setLngLat([MSQ.pos.lng, MSQ.pos.lat]).addTo(NAV.map);
    new maplibregl.Marker({ element: mqPinEl(true) }).setLngLat([x.lng, x.lat]).addTo(NAV.map);
  } catch {}
  mqNavDraw();
  NAV.watch = navigator.geolocation ? navigator.geolocation.watchPosition(p => { if (p.coords.accuracy > 80) return; mqNavMove({ lat: p.coords.latitude, lng: p.coords.longitude, hd: p.coords.heading }); }, () => {}, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 }) : 0;
}
function mqNavStop() {
  NAV.on = false; if (NAV.watch) navigator.geolocation.clearWatch(NAV.watch); NAV.watch = 0;
  if (NAV.map) { NAV.map.remove(); NAV.map = null; }
  const n = $('#mqNav'); n && n.remove(); document.documentElement.classList.remove('bh-nav-on');
}
function mqNavDraw() {
  const r = MSQ.route, tk = NAV.tk; if (!r || !tk) return;
  const i = tk.ahead(NAV.along), st = r.steps[i] || r.steps[r.steps.length - 1];
  const toTurn = Math.max(0, tk.cum[Math.min(tk.at[i], tk.cum.length - 1)] - NAV.along), left = Math.max(0, tk.total - NAV.along);
  const secs = r.dist ? r.dur * left / r.dist : left / (MSQ.mode === 'foot' ? 1.3 : 7);
  $('#mqnDist').textContent = mqKm(toTurn); $('#mqnText').textContent = mqSay(st);
  $('#mqnArrow').innerHTML = st.type === 'arrive' ? icon('mosque') : mqArrow(mqDeg(st));
  $('#mqnLeft').textContent = mqMin(secs);
  $('#mqnInfo').textContent = `${mqKm(left)} · ${mqClock(secs)}`;
}
async function mqNavMove(p) {
  if (!NAV.on) return;
  MSQ.pos = { lat: p.lat, lng: p.lng };
  const x = MSQ.sel, T = (window.BZL && window.BZL.T) || (q => q);
  if (NAV.me) NAV.me.setLngLat([p.lng, p.lat]);
  if (NAV.map && NAV.follow) NAV.map.easeTo({ center: [p.lng, p.lat], bearing: p.hd != null && !isNaN(p.hd) ? p.hd : NAV.map.getBearing(), duration: 900 });
  mqNavLine(p);
  if (mqDist(p, x) < 25) { $('#mqnText').textContent = T('وصلت إلى المسجد'); $('#mqnDist').textContent = ''; $('#mqnArrow').innerHTML = icon('mosque'); setTimeout(mqNavStop, 6000); NAV.on = false; return; }
  const at = NAV.tk.place(p);
  // never backwards by GPS jitter (a few metres), but a real step back is followed
  if (at.along > NAV.along || NAV.along - at.along > 30) NAV.along = at.along;
  // off the way for two fixes: the way again from here
  if (at.off > (MSQ.mode === 'foot' ? 40 : 70)) {
    if (++NAV.off >= 2 && !NAV.busy) { NAV.busy = true; await mqRoute(true); NAV.busy = false; NAV.off = 0; if (MSQ.route && MSQ.route.steps) { NAV.tk = mqTrack(MSQ.route); NAV.along = 0; mqNavLine(p); } }
  } else NAV.off = 0;
  mqNavDraw();
}
/** home: «أقرب مسجد · مسجد … · ٥ د مشيًا» under the date (only when the place is known by GPS) */
async function mqHome() {
  const el = $('#hqMosque'); if (!el || !sec('mosques')) return;
  if (store.get('bzHomeMosque', '1') === '0') { el.hidden = true; return; }
  const p = MSQ.pos || (S.loc && S.loc.lat != null && S.loc.by === 'gps' ? { lat: S.loc.lat, lng: S.loc.lon } : store.get('bzMosqPos', null));
  if (!p) { el.hidden = true; return; }
  MSQ.pos = MSQ.pos || p;
  if (MSQ.near === null) await mqLoadNear();
  const mi = mqMine(), mm = mi && mqDist(p, mi) < 6000 ? { ...mi, d: mqDist(p, mi) } : null, n = mm || mqList()[0];
  if (!n || MSQ.tab !== 'near') { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<span class="hm-ic">${icon('mosque')}</span><span>${mm ? 'مسجدي' : 'أقرب مسجد'}</span><b>${esc(mqName(n))}</b><span class="hm-w">${icon('walk')}${mqMin(mqWalk(n.d))}</span>${icon('chev-l')}`;
  el.onclick = () => go('mosques');
}


})();
