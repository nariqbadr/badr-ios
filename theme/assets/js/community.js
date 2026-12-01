/* Bawazir Library — «المجتمع»: an X-style community (timeline, profiles, posts, replies, likes, reposts, quotes,
   follows, notifications, verified badges). Server: inc/community.php. Mounted by site.js at /community/... */
(() => {
'use strict';
const LOC = () => (window.BZL ? BZL.loc : 'ar-EG');
const CFG = window.BZ || {};
const AJAX = CFG.ajax || '/wp-admin/admin-ajax.php';
const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = (v = '') => String(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const app = () => window.BZApp || {};
const toast = m => (app().toast ? app().toast(m) : alert(m));
const link = p => (app().href ? app().href('community' + (p ? '/' + p : '')) : '/community' + (p ? '/' + p : ''));
const go = p => app().go && app().go('community' + (p ? '/' + p : ''));
const AR = n => window.BZL ? BZL.digits(n) : String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const num = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || 0);
const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const AYAHS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
const ERR = {
  c_email_required: 'اكتب بريدك الإلكتروني — نحتاجه لإرسال رمز استعادة الحساب إن نسيت كلمة المرور.',
  mail_not_ready: 'إرسال البريد غير مفعّل في الموقع بعد — تواصل مع إدارة الموقع.', mail_failed: 'تعذّر إرسال البريد الآن — حاول بعد قليل.', too_many: 'محاولات كثيرة — انتظر قليلًا ثم حاول مجددًا.',
  bad_code: 'رمز التحقق غير صحيح.', code_expired: 'انتهت صلاحية الرمز — اطلب رمزًا جديدًا.',
  c_login_required: 'سجّل الدخول أولًا.', csrf: 'انتهت الجلسة — حدّث الصفحة.', c_disabled: 'المجتمع متوقف حاليًا.', c_signup_closed: 'التسجيل مغلق حاليًا.',
  c_name_required: 'اكتب اسمك.', c_bad_handle: 'اسم المستخدم من 3 إلى 20 حرفًا إنجليزيًا أو أرقام أو _ فقط.', c_handle_taken: 'اسم المستخدم هذا مسجّل مسبقًا. إن كان حسابك فتفضّل بتسجيل الدخول، وإلا فيُرجى اختيار اسم مستخدم آخر.',
  password_too_short: 'كلمة المرور 8 أحرف على الأقل.', c_bad_email: 'البريد غير صحيح.', c_email_taken: 'هذا البريد مسجّل بحساب آخر.', invalid_login: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
  locked: 'محاولات كثيرة — انتظر ربع ساعة.', c_suspended: 'هذا الحساب موقوف.', c_slow_down: 'أنت تنشر بسرعة — انتظر قليلًا.', c_too_long: 'المنشور أطول من المسموح.',
  c_empty: 'اكتب شيئًا أو أضف صورة.', c_post_gone: 'هذا المنشور لم يعد موجودًا.', file_too_large: 'الملف أكبر من المسموح.', c_upload_lost: 'انقطع رفع الفيديو — حاول مرة أخرى.', c_bad_words: 'فيه ألفاظ غير لائقة — غيّرها وحاول مرة أخرى.', type_not_allowed: 'نوع الملف غير مدعوم.',
  c_handle_staff: 'اسم المستخدم هذا مسجّل مسبقًا. إن كان حسابك فتفضّل بتسجيل الدخول، وإلا فيُرجى اختيار اسم مستخدم آخر.', c_staff_handle: 'اسم المستخدم في لوحة التحكم فيه حروف لا تصلح للمجتمع — اختر اسم مستخدم للمجتمع.',
  c_blocked: 'لا يمكنك التفاعل مع هذا الحساب.', c_limited: 'حسابك مقيّد مؤقتًا من الإدارة.', c_cant_limit: 'لا يمكن تقييد هذا الحساب.', forbidden: 'ليس لديك صلاحية لهذا الإجراء.', c_reply_limited: 'حدّد صاحب المنشور من يمكنه الرد عليه.',
  c_wrong_password: 'كلمة المرور الحالية غير صحيحة.', c_video_off: 'رفع الفيديو متوقف.', c_images_off: 'رفع الصور متوقف.', not_found: 'غير موجود.', network: 'تعذّر الاتصال — تحقق من الإنترنت.',
};
const limitMsg = (u, note) => `حسابك مقيّد مؤقتًا من الإدارة حتى ${new Date(u * 1000).toLocaleString(LOC(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}${note ? ` — ${note}` : ''}. يمكنك التصفح والقراءة فقط.`;
const msg = e => (e && e.code === 'c_limited' && e.data && e.data.until ? limitMsg(e.data.until, e.data.note) : '') || (e && e.code === 'file_too_large' && e.data && e.data.max ? `الملف أكبر من المسموح على الموقع (${Math.round(e.data.max / 1048576)} ميجا).` : '') || ERR[e && e.code] || ERR[e && e.message] || 'حدث خطأ — حاول مرة أخرى.';

const C = { me: null, csrf: '', unread: 0, cfg: { enabled: true, allowSignup: true, allowVideo: true, allowImages: true, videoMaxMb: 60, maxText: 280 }, ready: null, arg: null, poll: 0, feedTab: 'all', posts: new Map() };

async function api(d, { query = {}, form = null } = {}) {
  const u = new URL(AJAX, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', d);
  Object.entries(query).forEach(([k, v]) => u.searchParams.set(k, v));
  const o = { credentials: 'same-origin', cache: 'no-store', headers: {} };
  if (C.csrf) o.headers['X-BZC-CSRF'] = C.csrf;
  if (form) { o.method = 'POST'; o.body = form instanceof FormData ? form : Object.entries(form).reduce((f, [k, v]) => (f.append(k, v), f), new FormData()); }
  let r, j;
  try { r = await fetch(u, o); j = await r.json(); } catch { throw Object.assign(new Error('network'), { code: 'network' }); }
  if (!r.ok || j.ok === false) { const e = new Error(j.error || 'error'); e.code = j.error; e.data = j; if (j.error === 'csrf' || j.error === 'c_login_required') { await loadMe(); } throw e; }
  return j;
}
async function loadMe() {
  try { const j = await api('c_me'); C.me = j.me; C.csrf = j.csrf; C.unread = j.unread; C.cfg = j.cfg || C.cfg; } catch { }
  return C.me;
}

/* ------------------------------------------------------------------ small pieces */
const ago = ts => {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return 'الآن';
  if (s < 3600) return `${Math.floor(s / 60)} د`;
  if (s < 86400) return `${Math.floor(s / 3600)} س`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} ي`;
  return new Date(ts * 1000).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', ...(new Date(ts * 1000).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
};
const fullDate = ts => new Date(ts * 1000).toLocaleString(LOC(), { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'long', year: 'numeric' });
/* badges (an admin can give several): [label, symbol, colour class] in display order */
const BADGES = { owner: ['مالك الموقع', 'owner', 'owner'], admin: ['إدارة الموقع', 'b-admin', 'admin'], mod: ['مشرف', 'b-mod', 'mod'], official: ['حساب رسمي', 'verified', 'gold'], verified: ['حساب موثّق', 'verified', ''], reciter: ['قارئ', 'b-reciter', 'reciter'], teacher: ['معلّم ومحفّظ', 'b-teacher', 'teacher'], supporter: ['داعم للموقع', 'b-supporter', 'supporter'], founder: ['عضو مؤسس', 'b-founder', 'founder'] };
const badgeList = m => { const b = (m && Array.isArray(m.badges) && m.badges.length) ? m.badges : ({ 1: ['verified'], 2: ['official'], 3: ['owner'] }[m && m.verified] || []); return Object.keys(BADGES).filter(k => b.includes(k)); };
const badge1 = k => `<svg class="cm-badge ${BADGES[k][2]}" aria-label="${BADGES[k][0]}" role="img"><title>${BADGES[k][0]}</title><use href="#i-${BADGES[k][1]}"/></svg>`;
/** The member's badges after the name (compact lines show at most 3). */
const badge = (m, max = 3) => { const l = badgeList(m); return l.length ? `<span class="cm-badges">${l.slice(0, max).map(badge1).join('')}</span>` : ''; };
/** Labelled badges on the profile. */
const badgeChips = m => { const l = badgeList(m); return l.length ? `<div class="cm-chips">${l.map(k => `<span class="cm-bchip ${BADGES[k][2]}">${badge1(k)}${BADGES[k][0]}</span>`).join('')}</div>` : ''; };
const avatar = (m, size = '') => {
  // the first letter whole: «𝐇𝐚𝐠𝐚𝐫» (styled letters) → «H», an emoji stays whole (half of one showed «?»)
  const a = m && m.avatar, letter = esc(([...((m && (m.name || m.handle)) || '?').normalize('NFKC').trim()][0] || '?').toUpperCase());
  return `<span class="cm-av ${size}">${a ? `<img src="${esc(a)}" alt="" loading="lazy">` : `<b>${letter}</b>`}</span>`;
};
/** Escape, then turn @mentions, #hashtags and links into links. */
function richText(t) {
  let h = esc(t);
  h = h.replace(/(https?:\/\/[^\s<]+[^\s<.,،؛:!?)\]])/g, u => `<a href="${u}" target="_blank" rel="nofollow noopener ugc">${u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}${u.length > 48 ? '…' : ''}</a>`);
  h = h.replace(/(^|[^\w&])@([a-zA-Z0-9_]{3,20})/g, (m, p, x) => `${p}<a href="${link('u/' + x.toLowerCase())}" class="cm-mention" dir="ltr">@${x}</a>`);
  h = h.replace(/(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]{2,40})/gu, (m, p, x) => `${p}<a href="${link('search/' + encodeURIComponent('#' + x))}" class="cm-tag">#${x}</a>`);
  return h.replace(/\n/g, '<br>');
}
const nameLine = (a, ts, pid) => `<a class="cm-name" href="${link('u/' + a.handle)}"><b>${esc(a.name)}</b>${badge(a)}</a><span class="cm-handle" dir="ltr">@${esc(a.handle)}</span>${ts ? `<span class="cm-dot">·</span><a class="cm-time" href="${link('p/' + pid)}" title="${esc(fullDate(ts))}">${ago(ts)}</a>` : ''}`;

/* embeds: an ayah (text + listen) or one of the site's recitations */
const surahCache = {};
async function ayahText(s, a) {
  if (!surahCache[s]) surahCache[s] = (async () => { const u = new URL(AJAX, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'quran_surah'); u.searchParams.set('surah', s); const j = await (await fetch(u)).json(); return j.data.ayahs.map(x => x.text); })().catch(() => { delete surahCache[s]; return null; });
  const list = await surahCache[s]; return list ? String(list[a - 1] || '').replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/, s !== 1 && a === 1 ? '' : '$&') : '';
}
const recOptions = (s, a) => (app().ayahReciterOptions ? app().ayahReciterOptions(s, a) : []);
const recSelect = (s, a, cur, attrs = '') => { const o = recOptions(s, a); return o.length ? `<select class="cm-rec" ${attrs} aria-label="القارئ">${o.map(x => `<option value="${esc(x.value)}"${x.value === cur ? ' selected' : ''}${x.ok ? '' : ' disabled'}>${esc(x.label)}${x.ok ? '' : ' — غير متاح لهذه الآية'}</option>`).join('')}</select>` : ''; };
function embedHtml(e, editable = false) {
  if (!e) return '';
  let m = e.match(/^ayah:(\d+):(\d+)(?:\|(.+))?$/);
  if (m) {
    const rv = m[3] || 'yasser', name = (app().reciterLabel && app().reciterLabel(rv)) || '';
    return `<div class="cm-embed cm-ayah" data-ayah="${m[1]}:${m[2]}" data-rec="${esc(rv)}"><p class="cm-ayah-t">…</p><div class="cm-ayah-f"><span>سورة ${SURAHS[m[1] - 1]} — الآية ${AR(m[2])}${!editable && name ? `<small class="cm-ayah-r">بصوت ${esc(name.replace(/^الشيخ\s+/, 'الشيخ '))}</small>` : ''}</span>${editable ? recSelect(Number(m[1]), Number(m[2]), rv, 'data-recpick') : ''}<button type="button" class="cm-mini" data-act="ayahplay" aria-label="استمع للآية">${icon('play')}</button></div></div>`;
  }
  m = e.match(/^track:(.+)$/);
  if (m) {
    const d = (app().S && app().S.data) || {}, t = (d.recitations || []).find(x => String(x.id) === m[1]);
    if (!t) return '';
    const r = (d.reciters || []).find(x => String(x.id) === String(t.reciterId)) || {};
    const img = app().mediaUrl ? app().mediaUrl(t.image || r.image) : '';
    return `<div class="cm-embed cm-track" data-track="${esc(t.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}<div><b>${esc(t.title)}</b><small>${esc(r.name || '')}</small></div><button class="cm-mini" data-act="trackplay" aria-label="تشغيل">${icon('play')}</button></div>`;
  }
  return '';
}
function hydrateEmbeds(root) {
  $$('.cm-ayah[data-ayah]', root).forEach(async el => { if (el.dataset.done) return; el.dataset.done = 1; const [s, a] = el.dataset.ayah.split(':').map(Number); const t = await ayahText(s, a); $('.cm-ayah-t', el).textContent = t ? `﴿${t}﴾` : ''; });
}
function mediaHtml(media) {
  if (!media || !media.length) return '';
  if (media[0].type === 'video') return `<div class="cm-media one"><video src="${esc(media[0].url)}" controls playsinline preload="metadata"></video></div>`;
  return `<div class="cm-media n${media.length}">${media.map((x, i) => `<button class="cm-img" data-act="zoom" data-i="${i}"><img src="${esc(x.url)}" alt="" loading="lazy"></button>`).join('')}</div>`;
}

/* ------------------------------------------------------------------ a post */
function postHtml(p, { repostBy = null, big = false, thread = false, noActions = false } = {}) {
  if (!p) return '';
  C.posts.set(p.id, p);
  if (p.gone) return `<article class="cm-post gone"><p class="muted">هذا المنشور لم يعد متاحًا.</p></article>`;
  const a = p.author;
  const q = p.quote ? (p.quote.gone ? `<div class="cm-quote gone">هذا المنشور لم يعد متاحًا.</div>` : `<div class="cm-quote" role="link" tabindex="0" data-open="${p.quote.id}"><div class="cm-q-head">${avatar(p.quote.author, 'xs')}<b>${esc(p.quote.author.name)}</b>${badge(p.quote.author)}<span class="cm-handle" dir="ltr">@${esc(p.quote.author.handle)}</span><span class="cm-dot">·</span><span class="cm-time">${ago(p.quote.created)}</span></div>${p.quote.text ? `<div class="cm-q-text">${esc(p.quote.text)}</div>` : ''}${p.quote.media && p.quote.media.length ? `<div class="cm-q-media">${p.quote.media[0].type === 'video' ? icon('film') + ' فيديو' : `<img src="${esc(p.quote.media[0].url)}" alt="">`}</div>` : ''}${p.quote.embed && p.quote.embed.startsWith('ayah:') ? embedHtml(p.quote.embed) : ''}</div>`) : '';
  const actions = noActions ? '' : `<div class="cm-actions" role="group">
      <button data-act="reply" aria-label="رد" class="${p.canReply === false ? 'off' : ''}">${icon('reply')}<span>${p.replies ? num(p.replies) : ''}</span></button>
      <button data-act="repost" class="${p.reposted ? 'on-g' : ''}" aria-label="إعادة نشر">${icon('repost')}<span>${p.reposts + p.quotes ? num(p.reposts + p.quotes) : ''}</span></button>
      <button data-act="like" class="${p.liked ? 'on-r' : ''}" aria-label="إعجاب" aria-pressed="${p.liked}">${icon(p.liked ? 'heart-f' : 'heart')}<span>${p.likes ? num(p.likes) : ''}</span></button>
      <button data-act="share" aria-label="مشاركة">${icon('share')}</button>
    </div>`;
  return `<article class="cm-post ${big ? 'big' : ''} ${thread ? 'thread' : ''}" data-id="${p.id}">
    ${repostBy ? `<div class="cm-rp">${icon('repost')}<a href="${link('u/' + repostBy.handle)}">${C.me && repostBy.handle === C.me.handle ? 'أعدت النشر' : `أعاد نشرها ${esc(repostBy.name)}`}</a></div>` : ''}
    ${(p.pinned || p.feedPinned) && !big ? `<div class="cm-rp">${icon('pin')}مثبّت</div>` : ''}
    <div class="cm-row">
      <a class="cm-av-link" href="${link('u/' + a.handle)}" tabindex="-1">${avatar(a)}</a>
      <div class="cm-body">
        <div class="cm-head">${big ? `<div class="cm-big-name">${nameLine(a)}</div>` : `<div class="cm-meta">${nameLine(a, p.created, p.id)}</div>`}<button class="cm-more" data-act="more" aria-label="المزيد">${icon('dots')}</button></div>
        ${p.replyTo && !thread ? `<div class="cm-replying">ردًا على <a href="${link('u/' + p.replyTo.handle)}" dir="ltr">@${esc(p.replyTo.handle)}</a></div>` : ''}
        ${p.text ? `<div class="cm-text" dir="auto">${richText(p.text)}</div>` : ''}
        ${mediaHtml(p.media)}${embedHtml(p.embed)}${q}
        ${p.replyRule && p.replyRule !== 'all' && (big || p.canReply === false) ? `<div class="cm-rule-note">${icon('reply')}${RULE_NOTE[p.replyRule] || ''}</div>` : ''}
        ${p.restricted ? `<div class="cm-rule-note">${icon('eye-off')}ردّ من حساب مقيّد — يراه هو وصاحب المنشور فقط</div>` : ''}
        ${big ? `<div class="cm-full-date">${esc(fullDate(p.created))}${p.views ? ` · <b>${num(p.views)}</b> مشاهدة` : ''}</div>` : ''}
        ${actions}
      </div>
    </div>
  </article>`;
}
function refreshPost(id) {
  const p = C.posts.get(id);
  $$(`.cm-post[data-id="${id}"]`).forEach(el => {
    const like = $('[data-act="like"]', el), rp = $('[data-act="repost"]', el), rep = $('[data-act="reply"]', el);
    if (like) { like.className = p.liked ? 'on-r pop' : ''; like.setAttribute('aria-pressed', p.liked); like.innerHTML = `${icon(p.liked ? 'heart-f' : 'heart')}<span>${p.likes ? num(p.likes) : ''}</span>`; }
    if (rp) { rp.className = p.reposted ? 'on-g' : ''; rp.innerHTML = `${icon('repost')}<span>${p.reposts + p.quotes ? num(p.reposts + p.quotes) : ''}</span>`; }
    if (rep) rep.innerHTML = `${icon('reply')}<span>${p.replies ? num(p.replies) : ''}</span>`;
  });
}

/* ------------------------------------------------------------------ layers: modal, menu, lightbox */
function modal(title, html, { wide = false, onClose } = {}) {
  closeModal();
  const el = document.createElement('div'); el.className = 'cm-modal'; el.id = 'cmModal';
  el.innerHTML = `<div class="cm-modal-panel ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="cm-modal-head"><button class="icon-btn" data-close aria-label="إغلاق">${icon('close')}</button><h2>${esc(title)}</h2></div><div class="cm-modal-body">${html}</div></div>`;
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) closeModal(); });
  el._onClose = onClose;
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  setTimeout(() => { const f = $('textarea,input', el); f && f.focus(); }, 40);
  return el;
}
function closeModal() { const el = $('#cmModal'); if (!el) return; el._onClose && el._onClose(); el.remove(); if (!$('.sheet:not([hidden]),.drawer:not([hidden])')) document.body.style.overflow = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('.cm-pop')) $('.cm-pop').remove(); else closeModal(); } });
function popMenu(anchor, items) {
  $('.cm-pop')?.remove();
  const el = document.createElement('div'); el.className = 'cm-pop'; el.setAttribute('role', 'menu');
  el.innerHTML = items.map((it, i) => `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${icon(it.icon)}${esc(it.label)}</button>`).join('');
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  el.style.top = `${Math.min(window.innerHeight - el.offsetHeight - 10, r.bottom + 6) + window.scrollY}px`;
  el.style.left = `${Math.max(10, Math.min(window.innerWidth - el.offsetWidth - 10, r.left + r.width / 2 - el.offsetWidth / 2))}px`;
  el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; el.remove(); items[b.dataset.i].run(); };
  setTimeout(() => document.addEventListener('click', function off(e) { if (!el.contains(e.target)) { el.remove(); document.removeEventListener('click', off); } }), 0);
  $('button', el).focus();
}
function lightbox(urls, i) {
  const el = document.createElement('div'); el.className = 'cm-lightbox';
  const draw = () => { el.innerHTML = `<button class="icon-btn" data-x aria-label="إغلاق">${icon('close')}</button>${urls.length > 1 ? `<button class="icon-btn nav prev" data-d="-1" aria-label="السابقة">${icon('chev-r')}</button><button class="icon-btn nav next" data-d="1" aria-label="التالية">${icon('chev-l')}</button>` : ''}<img src="${esc(urls[i])}" alt="">`; };
  draw();
  el.onclick = e => { const d = e.target.closest('[data-d]'); if (d) { i = (i + Number(d.dataset.d) + urls.length) % urls.length; draw(); return; } if (e.target === el || e.target.closest('[data-x]')) el.remove(); };
  document.body.appendChild(el);
}

/* ------------------------------------------------------------------ sign in / sign up */
function needLogin(why = '') {
  if (C.me) return false;
  authModal('login', why);
  return true;
}
function authModal(tab = 'login', why = '') {
  const can = C.cfg.allowSignup;
  const el = modal(tab === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب', `
    ${why ? `<p class="cm-why">${esc(why)}</p>` : ''}
    <div class="cm-seg">${can ? `<button data-t="signup" class="${tab === 'signup' ? 'on' : ''}">حساب جديد</button>` : ''}<button data-t="login" class="${tab === 'login' ? 'on' : ''}">تسجيل الدخول</button></div>
    <form class="cm-form" id="cmAuth" novalidate>
      ${tab === 'signup' ? `
        <label><span>الاسم</span><input name="name" maxlength="50" autocomplete="name" required placeholder="اسمك كما يظهر للناس"></label>
        <label><span>اسم المستخدم</span><div class="cm-at"><b>@</b><input name="handle" maxlength="20" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="username"></div><small class="cm-hint" id="cmHandleHint">حروف إنجليزية وأرقام و _ (3–20)</small></label>
        <label><span>كلمة المرور</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="8 أحرف على الأقل"></label>
        <label><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" autocomplete="email" required placeholder="name@example.com"></label>
        <div id="cmCodeBox" hidden>
          <p class="cm-why" id="cmCodeNote" style="margin:0 0 8px"></p>
          <label><span>رمز التحقق</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" style="letter-spacing:.4em;text-align:center;font-size:20px"></label>
        </div>
        <button class="btn gold lg" type="submit">إنشاء الحساب</button>
        <button type="button" class="cm-link-btn" data-code-again hidden>لم يصلك الرمز؟ أرسله مرة أخرى</button>`
      : `
        <label><span>اسم المستخدم أو البريد</span><input name="handle" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label><span>كلمة المرور</span><input name="password" type="password" autocomplete="current-password" required></label>
        <label id="cmNewH" hidden><span>اسم المستخدم في المجتمع</span><div class="cm-at"><b>@</b><input name="newHandle" maxlength="20" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="username"></div><small class="cm-hint">حروف إنجليزية وأرقام و _ (3–20) — يُنشأ لك حساب في المجتمع مربوط بحسابك في لوحة التحكم.</small></label>
        <button class="btn gold lg" type="submit">دخول</button>
        <button type="button" class="cm-link-btn" data-cm-forgot>نسيت كلمة المرور؟</button>`}
      <p class="cm-err" id="cmAuthErr" role="alert"></p>
    </form>`);
  $$('.cm-seg [data-t]', el).forEach(b => b.onclick = () => authModal(b.dataset.t, why));
  $('[data-cm-forgot]', el) && ($('[data-cm-forgot]', el).onclick = () => forgotModal($('input[name="handle"]', el).value.trim(), why));
  const h = $('input[name="handle"]', el);
  const nh = $('input[name="newHandle"]', el); nh && nh.addEventListener('input', () => { const v = nh.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); if (v !== nh.value) nh.value = v; });
  if (tab === 'signup') h.addEventListener('input', () => { const v = h.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); if (v !== h.value) h.value = v; $('#cmHandleHint').textContent = v.length < 3 ? 'حروف إنجليزية وأرقام و _ (3–20)' : `رابط حسابك: /community/u/${v}`; });
  // a new account confirms its e-mail: the first «إنشاء الحساب» sends a 6-digit code, the second sends the form with it
  const box = $('#cmCodeBox', el), codeIn = $('input[name="code"]', el), again = $('[data-code-again]', el), mail = $('input[name="email"]', el);
  const codeSent = em => {
    box.hidden = false; again.hidden = false;
    $('#cmCodeNote').textContent = `أرسلنا رمزًا من ٦ أرقام إلى ${em} صالحًا ١٥ دقيقة — راجع البريد الوارد ومجلد الرسائل غير المرغوب فيها (Spam).`;
    $('button[type="submit"]', el).textContent = 'تأكيد البريد وإنشاء الحساب'; codeIn.focus();
  };
  if (codeIn) {
    codeIn.oninput = () => { const v = codeIn.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 6); if (v !== codeIn.value) codeIn.value = v; };
    mail.addEventListener('input', () => { if (!box.hidden) { box.hidden = true; again.hidden = true; codeIn.value = ''; $('button[type="submit"]', el).textContent = 'إنشاء الحساب'; } });
    again.onclick = async () => {
      again.disabled = true; $('#cmAuthErr').textContent = '';
      const f = new FormData($('#cmAuth')); f.set('code', '');
      try { await api('c_register', { form: f }); } catch (err) { if (err.code === 'c_code_sent') toast(err.data && err.data.sent === false ? `انتظر ${AR(err.data.wait)} ثانية ثم أعد الإرسال` : 'أُرسل رمز جديد إلى بريدك'); else $('#cmAuthErr').textContent = msg(err); }
      setTimeout(() => { again.disabled = false; }, 30000);
    };
  }
  $('#cmAuth').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), b = $('button[type="submit"]', e.target);
    if (tab === 'signup' && !box.hidden && String(f.get('code') || '').length !== 6) { $('#cmAuthErr').textContent = 'اكتب الرمز المكوّن من ٦ أرقام.'; return; }
    b.disabled = true; $('#cmAuthErr').textContent = '';
    try {
      const j = await api(tab === 'signup' ? 'c_register' : 'c_login', { form: f });
      C.csrf = j.csrf; await loadMe(); closeModal();
      if (C.pending) { const pend = C.pending; C.pending = null; C.arg = null; if (!$('#cmRoot').closest('.view').hidden) show(currentArg()); composeModal(pend); return; }
      toast(j.linked ? `أهلًا ${C.me.name} — رُبط حسابك في لوحة التحكم بالمجتمع` : tab === 'signup' ? `أهلًا ${C.me.name} — حسابك جاهز` : `أهلًا ${C.me.name}`);
      C.arg = null; show(currentArg());
    } catch (err) {
      if (err.code === 'c_staff_handle' && $('#cmNewH')) { $('#cmNewH').hidden = false; $('#cmNewH input').focus(); }
      b.disabled = false;
      if (err.code === 'c_code_sent') { codeSent((err.data && err.data.email) || f.get('email')); return; }
      $('#cmAuthErr').textContent = msg(err) + (err.data && err.data.left ? ` (متبقٍ ${AR(err.data.left)} محاولات)` : '');
      if (err.code === 'code_expired' && codeIn) codeIn.value = '';
    }
  };
}
/** «نسيت كلمة المرور»: a 6-digit code to the account's e-mail, then a new password (and you're signed in). */
function forgotModal(login0 = '', why = '') {
  let login = login0;
  const step1 = () => {
    const el = modal('نسيت كلمة المرور', `<form class="cm-form" id="cmFg" novalidate>
      <p class="cm-why" style="margin:0">اكتب اسم المستخدم أو البريد المسجّل في حسابك، وسنرسل رمز تحقق من ٦ أرقام إلى بريدك.</p>
      <label><span>اسم المستخدم أو البريد</span><input name="login" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(login)}"></label>
      <button class="btn gold lg" type="submit">إرسال الرمز</button>
      <button type="button" class="cm-link-btn" data-back>رجوع إلى تسجيل الدخول</button>
      <p class="cm-err" role="alert"></p></form>`);
    $('[data-back]', el).onclick = () => authModal('login', why);
    $('#cmFg').onsubmit = async e => {
      e.preventDefault(); const b = $('button[type="submit"]', e.target), er = $('.cm-err', e.target);
      login = e.target.login.value.trim(); if (!login) { er.textContent = 'اكتب اسم المستخدم أو البريد.'; return; }
      b.disabled = true; er.textContent = '';
      try { await api('forgot_send', { form: { who: 'member', login } }); step2(); } catch (err) { er.textContent = msg(err); b.disabled = false; }
    };
  };
  const step2 = () => {
    const el = modal('رمز التحقق', `<form class="cm-form" id="cmFg2" novalidate>
      <p class="cm-why" style="margin:0">إن كان الحساب مرتبطًا ببريد، فقد أرسلنا إليه رمزًا من ٦ أرقام صالحًا ١٥ دقيقة. راجع البريد الوارد ومجلد الرسائل غير المرغوب فيها (Spam).</p>
      <label><span>رمز التحقق</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" required style="letter-spacing:.4em;text-align:center;font-size:20px"></label>
      <label><span>كلمة المرور الجديدة</span><input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="8 أحرف على الأقل"></label>
      <button class="btn gold lg" type="submit">تغيير كلمة المرور</button>
      <button type="button" class="cm-link-btn" data-again>لم يصلك الرمز؟ أرسله مرة أخرى</button>
      <p class="cm-err" role="alert"></p></form>`);
    const code = $('input[name="code"]', el); code.focus();
    code.oninput = () => { const v = code.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 6); if (v !== code.value) code.value = v; };
    $('[data-again]', el).onclick = async e => { e.target.disabled = true; try { await api('forgot_send', { form: { who: 'member', login } }); toast('أُرسل رمز جديد إن كان الحساب مرتبطًا ببريد'); } catch (err) { toast(msg(err)); } setTimeout(() => { e.target.disabled = false; }, 60000); };
    $('#cmFg2').onsubmit = async e => {
      e.preventDefault(); const f = e.target, b = $('button[type="submit"]', f), er = $('.cm-err', f);
      if (f.code.value.length !== 6) { er.textContent = 'اكتب الرمز المكوّن من ٦ أرقام.'; return; }
      if (f.password.value.length < 8) { er.textContent = ERR.password_too_short; return; }
      b.disabled = true; er.textContent = '';
      try {
        const j = await api('forgot_reset', { form: { who: 'member', login, code: f.code.value, password: f.password.value } });
        try { const k = await api('c_login', { form: { handle: j.login || login, password: f.password.value } }); C.csrf = k.csrf; await loadMe(); closeModal(); toast('تم تغيير كلمة المرور — أهلًا بك'); C.arg = null; show(currentArg()); }
        catch { closeModal(); toast('تم تغيير كلمة المرور — سجّل الدخول بها الآن'); authModal('login', why); }
      } catch (err) { er.textContent = msg(err) + (err.data && err.data.left ? ` (متبقٍ ${AR(err.data.left)} محاولات)` : ''); b.disabled = false; if (err.code === 'code_expired') { f.code.value = ''; } }
    };
  };
  step1();
}
const currentArg = () => { const p = location.pathname, i = p.indexOf('/community'); return i < 0 ? '' : decodeURIComponent(p.slice(i + 11)).replace(/\/+$/, ''); };

/* ------------------------------------------------------------------ composer */
const RULES = { all: 'الجميع يمكنهم الرد', follow: 'من أتابعهم فقط', mention: 'من أشرت إليهم فقط' };
const RULE_NOTE = { follow: 'يمكن الرد لمن يتابعهم صاحب المنشور', mention: 'يمكن الرد لمن أشار إليهم صاحب المنشور' };
function composerHtml({ id, placeholder = 'ماذا يدور في ذهنك؟', reply = null, quote = null, compact = false }) {
  if (C.me && C.me.limitedUntil && C.me.limitedUntil * 1000 > Date.now()) return `<div class="cm-limited" id="${id}">${icon('shield')}<span>${esc(limitMsg(C.me.limitedUntil, C.me.limitNote))}</span></div>`;
  return `<div class="cm-compose ${compact ? 'compact' : ''}" id="${id}" data-reply="${reply || ''}" data-quote="${quote || ''}">
    ${avatar(C.me)}
    <div class="cm-c-main">
      <textarea rows="${compact ? 1 : 2}" maxlength="${C.cfg.maxText + 40}" placeholder="${esc(placeholder)}" dir="auto" aria-label="${esc(placeholder)}"></textarea>
      <div class="cm-c-att"></div>
      <div class="cm-c-bar">
        <div class="cm-c-tools">
          ${C.cfg.allowImages ? `<label class="cm-tool" title="صور (حتى 4)">${icon('image')}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden data-kind="image"></label>` : ''}
          ${C.cfg.allowVideo ? `<label class="cm-tool" title="فيديو قصير">${icon('film')}<input type="file" accept="video/mp4,video/webm,video/quicktime" hidden data-kind="video"></label>` : ''}
          <button type="button" class="cm-tool" data-c="ayah" title="أرفق آية">${icon('book')}</button>
          <button type="button" class="cm-tool" data-c="track" title="أرفق تلاوة من الموقع">${icon('mic')}</button>
          ${reply ? '' : `<button type="button" class="cm-rule" data-c="rule" data-v="all" title="من يمكنه الرد">${icon('reply')}<span>${RULES.all}</span></button>`}
        </div>
        <div class="cm-c-send"><span class="cm-count" aria-live="polite"></span><button class="btn gold" data-c="send" disabled>${reply ? 'رد' : 'انشر'}</button></div>
      </div>
    </div>
  </div>`;
}
/** A video in pieces (c_upload_chunk), so neither its size nor a weak connection stops it: each piece is tried 3 times. */
async function upVideo(f, dur, progress, cancelled) {
  const size = C.cfg.chunk || 4194304, n = Math.ceil(f.size / size);
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  let j = null;
  for (let i = 0; i < n; i++) {
    if (cancelled()) return null;
    for (let t = 0; ; t++) {
      const fd = new FormData();
      Object.entries({ id, i, n, size: f.size, w: dur.w || 0, h: dur.h || 0 }).forEach(([k, v]) => fd.append(k, v));
      fd.append('file', f.slice(i * size, Math.min(f.size, (i + 1) * size)), 'video.part');
      try { j = await api('c_upload_chunk', { form: fd }); break; }
      catch (e) {
        if (e.code === 'c_upload_lost' && e.data && e.data.have != null && e.data.have < i) { i = e.data.have - 1; break; }
        if (t >= 2 || (e.code && e.code !== 'network')) throw e;
        await new Promise(r => setTimeout(r, 1500 * (t + 1)));
      }
    }
    progress(Math.min(99, Math.round((i + 1) / n * 100)));
  }
  return j;
}
/**
 * A post kept back for an insult: a notice of its own (not a passing toast) — the seal, what happens next, the post as
 * others would have seen it (the words that kept it back as dots), «حسنًا», and «اسحبه وعدّل الكلام» (takes it back and
 * puts the text in the box again).
 */
function heldNotice(j, restore) {
  $('#cmHeld')?.remove();
  const words = esc(j.preview || '').replace(/\*\*\*/g, '<mark aria-label="كلمة غير لائقة"><i></i><i></i><i></i></mark>');
  const el = document.createElement('div'); el.className = 'cm-held'; el.id = 'cmHeld';
  el.innerHTML = `<div class="cm-held-card" role="alertdialog" aria-modal="true" aria-labelledby="cmHeldT" aria-describedby="cmHeldD">
      <div class="cm-held-seal" aria-hidden="true"><span class="ring"></span>${icon('shield')}<i>!</i></div>
      <h2 id="cmHeldT">منشورك قيد المراجعة</h2>
      <p id="cmHeldD">فيه كلمات لا تليق بمجتمعنا، فأرسلناه للإدارة لتراجعه. يظهر للجميع فور الموافقة عليه.</p>
      ${words ? `<blockquote class="cm-held-text">${words}</blockquote>` : ''}
      <button class="btn gold cm-held-ok" data-ok>حسنًا</button>
      <button class="cm-held-edit" data-edit>اسحبه وعدّل الكلام</button>
    </div>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  el.onclick = async e => {
    if (e.target === el || e.target.closest('[data-ok]')) return close();
    const b = e.target.closest('[data-edit]'); if (!b) return;
    b.disabled = true;
    try { await api('c_delete', { form: { id: j.id } }); close(); restore(); toast('سُحب المنشور — عدّله وانشره من جديد'); } catch (er) { b.disabled = false; toast(msg(er)); }
  };
  document.addEventListener('keydown', key);
  document.body.appendChild(el);
  $('[data-ok]', el).focus();
}
function bindComposer(box, onDone) {
  if (!box || box.classList.contains('cm-limited')) return null;   // limited by the administration: nothing to bind
  const st = { media: [], embed: '', uploading: 0 };
  const ta = $('textarea', box), send = $('[data-c="send"]', box), cnt = $('.cm-count', box), att = $('.cm-c-att', box);
  const max = C.cfg.maxText;
  const sync = () => {
    const n = [...ta.value].length, left = max - n;
    cnt.textContent = n ? (left <= 20 ? String(left) : '') : '';
    cnt.className = 'cm-count' + (left < 0 ? ' over' : left <= 20 ? ' warn' : '') + (n ? '' : ' none');
    cnt.style.setProperty('--p', `${Math.min(100, n / max * 100)}%`);
    send.disabled = st.sending || st.uploading > 0 || left < 0 || (!ta.value.trim() && !st.media.length && !st.embed && !box.dataset.quote);
    ta.style.height = 'auto'; ta.style.height = Math.min(320, ta.scrollHeight) + 'px';
  };
  const drawAtt = () => {
    att.innerHTML = st.media.map((m, i) => `<div class="cm-att ${m.type}">${m.type === 'video' ? `<video src="${esc(m.url)}" muted playsinline></video>` : `<img src="${esc(m.url)}" alt="">`}${m.pending ? `<span class="spin"></span>${m.pct != null ? `<b class="cm-pct">${AR(m.pct)}٪</b>` : ''}` : ''}<button type="button" data-rm="${i}" aria-label="إزالة">${icon('close')}</button></div>`).join('')
      + (st.embed ? `<div class="cm-att-embed">${embedHtml(st.embed, true)}<button type="button" data-rmembed aria-label="إزالة">${icon('close')}</button></div>` : '');
    hydrateEmbeds(att); sync();
  };
  att.onchange = e => { const r = e.target.closest('[data-recpick]'); if (r && st.embed.startsWith('ayah:')) { st.embed = st.embed.replace(/\|.*$/, '') + '|' + r.value; ayahAudio?.pause(); } };
  att.onclick = e => { const r = e.target.closest('[data-rm]'); if (r) { st.media.splice(Number(r.dataset.rm), 1); drawAtt(); } if (e.target.closest('[data-rmembed]')) { st.embed = ''; drawAtt(); } };
  ta.addEventListener('input', sync);
  ta.addEventListener('focus', () => box.classList.add('focus'));
  st.addFiles = async (files, kind, trusted = false) => {
    if (kind === 'video') {
      const f = files[0]; if (!f) return;
      if (f.size > C.cfg.videoMaxMb * 1048576) { toast(`الفيديو أكبر من ${C.cfg.videoMaxMb} ميجا`); return; }
      const dur = await new Promise(r => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => r({ d: v.duration, w: v.videoWidth, h: v.videoHeight }); v.onerror = () => r({ d: 0 }); v.src = URL.createObjectURL(f); });
      if (!trusted && dur.d > 140.5) { toast('الفيديو أطول من دقيقتين و20 ثانية'); return; }
      st.media = [{ type: 'video', url: URL.createObjectURL(f), pending: 1 }]; st.uploading++; drawAtt();
      const item = st.media[0];
      try {
        const j = await upVideo(f, dur, p => { item.pct = p; const b = $('.cm-pct', att); if (b) b.textContent = AR(p) + '٪'; else drawAtt(); }, () => st.media[0] !== item);
        if (j && st.media[0] === item) st.media = [{ type: 'video', url: j.url, path: j.path, w: j.w, h: j.h }];
      }
      catch (e) { if (st.media[0] === item) st.media = []; toast(msg(e)); }
      st.uploading--; drawAtt(); return;
    }
    st.media = st.media.filter(m => m.type !== 'video');
    for (let f of files.slice(0, 4 - st.media.length)) {
      f = await lighten(f);
      const item = { type: 'image', url: URL.createObjectURL(f), pending: 1 }; st.media.push(item); st.uploading++; drawAtt();
      try { const fd = new FormData(); fd.append('file', f); fd.append('kind', 'post'); const j = await api('c_upload', { form: fd }); Object.assign(item, { url: j.url, path: j.path, w: j.w, h: j.h, pending: 0 }); }
      catch (e) { st.media.splice(st.media.indexOf(item), 1); toast(msg(e)); }
      st.uploading--; drawAtt();
    }
  };
  st.setEmbed = v => { st.embed = v; drawAtt(); };
  $$('input[type="file"]', box).forEach(inp => inp.onchange = () => { const files = [...inp.files]; inp.value = ''; st.addFiles(files, inp.dataset.kind); });
  $('[data-c="ayah"]', box).onclick = () => pickAyah(v => { st.embed = v; drawAtt(); });
  $('[data-c="track"]', box).onclick = () => pickTrack(v => { st.embed = v; drawAtt(); });
  const rb = $('[data-c="rule"]', box);
  if (rb) rb.onclick = () => popMenu(rb, Object.entries(RULES).map(([k, l]) => ({ icon: k === rb.dataset.v ? 'check' : 'reply', label: l, run: () => { rb.dataset.v = k; $('span', rb).textContent = l; rb.classList.toggle('set', k !== 'all'); } })));
  send.onclick = async () => {
    if (needLogin('سجّل الدخول لتنشر')) return;
    if (st.sending) return;
    st.sending = true; send.disabled = true;   // no second post while the first is on its way
    try {
      const sent = ta.value;
      const j = await api('c_post', { form: { text: ta.value, media: JSON.stringify(st.media.filter(m => m.path)), embed: st.embed, replyTo: box.dataset.reply || 0, quoteOf: box.dataset.quote || 0, replyRule: (rb && rb.dataset.v) || 'all' } });
      ta.value = ''; st.media = []; st.embed = ''; drawAtt(); box.classList.remove('focus'); if (rb) { rb.dataset.v = 'all'; $('span', rb).textContent = RULES.all; rb.classList.remove('set'); }
      st.sending = false; sync();
      // an insult in it: kept back until the administration allows it
      if (j.held) { heldNotice(j, () => { ta.value = sent; sync(); ta.focus(); }); return; }
      onDone && onDone(j.post);
    } catch (e) { st.sending = false; toast(msg(e)); sync(); }
  };
  sync();
  return st;
}
/** Big photos and PNG designs → JPEG, longest side 2048 px (fast upload, fits any server limit). GIFs stay as they are. */
async function lighten(f) {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || (f.size < 1.2 * 1048576 && f.type === 'image/jpeg')) return f;
  try {
    const bmp = await createImageBitmap(f), k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
    return b && b.size < f.size ? new File([b], (f.name || 'image').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }
}
function pickAyah(done) {
  const el = modal('أرفق آية', `<div class="cm-form"><label><span>السورة</span><select id="cmAs">${SURAHS.map((n, i) => `<option value="${i + 1}">${i + 1}. ${n}</option>`).join('')}</select></label>
    <label><span>الآية</span><input id="cmAa" type="number" min="1" value="1" inputmode="numeric"></label>
    <label><span>بصوت</span><span id="cmArW"></span></label>
    <p class="cm-ayah-prev" id="cmAp"></p><button class="btn gold" id="cmAok">إرفاق</button></div>`);
  let rv = (app().ayahReciter && app().ayahReciter()) || 'yasser';
  const upd = async () => {
    const s = Number($('#cmAs').value), a = Math.max(1, Math.min(AYAHS[s - 1], Number($('#cmAa').value) || 1)); $('#cmAa').max = AYAHS[s - 1];
    const opts = recOptions(s, a); if (opts.length && !(opts.find(o => o.value === rv) || {}).ok) rv = (opts.find(o => o.ok) || {}).value || 'yasser';
    $('#cmArW').innerHTML = recSelect(s, a, rv, 'id="cmAr"'); $('#cmAr') && ($('#cmAr').onchange = e => { rv = e.target.value; });
    $('#cmAp').textContent = '…'; const t = await ayahText(s, a); if ($('#cmAp')) $('#cmAp').textContent = t ? `﴿${t}﴾` : '';
  };
  $('#cmAs', el).onchange = () => { $('#cmAa').value = 1; upd(); }; $('#cmAa', el).oninput = upd; upd();
  $('#cmAok', el).onclick = () => { const s = Number($('#cmAs').value), a = Math.max(1, Math.min(AYAHS[s - 1], Number($('#cmAa').value) || 1)); closeModal(); done(`ayah:${s}:${a}|${rv}`); };
}
function pickTrack(done) {
  const d = (app().S && app().S.data) || {}, list = (d.recitations || []).filter(t => !t.deletedAt).slice(0, 400);
  const el = modal('أرفق تلاوة من الموقع', `<div class="cm-form"><input id="cmTq" placeholder="ابحث بالعنوان أو السورة…"><div class="cm-tlist" id="cmTl"></div></div>`);
  const draw = q => { $('#cmTl').innerHTML = list.filter(t => !q || (t.title + ' ' + (t.surah || '')).includes(q)).slice(0, 60).map(t => `<button data-id="${esc(t.id)}"><b>${esc(t.title)}</b><small>${esc(t.surah || '')}</small></button>`).join('') || '<p class="muted">لا نتائج</p>'; };
  draw(''); $('#cmTq', el).oninput = e => draw(e.target.value.trim());
  $('#cmTl', el).onclick = e => { const b = e.target.closest('[data-id]'); if (b) { closeModal(); done('track:' + b.dataset.id); } };
}
function composeModal({ reply = null, quote = null, embed = '', files = null, text = '' } = {}) {
  if (!C.me) { C.pending = { reply, quote, embed, files, text }; authModal('login', reply ? 'سجّل الدخول لتردّ' : 'سجّل الدخول لتنشر'); return; }
  const target = reply ? C.posts.get(reply) : quote ? C.posts.get(quote) : null;
  const el = modal(reply ? 'رد' : quote ? 'اقتباس' : 'منشور جديد', `${reply && target ? `<div class="cm-reply-ctx">${postHtml(target, { noActions: true, thread: true })}<p class="cm-replying">ردًا على <b dir="ltr">@${esc(target.author.handle)}</b></p></div>` : ''}
    ${composerHtml({ id: 'cmMC', placeholder: reply ? 'اكتب ردك' : quote ? 'أضف تعليقًا' : 'ماذا يدور في ذهنك؟', reply, quote })}
    ${quote && target ? `<div class="cm-quote-prev">${postHtml(target, { noActions: true })}</div>` : ''}`, { wide: true });
  hydrateEmbeds(el);
  const cst = bindComposer($('#cmMC', el), p => {
    closeModal();
    if (C.view === undefined || !$('#cmRoot').closest('.view') || $('#cmRoot').closest('.view').hidden) { toast('تم النشر في المجتمع'); setTimeout(() => go('p/' + p.id), 300); return; }
    toast(reply ? 'تم إرسال ردك' : 'تم النشر');
    if (target) { if (reply) target.replies++; else target.quotes++; refreshPost(target.id); }
    if (!reply) prependToFeed(p);
    if (reply && C.view === 'thread' && C.threadId === reply) { const list = $('#cmReplies'); list && list.insertAdjacentHTML('afterbegin', postHtml(p)); hydrateEmbeds(list); }
  });
  if (text && $('#cmMC textarea', el)) { const ta = $('#cmMC textarea', el); ta.value = text; ta.dispatchEvent(new Event('input')); }
  if (embed && cst) cst.setEmbed(embed);
  if (files && files.length && cst) cst.addFiles(files, /^video\//.test(files[0].type) ? 'video' : 'image', true);
}
function prependToFeed(p) { const list = $('#cmFeedList'); if (list && (C.view === 'feed' || (C.view === 'user' && C.me && C.viewUser === C.me.handle))) { list.insertAdjacentHTML('afterbegin', postHtml(p)); hydrateEmbeds(list); $('.cm-empty', list)?.remove(); } }

/* ------------------------------------------------------------------ actions on posts */
let ayahAudio = null;
async function onPostAction(btn, e) {
  const el = btn.closest('.cm-post'), id = Number(el && el.dataset.id), p = C.posts.get(id) || {}, act = btn.dataset.act;
  e.preventDefault(); e.stopPropagation();
  if (act === 'zoom') { lightbox(p.media.map(m => m.url), Number(btn.dataset.i)); return; }
  if (act === 'ayahplay') {
    const box = btn.closest('[data-ayah]'), [s, a] = box.dataset.ayah.split(':').map(Number);
    const pick = box.querySelector('[data-recpick]'), rv = (pick && pick.value) || box.dataset.rec || 'yasser', key = `${s}:${a}|${rv}`;
    if (ayahAudio && !ayahAudio.paused && ayahAudio.dataset.k === key) { ayahAudio.pause(); return; }
    ayahAudio?.pause();
    $$('[data-act="ayahplay"]').forEach(b => b.innerHTML = icon('play')); btn.innerHTML = '<span class="spin"></span>';
    let src = app().ayahSource ? await app().ayahSource(rv, s, a) : null;
    if (!src) { toast('هذه الآية غير متاحة بصوت هذا القارئ — تُشغَّل بصوت الشيخ ياسر الدوسري'); src = { url: `https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3` }; }
    const au = ayahAudio = new Audio(); au.dataset.k = key; au.preload = 'auto'; au.src = src.url;
    const reset = () => { btn.innerHTML = icon('play'); };
    au.onended = au.onpause = reset; au.onerror = () => { reset(); toast('تعذّر تشغيل الآية'); };
    if (src.start != null) {
      await new Promise(r => { au.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 12000); });
      au.currentTime = src.start;
      au.ontimeupdate = () => { if (au.currentTime >= src.end) au.pause(); };
    }
    au.play().then(() => { btn.innerHTML = icon('pause'); }).catch(() => { reset(); });
    return;
  }
  if (act === 'trackplay') { const tid = btn.closest('[data-track]').dataset.track; app().playTrack && app().playTrack(tid, { autoplay: true }); return; }
  if (act === 'share') {
    const url = location.origin + link('p/' + id);
    if (app().share) app().share({ title: `${p.author.name} في المجتمع`, text: p.text.slice(0, 120), url }); else app().copy && app().copy(url, 'نُسخ الرابط');
    return;
  }
  if (act === 'reply') { if (p.canReply === false) { toast(C.me ? (RULE_NOTE[p.replyRule] || ERR.c_blocked) : 'سجّل الدخول للرد'); if (!C.me) needLogin('سجّل الدخول للرد'); return; } composeModal({ reply: id }); return; }
  if (act === 'more') {
    const items = [{ icon: 'copy', label: 'نسخ الرابط', run: () => app().copy && app().copy(location.origin + link('p/' + id), 'نُسخ الرابط') }];
    // the owner / community managers: pin this post at the top of «لك» for everyone
    if (C.me && C.me.canFeedPin && !p.replyTo) {
      const on = Number(C.me.feedPin) !== Number(id);
      items.push({ icon: 'pin', label: on ? 'تثبيت في أول المجتمع (للكل)' : 'إلغاء التثبيت من أول المجتمع', run: async () => {
        try { await api('c_feed_pin', { form: { id, on: on ? 1 : 0 } }); C.me.feedPin = on ? Number(id) : 0; toast(on ? 'ثُبّت في أول المجتمع' : 'أُلغي التثبيت من أول المجتمع'); if (C.view === 'feed' && C.root) viewFeed(C.root); } catch (er) { toast(msg(er)); }
      } });
    }
    if (p.mine) {
      if (!p.replyTo) items.push({ icon: 'pin', label: p.pinned ? 'إلغاء التثبيت من ملفك' : 'تثبيت في ملفك', run: async () => { try { await api('c_pin', { form: { id, on: p.pinned ? 0 : 1 } }); toast(p.pinned ? 'أُلغي التثبيت' : 'ثُبّت في ملفك'); p.pinned = !p.pinned; } catch (er) { toast(msg(er)); } } });
      items.push({ icon: 'trash', label: 'حذف', danger: true, run: async () => { if (!confirm('حذف المنشور؟ لا يمكن التراجع.')) return; try { await api('c_delete', { form: { id } }); $$(`.cm-post[data-id="${id}"]`).forEach(x => x.remove()); toast('حُذف المنشور'); if (C.view === 'thread' && C.threadId === id) go(''); } catch (er) { toast(msg(er)); } } });
    } else {
      if (C.me) {
        const h = p.author.handle;
        items.push({ icon: 'user', label: `متابعة @${h}`, run: () => follow(h, true) });
        items.push({ icon: 'volume-x', label: `كتم @${h}`, run: () => setRel(h, 'mute', true) });
        items.push({ icon: 'block', label: `حظر @${h}`, danger: true, run: () => setRel(h, 'block', true) });
        if (C.me.canLimit) items.push({ icon: 'shield', label: `تقييد @${h} (إدارة)`, run: () => limitBox(h) });
      }
      items.push({ icon: 'flag', label: 'إبلاغ عن المنشور', run: () => { if (needLogin('سجّل الدخول للإبلاغ')) return; const r = prompt('سبب البلاغ (اختياري):', ''); if (r === null) return; api('c_report', { form: { id, reason: r } }).then(() => toast('وصل البلاغ للإدارة — شكرًا لك')).catch(er => toast(msg(er))); } });
    }
    popMenu(btn, items); return;
  }
  if (needLogin(act === 'like' ? 'سجّل الدخول لتعجب بالمنشورات' : 'سجّل الدخول لإعادة النشر')) return;
  if (act === 'like') {
    const on = !p.liked; p.liked = on; p.likes += on ? 1 : -1; refreshPost(id);
    try { const j = await api('c_like', { form: { id, on: on ? 1 : 0 } }); p.likes = j.likes; refreshPost(id); } catch (er) { p.liked = !on; p.likes += on ? -1 : 1; refreshPost(id); toast(msg(er)); }
    return;
  }
  if (act === 'repost') {
    popMenu(btn, [
      { icon: 'repost', label: p.reposted ? 'تراجع عن إعادة النشر' : 'إعادة نشر', run: async () => {
        const on = !p.reposted; p.reposted = on; p.reposts += on ? 1 : -1; refreshPost(id);
        try { const j = await api('c_repost', { form: { id, on: on ? 1 : 0 } }); p.reposts = j.reposts; refreshPost(id); toast(on ? 'أُعيد النشر' : 'تم التراجع'); } catch (er) { p.reposted = !on; p.reposts += on ? -1 : 1; refreshPost(id); toast(msg(er)); }
      } },
      { icon: 'quote', label: 'اقتباس', run: () => composeModal({ quote: id }) },
    ]);
  }
}
async function follow(handle, on, btn) {
  if (needLogin('سجّل الدخول لتتابع')) return;
  // the accounts like them are asked for at the same moment (they show as the follow is done, not after)
  const shown = btn ? $$('[data-sugrow]', btn.closest('.cm-card, .cm-sugstrip, .cm-main') || document).map(el => el.dataset.sugrow).filter(h => h !== handle) : [];
  const rel = on && btn ? api('c_suggest', { query: sugQuery({ for: handle }, shown) }).catch(() => null) : null;
  try { const j = await api('c_follow', { form: { handle, on: on ? 1 : 0 } }); toast(on ? `تتابع @${handle} الآن` : `ألغيت متابعة @${handle}`); if (btn) { btn.dataset.on = on ? '1' : '0'; btn.className = on ? 'btn ghost cm-following' : 'btn gold'; btn.textContent = on ? 'تتابعه' : btn.dataset.back === '1' ? 'رد المتابعة' : 'متابعة'; } if (rel) showRelated(handle, btn, rel); return j; } catch (e) { toast(msg(e)); }
}
/* «حسابات مقترحة» as on X: «×» closes one for good (a member: on the site; a visitor: on this device), and following
   someone opens a few accounts like them right under them */
const NOSUG = 'bz_nosug';
const nosug = () => { try { return JSON.parse(localStorage.getItem(NOSUG) || '[]'); } catch { return []; } };
// a visitor's closed ones go along; so do the ones already on screen when asking for those like someone (not shown twice)
const sugQuery = (q = {}, shown = []) => { const o = { ...q }; if (!C.me && nosug().length) o.skip = nosug().join(','); if (shown.length) o.shown = [...new Set(shown)].join(','); return o; };
async function sugHide(handle) {
  $$('[data-sugrow]').forEach(el => { if (el.dataset.sugrow === handle) el.remove(); });
  $$('.cm-related, .cm-sugstrip').forEach(box => { if (!box.querySelector('[data-sugrow]')) box.remove(); });
  if (C.me) { try { await api('c_suggest_hide', { form: { handle, on: 1 } }); } catch {} }
  else { try { localStorage.setItem(NOSUG, JSON.stringify([...new Set([...nosug(), handle])].slice(-200))); } catch {} }
}
async function showRelated(handle, btn, ask) {
  let j; try { j = await (ask || api('c_suggest', { query: sugQuery({ for: handle }) })); } catch { return; }
  if (!j) return;
  $$('.cm-related').forEach(el => el.remove());
  if (!j.people || !j.people.length) return;
  const box = document.createElement('div');
  box.className = 'cm-card cm-related'; box.dataset.related = handle;
  box.innerHTML = `<h3><span>حسابات مقترحة</span><button class="icon-btn cm-sug-x" data-relclose aria-label="إغلاق">${icon('close')}</button></h3>${j.people.map(u => personRow(u, true)).join('')}`;
  const prof = btn.closest('.cm-prof'), row = btn.closest('.cm-person, .cm-sugcard');
  if (prof) prof.after(box); else if (row && row.closest('.cm-sugstrip')) row.closest('.cm-sugstrip').after(box); else if (row) row.after(box); else return;
  box.querySelector('[data-relclose]').onclick = () => box.remove();
}

/* ------------------------------------------------------------------ the shell */
function shell(mainHtml, { title = '', back = false } = {}) {
  const me = C.me;
  return `<div class="cm-layout">
    <aside class="cm-side">
      <nav class="cm-nav" aria-label="المجتمع">
        <a href="${link('')}" class="${C.view === 'feed' ? 'on' : ''}">${icon('home')}<span>الرئيسية</span></a>
        <a href="${link('search')}" class="${C.view === 'search' ? 'on' : ''}">${icon('search')}<span>استكشف</span></a>
        ${me ? `<a href="${link('notifications')}" class="${C.view === 'notifs' ? 'on' : ''}">${icon('bell')}<span>الإشعارات</span>${C.unread ? `<i class="cm-dotc">${C.unread > 99 ? '99+' : C.unread}</i>` : ''}</a>
        <a href="${link('u/' + me.handle)}" class="${C.view === 'user' && C.viewUser === me.handle ? 'on' : ''}">${icon('user')}<span>ملفي</span></a>` : ''}
      </nav>
      ${me ? `<button class="btn gold lg cm-post-btn" data-cm="compose">${icon('plus')}<span>منشور جديد</span></button>
        <button class="cm-me" data-cm="memenu">${avatar(me, 'sm')}<span><b>${esc(me.name)}${badge(me)}</b><small dir="ltr">@${esc(me.handle)}</small></span>${icon('dots')}</button>`
        : `<div class="cm-join"><b>انضم إلى مجتمع الموقع</b><p>شارك الآيات والتلاوات والخواطر، وتابع غيرك.</p>${C.cfg.allowSignup ? `<button class="btn gold" data-cm="signup">إنشاء حساب</button>` : ''}<button class="btn ghost" data-cm="login">تسجيل الدخول</button></div>`}
    </aside>
    <section class="cm-main" aria-label="${esc(title || 'المجتمع')}">
      ${title ? `<header class="cm-top">${back ? `<button class="icon-btn" data-cm="back" aria-label="رجوع">${icon('chev-r')}</button>` : ''}<h1>${title}</h1></header>` : ''}
      ${me && !me.email ? `<div class="cm-mailnote" role="note"><span>${icon('mail')}أضف بريدك الإلكتروني لتتمكن من استعادة حسابك إن نسيت كلمة المرور.</span><button class="btn gold sm" data-cm="editprofile">إضافة</button></div>` : ''}
      ${mainHtml}
    </section>
    <aside class="cm-aside" id="cmAside"></aside>
  </div>
  ${me ? `<button class="cm-fab" data-cm="compose" aria-label="منشور جديد">${icon('plus')}</button>` : ''}`;
}
async function fillAside() {
  const el = $('#cmAside'); if (!el) return;
  let j; try { j = await api('c_suggest', { query: sugQuery() }); } catch { return; }
  el.innerHTML = `<form class="cm-search-box" data-cm="searchform"><span>${icon('search')}</span><input name="q" placeholder="ابحث في المجتمع" aria-label="بحث"></form>
    ${j.tags.length ? `<div class="cm-card"><h3>الأكثر تداولًا هذا الأسبوع</h3>${j.tags.map(t => `<a class="cm-trend" href="${link('search/' + encodeURIComponent('#' + t.tag))}"><b>#${esc(t.tag)}</b><small>${AR(t.n)} منشور</small></a>`).join('')}</div>` : ''}
    ${j.people.length ? `<div class="cm-card"><h3>حسابات قد تهمك</h3>${j.people.map(u => personRow(u, true)).join('')}</div>` : ''}`;
  fillStrip(j.people);
}
/** on a phone (the side column hidden): the suggested accounts as cards across the top of «لك», as on X */
function fillStrip(people) {
  const at = $('#cmSugStrip'); if (!at) return;
  const list = (people || []).filter(u => !C.me || u.handle !== C.me.handle);
  at.innerHTML = list.length ? `<div class="cm-sugstrip"><h3>حسابات مقترحة</h3><div class="cm-sugrow">${list.map(u => `<div class="cm-sugcard" data-sugrow="${esc(u.handle)}"><button class="icon-btn cm-sug-x" data-sughide="${esc(u.handle)}" aria-label="إخفاء هذا الاقتراح">${icon('close')}</button><a href="${link('u/' + u.handle)}">${avatar(u, 'lg')}<b>${esc(u.name)}${badge(u)}</b><small dir="ltr">@${esc(u.handle)}</small></a>${!C.me || C.me.handle !== u.handle ? `<button class="btn gold sm" data-follow="${esc(u.handle)}" data-on="0" data-back="${u.followsMe ? 1 : 0}">${u.followsMe ? 'رد المتابعة' : 'متابعة'}</button>` : ''}</div>`).join('')}</div></div>` : '';
}
const personRow = (u, sug = false) => `<div class="cm-person"${sug ? ` data-sugrow="${esc(u.handle)}"` : ''}><a href="${link('u/' + u.handle)}">${avatar(u, 'sm')}<span><b>${esc(u.name)}${badge(u)}</b><small><bdi dir="ltr">@${esc(u.handle)}</bdi>${u.followsMe ? ' <span class="cm-chip">يتابعك</span>' : ''}</small>${u.bio ? `<em>${esc(u.bio)}</em>` : ''}</span></a>${C.me && C.me.handle !== u.handle ? `<button class="${u.iFollow ? 'btn ghost cm-following' : 'btn gold'} sm" data-follow="${esc(u.handle)}" data-on="${u.iFollow ? 1 : 0}" data-back="${u.followsMe ? 1 : 0}">${u.iFollow ? 'تتابعه' : u.followsMe ? 'رد المتابعة' : 'متابعة'}</button>` : ''}${sug ? `<button class="icon-btn cm-sug-x" data-sughide="${esc(u.handle)}" aria-label="إخفاء هذا الاقتراح">${icon('close')}</button>` : ''}</div>`;

/* ------------------------------------------------------------------ views */
async function viewFeed(root) {
  C.view = 'feed'; C.root = root;
  const tabs = C.me ? `<div class="cm-tabs" role="tablist"><button role="tab" data-tab="all" aria-selected="${C.feedTab === 'all'}">لك</button><button role="tab" data-tab="following" aria-selected="${C.feedTab === 'following'}">المتابَعون</button></div>` : '';
  root.innerHTML = shell(`${tabs}${C.me ? composerHtml({ id: 'cmTopC' }) : ''}${C.feedTab === 'all' || !C.me ? '<div id="cmSugStrip" class="cm-sugstrip-at"></div>' : ''}<div id="cmFeedList" class="cm-list"></div><div class="cm-more-load" id="cmMoreLoad"></div>`, { title: 'المجتمع' });
  if (C.me) bindComposer($('#cmTopC'), p => { prependToFeed(p); toast('تم النشر'); });
  $$('.cm-tabs [data-tab]', root).forEach(b => b.onclick = () => { C.feedTab = b.dataset.tab; viewFeed(root); });
  fillAside();
  await paged($('#cmFeedList'), before => api('c_feed', { query: { tab: C.feedTab, before } }), C.feedTab === 'following' ? 'لا توجد منشورات بعد — تابع حسابات لترى منشوراتها هنا.' : 'لا توجد منشورات بعد — كن أول من ينشر.');
}
/** Load a list page by page (infinite scroll). */
async function paged(list, load, empty, render = items => items.map(i => postHtml(i.post, { repostBy: i.repostBy })).join('')) {
  let next = 0, busy = false, done = false;
  const more = $('#cmMoreLoad');
  const step = async () => {
    if (busy || done) return; busy = true; more && (more.innerHTML = '<span class="spin"></span>');
    try {
      const j = await load(next);
      list.insertAdjacentHTML('beforeend', (j.pinned && !list.children.length ? postHtml(j.pinned) : '') + render(j.items || []));   // «لك»: the pinned post first
      hydrateEmbeds(list);
      next = j.next || 0; done = !next;
      if (!list.children.length) list.innerHTML = `<div class="cm-empty">${esc(empty)}</div>`;
    } catch (e) { list.innerHTML || (list.innerHTML = `<div class="cm-empty">${esc(msg(e))}</div>`); done = true; }
    busy = false; more && (more.innerHTML = '');
  };
  await step();
  if (more && 'IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) step(); if (done) io.disconnect(); }, { rootMargin: '600px' }); io.observe(more); }
}
/* block / mute / restrict (as on X) */
const REL_TXT = {
  block: { on: h => `حُظر @${h} — لن يرى منشوراتك ولن يتمكن من التفاعل معك`, off: h => `أُلغي حظر @${h}`, ask: h => `حظر @${h}؟\nلن يتمكن من متابعتك أو رؤية منشوراتك أو التفاعل معك، ولن ترى منشوراته. تُلغى المتابعة بينكما.` },
  mute: { on: h => `كُتم @${h} — لن تظهر لك منشوراته (دون أن يعلم)`, off: h => `أُلغي كتم @${h}` },
  restrict: { on: h => `قُيّد @${h} — ردوده على منشوراتك يراها هو وأنت فقط`, off: h => `أُلغي تقييد @${h}` },
};
async function setRel(handle, kind, on) {
  if (needLogin('سجّل الدخول أولًا')) return null;
  if (on && REL_TXT[kind].ask && !confirm(REL_TXT[kind].ask(handle))) return null;
  try {
    const j = await api('c_rel', { form: { handle, kind, on: on ? 1 : 0 } });
    toast(REL_TXT[kind][on ? 'on' : 'off'](handle));
    if (on && kind !== 'restrict') $$('.cm-post').forEach(el => { const a = el.querySelector('.cm-av-link'); if (a && a.getAttribute('href') === link('u/' + handle)) el.remove(); });
    if (C.view === 'user' && C.viewUser === handle) { C.arg = null; show(currentArg()); }
    return j.rel;
  } catch (e) { toast(msg(e)); return null; }
}
async function relList(kind) {
  const T = { block: ['الحسابات المحظورة', 'إلغاء الحظر', 'لم تحظر أحدًا.'], mute: ['الحسابات المكتومة', 'إلغاء الكتم', 'لم تكتم أحدًا.'], restrict: ['الحسابات المقيّدة', 'إلغاء التقييد', 'لم تقيّد أحدًا.'] }[kind];
  const el = modal(T[0], '<div class="cm-loading"><span class="spin"></span></div>');
  const draw = list => { $('.cm-modal-body', el).innerHTML = list.length ? list.map(u => `<div class="cm-person"><a href="${link('u/' + u.handle)}">${avatar(u, 'sm')}<span><b>${esc(u.name)}${badge(u)}</b><small dir="ltr">@${esc(u.handle)}</small></span></a><button class="btn ghost sm" data-unrel="${esc(u.handle)}">${T[1]}</button></div>`).join('') : `<div class="cm-empty">${T[2]}</div>`; };
  let list = [];
  try { list = (await api('c_rels', { query: { kind } })).people; draw(list); } catch (e) { $('.cm-modal-body', el).innerHTML = `<div class="cm-empty">${esc(msg(e))}</div>`; return; }
  $('.cm-modal-body', el).onclick = async e => { const b = e.target.closest('[data-unrel]'); if (!b) return; b.disabled = true; const r = await setRel(b.dataset.unrel, kind, false); if (r) { list = list.filter(u => u.handle !== b.dataset.unrel); draw(list); } else b.disabled = false; };
}
function profMenu(btn, u) {
  const r = u.rel || {}, h = u.handle;
  popMenu(btn, [
    { icon: 'copy', label: 'نسخ رابط الحساب', run: () => app().copy && app().copy(location.origin + link('u/' + h), 'نُسخ الرابط') },
    { icon: 'volume-x', label: r.mute ? `إلغاء كتم @${h}` : `كتم @${h}`, run: () => setRel(h, 'mute', !r.mute) },
    { icon: 'block', label: r.block ? `إلغاء حظر @${h}` : `حظر @${h}`, danger: !r.block, run: () => setRel(h, 'block', !r.block) },
    ...(C.me && C.me.canLimit ? [{ icon: 'shield', label: u.limitedUntil ? `تعديل تقييد @${h} (إدارة)` : `تقييد @${h} (إدارة)`, run: () => limitBox(h, u) }] : []),
  ]);
}
/** Admin limit from the community (admin, or a role with «تقييد أعضاء المجتمع»): read-only for a set time. */
const LIMIT_OPTS = [[1, 'ساعة'], [6, '٦ ساعات'], [24, 'يوم'], [72, '٣ أيام'], [168, 'أسبوع'], [720, 'شهر'], ['d', 'عدد أيام…']];
function limitBox(h, u) {
  const lim = u && u.limitedUntil && u.limitedUntil * 1000 > Date.now();
  const el = modal(`تقييد \u2066@${h}\u2069`, `<div class="cm-form">
    <p class="cm-hint" style="margin:0">${lim ? `مقيّد حاليًا حتى ${esc(new Date(u.limitedUntil * 1000).toLocaleString(LOC(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }))}. ` : ''}المقيَّد يتصفح ويقرأ فقط: لا ينشر ولا يرد ولا يعيد النشر ولا يعجب ولا يتابع حتى تنتهي المدة، ثم يُرفع التقييد تلقائيًا.</p>
    <label><span>المدة</span><select id="cmLimH">${LIMIT_OPTS.map(([v, l]) => `<option value="${v}"${v === 24 ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label id="cmLimDW" hidden><span>عدد الأيام</span><input id="cmLimD" type="number" min="1" max="365" inputmode="numeric"></label>
    <label><span>السبب <em>(يظهر له — اختياري)</em></span><input id="cmLimN" maxlength="180" placeholder="مثال: مخالفة شروط المجتمع"></label>
    <button class="btn gold lg" id="cmLimGo">تقييد الحساب</button>
    <button class="btn ghost" id="cmLimOff">إلغاء التقييد</button></div>`);
  $('#cmLimH', el).onchange = e => { $('#cmLimDW', el).hidden = e.target.value !== 'd'; };
  const send = async (hours, b) => {
    b.disabled = true;
    try { const j = await api('c_limit', { form: { handle: h, hours, note: hours ? $('#cmLimN', el).value.trim() : '' } }); if (u) u.limitedUntil = j.limitedUntil; closeModal(); toast(hours ? `قُيّد @${h} حتى ${new Date(j.limitedUntil * 1000).toLocaleString(LOC(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}` : `أُلغي تقييد @${h}`); }
    catch (er) { toast(msg(er)); b.disabled = false; }
  };
  $('#cmLimGo', el).onclick = e => { const v = $('#cmLimH', el).value; const hrs = v === 'd' ? Number($('#cmLimD', el).value || 0) * 24 : Number(v); if (!(hrs > 0)) { toast('اكتب عدد أيام التقييد'); return; } send(hrs, e.currentTarget); };
  $('#cmLimOff', el).onclick = e => send(0, e.currentTarget);
}
async function viewUser(root, handle, tab = 'posts') {
  C.view = 'user'; C.viewUser = handle;
  root.innerHTML = shell('<div class="cm-loading"><span class="spin"></span></div>', { title: '', back: true });
  fillAside();
  let j; try { j = await api('c_user', { query: { handle, tab: ['posts', 'replies', 'media', 'likes'].includes(tab) ? tab : 'posts' } }); if (C.view !== 'user' || C.viewUser !== handle) return; }
  catch (e) { $('.cm-main', root).innerHTML = `<header class="cm-top"><button class="icon-btn" data-cm="back" aria-label="رجوع">${icon('chev-r')}</button><h1>الحساب</h1></header><div class="cm-empty">${e.code === 'not_found' ? 'هذا الحساب غير موجود.' : esc(msg(e))}</div>`; return; }
  const u = j.user, mine = C.me && C.me.handle === u.handle;
  const joined = new Date(u.created * 1000).toLocaleDateString(LOC(), { month: 'long', year: 'numeric' });
  const t = (k, l) => `<a role="tab" href="${link('u/' + u.handle + (k === 'posts' ? '' : '/' + k))}" aria-selected="${tab === k || (k === 'posts' && !['replies', 'media', 'likes'].includes(tab))}">${l}</a>`;
  $('.cm-main', root).innerHTML = `<header class="cm-top"><button class="icon-btn" data-cm="back" aria-label="رجوع">${icon('chev-r')}</button><h1>${esc(u.name)}${badge(u)}<small>${AR(u.posts)} منشور</small></h1></header>
    <div class="cm-prof">
      <div class="cm-cover">${u.cover ? `<img src="${esc(u.cover)}" alt="">` : ''}</div>
      <div class="cm-prof-row">${avatar(u, 'xl')}<div class="cm-prof-act">${!mine && C.me ? `<button class="icon-btn cm-prof-more" data-cm="profmenu" aria-label="المزيد">${icon('dots')}</button>` : ''}${mine ? `<button class="btn ghost" data-cm="editprofile">تعديل الملف الشخصي</button>` : j.blocked && u.rel && u.rel.block ? `<button class="btn danger-o" data-unblock="${esc(u.handle)}">محظور</button>` : j.blocked ? '' : (C.me ? `<button class="${u.iFollow ? 'btn ghost cm-following' : 'btn gold'}" data-follow="${esc(u.handle)}" data-on="${u.iFollow ? 1 : 0}" data-back="${u.followsMe ? 1 : 0}">${u.iFollow ? 'تتابعه' : u.followsMe ? 'رد المتابعة' : 'متابعة'}</button>` : `<button class="btn gold" data-cm="login">متابعة</button>`)}</div></div>
      <h2 class="cm-prof-name">${esc(u.name)}${badge(u, 9)}</h2>
      <p class="cm-prof-handle" dir="ltr">@${esc(u.handle)}${u.followsMe ? ' <span class="cm-chip">يتابعك</span>' : ''}</p>
      ${badgeChips(u)}
      ${j.suspended ? '<p class="cm-note">هذا الحساب موقوف.</p>' : ''}
      ${j.blocked ? `<p class="cm-note">${u.rel && u.rel.blockedMe ? 'لا يمكنك عرض منشورات هذا الحساب أو التفاعل معه.' : 'لقد حظرت هذا الحساب — لا يمكنه رؤية منشوراتك أو التفاعل معك.'}</p>` : ''}
      ${u.rel && u.rel.mute && !j.blocked ? '<p class="cm-note soft">هذا الحساب مكتوم — لا تظهر منشوراته في صفحتك الرئيسية.</p>' : ''}
      ${u.bio ? `<p class="cm-prof-bio" dir="auto">${richText(u.bio)}</p>` : ''}
      <p class="cm-prof-meta">${u.location ? `<span>${icon('pin')}${esc(u.location)}</span>` : ''}${u.website ? `<span>${icon('link')}<a href="${esc(u.website)}" target="_blank" rel="nofollow noopener ugc">${esc(u.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 30))}</a></span>` : ''}<span>${icon('calendar')}انضم في ${esc(joined)}</span></p>
      <p class="cm-prof-stats"><a href="${link('u/' + u.handle + '/following')}"><b>${AR(u.following)}</b> يتابع</a><a href="${link('u/' + u.handle + '/followers')}"><b>${AR(u.followers)}</b> متابِع</a></p>
    </div>
    <nav class="cm-tabs" role="tablist">${t('posts', 'المنشورات')}${t('replies', 'الردود')}${t('media', 'الوسائط')}${t('likes', 'الإعجابات')}</nav>
    <div id="cmFeedList" class="cm-list">${j.pinned ? postHtml(j.pinned) : ''}${j.items.map(i => postHtml(i.post, { repostBy: i.repostBy })).join('')}</div><div class="cm-more-load" id="cmMoreLoad"></div>`;
  C.profUser = u;
  const pm = $('[data-cm="profmenu"]', root); if (pm) pm.onclick = e => { e.stopPropagation(); profMenu(pm, u); };
  const ub = $('[data-unblock]', root); if (ub) ub.onclick = () => setRel(u.handle, 'block', false);
  const list = $('#cmFeedList'); hydrateEmbeds(list);
  if (j.blocked) { list.innerHTML = ''; $('.cm-tabs', root)?.remove(); return; }
  if (!list.children.length) list.innerHTML = `<div class="cm-empty">${tab === 'likes' ? 'لا إعجابات بعد.' : tab === 'media' ? 'لا صور أو فيديو بعد.' : tab === 'replies' ? 'لا ردود بعد.' : mine ? 'لم تنشر شيئًا بعد — اكتب أول منشور لك.' : 'لا منشورات بعد.'}</div>`;
  if (j.next) { let next = j.next; await paged(list, () => api('c_user', { query: { handle, tab, before: next } }).then(r => { next = r.next; return r; }), ''); }
}
/** Followers / following as a full page with tabs, search and endless scrolling (as on X). */
const PEOPLE_TABS = [['verified', 'الموثَّقون'], ['followers', 'المتابِعون'], ['following', 'يتابع']];
async function viewPeople(root, handle, list) {
  C.view = 'people'; C.viewUser = handle;
  const empty = { verified: 'لا يوجد متابِعون موثَّقون بعد.', followers: 'لا يوجد متابِعون بعد.', following: 'لا يتابع أحدًا بعد.' };
  root.innerHTML = shell(`<header class="cm-top cm-top-people"><button class="icon-btn" data-cm="back" aria-label="رجوع">${icon('chev-r')}</button><h1 id="cmPplHead">@${esc(handle)}</h1>
    <nav class="cm-tabs cm-tabs-people" role="tablist">${PEOPLE_TABS.map(([k, l]) => `<a role="tab" data-k="${k}" href="${link('u/' + handle + '/' + k)}" aria-selected="${k === list}">${l}</a>`).join('')}</nav></header>
    <form class="cm-search-box cm-ppl-search" id="cmPplF" role="search"><span>${icon('search')}</span><input id="cmPplQ" type="search" placeholder="ابحث بالاسم أو المعرّف" aria-label="بحث في القائمة" autocomplete="off"></form>
    <div id="cmPplList" class="cm-list cm-ppl"></div><div class="cm-more-load" id="cmMoreLoad"></div>`, { title: '' });
  fillAside();
  const box = $('#cmPplList'), more = $('#cmMoreLoad');
  let gen = 0, next = 0, busy = false, done = false, q = '';
  const step = async () => {
    if (busy || done) return; busy = true; const g = gen; more.innerHTML = '<span class="spin"></span>';
    try {
      const j = await api('c_people', { query: { handle, list, off: next, q } });
      if (g !== gen) return;
      if (j.user) $('#cmPplHead').innerHTML = `${esc(j.user.name)}${badge(j.user)}<small><bdi dir="ltr">@${esc(j.user.handle)}</bdi></small>`;
      box.insertAdjacentHTML('beforeend', j.people.map(personRow).join(''));
      next = j.next || 0; done = !next;
      if (!box.children.length) box.innerHTML = `<div class="cm-empty">${q ? 'لا توجد نتائج مطابقة.' : empty[list]}</div>`;
    } catch (e) { if (g === gen) { box.innerHTML || (box.innerHTML = `<div class="cm-empty">${e.code === 'not_found' ? 'هذا الحساب غير موجود.' : esc(msg(e))}</div>`); done = true; } }
    finally { if (g === gen) { busy = false; more.innerHTML = ''; if (!done && more.getBoundingClientRect().top < innerHeight + 600) step(); } }
  };
  const reset = () => { gen++; next = 0; busy = false; done = false; box.innerHTML = ''; step(); };
  let t; $('#cmPplQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { const v = e.target.value.trim().replace(/^@/, ''); if (v === q) return; q = v; reset(); }, 300); };
  $('#cmPplF').onsubmit = e => e.preventDefault();
  $('.cm-tabs-people', root).onclick = e => { const a = e.target.closest('a[href]'); if (!a || e.ctrlKey || e.metaKey) return; e.preventDefault(); if (a.getAttribute('aria-selected') !== 'true' && app().go) app().go('community/u/' + handle + '/' + a.dataset.k, true); };
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (!document.contains(more)) { io.disconnect(); return; } if (es.some(x => x.isIntersecting)) step(); }, { rootMargin: '600px' }); io.observe(more); }
  await step();
}
async function viewThread(root, id) {
  C.view = 'thread'; C.threadId = id;
  root.innerHTML = shell('<div class="cm-loading"><span class="spin"></span></div>', { title: 'المنشور', back: true });
  fillAside();
  let j; try { j = await api('c_thread', { query: { id, view: 1 } }); if (C.view !== 'thread' || C.threadId !== id) return; } catch (e) { $('.cm-main', root).insertAdjacentHTML('beforeend', `<div class="cm-empty">${e.code === 'not_found' ? 'هذا المنشور غير موجود.' : esc(msg(e))}</div>`); $('.cm-loading', root)?.remove(); return; }
  $('.cm-loading', root)?.remove();
  $('.cm-main', root).insertAdjacentHTML('beforeend', `<div class="cm-list">${j.ancestors.map(p => postHtml(p, { thread: true })).join('')}${postHtml(j.post, { big: true })}</div>
    ${C.me && !j.post.gone && j.post.canReply === false ? `<div class="cm-login-strip"><span>${icon('reply')} ${esc(RULE_NOTE[j.post.replyRule] || ERR.c_blocked)}</span></div>` : ''}
    ${C.me && !j.post.gone && j.post.canReply !== false ? composerHtml({ id: 'cmRC', placeholder: 'اكتب ردك', reply: id, compact: true }) : (!C.me ? `<div class="cm-login-strip"><span>سجّل الدخول لتشارك في النقاش</span><button class="btn gold sm" data-cm="login">دخول</button></div>` : '')}
    <div id="cmReplies" class="cm-list">${j.replies.map(p => postHtml(p)).join('')}</div>`);
  hydrateEmbeds(root);
  const big = $('.cm-post.big', root); big && big.scrollIntoView({ block: 'center' });
  if ($('#cmRC')) bindComposer($('#cmRC'), p => { $('#cmReplies').insertAdjacentHTML('afterbegin', postHtml(p)); hydrateEmbeds($('#cmReplies')); const t = C.posts.get(id); if (t) { t.replies++; refreshPost(id); } });
}
async function viewNotifs(root) {
  C.view = 'notifs';
  if (!C.me) { go(''); return; }
  root.innerHTML = shell('<div class="cm-loading"><span class="spin"></span></div>', { title: 'الإشعارات' });
  fillAside();
  let j; try { j = await api('c_notifs', { query: { mark: 1 } }); if (C.view !== 'notifs') return; } catch (e) { $('.cm-loading', root).outerHTML = `<div class="cm-empty">${esc(msg(e))}</div>`; return; }
  C.unread = 0; $$('.cm-dotc').forEach(x => x.remove()); syncNavBadge();
  const T = { like: ['heart-f', 'r', 'أعجبه منشورك'], repost: ['repost', 'g', 'أعاد نشر منشورك'], reply: ['reply', 'b', 'ردّ عليك'], quote: ['quote', 'b', 'اقتبس منشورك'], follow: ['user', 'gold', 'بدأ متابعتك'], mention: ['reply', 'b', 'أشار إليك'] };
  $('.cm-loading', root).outerHTML = `<div class="cm-list">${j.items.length ? j.items.map(n => { const [ic, c, l] = T[n.type] || ['bell', 'b', '']; const href = n.type === 'follow' ? link('u/' + n.actor.handle) : n.post ? link('p/' + n.post.id) : '#';
    return `<a class="cm-notif ${n.seen ? '' : 'new'}" href="${href}"><span class="cm-n-ic ${c}">${icon(ic)}</span><div>${avatar(n.actor, 'sm')}<p><b>${esc(n.actor.name)}</b>${badge(n.actor)} ${l}<span class="cm-time"> · ${ago(n.created)}</span></p>${n.post && n.post.text && !['follow'].includes(n.type) ? `<p class="cm-n-text" dir="auto">${esc(n.post.text.slice(0, 180))}</p>` : ''}</div></a>`; }).join('') : '<div class="cm-empty">لا إشعارات بعد — حين يتفاعل أحد مع منشوراتك ستظهر هنا.</div>'}</div>`;
}
async function viewSearch(root, q = '') {
  C.view = 'search';
  root.innerHTML = shell(`<form class="cm-search-box big" data-cm="searchform"><span>${icon('search')}</span><input name="q" value="${esc(q)}" placeholder="ابحث عن أشخاص أو منشورات أو #وسم" aria-label="بحث"></form><div id="cmSR"></div><div id="cmFeedList" class="cm-list"></div><div class="cm-more-load" id="cmMoreLoad"></div>`, { title: 'استكشف' });
  fillAside();
  if (!q) { $('#cmFeedList').innerHTML = '<div class="cm-empty">ابحث باسم شخص أو @اسم_مستخدم أو كلمة أو #وسم.</div>'; return; }
  let first = true;
  await paged($('#cmFeedList'), async before => { const j = await api('c_search', { query: { q, before } }); if (first && j.people.length) $('#cmSR').innerHTML = `<div class="cm-card flat"><h3>أشخاص</h3>${j.people.map(personRow).join('')}</div>`; first = false; return j; }, 'لا نتائج.');
}
function editProfile() {
  const me = C.me; if (!me) return;
  const el = modal('تعديل الملف الشخصي', `<form class="cm-form" id="cmPF">
    <div class="cm-pf-cover">${me.cover ? `<img src="${esc(me.cover)}" alt="">` : ''}<label class="cm-pf-up">${icon('image')}<span>الغلاف</span><input type="file" accept="image/*" hidden data-up="cover"></label></div>
    <div class="cm-pf-av">${avatar(me, 'xl')}<label class="cm-pf-up">${icon('image')}<input type="file" accept="image/*" hidden data-up="avatar"></label></div>
    <label><span>الاسم</span><input name="name" maxlength="50" value="${esc(me.name)}" required></label>
    <label><span>اسم المستخدم</span><div class="cm-at"><b>@</b><input name="handle" maxlength="20" dir="ltr" value="${esc(me.handle)}"></div></label>
    <label><span>نبذة</span><textarea name="bio" maxlength="160" rows="3">${esc(me.bio || '')}</textarea></label>
    <label><span>الموقع (المدينة)</span><input name="location" maxlength="40" value="${esc(me.location || '')}"></label>
    <label><span>رابط</span><input name="website" dir="ltr" maxlength="180" value="${esc(me.website || '')}" placeholder="https://"></label>
    <label><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" value="${esc(me.email || '')}" placeholder="name@example.com"></label>
    <details class="cm-pw"><summary>تغيير كلمة المرور</summary><label><span>كلمة المرور الحالية</span><input name="password" type="password" autocomplete="current-password"></label><label><span>كلمة المرور الجديدة</span><input name="newPassword" type="password" minlength="8" autocomplete="new-password"></label></details>
    <p class="cm-err" id="cmPFErr" role="alert"></p>
    <button class="btn gold lg" type="submit">حفظ</button></form>`, { wide: true });
  const up = { avatar: null, cover: null };
  $$('[data-up]', el).forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const k = inp.dataset.up;
    const box = k === 'avatar' ? $('.cm-pf-av .cm-av', el) : $('.cm-pf-cover', el);
    box.classList.add('busy');
    try { const fd = new FormData(); fd.append('file', f); fd.append('kind', k); const j = await api('c_upload', { form: fd }); up[k] = j.path; if (k === 'avatar') box.innerHTML = `<img src="${esc(j.url)}" alt="">`; else { $('img', box)?.remove(); box.insertAdjacentHTML('afterbegin', `<img src="${esc(j.url)}" alt="">`); } }
    catch (e) { toast(msg(e)); }
    box.classList.remove('busy');
  });
  $('#cmPF').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target); if (up.avatar) fd.append('avatar', up.avatar); if (up.cover) fd.append('cover', up.cover);
    if (!fd.get('newPassword')) { fd.delete('newPassword'); fd.delete('password'); }
    const b = $('button[type="submit"]', e.target); b.disabled = true; $('#cmPFErr').textContent = '';
    try { const j = await api('c_profile_save', { form: fd }); C.csrf = j.csrf || C.csrf; const old = me.handle; await loadMe(); closeModal(); toast('حُفظ ملفك الشخصي'); C.arg = null; if (C.view === 'user') go('u/' + C.me.handle); else show(currentArg()); if (old !== C.me.handle) toast('تغيّر اسم المستخدم — رابط ملفك الجديد: @' + C.me.handle); }
    catch (er) { $('#cmPFErr').textContent = msg(er); b.disabled = false; }
  };
}
function meMenu(btn) {
  popMenu(btn, [
    { icon: 'user', label: 'ملفي الشخصي', run: () => go('u/' + C.me.handle) },
    { icon: 'gear', label: 'تعديل الملف الشخصي', run: editProfile },
    { icon: 'block', label: 'الحسابات المحظورة', run: () => relList('block') },
    { icon: 'volume-x', label: 'الحسابات المكتومة', run: () => relList('mute') },
    { icon: 'logout', label: `تسجيل خروج @${C.me.handle}`, danger: true, run: async () => { try { await api('c_logout', { form: {} }); } catch { } C.me = null; C.csrf = ''; C.unread = 0; syncNavBadge(); toast('سُجّل خروجك'); C.arg = null; show(currentArg()); } },
  ]);
}

/* ------------------------------------------------------------------ events & mounting */
document.addEventListener('click', e => {
  const root = $('#cmRoot'); if (!root || !root.contains(e.target) && !e.target.closest('.cm-modal')) return;
  const a = e.target.closest('[data-act]');
  if (a && (a.dataset.act === 'ayahplay' || a.dataset.act === 'trackplay')) { onPostAction(a, e); return; }   // also in the composer preview
  if (a && a.closest('.cm-post') && !a.closest('.cm-c-att')) { onPostAction(a, e); return; }
  const sx = e.target.closest('[data-sughide]');
  if (sx) { e.preventDefault(); e.stopPropagation(); sugHide(sx.dataset.sughide); return; }
  const f = e.target.closest('[data-follow]');
  if (f) { e.preventDefault(); const on = f.dataset.on !== '1'; follow(f.dataset.follow, on, f); return; }
  const c = e.target.closest('[data-cm]');
  if (c) {
    const k = c.dataset.cm;
    if (k === 'compose') composeModal();
    else if (k === 'login') authModal('login');
    else if (k === 'signup') authModal('signup');
    else if (k === 'back') { if (history.length > 1) history.back(); else go(''); }
    else if (k === 'editprofile') editProfile();
    else if (k === 'memenu') meMenu(c);
    else if (k === 'profmenu' && C.profUser) profMenu(c, C.profUser);
    return;
  }
  const qo = e.target.closest('[data-open]');
  if (qo && !e.target.closest('button') && !qo.closest('.cm-modal')) { e.preventDefault(); go('p/' + qo.dataset.open); return; }
  // tapping a post's body opens it (but not links, buttons, media)
  const post = e.target.closest('.cm-post:not(.big)');
  if (post && !e.target.closest('a,button,video,.cm-embed:not(.cm-quote .cm-embed),.cm-c-att,textarea,input,[data-open]') && !getSelection().toString() && !post.closest('.cm-modal')) go('p/' + post.dataset.id);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-cm="searchform"]'); if (!f) return;
  e.preventDefault(); const q = new FormData(f).get('q').trim(); if (q) go('search/' + encodeURIComponent(q));
});
function syncNavBadge() {
  $$('[data-route="community"]').forEach(a => { let d = $('.cm-navdot', a); if (C.unread && !d) { a.insertAdjacentHTML('beforeend', '<i class="cm-navdot" aria-label="إشعارات جديدة"></i>'); } else if (!C.unread && d) d.remove(); });
}
async function show(arg = '') {
  const root = $('#cmRoot'); if (!root) return;
  arg = String(arg || '');
  if (C.arg === arg && root.dataset.ready) return;   // site data refresh: keep the page as it is
  C.arg = arg; root.dataset.ready = '1';
  if (!C.ready) C.ready = loadMe();
  await C.ready;
  if (!C.cfg.enabled) { root.innerHTML = '<div class="cm-empty big">المجتمع متوقف حاليًا.</div>'; return; }
  syncNavBadge();
  clearInterval(C.poll);
  C.poll = setInterval(async () => { if (document.hidden || !C.me) return; const u = C.unread; await loadMe(); if (C.unread !== u) { syncNavBadge(); const nav = $('.cm-nav a[href$="/notifications"]'); if (nav) { $('.cm-dotc', nav)?.remove(); if (C.unread) nav.insertAdjacentHTML('beforeend', `<i class="cm-dotc">${C.unread}</i>`); } } }, 60000);
  const [a, b, c] = arg.split('/');
  if (a === 'u' && b && ['followers', 'following', 'verified'].includes(c)) return viewPeople(root, b.toLowerCase(), c);
  if (a === 'u' && b) return viewUser(root, b.toLowerCase(), c || 'posts');
  if (a === 'p' && b) return viewThread(root, Number(b));
  if (a === 'notifications') return viewNotifs(root);
  if (a === 'search') return viewSearch(root, decodeURIComponent(arg.slice(7)));
  if (a === 'login' && !C.me) { await viewFeed(root); authModal('login'); return; }
  if (a === 'signup' && !C.me) { await viewFeed(root); authModal('signup'); return; }
  return viewFeed(root);
}
/** From anywhere on the site (ayah of the day, the designer): open «منشور جديد» with an ayah or a file attached. */
async function compose(opts = {}) {
  if (!C.ready) C.ready = loadMe();
  await C.ready;
  if (!C.cfg.enabled) { toast('المجتمع متوقف حاليًا.'); return; }
  composeModal(opts);
}
window.BZCommunity = { show, compose };
// a badge on the menu link even before the community is opened
setTimeout(async () => { if (!C.ready) C.ready = loadMe(); await C.ready; syncNavBadge(); }, 2500);
})();
