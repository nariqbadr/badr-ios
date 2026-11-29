/* Dashboard: the Android app («بدر التلاوات») — its own statistics and everything the app obeys. */
(() => {
'use strict';
const B = window.BZDash;
const { D, PAGES, api, save, toast, busy, esc, icon, $, $$, num, fmtDate, ago, getPath, topActions, errMsg, tracks, reciterName, SURAHS } = B;
const F = () => B.form;

/* ================================================================== statistics */
PAGES.appstats = async el => {
  let days = Number(D.ui.appDays || 30);
  topActions(`<select id="apDays" style="width:auto"><option value="7">7 أيام</option><option value="30">30 يومًا</option><option value="90">90 يومًا</option></select><button class="btn" id="apCsv">${icon('download')}<span>تصدير CSV</span></button>`);
  $('#apDays').value = String(days);
  $('#apDays').onchange = e => { D.ui.appDays = e.target.value; B.route(); };
  let s;
  try { s = await api('app_stats', { query: { days } }); } catch (e) { el.innerHTML = `<div class="notice bad">${esc(errMsg(e))}</div>`; return; }
  const byId = Object.fromEntries((D.content.recitations || []).map(t => [t.id, t]));
  const sum = k => s.series.reduce((a, x) => a + (x[k] || 0), 0);
  const bars = (arr, label = x => x.key) => { const m = Math.max(1, ...arr.map(x => x.count)); return arr.length ? arr.map(x => `<div class="bar-row"><span title="${esc(label(x))}">${esc(label(x))}</span><div class="bar"><i style="width:${(100 * x.count / m).toFixed(1)}%"></i></div><b>${num(x.count)}</b></div>`).join('') : '<p class="muted small">لا توجد بيانات بعد — تظهر هنا بعد أن يستخدم الناس التطبيق.</p>'; };
  const appPlays = sum('plays'), sitePlays = sum('sitePlays');
  const appUsers = s.month, siteVis = sum('siteVisitors');
  const split = (a, b, la, lb) => { const t = Math.max(1, a + b), pa = Math.round(100 * a / t); return `<div class="ap-split"><div class="ap-split-bar"><i style="width:${pa}%"></i></div><div class="ap-split-leg"><span><i class="dot app"></i>${la}: <b>${num(a)}</b> (${pa}%)</span><span><i class="dot site"></i>${lb}: <b>${num(b)}</b> (${100 - pa}%)</span></div></div>`; };
  const series = s.series.map(x => ({ d: x.d, views: x.opens, visitors: x.users, plays: x.plays }));
  const latest = (D.content.site.app || {}).update || {};
  el.innerHTML = `<div class="grid g4">
      <div class="card kpi accent"><span>${icon('phone')}أجهزة نزّلت التطبيق</span><b>${num(s.installs)}</b><small>منذ أول نسخة تُرسل الإحصائيات</small></div>
      <div class="card kpi"><span><i class="live-dot"></i>داخل التطبيق الآن</span><b id="apNow">${num(s.active.length)}</b><small>${num(s.active.filter(x => x.audioState === 'playing').length)} يستمعون الآن</small></div>
      <div class="card kpi"><span>استخدموه اليوم</span><b>${num(s.today)}</b><small>هذا الأسبوع ${num(s.week)} · هذا الشهر ${num(s.month)}</small></div>
      <div class="card kpi"><span>استماع من التطبيق (${days} يوم)</span><b>${num(appPlays)}</b><small>الإجمالي منذ البداية ${num(s.totalPlays)}</small></div></div>
    <div class="card section-gap" id="apTesters"><p class="muted small">جارٍ تحميل طلبات الاختبار…</p></div>
    <div class="card section-gap"><div class="card-head"><h2>استخدام التطبيق يوميًا</h2><div class="legend"><span><i style="background:var(--gold)"></i>مرات الفتح</span><span><i style="background:var(--info)"></i>مستخدمون</span><span><i style="background:var(--ok)"></i>استماع</span></div></div>${B.chart(series)}
      <p class="small muted" style="margin-top:8px">أجهزة جديدة نزّلت التطبيق خلال ${days} يوم: <b>${num(sum('new'))}</b></p></div>
    <div class="grid g2 section-gap">
      <div class="card"><div class="card-head"><h2>التطبيق مقابل الموقع</h2><span class="hint">آخر ${days} يوم</span></div>
        <h3 class="ap-h">الاستماع للتلاوات</h3>${split(appPlays, sitePlays, 'من التطبيق', 'من الموقع')}
        <h3 class="ap-h">الأشخاص</h3>${split(appUsers, siteVis, 'مستخدمو التطبيق', 'زوار الموقع')}
        <p class="small muted">زوار الموقع = مجموع الزوار اليومي بدون مستخدمي التطبيق.</p></div>
      <div class="card"><div class="card-head"><h2>إصدارات التطبيق عند الناس</h2>${latest.latestVersion ? `<span class="hint">أحدث إصدار: ${esc(latest.latestVersion)}</span>` : ''}</div>${bars(s.versions, x => x.key === '؟' ? 'قديم (قبل 2.5)' : 'إصدار ' + x.key)}
        <p class="small muted" style="margin-top:8px">لو فيه ناس على إصدار قديم، اطلب منهم التحديث من «التحكم في التطبيق ← التحديثات».</p></div>
      <div class="card"><div class="card-head"><h2>الأكثر استماعًا في التطبيق</h2></div>${bars(s.topTracks.filter(x => byId[x.key]), x => byId[x.key].title)}</div>
      <div class="card"><div class="card-head"><h2>الأقسام الأكثر فتحًا</h2></div>${bars(s.pages)}</div>
      <div class="card"><div class="card-head"><h2>أنواع الأجهزة (أندرويد وآيفون)</h2></div>${bars(s.models)}<div class="card-head section-gap"><h2>إصدار أندرويد</h2></div>${bars(s.android, x => 'Android ' + x.key)}${(s.ios || []).length ? `<div class="card-head section-gap"><h2>إصدار iOS</h2></div>${bars(s.ios, x => 'iOS ' + x.key)}` : ''}</div>
      <div class="card"><div class="card-head"><h2>أندرويد مقابل آيفون</h2><span class="hint">كل من فتح التطبيق</span></div>${bars(s.platforms || [])}</div>
      <div class="card"><div class="card-head"><h2>الدول</h2></div>${bars(s.countries)}</div></div>
    <div class="card section-gap"><div class="card-head"><h2>داخل التطبيق الآن</h2><span class="hint">يتحدث تلقائيًا كل 15 ثانية</span></div><div id="apActive"></div></div>`;
  const DEV = { mobile: 'جوال', tablet: 'تابلت', desktop: 'كمبيوتر' };
  const drawActive = list => {
    $('#apNow').textContent = num(list.length);
    $('#apActive').innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>المستخدم</th><th>المكان</th><th>الإصدار</th><th>يتصفح</th><th>يستمع إلى</th><th>آخر نشاط</th></tr></thead><tbody>${list.map(v => `<tr><td class="num small">${esc(v.ip || v.id)}</td><td>${esc([v.city, v.country].filter(Boolean).join('، ') || v.timezone || '—')}</td><td class="small">${esc(v.app)}</td><td>${esc(v.pageLabel || '—')}</td><td>${v.listening ? `${v.audioState === 'playing' ? '<span class="badge ok">يستمع</span> ' : ''}${esc(v.listening)}<br><span class="muted small">${esc(v.listeningReciter || '')}</span>` : '—'}</td><td class="small muted">${esc(ago(v.ago))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">لا أحد داخل التطبيق الآن.</p>';
  };
  drawActive(s.active);
  // «طلبات الانضمام لاختبار التطبيق»: e-mails left on the site, to add in Play Console → closed testing → testers
  const loadTesters = async () => {
    const box = $('#apTesters'); if (!box) return;
    let j; try { j = await api('testers'); } catch (e) { box.innerHTML = `<div class="notice bad">${esc(errMsg(e))}</div>`; return; }
    const list = j.testers || [], wait = list.filter(x => x.status !== 'added');
    box.innerHTML = `<div class="card-head"><h2>طلبات الانضمام لاختبار التطبيق</h2><span class="hint">${num(wait.length)} في الانتظار · ${num(list.length - wait.length)} تمت إضافتهم</span>
        <div class="tools">${wait.length ? `<button class="btn sm" id="tsCopy">${icon('copy')}نسخ إيميلات الانتظار</button><button class="btn sm primary" id="tsAll">${icon('check')}تمت إضافة الكل</button>` : ''}</div></div>
      <p class="small muted" style="margin:0 0 12px">انسخ الإيميلات ← Play Console ← الاختبار المغلق ← المختبرون ← افتح قائمة Testers والصقها واضغط Enter ثم احفظ ← ارجع هنا واضغط «تمت إضافة الكل». يظهر للشخص في الموقع «تمت إضافتك» مع رابط الاختبار.</p>
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th>البريد</th><th>الاسم</th><th>وقت الطلب</th><th>الحالة</th><th></th></tr></thead><tbody>${list.map(x => `<tr data-id="${esc(x.id)}"><td dir="ltr" style="text-align:right">${esc(x.email)}</td><td>${esc(x.name || '—')}</td><td class="small muted">${esc(ago(Math.floor(Date.now() / 1000) - x.at))}</td><td>${x.status === 'added' ? '<span class="badge ok">تمت الإضافة</span>' : '<span class="badge">في الانتظار</span>'}</td><td class="nowrap">${x.status === 'added' ? '<button class="btn sm" data-ts="pending">إرجاع للانتظار</button>' : '<button class="btn sm primary" data-ts="added">تمت الإضافة</button>'} <button class="icon-btn" data-ts="delete" title="حذف">${icon('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">لا توجد طلبات بعد — تصل هنا من صفحة «تطبيق أندرويد» في الموقع.</p>'}`;
    const mark = async (ids, status) => { try { await api('tester_mark', { method: 'POST', form: { ids: JSON.stringify(ids), status } }); toast(status === 'added' ? 'تم — سيظهر لهم رابط الاختبار' : status === 'delete' ? 'حُذف' : 'رجع للانتظار'); loadTesters(); } catch (e) { toast(errMsg(e), 'bad'); } };
    const cp = $('#tsCopy'); if (cp) cp.onclick = async () => { const t = wait.map(x => x.email).join(', '); try { await navigator.clipboard.writeText(t); toast(`نُسخ ${wait.length} بريد — الصقها في Play Console`); } catch { prompt('انسخ الإيميلات:', t); } };
    const all = $('#tsAll'); if (all) all.onclick = () => mark(wait.map(x => x.id), 'added');
    box.querySelector('tbody')?.addEventListener('click', e => { const b = e.target.closest('[data-ts]'); if (!b) return; const id = b.closest('tr').dataset.id; if (b.dataset.ts === 'delete' && !confirm('حذف هذا الطلب؟')) return; mark([id], b.dataset.ts); });
  };
  loadTesters();
  D.timer = setInterval(async () => { if (document.hidden || D.route !== 'appstats') return; try { const j = await api('active'); drawActive(j.active.filter(x => x.app)); } catch {} }, 15000);
  $('#apCsv').onclick = () => {
    const rows = [['التاريخ', 'مستخدمو التطبيق', 'مرات الفتح', 'استماع من التطبيق', 'أجهزة جديدة', 'استماع من الموقع'], ...s.series.map(x => [x.d, x.users, x.opens, x.plays, x.new, x.sitePlays]), [], ['التلاوة', 'القارئ', 'استماع من التطبيق'], ...s.topTracks.filter(x => byId[x.key]).map(x => [byId[x.key].title, reciterName(byId[x.key].reciterId), x.count])];
    B.download(`app-stats-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };
};

/* ================================================================== control */
const TAB_OPTS = [['home', 'الرئيسية'], ['recitations', 'التلاوات'], ['quran', 'المصحف'], ['adhkar', 'الأذكار'], ['community', 'المجتمع'], ['library', 'مكتبتي'], ['fiqh', 'دروس الفقه'], ['live', 'البث المباشر'], ['maker', 'صمّم آية'], ['timeline', 'الخط الزمني'], ['about', 'عن الشيخ'], ['prayer', 'مواقيت الصلاة']];
/** When an install card shows, for how long, and how often. */
const timing = (c, tap) => {
  const n = (k, label, help, ph) => `<div class="field"><label>${label}</label><input type="number" min="0" step="1" data-k="app.${c}.${k}" placeholder="${ph}"><span class="help">${help}</span></div>`;
  return `${n('delay', 'يظهر بعد (ثواني)', 'من أول ما الزائر يفتح الموقع.', '3')}
    ${n('duration', 'يختفي لوحده بعد (ثواني)', '0 = يفضل ظاهر لحد ما الزائر يقفله.', '0')}
    ${n('closeDays', 'لو قفله، يرجع يظهر بعد (أيام)', '0 = يظهر في كل زيارة.', '14')}
    ${tap ? n('tapDays', 'لو داس «تحميل»، يرجع بعد (أيام)', 'غالبًا نزّل التطبيق، فخليها مدة أطول.', '60') : ''}
    ${n('maxTimes', 'أقصى عدد مرات لكل زائر', '0 = بدون حد.', '0')}
    <div class="field"><label>يظهر في</label><select data-k="app.${c}.pages"><option value="all">كل صفحات الموقع</option><option value="home">الرئيسية بس</option></select></div>`;
};
const CTABS = [
  ['look', 'الأقسام والشكل', () => {
    const f = F();
    const tabs = (D.content.site.app || {}).tabs || [];
    return `<h3 class="ap-h">الأيقونات اللي تحت في التطبيق</h3><p class="small muted" style="margin:-4px 0 10px">اختار لحد 5 أقسام بالترتيب من اليمين. زرار «القائمة» (التلات شرط) بيظهر دايمًا في الآخر وفيه كل الأقسام.</p>
      <div class="ap-tabs">${[0, 1, 2, 3, 4].map(i => `<div class="field"><label>الأيقونة ${i + 1}</label><select data-tab="${i}"><option value="">— بدون —</option>${TAB_OPTS.map(([k, l]) => `<option value="${k}"${tabs[i] === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')}
        <div class="field"><label>الأيقونة 6 (ثابتة)</label><div class="ap-fixed">☰ القائمة</div></div></div>
      <h3 class="ap-h" style="margin-top:22px">أقسام تظهر في التطبيق</h3><p class="small muted" style="margin:-4px 0 10px">إطفاء قسم هنا يخفيه من التطبيق بس — الموقع ما يتأثر. (القسم المقفول من إعدادات الموقع يختفي من الاتنين.)</p>
      <div class="toggles">${Object.entries(f.SECTION_LABELS).filter(([k]) => k in ((D.content.site.app || {}).sections || {})).map(([k, l]) => f.sw('app.sections.' + k, l)).join('')}</div>
      <h3 class="ap-h" style="margin-top:22px">الشكل والمميزات</h3><div class="form">
        <div class="field"><label>الثيم الافتراضي لمستخدم جديد</label><select data-k="app.defaultTheme"><option value="">نفس ثيم الموقع</option>${Object.entries(f.THEMES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><span class="help">المستخدم يقدر يغيّره بعد كده من التطبيق.</span></div>
        <div class="field" style="align-content:end">${f.sw('app.intro', 'رسم الشعار عند فتح التطبيق')}</div>
        <div class="field full">${f.sw('app.newTracksNotify', 'إشعار «تلاوة جديدة» على الجوال', 'التطبيق يشيّك كل 3 ساعات تقريبًا، ويبعت إشعار لما تضيف تلاوة.')}${f.sw('app.allowDownloads', 'السماح بتنزيل التلاوات من التطبيق')}</div>
        ${f.txt('app.shareText', 'نص مشاركة التطبيق', { full: true, area: true, rows: 2, ph: 'حمّل تطبيق بدر التلاوات…', help: 'يظهر لما المستخدم يدوس «شارك التطبيق» من القائمة (ومعاه رابط التحميل من تبويب التحديثات).' })}</div>`;
  }],
  ['whatsnew', 'ما الجديد', () => {
    const f = F();
    const cols = (D.content.site.collections || []).filter(c => c && c.id && String(c.name || '').trim());
    const recs = (B.reciters ? B.reciters() : (D.content.reciters || []));
    const sel = (k, label, list, name) => `<div class="field"><label>${label}</label><select data-k="app.whatsNew.${k}"><option value="">اختيار تلقائي</option>${list.map(x => `<option value="${esc(x.id)}">${esc(name(x))}</option>`).join('')}</select></div>`;
    const wn = (D.content.site.app || {}).whatsNew || {};
    const sec = (n, title, lead, body) => `<section class="wn-sec full"><header><span class="wn-n">${n}</span><div><h3>${title}</h3><p>${lead}</p></div></header><div class="form">${body}</div></section>`;
    return `<div class="form">
    <div class="wn-intro full">${icon('info')}<p>تظهر شاشة «الجديد في بدر التلاوات» مرة واحدة بعد التحديثات التي تحمل مزايا جديدة فقط، ولا تظهر بعد تحديثات إصلاح الأخطاء. تأتي مباشرةً بعد رسم الشعار، وبألوان المظهر الذي اختاره المستخدم، وعند الضغط على «متابعة» لا تظهر له مرة أخرى.</p></div>
    ${sec(1, 'العرض والمدة', 'تشغيل الشاشة وتحديد المدة التي تظهر خلالها.', `
      <div class="field full">${f.sw('app.whatsNew.enabled', 'إظهار الشاشة بعد التحديث')}</div>
      ${f.txt('app.whatsNew.until', 'آخر يوم للعرض', { type: 'date', dir: 'ltr', help: 'تتوقف الشاشة تلقائيًا بعد هذا اليوم. اتركه فارغًا لعرضها دون تاريخ انتهاء.' })}
      <div class="field" style="align-content:end">${f.sw('app.whatsNew.newUsers', 'عرضها أيضًا لمن يثبّت التطبيق لأول مرة', 'عند الإيقاف يرى المستخدم الجديد شاشة التعريف فقط.')}</div>`)}
    ${sec(2, 'إعادة العرض', 'إظهار الشاشة مرة أخرى للجميع، بمن فيهم من ضغطوا «متابعة».', `
      <div class="field full"><div class="wn-again"><button type="button" class="btn" id="wnAgain">${icon('refresh')}إعادة العرض للجميع</button><span class="help">عدد مرات إعادة العرض حتى الآن: <b id="wnRev">${num(wn.rev || 0)}</b></span></div></div>`)}
    ${sec(3, 'التلاوات الجديدة', 'التلاوتان المعروضتان بالصور في أعلى الشاشة.', `
      ${sel('col1', 'التلاوة الأولى', cols, c => c.name)}${sel('col2', 'التلاوة الثانية', cols, c => c.name)}
      <p class="help full">الاختيار التلقائي: «تلاوات ١٤٢٥ هـ» للشيخ ياسر الدوسري، و«الفجريات» للشيخ سعود الشريم. تُعرض صورة غلاف المجموعة، أو صورة الشيخ إن لم يكن لها غلاف.</p>`)}
    ${sec(4, 'المشايخ الجدد', 'الشيخان المعروضان بصورتيهما مع زر «استمع».', `
      ${sel('rec1', 'الشيخ الأول', recs, r => r.name)}${sel('rec2', 'الشيخ الثاني', recs, r => r.name)}
      <p class="help full">الاختيار التلقائي: الشيخ صالح الأنصاري، والشيخ عبدالرحمن الجريذي، بصورتيهما المحفوظتين في الموقع.</p>`)}
    ${sec(5, 'بطاقات المزايا', 'البطاقات التي تظهر بعد التلاوات والمشايخ، بالترتيب نفسه.', `
      <div class="toggles full">${f.sw('app.whatsNew.cards.friday', 'سنن يوم الجمعة')}${f.sw('app.whatsNew.cards.salawat', 'صلِّ على محمد ﷺ')}${f.sw('app.whatsNew.cards.mushaf', 'المصحف يتابعك')}${f.sw('app.whatsNew.cards.silent', 'يرنّ حتى في الصامت')}${f.sw('app.whatsNew.cards.power', 'زر التشغيل يوقف الأذان')}${f.sw('app.whatsNew.cards.night', 'قيام الليل والضحى')}${f.sw('app.whatsNew.cards.colors', 'لكل صلاة لونها')}</div>`)}
    </div>`;
  }],
  ['friday', 'يوم الجمعة', () => {
    const f = F();
    const fr = D.content.site.friday || {};
    const sun = fr.sunnahs || [], fad = fr.fadail || [];
    const sec = (n, title, lead, body) => `<section class="wn-sec full"><header><span class="wn-n">${n}</span><div><h3>${title}</h3><p>${lead}</p></div></header><div class="form">${body}</div></section>`;
    const ta = (k, label, rows = 2) => `<div class="field full"><label>${label}</label><textarea data-k="${k}" rows="${rows}"></textarea></div>`;
    return `<div class="form">
    <div class="wn-intro full">${icon('info')}<p>تظهر «سنن يوم الجمعة» في قسم الأذكار بالتطبيق، ومنها صفحة «فضائل يوم الجمعة». ويُرسل التطبيق تذكيرًا بقراءة سورة الكهف ليلة الجمعة وصباحها، وتذكيرًا بسنن الجمعة قبل الصلاة، لمن فعّلها من إعدادات الأذان.</p></div>
    ${sec(1, 'مواعيد التذكير', 'تُطبّق على جميع المستخدمين عند فتح التطبيق.', `
      ${f.txt('friday.remind.sunnahHours', 'تذكير سنن الجمعة قبل الصلاة بـ (ساعات)', { type: 'number', attrs: 'min="0.5" max="6" step="0.5"', help: 'مثال: 2 يعني قبل صلاة الجمعة بساعتين.' })}
      ${f.txt('friday.remind.kahfHour', 'ساعة تذكير سورة الكهف صباح الجمعة', { type: 'number', attrs: 'min="5" max="11" step="1"', help: 'بنظام 24 ساعة؛ مثال: 9 يعني التاسعة صباحًا. ويصل تذكير آخر ليلة الجمعة بعد المغرب.' })}`)}
    ${sec(2, 'سنن يوم الجمعة', 'نصوص السنن الست كما تظهر في التطبيق، بالترتيب.', sun.map((x, i) => `<div class="field full"><h4 style="margin:6px 0 0">${i + 1}. ${esc(x.t || '')}</h4></div>
      ${f.txt(`friday.sunnahs.${i}.t`, 'العنوان')}${f.txt(`friday.sunnahs.${i}.when`, 'الوقت')}
      ${f.txt(`friday.sunnahs.${i}.sub`, 'الوصف المختصر', { full: true })}
      ${f.txt(`friday.sunnahs.${i}.rawi`, 'الراوي', { full: true, ph: 'عن أبي هريرة رضي الله عنه أن رسول الله ﷺ قال:' })}${ta(`friday.sunnahs.${i}.hadith`, 'نص الحديث', 4)}${f.txt(`friday.sunnahs.${i}.src`, 'المصدر', { full: true })}`).join(''))}
    ${sec(3, 'فضائل يوم الجمعة', 'الأحاديث المعروضة في صفحة الفضائل، كل حديث في بطاقة.', fad.map((x, i) => `<div class="field full" style="display:flex;justify-content:space-between;align-items:center"><h4 style="margin:6px 0 0">${i + 1}. ${esc(x.t || '')}</h4><button type="button" class="btn sm" data-fdel="${i}">${icon('trash')}حذف</button></div>
      ${f.txt(`friday.fadail.${i}.t`, 'العنوان')}${f.txt(`friday.fadail.${i}.src`, 'المصدر')}
      ${f.txt(`friday.fadail.${i}.rawi`, 'الراوي', { full: true })}${ta(`friday.fadail.${i}.h`, 'نص الحديث', 4)}`).join('') + `<div class="field full"><button type="button" class="btn" id="fAdd">${icon('plus')}إضافة فضيلة</button></div>`)}
    </div>`;
  }],
  ['message', 'رسالة للمستخدمين', () => { const f = F(); return `<div class="form">
    <div class="field full">${f.sw('app.announcement.enabled', 'إظهار الرسالة في التطبيق', 'تظهر لكل اللي يفتح التطبيق. لو عدّلت النص تظهر تاني حتى لمن قفلها قبل كده.')}</div>
    <div class="field"><label>شكل الرسالة</label><select data-k="app.announcement.style"><option value="popup">نافذة في نص الشاشة (مرة واحدة لكل مستخدم)</option><option value="banner">شريط ثابت أعلى الرئيسية</option></select></div>
    ${f.txt('app.announcement.title', 'العنوان', { ph: 'مثال: درس جديد الليلة' })}
    ${f.txt('app.announcement.text', 'نص الرسالة', { full: true, area: true, rows: 3 })}
    ${f.imgField('app.announcement.image', 'صورة (اختياري)', 'تظهر أعلى النافذة.')}
    ${f.txt('app.announcement.link', 'رابط الزرار (اختياري)', { dir: 'ltr', help: 'رابط من الموقع (مثل تلاوة أو صفحة) يفتح جوه التطبيق، أو أي رابط خارجي.' })}${f.txt('app.announcement.linkLabel', 'كلمة الزرار', { ph: 'التفاصيل' })}</div>
    <div class="ap-preview" id="apPrev"></div>`; }],
  ['review', 'طلب التقييم', () => { const f = F(); return `<div class="form">
    <div class="field full">${f.sw('app.review.enabled', 'إظهار «قيّم التطبيق» في تطبيق أندرويد', 'نافذة بشكل التطبيق تظهر لمن استخدمه فعلًا (بعد دقيقة من فتحه)، وزرارها يفتح نافذة تقييم Google Play جوه التطبيق. وقت الاختبار المغلق التقييمات توصلك أنت بس في Play Console (Ratings and reviews ← Testing feedback)، وبعد النشر تظهر للكل. تظهر فقط لمن نزّل التطبيق من Google Play.')}</div>
    ${f.txt('app.review.title', 'العنوان', { ph: 'ساهم في نشر التطبيق' })}${f.txt('app.review.action', 'نص الزرار', { ph: 'قيّم التطبيق' })}
    ${f.txt('app.review.text', 'النص', { full: true, area: true, rows: 2, ph: 'تقييمك للتطبيق على Google Play يُسهم في نشره ووصوله إلى عدد أكبر من المستخدمين، جزاك الله خيرًا.', help: 'جوجل يمنع السؤال عن الرأي قبل التقييم (مثل «هل عجبك التطبيق؟») أو ربط التقييم بمكافأة — خلّي النص دعوة عامة.' })}
    ${f.txt('app.review.days', 'تظهر بعد كام يوم استخدام', { type: 'number', ph: '3', help: 'عدد الأيام المختلفة اللي فتح فيها التطبيق.' })}${f.txt('app.review.every', 'تتكرر كل كام يوم', { type: 'number', ph: '7', help: 'لو داس «لاحقًا» أو قيّم، ما تظهرش تاني قبل المدة دي.' })}
    <div class="ap-preview" id="apRevPrev"></div></div>`; }],
  ['update', 'التحديثات', () => { const f = F(); return `<div class="form">
    ${f.txt('app.update.latestVersion', 'رقم أحدث إصدار', { dir: 'ltr', ph: '2.5' })}${f.txt('app.update.latestCode', 'كود أحدث إصدار', { type: 'number', help: 'الرقم الداخلي للإصدار (2.5 = 7). المستخدم اللي عنده كود أقل يشوف «تحديث متاح».' })}
    <div class="field full">${f.sw('app.update.force', 'إجبار الكل على التحديث', 'أي حد عنده إصدار أقدم من «كود أحدث إصدار» يتقفل التطبيق عنده لحد ما يحدّث — سواء نزّله من جوجل بلاي أو من الموقع. اللي من جوجل بلاي يتفتح له جوجل بلاي، واللي من الموقع ينزل له الملف الجديد على طول.')}</div>
    ${f.txt('app.update.minCode', 'أقل كود مسموح بيه (اختياري)', { type: 'number', help: 'لو «إجبار الكل» مقفول: اللي عنده كود أقل من الرقم ده بس هو اللي يتجبر. سيبه 0 لو مش محتاجه.' })}
    ${f.txt('app.update.url', 'رابط التحميل', { dir: 'ltr', ph: 'https://bawazirquran.com/', help: 'ده الرابط اللي بيتبعت لما حد يدوس «شارك التطبيق». دلوقتي (اختبار مغلق): رابط الموقع https://bawazirquran.com/ — بعد ما التطبيق ينزل للكل على جوجل بلاي: https://play.google.com/store/apps/details?id=com.bawazirquran.app . و«حدّث الآن» بيعرف لوحده: اللي نزّل من جوجل بلاي بيفتحله جوجل بلاي، واللي نزّل من الموقع بيتحدّث من bawazirquran.com/app.apk. ماتكتبش هنا رابط ملف APK.' })}
    ${f.txt('app.update.message', 'رسالة التحديث', { full: true, area: true, rows: 2 })}</div>
    <div class="notice" style="margin-top:12px">${icon('phone')} أكواد الإصدارات: 2.6 = 8، 2.7 = 9، 2.8 = 10، 2.8.1 = 11 — وكل إصدار جديد هبعته لك هقولك الكود بتاعه.</div>`; }],
  ['download', 'التحميل من الموقع', () => { const f = F(); return `<div class="form">
    <h3 class="ap-h full">بطاقة أندرويد</h3>
    <div class="field full">${f.sw('app.download.enabled', 'إظهار «حمّل التطبيق» في الموقع', 'بطاقة صغيرة أسفل الشاشة لزوار أندرويد فقط، وزر «تطبيق أندرويد» في القائمة الجانبية.')}</div>
    ${f.txt('app.download.title', 'العنوان', { full: true })}${f.txt('app.download.text', 'الوصف', { full: true, area: true, rows: 2 })}
    ${f.txt('app.download.version', 'رقم الإصدار المعروض', { dir: 'ltr', ph: '2.5' })}
    ${timing('download', true)}
    <div class="field full"><label>ملف التطبيق (APK)</label><div class="inline"><input type="text" data-k="app.download.apkUrl" dir="ltr" placeholder="فارغ = الملف المرفق مع القالب (إصدار 2.8.1)"><label class="btn" style="position:relative">${icon('upload')}رفع ملف APK<input type="file"  id="apkUp" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>
      <span class="help">لما يكون عندك إصدار جديد ارفعه هنا. بعد نزول التطبيق على جوجل بلاي: نزّل «Signed universal APK» من Play Console ← App bundle explorer وارفعه هنا، عشان اللي نزّلوه من الموقع يقدروا يحدّثوا من جوجل بلاي.</span><div id="apkProg" class="small muted"></div></div></div>
    <div class="form" style="margin-top:22px"><h3 class="ap-h full">بطاقة الآيفون</h3>
    <div class="field full">${f.sw('app.ios.enabled', 'إظهار «ثبّت التطبيق على الآيفون»', 'لزوار الآيفون من Safari: بطاقة تشرح إضافة الموقع للشاشة الرئيسية، فيفتح بشكل التطبيق بالظبط.')}</div>
    ${f.txt('app.ios.title', 'العنوان', { full: true })}${f.txt('app.ios.text', 'الوصف', { full: true, area: true, rows: 2 })}
    ${timing('ios', false)}</div>`; }],
  ['maint', 'صيانة التطبيق', () => { const f = F(); return `<div class="form">
    <div class="field full">${f.sw('app.maintenance.enabled', 'قفل التطبيق برسالة صيانة', 'التطبيق بس — الموقع يفضل شغال. (وضع صيانة الموقع بيقفل الاتنين.)')}</div>
    ${f.txt('app.maintenance.title', 'العنوان', { full: true })}${f.txt('app.maintenance.message', 'الرسالة', { full: true, area: true, rows: 2 })}</div>`; }],
];
PAGES.appcontrol = el => {
  const tab = CTABS.find(t => t[0] === D.arg) || CTABS[0];
  el.innerHTML = `<div class="subtabs">${CTABS.map(([k, l]) => `<button data-t="${k}" class="${k === tab[0] ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card"><p class="small muted" style="margin-bottom:14px">${icon('phone')} أي تعديل هنا يصل إلى التطبيق لدى المستخدمين عند فتحه أو العودة إليه، دون الحاجة إلى إصدار جديد.</p><form id="apf" onsubmit="return false">${tab[2]()}</form>
    <div class="form-actions"><button class="btn" id="apReset">تراجع</button><button class="btn primary" id="apSave">حفظ</button></div></div>`;
  $('.subtabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/appcontrol/${b.dataset.t}`; };
  const form = $('#apf');
  F().fill(form, D.content.site);
  const prev = () => {
    const rp = $('#apRevPrev');
    if (rp) {
      const rv = k => ((form.querySelector(`[data-k="app.review.${k}"]`) || {}).value || '').trim();
      rp.innerHTML = `<span class="lbl">معاينة</span><div class="ap-phone">${D.content.site.logo ? `<img src="${esc(B.mediaUrl(D.content.site.logo))}" alt="" style="width:64px;height:64px;object-fit:contain;border-radius:0" onerror="this.remove()">` : ''}<b>${esc(rv('title') || 'ساهم في نشر التطبيق')}</b><p>${esc(rv('text') || 'تقييمك للتطبيق على Google Play يُسهم في نشره ووصوله إلى عدد أكبر من المستخدمين، جزاك الله خيرًا.')}</p><div style="display:flex;gap:8px;width:100%"><span class="ap-btn" style="flex:1;background:transparent;border:1px solid var(--line);color:var(--muted)">لاحقًا</span><span class="ap-btn" style="flex:1">${esc(rv('action') || 'قيّم التطبيق')}</span></div></div>`;
    }
    const p = $('#apPrev'); if (!p) return;
    const v = k => (form.querySelector(`[data-k="app.announcement.${k}"]`) || {}).value || '';
    const on = (form.querySelector('[data-k="app.announcement.enabled"]') || {}).checked;
    p.innerHTML = `<span class="lbl">معاينة</span><div class="ap-phone ${v('style')}">${v('image') ? `<img src="${esc(B.mediaUrl(v('image')))}" alt="">` : ''}<b>${esc(v('title') || 'العنوان')}</b><p>${esc(v('text') || 'نص الرسالة يظهر هنا.')}</p>${v('link') ? `<span class="ap-btn">${esc(v('linkLabel') || 'التفاصيل')}</span>` : ''}</div>${on ? '' : '<p class="small muted">الرسالة مقفولة — مش هتظهر لحد.</p>'}`;
  };
  form.addEventListener('input', prev); form.addEventListener('change', prev); prev();
  $$('[data-up]', form).forEach(inp => inp.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = await B.uploadFile(f, 'image'); $(`[data-k="${inp.dataset.up}"]`, form).value = j.url; prev(); toast('رُفعت الصورة — اضغط حفظ'); } catch (er) { toast(errMsg(er), 'bad'); }
  });
  const fAdd = $('#fAdd');
  if (fAdd) fAdd.onclick = () => { F().collect(form, D.content.site); const fr = D.content.site.friday = D.content.site.friday || {}; (fr.fadail = fr.fadail || []).push({ t: '', rawi: '', h: '', src: '' }); B.route(); };
  $$('[data-fdel]', form).forEach(b => b.onclick = () => { if (!confirm('حذف هذه الفضيلة؟ لا تُحفظ إلا بعد الضغط على «حفظ».')) return; F().collect(form, D.content.site); D.content.site.friday.fadail.splice(Number(b.dataset.fdel), 1); B.route(); });
  const again = $('#wnAgain');
  if (again) again.onclick = () => busy(again, async () => {
    if (!confirm('ستظهر شاشة «الجديد» مرة أخرى لجميع المستخدمين، بمن فيهم من ضغطوا «متابعة». هل تريد المتابعة؟')) return;
    await save('site', s => { s.app = s.app || {}; s.app.whatsNew = s.app.whatsNew || {}; s.app.whatsNew.rev = Number(s.app.whatsNew.rev || 0) + 1; }, 'ما الجديد: إعادة العرض للجميع');
    const r = $('#wnRev'); if (r) r.textContent = num(((D.content.site.app || {}).whatsNew || {}).rev || 0);
  });
  const apk = $('#apkUp');
  if (apk) apk.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    // (the picker shows every file: on an iPhone a filter on .apk greyed it out, so the name is checked here)
    if (!/\.apk$/i.test(f.name)) { toast('اختار ملف التطبيق اللي آخره ‎.apk', 'bad'); e.target.value = ''; return; }
    const pr = $('#apkProg');
    try { const j = await B.uploadFile(f, 'apk', p => { pr.textContent = 'جارٍ الرفع… ' + Math.round(p * 100) + '%'; }); $('[data-k="app.download.apkUrl"]', form).value = j.url; pr.textContent = 'رُفع الملف — اضغط حفظ'; }
    catch (er) { pr.textContent = ''; toast(errMsg(er), 'bad'); }
  };
  $('#apReset').onclick = () => { F().fill(form, D.content.site); $$('[data-tab]', form).forEach(x => { x.value = ((D.content.site.app || {}).tabs || [])[x.dataset.tab] || ''; }); prev(); };
  $('#apSave').onclick = () => busy($('#apSave'), async () => {
    const tabSel = $$('[data-tab]', form);
    const tabs = tabSel.map(x => x.value).filter(Boolean);
    if (tabSel.length && new Set(tabs).size !== tabs.length) { toast('فيه قسم متكرر في الأيقونات اللي تحت', 'bad'); return; }
    if (tabSel.length && tabs.length < 2) { toast('اختار قسمين على الأقل للأيقونات اللي تحت', 'bad'); return; }
    await save('site', s => { s.app = s.app || {}; if (tab[0] === 'friday') s.friday = JSON.parse(JSON.stringify(D.content.site.friday || {})); F().collect(form, s); if (tabSel.length) s.app.tabs = tabs; }, 'التحكم في التطبيق: ' + tab[1]);
  });
};
})();
