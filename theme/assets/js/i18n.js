/* Bawazir Library — the site's language.
   The first visit follows the browser's language (English when it isn't one of ours); the visitor can change it from
   the menu. Texts are written in Arabic in the page and the scripts; this file swaps every Arabic text it knows (from
   assets/i18n/<code>.json: Arabic → translation) as it appears on the page, so nothing else has to know about languages.
   The Quran, adhkar, tafsir and what people write in the community stay as they are. */
(() => {
  'use strict';
  const ALL = [['ar', 'العربية'], ['en', 'English'], ['ur', 'اردو'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['id', 'Bahasa Indonesia'], ['tr', 'Türkçe'], ['fr', 'Français'], ['ms', 'Bahasa Melayu'], ['fa', 'فارسی'], ['ru', 'Русский']];
  const CODES = ALL.map(x => x[0]);
  const RTL = ['ar', 'ur', 'fa'];
  const KEY = 'bzLang';
  const cfg = window.BZ_I18N || {};
  const pick = () => {
    try { const s = localStorage.getItem(KEY); if (CODES.includes(s)) return s; } catch {}
    const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'ar']).map(x => String(x).toLowerCase().split(/[-_]/)[0]).map(x => x === 'in' ? 'id' : x);
    return list.find(x => CODES.includes(x)) || 'en';
  };
  const code = pick();
  const root = document.documentElement;
  root.lang = code; root.dir = RTL.includes(code) ? 'rtl' : 'ltr';
  root.classList.add('lang-' + code);
  if (!RTL.includes(code)) root.classList.add('ltr');

  const AR = /[؀-ۿ]/;
  const AR_DIG = /[٠-٩]/g;
  const DIGITS = code === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : (code === 'fa' || code === 'ur') ? '۰۱۲۳۴۵۶۷۸۹' : '0123456789';
  const digits = v => String(v).replace(/\d/g, d => DIGITS[d]);
  const norm = s => s.replace(/\s+/g, ' ').trim();
  let table = new Map(), pats = [];

  /** The text in the visitor's language; {0}, {1}… are replaced by the arguments (Arabic ones translated too). */
  function T(s, ...a) {
    let r = code === 'ar' ? s : (table.get(norm(s)) ?? s);
    const sur = s.includes('سور');
    a.forEach((v, i) => { r = r.split('{' + i + '}').join(typeof v === 'string' ? word(v, sur) : digits(v)); });
    return r;
  }
  /** An Arabic word in the visitor's language; [sur]: inside «سورة …», where «الفجر» is the surah, not the prayer. */
  const word = (v, sur) => { if (code === 'ar' || !AR.test(v)) return v; const t = (sur ? table.get('surah:' + norm(v)) : undefined) ?? table.get(norm(v)); return t ?? v.replace(AR_DIG, d => DIGITS['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]); };

  function load(obj) {
    table = new Map(); pats = [];
    for (const [k, v] of Object.entries(obj || {})) {
      const n = norm(k); if (!table.has(n)) table.set(n, v);
      if (!/\{\d\}/.test(n)) continue;
      const lit = n.replace(/\{\d\}/g, ' ').trim();
      const letters = (lit.match(/[ء-ي]/g) || []).length;
      if (!letters) continue;
      const parts = n.split(/(\{\d\})/); const order = [];
      const rx = parts.map(p => { const m = /^\{(\d)\}$/.exec(p); if (m) { order.push(+m[1]); return '(.*?)'; } return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('');
      const hint = lit.split(' ').sort((a, b) => b.length - a.length)[0];
      pats.push({ rx: new RegExp('^' + rx + '$'), order, v, hint, letters, sur: n.includes('سور') });
    }
    pats.sort((a, b) => b.letters - a.letters);
  }

  /* ---- names: the reciters' names in Latin letters (the dashboard's English name when there is one) ---- */
  const WORDS = {
    'الشيخ': 'Sheikh', 'بن': 'bin', 'ابن': 'ibn', 'آل': 'Al', 'أبو': 'Abu', 'ابو': 'Abu', 'د.': 'Dr.', 'أ.د.': 'Prof.',
    'عبدالله': 'Abdullah', 'عبدالرحمن': 'Abdulrahman', 'عبدالرحيم': 'Abdulrahim', 'عبدالملك': 'Abdulmalik', 'عبدالعزيز': 'Abdulaziz', 'عبدالمحسن': 'Abdulmohsen',
    'عبدالباسط': 'Abdul Basit', 'عبدالصمد': 'Abdul Samad', 'عبدالودود': 'Abdulwadood', 'عبدالكريم': 'Abdulkarim', 'عبدالرشيد': 'Abdulrashid', 'عبدالولي': 'Abdulwali',
    'عبدالباري': 'Abdulbari', 'عبدالهادي': 'Abdulhadi', 'عبدالمجيد': 'Abdulmajid', 'عبدالإله': 'Abdulilah', 'عبدالمنعم': 'Abdulmunim', 'عبداللطيف': 'Abdullatif',
    'محمد': 'Muhammad', 'أحمد': 'Ahmad', 'احمد': 'Ahmad', 'محمود': 'Mahmoud', 'علي': 'Ali', 'عمر': 'Omar', 'عثمان': 'Othman', 'خالد': 'Khalid', 'سالم': 'Salim',
    'سعود': 'Saud', 'سعد': 'Saad', 'فهد': 'Fahd', 'فيصل': 'Faisal', 'ماهر': 'Maher', 'ياسر': 'Yasser', 'ناصر': 'Nasser', 'بدر': 'Badr', 'سامر': 'Samer', 'هزاع': 'Hazza',
    'مشاري': 'Mishary', 'راشد': 'Rashid', 'حمد': 'Hamad', 'إبراهيم': 'Ibrahim', 'ابراهيم': 'Ibrahim', 'يوسف': 'Yousef', 'صالح': 'Salih', 'صلاح': 'Salah', 'حسن': 'Hassan',
    'حسين': 'Hussain', 'إدريس': 'Idris', 'ادريس': 'Idris', 'أبكر': 'Abkar', 'هاني': 'Hani', 'هيثم': 'Haitham', 'منصور': 'Mansour', 'ضياء': 'Diaa', 'الدين': 'Al-Din',
    'عبادة': 'Obada', 'جابر': 'Jaber', 'باوزير': 'Bawazir', 'أيوب': 'Ayyub', 'ايوب': 'Ayyub', 'صديق': 'Siddiq', 'خليل': 'Khalil', 'رعد': 'Raad', 'وديع': 'Wadee', 'بندر': 'Bandar',
    'توفيق': 'Tawfiq', 'أسامة': 'Usama', 'اسامة': 'Usama', 'الوليد': 'Al-Waleed', 'وليد': 'Waleed', 'طارق': 'Tariq', 'زكريا': 'Zakariya', 'يحيى': 'Yahya', 'موسى': 'Musa',
    'عيسى': 'Isa', 'هشام': 'Hisham', 'عادل': 'Adel', 'ماجد': 'Majid', 'نايف': 'Naif', 'تركي': 'Turki', 'سلمان': 'Salman', 'سليمان': 'Sulaiman', 'مصطفى': 'Mustafa',
    'إسماعيل': 'Ismail', 'اسماعيل': 'Ismail', 'شريف': 'Sharif', 'أنس': 'Anas', 'انس': 'Anas', 'معاذ': 'Muadh', 'حاتم': 'Hatem', 'نبيل': 'Nabil', 'جمال': 'Jamal', 'كمال': 'Kamal',
    'رامي': 'Rami', 'فارس': 'Fares', 'مبارك': 'Mubarak', 'عامر': 'Amer', 'عمار': 'Ammar', 'ياسين': 'Yaseen', 'إسلام': 'Islam', 'عبدالرزاق': 'Abdulrazzaq',
    'العفاسي': 'Alafasy', 'الدوسري': 'Al-Dosari', 'الغامدي': 'Al-Ghamdi', 'الشريم': 'Al-Shuraim', 'السديس': 'Al-Sudais', 'القحطاني': 'Al-Qahtani', 'العجمي': 'Al-Ajmi',
    'الحذيفي': 'Al-Hudhaifi', 'المنشاوي': 'Al-Minshawi', 'الحصري': 'Al-Husary', 'الطبلاوي': 'Al-Tablawi', 'البنا': 'Al-Banna', 'الشاطري': 'Al-Shatri', 'الجهني': 'Al-Juhany',
    'المعيقلي': 'Al-Muaiqly', 'القطامي': 'Al-Qatami', 'البلوشي': 'Al-Balushi', 'الخلف': 'Al-Khalaf', 'التركي': 'Al-Turki', 'الشهري': 'Al-Shahri', 'الزهراني': 'Al-Zahrani',
    'العمري': 'Al-Omari', 'الحربي': 'Al-Harbi', 'المطيري': 'Al-Mutairi', 'العتيبي': 'Al-Otaibi', 'الشمري': 'Al-Shammari', 'الكردي': 'Al-Kurdi', 'الكلباني': 'Al-Kalbani',
    'اللحيدان': 'Al-Luhaidan', 'المحيسني': 'Al-Muhaisni', 'الراجح': 'Al-Rajeh', 'الخضير': 'Al-Khudair', 'المالكي': 'Al-Maliki', 'اليمني': 'Al-Yamani', 'الصايغ': 'Al-Sayegh',
    'البدير': 'Al-Budair', 'القاسم': 'Al-Qasim', 'الثبيتي': 'Al-Thubaiti', 'خياط': 'Khayyat', 'بليلة': 'Baleela', 'غزاوي': 'Ghazzawi', 'الشمسان': 'Al-Shamsan',
    'المهنا': 'Al-Muhanna', 'البعيجان': 'Al-Buayjan', 'القرافي': 'Al-Qarafi', 'المغامسي': 'Al-Maghamsi', 'برهجي': 'Barhaji', 'الفقيه': 'Al-Faqih', 'مسعد': 'Mossad',
    'الحمدان': 'Al-Hamdan', 'الرفاعي': 'Al-Rifai', 'النعيمي': 'Al-Nuaimi', 'الأحمد': 'Al-Ahmad', 'الجبري': 'Al-Jabri', 'العريفي': 'Al-Arifi', 'الشثري': 'Al-Shathri', 'حمزة': 'Hamza', 'طاهر': 'Taher', 'طالب': 'Talib', 'لؤي': 'Luay', 'شيرزاد': 'Shirzad', 'عباد': 'Abbad', 'حميد': 'Hamid', 'السالمي': 'Al-Salmi', 'العثمان': 'Al-Othman', 'الأركاني': 'Al-Arkani', 'نادر': 'Nader', 'رشيد': 'Rashid', 'عبيد': 'Obaid', 'سهل': 'Sahl', 'ياسين': 'Yaseen', 'الجنيد': 'Al-Junaid', 'المزروعي': 'Al-Mazrouei', 'الدغريري': 'Al-Daghriri',
  };
  const LET = { 'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'a', 'ء': '', 'ؤ': 'u', 'ئ': 'i', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r',
    'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ة': 'a',
    'و': 'w', 'ي': 'y', 'ى': 'a' };
  const VOW = 'اويىأإآة';
  const cap = w => w ? w[0].toUpperCase() + w.slice(1) : w;
  function latinWord(w) {
    const bare = w.replace(/[\u064B-\u0652\u0670ـ]/g, '');
    if (WORDS[w]) return WORDS[w];
    if (WORDS[bare]) return WORDS[bare];
    if (/^ال/.test(bare) && bare.length > 3) return 'Al-' + cap(latinWord(bare.slice(2)));
    if (/^عبد/.test(bare) && bare.length > 4) return 'Abdul' + latinWord(bare.slice(3)).toLowerCase().replace(/^al-/, '');
    const a = [...bare]; let out = '';
    a.forEach((c, i) => {
      const l = LET[c]; if (l == null) { out += c; return; }
      if (c === 'و') out += i === 0 ? 'w' : 'o';               // a long vowel inside a word
      else if (c === 'ي') out += i === 0 ? 'y' : 'i';
      else {
        out += l;
        // the short «a» the script doesn't write, between two consonants (not before the last letter)
        const n = a[i + 1]; if (i === 0 && n && !VOW.includes(n) && a.length > 2) out += 'a';
      }
    });
    return cap(out.replace(/a{2,}/g, 'a'));
  }
  /** An Arabic name in Latin letters: known words from the list, the rest letter by letter. */
  const latin = name => String(name).trim().split(/\s+/).map(latinWord).join(' ').trim();
  const NAME_LANG = !['ar', 'ur', 'fa'].includes(code);
  /** Registers the names in the site's data, with the dashboard's English name when there is one. */
  function addNames(list) {
    if (!NAME_LANG) return;
    const sh = (table.get('الشيخ') || 'Sheikh').trim();
    for (const [ar, en] of list) {
      if (!ar || !AR.test(ar)) continue;
      const full = norm(ar), short = full.replace(/^الشيخ\s+/, ''), e = (en || '').trim() || latin(full), eShort = e.replace(/^(Sheikh|Шейх|Syekh|Syeikh|Şeyh|Cheikh)\s+/i, '');
      if (!table.has(full)) table.set(full, /^الشيخ\s/.test(full) && !/^(Sheikh|Шейх|Syekh|Syeikh|Şeyh|Cheikh)\s/i.test(e) ? sh + ' ' + e : e);
      if (!table.has(short)) table.set(short, eShort);
      if (!table.has('الشيخ ' + short)) table.set('الشيخ ' + short, sh + ' ' + eShort);
    }
    if (obs) walk(document.body);
  }
  /** A text of the page in the visitor's language, or null when it isn't one we know. */
  function lookup(text) {
    const n = norm(text); if (!n || !AR.test(n)) return null;
    const t = table.get(n); if (t != null) return t;
    // «12. الكهف», «٣ - الفجر»: a number before a known name
    const nm = /^([\d٠-٩]+\s*[.\-–·:]?\s*)(.+)$/.exec(n);
    if (nm && table.has(nm[2])) return word(nm[1]) + table.get(nm[2]);
    for (const p of pats) {
      if (!n.includes(p.hint)) continue;
      const m = p.rx.exec(n); if (!m) continue;
      const args = []; let ok = true;
      p.order.forEach((ix, j) => {
        const a = m[j + 1];
        if (AR.test(a) && !/^[\d٠-٩.,٫]+$/.test(a.trim()) && !table.has(norm(a)) && !(p.sur && table.has('surah:' + norm(a)))) {
          // one unknown word (someone's name) inside a known sentence is fine; anything longer is content, left as it is
          if (p.letters < 6 || a.length > 24 || /\s/.test(a.trim())) ok = false;
        }
        args[ix] = word(a, p.sur);
      });
      if (!ok) continue;
      let r = p.v; args.forEach((a, i) => { r = r.split('{' + i + '}').join(a); });
      return r;
    }
    // «الشيخ …» with a name we haven't met: written in Latin letters
    if (NAME_LANG && /^الشيخ\s/.test(n)) { const rest = n.replace(/^الشيخ\s+/, ''), ws = rest.split(' ');
      if (ws.length >= 2 && ws.length <= 6 && ws.every(w => /^[\u0621-\u064A\u064B-\u0652.]+$/.test(w))) return (table.get('الشيخ') || 'Sheikh').trim() + ' ' + latin(rest); }
    return null;
  }
  const SKIP = 'script,style,textarea,svg,code,pre,[data-notr],.cm-text,.cm-body,.tafsir-ayah,.rd-ayah,.cm-ayah-t,.tf-text,.qpc,.mp-page,.mushaf-page,.dk-text,.zk-text';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip'];
  const done = new WeakMap();
  function fixText(node) {
    const v = node.nodeValue; if (!v || done.get(node) === v || !AR.test(v)) return;
    const el = node.parentElement; if (el && el.closest(SKIP)) return;
    const t = lookup(v);
    if (t != null) { const lead = /^\s*/.exec(v)[0], tail = /\s*$/.exec(v)[0]; const nv = lead + t + tail; done.set(node, nv); node.nodeValue = nv; }
    else if (code !== 'ar' && AR_DIG.test(v) && !AR.test(v.replace(AR_DIG, ''))) { const nv = v.replace(AR_DIG, d => DIGITS['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]); done.set(node, nv); node.nodeValue = nv; }
    else done.set(node, v);
  }
  function fixAttrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a); if (!v || !AR.test(v)) continue;
      const t = lookup(v); if (t != null) el.setAttribute(a, t);
    }
  }
  function walk(n) {
    if (n.nodeType === 3) return fixText(n);
    if (n.nodeType !== 1 || n.closest(SKIP)) return;
    fixAttrs(n);
    n.querySelectorAll('[placeholder],[title],[aria-label],[alt],[data-tip]').forEach(e => { if (!e.closest(SKIP)) fixAttrs(e); });
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let x = w.nextNode(); x; x = w.nextNode()) fixText(x);
  }
  let obs = null;
  function start() {
    walk(document.body);
    if (document.title && AR.test(document.title)) { const t = lookup(document.title); if (t) document.title = t; }
    obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') fixText(m.target);
        else if (m.type === 'attributes') fixAttrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  const show = () => root.classList.remove('i18n-wait');
  let ready;
  if (code === 'ar') ready = Promise.resolve();
  else {
    root.classList.add('i18n-wait');
    const url = (cfg.base || '') + code + '.json?v=' + encodeURIComponent(cfg.v || '');
    ready = Promise.race([
      fetch(url, { cache: 'force-cache' }).then(r => r.ok ? r.json() : {}).then(load).catch(() => {}),
      new Promise(r => setTimeout(r, 4000)),
    ]).then(() => new Promise(r => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()))
      .then(() => { try { start(); } catch (e) { console.warn(e); } show(); });
    setTimeout(show, 5000);
  }

  /** Saves the choice and loads the page again in that language. */
  function set(c) { if (!CODES.includes(c) || c === code) return; try { localStorage.setItem(KEY, c); } catch {} location.reload(); }
  const loc = code === 'ar' ? 'ar-EG' : code;
  window.BZL = { code, all: ALL, latin, addNames, rtl: RTL.includes(code), ar: code === 'ar', T, digits, set, ready, loc, lookup, translate: walk,
    /** The locale for Intl in this language, with the given Unicode extension (e.g. 'ca-islamic-umalqura'). */
    intl: ext => (code === 'ar' ? 'ar-SA' : code) + (ext ? '-u-' + ext : '') };
})();
