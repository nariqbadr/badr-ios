/* Bawazir Library — dashboard v2 */
(() => {
'use strict';
const C = window.BZD || {};
const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const icon = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const clone = o => JSON.parse(JSON.stringify(o));
const uid = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const ERR = {
  view_only: 'أنت داخل حساب شخص آخر للمشاهدة فقط — لا يُحفظ أي تعديل. ارجع لحسابك من الشريط أعلى الصفحة.',
  unauthorized: 'انتهت الجلسة. سجّل الدخول مرة أخرى.', csrf: 'انتهت صلاحية الصفحة. حدّث الصفحة وحاول مجددًا.', forbidden: 'ليس لديك صلاحية لهذا الإجراء.',
  invalid_login: 'اسم المستخدم أو كلمة المرور غير صحيحة.', locked: 'محاولات كثيرة خاطئة. حاول بعد قليل.', setup_required: 'لم يُنشأ حساب المالك بعد.',
  mail_not_ready: 'إرسال البريد غير مفعّل بعد — اضبطه من «المجتمع ← إعدادات المجتمع والبريد»، أو استخدم طريقة ووردبريس.', mail_failed: 'تعذّر إرسال البريد الآن — حاول بعد قليل.', too_many: 'محاولات كثيرة — انتظر قليلًا ثم حاول مجددًا.', bad_code: 'رمز التحقق غير صحيح.', code_expired: 'انتهت صلاحية الرمز — اطلب رمزًا جديدًا.', bad_email: 'البريد غير صحيح.',
  password_too_short: 'كلمة المرور يجب ألا تقل عن 8 أحرف.', wrong_password: 'كلمة المرور الحالية غير صحيحة.', bad_username: 'اسم المستخدم من 3 إلى 40 حرفًا، بدون مسافات.',
  username_taken: 'اسم المستخدم مستخدم بالفعل.', missing_fields: 'أكمل الحقول المطلوبة.', wp_admin_required: 'يجب تسجيل الدخول إلى ووردبريس كمدير أولًا.',
  file_too_large: 'حجم الملف أكبر من المسموح على الاستضافة.', type_not_allowed: 'نوع الملف غير مسموح.', upload_failed: 'فشل رفع الملف.', move_failed: 'تعذّر حفظ الملف على السيرفر.',
  conflict: 'عدّل عضو آخر نفس القسم الآن — حُدّثت البيانات، أعد المحاولة.', write_failed: 'تعذّر الحفظ على السيرفر (صلاحيات الملفات).',
  push_not_configured: 'أضف App ID ومفتاح API الخاص بـ OneSignal أولًا.', push_api_error: 'رفضت OneSignal الإرسال — راجع المفاتيح.', push_text_required: 'اكتب العنوان والرسالة.',
  bad_app_id: 'صيغة App ID غير صحيحة.', backup_failed: 'تعذّر إنشاء النسخة.', restore_failed: 'تعذّرت الاستعادة.', invalid_backup: 'الملف ليس نسخة احتياطية صالحة.',
  network: 'تعذّر الاتصال بالسيرفر. تحقق من الإنترنت.', bad_response: 'استجابة غير متوقعة من السيرفر.', user_not_found: 'الحساب غير موجود.', nothing_to_save: 'لا توجد تغييرات للحفظ.',
};
const errMsg = e => ERR[e && e.code] || (e && e.message) || 'حدث خطأ غير متوقع.';
const D = { user: null, csrf: '', content: null, revs: {}, audit: [], env: {}, staff: [], pending: 0, route: 'overview', arg: '', stats: null, statsAt: 0, permLabels: {}, roles: {}, rolePerms: {}, timer: 0, ui: {} };
const can = p => !!D.user && D.user.perms.includes(p);

/* ------------------------------------------------------------------ api */
class ApiError extends Error { constructor(code, data) { super(code); this.code = code; this.data = data; } }
async function api(action, { method = 'GET', query = {}, form = null, json = null } = {}) {
  const url = new URL(C.ajax, location.href);
  url.searchParams.set('action', 'bz'); url.searchParams.set('do', action);
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  const opts = { method, credentials: 'same-origin', cache: 'no-store', headers: {} };
  if (D.csrf) opts.headers['X-BZ-CSRF'] = D.csrf;
  if (form) { const fd = form instanceof FormData ? form : Object.entries(form).reduce((f, [k, v]) => (f.append(k, v), f), new FormData()); opts.body = fd; opts.method = 'POST'; }
  if (json) { opts.body = JSON.stringify(json); opts.headers['Content-Type'] = 'application/json'; opts.method = 'POST'; }
  let r, j;
  try { r = await fetch(url, opts); } catch { throw new ApiError('network'); }
  try { j = await r.json(); } catch { throw new ApiError('bad_response'); }
  if (!r.ok || (j && j.ok === false)) {
    const code = (j && j.error) || 'bad_response';
    if (code === 'unauthorized' && action !== 'auth_status') { renderLogin(ERR.unauthorized); }
    throw new ApiError(code, j);
  }
  return j;
}
function uploadFile(file, kind, onProgress) {
  // a sound file larger than the host's upload limit goes in pieces (like video recitations), so a long M4A/MP3 still gets in
  const max = Number(D.env && D.env.maxUpload) || 0;
  if (kind === 'audio' && max && file.size > max - 256 * 1024) return uploadPieces(file, kind, onProgress, max);
  return new Promise((resolve, reject) => {
    const url = new URL(C.ajax, location.href); url.searchParams.set('action', 'bz'); url.searchParams.set('do', 'upload');
    const fd = new FormData(); fd.append('file', file); fd.append('kind', kind);
    const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('X-BZ-CSRF', D.csrf); x.withCredentials = true;
    x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch {} if (x.status >= 200 && x.status < 300 && j && j.ok) resolve(j); else reject(new ApiError((j && j.error) || (x.status === 413 ? 'file_too_large' : 'upload_failed'), j)); };
    x.onerror = () => reject(new ApiError('network'));
    x.send(fd);
  });
}

async function uploadPieces(file, kind, onProgress, max) {
  const CH = Math.max(256 * 1024, Math.min(8 * 1024 * 1024, max - 256 * 1024));
  const n = Math.max(1, Math.ceil(file.size / CH));
  const uid = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const send = (blob, i) => new Promise((resolve, reject) => {
    const url = new URL(C.ajax, location.href); url.searchParams.set('action', 'bz'); url.searchParams.set('do', 'upload_chunk');
    const fd = new FormData(); fd.append('uid', uid); fd.append('i', i); fd.append('n', n); fd.append('kind', kind); fd.append('name', file.name); fd.append('chunk', blob, 'chunk');
    const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('X-BZ-CSRF', D.csrf); x.withCredentials = true;
    x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(Math.min(1, (i * CH + e.loaded) / file.size)); };
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch {} if (x.status >= 200 && x.status < 300 && j && j.ok) resolve(j); else reject(new ApiError((j && j.error) || (x.status === 413 ? 'file_too_large' : 'upload_failed'), j)); };
    x.onerror = () => reject(new ApiError('network'));
    x.send(fd);
  });
  for (let i = 0, tries = 0; i < n;) {
    try {
      const j = await send(file.slice(i * CH, Math.min(file.size, (i + 1) * CH)), i);
      if (j.done) { onProgress && onProgress(1); return j; }
      i = Number(j.next) || i + 1; tries = 0;
    } catch (e) {
      const nx = e.data && Number(e.data.next);
      if (e.code === 'chunk_order' && Number.isFinite(nx)) { i = nx; continue; }
      if (['type_not_allowed', 'file_too_large', 'unauthorized', 'csrf', 'forbidden', 'view_only'].includes(e.code) || ++tries >= 5) throw e;
      await new Promise(r => setTimeout(r, 1500 * tries));
    }
  }
  throw new ApiError('upload_failed');
}

/* ------------------------------------------------------------------ ui helpers */
function toast(msg, type = 'ok', ms = 3200) {
  const el = document.createElement('div'); el.className = `toast ${type}`; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), ms);
}
let modalResolve = null;
function openModal({ title, body = '', foot = '', size = '' }) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = body; $('#modalFoot').innerHTML = foot;
  const m = $('.modal'); m.className = 'modal' + (size ? ' ' + size : '');
  $('#modal').hidden = false;
  setTimeout(() => { const f = $('#modalBody input:not([type=hidden]):not([type=checkbox]),#modalBody textarea,#modalBody select'); f && f.focus(); }, 40);
  return m;
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; if (modalResolve) { modalResolve(false); modalResolve = null; } $$('audio').forEach(a => { if (!a.paused) a.pause(); }); }
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
$('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
function confirmBox(msg, { ok = 'تأكيد', danger = false, title = 'تأكيد' } = {}) {
  return new Promise(res => {
    openModal({ title, size: 'sm', body: `<p>${msg}</p>`, foot: `<button class="btn" data-close>إلغاء</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfOk">${esc(ok)}</button>` });
    modalResolve = res;
    $('#cfOk').onclick = () => { modalResolve = null; closeModal(); res(true); };
  });
}
async function busy(btn, fn) {
  if (!btn) return fn();
  const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
}
const NF = new Intl.NumberFormat('en');
const num = n => NF.format(Number(n) || 0);
const fmtDate = (s, time = false) => { const d = new Date(s); if (!s || isNaN(d)) return '—'; return new Intl.DateTimeFormat('ar', { numberingSystem: 'latn', year: 'numeric', month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(d); };
function ago(s) {
  const d = typeof s === 'number' ? s : (Date.now() - new Date(s).getTime()) / 1000;
  if (!Number.isFinite(d)) return '—';
  if (d < 60) return 'الآن'; if (d < 3600) return `قبل ${Math.round(d / 60)} د`; if (d < 86400) return `قبل ${Math.round(d / 3600)} س`;
  if (d < 86400 * 30) return `قبل ${Math.round(d / 86400)} يوم`; return fmtDate(new Date(Date.now() - d * 1000).toISOString());
}
const dur = s => { s = Math.round(Number(s) || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const size = b => { b = Number(b) || 0; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB'; return (b / 1073741824).toFixed(2) + ' GB'; };
function mediaUrl(u) { const raw = String(u || '').trim(); if (!raw) return ''; if (/^(https?:|data:|blob:)/i.test(raw)) return raw; try { return new URL(raw.replace(/^\.\//, ''), D.env.home || C.home).href; } catch { return raw; } }
function ytId(url = '') { const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|live\/|shorts\/))([\w-]{6,})/); return m ? m[1] : (String(url).match(/[?&]v=([\w-]{6,})/) || [])[1] || ''; }
const toLocalInput = s => { if (!s) return ''; const d = new Date(s); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const fromLocalInput = v => v ? new Date(v).toISOString() : '';
function copyText(t, msg = 'تم النسخ') { navigator.clipboard?.writeText(t).then(() => toast(msg)).catch(() => toast('تعذّر النسخ', 'bad')); }
function getPath(o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
function setPath(o, path, v) { const ks = path.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (typeof a[k] !== 'object' || a[k] === null) a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
function download(name, text, type = 'application/json') {
  // CSV: a cell that starts with = + - @ would run as a formula in Excel — prefix it with ' (visitor names come from anyone)
  if (/\.csv$/i.test(name)) text = text.replace(/(^|,|\r?\n|\uFEFF)"([=+\-@\t\r])/g, '$1"\'$2');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

/* ------------------------------------------------------------------ data & saving */
async function loadAll() {
  const j = await api('admin_data');
  D.content = j.content; D.revs = j.revs; D.audit = j.audit; D.user = j.user; D.csrf = j.csrf || D.csrf; D.env = j.env; D.staff = j.staff; D.pending = j.pending; D.viewAs = j.viewAs || null;
}
const reciters = (all = false) => (D.content.reciters || []).filter(r => all || !r.deletedAt).sort((a, b) => (a.order || 0) - (b.order || 0));
const tracks = () => (D.content.recitations || []).filter(t => !t.deletedAt);
const reciterName = id => ((D.content.reciters || []).find(r => String(r.id) === String(id)) || {}).name || '—';
const staffName = s => s || '';

/**
 * Apply an item-level change to one section and save it. If another staff member saved the same
 * section meanwhile (409), reload and re-apply the same change once.
 */
async function commit(section, mutate, note = 'حفظ التعديلات') {
  const attempt = async retry => {
    const val = clone(D.content[section]);
    const out = mutate(val);
    try {
      const j = await api('save', { json: { changes: { [section]: out === undefined ? val : out }, base: { [section]: D.revs[section] }, note } });
      D.content = j.content; D.revs = j.revs;
      D.pending = (D.content.recitations || []).filter(t => t.pendingReview && !t.deletedAt).length;
      updatePendingBadge();
      return true;
    } catch (e) {
      if (e.code === 'conflict' && retry) { await loadAll(); return attempt(false); }
      throw e;
    }
  };
  return attempt(true);
}
async function save(section, mutate, note, okMsg = 'تم الحفظ') {
  try { await commit(section, mutate, note); toast(okMsg); if (section === 'site') syncMaint(); return true; } catch (e) { toast(errMsg(e), 'bad', 5000); return false; }
}
function upsert(arr, item) { const i = arr.findIndex(x => String(x.id) === String(item.id)); if (i >= 0) arr[i] = item; else arr.push(item); return arr; }
async function getStats(force = false, days = 30) {
  if (!can('analytics')) return null;
  if (!force && D.stats && D.stats.days === days && Date.now() - D.statsAt < 30000) return D.stats;
  try { D.stats = await api('stats', { query: { days } }); D.stats.days = days; D.statsAt = Date.now(); } catch { }
  return D.stats;
}

function itemStatus(x) {
  if (x.deletedAt) return ['trash', 'محذوفة', 'bad'];
  if (x.pendingReview) return ['pending', 'بانتظار المراجعة', 'warn'];
  if (x.status === 'draft' || x.active === false) return ['draft', 'مسودة', ''];
  const now = Date.now();
  if (x.publishAt && new Date(x.publishAt).getTime() > now) return ['scheduled', 'مجدولة', 'info'];
  if (x.expireAt && new Date(x.expireAt).getTime() <= now) return ['expired', 'منتهية', ''];
  return ['published', 'منشورة', 'ok'];
}
const badge = x => { const [, l, c] = itemStatus(x); return `<span class="badge ${c}">${l}</span>`; };

/* ------------------------------------------------------------------ auth screens */
function authLayout(inner) {
  $('#app').className = '';
  $('#app').innerHTML = `<div class="auth"><div class="auth-form"><div class="auth-card">${inner}</div></div>
    <div class="auth-art"><div class="auth-arch"><svg viewBox="0 0 100 130" preserveAspectRatio="none"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg><img src="${esc(C.logo)}" alt=""><b>${esc(C.siteTitle || '')}</b><small>لوحة التحكم</small></div></div></div>`;
}
function renderLogin(msg = '') {
  clearInterval(D.timer);
  D.csrf = '';
  authLayout(`<h1>تسجيل الدخول</h1><p class="sub">ادخل بحسابك في لوحة التحكم.</p>${msg ? `<div class="notice bad">${esc(msg)}</div>` : ''}
    <form id="loginForm" class="field" style="gap:14px" autocomplete="on">
      <div class="field"><label for="lu">اسم المستخدم أو البريد</label><input id="lu" type="text" autocomplete="username" required></div>
      <div class="field"><label for="lp">كلمة المرور</label><input id="lp" type="password" autocomplete="current-password" required></div>
      <label class="switch"><input type="checkbox" id="lr" checked><i></i>تذكّرني على هذا الجهاز (30 يومًا)</label>
      <div id="loginErr"></div>
      <button class="btn primary lg">دخول</button>
    </form>
    <div class="auth-links"><button id="forgot">نسيت كلمة المرور؟</button><a href="${esc(C.home)}">العودة للموقع</a></div>`);
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const b = $('#loginForm .btn');
    await busy(b, async () => {
      try {
        const j = await api('login', { form: { username: $('#lu').value.trim(), password: $('#lp').value, remember: $('#lr').checked ? '1' : '0' } });
        D.csrf = j.csrf; await start();
      } catch (er) {
        const wait = er.data && er.data.wait ? ` (${Math.ceil(er.data.wait / 60)} دقيقة)` : '';
        $('#loginErr').innerHTML = `<div class="notice bad">${esc(errMsg(er) + wait)}</div>`;
      }
    });
  };
  $('#forgot').onclick = () => renderForgot($('#lu').value.trim());
}
/** «نسيت كلمة المرور»: a code to the account's e-mail (set in «الطاقم» or in «حسابي»). */
function renderForgot(login = '') {
  authLayout(`<h1>نسيت كلمة المرور</h1><p class="sub">اكتب اسم المستخدم أو البريد المسجّل في حسابك، وسنرسل رمز تحقق من ٦ أرقام إلى بريدك.</p>
    <form id="fg1" class="field" style="gap:14px"><div class="field"><label for="fgl">اسم المستخدم أو البريد</label><input id="fgl" type="text" dir="ltr" autocomplete="username" required value="${esc(login)}"></div><div id="fgErr"></div><button class="btn primary lg">إرسال الرمز</button></form>
    <div class="auth-links"><button id="back">رجوع</button><button id="wpWay">الدخول عن طريق ووردبريس (للمالك)</button></div>`);
  $('#back').onclick = () => renderLogin(); $('#wpWay').onclick = renderReset;
  $('#fg1').onsubmit = async e => {
    e.preventDefault(); const l = $('#fgl').value.trim(); if (!l) return;
    await busy($('#fg1 .btn'), async () => { try { await api('forgot_send', { form: { who: 'staff', login: l } }); renderForgotCode(l); } catch (er) { $('#fgErr').innerHTML = `<div class="notice bad">${esc(errMsg(er))}</div>`; } });
  };
}
function renderForgotCode(login) {
  authLayout(`<h1>رمز التحقق</h1><p class="sub">إن كان الحساب مرتبطًا ببريد، فقد أرسلنا إليه رمزًا من ٦ أرقام صالحًا ١٥ دقيقة. راجع البريد الوارد ومجلد Spam.</p>
    <form id="fg2" class="field" style="gap:14px"><div class="field"><label for="fgc">رمز التحقق</label><input id="fgc" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" required style="letter-spacing:.4em;text-align:center;font-size:20px"></div>
      <div class="field"><label for="fgp">كلمة المرور الجديدة</label><input id="fgp" type="password" autocomplete="new-password" minlength="8" required placeholder="8 أحرف على الأقل"></div><div id="fgErr"></div><button class="btn primary lg">تغيير كلمة المرور والدخول</button></form>
    <div class="auth-links"><button id="again">لم يصلك الرمز؟ أرسله مرة أخرى</button><button id="back">رجوع</button></div>`);
  const c = $('#fgc'); c.focus(); c.oninput = () => { const v = c.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 6); if (v !== c.value) c.value = v; };
  $('#back').onclick = () => renderForgot(login);
  $('#again').onclick = async e => { e.target.disabled = true; try { await api('forgot_send', { form: { who: 'staff', login } }); toast('أُرسل رمز جديد إن كان الحساب مرتبطًا ببريد', 'ok'); } catch (er) { toast(errMsg(er), 'bad'); } setTimeout(() => { e.target.disabled = false; }, 60000); };
  $('#fg2').onsubmit = async e => {
    e.preventDefault();
    if (c.value.length !== 6) { $('#fgErr').innerHTML = '<div class="notice bad">اكتب الرمز المكوّن من ٦ أرقام.</div>'; return; }
    await busy($('#fg2 .btn'), async () => {
      try {
        const j = await api('forgot_reset', { form: { who: 'staff', login, code: c.value, password: $('#fgp').value } });
        const k = await api('login', { form: { username: j.login || login, password: $('#fgp').value, remember: '1' } });
        D.csrf = k.csrf; toast('تم تغيير كلمة المرور', 'ok'); await start();
      } catch (er) { const left = er.data && er.data.left ? ` (متبقٍ ${er.data.left} محاولات)` : ''; $('#fgErr').innerHTML = `<div class="notice bad">${esc(errMsg(er) + left)}</div>`; }
    });
  };
}
function renderReset() {
  if (!C.wpAdmin) {
    authLayout(`<h1>استعادة الدخول</h1><div class="notice">لأمان الموقع، إعادة تعيين كلمة مرور المالك تتم فقط من متصفح مسجّل دخوله في ووردبريس كمدير.<br>1) سجّل الدخول إلى ووردبريس.<br>2) ارجع لهذه الصفحة واضغط «نسيت كلمة المرور» مرة أخرى.</div><a class="btn primary lg" href="${esc(C.wpLogin)}">الدخول إلى ووردبريس</a><div class="auth-links"><button id="back">رجوع</button></div><p class="small muted">أعضاء الطاقم: اطلبوا من المالك تعيين كلمة مرور جديدة لكم من صفحة «الطاقم».</p>`);
    $('#back').onclick = () => renderLogin();
    return;
  }
  authLayout(`<h1>كلمة مرور جديدة للمالك</h1><p class="sub">أنت مسجّل في ووردبريس كمدير، يمكنك تعيين كلمة مرور جديدة لحساب المالك.</p>
    <form id="rf" class="field" style="gap:14px"><div class="field"><label>اسم المستخدم (اختياري لتغييره)</label><input id="ru" type="text" autocomplete="username"></div>
    <div class="field"><label>كلمة المرور الجديدة</label><input id="rp" type="password" autocomplete="new-password" required minlength="8"></div>
    <div class="field"><label>تأكيد كلمة المرور</label><input id="rp2" type="password" autocomplete="new-password" required></div><div id="rErr"></div>
    <button class="btn primary lg">حفظ والدخول</button></form><div class="auth-links"><button id="back">رجوع</button></div>`);
  $('#back').onclick = () => renderLogin();
  $('#rf').onsubmit = async e => {
    e.preventDefault();
    if ($('#rp').value !== $('#rp2').value) { $('#rErr').innerHTML = '<div class="notice bad">كلمتا المرور غير متطابقتين.</div>'; return; }
    try { const j = await api('reset_password', { form: { username: $('#ru').value.trim(), password: $('#rp').value, nonce: C.setupNonce } }); D.csrf = j.csrf; toast('تم تعيين كلمة المرور'); await start(); }
    catch (er) { $('#rErr').innerHTML = `<div class="notice bad">${esc(errMsg(er))}</div>`; }
  };
}
function renderSetup() {
  if (!C.wpAdmin) {
    authLayout(`<h1>إعداد لوحة التحكم</h1><div class="notice warn">لم يُنشأ حساب المالك بعد. لحماية الموقع، يتم الإعداد الأول من متصفح مسجّل في ووردبريس كمدير.</div><a class="btn primary lg" href="${esc(C.wpLogin)}">الدخول إلى ووردبريس ثم العودة هنا</a>`);
    return;
  }
  authLayout(`<h1>إنشاء حساب المالك</h1><p class="sub">هذا الحساب يملك كل الصلاحيات، ومنه تضيف أعضاء الطاقم لاحقًا.</p>
    <form id="sf" class="field" style="gap:14px">
      <div class="field"><label>الاسم الظاهر</label><input id="sn" type="text" placeholder="مثال: عبدالرحمن بدر" required></div>
      <div class="field"><label>اسم المستخدم للدخول</label><input id="su" type="text" autocomplete="username" placeholder="بالإنجليزية بدون مسافات" required></div>
      <div class="field"><label>كلمة المرور</label><input id="sp" type="password" autocomplete="new-password" minlength="8" required><span class="help">8 أحرف على الأقل.</span></div>
      <div class="field"><label>تأكيد كلمة المرور</label><input id="sp2" type="password" autocomplete="new-password" required></div><div id="sErr"></div>
      <button class="btn primary lg">إنشاء الحساب والدخول</button></form>`);
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    if ($('#sp').value !== $('#sp2').value) { $('#sErr').innerHTML = '<div class="notice bad">كلمتا المرور غير متطابقتين.</div>'; return; }
    try { const j = await api('setup', { form: { name: $('#sn').value.trim(), username: $('#su').value.trim(), password: $('#sp').value, nonce: C.setupNonce } }); D.csrf = j.csrf; toast('أهلًا بك! تم إنشاء حسابك'); await start(); }
    catch (er) { $('#sErr').innerHTML = `<div class="notice bad">${esc(errMsg(er))}</div>`; }
  };
}

/* ------------------------------------------------------------------ shell */
/* Sidebar = sections; related pages live as tabs inside their section (routes stay the same: #/timeline …). */
const NAV = [
  ['', [['home', 'نظرة عامة', 'grid', [['overview', 'نظرة عامة', '']]]]],
  ['المحتوى', [
    ['tilawat', 'التلاوات والقرّاء', 'mic', [['recitations', 'التلاوات', 'recitations'], ['reciters', 'القرّاء', 'reciters'], ['qfull', 'المصاحف الكاملة («استمع كاملًا»)', 'settings'], ['timing', 'توقيت الآيات', 'settings'], ['reciternames', 'أسماء القرّاء في الآيات', 'settings']]],
    ['lessons', 'الدروس والإعلانات', 'scroll', [['fiqh', 'دروس الفقه', 'fiqh'], ['notices', 'التنبيهات والإعلانات', 'notices'], ['timeline', 'الخط الزمني', 'notices']]],
    ['library', 'الوسائط والتصاميم', 'image', [['media', 'مكتبة الوسائط', 'media'], ['maker', 'صانع التصاميم والخطوط', 'settings']]],
  ]],
  ['النشر', [
    ['publish', 'النشر والإشعارات', 'send', [['calendar', 'تقويم النشر', 'content'], ['push', 'إشعارات الجوال', 'push'], ['live', 'البث المباشر', 'live']]],
    ['site', 'الموقع والمظهر', 'gear', [['settings', 'الإعدادات والمظهر', 'settings'], ['about', 'صفحة «عن الشيخ»', 'settings'], ['mosquesx', 'المساجد المضافة («بيوت الله»)', 'settings']]],
  ]],
  ['المجتمع', [
    ['community', 'المجتمع والأعضاء', 'chat', [['cmmembers', 'الأعضاء', 'community|restrict'], ['cmposts', 'المنشورات والبلاغات', 'community'], ['cmsettings', 'إعدادات المجتمع والبريد', 'settings']]],
  ]],
  ['المتابعة', [
    ['stats', 'الإحصائيات والزوار', 'chart', [['analytics', 'الإحصائيات', 'analytics'], ['visitors', 'الزوار بالاسم', 'analytics'], ['reports', 'التقرير الأسبوعي', 'analytics']]],
  ]],
  ['التطبيق', [
    ['app', 'تطبيق الجوال', 'phone', [['appstats', 'إحصائيات التطبيق', 'analytics'], ['appcontrol', 'التحكم في التطبيق', 'settings']]],
  ]],
  ['الإدارة', [
    ['admin', 'الطاقم والأمان', 'shield', [['staff', 'الطاقم والصلاحيات', 'staff'], ['backups', 'النسخ الاحتياطي', 'backups'], ['trash', 'المحذوفات', 'content'], ['health', 'فحص الملفات', '']]],
  ]],
];
const TITLES = { account: 'حسابي' };
const SECTIONS = NAV.flatMap(g => g[1]);
const TABS_ALL = SECTIONS.flatMap(sec => sec[3].map(t => [...t, sec]));
TABS_ALL.forEach(([k, l]) => { TITLES[k] = l; });
const sectionOf = name => (TABS_ALL.find(t => t[0] === name) || [])[3];
const visibleTabs = sec => sec[3].filter(t => allowed(t[2]));
function allowed(perm) { if (!perm) return true; if (perm === 'content') return ['recitations', 'reciters', 'fiqh', 'notices'].some(can); return perm.split('|').some(can); }
function renderShell() {
  $('#app').className = '';
  const u = D.user;
  $('#app').innerHTML = `<div class="shell"><aside class="side" id="side">
      <div class="side-brand"><img src="${esc(C.logo)}" alt=""><div><b>${esc(D.content.site.title || C.siteTitle)}</b><small>لوحة التحكم</small></div></div>
      ${NAV.map(([g, items]) => { const vis = items.filter(sec => visibleTabs(sec).length); return vis.length ? `<nav class="nav-group">${g ? `<span>${g}</span>` : ''}${vis.map(sec => `<a href="#/${visibleTabs(sec)[0][0]}" data-sec="${sec[0]}">${icon(sec[2])}${sec[1]}${sec[0] === 'tilawat' ? '<span class="count" id="pendCount" hidden></span>' : ''}</a>`).join('')}</nav>` : ''; }).join('')}
      <div class="side-foot">
        ${can('settings') ? `<label class="switch maint-sw" title="عند التفعيل يرى الزوار صفحة «نجري بعض التحديثات»"><input type="checkbox" id="maintSw" ${D.content.site.maintenance && D.content.site.maintenance.enabled ? 'checked' : ''}><i></i><span>وضع الصيانة<small id="maintState"></small></span></label>` : ''}
        <a class="me" href="#/account"><span class="av">${esc((u.name || u.username || '?').trim().charAt(0))}</span><span><b>${esc(u.name)}</b><small>${esc(D.roles[u.role] || u.role)}</small></span></a>
        <div class="side-actions"><a class="btn sm" href="${esc(D.env.home || C.home)}" target="_blank" rel="noopener">${icon('external')}عرض الموقع</a><button class="icon-btn" id="themeT" title="الوضع الليلي/النهاري" aria-label="تبديل الوضع">${icon('moon')}</button><button class="icon-btn danger" id="logout" title="تسجيل الخروج" aria-label="تسجيل الخروج">${icon('logout')}</button></div>
      </div></aside>
    <div class="main">${D.viewAs ? `<div class="viewas-banner" role="status">${icon('eye')}<span>أنت الآن داخل حساب <b>${esc(u.name)}</b> وترى لوحة التحكم كما يراها بصلاحياته — للمشاهدة فقط، ولا يظهر لأحد أنك دخلت.</span><button class="btn sm" id="viewBack">العودة إلى حسابي</button></div>` : ''}<header class="top"><button class="icon-btn menu-toggle" id="menuT" aria-label="القائمة">${icon('menu')}</button><div><h1 id="pageTitle"></h1><div class="crumb" id="crumb"></div></div><div class="top-actions" id="topActions"></div></header>
    <div class="maint-banner" id="maintBanner" hidden><span>${icon('warn')}الموقع الآن في وضع الصيانة — الزوار يرون صفحة «نجري بعض التحديثات».</span>${can('settings') ? '<button class="btn sm" id="maintOff">إيقاف الصيانة</button>' : ''}</div>
    <nav class="sec-tabs" id="secTabs" hidden></nav>
    <div class="content" id="content"></div></div></div>`;
  $('#viewBack') && ($('#viewBack').onclick = async () => { try { await api('staff_view_back', { form: {} }); } catch { } location.hash = '#/staff'; location.reload(); });
  $('#logout').onclick = async () => { try { await api('logout', { form: {} }); } catch {} renderLogin(); };
  $('#themeT').onclick = () => { const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = t; try { localStorage.setItem('bzDashTheme', t); } catch {} };
  $('#menuT').onclick = () => { $('#side').classList.add('open'); const s = document.createElement('div'); s.className = 'scrim'; s.onclick = () => { $('#side').classList.remove('open'); s.remove(); }; document.body.appendChild(s); };
  $('#side').addEventListener('click', e => { if (e.target.closest('a') && window.innerWidth <= 900) { $('#side').classList.remove('open'); $('.scrim')?.remove(); } });
  updatePendingBadge();
  const setMaint = async on => {
    try { await commit('site', s => { s.maintenance = { ...(s.maintenance || {}), enabled: on }; }, on ? 'تفعيل وضع الصيانة' : 'إيقاف وضع الصيانة'); toast(on ? 'الموقع الآن في وضع الصيانة' : 'الموقع متاح للزوار الآن'); }
    catch (e) { toast(errMsg(e), 'bad'); }
    syncMaint();
  };
  $('#maintSw') && ($('#maintSw').onchange = e => setMaint(e.target.checked));
  $('#maintOff') && ($('#maintOff').onclick = () => setMaint(false));
  syncMaint();
  route();
}
function syncMaint() {
  const on = !!(D.content.site.maintenance && D.content.site.maintenance.enabled);
  const b = $('#maintBanner'); if (b) b.hidden = !on;
  const sw = $('#maintSw'); if (sw) sw.checked = on;
  const st = $('#maintState'); if (st) st.textContent = on ? 'مفعّل — الزوار يرون صفحة الصيانة' : 'متوقف — الموقع يعمل';
}
function updatePendingBadge() { ['#pendCount', '#pendCount2'].forEach(id => { const b = $(id); if (!b) return; b.hidden = !(D.pending > 0 && can('publish')); b.textContent = D.pending; }); }
function route() {
  clearInterval(D.timer);
  const [r, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  let name = r || 'overview';
  const perm = (TABS_ALL.find(i => i[0] === name) || [])[2];
  if (!PAGES[name] || (perm !== undefined && !allowed(perm))) name = 'overview';
  D.route = name; D.arg = decodeURIComponent(rest.join('/'));
  const sec = sectionOf(name), tabs = sec ? visibleTabs(sec) : [];
  $$('.nav-group a').forEach(a => a.classList.toggle('active', !!sec && a.dataset.sec === sec[0]));
  $('#pageTitle').textContent = sec && tabs.length > 1 ? sec[1] : (TITLES[name] || '');
  const st = $('#secTabs');
  st.hidden = tabs.length < 2;
  st.innerHTML = tabs.length < 2 ? '' : tabs.map(([k, l]) => `<a href="#/${k}" class="${k === name ? 'on' : ''}"${k === name ? ' aria-current="page"' : ''}>${l}${k === 'recitations' ? '<span class="count" id="pendCount2" hidden></span>' : ''}</a>`).join('');
  updatePendingBadge();
  $('#crumb').textContent = name === 'overview' ? `أهلًا ${D.user.name}` : '';
  $('#topActions').innerHTML = '';
  const el = $('#content'); el.innerHTML = '<div class="empty"><span class="spin"></span></div>';
  Promise.resolve(PAGES[name](el)).catch(e => { el.innerHTML = `<div class="notice bad">${esc(errMsg(e))}</div>`; });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if (D.user && $('#content')) route(); });
function topActions(html) { $('#topActions').innerHTML = html; }

/* ------------------------------------------------------------------ boot */
async function start() {
  await loadAll();
  renderShell();
}
async function boot() {
  try {
    const s = await api('auth_status');
    D.permLabels = s.permLabels || {}; D.roles = s.roles || {}; D.rolePerms = s.rolePerms || {}; D.customRoles = s.customRoles || [];
    if (s.setupRequired) return renderSetup();
    if (!s.authenticated) return renderLogin();
    D.csrf = s.csrf; await start();
  } catch (e) {
    $('#app').className = ''; $('#app').innerHTML = `<div class="auth"><div class="auth-form"><div class="auth-card"><h1>تعذّر فتح اللوحة</h1><div class="notice bad">${esc(errMsg(e))}</div><button class="btn primary" onclick="location.reload()">إعادة المحاولة</button></div></div></div>`;
  }
}

const PAGES = {};
window.BZDash = { D, PAGES, api, commit, save, openModal, closeModal, confirmBox, toast, busy, can, esc, icon, $, $$, clone, uid, SURAHS, fmtDate, ago, num, dur, size, mediaUrl, ytId, syncMaint, toLocalInput, fromLocalInput, copyText, getPath, setPath, download, reciters, tracks, reciterName, itemStatus, badge, upsert, getStats, uploadFile, errMsg, topActions, route, loadAll, updatePendingBadge, staffName };
document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
})();
