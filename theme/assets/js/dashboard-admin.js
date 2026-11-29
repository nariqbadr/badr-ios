/* Dashboard pages: settings, analytics, health, staff, backups, trash, account */
(() => {
'use strict';
const B = window.BZDash;
const { SURAHS, D, PAGES, api, save, openModal, closeModal, confirmBox, toast, busy, can, esc, icon, $, $$, clone, fmtDate, ago, num, dur, size, mediaUrl, copyText, getPath, setPath, download, reciters, tracks, reciterName, itemStatus, getStats, errMsg, topActions } = B;

/* ================================================================== settings */
const SECTION_LABELS = { community: 'المجتمع', recitations: 'التلاوات', reciters: 'شريط القرّاء', prayer: 'مواقيت الصلاة', ayah: 'آية اليوم', dua: 'دعاء اليوم', live: 'البث المباشر', mushaf: 'المصحف', adhkar: 'الأذكار', fiqh: 'دروس الفقه', maker: 'صانع تصاميم الآيات', timeline: 'الخط الزمني', about: 'صفحة «عن الشيخ»', mosques: 'بيوت الله (المساجد)' };
const FEATURE_LABELS = { autoPlayNext: 'تشغيل التلاوة التالية تلقائيًا', rememberPosition: 'متابعة الاستماع من حيث توقف', recentlyPlayed: 'سجل الاستماع', listenLater: 'استمع لاحقًا', playlists: 'قوائم التشغيل', offline: 'الحفظ للاستماع بدون إنترنت', sleepTimer: 'مؤقت الإيقاف', shareLinks: 'مشاركة الروابط', weeklyPopular: 'الأكثر استماعًا هذا الأسبوع', qibla: 'اتجاه القبلة', prayerNotifications: 'تنبيه الأذان', notifications: 'الإشعارات', realPush: 'إشعارات الجوال (OneSignal)', themeSwitcher: 'السماح للزوار بتغيير الوضع', intro: 'المقدمة الافتتاحية (رسم الشعار عند فتح الموقع)', greeting: 'الترحيب بالزائر باسمه' };
const THEMES = { dark: 'ليلي زمردي', light: 'نهاري', parchment: 'رقّ ذهبي', navy: 'كحلي', black: 'أسود فاخر', stars: 'ليل ونجوم', dawn: 'فجر', marble: 'رخام الحرم', maroon: 'عنابي', silver: 'فضي', sky: 'سماء', nightblue: 'ليل أزرق', turquoise: 'فيروز مكّي', copper: 'نحاس الصحراء' };
const AYAH_R = [['yasser', 'الشيخ ياسر الدوسري'], ['maher', 'الشيخ ماهر المعيقلي'], ['ali', 'الشيخ علي جابر'], ['qatami', 'الشيخ ناصر القطامي'], ['alafasy', 'الشيخ مشاري العفاسي'], ['ayyoub', 'الشيخ محمد أيوب'], ['husary', 'الشيخ محمود خليل الحصري'], ['minshawi', 'الشيخ محمد صديق المنشاوي']];
const MAKER_R = [['Yasser_Ad-Dussary_128kbps', 'الشيخ ياسر الدوسري'], ['MaherAlMuaiqly128kbps|Maher_AlMuaiqly_64kbps', 'الشيخ ماهر المعيقلي'], ['Ali_Jaber_64kbps', 'الشيخ علي جابر'], ['Nasser_Alqatami_128kbps', 'الشيخ ناصر القطامي'], ['Saood_ash-Shuraym_128kbps', 'الشيخ سعود الشريم'], ['Abdurrahmaan_As-Sudais_192kbps', 'الشيخ عبدالرحمن السديس'], ['Alafasy_128kbps|Alafasy_64kbps', 'الشيخ مشاري العفاسي'], ['Muhammad_Ayyoub_128kbps|Muhammad_Ayyoub_64kbps', 'الشيخ محمد أيوب'], ['Minshawy_Murattal_128kbps', 'الشيخ محمد صديق المنشاوي'], ['Husary_128kbps|Husary_64kbps', 'الشيخ محمود خليل الحصري'], ['Abdul_Basit_Murattal_192kbps', 'الشيخ عبدالباسط عبدالصمد']];
/** Whole-surah reciters (built-in Badr Al-Turki + any added under «توقيت الآيات»), cut into ayahs on the server. */
const surahRecOpts = () => [['sr:badr', 'الشيخ بدر التركي'], ...((D.content.site.surahReciters || []).filter(r => r.id && r.id !== 'badr').map(r => ['sr:' + r.id, r.name || r.id]))];
B.AYAH_R = AYAH_R; B.MAKER_R = MAKER_R; B.surahRecOpts = surahRecOpts;
const fieldsOf = el => $$('[data-k]', el);
function fill(el, site) {
  fieldsOf(el).forEach(i => { const v = getPath(site, i.dataset.k); if (i.type === 'checkbox') i.checked = !!v; else if (i.dataset.dt) i.value = B.toLocalInput(v); else i.value = v ?? ''; });
}
function collect(el, site) {
  fieldsOf(el).forEach(i => {
    let v = i.type === 'checkbox' ? i.checked : i.value;
    if (i.type === 'number' || i.dataset.num) v = Number(v) || 0;
    if (i.dataset.dt) v = B.fromLocalInput(v);
    if (typeof v === 'string') v = v.trim();
    setPath(site, i.dataset.k, v);
  });
}
const sw = (k, label, help = '') => `<label class="switch"><input type="checkbox" data-k="${k}"><i></i><span>${label}${help ? `<small>${help}</small>` : ''}</span></label>`;
const txt = (k, label, opt = {}) => `<div class="field ${opt.full ? 'full' : ''}"><label>${label}</label>${opt.area ? `<textarea data-k="${k}" rows="${opt.rows || 3}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''}></textarea>` : `<input type="${opt.type || 'text'}" data-k="${k}" ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''} ${opt.dir ? `dir="${opt.dir}"` : ''} ${opt.attrs || ''}>`}${opt.help ? `<span class="help">${opt.help}</span>` : ''}</div>`;
const imgField = (k, label, help) => `<div class="field full"><label>${label}</label><div class="inline"><input type="text" data-k="${k}" dir="auto" placeholder="مسار أو رابط الصورة"><label class="btn" style="position:relative">${icon('upload')}رفع<input type="file" accept="image/*" data-up="${k}" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>${help ? `<span class="help">${help}</span>` : ''}</div>`;
B.form = { fill: (el, o) => fill(el, o), collect: (el, o) => collect(el, o), sw: (...a) => sw(...a), txt: (...a) => txt(...a), imgField: (...a) => imgField(...a), THEMES, SECTION_LABELS };
const TABS = [
  ['identity', 'الهوية والواجهة', () => `<div class="form">
    ${txt('title', 'اسم الموقع', { full: true })}${txt('subtitle', 'العنوان الفرعي')}${txt('tagline', 'اسم الموقع بالإنجليزية')}
    ${txt('heroTitle', 'عنوان الواجهة الكبير', { full: true, help: 'اتركه فارغًا لاستخدام اسم الموقع.' })}
    ${txt('heroText', 'وصف الواجهة', { full: true, area: true, rows: 2 })}
    ${imgField('logo', 'الشعار (الأيقونة الصغيرة)', 'يظهر بجانب اسم الموقع وفي التذييل والمقدمة. اتركه فارغًا لاستخدام شعار باوزير الحالي.')}
    ${imgField('heroImage', 'صورة الواجهة (البانر)', 'صورة عريضة تظهر في أعلى الصفحة الرئيسية. اتركها فارغة لاستخدام بانر باوزير الحالي (bawazir background.jpeg).')}
    ${imgField('introImage', 'صورة المقدمة الافتتاحية', 'تظهر داخل النجمة عند فتح الموقع. اتركها فارغة لاستخدام صورة الشيخ من البانر.')}
    <div class="field"><label>القارئ المميز</label><select data-k="featuredReciterId">${reciters().map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></div>
    <div class="field"><label>اللون الذهبي (لون الموقع)</label><input type="color" data-k="accent"></div>
    <div class="field"><label>الوضع الافتراضي للزوار</label><select data-k="defaultTheme">${Object.entries(THEMES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
    <div class="field" style="align-content:end">${sw('features.themeSwitcher', 'السماح للزوار بتغيير الوضع')}${sw('features.intro', 'المقدمة الافتتاحية', 'رسم الشعار واسم الموقع عند أول فتح في كل زيارة.')}</div>
    <div class="field full"><hr style="border:0;border-top:1px solid var(--line-soft);margin:6px 0"><span class="lbl">القارئ الافتراضي</span></div>
    <div class="field"><label>قارئ «آية اليوم» في أول الموقع</label><select data-k="dailyAyah.defaultReciter">${reciters().map(r => [`tk:${r.id}`, `${r.name} — من تلاواته على الموقع`]).map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}${surahRecOpts().map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}${AYAH_R.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><span class="help">يظهر محددًا للزائر عند فتح الموقع (ويستطيع الزائر تغييره لنفسه).</span></div>
    <div class="field"><label>القارئ الافتراضي في صانع التصاميم</label><select data-k="maker.defaultReciter"><option value="">— أول قارئ في القائمة —</option>${reciters().map(r => `<option value="tkr:${esc(r.id)}">${esc(r.name)} — من تلاواته على الموقع</option>`).join('')}${surahRecOpts().map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}${MAKER_R.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}<option value="__none">بدون صوت</option></select></div>
    <div class="field full"><hr style="border:0;border-top:1px solid var(--line-soft);margin:6px 0"><span class="lbl">صانع تصاميم الآيات</span></div>
    ${txt('maker.watermark', 'النص المكتوب أسفل التصاميم', { ph: 'اتركه فارغًا لاستخدام اسم الموقع' })}
    <div class="field"><label>التصميم الافتراضي</label><select data-k="maker.defaultTemplate"><option value="">حسب ألوان الزائر (كحلي ← ليل كحلي…)</option><option value="emerald">زمردي ذهبي</option><option value="night">ليل كحلي</option><option value="parchment">رقّ قديم</option><option value="black">أسود بسيط</option><option value="dawn">فجر</option><option value="kaaba">الكعبة المشرفة</option><option value="nabawi">المسجد النبوي</option><option value="ramadan">رمضان</option><option value="eid">عيد مبارك</option><option value="sky">سماء وغيوم (متحرك)</option><option value="sea">بحر عند الغروب (متحرك)</option><option value="stars">ليل ونجوم (متحرك)</option><option value="gray">رمادي هادئ</option><option value="mist">رمادي فاتح</option><option value="babyblue">سماء زرقاء</option><option value="nightblue">ليل أزرق</option><option value="olive">ورق زيتوني</option><option value="geo">زخرفة هندسية</option><option value="video">فيديو متحرك</option><option value="photo">صورة خلفية</option></select></div>
    <div class="field"><label>السورة الافتراضية في صانع التصاميم</label><select data-k="maker.defaultSurah" data-num="1">${SURAHS.map((n, k) => `<option value="${k + 1}">${k + 1}. ${n}</option>`).join('')}</select><span class="help">السورة اللي تظهر للزائر أول ما يفتح «صمّم آية».</span></div>
    <div class="field"><label>الآيات الافتراضية</label><div class="inline" style="gap:8px"><input type="number" min="1" max="286" data-k="maker.defaultFrom" placeholder="من آية" style="max-width:120px"><span class="muted">إلى</span><input type="number" min="1" max="286" data-k="maker.defaultTo" placeholder="إلى آية" style="max-width:120px"></div><span class="help">لو الرقم أكبر من عدد آيات السورة يتظبط تلقائيًا. الحد الأقصى في التصميم الواحد 10 آيات.</span></div></div>`],
  ['announce', 'الإعلان والصيانة', () => `<div class="form">
    <div class="field full">${sw('showAnnouncement', 'إظهار شريط إعلان أعلى الموقع')}</div>
    ${txt('announcement', 'نص الإعلان', { full: true, area: true, rows: 2, ph: 'مثال: صلاة التراويح الليلة بإمامة الشيخ…' })}
    ${txt('announcementLink', 'رابط «التفاصيل» (اختياري)', { full: true, dir: 'ltr' })}
    <div class="field full"><hr style="border:0;border-top:1px solid var(--line-soft);margin:6px 0"></div>
    <div class="field full">${sw('maintenance.enabled', 'وضع الصيانة', 'يرى الزوار صفحة صيانة. أنت (مسجل في اللوحة) ترى الموقع عاديًا.')}</div>
    ${txt('maintenance.title', 'عنوان صفحة الصيانة', { full: true, ph: 'نجري بعض التحديثات' })}
    ${txt('maintenance.message', 'رسالة الصيانة', { full: true, area: true, rows: 2 })}
    <div class="field"><label>موعد العودة المتوقع (اختياري)</label><input type="datetime-local" data-k="maintenance.until" data-dt="1"><span class="help">يظهر عدّاد تنازلي للزوار، وتُحدَّث صفحتهم تلقائيًا عند انتهائه.</span></div>
    <div class="field" style="align-content:end"><a class="btn" href="${esc(D.env.home)}?bz_preview_maintenance=1" target="_blank" rel="noopener">معاينة صفحة الصيانة</a></div></div>`],
  ['sections', 'الأقسام والمميزات', () => `<h3 style="font-size:15px;margin-bottom:8px">أقسام الموقع</h3><div class="toggles">${Object.entries(SECTION_LABELS).map(([k, l]) => sw('sections.' + k, l)).join('')}</div>
    <h3 style="font-size:15px;margin:22px 0 8px">المميزات</h3><div class="toggles">${Object.entries(FEATURE_LABELS).map(([k, l]) => sw('features.' + k, l)).join('')}${sw('allowDownloads', 'السماح بتنزيل التلاوات')}${sw('showAdminLink', 'إظهار رابط لوحة التحكم في التذييل')}</div>`],
  ['player', 'المشغل والمصحف', () => `<div class="form">
    ${txt('player.defaultVolume', 'مستوى الصوت الافتراضي (%)', { type: 'number', attrs: 'min="0" max="200" step="5"', help: 'حتى 200% مع تعزيز الصوت.' })}
    <div class="field"><label>السرعة الافتراضية</label><select data-k="player.defaultSpeed" data-num="1"><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select></div>
    ${txt('newBadgeDays', 'مدة علامة «جديد» على التلاوات (أيام)', { type: 'number', attrs: 'min="0" max="365" step="1"', help: 'تختفي العلامة بعد هذه المدة من تاريخ الرفع، في الموقع والتطبيق. 0 = لا تظهر.' })}
    ${txt('newFeatureDays', 'مدة علامة «جديد» على الإعدادات الجديدة في التطبيق (أيام)', { type: 'number', attrs: 'min="0" max="365" step="1"', help: 'أقصى مدة تفضل فيها العلامة من أول ما المستخدم يشوفها، وبتختفي قبلها أول ما يشغّل الإعداد أو يقفله. 0 = لا تظهر.' })}
    
    ${txt('adhanUrl', 'ملف أذان الحرم المكي (الصوت الأساسي)', { dir: 'auto', help: 'رابط الملف أو مساره — يظهر في «أصوات الأذان» بالأسفل.' })}
    ${txt('adhanFajrUrl', 'أذان الفجر للحرم المكي (اختياري)', { dir: 'auto', help: 'فيه «الصلاة خير من النوم» ويُرفع في الفجر وحده. يُملأ تلقائيًا بزر «أذان الصلوات من أذان الفجر» في كارت أذان الحرم المكي بالأسفل.' })}
    <div class="field full"><section class="vx" id="adv"></section></div>
    <div class="field full"><section class="vx" id="iqv"></section></div>
    ${txt('prayer.defaultCity', 'مدينة المواقيت الافتراضية', { ph: 'Dammam', help: 'تُستخدم إن لم يحدد الزائر موقعه.' })}${txt('prayer.defaultCountry', 'الدولة الافتراضية', { ph: 'Saudi Arabia' })}</div>`],
  ['contact', 'التواصل والتذييل', () => `<div class="form">
    ${txt('footer.about', 'نص التذييل', { full: true, area: true, rows: 2 })}${txt('footer.credit', 'إعداد وتطوير')}
    ${txt('footer.email', 'البريد', { type: 'email', dir: 'ltr' })}${txt('footer.instagram', 'Instagram', { dir: 'ltr' })}${txt('footer.youtube', 'YouTube', { dir: 'ltr' })}
    ${txt('footer.telegram', 'Telegram', { dir: 'ltr' })}${txt('footer.whatsapp', 'واتساب (رقم أو رابط)', { dir: 'ltr' })}${txt('footer.x', 'X / تويتر', { dir: 'ltr' })}</div>`],
  ['seo', 'محركات البحث والتطبيق', () => `<div class="form">
    ${txt('seo.description', 'وصف الموقع في جوجل', { full: true, area: true, rows: 2 })}${txt('seo.keywords', 'كلمات مفتاحية', { full: true })}
    ${imgField('seo.ogImage', 'صورة المشاركة', 'تظهر عند مشاركة رابط الموقع في واتساب وتويتر. يفضل 1200×630.')}
    <div class="field full">${sw('pwa.enabled', 'السماح بتثبيت الموقع كتطبيق على الجوال')}</div>
    ${txt('pwa.name', 'اسم التطبيق')}${txt('pwa.shortName', 'الاسم المختصر (تحت الأيقونة)')}
    <div class="field"><label>لون شريط التطبيق</label><input type="color" data-k="pwa.themeColor"></div></div>`],
  ['privacy', 'الخصوصية والإحصائيات', () => `<div class="form">
    <div class="field"><label>حفظ IP الزوار</label><select data-k="analytics.ipMode"><option value="masked">مخفي جزئيًا (موصى به)</option><option value="full">كامل</option><option value="off">عدم الحفظ</option></select></div>
    <div class="field"><label>اعتبار الزائر «نشطًا الآن» لمدة</label><select data-k="analytics.activeTimeout" data-num="1"><option value="120">دقيقتان</option><option value="300">5 دقائق</option><option value="600">10 دقائق</option></select></div>
    <div class="field"><label>الاحتفاظ بالإحصائيات اليومية</label><select data-k="analytics.retentionDays" data-num="1"><option value="30">30 يومًا</option><option value="90">90 يومًا</option><option value="180">180 يومًا</option><option value="365">سنة</option></select></div>
    <div class="field full">${sw('analytics.trackPage', 'إظهار الصفحة التي يتصفحها الزائر الآن')}${sw('analytics.trackListening', 'إظهار ما يستمع إليه الزائر الآن')}</div></div>`],
];
PAGES.settings = el => {
  const tab = TABS.find(t => t[0] === D.arg) || TABS[0];
  el.innerHTML = `<div class="subtabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${k === tab[0] ? 'on' : ''}">${l}</button>`).join('')}</div><div class="card"><form id="sf" onsubmit="return false">${tab[2]()}</form><div class="form-actions"><button class="btn" id="sReset">تراجع</button><button class="btn primary" id="sSave">حفظ التغييرات</button></div></div>`;
  $('.subtabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/settings/${b.dataset.t}`; };
  const form = $('#sf');
  fill(form, D.content.site);
  $$('[data-up]', form).forEach(inp => inp.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = await B.uploadFile(f, 'image'); $(`[data-k="${inp.dataset.up}"]`, form).value = j.url; toast('رُفعت الصورة — اضغط حفظ'); } catch (er) { toast(errMsg(er), 'bad'); }
  });
  /* «أصوات الأذان» and «أصوات الإقامة»: one card per voice — the built-in ones to listen to, the added ones with their name,
     their reader and their files (each upload shows its progress until it is in). Saved with the settings («حفظ»). */
  let voices = clone(D.content.site.adhanVoices || []), iqv = clone(D.content.site.iqamaVoices || []);
  const up = {};   // "adv:2:url" → 0…1 while uploading
  const theme = String(D.env.theme || '').replace(/\/?$/, '/');
  const VX = {
    adv: { list: () => voices, title: 'أصوات الأذان', what: 'أذان', who: 'المؤذن', namePh: 'مثال: أذان الشيخ عبدالله باعفيف', whoPh: 'مثال: المؤذن: الشيخ عبدالله باعفيف',
      help: 'يختار منها الزائر في الموقع وتطبيقَي الأندرويد والآيفون. «ملف الأذان» يُرفع في الظهر والعصر والمغرب والعشاء، و«أذان الفجر» (اختياري) فيه «الصلاة خير من النوم» ويُرفع في الفجر وحده.',
      files: [['url', 'ملف الأذان', 'يُرفع في الصلوات الأربع (وفي الفجر إن لم يوجد ملف للفجر)', true], ['fajr', 'أذان الفجر', 'اختياري — فيه «الصلاة خير من النوم»', false]],
      fixed: () => [
        { name: 'أذان الحرم المكي', who: 'الشيخ هاشم السقاف', makkah: true, files: [] },
        { name: 'أذان الحرم النبوي', who: 'الشيخ محمد قصاص', files: [['ملف الأذان', theme + 'assets/adhan/madinah-qassas.mp3'], ['أذان الفجر', theme + 'assets/adhan/madinah-qassas-fajr.mp3']] },
      ] },
    iqv: { list: () => iqv, title: 'أصوات الإقامة', what: 'إقامة', who: 'المقيم', namePh: 'مثال: إقامة الحرم المكي', whoPh: 'مثال: المقيم: الشيخ هاشم السقاف',
      help: 'يختار منها الزائر صوت الإقامة، أو يُبقي «الصوت العادي» (صوت التنبيه المعتاد في هاتفه). في إشعار الآيفون يُسمع أول ٣٠ ثانية، وفي الأندرويد والموقع كاملة.',
      files: [['url', 'ملف الإقامة', 'MP3 — «قد قامت الصلاة…»', true]],
      fixed: () => [{ name: 'الصوت العادي', who: 'صوت التنبيه المعتاد في الهاتف', files: [], note: 'الاختيار الافتراضي — لا يحتاج ملفًا' }] },
  };
  const fileName = u => { try { return decodeURIComponent(String(u).split('/').pop().split('?')[0]); } catch { return String(u).split('/').pop(); } };
  const slot = (key, i, [f, label, hint, need], v) => {
    const id = `${key}:${i}:${f}`, p = up[id];
    const body = p != null
      ? `<div class="vx-prog" data-prog="${id}"><div class="vx-bar"><i style="width:${Math.round(p * 100)}%"></i></div><span>جارٍ الرفع… <b>${Math.round(p * 100)}٪</b></span></div>`
      : v[f] ? `<audio controls preload="none" src="${esc(mediaUrl(v[f]))}"></audio><div class="vx-frow"><span class="vx-fname" title="${esc(v[f])}">${icon('check')}${esc(fileName(v[f]))}</span><label class="btn sm">${icon('upload')}تغيير<input type="file" accept="audio/*" data-vup="${f}" hidden></label>${need ? '' : `<button type="button" class="btn sm ghost" data-clear="${f}">إزالة</button>`}</div>`
      : `<label class="vx-drop">${icon('upload')}<b>رفع ${label}</b><small>${hint}</small><input type="file" accept="audio/*" data-vup="${f}" hidden></label>`;
    return `<div class="vx-slot${need && !v[f] && p == null ? ' need' : ''}"><div class="vx-sl">${label}${need ? '' : ' <small>(اختياري)</small>'}</div>${body}</div>`;
  };
  // the Makkah adhan's two files, kept in the fields above (adhanUrl / adhanFajrUrl): heard, changed by upload, the fajr one removed
  const mkVal = k => (($(`[data-k="${k}"]`, form) || {}).value || '').trim();
  const mkFiles = () => `<div class="vx-files">${[['adhanUrl', 'ملف الأذان', 'يُرفع في الصلوات الأربع (وفي الفجر إن لم يوجد ملف للفجر)', true], ['adhanFajrUrl', 'أذان الفجر', 'اختياري — فيه «الصلاة خير من النوم»', false]].map(([k, label, hint, need]) => {
      const u = k === 'adhanUrl' ? (mkVal(k) || D.content.site.adhanUrl || '/Makaah Azan.mp3') : mkVal(k), p = up['mk:' + k];
      const body = p != null
        ? `<div class="vx-prog" data-prog="mk:${k}"><div class="vx-bar"><i style="width:${Math.round(p * 100)}%"></i></div><span>جارٍ الرفع… <b>${Math.round(p * 100)}٪</b></span></div>`
        : u ? `<audio controls preload="none" src="${esc(mediaUrl(u))}"></audio><div class="vx-frow"><span class="vx-fname" title="${esc(u)}">${icon('check')}${esc(fileName(u))}</span><label class="btn sm">${icon('upload')}تغيير<input type="file" accept="audio/*" data-mkup="${k}" hidden></label>${need ? '' : `<button type="button" class="btn sm ghost" data-mkclear="${k}">إزالة</button>`}</div>`
        : `<label class="vx-drop">${icon('upload')}<b>رفع ${label}</b><small>${hint}</small><input type="file" accept="audio/*" data-mkup="${k}" hidden></label>`;
      return `<div class="vx-slot"><div class="vx-sl">${label}${need ? '' : ' <small>(اختياري)</small>'}</div>${body}</div>`;
    }).join('')}</div>`;
  const vxDraw = key => {
    const box = $('#' + key); if (!box) return;
    const C = VX[key], list = C.list();
    box.innerHTML = `<header class="vx-head"><div><h4>${icon(key === 'adv' ? 'mic' : 'bell')}${C.title}</h4><p>${C.help}</p></div><button type="button" class="btn primary sm" data-add>${icon('plus')}إضافة صوت ${C.what}</button></header>
      <div class="vx-grid">
        ${C.fixed().map(x => `<article class="vx-card fixed"><div class="vx-top"><span class="vx-ic">${icon(key === 'adv' ? 'mic' : 'bell')}</span><div class="vx-t"><b>${esc(x.name)}</b><small>${esc(x.who)}</small></div><span class="vx-badge">أساسي</span></div>
          ${x.makkah ? mkFiles() : ''}
          ${x.files.length ? `<div class="vx-files">${x.files.map(([l, u]) => `<div class="vx-slot"><div class="vx-sl">${l}</div><audio controls preload="none" src="${esc(u)}"></audio></div>`).join('')}</div>` : ''}
          ${x.note ? `<p class="vx-note">${esc(x.note)}</p>` : ''}
          ${x.makkah ? `<div class="vx-fc"><button type="button" class="btn sm" data-fromfajr-mk>${icon('wave')}أذان الصلوات من أذان الفجر</button><small>إن كان أذان الحرم المكي فيه «الصلاة خير من النوم»: يُحذف منه ليُرفع في الظهر والعصر والمغرب والعشاء، ويبقى كاملًا في الفجر.</small><div class="vx-fcbox"></div></div>` : ''}</article>`).join('')}
        ${list.map((v, i) => `<article class="vx-card" data-i="${i}"><div class="vx-top"><span class="vx-ic">${icon(key === 'adv' ? 'mic' : 'bell')}</span>
            <div class="vx-t vx-in"><label><span>اسم الصوت</span><input data-f="name" value="${esc(v.name || '')}" placeholder="${C.namePh}"></label><label><span>${C.who}</span><input data-f="muezzin" value="${esc(v.muezzin || '')}" placeholder="${C.whoPh}"></label></div>
            <button type="button" class="icon-btn danger" data-del title="حذف هذا الصوت" aria-label="حذف هذا الصوت">${icon('trash')}</button></div>
          <div class="vx-files">${C.files.map(fd => slot(key, i, fd, v)).join('')}</div>
          ${key === 'adv' && (v.fajr || v.url) ? `<div class="vx-fc"><button type="button" class="btn sm" data-fromfajr>${icon('wave')}أذان الصلوات من أذان الفجر</button><small>عندك أذان فجر فقط؟ يُحذف منه «الصلاة خير من النوم» ليُرفع في الظهر والعصر والمغرب والعشاء، ويبقى كاملًا في الفجر.</small><div class="vx-fcbox"></div></div>` : ''}</article>`).join('')}
      </div>
      ${list.length ? '' : `<p class="vx-empty">لم تُضف أصوات ${C.what} بعد — اضغط «إضافة صوت ${C.what}».</p>`}`;
    $$('[data-mkup]', box).forEach(inp => inp.onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const k = inp.dataset.mkup, id = 'mk:' + k; up[id] = 0; advDraw();
      const show = p => { up[id] = p; const el = $(`[data-prog="${id}"]`, box); if (!el) return; $('i', el).style.width = Math.round(p * 100) + '%'; $('b', el).textContent = Math.round(p * 100) + '٪'; };
      try { const j = await B.uploadFile(f, 'audio', show); const fld = $(`[data-k="${k}"]`, form); if (fld) fld.value = j.url; toast('رُفع الملف — اضغط «حفظ»'); }
      catch (er) { toast(errMsg(er), 'bad'); }
      delete up[id]; advDraw();
    });
    $$('[data-mkclear]', box).forEach(b => b.onclick = () => { const fld = $(`[data-k="${b.dataset.mkclear}"]`, form); if (fld) fld.value = ''; advDraw(); });
    // the Makkah adhan: its file (or its fajr copy, once made) is cut the same way; the full one moves to «أذان الفجر»
    { const mk = $('[data-fromfajr-mk]', box);
      if (mk) mk.onclick = () => {
        const fu = $('[data-k="adhanFajrUrl"]', form), au = $('[data-k="adhanUrl"]', form);
        const src = (fu && fu.value) || (au && au.value) || D.content.site.adhanUrl || '/Makaah Azan.mp3', id = 'mk:fc'; mk.disabled = true; up[id] = 0;
        B.fajrCut($('.vx-fcbox', mk.closest('.vx-card')), mediaUrl(src), url => {
          delete up[id]; mk.disabled = false;
          if (!url) return;
          if (fu && !fu.value) fu.value = (au && au.value) || '/Makaah Azan.mp3';
          if (au) au.value = url;
          advDraw(); toast('أُنشئ أذان الصلوات للحرم المكي — اضغط «حفظ»');
        });
      }; }
    $('[data-add]', box).onclick = () => { list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: '', muezzin: '', url: '', ...(key === 'adv' ? { fajr: '' } : {}) }); vxDraw(key); const last = $$('.vx-card[data-i]', box).pop(); last && last.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); last && $('[data-f="name"]', last).focus(); };
    $$('.vx-card[data-i]', box).forEach(card => {
      const i = +card.dataset.i, v = list[i];
      $$('[data-f]', card).forEach(inp => inp.oninput = () => { v[inp.dataset.f] = inp.value; });
      $('[data-del]', card).onclick = () => { if (Object.keys(up).some(k => k.startsWith(`${key}:${i}:`))) { toast('انتظر حتى يكتمل الرفع', 'bad'); return; } list.splice(i, 1); vxDraw(key); toast('حُذف — اضغط «حفظ» لتثبيت الحذف'); };
      $$('[data-clear]', card).forEach(b => b.onclick = () => { v[b.dataset.clear] = ''; vxDraw(key); });
      // «أذان الصلوات من أذان الفجر»: the fajr file (or the only file, when it is a fajr adhan) stays for fajr, and a copy
      // without «الصلاة خير من النوم» becomes «ملف الأذان» for the other prayers
      const fc = $('[data-fromfajr]', card);
      if (fc) fc.onclick = () => {
        const src = v.fajr || v.url, id = `${key}:${i}:fc`; fc.disabled = true; up[id] = 0;
        B.fajrCut($('.vx-fcbox', card), mediaUrl(src), url => {
          delete up[id]; fc.disabled = false;
          if (!url) return;
          if (!v.fajr) v.fajr = v.url;
          v.url = url; vxDraw(key); toast('أُنشئ أذان الصلوات — اضغط «حفظ»');
        });
      };
      $$('[data-vup]', card).forEach(inp => inp.onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        const field = inp.dataset.vup, id = `${key}:${i}:${field}`;
        up[id] = 0; vxDraw(key);
        const show = p => { up[id] = p; const el = $(`[data-prog="${id}"]`, box); if (!el) return; $('i', el).style.width = Math.round(p * 100) + '%'; $('b', el).textContent = Math.round(p * 100) + '٪'; };
        try { const j = await B.uploadFile(f, 'audio', show); v[field] = j.url; toast('رُفع الملف — اضغط «حفظ»'); }
        catch (er) { toast(errMsg(er), 'bad'); }
        delete up[id]; vxDraw(key);
      });
    });
  };
  const advDraw = () => vxDraw('adv'), iqvDraw = () => vxDraw('iqv');
  advDraw(); iqvDraw();
  // the Makkah card follows the file typed above it
  { const a = $('[data-k="adhanUrl"]', form); if (a) a.addEventListener('change', advDraw); const f = $('[data-k="adhanFajrUrl"]', form); if (f) f.addEventListener('change', advDraw); }
  $('#sReset').onclick = () => { fill(form, D.content.site); voices = clone(D.content.site.adhanVoices || []); advDraw(); iqv = clone(D.content.site.iqamaVoices || []); iqvDraw(); };
  $('#sSave').onclick = () => {
    if (Object.keys(up).length) { toast('انتظر حتى يكتمل رفع الملف ثم اضغط «حفظ»', 'bad'); return; }
    const bad = (list, what) => { const v = list.find(x => !String(x.name || '').trim() || !x.url); if (!v) return false;
      toast(!String(v.name || '').trim() ? `اكتب اسم كل صوت ${what} أو احذفه` : `ارفع «ملف ال${what}» لـ«${v.name}» أو احذف هذا الصوت`, 'bad'); return true; };
    if ($('#adv') && bad(voices, 'أذان')) return;
    if ($('#iqv') && bad(iqv, 'إقامة')) return;
    busy($('#sSave'), () => save('site', s => { collect(form, s); if ($('#adv')) s.adhanVoices = voices.map(v => ({ id: v.id, name: v.name.trim(), muezzin: (v.muezzin || '').trim(), url: v.url, fajr: v.fajr || '' })); if ($('#iqv')) s.iqamaVoices = iqv.map(v => ({ id: v.id, name: String(v.name).trim(), muezzin: (v.muezzin || '').trim(), url: v.url })); }, 'تعديل الإعدادات: ' + tab[1]));
  };
};

/* ================================================================== analytics */
PAGES.analytics = async el => {
  let days = Number(D.ui.days || 30);
  topActions(`<select id="aDays" style="width:auto"><option value="7">7 أيام</option><option value="30">30 يومًا</option><option value="90">90 يومًا</option></select><button class="btn" id="aCsv">${icon('download')}<span>تصدير CSV</span></button><button class="btn danger" id="aClear">${icon('trash')}<span>تصفير</span></button>`);
  $('#aDays').value = String(days);
  $('#aDays').onchange = e => { D.ui.days = e.target.value; B.route(); };
  const s = await getStats(true, days);
  if (!s) { el.innerHTML = '<div class="notice bad">تعذّر تحميل الإحصائيات.</div>'; return; }
  const byId = Object.fromEntries((D.content.recitations || []).map(t => [t.id, t]));
  const sum = k => s.series.reduce((a, x) => a + x[k], 0);
  const bars = (arr, label = x => x.key) => { const m = Math.max(1, ...arr.map(x => x.count)); return arr.length ? arr.map(x => `<div class="bar-row"><span title="${esc(label(x))}">${esc(label(x))}</span><div class="bar"><i style="width:${(100 * x.count / m).toFixed(1)}%"></i></div><b>${num(x.count)}</b></div>`).join('') : '<p class="muted small">لا توجد بيانات بعد.</p>'; };
  const DEV = { mobile: 'جوال', desktop: 'كمبيوتر', tablet: 'تابلت' };
  el.innerHTML = `<div class="grid g4">
      <div class="card kpi accent"><span><i class="live-dot"></i>نشطون الآن</span><b id="aActiveN">${num(s.active.length)}</b><small>${num(s.active.filter(x => x.audioState === 'playing').length)} يستمعون</small></div>
      <div class="card kpi"><span>زوار (${days} يوم)</span><b>${num(sum('visitors'))}</b><small>متوسط ${num(Math.round(sum('visitors') / days))} يوميًا</small></div>
      <div class="card kpi"><span>مشاهدات (${days} يوم)</span><b>${num(sum('views'))}</b><small>الإجمالي منذ البداية ${num(s.totalViews)}</small></div>
      <div class="card kpi"><span>استماع (${days} يوم)</span><b>${num(sum('plays'))}</b><small>الإجمالي ${num(s.totalPlays)}</small></div></div>
    <div class="card section-gap"><div class="card-head"><h2>الحركة اليومية</h2><div class="legend"><span><i style="background:var(--gold)"></i>مشاهدات</span><span><i style="background:var(--info)"></i>زوار</span><span><i style="background:var(--ok)"></i>استماع</span></div></div>${B.chart(s.series)}</div>
    <div class="card section-gap"><div class="card-head"><h2>الزوار الآن</h2><span class="hint">يتحدث تلقائيًا كل 10 ثوانٍ</span></div><div id="aActive"></div></div>
    <div class="card section-gap"><div class="card-head"><h2 id="vTitle">زوار اليوم</h2><div class="tools"><select id="vDay" style="width:auto" aria-label="الفترة"><option value="today">اليوم</option><option value="yesterday">أمس</option><option value="7">آخر ٧ أيام</option><option value="30">آخر ٣٠ يومًا</option><option value="month">هذا الشهر</option><option value="lastmonth">الشهر الماضي</option><option value="date">يوم أختاره…</option></select><input type="date" id="vDate" style="width:auto;display:none" aria-label="اليوم"><select id="vWin" style="width:auto"><option value="0">طوال اليوم</option><option value="1">آخر ساعة</option><option value="3">آخر 3 ساعات</option><option value="6">آخر 6 ساعات</option></select></div></div><div id="aVisits"><p class="muted small">جارٍ التحميل…</p></div></div>
    <div class="grid g2 section-gap">
      <div class="card"><div class="card-head"><h2>الأكثر استماعًا</h2></div>${bars(s.topTracks.filter(x => byId[x.key]), x => byId[x.key].title)}</div>
      <div class="card"><div class="card-head"><h2>أوقات الذروة</h2><span class="hint">بتوقيت الموقع</span></div><div class="hours">${s.hours.map((v, h) => `<div style="height:${(100 * v / Math.max(1, ...s.hours)).toFixed(1)}%" title="الساعة ${h}: ${v}"></div>`).join('')}</div><div class="hours-ax">${s.hours.map((_, h) => `<span>${h % 3 === 0 ? h : ''}</span>`).join('')}</div></div>
      <div class="card"><div class="card-head"><h2>الدول</h2></div>${bars(s.countries)}</div>
      <div class="card"><div class="card-head"><h2>الأجهزة</h2></div>${bars(s.devices, x => DEV[x.key] || x.key)}<div class="card-head section-gap"><h2>الأنظمة والمتصفحات</h2></div>${bars(s.browsers)}</div>
      <div class="card"><div class="card-head"><h2>الصفحات</h2></div>${bars(s.pages)}</div>
      <div class="card"><div class="card-head"><h2>مصادر الزيارات</h2><span class="hint">المواقع التي جاء منها الزوار</span></div>${bars(s.referrers)}</div>
      <div class="card"><div class="card-head"><h2>ماذا يبحث الزوار؟</h2><div class="tools"><button class="btn sm" id="clrSearch">مسح</button></div></div>${bars(s.searches)}</div>
      <div class="card"><div class="card-head"><h2>المناطق الزمنية</h2></div>${bars(s.timezones)}</div></div>`;
  const drawActive = list => {
    $('#aActiveN').textContent = num(list.length);
    $('#aActive').innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>الزائر</th><th>المكان</th><th>الجهاز</th><th>يتصفح</th><th>يستمع إلى</th><th>المدة</th><th>آخر نشاط</th></tr></thead><tbody>${list.map(v => `<tr><td class="num small">${esc(v.ip || v.id)}</td><td>${esc([v.city, v.country].filter(Boolean).join('، ') || v.timezone || '—')}</td><td class="small">${esc(DEV[v.device] || v.device)}<br><span class="muted">${esc(v.os)} / ${esc(v.browser)}</span></td><td>${esc(v.pageLabel || '—')}</td><td>${v.listening ? `<span class="status-dot ${esc(v.audioState)}"></span>${esc(v.listening)}<br><small class="muted">${esc(v.listeningReciter || '')}</small>` : '<span class="muted">—</span>'}</td><td class="num">${dur(v.duration) || '0:00'}</td><td class="small muted">${ago(v.ago)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">لا يوجد زوار الآن.</p>';
  };
  drawActive(s.active);
  // «زوار اليوم»: arrival time, how long ago, time spent and what they listened to
  const since = x => { x = Math.max(0, Math.round(x / 60)); if (x < 1) return 'الآن'; if (x < 60) return `منذ ${x} د`; const h = Math.floor(x / 60), m = x % 60; return `منذ ${h} س${m ? ` و${m} د` : ''}`; };
  const spent = x => { x = Math.round((x || 0) / 60); if (x < 1) return 'أقل من دقيقة'; if (x < 60) return `${x} د`; const h = Math.floor(x / 60), m = x % 60; return `${h} س${m ? ` و${m} د` : ''}`; };
  let visits = [], vMeta = { today: true, live: true, multi: false, perDay: [] }, vShow = 200;
  const V_TITLE = { today: 'زوار اليوم', yesterday: 'زوار أمس', 7: 'زوار آخر ٧ أيام', 30: 'زوار آخر ٣٠ يومًا', month: 'زوار هذا الشهر', lastmonth: 'زوار الشهر الماضي' };
  const dayLabel = d => { const [, m, dd] = d.split('-').map(Number); return `${dd}/${m}`; };
  const drawVisits = () => {
    const today = vMeta.today, live = vMeta.live, multi = vMeta.multi;
    $('#vWin').style.display = today ? '' : 'none';
    const win = today ? Number($('#vWin').value) * 3600 : 0;
    const list = win ? visits.filter(v => v.ago <= win) : visits;
    const app = list.filter(v => v.app).length, on = list.filter(v => v.online).length;
    // one day: arrivals by hour · several days: visitors per day
    let bars, axis; const cols = multi ? Math.max(1, vMeta.perDay.length) : 24;
    if (multi) { const pd = vMeta.perDay, m = Math.max(1, ...pd.map(x => x.n)), step = pd.length > 16 ? 5 : pd.length > 8 ? 2 : 1;
      bars = pd.map(x => `<div style="height:${(100 * x.n / m).toFixed(1)}%" title="${dayLabel(x.d)}: ${x.n} زائر"></div>`).join('');
      axis = pd.map((x, i) => `<span>${i % step === 0 ? dayLabel(x.d) : ''}</span>`).join('');
    } else { const hrs = Array(24).fill(0); visits.forEach(v => hrs[v.hour]++); const hm = Math.max(1, ...hrs);
      bars = hrs.map((v, h) => `<div style="height:${(100 * v / hm).toFixed(1)}%" title="الساعة ${h}: ${v} زائر"></div>`).join('');
      axis = hrs.map((_, h) => `<span>${h % 3 === 0 ? h : ''}</span>`).join(''); }
    const rows = list.slice(0, vShow);
    $('#aVisits').innerHTML = `<div class="v-sum"><span><b>${num(list.length)}</b> زائر</span><span><b>${num(app)}</b> من التطبيق</span><span><b>${num(list.length - app)}</b> من الموقع</span>${live ? `<span><i class="live-dot"></i><b>${num(on)}</b> متصل الآن</span>` : ''}</div>
      <div class="hours" style="grid-template-columns:repeat(${cols},1fr)">${bars}</div><div class="hours-ax" style="grid-template-columns:repeat(${cols},1fr)">${axis}</div>
      ${list.length ? `<div class="table-wrap section-gap"><table><thead><tr><th>${multi ? 'أول وصول' : 'وصل الساعة'}</th><th>الزائر</th><th>المكان</th><th>الجهاز</th><th>الوقت في الموقع</th><th>${multi ? 'الزيارات (الأيام)' : 'الزيارات'}</th><th>استمع إلى</th><th>آخر ظهور</th></tr></thead><tbody>${rows.map(v => `<tr><td class="num"><b>${esc(v.at)}</b>${today ? `<br><small class="muted">${since(v.ago + v.last - v.first)}</small>` : ''}</td><td class="num small">${esc(v.ip || v.id)}</td><td>${esc([v.city, v.country].filter(Boolean).join('، ') || v.timezone || '—')}</td><td class="small">${esc(DEV[v.device] || v.device)}<br><span class="muted">${esc(v.os)} / ${esc(v.browser)}</span></td><td class="num">${spent(v.secs)}<br><small class="muted">${num(Math.max(1, v.pages || 0))} صفحة${v.pageLabel ? ` · آخرها ${esc(v.pageLabel)}` : ''}</small></td><td class="num">${num(v.visits || 1)}${multi && v.days > 1 ? `<br><small class="muted">في ${num(v.days)} أيام</small>` : ''}</td><td class="small">${(v.heard || []).length ? v.heard.map(esc).join('<br>') : '<span class="muted">—</span>'}</td><td class="small">${v.online && live ? '<span class="status-dot playing"></span>متصل الآن' : `${esc(v.lastAt)}${live ? `<br><small class="muted">${since(v.ago)}</small>` : ''}`}</td></tr>`).join('')}</tbody></table></div>
      ${list.length > vShow ? `<div class="section-gap" style="text-align:center"><button class="btn sm" id="vMore">عرض المزيد (${num(list.length - vShow)} زائر آخر)</button></div>` : ''}` : `<p class="muted small section-gap">${win ? 'لا يوجد زوار في هذه الفترة.' : today ? 'لا يوجد زوار بعد.' : 'لا يوجد زوار في هذه الفترة.'}</p>`}`;
    const more = $('#vMore'); if (more) more.onclick = () => { vShow += 200; drawVisits(); };
  };
  const vRange = () => $('#vDay').value === 'date' ? ($('#vDate').value || 'today') : $('#vDay').value;
  const loadVisits = async () => {
    const r = vRange();
    $('#vTitle').textContent = V_TITLE[r] || (/^\d{4}-\d{2}-\d{2}$/.test(r) ? `زوار يوم ${dayLabel(r)}` : 'زوار اليوم');
    try { const j = await api('visits', { query: { range: r } }); if (r !== vRange()) return;
      visits = j.visits || []; vMeta = { today: !!j.today, live: !!j.live, multi: !!j.multi, perDay: j.perDay || [] };
      // the site's own date (its time zone), not this computer's
      if (j.now) { $('#vDate').max = j.now; if (j.min) $('#vDate').min = j.min; }
      if ($('#vDay').value === 'date') { $('#vDate').value = j.from; $('#vTitle').textContent = j.today ? 'زوار اليوم' : `زوار يوم ${dayLabel(j.from)}`; }
      drawVisits();
    } catch { $('#aVisits').innerHTML = '<p class="muted small">تعذّر تحميل الزوار.</p>'; } };
  { const d = new Date(), iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    $('#vDate').max = iso(d); const m = new Date(d); m.setDate(d.getDate() - 61); $('#vDate').min = iso(m); }
  $('#vDay').onchange = () => { vShow = 200; const pick = $('#vDay').value === 'date'; $('#vDate').style.display = pick ? '' : 'none'; if (pick) { if (!$('#vDate').value) $('#vDate').value = $('#vDate').max; try { $('#vDate').showPicker(); } catch {} } loadVisits(); };
  $('#vDate').onchange = () => { vShow = 200; loadVisits(); };
  $('#vWin').onchange = drawVisits;
  loadVisits();
  let tick = 0;
  D.timer = setInterval(async () => { if (document.hidden || D.route !== 'analytics') return; try { const j = await api('active'); drawActive(j.active); } catch {} if (++tick % 3 === 0 && vMeta.live) loadVisits(); }, 10000);
  $('#aCsv').onclick = () => {
    const rows = [['التاريخ', 'المشاهدات', 'الزوار', 'الاستماع'], ...s.series.map(x => [x.d, x.views, x.visitors, x.plays]), [], ['التلاوة', 'القارئ', 'مرات الاستماع'], ...s.topTracks.filter(x => byId[x.key]).map(x => [byId[x.key].title, reciterName(byId[x.key].reciterId), x.count])];
    download(`analytics-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  };
  $('#aClear').onclick = async () => { if (await confirmBox('تصفير كل الإحصائيات نهائيًا؟ لا يمكن التراجع.', { ok: 'تصفير', danger: true })) { try { await api('clear_stats', { form: { what: 'all' } }); toast('صُفّرت الإحصائيات'); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } } };
  $('#clrSearch').onclick = async () => { try { await api('clear_stats', { form: { what: 'searches' } }); toast('مُسح سجل البحث'); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } };
};

/* ================================================================== health */
PAGES.health = el => {
  el.innerHTML = `<div class="card"><div class="card-head"><h2>فحص ملفات الموقع</h2><span class="hint">يتحقق من وجود ملفات الصوت والصور على السيرفر.</span><div class="tools"><button class="btn primary" id="hRun">${icon('pulse')}تشغيل الفحص</button></div></div><div id="hRes"><p class="muted small">اضغط «تشغيل الفحص».</p></div></div>`;
  $('#hRun').onclick = () => busy($('#hRun'), async () => {
    try {
      const j = await api('health');
      const miss = j.items.filter(x => x.status === 'missing'), ok = j.items.filter(x => x.status === 'ok').length, rem = j.items.filter(x => x.status === 'remote').length;
      $('#hRes').innerHTML = `<div class="grid g4" style="margin-bottom:14px"><div class="kpi"><span>سليمة</span><b style="color:var(--ok)">${ok}</b></div><div class="kpi"><span>مفقودة</span><b style="color:${miss.length ? 'var(--bad)' : 'inherit'}">${miss.length}</b></div><div class="kpi"><span>روابط خارجية</span><b>${rem}</b></div></div>` +
        (miss.length ? `<div class="table-wrap"><table><thead><tr><th>النوع</th><th>العنصر</th><th>المسار</th><th></th></tr></thead><tbody>${miss.map(x => `<tr><td><span class="badge bad">${esc(x.type)}</span></td><td>${esc(x.label)}</td><td class="small" dir="auto">${esc(x.url)}</td><td>${x.id && x.id.startsWith('track') && can('recitations') ? `<button class="btn sm" data-fix="${esc(x.id)}">تعديل</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="notice ok">كل الملفات موجودة.</div>');
      $$('[data-fix]').forEach(b => b.onclick = () => B.trackForm((D.content.recitations || []).find(t => t.id === b.dataset.fix)));
    } catch (e) { toast(errMsg(e), 'bad'); }
  });
};

/* ================================================================== staff */
PAGES.staff = async el => {
  topActions(`<button class="btn primary" id="addS">${icon('plus')}<span>عضو جديد</span></button>`);
  $('#addS').onclick = () => staffForm();
  const [list, sec] = await Promise.all([api('staff_list'), api('security')]);
  el.innerHTML = `<div class="card"><div class="card-head"><h2>أعضاء الطاقم</h2><span class="hint">كل عضو يدخل باسم مستخدم وكلمة مرور خاصة به، ويرى فقط الأقسام المسموحة له.</span></div>
    <div class="table-wrap"><table><thead><tr><th>العضو</th><th>الدور</th><th>الصلاحيات</th><th>آخر دخول</th><th>الحالة</th><th></th></tr></thead><tbody>
    ${list.users.map(u => `<tr data-id="${esc(u.id)}"><td class="t-title"><b>${esc(u.name)}</b><small dir="ltr">@${esc(u.username)}</small></td><td><span class="badge ${u.role === 'owner' ? 'gold' : 'info'}">${esc(D.roles[u.role] || u.role)}</span></td>
      <td style="max-width:360px">${u.role === 'owner' || u.role === 'admin' ? '<span class="muted small">كل الصلاحيات</span>' : u.perms.map(p => `<span class="perm-tag">${esc(D.permLabels[p] || p)}</span>`).join('')}</td>
      <td class="small muted">${u.lastLoginAt ? ago(u.lastLoginAt) : 'لم يدخل بعد'}</td><td>${u.active ? '<span class="badge ok">مفعّل</span>' : '<span class="badge">موقوف</span>'}</td>
      <td><div class="actions">${D.user.role === 'owner' && !D.viewAs && u.role !== 'owner' && u.id !== D.user.id && u.active ? `<button class="icon-btn" data-a="viewas" title="الدخول بحسابه لترى ما يراه" aria-label="الدخول بحساب ${esc(u.name)}">${icon('eye')}</button>` : ''}${u.role !== 'owner' || D.user.role === 'owner' ? `<button class="icon-btn" data-a="edit">${icon('edit')}</button>` : ''}${u.role !== 'owner' && u.id !== D.user.id ? `<button class="icon-btn danger" data-a="del">${icon('trash')}</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card section-gap"><div class="card-head"><h2>الأدوار</h2><span class="hint">اعمل دورًا باسمك واختر صلاحياته، ثم أعطه لأي عضو. تعديل صلاحيات الدور يُطبَّق على كل من يحمله.</span><div class="tools"><button class="btn sm primary" id="addRole">${icon('plus')}دور جديد</button></div></div>
    <div class="table-wrap"><table><thead><tr><th>الدور</th><th>الصلاحيات</th><th>الأعضاء</th><th></th></tr></thead><tbody id="rolesBody">
    ${Object.entries(D.roles).filter(([k]) => k !== 'custom').map(([k, l]) => { const cr = (D.customRoles || []).includes(k), n = list.users.filter(u => u.role === k).length;
      return `<tr data-role="${esc(k)}"><td class="t-title"><b>${esc(l)}</b><small>${cr ? 'دور أنشأته' : 'دور أساسي'}</small></td><td style="max-width:460px">${k === 'owner' || k === 'admin' ? '<span class="muted small">كل الصلاحيات</span>' : (D.rolePerms[k] || []).map(p => `<span class="perm-tag">${esc(D.permLabels[p] || p)}</span>`).join('') || '<span class="muted small">بدون صلاحيات</span>'}</td><td>${n}</td>
        <td><div class="actions">${cr ? `<button class="icon-btn" data-r="edit" title="تعديل">${icon('edit')}</button><button class="icon-btn danger" data-r="del" title="حذف">${icon('trash')}</button>` : ''}</div></td></tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="card section-gap"><div class="card-head"><h2>سجل الدخول</h2><div class="tools"><button class="btn sm" data-unlock="*" title="يفتح الدخول لأي حد اتقفل بعد محاولات خاطئة — في لوحة التحكم والتطبيق والمجتمع">فتح الدخول للجميع</button><button class="btn sm danger" id="outAll">تسجيل خروج كل الأجهزة</button></div></div>
    ${(sec.locked || []).length ? `<div class="notice" style="margin-bottom:14px"><div><b>دخول مقفول مؤقتًا</b> — بعد 5 محاولات خاطئة يُقفل الدخول من نفس العنوان 15 دقيقة.${sec.locked.map(x => `<div class="inline" style="gap:10px;margin-top:8px"><span class="num" dir="ltr">${esc(x.ip)}</span><span class="muted small">يُفتح بعد ${Math.ceil(x.wait / 60)} د</span><button class="btn sm primary" data-unlock="${esc(x.ip)}">فك القفل الآن</button></div>`).join('')}</div></div>` : ''}
    <div class="table-wrap"><table><thead><tr><th>الوقت</th><th>المستخدم</th><th>من</th><th>النتيجة</th><th>IP</th><th>الجهاز</th></tr></thead><tbody>${(sec.log || []).map(l => `<tr><td class="small">${fmtDate(l.at, true)}</td><td dir="ltr">${esc(l.user || '')}</td><td>${l.via === 'app' ? '<span class="badge gold">التطبيق</span>' : l.via === 'site' ? '<span class="badge info">المجتمع في الموقع</span>' : '<span class="badge">لوحة التحكم</span>'}</td><td>${l.ok ? '<span class="badge ok">نجح</span>' : '<span class="badge bad">فشل</span>'}</td><td class="num small">${esc(l.ip)}</td><td class="small muted" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.ua)}</td></tr>`).join('')}</tbody></table></div></div>`;
  $$('[data-unlock]').forEach(b => b.onclick = async () => { try { await api('login_unlock', { form: { ip: b.dataset.unlock } }); toast('فُتح الدخول — يقدر يسجّل دخول دلوقتي'); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } });
  $('#addRole').onclick = () => roleForm(null);
  $('#rolesBody').onclick = async e => {
    const b = e.target.closest('[data-r]'), tr = e.target.closest('tr'); if (!b || !tr) return;
    const id = tr.dataset.role;
    if (b.dataset.r === 'edit') roleForm(id);
    else if (await confirmBox(`حذف دور «${esc(D.roles[id])}»؟ من يحمله يحتفظ بصلاحياته الحالية كصلاحيات مخصصة.`, { ok: 'حذف', danger: true })) { try { await api('roles_delete', { form: { id } }); await refreshRoles(); toast('حُذف الدور'); B.route(); } catch (er) { toast(errMsg(er), 'bad'); } }
  };
  el.querySelector('tbody').onclick = async e => {
    const tr = e.target.closest('tr'), a = e.target.closest('[data-a]')?.dataset.a; if (!tr || !a) return;
    const u = list.users.find(x => x.id === tr.dataset.id);
    if (a === 'viewas') {
      if (!await confirmBox(`ستدخل لوحة التحكم بحساب «${esc(u.name)}» وترى ما يراه بصلاحياته — للمشاهدة فقط (لا يُحفظ أي تعديل)، ولا يظهر له أو لأي أحد أنك دخلت. ترجع لحسابك من الشريط أعلى الصفحة.`, { ok: 'الدخول بحسابه' })) return;
      try { await api('staff_view_as', { form: { id: u.id } }); location.hash = '#/overview'; location.reload(); } catch (er) { toast(errMsg(er), 'bad'); }
      return;
    }
    if (a === 'edit') staffForm(u);
    else if (await confirmBox(`حذف حساب «${esc(u.name)}»؟ لن يتمكن من الدخول.`, { ok: 'حذف', danger: true })) { try { await api('staff_delete', { form: { id: u.id } }); toast('حُذف الحساب'); B.route(); } catch (er) { toast(errMsg(er), 'bad'); } }
  };
  $('#outAll').onclick = async () => { if (await confirmBox('سيتم تسجيل خروج كل الأعضاء من كل الأجهزة (بما فيهم أنت).', { ok: 'تسجيل الخروج', danger: true })) { try { await api('logout_all', { form: { scope: 'all' } }); } catch {} location.reload(); } };
};
async function refreshRoles() { const st = await api('auth_status'); D.roles = st.roles || D.roles; D.rolePerms = st.rolePerms || D.rolePerms; D.customRoles = st.customRoles || []; }
function roleForm(id) {
  const isNew = !id, perms = isNew ? [] : (D.rolePerms[id] || []);
  openModal({
    title: isNew ? 'دور جديد' : `تعديل دور «${D.roles[id]}»`,
    body: `<form class="form" onsubmit="return false"><div class="field full"><label>اسم الدور <span class="req">*</span></label><input type="text" id="rlN" maxlength="40" value="${esc(isNew ? '' : D.roles[id])}" placeholder="مثال: مشرف المجتمع، مسؤول الدروس…"></div>
      <div class="field full"><label>الصلاحيات</label><div class="checks" id="rlP">${Object.entries(D.permLabels).map(([k, l]) => `<label><input type="checkbox" value="${k}" ${perms.includes(k) ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div></div></form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="rlSave">${isNew ? 'إنشاء الدور' : 'حفظ'}</button>`,
  });
  $('#rlSave').onclick = () => busy($('#rlSave'), async () => {
    const label = $('#rlN').value.trim(); if (!label) { toast('اكتب اسم الدور', 'bad'); return; }
    try { await api('roles_save', { form: { id: id || '', label, perms: JSON.stringify($$('#rlP input:checked').map(i => i.value)) } }); await refreshRoles(); closeModal(); toast(isNew ? `أُنشئ دور «${label}» — تقدر تعطيه لأي عضو الآن` : 'حُفظ الدور'); B.route(); }
    catch (er) { toast(errMsg(er), 'bad'); }
  });
}
function staffForm(u = null) {
  const isNew = !u, self = u && u.id === D.user.id;
  u = u ? clone(u) : { username: '', name: '', role: 'editor', perms: D.rolePerms.editor || [], active: true };
  const roleOpts = Object.entries(D.roles).filter(([k]) => k !== 'owner' || u.role === 'owner');
  openModal({
    title: isNew ? 'إضافة عضو للطاقم' : `تعديل: ${u.name}`,
    body: `<form class="form" autocomplete="off"><div class="field"><label>الاسم الظاهر <span class="req">*</span></label><input type="text" id="un" value="${esc(u.name)}"></div>
      <div class="field"><label>اسم المستخدم <span class="req">*</span></label><input type="text" id="uu" value="${esc(u.username)}" dir="ltr" autocomplete="off"></div>
      <div class="field full"><label>البريد الإلكتروني</label><input type="email" id="ue" value="${esc(u.email || '')}" dir="ltr" autocomplete="off" placeholder="name@example.com"><span class="help">يصله رمز التحقق عند «نسيت كلمة المرور».</span></div>
      <div class="field full"><label>${isNew ? 'كلمة المرور <span class="req">*</span>' : 'كلمة مرور جديدة (اتركها فارغة للإبقاء)'}</label><div class="inline"><input type="text" id="up" dir="ltr" autocomplete="new-password" placeholder="8 أحرف على الأقل"><button type="button" class="btn" id="gen">توليد</button></div><span class="help">أرسلها للعضو بطريقة آمنة؛ يمكنه تغييرها من «حسابي».</span></div>
      ${self || u.role === 'owner' ? '' : `<div class="field"><label>الدور</label><select id="ur">${roleOpts.map(([k, l]) => `<option value="${k}"${u.role === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="ua" ${u.active !== false ? 'checked' : ''}><i></i>الحساب مفعّل</label></div>
      <div class="field full"><label>الصلاحيات</label><div class="checks" id="upm">${Object.entries(D.permLabels).map(([k, l]) => `<label><input type="checkbox" value="${k}" ${u.perms.includes(k) ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div><span class="help">«رافع تلاوات» بدون صلاحية النشر: تلاواته تنتظر موافقتك قبل الظهور.</span></div>`}
    </form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="uSave">${isNew ? 'إضافة العضو' : 'حفظ'}</button>`,
  });
  $('#gen').onclick = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = crypto.getRandomValues(new Uint32Array(12)); $('#up').value = [...a].map(x => c[x % c.length]).join(''); };
  const ur = $('#ur'), pm = $('#upm');
  if (ur) {
    const lock = () => { const all = ur.value === 'admin', cr = (D.customRoles || []).includes(ur.value), rp = D.rolePerms[ur.value] || []; $$('input', pm).forEach(i => { if (all) i.checked = true; if (cr) i.checked = rp.includes(i.value); i.disabled = all || cr; }); };
    ur.onchange = () => { const p = D.rolePerms[ur.value] || []; if (ur.value !== 'custom') $$('input', pm).forEach(i => { i.checked = p.includes(i.value); }); lock(); };
    pm.onchange = () => { if (ur.value !== 'custom' && ur.value !== 'admin') ur.value = 'custom'; };
    lock();
  }
  $('#uSave').onclick = () => busy($('#uSave'), async () => {
    const body = { id: isNew ? '' : u.id, name: $('#un').value.trim(), username: $('#uu').value.trim(), password: $('#up').value, email: $('#ue').value.trim() };
    if (ur) { body.role = ur.value; body.perms = $$('input:checked', pm).map(i => i.value); body.active = $('#ua').checked; }
    if (!body.name || !body.username) { toast('أكمل الاسم واسم المستخدم', 'bad'); return; }
    try { await api('staff_save', { json: body }); toast(isNew ? 'أُضيف العضو' : 'حُفظ'); closeModal(); B.route(); } catch (e) { toast(errMsg(e), 'bad', 5000); }
  });
}

/* ================================================================== backups */
PAGES.backups = async el => {
  const s = await api('backup_status');
  el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>النسخ على السيرفر</h2><div class="tools"><label class="switch" style="padding:0"><input type="checkbox" id="bMedia"><i></i><span class="small">مع ملفات الوسائط</span></label><button class="btn primary" id="bNow">${icon('archive')}نسخة الآن</button></div></div>
      ${s.items.length ? `<div class="table-wrap"><table><thead><tr><th>النسخة</th><th>الحجم</th><th>التاريخ</th><th></th></tr></thead><tbody>${s.items.map(x => `<tr data-n="${esc(x.name)}"><td class="small" dir="ltr" style="text-align:right">${esc(x.name)}</td><td class="num small">${size(x.size)}</td><td class="small">${fmtDate(x.at, true)}</td><td><div class="actions"><button class="icon-btn" data-a="dl" title="تنزيل">${icon('download')}</button><button class="icon-btn" data-a="restore" title="استعادة">${icon('refresh')}</button><button class="icon-btn danger" data-a="del" title="حذف">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">لا توجد نسخ بعد.</p>'}</div>
    <div class="grid" style="align-content:start"><div class="card"><div class="card-head"><h2>النسخ التلقائي</h2></div><div class="form">
      <div class="field"><label>كل (ساعة)</label><input type="number" id="bInt" min="1" max="168" value="${s.intervalHours}"></div><div class="field"><label>الاحتفاظ (يوم)</label><input type="number" id="bRet" min="1" max="365" value="${s.retentionDays}"></div>
      <div class="field full"><label class="switch"><input type="checkbox" id="bIncl" ${s.includeMedia ? 'checked' : ''}><i></i>تضمين الصور والصوتيات المرفوعة<small>قد يكبر حجم النسخ كثيرًا.</small></label></div>
      <div class="field full"><span class="lbl">آخر نسخة تلقائية</span><span class="muted">${s.lastAuto ? fmtDate(s.lastAuto, true) : 'لم تتم بعد'}</span></div>
      <div class="field full"><span class="lbl">رابط Cron (اختياري)</span><div class="code">${esc(s.cronUrl)}</div><span class="help">ضعه في Cron Jobs على Hostinger مرة يوميًا لضمان النسخ حتى بدون زيارات. <button class="btn sm" id="bCopy" type="button">نسخ</button></span></div></div>
      <div class="form-actions"><button class="btn" id="bSave">حفظ</button></div></div>
    <div class="card"><div class="card-head"><h2>تصدير واستيراد</h2></div><div class="quick"><button id="bExport">${icon('download')}تنزيل بيانات الموقع JSON</button><label style="position:relative;display:flex;align-items:center;gap:10px;padding:14px;border-radius:12px;background:var(--panel-2);font-weight:600;cursor:pointer">${icon('upload')}استعادة من ملف<input type="file" id="bImport" accept="application/json,.json" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div><p class="help small muted" style="margin-top:8px">قبل أي استعادة تُنشأ نسخة تلقائية من الوضع الحالي.</p></div></div></div>`;
  $('#bCopy').onclick = () => copyText(s.cronUrl);
  $('#bNow').onclick = () => busy($('#bNow'), async () => { try { const j = await api('backup_now', { form: { includeMedia: $('#bMedia').checked ? '1' : '0' } }); toast('أُنشئت ' + j.name); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } });
  $('#bSave').onclick = () => busy($('#bSave'), async () => { try { await api('backup_settings', { form: { intervalHours: $('#bInt').value, retentionDays: $('#bRet').value, includeMedia: $('#bIncl').checked ? '1' : '0' } }); toast('حُفظت الإعدادات'); } catch (e) { toast(errMsg(e), 'bad'); } });
  $('#bExport').onclick = () => download(`site-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(D.content, null, 1));
  $('#bImport').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch { toast('الملف ليس JSON صالحًا', 'bad'); return; }
    if (!(await confirmBox('استبدال كل محتوى الموقع بمحتوى هذا الملف؟', { ok: 'استعادة', danger: true }))) return;
    try { await api('restore_upload', { json: data }); await B.loadAll(); toast('تمت الاستعادة'); B.route(); } catch (er) { toast(errMsg(er), 'bad'); }
  };
  el.querySelector('tbody')?.addEventListener('click', async e => {
    const tr = e.target.closest('tr'), a = e.target.closest('[data-a]')?.dataset.a; if (!tr || !a) return;
    const n = tr.dataset.n;
    if (a === 'dl') { const u = new URL(window.BZD.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'backup_download'); u.searchParams.set('name', n); u.searchParams.set('csrf', D.csrf); location.href = u; }
    else if (a === 'restore') { if (await confirmBox(`استعادة الموقع إلى النسخة ${esc(n)}؟`, { ok: 'استعادة', danger: true })) { try { await api('backup_restore', { form: { name: n } }); await B.loadAll(); toast('تمت الاستعادة'); B.route(); } catch (er) { toast(errMsg(er), 'bad'); } } }
    else if (await confirmBox('حذف هذه النسخة؟', { ok: 'حذف', danger: true })) { try { await api('backup_delete', { form: { name: n } }); B.route(); } catch (er) { toast(errMsg(er), 'bad'); } }
  });
};

/* ================================================================== trash */
PAGES.trash = el => {
  const secs = [['recitations', 'التلاوات', x => x.title], ['reciters', 'القرّاء', x => x.name], ['fiqh', 'الدروس', x => x.title], ['notices', 'التنبيهات', x => x.title], ['events', 'الخط الزمني', x => x.title]].filter(s => can(s[0] === 'events' ? 'notices' : s[0]));
  const sec = secs.find(s => s[0] === D.arg) || secs[0];
  if (!sec) { el.innerHTML = '<div class="card empty">لا توجد صلاحيات.</div>'; return; }
  const items = (D.content[sec[0]] || []).filter(x => x.deletedAt).sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  el.innerHTML = `<div class="subtabs">${secs.map(([k, l]) => `<button data-t="${k}" class="${k === sec[0] ? 'on' : ''}">${l} (${(D.content[k] || []).filter(x => x.deletedAt).length})</button>`).join('')}</div>
    <div class="card">${items.length ? `<div class="card-head"><span class="hint">العناصر المحذوفة لا تظهر في الموقع حتى تستعيدها.</span><div class="tools"><button class="btn sm danger" id="empty">إفراغ المحذوفات</button></div></div><div class="rows">${items.map(x => `<div class="row" data-id="${esc(x.id)}"><div class="grow"><b>${esc(sec[2](x))}</b><small>حُذف ${ago(x.deletedAt)}${x.updatedBy ? ' — بواسطة ' + esc(x.updatedBy) : ''}</small></div><button class="btn sm" data-a="restore">استعادة</button><button class="icon-btn danger" data-a="purge" title="حذف نهائي">${icon('trash')}</button></div>`).join('')}</div>` : '<div class="empty">المحذوفات فارغة.</div>'}</div>`;
  $('.subtabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/trash/${b.dataset.t}`; };
  $('#empty') && ($('#empty').onclick = async () => { if (await confirmBox(`حذف ${items.length} عنصر نهائيًا؟`, { ok: 'حذف نهائي', danger: true }) && await save(sec[0], arr => arr.filter(x => !x.deletedAt), 'إفراغ المحذوفات', 'أُفرغت')) B.route(); });
  el.querySelector('.rows')?.addEventListener('click', async e => {
    const r = e.target.closest('[data-id]'), a = e.target.closest('[data-a]')?.dataset.a; if (!r || !a) return;
    if (a === 'restore') { if (await save(sec[0], arr => { const x = arr.find(y => y.id === r.dataset.id); if (x) x.deletedAt = ''; }, 'استعادة عنصر', 'تمت الاستعادة')) B.route(); }
    else if (await confirmBox('حذف نهائي؟', { ok: 'حذف', danger: true }) && await save(sec[0], arr => arr.filter(x => x.id !== r.dataset.id), 'حذف نهائي', 'حُذف نهائيًا')) B.route();
  });
};

/* ================================================================== account */
PAGES.account = el => {
  el.innerHTML = `<div class="grid g2"><div class="card"><div class="card-head"><h2>بياناتي</h2></div><div class="form"><div class="field"><label>الاسم الظاهر</label><input type="text" id="mn" value="${esc(D.user.name)}"></div><div class="field"><label>بريدي الإلكتروني</label><input type="email" id="myEm" dir="ltr" value="${esc(D.user.email || '')}" placeholder="name@example.com"><span class="help">يصله رمز التحقق لو نسيت كلمة المرور.</span></div><div class="field"><label>اسم المستخدم</label><input type="text" value="${esc(D.user.username)}" disabled dir="ltr"></div>
      <div class="field full"><span class="lbl">صلاحياتي</span><div>${D.user.perms.map(p => `<span class="perm-tag">${esc(D.permLabels[p] || p)}</span>`).join('')}</div></div></div><div class="form-actions"><button class="btn primary" id="mSave">حفظ</button></div></div>
    <div class="card"><div class="card-head"><h2>تغيير كلمة المرور</h2></div><form class="form" id="pwf"><div class="field full"><label>كلمة المرور الحالية</label><input type="password" id="po" autocomplete="current-password"></div><div class="field"><label>الجديدة</label><input type="password" id="pn" autocomplete="new-password" minlength="8"></div><div class="field"><label>تأكيد الجديدة</label><input type="password" id="pn2" autocomplete="new-password"></div></form>
      <div class="form-actions"><button class="btn" id="outMine">خروج من كل أجهزتي</button><button class="btn primary" id="pSave">تغيير كلمة المرور</button></div></div></div>`;
  $('#mSave').onclick = () => busy($('#mSave'), async () => { try {
    const em = $("#myEm").value.trim(); if (em !== (D.user.email || '')) { const r = await api('my_email', { form: { email: em } }); D.user.email = r.email; }
    const j = await api('me', { form: { name: $('#mn').value.trim() } }); D.user = j.user; toast('حُفظ'); B.route(); } catch (e) { toast(errMsg(e), 'bad'); } });
  $('#pSave').onclick = () => busy($('#pSave'), async () => {
    if ($('#pn').value !== $('#pn2').value) { toast('كلمتا المرور غير متطابقتين', 'bad'); return; }
    try { const j = await api('change_password', { form: { old: $('#po').value, new: $('#pn').value } }); D.csrf = j.csrf; toast('تم تغيير كلمة المرور'); $('#pwf').reset(); } catch (e) { toast(errMsg(e), 'bad'); }
  });
  $('#outMine').onclick = async () => { if (await confirmBox('تسجيل الخروج من كل الأجهزة المسجّل عليها حسابك؟', { ok: 'خروج' })) { try { await api('logout_all', { form: {} }); } catch {} location.reload(); } };
};
})();
