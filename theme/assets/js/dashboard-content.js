/* Dashboard pages: overview & content management */
(() => {
'use strict';
const B = window.BZDash;
const { D, PAGES, api, commit, save, openModal, closeModal, confirmBox, toast, busy, can, esc, icon, $, $$, clone, uid, SURAHS, fmtDate, ago, num, dur, size, mediaUrl, ytId, toLocalInput, fromLocalInput, copyText, reciters, tracks, reciterName, itemStatus, badge, upsert, getStats, uploadFile, errMsg, topActions } = B;

/* ================================================================== shared pickers */
/** Media picker: upload by drop/click, or type a path/URL; shows a preview. */
function pickerHtml(id, kind, value, { label = '', help = '', fallbackImg = '' } = {}) {
  return `<div class="field full picker" data-picker="${id}" data-kind="${kind}">
    ${label ? `<span class="lbl">${label}</span>` : ''}
    <div class="picker-preview" id="${id}Prev"></div>
    <label class="drop" id="${id}Drop">${icon('upload')}<span>${kind === 'audio' ? 'اسحب ملف الصوت هنا أو اضغط للاختيار (MP3 / M4A)' : 'اسحب صورة هنا أو اضغط للاختيار (JPG / PNG / WEBP)'}</span><input type="file" accept="${kind === 'audio' ? 'audio/*,.mp3,.m4a' : 'image/*'}"></label>
    <div class="progress" id="${id}Prog" hidden><i></i></div>
    <input type="text" id="${id}" value="${esc(value || '')}" placeholder="${kind === 'audio' ? 'أو مسار الملف على الموقع/رابط مباشر — مثال: باوزير/سورة الملك.mp3' : 'أو مسار/رابط الصورة'}" dir="auto" data-fallback="${esc(fallbackImg)}">
    ${help ? `<span class="help">${help}</span>` : ''}
  </div>`;
}
function bindPicker(id, { onDuration } = {}) {
  const wrap = $(`[data-picker="${id}"]`); if (!wrap) return;
  const kind = wrap.dataset.kind, input = $('#' + id), prev = $(`#${id}Prev`), drop = $(`#${id}Drop`), prog = $(`#${id}Prog`);
  const show = () => {
    const u = input.value.trim();
    if (kind === 'audio') {
      prev.innerHTML = u ? `<audio controls preload="metadata" src="${esc(mediaUrl(u))}"></audio>` : '<span class="meta">لم يُحدَّد ملف صوت بعد</span>';
      const au = prev.querySelector('audio');
      if (au) au.onloadedmetadata = () => { if (onDuration && Number.isFinite(au.duration)) onDuration(au.duration); };
    } else {
      const src = u || input.dataset.fallback;
      prev.innerHTML = src ? `<img src="${esc(mediaUrl(src))}" alt="" onerror="this.style.opacity=.2"><span class="meta">${esc(u || input.dataset.fallbackLabel || 'صورة القارئ (افتراضي)')}</span>${u ? `<button type="button" class="icon-btn danger" data-clear title="إزالة">${icon('close')}</button>` : ''}` : '<span class="meta">بدون صورة</span>';
      prev.querySelector('[data-clear]')?.addEventListener('click', () => { input.value = ''; show(); });
    }
  };
  input.addEventListener('change', show);
  const handle = async file => {
    if (!file) return;
    prog.hidden = false; prog.firstElementChild.style.width = '0%'; drop.hidden = true;
    try {
      const j = await uploadFile(file, kind, p => { prog.firstElementChild.style.width = Math.round(p * 100) + '%'; });
      input.value = j.url; show(); toast('تم رفع الملف');
    } catch (e) { toast(errMsg(e), 'bad', 5000); }
    finally { prog.hidden = true; drop.hidden = false; }
  };
  drop.querySelector('input').onchange = e => handle(e.target.files[0]);
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => handle(e.dataTransfer.files[0]));
  show();
  return { show };
}
const surahOptions = sel => `<option value="0">— بدون تحديد —</option>` + SURAHS.map((n, i) => `<option value="${i + 1}"${Number(sel) === i + 1 ? ' selected' : ''}>${i + 1}. ${n}</option>`).join('');
const reciterOptions = sel => reciters().map(r => `<option value="${esc(r.id)}"${String(sel) === String(r.id) ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
/* «المجموعات»: recitations grouped by the admin (a year, a Ramadan, a mosque…) — kept in site.collections, each recitation
   points at one with «collection». Shown on the site and the apps as their own row and page. */
const COLS = () => (D.content.site.collections || []).filter(c => c && c.id && String(c.name || '').trim());
const COL_ICONS = [['calendar', 'تقويم'], ['moon', 'هلال'], ['book', 'مصحف'], ['mic', 'تلاوة'], ['heart', 'قلب'], ['bookmark', 'علامة']];
const colOptions = (sel, rid) => '<option value="">بدون مجموعة</option>' + COLS().filter(c => !rid || !c.reciterId || c.reciterId === rid || c.id === sel)
  .map(c => `<option value="${esc(c.id)}"${String(sel || '') === c.id ? ' selected' : ''}>${esc(c.name)}${c.reciterId ? ' — ' + esc(reciterName(c.reciterId)) : ''}</option>`).join('');
/** The collections: their names, reciter, icon and order; «مميّزة» shows first with a gold frame. */
function collectionsManager() {
  const list = clone(D.content.site.collections || []);
  const cnt = id => (D.content.recitations || []).filter(t => !t.deletedAt && t.collection === id).length;
  openModal({
    title: 'المجموعات', size: 'lg',
    body: `<p class="muted small" style="margin-top:0">جمّع التلاوات في مجموعات (سنة، رمضان، مسجد…) تظهر في الموقع والتطبيقين بصف وصفحة خاصة. تختار المجموعة لكل تلاوة من نموذجها، أو عند «رفع عدة تلاوات»، أو بتحديد عدة تلاوات ثم «نقل إلى مجموعة».</p>
      <div id="colList" style="display:grid;gap:10px"></div>
      <button type="button" class="btn" id="colAdd" style="margin-top:10px">${icon('plus')}مجموعة جديدة</button>`,
    foot: `<button class="btn" data-close>إغلاق</button><button class="btn primary" id="colSave">حفظ المجموعات</button>`,
  });
  const draw = () => {
    $('#colList').innerHTML = list.length ? list.map((c, i) => `<div class="card" data-c="${i}" style="padding:12px;display:grid;gap:8px;grid-template-columns:1fr 1fr;align-items:end">
        <div class="field" style="margin:0"><label>اسم المجموعة</label><input data-f="name" value="${esc(c.name || '')}" placeholder="مثال: تلاوات ١٤٢٥هـ" maxlength="60"></div>
        <div class="field" style="margin:0"><label>القارئ</label><select data-f="reciterId"><option value="">أكثر من قارئ</option>${reciterOptions(c.reciterId || '')}</select></div>
        <div class="field" style="margin:0"><label>الأيقونة</label><select data-f="icon">${COL_ICONS.map(([k, l]) => `<option value="${k}"${(c.icon || 'calendar') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" style="margin:0"><label>وصف قصير (اختياري)</label><input data-f="desc" value="${esc(c.desc || '')}" placeholder="مثال: صلوات الحرم المكي" maxlength="80"></div>
        <div class="field" style="margin:0;grid-column:1/-1"><label>صورة الغلاف (اختياري — تظهر بدل الأيقونة)</label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <div data-cprev style="width:132px;aspect-ratio:16/10;border-radius:12px;border:1px dashed var(--line,#3a4a40);background:${c.cover ? `center/cover no-repeat url('${esc(B.mediaUrl(c.cover))}')` : 'transparent'};display:grid;place-items:center;color:var(--muted,#8a9a90);font-size:12px">${c.cover ? '' : 'بدون غلاف'}</div>
            <label class="btn sm" style="position:relative">${icon('upload')}${c.cover ? 'تغيير الصورة' : 'رفع صورة'}<input type="file" accept="image/*" data-cup style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
            ${c.cover ? `<button type="button" class="btn sm danger" data-cdel>${icon('trash')}إزالة الغلاف</button>` : ''}
            <span class="muted small" data-cprog></span></div></div>
        <div style="grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <label class="switch"><input type="checkbox" data-f="featured" ${c.featured ? 'checked' : ''}><i></i>مميّزة (تظهر أولًا بإطار ذهبي)</label>
          <span class="muted small">${num(cnt(c.id))} تلاوة</span><span style="flex:1"></span>
          <button type="button" class="icon-btn" data-up title="لأعلى" ${i ? '' : 'disabled'}>${icon('up')}</button>
          <button type="button" class="btn sm danger" data-del>${icon('trash')}حذف</button></div></div>`).join('') : '<p class="muted">لا توجد مجموعات بعد.</p>';
    $$('[data-c]').forEach(row => {
      const c = list[+row.dataset.c];
      $$('[data-f]', row).forEach(inp => inp[inp.type === 'checkbox' ? 'onchange' : 'oninput'] = () => { c[inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : inp.value; });
      $('[data-f="reciterId"]', row).onchange = e => { c.reciterId = e.target.value; };
      $('[data-f="icon"]', row).onchange = e => { c.icon = e.target.value; };
      $('[data-cup]', row).onchange = async e => {
        const f = e.target.files[0]; if (!f) return; const pr = $('[data-cprog]', row);
        try { const j = await B.uploadFile(f, 'image', p => { pr.textContent = 'جارٍ الرفع… ' + Math.round(p * 100) + '%'; }); c.cover = j.url; draw(); toast('رُفعت الصورة — اضغط «حفظ المجموعات»'); }
        catch (er) { pr.textContent = ''; toast(errMsg(er), 'bad'); }
      };
      $('[data-cdel]', row) && ($('[data-cdel]', row).onclick = () => { c.cover = ''; draw(); });
      $('[data-up]', row).onclick = () => { const i = +row.dataset.c; if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); } };
      $('[data-del]', row).onclick = async () => { const n = cnt(c.id); if (n && !(await confirmBox(`حذف «${esc(c.name)}»؟ تبقى تلاوتها (${n}) كما هي بدون مجموعة.`, { ok: 'حذف', danger: true }))) return; list.splice(+row.dataset.c, 1); draw(); };
    });
  };
  $('#colAdd').onclick = () => { list.push({ id: uid('col'), name: '', reciterId: RS.reciter || '', icon: 'calendar', desc: '', featured: false, createdAt: new Date().toISOString() }); draw(); const f = $$('#colList [data-f="name"]').pop(); f && f.focus(); };
  $('#colSave').onclick = () => busy($('#colSave'), async () => {
    if (list.some(c => !String(c.name || '').trim())) { toast('اكتب اسم كل مجموعة أو احذفها', 'bad'); return; }
    const keep = list.map(c => ({ id: c.id, name: String(c.name).trim(), reciterId: c.reciterId || '', icon: c.icon || 'calendar', cover: String(c.cover || ''), desc: String(c.desc || '').trim(), featured: !!c.featured, createdAt: c.createdAt || new Date().toISOString() }));
    const gone = (D.content.site.collections || []).map(c => c.id).filter(id => !keep.some(c => c.id === id));
    if (!(await save('site', st => { st.collections = keep; }, 'تعديل المجموعات', 'حُفظت المجموعات'))) return;
    // recitations of a deleted collection stay, without it
    if (gone.length && (D.content.recitations || []).some(t => gone.includes(t.collection))) await save('recitations', arr => arr.forEach(t => { if (gone.includes(t.collection)) delete t.collection; }), 'حذف مجموعة', '');
    closeModal(); if (RS.redraw) RS.redraw();
  });
  draw();
}
B.collectionsManager = collectionsManager;
/** a file's name made a title: no extension, no download code («[A0mZ XCEhuo]», «(1)»), no leading number («005 »), one space */
const cleanName = n => String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_]+/g, ' ')
  .replace(/[\[(（【][A-Za-z0-9_\- ]{5,}[\])）】]/g, ' ').replace(/\(\d{1,3}\)/g, ' ').replace(/^\s*\d{1,3}(?=\s)/, '')
  .replace(/\s{2,}/g, ' ').trim() || String(n || '');
/** what a recording really is, by its first bytes (downloads are often WebM named «.mp3») */
const audioKind = b => b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 'mp3' : b[0] === 0xFF && (b[1] & 0xE0) === 0xE0 ? 'mp3'
  : b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 ? 'm4a' : b[0] === 0x4F && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53 ? 'ogg'
  : b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 ? 'wav' : b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3 ? 'webm' : '';
const guessSurah = text => { const t = String(text || ''); let best = 0, len = 0; SURAHS.forEach((n, i) => { const re = new RegExp(`(سورة|سوره)\\s*${n.replace(/^ال/, '(ال)?')}(?![\\u0621-\\u064A])`); if (re.test(t) && n.length > len) { best = i + 1; len = n.length; } }); return best; };
const audioPreview = new Audio();
let previewId = '';
function togglePreview(t, btn) {
  if (previewId === t.id && !audioPreview.paused) { audioPreview.pause(); btn.innerHTML = icon('play'); return; }
  $$('[data-prev]').forEach(b => { b.innerHTML = icon('play'); });
  previewId = t.id; audioPreview.src = mediaUrl(t.audio); audioPreview.play().then(() => { btn.innerHTML = icon('pause'); }).catch(() => toast('تعذّر تشغيل الملف — تحقق من المسار', 'bad'));
  audioPreview.onended = () => { btn.innerHTML = icon('play'); };
}
function canPublish() { return can('publish'); }

/* ================================================================== overview */
PAGES.overview = async el => {
  const ts = tracks(), all = D.content.recitations || [];
  const counts = { pub: ts.filter(t => itemStatus(t)[0] === 'published').length, draft: ts.filter(t => itemStatus(t)[0] === 'draft').length, pending: ts.filter(t => t.pendingReview).length, sched: ts.filter(t => itemStatus(t)[0] === 'scheduled').length };
  const quick = [
    can('recitations') && `<button data-q="track">${icon('plus')}إضافة تلاوة</button>`,
    can('recitations') && can('media') && `<button data-q="bulk">${icon('upload')}رفع عدة تلاوات</button>`,
    can('reciters') && `<button data-q="reciter">${icon('users')}إضافة قارئ</button>`,
    can('notices') && `<button data-q="notice">${icon('bell')}إعلان جديد</button>`,
    can('push') && `<a href="#/push">${icon('send')}إرسال إشعار</a>`,
    can('settings') && `<a href="#/settings">${icon('gear')}إعدادات الموقع</a>`,
  ].filter(Boolean).join('');
  el.innerHTML = `
    <div class="grid g4" id="kpis">${can('analytics') ? '<div class="card"><span class="spin"></span></div>'.repeat(4) : ''}</div>
    <div class="grid split section-gap">
      <div class="grid" style="align-content:start">
        ${can('analytics') ? `<div class="card"><div class="card-head"><h2>الزيارات آخر 14 يومًا</h2><div class="legend"><span><i style="background:var(--gold)"></i>مشاهدات</span><span><i style="background:var(--info)"></i>زوار</span><span><i style="background:var(--ok)"></i>استماع</span></div><div class="tools"><a class="btn sm" href="#/analytics">التفاصيل</a></div></div><div id="ovChart"></div></div>` : ''}
        ${counts.pending && canPublish() ? `<div class="card"><div class="card-head"><h2>بانتظار مراجعتك</h2><span class="badge warn">${counts.pending}</span><div class="tools"><a class="btn sm" href="#/recitations/pending">عرض الكل</a></div></div><div class="rows">${ts.filter(t => t.pendingReview).slice(0, 5).map(t => `<div class="row"><img src="${esc(mediaUrl(t.image || (D.content.reciters.find(r => r.id === t.reciterId) || {}).image))}" alt=""><div class="grow"><b>${esc(t.title)}</b><small>${esc(reciterName(t.reciterId))} — أضافها ${esc(t.createdBy || '—')}</small></div><button class="btn sm primary" data-approve="${esc(t.id)}">نشر</button></div>`).join('')}</div></div>` : ''}
        <div class="card"><div class="card-head"><h2>المحتوى</h2></div><div class="grid g4">
          <div class="kpi"><span>تلاوات منشورة</span><b>${num(counts.pub)}</b></div>
          <div class="kpi"><span>مسودات ومجدولة</span><b>${num(counts.draft + counts.sched)}</b></div>
          <div class="kpi"><span>القرّاء</span><b>${num(reciters().length)}</b></div>
          <div class="kpi"><span>دروس الفقه</span><b>${num((D.content.fiqh || []).filter(x => !x.deletedAt).length)}</b></div>
        </div></div>
        ${can('analytics') ? '<div class="card"><div class="card-head"><h2>الأكثر استماعًا هذا الأسبوع</h2></div><div id="ovTop" class="rows"></div></div>' : ''}
      </div>
      <div class="grid" style="align-content:start">
        ${quick ? `<div class="card"><div class="card-head"><h2>إجراءات سريعة</h2></div><div class="quick">${quick}</div></div>` : ''}
        <div class="card"><div class="card-head"><h2>آخر النشاط</h2><span class="hint">من قام بماذا</span></div><div class="log">${(D.audit || []).slice(0, 14).map(a => `<div><em>${esc(a.user || '—')}</em><span>${esc(a.detail || a.action)}</span><small>${ago(a.at)}</small></div>`).join('') || '<p class="muted small">لا يوجد نشاط بعد.</p>'}</div></div>
      </div>
    </div>`;
  el.querySelector('.quick')?.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    ({ track: () => trackForm(), bulk: bulkUpload, reciter: () => reciterForm(), notice: () => noticeForm() })[b.dataset.q]();
  });
  el.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => busy(b, async () => { if (await save('recitations', arr => { const t = arr.find(x => x.id === b.dataset.approve); if (t) { t.status = 'published'; t.pendingReview = false; } }, 'نشر تلاوة بعد المراجعة', 'تم النشر')) B.route(); }));
  if (!can('analytics')) return;
  const s = await getStats(true, 14);
  if (!s) return;
  const today = s.series[s.series.length - 1] || {}, yest = s.series[s.series.length - 2] || {};
  const delta = (a, b) => b ? `<small>${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(100 * (a - b) / b))}% عن أمس</small>` : '<small>اليوم</small>';
  $('#kpis').innerHTML = `
    <div class="card kpi accent"><span><i class="live-dot"></i>على الموقع الآن</span><b>${num(s.active.length)}</b><small>${num(s.active.filter(x => x.audioState === 'playing').length)} يستمعون الآن</small></div>
    <div class="card kpi"><span>زوار اليوم</span><b>${num(today.visitors)}</b>${delta(today.visitors, yest.visitors)}</div>
    <div class="card kpi"><span>مشاهدات اليوم</span><b>${num(today.views)}</b>${delta(today.views, yest.views)}</div>
    <div class="card kpi"><span>مرات الاستماع اليوم</span><b>${num(today.plays)}</b>${delta(today.plays, yest.plays)}</div>`;
  $('#ovChart').innerHTML = B.chart(s.series);
  const byId = Object.fromEntries((D.content.recitations || []).map(t => [t.id, t]));
  $('#ovTop').innerHTML = s.weekTracks.filter(x => byId[x.key]).slice(0, 6).map(x => { const t = byId[x.key]; return `<div class="row"><img src="${esc(mediaUrl(t.image || (D.content.reciters.find(r => r.id === t.reciterId) || {}).image))}" alt=""><div class="grow"><b>${esc(t.title)}</b><small>${esc(reciterName(t.reciterId))}</small></div><span class="val">${num(x.count)}</span></div>`; }).join('') || '<p class="muted small">لا توجد بيانات استماع هذا الأسبوع بعد.</p>';
};

/** Simple responsive SVG chart: views (area), visitors (dashed line), plays (bars). */
B.chart = series => {
  const W = 700, H = 220, P = { l: 34, r: 8, t: 10, b: 26 };
  const max = Math.max(4, ...series.map(x => Math.max(x.views, x.visitors, x.plays)));
  const n = series.length, w = (W - P.l - P.r) / Math.max(1, n);
  const X = i => W - P.r - (i + .5) * w; // RTL: oldest on the right
  const Y = v => P.t + (H - P.t - P.b) * (1 - v / max);
  const line = k => series.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x[k]).toFixed(1)}`).join('');
  const area = `${line('views')}L${X(n - 1).toFixed(1)},${Y(0)}L${X(0).toFixed(1)},${Y(0)}Z`;
  const ticks = [0, .25, .5, .75, 1].map(f => Math.round(max * f));
  const every = Math.ceil(n / 8);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="رسم بياني للزيارات">
    ${ticks.map(t => `<line class="grid-l" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${P.l - 6}" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    ${series.map((x, i) => `<rect class="s-plays" x="${(X(i) - w * .18).toFixed(1)}" y="${Y(x.plays).toFixed(1)}" width="${(w * .36).toFixed(1)}" height="${(Y(0) - Y(x.plays)).toFixed(1)}" rx="2"><title>${x.d}: ${x.plays} استماع</title></rect>`).join('')}
    <path class="s-views-a" d="${area}"/><path class="s-views" d="${line('views')}"/><path class="s-vis" d="${line('visitors')}"/>
    ${series.map((x, i) => i % every === 0 ? `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="middle">${x.d.slice(5).replace('-', '/')}</text>` : '').join('')}
  </svg>`;
};

/* ================================================================== recitations */
const RS = { q: '', reciter: '', status: 'all', sort: 'new', sel: new Set(), page: 1 };
PAGES.recitations = async el => {
  if (D.arg === 'pending') { RS.status = 'pending'; D.arg = ''; }
  topActions(`${can('settings') ? `<button class="btn" id="colBtn">${icon('bookmark')}<span>المجموعات</span></button>` : ''}${can('media') ? `<button class="btn" id="bulkBtn">${icon('upload')}<span>رفع عدة تلاوات</span></button>` : ''}<button class="btn primary" id="addBtn">${icon('plus')}<span>تلاوة جديدة</span></button>`);
  $('#colBtn') && ($('#colBtn').onclick = collectionsManager);
  $('#addBtn').onclick = () => trackForm();
  $('#bulkBtn') && ($('#bulkBtn').onclick = bulkUpload);
  const stats = await getStats();
  const plays = (stats && stats.plays) || {};
  const draw = () => {
    const ts = tracks();
    const cnt = k => k === 'all' ? ts.length : ts.filter(t => itemStatus(t)[0] === k).length;
    let list = ts.filter(t => (RS.status === 'all' || itemStatus(t)[0] === RS.status) && (!RS.reciter || t.reciterId === RS.reciter));
    const q = RS.q.trim().toLowerCase();
    if (q) list = list.filter(t => `${t.title} ${t.surah} ${reciterName(t.reciterId)} ${(t.tags || []).join(' ')} ${t.audio}`.toLowerCase().includes(q));
    const st = t => new Date(t.createdAt || 0).getTime() || 0;
    list.sort({ new: (a, b) => st(b) - st(a) || b.order - a.order, old: (a, b) => st(a) - st(b), plays: (a, b) => (plays[b.id] || 0) - (plays[a.id] || 0), title: (a, b) => a.title.localeCompare(b.title, 'ar'), order: (a, b) => a.order - b.order }[RS.sort]);
    RS.sel = new Set([...RS.sel].filter(id => ts.some(t => t.id === id)));
    const STS = [['all', 'الكل'], ['published', 'منشورة'], ['draft', 'مسودات'], ['pending', 'بانتظار المراجعة'], ['scheduled', 'مجدولة'], ['expired', 'منتهية']];
    el.innerHTML = `${B.readNotice ? B.readNotice(ts) : ''}
      <div class="toolbar">
        <div class="search grow">${icon('search')}<input type="search" id="rq" placeholder="ابحث بالعنوان أو السورة أو القارئ أو اسم الملف" value="${esc(RS.q)}"></div>
        <select id="rr" style="width:auto"><option value="">كل القرّاء</option>${reciterOptions(RS.reciter)}</select>
        <select id="rsort" style="width:auto"><option value="new">الأحدث</option><option value="old">الأقدم</option>${stats ? '<option value="plays">الأكثر استماعًا</option>' : ''}<option value="title">حسب الاسم</option><option value="order">ترتيب العرض</option></select>
      </div>
      <div class="segs" id="rstat" style="margin-bottom:14px">${STS.map(([k, l]) => `<button data-s="${k}" class="${RS.status === k ? 'on' : ''}">${l}<span class="n">${cnt(k)}</span></button>`).join('')}</div>
      <div class="bulkbar" id="bulk" ${RS.sel.size ? '' : 'hidden'}><b>${RS.sel.size} محددة</b>
        ${canPublish() ? '<button class="btn sm" data-b="publish">نشر</button>' : ''}<button class="btn sm" data-b="draft">تحويل لمسودة</button>
        <select id="bmove" style="width:auto;min-height:34px"><option value="">نقل إلى قارئ…</option>${reciterOptions('')}</select>
        ${COLS().length ? `<select id="bcol" style="width:auto;min-height:34px"><option value="">نقل إلى مجموعة…</option>${COLS().map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="-">إخراج من المجموعة</option></select>` : ''}
        <button class="btn sm danger" data-b="delete">${icon('trash')}حذف</button><button class="btn sm" data-b="clear">إلغاء التحديد</button></div>
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="selAll" aria-label="تحديد الكل" ${list.length && list.every(t => RS.sel.has(t.id)) ? 'checked' : ''}></th><th></th><th>العنوان</th><th>القارئ</th><th>الحالة</th>${stats ? '<th>الاستماع</th>' : ''}<th>المدة</th><th>أضيفت</th><th></th></tr></thead><tbody>
        ${list.map(t => `<tr data-id="${esc(t.id)}" class="${RS.sel.has(t.id) ? 'sel' : ''}">
          <td><input type="checkbox" data-sel ${RS.sel.has(t.id) ? 'checked' : ''} aria-label="تحديد"></td>
          <td><img class="thumb" src="${esc(mediaUrl(t.image || (t.video && t.video.poster) || (D.content.reciters.find(r => r.id === t.reciterId) || {}).image))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></td>
          <td class="t-title"><b>${esc(t.title)}${t.video ? ` <span class="track-kind">${icon('film')}فيديو</span>` : ''}${t.featured ? ` <span class="badge gold">مميزة</span>` : ''}${t.collection && COLS().find(c => c.id === t.collection) ? ` <span class="badge">${esc(COLS().find(c => c.id === t.collection).name)}</span>` : ''}</b><small>${t.surahNumber && (!t.surah || t.surah === SURAHS[t.surahNumber - 1]) ? 'سورة ' + esc(SURAHS[t.surahNumber - 1]) : esc(t.surah || '')}${t.createdBy ? ` — أضافها ${esc(t.createdBy)}` : ''}</small></td>
          <td>${esc(reciterName(t.reciterId))}</td><td>${badge(t)}</td>${stats ? `<td class="num">${num(plays[t.id] || 0)}</td>` : ''}
          <td class="num">${esc(t.duration || dur(t.durationSec))}</td><td class="small muted">${fmtDate(t.createdAt)}</td>
          <td><div class="actions"><button class="icon-btn" data-prev title="استماع">${icon('play')}</button>${B.readBtn ? B.readBtn(t) : ''}<button class="icon-btn" data-a="edit" title="تعديل">${icon('edit')}</button><button class="icon-btn" data-a="dup" title="نسخ كتلاوة جديدة">${icon('dup')}</button><button class="icon-btn danger" data-a="del" title="حذف">${icon('trash')}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : `<div class="card empty">${RS.q || RS.reciter || RS.status !== 'all' ? 'لا توجد تلاوات مطابقة.' : 'لم تُضف تلاوات بعد.'}<br><button class="btn primary" id="emptyAdd">${icon('plus')}إضافة تلاوة</button></div>`}`;
    $('#rq').oninput = e => { RS.q = e.target.value; clearTimeout(RS.t); RS.t = setTimeout(() => { draw(); const i = $('#rq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200); };
    $('#rr').onchange = e => { RS.reciter = e.target.value; draw(); };
    $('#rsort').value = RS.sort; $('#rsort').onchange = e => { RS.sort = e.target.value; draw(); };
    $('#rstat').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { RS.status = b.dataset.s; draw(); } };
    $('#emptyAdd') && ($('#emptyAdd').onclick = () => trackForm());
    $('#selAll') && ($('#selAll').onchange = e => { list.forEach(t => e.target.checked ? RS.sel.add(t.id) : RS.sel.delete(t.id)); draw(); });
    el.querySelector('tbody')?.addEventListener('click', async e => {
      const tr = e.target.closest('tr'); if (!tr) return; const t = (D.content.recitations || []).find(x => x.id === tr.dataset.id); if (!t) return;
      if (e.target.matches('[data-sel]')) { e.target.checked ? RS.sel.add(t.id) : RS.sel.delete(t.id); draw(); return; }
      const pb = e.target.closest('[data-prev]'); if (pb) return togglePreview(t, pb);
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'edit') trackForm(t);
      else if (a === 'read') B.readMenu && B.readMenu(t);
      else if (a === 'dup') { const c = clone(t); c.id = uid('track'); c.title += ' (نسخة)'; c.createdAt = ''; c.status = 'draft'; delete c.pendingReview; trackForm(c, true); }
      else if (a === 'del') { if (await confirmBox(`نقل «${esc(t.title)}» إلى المحذوفات؟ يمكنك استعادتها لاحقًا.`, { ok: 'حذف', danger: true })) { if (await save('recitations', arr => { const x = arr.find(y => y.id === t.id); if (x) x.deletedAt = new Date().toISOString(); }, 'حذف تلاوة: ' + t.title, 'نُقلت إلى المحذوفات')) draw(); } }
      else if (!e.target.closest('button,input,a')) trackForm(t);
    });
    $('#bulk').onclick = async e => {
      const b = e.target.closest('[data-b]'); if (!b) return; const ids = [...RS.sel];
      if (b.dataset.b === 'clear') { RS.sel.clear(); return draw(); }
      if (b.dataset.b === 'delete' && !(await confirmBox(`نقل ${ids.length} تلاوة إلى المحذوفات؟`, { ok: 'حذف', danger: true }))) return;
      const ok = await save('recitations', arr => arr.forEach(t => { if (!ids.includes(t.id)) return; if (b.dataset.b === 'publish') { t.status = 'published'; t.pendingReview = false; } if (b.dataset.b === 'draft') t.status = 'draft'; if (b.dataset.b === 'delete') t.deletedAt = new Date().toISOString(); }), `إجراء جماعي على ${ids.length} تلاوة`);
      if (ok) { RS.sel.clear(); draw(); }
    };
    $('#bcol') && ($('#bcol').onchange = async e => { const cid = e.target.value; if (!cid) return; const ids = [...RS.sel]; const c = COLS().find(x => x.id === cid);
      if (await save('recitations', arr => arr.forEach(t => { if (!ids.includes(t.id)) return; if (cid === '-') delete t.collection; else t.collection = cid; }), cid === '-' ? `إخراج ${ids.length} تلاوة من مجموعتها` : `نقل ${ids.length} تلاوة إلى مجموعة ${c ? c.name : ''}`, cid === '-' ? 'أُخرجت من المجموعة' : `نُقلت إلى «${c ? c.name : ''}»`)) { RS.sel.clear(); draw(); } });
    $('#bmove').onchange = async e => { const rid = e.target.value; if (!rid) return; const ids = [...RS.sel]; if (await save('recitations', arr => arr.forEach(t => { if (ids.includes(t.id)) t.reciterId = rid; }), `نقل ${ids.length} تلاوة إلى ${reciterName(rid)}`)) { RS.sel.clear(); draw(); } };
  };
  RS.redraw = draw;
  if (B.loadReadable) await B.loadReadable();
  draw();
};

function trackForm(t = null, isCopy = false) {
  if (!reciters().length) { toast('أضف قارئًا أولًا من صفحة القرّاء', 'bad'); return; }
  const isNew = !t || isCopy;
  t = t ? clone(t) : { id: uid('track'), reciterId: (B.D.ui.lastReciter || reciters()[0].id), title: '', surah: '', surahNumber: 0, audio: '', image: '', description: '', tags: [], status: canPublish() ? 'published' : 'draft', publishAt: '', expireAt: '', featured: false, downloadable: true, order: Math.max(0, ...(D.content.recitations || []).map(x => x.order || 0)) + 1, durationSec: 0, location: '' };
  const r = D.content.reciters.find(x => x.id === t.reciterId) || {};
  let kind = t.video && t.video.q && t.video.q.length ? 'video' : (t.kind === 'video' ? 'video' : 'audio');
  const vp = B.videoPanel ? B.videoPanel(t) : null;
  openModal({
    title: isNew ? 'تلاوة جديدة' : 'تعديل التلاوة', size: 'lg',
    body: `<form class="form" id="tf" autocomplete="off">
      ${!canPublish() ? '<div class="notice warn full">حسابك يضيف التلاوات كمسودة؛ ستظهر على الموقع بعد مراجعة المدير ونشرها.</div>' : ''}
      ${t.pendingReview && canPublish() ? `<div class="notice warn full">هذه التلاوة أضافها ${esc(t.createdBy || 'عضو')} وتنتظر مراجعتك. اختر «منشورة» واحفظ لنشرها.</div>` : ''}
      ${vp ? `<div class="field full"><label>نوع التلاوة</label><div class="segs" id="tkind"><button type="button" data-k="audio">${icon('mic')}صوتية</button><button type="button" data-k="video">${icon('film')}مرئية (فيديو)</button></div></div>` : ''}
      <div class="field"><label>القارئ <span class="req">*</span></label><select id="tr">${reciterOptions(t.reciterId)}</select></div>
      <div class="field"><label>السورة</label><select id="ts">${surahOptions(t.surahNumber)}</select><span class="help">تُستخدم في البحث والتصنيف.</span></div>
      <div class="field full"><label>عنوان التلاوة <span class="req">*</span></label><input type="text" id="tt" value="${esc(t.title)}" placeholder="مثال: تلاوة خاشعة من سورة الملك" required maxlength="160"></div>
      ${pickerHtml('ta', 'audio', t.audio, { label: 'ملف التلاوة <span class="req">*</span>', help: `أقصى حجم رفع على الاستضافة: ${size(D.env.maxUpload)}. للملفات الأكبر ارفعها عبر مدير الملفات واكتب المسار هنا.` })}
      ${vp ? vp.html : ''}
      ${pickerHtml('ti', 'image', t.image, { label: 'صورة التلاوة', help: 'اتركها فارغة لاستخدام صورة القارئ.', fallbackImg: r.image || '' })}
      <div class="field full"><label>وصف مختصر</label><textarea id="td" rows="2" maxlength="600" placeholder="مثال: صلاة التراويح ليلة 27 رمضان 1446 — مسجد البراء بن مالك">${esc(t.description)}</textarea></div>
      <div class="field"><label>تاريخ التسجيل</label><input type="date" id="trd" value="${esc((t.recordedAt || '').slice(0, 10))}"><span class="help">يُستخدم في الخط الزمني. اتركه فارغًا لاستخدام تاريخ الإضافة.</span></div>
      <div class="field"><label>المكان / المناسبة</label><input type="text" id="tl" value="${esc(t.location || '')}" placeholder="مثال: مسجد البراء بن مالك"></div>
      ${COLS().length ? `<div class="field"><label>المجموعة</label><select id="tcol">${colOptions(t.collection, t.reciterId)}</select><span class="help">تظهر التلاوة في صف هذه المجموعة وصفحتها.</span></div>` : ''}
      <div class="field"><label>وسوم</label><input type="text" id="tg" value="${esc((t.tags || []).join('، '))}" placeholder="تراويح، فجرية، رمضان"><span class="help">افصل بينها بفاصلة.</span></div>
      <div class="field"><label>الحالة</label><select id="tst" ${canPublish() ? '' : 'disabled'}><option value="published"${t.status !== 'draft' ? ' selected' : ''}>منشورة</option><option value="draft"${t.status === 'draft' ? ' selected' : ''}>مسودة (مخفية)</option></select></div>
      <div class="field"><label>المدة</label><input type="text" id="tdu" value="${esc(t.duration || dur(t.durationSec))}" placeholder="تُحسب تلقائيًا من الملف"></div>
      <div class="field"><label>جدولة النشر (اختياري)</label><input type="datetime-local" id="tpa" value="${toLocalInput(t.publishAt)}"><span class="help">تظهر تلقائيًا في هذا الوقت.</span></div>
      <div class="field"><label>إخفاء تلقائي بعد (اختياري)</label><input type="datetime-local" id="tea" value="${toLocalInput(t.expireAt)}"></div>
      <div class="field"><label>ترتيب العرض</label><input type="number" id="tor" value="${Number(t.order) || 0}"></div>
      <div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="tdl" ${t.downloadable !== false ? 'checked' : ''}><i></i>السماح بالتنزيل</label><label class="switch"><input type="checkbox" id="tfe" ${t.featured ? 'checked' : ''}><i></i>تلاوة مميزة</label></div>
      ${isNew && can('push') ? '<div class="field full"><label class="switch"><input type="checkbox" id="tpush"><i></i>إرسال إشعار للمشتركين بعد النشر<small>يتطلب إعداد OneSignal في صفحة الإشعارات.</small></label></div>' : ''}
    </form>`,
    foot: `${!isNew ? `<a class="btn left" href="${esc(D.env.home)}${t.video ? 'watch' : 'track'}/${encodeURIComponent(t.id)}" target="_blank" rel="noopener">${icon('eye')}عرض في الموقع</a>` : ''}<button class="btn" data-close>إلغاء</button><button class="btn primary" id="tSave">${isNew ? 'إضافة التلاوة' : 'حفظ التعديلات'}</button>`,
  });
  let detected = t.durationSec || 0;
  const setKind = k => {
    kind = k;
    $$('#tkind [data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === k));
    const ap = $('[data-picker="ta"]'); if (ap) ap.hidden = k === 'video';
    const vw = $('#tvWrap'); if (vw) vw.hidden = k !== 'video';
    const il = $('[data-picker="ti"] .lbl'); if (il) il.textContent = k === 'video' ? 'صورة الغلاف' : 'صورة التلاوة';
    const ih = $('[data-picker="ti"] .help'); if (ih) ih.textContent = k === 'video' ? 'اتركها فارغة لاستخدام لقطة من الفيديو تلقائيًا.' : 'اتركها فارغة لاستخدام صورة القارئ.';
    coverFallback();
  };
  // with no image chosen, a video shows its own frame and a sound recitation the reciter's photo
  const coverFallback = () => {
    const rr = D.content.reciters.find(x => x.id === $('#tr').value) || {};
    const poster = kind === 'video' && vp && vp.value && vp.value.video.poster;
    $('#ti').dataset.fallback = poster || rr.image || '';
    $('#ti').dataset.fallbackLabel = poster ? 'لقطة من الفيديو (افتراضي)' : '';
    $('#ti').dispatchEvent(new Event('change'));
  };
  if (vp) {
    vp.bind();
    vp.onReady = v => { coverFallback(); detected = v.durationSec || detected; if (!$('#tdu').value || $('#tdu').dataset.auto) { $('#tdu').value = dur(detected); $('#tdu').dataset.auto = '1'; } };
    $('#tkind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) setKind(b.dataset.k); };
    setKind(kind);
  }
  bindPicker('ta', { onDuration: d => { detected = Math.round(d); if (!$('#tdu').value || $('#tdu').dataset.auto) { $('#tdu').value = dur(detected); $('#tdu').dataset.auto = '1'; } } });
  bindPicker('ti');
  $('#tr').onchange = () => coverFallback();
  $('#ts').onchange = () => { const n = Number($('#ts').value); if (n && !$('#tt').value.trim()) $('#tt').value = `تلاوة من سورة ${SURAHS[n - 1]}`; };
  $('#ta').addEventListener('change', () => { if (!$('#tt').value.trim()) { const name = decodeURIComponent($('#ta').value.split('/').pop() || '').replace(/^\d{8}-\d{6}-[a-f0-9]{6}-/, '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim(); if (name) $('#tt').value = name; } if (!Number($('#ts').value)) { const g = guessSurah($('#tt').value + ' ' + decodeURIComponent($('#ta').value)); if (g) $('#ts').value = g; } });
  $('#tSave').onclick = () => busy($('#tSave'), async () => {
    const title = $('#tt').value.trim();
    let audio = $('#ta').value.trim();
    if (!title) { toast('اكتب عنوان التلاوة', 'bad'); $('#tt').focus(); return; }
    if (kind === 'video') {
      if (vp.busy) { toast('انتظر حتى ينتهي تجهيز الفيديو ورفعه', 'bad'); return; }
      if (!vp.value) { toast('اختر ملف الفيديو', 'bad'); return; }
      audio = vp.value.audio; t.video = vp.value.video; detected = vp.value.durationSec || detected;
    } else {
      delete t.video;
      if (!audio) { toast('اختر ملف التلاوة أو اكتب مساره', 'bad'); return; }
    }
    const sn = Number($('#ts').value);
    const item = Object.assign(t, {
      title, reciterId: $('#tr').value, surahNumber: sn, surah: sn && sn === Number(t.surahNumber) && t.surah ? t.surah : sn ? SURAHS[sn - 1] : (t.surah || ''), audio, image: $('#ti').value.trim(),
      description: $('#td').value.trim(), location: $('#tl').value.trim(), recordedAt: $('#trd').value || '', tags: $('#tg').value.split(/[،,]/).map(x => x.trim()).filter(Boolean),
      status: canPublish() ? $('#tst').value : (t.status || 'draft'), publishAt: fromLocalInput($('#tpa').value), expireAt: fromLocalInput($('#tea').value),
      order: Number($('#tor').value) || 0, downloadable: $('#tdl').checked, featured: $('#tfe').checked,
      durationSec: detected || t.durationSec || 0, duration: $('#tdu').dataset.auto ? '' : $('#tdu').value.trim(),
      createdAt: t.createdAt || new Date().toISOString(), active: true, deletedAt: '',
    });
    if (canPublish() && item.status === 'published') item.pendingReview = false;
    if ($('#tcol')) { if ($('#tcol').value) item.collection = $('#tcol').value; else delete item.collection; }
    B.D.ui.lastReciter = item.reciterId;
    const push = $('#tpush') && $('#tpush').checked;
    if (await save('recitations', arr => upsert(arr, item), (isNew ? 'إضافة تلاوة: ' : 'تعديل تلاوة: ') + title, isNew ? (canPublish() ? 'أُضيفت التلاوة' : 'أُرسلت التلاوة للمراجعة') : 'حُفظت التعديلات')) {
      closeModal();
      if (push && item.status === 'published') {
        try { await api('send_push', { form: { title: item.video ? 'تلاوة مرئية جديدة' : 'تلاوة جديدة', body: `${title} — ${reciterName(item.reciterId)}`, url: `/${item.video ? 'watch' : 'track'}/${item.id}`, image: item.video ? (item.image || item.video.poster || '') : '' } }); toast('أُرسل الإشعار'); } catch (e) { toast(errMsg(e), 'bad', 5000); }
      }
      if (D.route === 'recitations' && RS.redraw) RS.redraw(); else B.route();
      B.onTrackSaved && B.onTrackSaved(item, isNew);
    }
  });
}
B.trackForm = trackForm;

/** Upload many audio files at once and create one recitation per file. */
function bulkUpload() {
  if (!reciters().length) { toast('أضف قارئًا أولًا', 'bad'); return; }
  const items = [];
  openModal({
    title: 'رفع عدة تلاوات', size: 'lg',
    body: `<div class="form"><div class="field"><label>القارئ</label><select id="bur">${reciterOptions(B.D.ui.lastReciter || reciters()[0].id)}</select></div>
      <div class="field"><label>الحالة</label><select id="bus" ${canPublish() ? '' : 'disabled'}><option value="published">منشورة مباشرة</option><option value="draft"${canPublish() ? '' : ' selected'}>مسودة</option></select></div>
      ${COLS().length ? `<div class="field"><label>المجموعة</label><select id="buc">${colOptions('', '')}</select></div>` : ''}
      <div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="buT" checked><i></i>تسمية كل تلاوة باسم سورتها بعد التعرّف عليها</label></div>
      <div class="field full"><label class="drop" id="buDrop">${icon('upload')}<span>اسحب ملفات MP3 هنا، أو ملف ZIP فيه التلاوات كلها (يمكن اختيار عدة ملفات)</span><input type="file" accept="audio/*,.mp3,.m4a,.zip,application/zip" multiple></label><span class="help">يُستخدم اسم الملف كعنوان، ويمكنك تعديله قبل الحفظ. تُكتشف السورة تلقائيًا إن وُجد اسمها في العنوان.</span></div></div>
      <div class="upload-list" id="buList"></div>`,
    foot: `<button class="btn" data-close>إغلاق</button><button class="btn primary" id="buSave" disabled>حفظ التلاوات</button>`,
  });
  const list = $('#buList'), drop = $('#buDrop');
  const refresh = () => { const done = items.filter(x => x.url).length; $('#buSave').disabled = !done || items.some(x => x.busy); $('#buSave').textContent = done ? `حفظ ${done} تلاوة` : 'حفظ التلاوات'; };
  // three uploads at a time (36 at once overwhelmed the host)
  const queue = []; let running = 0;
  const pump = () => { while (running < 3 && queue.length) { const job = queue.shift(); running++; job().finally(() => { running--; pump(); }); } };
  // conversions to MP3 one at a time (each holds a whole recording in memory)
  const conv = []; let converting = false;
  const convPump = async () => { if (converting) return; converting = true; while (conv.length) { await conv.shift()(); } converting = false; };
  const unzip = async z => {
    toast('جارٍ فتح ملف ZIP…');
    if (!window.JSZip) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = String(D.env.theme || '').replace(/\/?$/, '/') + 'assets/vendor/jszip.min.js'; /* shipped with the theme, no CDN */ sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    // names: UTF-8, or the Arabic Windows code page when a zip from Windows Explorer isn't UTF-8
    const decodeFileName = raw => { const bytes = typeof raw === 'string' ? Uint8Array.from(raw, ch => ch.charCodeAt(0) & 255) : new Uint8Array(raw); try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { try { return new TextDecoder('windows-1256').decode(bytes); } catch { return String.fromCharCode(...bytes); } } };
    const zip = await window.JSZip.loadAsync(z, { decodeFileName }), out = [], seen = []; let webm = 0;
    // audio is known by its first bytes, not only its extension (some downloads have none, or .webm / .mp4)
    const kind = audioKind;
    const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm' };
    for (const e of Object.values(zip.files)) {
      const n = e.name.split('/').pop();
      if (e.dir || !n || n.startsWith('.') || e.name.includes('__MACOSX')) continue;
      const data = await e.async('uint8array'), k = kind(data);
      seen.push(n);
      if (k === 'webm' || /\.webm$/i.test(n)) webm++;   // made MP3 here before its upload (the host refuses WebM)
      else if (!k && !/\.(mp3|m4a|aac|wav|ogg|opus)$/i.test(n)) continue;
      const ext = k || n.split('.').pop().toLowerCase();
      const name = /\.(mp3|m4a|aac|wav|ogg|opus|webm)$/i.test(n) ? n : n.replace(/\.[^.\s]{1,5}$/, '') + '.' + ext;
      out.push(new File([data], name, { type: MIME[ext] || 'audio/mpeg' }));
    }
    if (webm) toast(`${webm} ملف بصيغة WebM — هتتحوّل لـ MP3 هنا قبل رفعها، واحد ورا التاني`);
    if (!out.length) { toast(seen.length ? `لم يوجد في الملف تلاوات صوتية — فيه: ${seen.slice(0, 4).join('، ')}${seen.length > 4 ? '…' : ''}` : 'ملف ZIP فاضي — تأكد إن الملفات اتضافت له', 'bad'); return out; }
    out.sort((x, y) => x.name.localeCompare(y.name, 'ar', { numeric: true }));
    toast(`وُجد ${out.length} ملفًا — بدأ الرفع`);
    return out;
  };
  const addFiles = async files0 => {
    let files = [];
    for (const f of [...files0]) { if (/\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed') { try { files = files.concat(await unzip(f)); } catch { toast(`تعذّر فتح «${f.name}»`, 'bad'); } } else files.push(f); }
    files.forEach(f => {
      const it = { f, title: cleanName(f.name), url: '', busy: true, dur: 0 };
      items.push(it);
      const row = document.createElement('div'); row.className = 'upload-item';
      row.innerHTML = `<input type="text" value="${esc(it.title)}" aria-label="عنوان التلاوة"><span class="small muted">${size(f.size)}</span><div class="progress"><i></i></div>`;
      list.appendChild(row);
      row.querySelector('input').oninput = e => { it.title = e.target.value; };
      const probe = new Audio(); probe.preload = 'metadata'; probe.src = URL.createObjectURL(f); probe.onloadedmetadata = () => { it.dur = Math.round(probe.duration) || 0; URL.revokeObjectURL(probe.src); };
      row.querySelector('.small').textContent = 'في الانتظار';
      const up = file => () => { row.querySelector('.small').textContent = size(file.size); return uploadFile(file, 'audio', p => { row.querySelector('.progress i').style.width = Math.round(p * 100) + '%'; })
        .then(j => { it.url = j.url; row.querySelector('.small').textContent = 'تم الرفع'; })
        .catch(e => { row.querySelector('.small').textContent = errMsg(e); row.querySelector('.small').style.color = 'var(--bad)'; })
        .finally(() => { it.busy = false; refresh(); }); };
      // its first bytes say what it really is: WebM / Opus (often named «.mp3») is made a real MP3 here first
      f.slice(0, 12).arrayBuffer().then(b => {
        const k = audioKind(new Uint8Array(b));
        if (k === 'webm' || (k === '' && /\.(webm|opus)$/i.test(f.name))) {
          row.querySelector('.small').textContent = 'سيُحوَّل إلى MP3';
          conv.push(async () => {
            const bar = row.querySelector('.progress i'), lab = row.querySelector('.small');
            try {
              const mp3 = await B.toMp3(f, (p, st) => { lab.textContent = st === 'decode' ? 'جارٍ القراءة…' : `تحويل إلى MP3… ${Math.round(p * 100)}٪`; bar.style.width = Math.round(p * 100) + '%'; });
              bar.style.width = '0%'; queue.push(up(mp3)); pump();
            } catch (e) { lab.textContent = 'تعذّر تحويل الملف'; lab.style.color = 'var(--bad)'; it.busy = false; refresh(); }
          });
          convPump();
        } else { queue.push(up(f)); pump(); }
      });
    });
    refresh();
  };
  drop.querySelector('input').onchange = e => addFiles(e.target.files);
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
  $('#buSave').onclick = () => busy($('#buSave'), async () => {
    const rid = $('#bur').value, status = canPublish() ? $('#bus').value : 'draft';
    let order = Math.max(0, ...(D.content.recitations || []).map(x => x.order || 0));
    const now = Date.now();
    const col = $('#buc') ? $('#buc').value : '', autoT = $('#buT') && $('#buT').checked;
    const newItems = items.filter(x => x.url).map((x, i) => { const sn = guessSurah(x.title); return { ...(col ? { collection: col } : {}), ...(autoT ? { _autoTitle: true } : {}), id: uid('track'), reciterId: rid, title: x.title || 'تلاوة', surahNumber: sn, surah: sn ? SURAHS[sn - 1] : '', audio: x.url, image: '', description: '', tags: [], status, publishAt: '', expireAt: '', featured: false, downloadable: true, order: ++order, durationSec: x.dur, createdAt: new Date(now + i * 1000).toISOString(), active: true, deletedAt: '' }; });
    B.D.ui.lastReciter = rid;
    if (await save('recitations', arr => arr.concat(newItems), `رفع ${newItems.length} تلاوة جديدة`, `أُضيفت ${newItems.length} تلاوة`)) { closeModal(); B.route(); B.onTracksAdded && B.onTracksAdded(newItems.map(x => (D.content.recitations || []).find(y => y.id === x.id) || x)); }
  });
}
B.bulkUpload = bulkUpload;

/* ================================================================== reciters */
PAGES.reciters = el => {
  topActions(`<button class="btn primary" id="addR">${icon('plus')}<span>قارئ جديد</span></button>`);
  $('#addR').onclick = () => reciterForm();
  const draw = () => {
    const rs = reciters(), fid = D.content.site.featuredReciterId;
    el.innerHTML = rs.length ? `<p class="muted small" style="margin-bottom:12px">رتّب القرّاء بالأسهم — يظهرون في الموقع بنفس الترتيب. ${can('settings') ? 'النجمة تحدد القارئ الظاهر في واجهة الموقع.' : ''}</p><div class="rc-grid">${rs.map((r, i) => {
      const n = tracks().filter(t => t.reciterId === r.id).length;
      return `<article class="rc${r.active === false ? ' off' : ''}" data-id="${esc(r.id)}"><div class="rc-img" style="background-image:url('${esc(mediaUrl(r.image))}')">${r.id === fid ? '<span class="badge gold">الواجهة</span>' : ''}${r.active === false ? '<span class="badge">مخفي</span>' : ''}</div>
        <div class="rc-body"><b>${esc(r.name)}</b><small class="muted">${n} تلاوة</small></div>
        <div class="rc-foot"><button class="icon-btn" data-a="up" title="تقديم" ${i === 0 ? 'disabled' : ''}>${icon('chev-r')}</button><button class="icon-btn" data-a="down" title="تأخير" ${i === rs.length - 1 ? 'disabled' : ''}>${icon('chev-l')}</button><span class="grow"></span>${can('settings') ? `<button class="icon-btn${r.id === fid ? ' on' : ''}" data-a="feat" title="عرضه في واجهة الموقع">${icon('star')}</button>` : ''}<button class="icon-btn" data-a="edit" title="تعديل">${icon('edit')}</button><button class="icon-btn danger" data-a="del" title="حذف">${icon('trash')}</button></div></article>`;
    }).join('')}</div>` : `<div class="card empty">لا يوجد قرّاء بعد.<br><button class="btn primary" onclick="document.getElementById('addR').click()">${icon('plus')}إضافة قارئ</button></div>`;
    // the reciters of «آية اليوم» and the maker (their audio comes from everyayah / the whole-surah files): photo and name
    el.insertAdjacentHTML('beforeend', '<section id="ayahRecs" style="margin-top:28px"></section>'); if (B.drawAyahRecs) B.drawAyahRecs($('#ayahRecs'));
    el.querySelector('.rc-grid')?.addEventListener('click', async e => {
      const card = e.target.closest('.rc'), a = e.target.closest('[data-a]')?.dataset.a; if (!card) return;
      const r = D.content.reciters.find(x => x.id === card.dataset.id);
      if (!a) return reciterForm(r);
      if (a === 'edit') reciterForm(r);
      else if (a === 'up' || a === 'down') {
        const ids = reciters().map(x => x.id), i = ids.indexOf(r.id), j = a === 'up' ? i - 1 : i + 1;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        if (await save('reciters', arr => { arr.forEach(x => { const k = ids.indexOf(x.id); if (k >= 0) x.order = k + 1; }); }, 'إعادة ترتيب القرّاء', 'تم الترتيب')) draw();
      } else if (a === 'feat') { if (await save('site', s => { s.featuredReciterId = r.id; }, 'تغيير القارئ المميز: ' + r.name, `${r.name} في واجهة الموقع الآن`)) draw(); }
      else if (a === 'del') {
        const n = tracks().filter(t => t.reciterId === r.id).length;
        if (await confirmBox(`حذف «${esc(r.name)}»؟${n ? ` لديه ${n} تلاوة ستختفي من الموقع حتى تستعيده.` : ''}`, { ok: 'حذف', danger: true }) && await save('reciters', arr => { const x = arr.find(y => y.id === r.id); if (x) x.deletedAt = new Date().toISOString(); }, 'حذف قارئ: ' + r.name, 'نُقل إلى المحذوفات')) draw();
      }
    });
  };
  draw();
};
function reciterForm(r = null) {
  const isNew = !r;
  r = r ? clone(r) : { id: uid('reciter'), name: '', image: '', bio: '', active: true, order: reciters().length + 1 };
  openModal({
    title: isNew ? 'قارئ جديد' : 'تعديل القارئ',
    body: `<form class="form" id="rf"><div class="field full"><label>الاسم <span class="req">*</span></label><input type="text" id="rn" value="${esc(r.name)}" placeholder="الشيخ …" required></div>
      <div class="field full"><label>الاسم بالإنجليزية</label><input type="text" id="rne" value="${esc(r.nameEn || '')}" dir="ltr" placeholder="Sheikh Mishary Alafasy"><span class="help">يظهر لزوار الموقع ومستخدمي التطبيق باللغات غير العربية والأردو والفارسية. إن تركته فارغًا يُكتب الاسم بالحروف اللاتينية تلقائيًا.</span></div>
      ${pickerHtml('rimg', 'image', r.image, { label: 'الصورة', help: 'يفضّل صورة مربعة أو طولية بجودة جيدة.' })}
      <div class="field full"><label>نبذة</label><textarea id="rb" rows="3" placeholder="تظهر في صفحة القارئ على الموقع">${esc(r.bio)}</textarea></div>
      <div class="field"><label class="switch"><input type="checkbox" id="ra" ${r.active !== false ? 'checked' : ''}><i></i>ظاهر في الموقع</label></div></form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="rSave">${isNew ? 'إضافة' : 'حفظ'}</button>`,
  });
  bindPicker('rimg');
  $('#rSave').onclick = () => busy($('#rSave'), async () => {
    const name = $('#rn').value.trim(); if (!name) { toast('اكتب اسم القارئ', 'bad'); return; }
    Object.assign(r, { name, nameEn: $('#rne').value.trim(), image: $('#rimg').value.trim(), bio: $('#rb').value.trim(), active: $('#ra').checked, deletedAt: '' });
    if (await save('reciters', arr => upsert(arr, r), (isNew ? 'إضافة قارئ: ' : 'تعديل قارئ: ') + name)) { closeModal(); if (D.route === 'reciters') B.route(); }
  });
}
B.reciterForm = reciterForm;
B.pickerHtml = pickerHtml; B.bindPicker = bindPicker;

/* ================================================================== fiqh */
const toEmbed = u => { const id = ytId(u); return id ? `https://www.youtube.com/embed/${id}` : u; };
PAGES.fiqh = el => {
  topActions(`<button class="btn primary" id="addF">${icon('plus')}<span>درس جديد</span></button>`);
  $('#addF').onclick = () => fiqhForm();
  const draw = () => {
    const list = (D.content.fiqh || []).filter(x => !x.deletedAt).sort((a, b) => a.order - b.order);
    el.innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th></th><th>الدرس</th><th>الحالة</th><th>الترتيب</th><th></th></tr></thead><tbody>${list.map((x, i) => `<tr data-id="${esc(x.id)}"><td><img class="thumb" style="width:80px;height:45px" src="https://i.ytimg.com/vi/${esc(ytId(x.video))}/mqdefault.jpg" alt=""></td><td class="t-title"><b>${esc(x.title)}</b><small>${esc(x.teacher || '')}</small></td><td>${badge(x)}</td><td><div class="actions" style="justify-content:flex-start"><button class="icon-btn" data-a="up" ${i ? '' : 'disabled'} title="تقديم">${icon('up')}</button><button class="icon-btn" data-a="down" ${i < list.length - 1 ? '' : 'disabled'} title="تأخير">${icon('chev-d')}</button></div></td><td><div class="actions"><button class="icon-btn" data-a="edit">${icon('edit')}</button><button class="icon-btn danger" data-a="del">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="card empty">لا توجد دروس بعد.</div>`;
    el.querySelector('tbody')?.addEventListener('click', async e => {
      const tr = e.target.closest('tr'), a = e.target.closest('[data-a]')?.dataset.a; if (!tr || !a) return;
      const x = D.content.fiqh.find(y => y.id === tr.dataset.id);
      if (a === 'edit') fiqhForm(x);
      else if (a === 'del') { if (await confirmBox(`حذف الدرس «${esc(x.title)}»؟`, { ok: 'حذف', danger: true }) && await save('fiqh', arr => { const y = arr.find(z => z.id === x.id); if (y) y.deletedAt = new Date().toISOString(); }, 'حذف درس: ' + x.title, 'نُقل إلى المحذوفات')) draw(); }
      else { const ids = list.map(y => y.id), i = ids.indexOf(x.id), j = a === 'up' ? i - 1 : i + 1; [ids[i], ids[j]] = [ids[j], ids[i]]; if (await save('fiqh', arr => arr.forEach(y => { const k = ids.indexOf(y.id); if (k >= 0) y.order = k + 1; }), 'ترتيب الدروس', 'تم الترتيب')) draw(); }
    });
  };
  draw();
};
function fiqhForm(x = null) {
  const isNew = !x;
  x = x ? clone(x) : { id: uid('fiqh'), title: '', video: '', teacher: (D.content.fiqh || [])[0]?.teacher || '', status: 'published', active: true, order: (D.content.fiqh || []).length + 1, publishAt: '', expireAt: '' };
  openModal({
    title: isNew ? 'درس جديد' : 'تعديل الدرس',
    body: `<form class="form"><div class="field full"><label>عنوان الدرس <span class="req">*</span></label><input type="text" id="ft" value="${esc(x.title)}"></div>
      <div class="field full"><label>رابط YouTube <span class="req">*</span></label><input type="url" id="fv" value="${esc(x.video)}" dir="ltr" placeholder="https://www.youtube.com/watch?v=..."><span class="help">أي رابط يوتيوب يعمل (watch أو youtu.be أو embed).</span></div>
      <div class="field full"><div class="yt-prev" id="fprev"></div></div>
      <div class="field"><label>الشيخ / المدرس</label><input type="text" id="fte" value="${esc(x.teacher || '')}"></div>
      <div class="field"><label>الحالة</label><select id="fs"><option value="published">منشور</option><option value="draft"${x.status === 'draft' ? ' selected' : ''}>مسودة</option></select></div>
      <div class="field"><label>جدولة النشر</label><input type="datetime-local" id="fpa" value="${toLocalInput(x.publishAt)}"></div></form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="fSave">${isNew ? 'إضافة' : 'حفظ'}</button>`,
  });
  const prev = () => { const id = ytId($('#fv').value); $('#fprev').style.backgroundImage = id ? `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)` : ''; $('#fprev').hidden = !id; };
  $('#fv').oninput = prev; prev();
  $('#fSave').onclick = () => busy($('#fSave'), async () => {
    const title = $('#ft').value.trim(), v = $('#fv').value.trim();
    if (!title || !v) { toast('أكمل العنوان والرابط', 'bad'); return; }
    if (!ytId(v)) { toast('الرابط ليس رابط يوتيوب صحيحًا', 'bad'); return; }
    Object.assign(x, { title, video: toEmbed(v), teacher: $('#fte').value.trim(), status: $('#fs').value, publishAt: fromLocalInput($('#fpa').value), deletedAt: '' });
    if (await save('fiqh', arr => upsert(arr, x), (isNew ? 'إضافة درس: ' : 'تعديل درس: ') + title)) { closeModal(); B.route(); }
  });
}

/* ================================================================== notices */
PAGES.notices = el => {
  topActions(`<button class="btn primary" id="addN">${icon('plus')}<span>تنبيه جديد</span></button>`);
  $('#addN').onclick = () => noticeForm();
  const list = (D.content.notices || []).filter(x => !x.deletedAt).sort((a, b) => String(b.publishAt || b.createdAt || '').localeCompare(String(a.publishAt || a.createdAt || '')));
  el.innerHTML = `<div class="notice" style="margin-bottom:14px">التنبيهات تظهر للزوار عند الضغط على أيقونة الجرس في الموقع، مع نقطة حمراء عند وجود جديد. ولإعلان شريطي أعلى الموقع استخدم «الإعدادات ← الإعلان».</div>` +
    (list.length ? `<div class="grid">${list.map(x => `<div class="card" data-id="${esc(x.id)}"><div class="card-head"><h2>${esc(x.title)}</h2>${badge(x)}<div class="tools"><button class="icon-btn" data-a="edit">${icon('edit')}</button><button class="icon-btn danger" data-a="del">${icon('trash')}</button></div></div><p class="muted" style="white-space:pre-line">${esc(x.body || x.text || '')}</p><p class="small muted" style="margin-top:8px">${x.publishAt ? 'يظهر من ' + fmtDate(x.publishAt, true) : ''}${x.expireAt ? ' — حتى ' + fmtDate(x.expireAt, true) : ''}</p></div>`).join('')}</div>` : '<div class="card empty">لا توجد تنبيهات.</div>');
  el.onclick = async e => {
    const c = e.target.closest('[data-id]'), a = e.target.closest('[data-a]')?.dataset.a; if (!c || !a) return;
    const x = D.content.notices.find(y => y.id === c.dataset.id);
    if (a === 'edit') noticeForm(x);
    else if (await confirmBox(`حذف «${esc(x.title)}»؟`, { ok: 'حذف', danger: true }) && await save('notices', arr => { const y = arr.find(z => z.id === x.id); if (y) y.deletedAt = new Date().toISOString(); }, 'حذف تنبيه: ' + x.title, 'حُذف')) B.route();
  };
};
function noticeForm(x = null) {
  const isNew = !x;
  x = x ? clone(x) : { id: uid('notice'), title: '', body: '', link: '', status: 'published', active: true, publishAt: '', expireAt: '', createdAt: new Date().toISOString() };
  openModal({
    title: isNew ? 'تنبيه جديد' : 'تعديل التنبيه',
    body: `<form class="form"><div class="field full"><label>العنوان <span class="req">*</span></label><input type="text" id="nt" value="${esc(x.title)}" maxlength="120"></div>
      <div class="field full"><label>النص</label><textarea id="nb" rows="4" maxlength="800">${esc(x.body || x.text || '')}</textarea></div>
      <div class="field full"><label>رابط (اختياري)</label><input type="text" id="nl" value="${esc(x.link || '')}" dir="ltr" placeholder="/recitations أو رابط خارجي"></div>
      <div class="field"><label>يظهر من</label><input type="datetime-local" id="npa" value="${toLocalInput(x.publishAt)}"></div>
      <div class="field"><label>يختفي بعد</label><input type="datetime-local" id="nea" value="${toLocalInput(x.expireAt)}"></div>
      <div class="field"><label>الحالة</label><select id="ns"><option value="published">منشور</option><option value="draft"${x.status === 'draft' ? ' selected' : ''}>مسودة</option></select></div>
      ${can('push') ? '<div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="npush"><i></i>أرسله أيضًا كإشعار للجوال</label></div>' : ''}</form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="nSave">${isNew ? 'نشر التنبيه' : 'حفظ'}</button>`,
  });
  $('#nSave').onclick = () => busy($('#nSave'), async () => {
    const title = $('#nt').value.trim(); if (!title) { toast('اكتب عنوان التنبيه', 'bad'); return; }
    Object.assign(x, { title, body: $('#nb').value.trim(), link: $('#nl').value.trim(), publishAt: fromLocalInput($('#npa').value), expireAt: fromLocalInput($('#nea').value), status: $('#ns').value, deletedAt: '' });
    const push = $('#npush') && $('#npush').checked;
    if (await save('notices', arr => upsert(arr, x), (isNew ? 'إضافة تنبيه: ' : 'تعديل تنبيه: ') + title)) {
      closeModal();
      if (push) { try { await api('send_push', { form: { title, body: x.body || title, url: x.link || '/' } }); toast('أُرسل الإشعار'); } catch (e) { toast(errMsg(e), 'bad', 5000); } }
      if (D.route === 'notices') B.route();
    }
  });
}
B.noticeForm = noticeForm; B.fiqhForm = fiqhForm; B.eventForm = eventForm;

/* ================================================================== media */
PAGES.media = async el => {
  topActions(`<label class="btn primary" style="position:relative">${icon('upload')}<span>رفع ملفات</span><input type="file" id="mUp" multiple accept="image/*,audio/*,.mp3,.m4a" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>`);
  let filter = 'all';
  const load = async () => {
    const j = await api('media_list');
    const items = j.items.filter(x => filter === 'all' || (filter === 'unused' ? !x.used : x.type === filter));
    el.innerHTML = `<div class="toolbar"><div class="segs" id="mf">${[['all', 'الكل'], ['image', 'صور'], ['audio', 'صوتيات'], ['unused', 'غير مستخدمة']].map(([k, l]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${l}</button>`).join('')}</div><span class="muted small" style="margin-inline-start:auto">${j.items.length} ملف — ${size(j.total)}</span></div>
      <div class="progress" id="mProg" hidden style="margin-bottom:12px"><i></i></div>
      ${items.length ? `<div class="media-grid">${items.map(x => `<div class="mf" data-n="${esc(x.name)}" data-u="${esc(x.url)}"><div class="mf-thumb" ${x.type === 'image' ? `style="background-image:url('${esc(x.url)}')"` : ''}>${x.type === 'audio' ? icon('mic') : ''}</div><div class="mf-body"><b title="${esc(x.name)}">${esc(x.name.replace(/^\d{8}-\d{6}-[a-f0-9]{6}-/, ''))}</b><span class="muted">${size(x.size)} — ${fmtDate(x.at)}</span>${x.used ? '<span class="badge ok" style="width:fit-content">مستخدم</span>' : '<span class="badge" style="width:fit-content">غير مستخدم</span>'}</div><div class="mf-foot"><button class="icon-btn" data-a="copy" title="نسخ الرابط">${icon('copy')}</button>${x.type === 'audio' && can('recitations') ? `<button class="icon-btn" data-a="track" title="إنشاء تلاوة من هذا الملف">${icon('plus')}</button>` : ''}<a class="icon-btn" href="${esc(x.url)}" target="_blank" rel="noopener" title="فتح">${icon('external')}</a><span class="grow"></span><button class="icon-btn danger" data-a="del" title="حذف">${icon('trash')}</button></div></div>`).join('')}</div>` : '<div class="card empty">لا توجد ملفات.</div>'}`;
    $('#mf').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; load(); } };
    el.querySelector('.media-grid')?.addEventListener('click', async e => {
      const c = e.target.closest('.mf'), a = e.target.closest('[data-a]')?.dataset.a; if (!c || !a) return;
      if (a === 'copy') copyText(c.dataset.u, 'نُسخ الرابط');
      else if (a === 'track') B.trackForm({ ...{ id: B.uid('track'), reciterId: reciters()[0]?.id || '', title: '', surahNumber: 0, status: can('publish') ? 'published' : 'draft', downloadable: true, tags: [], order: 0 }, audio: c.dataset.u }, true);
      else if (a === 'del') {
        const used = c.querySelector('.badge.ok');
        if (await confirmBox(used ? 'هذا الملف مستخدم في الموقع وسيتوقف ظهوره. حذفه نهائيًا؟' : 'حذف الملف نهائيًا من السيرفر؟', { ok: 'حذف', danger: true })) { try { await api('media_delete', { form: { name: c.dataset.n } }); toast('حُذف الملف'); load(); } catch (er) { toast(errMsg(er), 'bad'); } }
      }
    });
  };
  $('#mUp').onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    const prog = $('#mProg'); prog.hidden = false;
    let done = 0;
    for (const f of files) {
      const kind = /^audio|\.mp3$|\.m4a$/i.test(f.type || f.name) ? 'audio' : 'image';
      try { await uploadFile(f, kind, p => { prog.firstElementChild.style.width = Math.round(100 * (done + p) / files.length) + '%'; }); } catch (er) { toast(`${f.name}: ${errMsg(er)}`, 'bad', 5000); }
      done++;
    }
    toast(`رُفع ${done} ملف`); e.target.value = ''; load();
  };
  await load();
};

/* ================================================================== live */
/* Two tabs: the streams (Makkah + Madinah) and the weekly imams schedule of the Two Holy Mosques. */
const PRAYER_KEYS = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء'], ['jumuah', 'خطبة الجمعة']];
const MOSQUES = { mk: 'المسجد الحرام', md: 'المسجد النبوي' };
const imamPhoto = p => !p ? '' : p.startsWith('@imams/') ? `${(window.BZD || {}).theme}/assets/img/${p.slice(1)}` : p;
const hijri = d => { try { return d ? new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d + 'T12:00:00')) : ''; } catch { return ''; } };
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
PAGES.live = el => {
  const l = clone(D.content.site.live || {});
  const md = l.madinah || {};
  const im = clone(l.imams || { people: [], mk: { slots: {} }, md: { slots: {} }, overrides: [] });
  ['mk', 'md'].forEach(m => { im[m] = im[m] || {}; im[m].slots = im[m].slots || {}; PRAYER_KEYS.forEach(([k]) => { im[m].slots[k] = im[m].slots[k] || { imam: '', backup: '' }; }); });
  im.overrides = im.overrides || []; im.people = im.people || [];
  im.people.forEach(p => { const e = (window.BZD && BZD.imamsEn || {})[p.id]; if (e && !p.nameEn) { p.nameEn = e[0]; p.fullEn = p.fullEn || e[1]; } });
  const TDEF = { iqama: { fajr: 25, dhuhr: 20, asr: 20, maghrib: 10, isha: 20 }, pray: { fajr: 12, dhuhr: 10, asr: 10, maghrib: 9, isha: 10 } };
  im.timing = im.timing || {}; im.timing.adhan = im.timing.adhan || 4; im.timing.khutbah = im.timing.khutbah || 30;
  ['mk', 'md'].forEach(m => { im.timing[m] = im.timing[m] || {}; ['iqama', 'pray'].forEach(f => { im.timing[m][f] = { ...TDEF[f], ...(im.timing[m][f] || {}) }; }); });
  let tab = D.liveTab || 'imams', mos = D.liveMosque || 'mk';
  const person = id => im.people.find(p => p.id === id);
  const opts = (cur, empty) => {
    const mine = im.people.filter(p => p.mosque === mos), other = im.people.filter(p => p.mosque !== mos);
    const o = p => `<option value="${esc(p.id)}"${p.id === cur ? ' selected' : ''}>الشيخ ${esc(p.name)}</option>`;
    return `<option value="">${empty}</option><optgroup label="أئمة ${MOSQUES[mos]}">${mine.map(o).join('')}</optgroup>${other.length ? `<optgroup label="أئمة ${MOSQUES[mos === 'mk' ? 'md' : 'mk']}">${other.map(o).join('')}</optgroup>` : ''}`;
  };
  const face = id => { const p = person(id); const u = p && imamPhoto(p.photo); return `<span class="im-face"${u ? ` style="background-image:url('${esc(u)}')"` : ''}>${u ? '' : esc((p?.name || '؟').replace(/^(أ\.د\.|د\.)\s*/, '').charAt(0))}</span>`; };
  const draw = () => {
    D.liveTab = tab; D.liveMosque = mos;
    const w = im[mos];
    const streams = `<div class="grid split"><div class="card"><div class="card-head"><h2>بث المسجد الحرام</h2></div><form class="form" id="lf">
      <div class="field full"><label class="switch"><input type="checkbox" id="le" ${l.enabled !== false ? 'checked' : ''}><i></i>إظهار صفحة البث المباشر<small>عند الإيقاف يختفي البث من القائمة والصفحة الرئيسية.</small></label></div>
      <div class="field full"><label class="switch"><input type="checkbox" id="lh" ${l.showOnHome !== false ? 'checked' : ''}><i></i>إظهار بطاقة البث في الصفحة الرئيسية</label></div>
      <div class="field"><label>طريقة العرض في الرئيسية</label><select id="ls"><option value="stage"${(l.homeStyle || 'stage') === 'stage' ? ' selected' : ''}>شاشة كبيرة أعلى الصفحة</option><option value="band"${l.homeStyle === 'band' ? ' selected' : ''}>بطاقة صغيرة أسفل الصفحة</option></select></div>
      <div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="lap" ${l.autoplayHome !== false ? 'checked' : ''}><i></i>تشغيل البث تلقائيًا (بدون صوت)<small>عند الإيقاف يظهر زر تشغيل فوق صورة البث.</small></label><label class="switch"><input type="checkbox" id="lpr" ${l.showPrayer !== false ? 'checked' : ''}><i></i>عدّاد الصلاة القادمة فوق البث</label></div>
      <div class="field full"><label>عنوان البث</label><input type="text" id="lt" value="${esc(l.title || '')}"></div>
      <div class="field full"><label>رابط البث على YouTube</label><input type="url" id="lu" value="${esc(l.url || '')}" dir="ltr"><span class="help">رابط البث المباشر (live) أو أي فيديو.</span></div>
      <div class="field full" style="border-top:1px solid var(--line-soft);padding-top:14px"><label class="switch"><input type="checkbox" id="me" ${md.enabled !== false ? 'checked' : ''}><i></i>بث المسجد النبوي<small>يظهر زر «المدينة» بجانب «مكة» فوق البث في الموقع والتطبيق.</small></label></div>
      <div class="field full"><label>عنوان بث المدينة</label><input type="text" id="mt" value="${esc(md.title || 'البث المباشر من المسجد النبوي')}"></div>
      <div class="field full"><label>رابط بث المسجد النبوي على YouTube</label><input type="url" id="mu" value="${esc(md.url || '')}" dir="ltr"><span class="help">رابط فيديو البث، أو رابط القناة (مثل قناة السنة النبوية) فيُعرض البث الحالي للقناة تلقائيًا.</span></div>
    </form><div class="form-actions"><button class="btn primary" id="lSave">حفظ</button></div></div>
    <div class="card"><div class="card-head"><h2>معاينة</h2></div><div class="yt-prev" id="lprev"></div><p class="small muted" style="margin-top:10px">صورة بث مكة الحالية من يوتيوب.</p></div></div>`;
    const rows = PRAYER_KEYS.map(([k, label]) => { const s = w.slots[k]; return `<div class="im-row"><b class="im-pr">${label}</b>
        <label class="im-pick">${face(s.imam)}<span><small>الإمام</small><select data-slot="${k}" data-f="imam">${opts(s.imam, k === 'jumuah' ? '— اختياري —' : '— لم يُحدّد —')}</select></span></label>
        <label class="im-pick">${face(s.backup)}<span><small>الإمام الاحتياطي</small><select data-slot="${k}" data-f="backup">${opts(s.backup, '— لا يوجد —')}</select></span></label></div>`; }).join('');
    const ov = im.overrides.map((o, i) => o.mosque !== mos ? '' : `<div class="im-row ov"><input type="date" value="${esc(o.date)}" data-ov="${i}" data-f="date"><select data-ov="${i}" data-f="prayer">${PRAYER_KEYS.map(([k, t]) => `<option value="${k}"${k === o.prayer ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <label class="im-pick">${face(o.imam)}<span><small>الإمام</small><select data-ov="${i}" data-f="imam">${opts(o.imam, '— اختر —')}</select></span></label>
        <label class="im-pick">${face(o.backup)}<span><small>الاحتياطي</small><select data-ov="${i}" data-f="backup">${opts(o.backup, '— لا يوجد —')}</select></span></label>
        <button class="icon-btn danger" data-ovdel="${i}" title="حذف">${icon('trash')}</button></div>`).join('');
    const ppl = im.people.filter(p => p.mosque === mos).map(p => `<div class="im-person" data-pid="${esc(p.id)}">${face(p.id)}<div class="grow"><b>الشيخ ${esc(p.name)}</b><small class="muted">${esc(p.title)} ${esc(p.full)}</small><small class="muted" dir="ltr" style="display:block;text-align:end">${p.nameEn ? esc(p.nameEn) : '<span style="color:var(--warn,#d9a441)">أضف الاسم بالإنجليزية</span>'}</small></div>
        <label class="btn sm" style="position:relative">${icon('upload')}صورة<input type="file" accept="image/*" data-photo="${esc(p.id)}" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label><button class="btn sm" data-edit="${esc(p.id)}">تعديل</button><button class="icon-btn danger" data-pdel="${esc(p.id)}" title="حذف">${icon('trash')}</button></div>`).join('');
    const sched = `<div class="toolbar"><div class="segs" id="imMos">${Object.entries(MOSQUES).map(([k, t]) => `<button data-m="${k}" class="${k === mos ? 'on' : ''}">${t}</button>`).join('')}</div>
        <span class="grow"></span><button class="btn" id="imNext">${icon('copy')}جدول الأسبوع التالي بنفس الأئمة</button><button class="btn primary" id="imSave">نشر الجدول</button></div>
      <div class="grid split section-gap"><div class="card"><div class="card-head"><h2>جدول أئمة ${MOSQUES[mos]}</h2></div>
        <div class="form"><div class="field"><label>من يوم</label><input type="date" id="imFrom" value="${esc(w.from || '')}"><span class="help">${esc(hijri(w.from))}</span></div>
        <div class="field"><label>إلى يوم</label><input type="date" id="imTo" value="${esc(w.to || '')}"><span class="help">${esc(hijri(w.to))}</span></div></div>
        <div class="im-rows">${rows}</div>
        <div class="card-head" style="margin-top:18px"><h2>تغيير ليوم معيّن</h2><button class="btn sm" id="ovAdd">${icon('plus')}إضافة</button></div>
        <p class="help small muted">لو إمام اتغيّر في يوم واحد بس، أضفه هنا من غير ما تغيّر جدول الأسبوع كله.</p>
        <div class="im-rows">${ov || '<p class="muted small">لا توجد تغييرات.</p>'}</div></div>
        <div class="card"><div class="card-head"><h2>أئمة ${MOSQUES[mos]}</h2><button class="btn sm" id="pAdd">${icon('plus')}إضافة إمام</button></div>
        <div class="im-people">${ppl || '<p class="muted small">لا يوجد أئمة بعد.</p>'}</div><p class="help small muted" style="margin-top:10px">الاسم والصورة يظهران في الموقع والتطبيق والإشعار. يُفضّل صورة طولية للوجه.</p></div></div>
      <div class="card section-gap"><div class="card-head"><h2>مواعيد الإقامة ومدة الصلاة في ${MOSQUES[mos]}</h2></div>
        <p class="help small muted">بالدقائق. منها يُعرف فوق البث: «يُرفع الآن الأذان» ← «تُقام الصلاة بعد…» ← «أُقيمت الصلاة»، ثم ينتقل للصلاة التالية بعد انتهاء مدة الصلاة.</p>
        <div class="table-wrap"><table class="im-time"><thead><tr><th>الصلاة</th><th>من الأذان إلى الإقامة</th><th>مدة الصلاة</th></tr></thead><tbody>
        ${PRAYER_KEYS.slice(0, 5).map(([k, t]) => `<tr><td><b>${t}</b></td><td><input type="number" min="1" max="90" data-tm="iqama" data-p="${k}" value="${im.timing[mos].iqama[k]}"> د</td><td><input type="number" min="1" max="60" data-tm="pray" data-p="${k}" value="${im.timing[mos].pray[k]}"> د</td></tr>`).join('')}
        </tbody></table></div>
        <div class="form" style="margin-top:12px"><div class="field"><label>مدة الأذان</label><input type="number" min="1" max="15" id="tmAdhan" value="${im.timing.adhan}"><span class="help">كم دقيقة تظهر «يُرفع الآن الأذان» (للحرمين).</span></div>
        <div class="field"><label>مدة خطبة الجمعة</label><input type="number" min="5" max="90" id="tmKhutbah" value="${im.timing.khutbah}"><span class="help">من أذان الجمعة إلى إقامة الصلاة (للحرمين).</span></div>
        <div class="field"><label>يظهر اسم الإمام فوق البث قبل الأذان بـ</label><input type="number" min="0" max="720" id="tmBefore" value="${im.timing.before ?? 30}"><span class="help">بالدقائق: يظهر سطر «يؤم صلاة … الساعة …: الشيخ …» تحت عنوان البث قبل الأذان بهذه المدة، ويبقى حتى تنتهي الصلاة (0 = يظهر دائمًا).</span></div></div>
        <p class="help small muted">اضغط «نشر الجدول» لحفظ التعديلات.</p></div>`;
    el.innerHTML = `<div class="toolbar"><div class="segs" id="lTab"><button data-t="imams" class="${tab === 'imams' ? 'on' : ''}">جدول الأئمة</button><button data-t="streams" class="${tab === 'streams' ? 'on' : ''}">روابط البث</button></div></div><div class="section-gap">${tab === 'imams' ? sched : streams}</div>`;
    $$('#lTab button', el).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
    if (tab === 'streams') {
      const prev = () => { const id = ytId($('#lu').value); $('#lprev').style.backgroundImage = id ? `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)` : ''; };
      $('#lu').oninput = prev; prev();
      $('#lSave').onclick = () => busy($('#lSave'), () => save('site', s => { s.live = { ...s.live, enabled: $('#le').checked, showOnHome: $('#lh').checked, homeStyle: $('#ls').value, autoplayHome: $('#lap').checked, showPrayer: $('#lpr').checked, title: $('#lt').value.trim(), url: $('#lu').value.trim(), madinah: { ...(s.live.madinah || {}), enabled: $('#me').checked, title: $('#mt').value.trim(), url: $('#mu').value.trim() } }; Object.assign(l, s.live); }, 'تحديث إعدادات البث'));
      return;
    }
    $$('#imMos button', el).forEach(b => b.onclick = () => { mos = b.dataset.m; draw(); });
    $('#imFrom').onchange = e => { w.from = e.target.value; if (w.from && (!w.to || w.to < w.from)) w.to = addDays(w.from, 6); draw(); };
    $('#imTo').onchange = e => { w.to = e.target.value; draw(); };
    $$('select[data-slot]', el).forEach(s => s.onchange = () => { w.slots[s.dataset.slot][s.dataset.f] = s.value; draw(); });
    $$('[data-ov]', el).forEach(s => s.onchange = () => { im.overrides[+s.dataset.ov][s.dataset.f] = s.value; draw(); });
    $$('[data-ovdel]', el).forEach(b => b.onclick = () => { im.overrides.splice(+b.dataset.ovdel, 1); draw(); });
    $$('[data-tm]', el).forEach(i => i.onchange = () => { const v = Math.round(+i.value); if (v > 0) im.timing[mos][i.dataset.tm][i.dataset.p] = v; });
    $('#tmAdhan').onchange = e => { const v = Math.round(+e.target.value); if (v > 0) im.timing.adhan = v; };
    $('#tmKhutbah').onchange = e => { const v = Math.round(+e.target.value); if (v > 0) im.timing.khutbah = v; };
    $('#tmBefore').onchange = e => { const v = Math.round(+e.target.value); if (v >= 0) im.timing.before = v; };
    $('#ovAdd').onclick = () => { im.overrides.push({ date: new Date().toISOString().slice(0, 10), mosque: mos, prayer: 'isha', imam: '', backup: '' }); draw(); };
    $('#imNext').onclick = () => { if (!w.from || !w.to) return toast('حدّد تاريخ الأسبوع أولًا', 'bad'); w.from = addDays(w.from, 7); w.to = addDays(w.to, 7); toast('نُقل الجدول للأسبوع التالي — راجع الأئمة ثم اضغط «نشر الجدول»'); draw(); };
    const editPerson = p => {
      const isNew = !p; p = p || { id: '', mosque: mos, name: '', full: '', title: 'فضيلة الشيخ الدكتور', photo: '' };
      openModal({ title: isNew ? 'إضافة إمام' : 'تعديل بيانات الإمام', body: `<form class="form" id="pf">
        <div class="field full"><label>الاسم المختصر (يظهر في الإشعار)</label><input type="text" id="pn" value="${esc(p.name)}" placeholder="مثل: د. ياسر الدوسري" required></div>
        <div class="field full"><label>الاسم الكامل</label><input type="text" id="pfu" value="${esc(p.full)}" placeholder="مثل: ياسر بن راشد الدوسري"></div>
        <div class="field"><label>الاسم المختصر بالإنجليزية</label><input type="text" id="pne" value="${esc(p.nameEn || '')}" dir="ltr" placeholder="Dr. Yasser Al-Dosari"></div>
        <div class="field"><label>الاسم الكامل بالإنجليزية</label><input type="text" id="pfe" value="${esc(p.fullEn || '')}" dir="ltr" placeholder="Yasser bin Rashid Al-Dosari"></div>
        <div class="field full"><span class="help">يظهر الاسم بالإنجليزية لمستخدمي التطبيق بكل اللغات غير العربية والأردو والفارسية.</span></div>
        <div class="field"><label>اللقب</label><select id="pt">${['فضيلة الشيخ', 'فضيلة الشيخ الدكتور', 'فضيلة الشيخ الأستاذ الدكتور'].map(t => `<option${t === p.title ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>المسجد</label><select id="pm">${Object.entries(MOSQUES).map(([k, t]) => `<option value="${k}"${k === p.mosque ? ' selected' : ''}>${t}</option>`).join('')}</select></div></form>`,
        foot: `<button class="btn primary" id="pOk">${isNew ? 'إضافة' : 'حفظ'}</button>` });
      $('#pOk').onclick = () => {
        const name = $('#pn').value.trim(); if (!name) return toast('اكتب اسم الإمام', 'bad');
        const nameEn = $('#pne').value.trim();
        Object.assign(p, { name, full: $('#pfu').value.trim() || name, nameEn, fullEn: $('#pfe').value.trim() || nameEn, title: $('#pt').value, mosque: $('#pm').value });
        if (isNew) { p.id = 'i' + Date.now().toString(36); im.people.push(p); }
        closeModal(); draw();
      };
    };
    $('#pAdd').onclick = () => editPerson(null);
    $$('[data-edit]', el).forEach(b => b.onclick = () => editPerson(person(b.dataset.edit)));
    $$('[data-pdel]', el).forEach(b => b.onclick = () => {
      const id = b.dataset.pdel, used = ['mk', 'md'].some(m => Object.values(im[m].slots).some(s => s.imam === id || s.backup === id));
      if (used) return toast('هذا الإمام موجود في الجدول — غيّره أولًا', 'bad');
      im.people = im.people.filter(p => p.id !== id); draw();
    });
    $$('[data-photo]', el).forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try { const j = await uploadFile(f, 'image'); person(inp.dataset.photo).photo = j.url; toast('رُفعت الصورة — اضغط «نشر الجدول»'); draw(); } catch (er) { toast(errMsg(er), 'bad'); }
    });
    $('#imSave').onclick = () => {
      for (const m of ['mk', 'md']) { const x = im[m]; if (x.from && x.to && x.to < x.from) return toast(`تاريخ النهاية قبل البداية في جدول ${MOSQUES[m]}`, 'bad'); }
      // a week published ahead of time: today's week stays in the site and the apps until the new one starts
      const today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10), ahead = ['mk', 'md'].some(m => im[m].from && im[m].from > today);
      busy($('#imSave'), () => save('site', s => { s.live = { ...s.live, imams: clone(im) }; }, 'تحديث جدول أئمة الحرمين', ahead ? 'نُشر الجدول — يظهر من يوم بدايته، ويبقى جدول هذا الأسبوع حتى نهايته' : 'نُشر الجدول — يظهر في الموقع والتطبيق'));
    };
  };
  draw();
};

/* ================================================================== push */
PAGES.push = async el => {
  const st = await api('push_settings');
  const ad = await api('adhan_status').catch(() => null);
  const sent = (D.audit || []).filter(a => a.action === 'push_sent').slice(0, 8);
  el.innerHTML = `<div class="grid split">
    <div class="card"><div class="card-head"><h2>إرسال إشعار الآن</h2>${st.appId && st.keySet ? '<span class="badge ok">جاهز</span>' : '<span class="badge warn">غير مُعد</span>'}</div>
      <form class="form" id="pf"><div class="field full"><label>العنوان</label><input type="text" id="pt" value="تلاوة جديدة" maxlength="90"></div>
      <div class="field full"><label>الرسالة</label><textarea id="pb" rows="3" maxlength="220" placeholder="مثال: استمع الآن لتلاوة خاشعة من سورة الملك"></textarea><span class="help" id="pbc">0 / 220</span></div>
      <div class="field full"><label>عند الضغط يفتح</label><select id="pu"><option value="/">الصفحة الرئيسية</option><option value="/recitations">صفحة التلاوات</option>${tracks().filter(t => itemStatus(t)[0] === 'published').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 25).map(t => `<option value="/track/${esc(t.id)}">تلاوة: ${esc(t.title)}</option>`).join('')}<option value="/live">البث المباشر</option></select></div></form>
      <div class="form-actions"><button class="btn primary" id="pSend" ${st.appId && st.keySet ? '' : 'disabled'}>${icon('send')}إرسال لكل المشتركين</button></div>
      ${sent.length ? `<div class="log section-gap">${sent.map(a => `<div><em>${esc(a.user || '')}</em><span>${esc(a.detail)}</span><small>${ago(a.at)}</small></div>`).join('')}</div>` : ''}</div>
    <div class="card"><div class="card-head"><h2>ربط OneSignal</h2></div>
      <form class="form" id="pcf"><div class="field full"><label>App ID</label><input type="text" id="pa" value="${esc(st.appId)}" dir="ltr" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></div>
      <div class="field full"><label>App API Key</label><input type="password" id="pk" dir="ltr" placeholder="${st.keySet ? 'محفوظ — اتركه فارغًا للإبقاء عليه' : 'الصق المفتاح هنا'}" autocomplete="off"><span class="help">يُحفظ على السيرفر فقط ولا يظهر للزوار.</span></div></form>
      <div class="form-actions"><button class="btn" id="pSave">حفظ الربط</button></div>
      <details class="section-gap"><summary class="muted small" style="cursor:pointer">طريقة الإعداد</summary><ol class="small muted" style="padding-inline-start:18px;margin-top:8px"><li>أنشئ حسابًا مجانيًا في onesignal.com ثم Web App لنفس دومين الموقع.</li><li>اختر «Typical Site» واترك مسار العامل الافتراضي.</li><li>من Settings ← Keys & IDs انسخ App ID و App API Key وضعهما هنا.</li><li>على آيفون يلزم إضافة الموقع للشاشة الرئيسية (iOS 16.4+).</li></ol></details></div></div>`;
  if (ad) el.insertAdjacentHTML('beforeend', `<div class="card section-gap"><div class="card-head"><h2>إشعارات الأذان والإقامة والورد للجوال</h2>${ad.running ? '<span class="badge ok">يعمل</span>' : '<span class="badge warn">ينتظر الـ Cron</span>'}</div>
      <p class="muted small">يصل الزائر إشعار «حان الآن موعد صلاة …» في وقتها حسب مدينته، حتى والموقع مغلق (الآيفون: بعد إضافة الموقع إلى الشاشة الرئيسية). يفعّله الزائر من «مواقيت الصلاة».</p>
      <div class="field full"><span class="lbl">أمر الـ Cron — كل دقيقة</span><div class="code" dir="ltr">wget -q -O /dev/null "${esc(ad.cronUrl)}"</div>
      <span class="help">Hostinger: Websites ← Manage ← Advanced ← Cron Jobs ← النوع Custom، الصق السطر، واختر «كل دقيقة» ثم احفظ. ${ad.lastTick ? 'آخر تشغيل: ' + esc(ago(ad.lastTick)) : 'لم يعمل بعد.'} · المدن المسجّلة: ${ad.places} · الأجهزة: ${ad.phones ?? 0}</span></div>
      ${(ad.cities || []).length ? `<div class="field full section-gap"><span class="lbl">المدن المسجّلة</span><div class="log">${ad.cities.map(c => `<div><em>${esc(c.name)}</em><span>${Number(c.phones) || 0} جهاز</span></div>`).join('')}</div></div>` : ''}
      <div class="field full section-gap"><span class="lbl">آخر الإشعارات المرسلة</span></div>
      ${(ad.log || []).length ? `<div class="log ">${ad.log.map(e => `<div><em>${e.what === 'wird' ? 'تذكير الورد' : (e.what === 'iqama' ? 'إقامة ' : '') + esc(e.name || ({Fajr:'الفجر',Dhuhr:'الظهر',Asr:'العصر',Maghrib:'المغرب',Isha:'العشاء'})[e.prayer] || e.prayer)}</em><span>${e.place ? esc(e.place) + ' — ' : ''}${e.ok ? `أُرسل إلى ${Number(e.recipients) || 0} جهاز` : 'لم يُرسل'}${e.err ? ' · ' + esc(e.err) : ''}</span><small>${ago(e.at)}</small></div>`).join('')}</div>` : '<p class="muted small section-gap">لم يُرسل أذان بعد.</p>'}
      <div class="form-actions"><button class="btn" id="adCopy">${icon('copy')}نسخ الأمر</button><button class="btn" id="adTest" ${st.appId && st.keySet ? '' : 'disabled'}>${icon('send')}إشعار أذان تجريبي</button></div></div>`);
  $('#adTest') && ($('#adTest').onclick = async () => {
    if (!(await confirmBox('إرسال إشعار أذان تجريبي لكل من فعّل إشعار الأذان؟', { ok: 'إرسال' }))) return;
    busy($('#adTest'), async () => { try { const j = await api('adhan_test_all', { form: {} }); toast(j.recipients != null ? `أُرسل إلى ${j.recipients} جهاز` : 'أُرسل الإشعار'); } catch (e) { toast(errMsg(e), 'bad', 6000); } });
  });
  $('#adCopy') && ($('#adCopy').onclick = () => copyText(`wget -q -O /dev/null "${ad.cronUrl}"`, 'نُسخ الأمر'));
  $('#pb').oninput = e => { $('#pbc').textContent = `${e.target.value.length} / 220`; };
  $('#pSend').onclick = async () => {
    const title = $('#pt').value.trim(), body = $('#pb').value.trim();
    if (!title || !body) { toast(B.errMsg({ code: 'push_text_required' }), 'bad'); return; }
    if (!(await confirmBox(`إرسال «${esc(title)}» لكل المشتركين؟`, { ok: 'إرسال' }))) return;
    busy($('#pSend'), async () => { try { const j = await api('send_push', { form: { title, body, url: $('#pu').value } }); toast(j.recipients != null ? `أُرسل إلى ${j.recipients} مشترك` : 'أُرسل الإشعار'); await B.loadAll(); B.route(); } catch (e) { toast(errMsg(e), 'bad', 6000); } });
  };
  $('#pSave').onclick = () => busy($('#pSave'), async () => { try { await api('save_push_settings', { form: { appId: $('#pa').value.trim(), apiKey: $('#pk').value.trim() } }); toast('حُفظ الربط'); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } });
};

/* ================================================================== timeline events */
PAGES.timeline = el => {
  topActions(`<button class="btn primary" id="addE">${icon('plus')}<span>مناسبة جديدة</span></button>`);
  $('#addE').onclick = () => eventForm();
  const list = (D.content.events || []).filter(x => !x.deletedAt).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const withDate = tracks().filter(t => t.recordedAt).length;
  el.innerHTML = `<div class="notice" style="margin-bottom:14px">الخط الزمني في الموقع يجمع المناسبات التي تضيفها هنا مع التلاوات مرتبةً بتاريخ تسجيلها (${withDate} تلاوة لها تاريخ تسجيل؛ الباقي يُستخدم تاريخ إضافتها). أضف تاريخ التسجيل من نافذة تعديل التلاوة.</div>` +
    (list.length ? `<div class="grid">${list.map(x => `<div class="card" data-id="${esc(x.id)}"><div class="card-head">${x.image ? `<img src="${esc(mediaUrl(x.image))}" alt="" style="width:46px;height:46px;border-radius:10px;object-fit:cover">` : ''}<div><h2>${esc(x.title)}</h2><span class="hint">${fmtDate(x.date)}</span></div>${badge(x)}<div class="tools"><button class="icon-btn" data-a="edit">${icon('edit')}</button><button class="icon-btn danger" data-a="del">${icon('trash')}</button></div></div>${x.body ? `<p class="muted" style="white-space:pre-line">${esc(x.body)}</p>` : ''}</div>`).join('')}</div>` : '<div class="card empty">لا توجد مناسبات بعد. أضف مثلًا: «بداية صلاة التراويح 1447هـ» أو «ختم القرآن ليلة 29».</div>');
  el.onclick = async e => {
    const c = e.target.closest('[data-id]'), a = e.target.closest('[data-a]')?.dataset.a; if (!c || !a) return;
    const x = D.content.events.find(y => y.id === c.dataset.id);
    if (a === 'edit') eventForm(x);
    else if (await confirmBox(`حذف «${esc(x.title)}»؟`, { ok: 'حذف', danger: true }) && await save('events', arr => { const y = arr.find(z => z.id === x.id); if (y) y.deletedAt = new Date().toISOString(); }, 'حذف مناسبة: ' + x.title, 'حُذفت')) B.route();
  };
};
function eventForm(x = null) {
  const isNew = !x;
  x = x ? clone(x) : { id: uid('event'), title: '', body: '', date: new Date().toISOString().slice(0, 10), image: '', link: '', status: 'published', active: true };
  openModal({
    title: isNew ? 'مناسبة جديدة في الخط الزمني' : 'تعديل المناسبة',
    body: `<form class="form"><div class="field full"><label>العنوان <span class="req">*</span></label><input type="text" id="et" value="${esc(x.title)}" maxlength="140"></div>
      <div class="field"><label>التاريخ <span class="req">*</span></label><input type="date" id="ed" value="${esc((x.date || '').slice(0, 10))}"></div>
      <div class="field"><label>الحالة</label><select id="es"><option value="published">منشورة</option><option value="draft"${x.status === 'draft' ? ' selected' : ''}>مسودة</option></select></div>
      <div class="field full"><label>الوصف</label><textarea id="eb" rows="3">${esc(x.body || '')}</textarea></div>
      ${pickerHtml('eimg', 'image', x.image, { label: 'صورة (اختياري)' })}
      <div class="field full"><label>رابط (اختياري)</label><input type="text" id="el" value="${esc(x.link || '')}" dir="ltr" placeholder="/reciter/bawazir أو رابط يوتيوب"></div></form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="eSave">${isNew ? 'إضافة' : 'حفظ'}</button>`,
  });
  bindPicker('eimg');
  $('#eSave').onclick = () => busy($('#eSave'), async () => {
    const title = $('#et').value.trim(), date = $('#ed').value;
    if (!title || !date) { toast('أكمل العنوان والتاريخ', 'bad'); return; }
    Object.assign(x, { title, date, status: $('#es').value, body: $('#eb').value.trim(), image: $('#eimg').value.trim(), link: $('#el').value.trim(), deletedAt: '' });
    if (await save('events', arr => upsert(arr, x), (isNew ? 'إضافة مناسبة: ' : 'تعديل مناسبة: ') + title)) { closeModal(); B.route(); }
  });
}

/* ================================================================== «بيوت الله»: mosques added by hand */
/* A mosque OpenStreetMap lacks: its name and its place (a Google Maps link or the coordinates). It shows to everyone
   near it in the site and the apps, with the distance and the time on foot and by car. */
PAGES.mosquesx = el => {
  const list = clone(D.content.site.mosquesExtra || []);
  // «30.1112, 31.3412» or a Google Maps link (…@30.1,31.3… / ?q=30.1,31.3 / !3d30.1!4d31.3)
  const where = t => {
    t = String(t || '').trim();
    let m = t.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || t.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/) || t.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) || t.match(/^(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  };
  const draw = () => {
    el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>إضافة مسجد</h2></div>
      <p class="help small muted">للمساجد غير الموجودة في الخرائط المفتوحة (OpenStreetMap). يظهر المسجد لكل من حوله في الموقع والتطبيق، مع المسافة ووقت المشي والسيارة.</p>
      <form class="form" id="mxf">
        <div class="field full"><label>اسم المسجد</label><input type="text" id="mxn" placeholder="مثل: مسجد السيدة جويرية" required></div>
        <div class="field full"><label>الاسم بالإنجليزية (اختياري)</label><input type="text" id="mxe" dir="ltr" placeholder="El Sayda Gwairya Mosque"></div>
        <div class="field full"><label>المكان</label><input type="text" id="mxw" dir="ltr" placeholder="30.11123, 31.34128"><span class="help">الصق رابط المسجد من خرائط جوجل، أو الإحداثيات. في تطبيق خرائط جوجل: اضغط مطولًا على المسجد فتظهر الإحداثيات أعلى الشاشة — انسخها والصقها هنا.</span></div>
        <div class="field full"><label>العنوان (اختياري)</label><input type="text" id="mxa" placeholder="شارع محمد والي، المطار"></div>
      </form><div class="form-actions"><button class="btn primary" id="mxAdd">${icon('plus')}إضافة ونشر</button></div></div>
      <div class="card"><div class="card-head"><h2>المساجد المضافة</h2><span class="muted small">${list.length}</span></div>
      <div class="im-people">${list.length ? list.map((m, i) => `<div class="im-person"><span class="im-face">${icon('pin')}</span><div class="grow"><b>${esc(m.name)}</b><small class="muted" dir="ltr" style="display:block">${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}</small>${m.area ? `<small class="muted">${esc(m.area)}</small>` : ''}</div>
        <a class="btn sm" href="https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}" target="_blank" rel="noopener">الخريطة</a><button class="icon-btn danger" data-mxdel="${i}" title="حذف">${icon('trash')}</button></div>`).join('') : '<p class="muted small">لم يُضف أي مسجد بعد.</p>'}</div></div></div>`;
    const publish = (note, ok) => busy($('#mxAdd'), () => save('site', s => { s.mosquesExtra = clone(list); }, note, ok));
    $('#mxAdd').onclick = () => {
      const name = $('#mxn').value.trim(), p = where($('#mxw').value);
      if (!name) return toast('اكتب اسم المسجد', 'bad');
      if (!p) return toast('لم أفهم المكان — الصق رابطًا من خرائط جوجل فيه الإحداثيات، أو اكتبها مثل 30.11123, 31.34128', 'bad', 6000);
      list.unshift({ id: 'm' + Date.now().toString(36), name, en: $('#mxe').value.trim(), area: $('#mxa').value.trim(), lat: p.lat, lng: p.lng });
      publish('إضافة مسجد: ' + name, 'أُضيف المسجد — يظهر الآن في الموقع والتطبيق').then(() => { D.content.site.mosquesExtra = clone(list); draw(); });
    };
    $$('[data-mxdel]', el).forEach(b => b.onclick = () => {
      if (!confirm('حذف هذا المسجد من القائمة؟')) return;
      const [m] = list.splice(+b.dataset.mxdel, 1);
      busy(b, () => save('site', s => { s.mosquesExtra = clone(list); }, 'حذف مسجد: ' + m.name, 'حُذف')).then(() => { D.content.site.mosquesExtra = clone(list); draw(); });
    });
  };
  draw();
};
})();
