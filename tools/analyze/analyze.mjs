// 7 Dec: the recitations analysed on GitHub — the dashboard's «وضع القراءة» analysis (its own ayah-split.js, fetched from the
// site, and the same speech model), for recitations nobody analysed on a computer. Asks the site for the ones waiting
// (bz_rec&do=rdpending, the recorder's key), hears each one, and saves its ayah timings (do=rdsave) as the dashboard does.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import dns from 'node:dns';
import net from 'node:net';
// 15 Dec: every round since the 14th ended «fetch failed — ETIMEDOUT» (each of the site's four addresses tried for a quarter of
// a second, IPv6 first, from GitHub's runners): so the recitations sent stayed waiting. IPv4 first, one address at a time with
// the system's own timeout (as the recorder does), and each call tried again
dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);
const require = createRequire(import.meta.url);
const SITE = (process.env.SITE_URL || 'https://bawazirquran.com').replace(/\/$/, '');
const KEY = process.env.BZ_REC_KEY || '';
const THEME = process.env.THEME_DIR || 'bawazir-library-premium-v2';
const MODEL = 'mostafanewir70/quran-recitation-ctc-onnx';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
const JUZ = [[1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1]];
const juzOf = (s, a) => { let j = 1; JUZ.forEach(([x, y], i) => { if (s > x || (s === x && a >= y)) j = i + 1; }); return j; };

async function rec(doName, body, query = '') {
  let r;
  for (let n = 1; ; n++) {
    try { r = await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz_rec&do=${doName}${query}`, { method: 'POST', headers: { 'X-BZ-Key': KEY }, body, signal: AbortSignal.timeout(90000) }); break; }
    catch (e) { if (n >= 4) throw e; log(doName, 'no answer from the site — again in', 3 * n, 's:', e.cause?.code || e.message); await new Promise(f => setTimeout(f, 3000 * n)); }
  }
  const t = await r.text(); let j; try { j = JSON.parse(t.slice(t.indexOf('{'))); } catch { throw new Error(`${doName}: ${r.status} ${t.slice(0, 200)}`); }
  if (!j.ok) throw new Error(`${doName}: ${j.error || r.status}`); return j;
}

/** 18 Dec: a recitation that is not MP3 (m4a — the prayers of the Two Harams too) gets its light MP3 copy here, as the
 *  dashboard's «تسريع» makes it (mono 32 kHz 96 kbps): its ayat are then cut from it at once in the apps and on the site
 *  (without it the apps were handed «the whole recording» and stayed silent). A failure here costs only that speed. */
async function makeFast(t) {
  if (/\.mp3(\?|$)/i.test(String(t.audio || ''))) return;
  const out = `/tmp/fast-${String(t.id).replace(/[^a-zA-Z0-9_-]/g, '')}.mp3`;
  try {
    const web = /^https?:/i.test(t.audio) ? ['-rw_timeout', '60000000', '-reconnect', '1', '-reconnect_on_network_error', '1', '-reconnect_delay_max', '10'] : [];
    const ff = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...web, '-i', t.audio, '-vn', '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '96k', '-id3v2_version', '0', '-write_xing', '0', out], { timeout: 60 * 60 * 1000, killSignal: 'SIGKILL' });
    if (ff.status !== 0 || !fs.existsSync(out)) throw new Error('encode: ' + String(ff.stderr || ff.error || '').slice(0, 160));
    const size = fs.statSync(out).size; if (size > 250 * 1024 * 1024) throw new Error('too big: ' + Math.round(size / 1048576) + ' MB');
    const fd = new FormData(); fd.append('id', t.id); fd.append('file', new Blob([fs.readFileSync(out)], { type: 'audio/mpeg' }), `${t.id}.mp3`);
    const r = await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz_rec&do=rdfast&id=${encodeURIComponent(t.id)}`, { method: 'POST', headers: { 'X-BZ-Key': KEY }, body: fd, signal: AbortSignal.timeout(10 * 60 * 1000) });
    const txt = await r.text(); let j = {}; try { j = JSON.parse(txt.slice(txt.indexOf('{'))); } catch { }
    log(j.ok ? `  light MP3 copy kept (${Math.round(size / 1048576)} MB)` : `  light MP3 copy not kept: ${j.error || r.status} ${j.max ? '(the site takes up to ' + Math.round(j.max / 1048576) + ' MB)' : ''}`);
  } catch (e) { log('  light MP3 copy failed:', String(e && e.message || e).slice(0, 200)); }
  finally { try { fs.unlinkSync(out); } catch { } }
}

async function main() {
  if (!KEY && !process.env.TEST_AUDIO) throw new Error('no BZ_REC_KEY');
  // a test (workflow_dispatch «test_audio»): one file heard and its result shown, nothing saved
  const TEST = process.env.TEST_AUDIO || '';
  let tracks;
  // «find:words» — the recitation whose title has these words, its saved timings shown too
  // «redo:words» — that recitation analysed again with test-split.cjs and saved (as from the dashboard)
  const SAVE = TEST.startsWith('redo:');
  let redo = null;
  if (TEST.startsWith('find:') || SAVE) {
    const want = TEST.slice(5).trim().split(/\s+/);
    const d = await (await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz&do=data`)).json();
    const recs = ((d.data || d).recitations || []).filter(r => want.every(w => String(r.title || '').includes(w)));
    for (const r of recs) {
      log('found', r.id, r.title, r.audio);
      const t = await (await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz&do=track_times&id=${encodeURIComponent(r.id)}`)).json();
      console.log('SAVED ' + JSON.stringify({ surah: t.surah, ayahs: t.ayahs, fatiha: t.fatiha, extra: (t.extra || []).map(x => ({ surah: x.surah, ayahs: x.ayahs })) }));
    }
    if (!recs.length) { log('nothing found'); return; }
    const a = recs[0].audio;
    if (SAVE) { if (recs.length !== 1) { log('more than one found — nothing done'); return; } redo = [{ id: recs[0].id, title: recs[0].title, audio: /^https?:/.test(a) ? a : SITE + '/' + a.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/'), surahNumber: 0, only: [] }]; }
    process.env.TEST_AUDIO = /^https?:/.test(a) ? a : SITE + '/' + a.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  }
  // «many:N» — the N newest analysed recitations (not the Two Holy Mosques' prayers), each heard and kept for comparing
  let many = null;
  if (TEST.startsWith('many:')) {
    const d = await (await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz&do=data`)).json();
    const all = ((d.data || d).recitations || []).filter(r => r.audio && !String(r.id).startsWith('hp-') && (r.durationSec || 0) > 0 && (r.durationSec || 0) <= 900);
    all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    many = [];
    for (const r of all) {
      if (many.length >= +TEST.slice(5)) break;
      const t = await (await fetch(`${SITE}/wp-admin/admin-ajax.php?action=bz&do=track_times&id=${encodeURIComponent(r.id)}`)).json();
      if (!t.ok) continue;
      fs.writeFileSync(`/tmp/dump-${r.id}.saved.json`, JSON.stringify({ title: r.title, surah: t.surah, ayahs: t.ayahs, fatiha: t.fatiha, extra: (t.extra || []).map(x => ({ surah: x.surah, ayahs: x.ayahs })) }));
      const a = r.audio;
      many.push({ id: r.id, title: r.title, audio: /^https?:/.test(a) ? a : SITE + '/' + a.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/'), surahNumber: 0, only: [] });
    }
    log('comparing', many.length, many.map(t => t.title).join(' | '));
  }
  try { ({ tracks } = redo ? { tracks: redo } : many ? { tracks: many } : TEST ? { tracks: [{ id: 'test', title: 'test', audio: process.env.TEST_AUDIO, surahNumber: 0, only: [] }] } : await rec('rdpending', new URLSearchParams(), '&n=' + (process.env.N || 3))); }
  catch (e) { if (/unknown_action/.test(String(e.message))) { log('the site has no server analysis yet (its theme is older than 2.24.53)'); return; } throw e; }
  log('waiting:', tracks.length, tracks.map(t => t.title).join(' | '));
  if (!tracks.length) return;
  // the site's own analysis code (the dashboard's), so both analyse alike
  const src = process.env.SPLIT_FILE ? fs.readFileSync(process.env.SPLIT_FILE, 'utf8') : await (await fetch(`${SITE}/wp-content/themes/${THEME}/assets/js/ayah-split.js?v=${Date.now()}`)).text();
  if (!/analyzeAuto/.test(src)) throw new Error('ayah-split.js not found on the site');
  fs.writeFileSync('/tmp/ayah-split.cjs', src);
  const SP = require('/tmp/ayah-split.cjs');
  // the whole Qur'an, imla'i (as the dashboard's quran_all)
  const qj = await (await fetch('https://api.alquran.cloud/v1/quran/quran-simple')).json();
  const quran = qj.data.surahs.map(s => s.ayahs.map(a => String(a.text)));
  if (quran.length !== 114) throw new Error('quran text');
  // the speech model, its letters mapped to the analysis's classes (as aiLoad in the dashboard)
  const T = await import('@huggingface/transformers');
  const vocab = await (await fetch(`https://huggingface.co/${MODEL}/resolve/main/vocab.json`)).json();
  const letters = [...new Set(Object.keys(vocab).filter(SP.isLetter).map(SP.canon))];
  const cls = {}; letters.forEach((c, i) => { cls[c] = i + 1; }); const NL = letters.length + 1;
  const V = Math.max(...Object.values(vocab)) + 1, map = new Int32Array(V).fill(0);
  Object.entries(vocab).forEach(([c, id]) => { map[id] = (SP.isLetter(c) && cls[SP.canon(c)]) || 0; });
  const proc = await T.AutoProcessor.from_pretrained(MODEL);
  let model = null;
  for (const dtype of ['q4', 'q8', 'fp32']) { try { model = await T.AutoModelForCTC.from_pretrained(MODEL, { dtype }); log('model', dtype); break; } catch (e) { log('model', dtype, 'failed:', String(e).slice(0, 120)); } }
  if (!model) throw new Error('model');
  const frames = async audio => {
    const out = await model(await proc(audio)); const lg = out.logits, [, F, VV] = lg.dims, d = lg.data, res = new Float32Array(F * NL), tmp = new Float64Array(NL);
    for (let f = 0; f < F; f++) {
      let m = -Infinity; for (let v = 0; v < VV; v++) m = Math.max(m, d[f * VV + v]);
      let z = 0; tmp.fill(0); for (let v = 0; v < VV; v++) { const e = Math.exp(d[f * VV + v] - m); z += e; tmp[map[v]] += e; }
      for (let c = 0; c < NL; c++) res[f * NL + c] = Math.log(tmp[c] / z + 1e-12);
    }
    return { F, res };
  };

  for (const t of tracks) {
    const t0 = Date.now();
    try {
      log('«' + t.title + '»', t.again ? '(again)' : '');
      // the sound, 16 kHz mono
      // 16 Dec: the sound read with a limit — a download that stalls (no bytes for a minute, or the whole of it over 90 min)
      // ends with an error, so one recitation cannot hold the watcher for hours and every other one waiting behind it.
      // No length limit any more (the user: «أي تلاوة مهما كان طولها»): up to ~4 GB of sound in memory, about 18 hours
      const web = /^https?:/i.test(t.audio) ? ['-rw_timeout', '60000000', '-reconnect', '1', '-reconnect_on_network_error', '1', '-reconnect_delay_max', '10'] : [];
      const ff = spawnSync('ffmpeg', ['-loglevel', 'error', ...web, '-i', t.audio, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 2 ** 32 - 1, timeout: 90 * 60 * 1000, killSignal: 'SIGKILL' });
      if (ff.error && /ETIMEDOUT/.test(String(ff.error.code || ff.error))) throw new Error('audio: the download took over 90 minutes');
      if (ff.status !== 0 || !ff.stdout.length) throw new Error('audio: ' + String(ff.stderr || ff.error || '').slice(0, 200));
      const pcm = new Float32Array(ff.stdout.buffer, ff.stdout.byteOffset, ff.stdout.length >> 2);
      const duration = Math.round(pcm.length / 16);   // ms
      log('  length', Math.round(duration / 60000), 'min');
      // the loudness every 20 ms (dB), as the dashboard's listen()
      const hopN = Math.round(SP.HOP * 16000), En = Math.ceil(duration / (SP.HOP * 1000));
      const E = new Float32Array(En).fill(-90);
      for (let k = 0; k < En; k++) { const i0 = k * hopN; if (i0 + hopN > pcm.length) break; let s = 0; for (let i = i0; i < i0 + hopN; i++) s += pcm[i] * pcm[i]; E[k] = 10 * Math.log10(s / hopN + 1e-12); }
      // the model's letters every 20 ms, in 30 s windows with 1 s on each side
      const AFM = 20, Tg = Math.ceil(duration / AFM) + 2, emis = new Float32Array(Tg * NL).fill(-30);
      for (let g = 0; g < Tg; g++) emis[g * NL] = 0;
      const WIN = 30, CTX = 1, total = pcm.length / 16000;
      for (let cur = 0; cur < total; cur += WIN) {
        const w0 = Math.max(0, cur - CTX), w1 = Math.min(total, cur + WIN + CTX), keep1 = cur + WIN >= total ? Infinity : cur + WIN;
        const sl = pcm.subarray(Math.round(w0 * 16000), Math.round(w1 * 16000)); if (sl.length < 1600) continue;
        const { F, res } = await frames(sl);
        for (let f = 0; f < F; f++) {
          const tt = w0 + (f + .5) * .02; if (tt < cur || tt >= keep1) continue;
          const g = Math.floor(tt * 1000 / AFM); if (g >= Tg) continue;
          for (let c = 0; c < NL; c++) emis[g * NL + c] = res[f * NL + c];
        }
        if (Math.round(cur) % 300 === 0) log(`  heard ${Math.round(cur / 60)} of ${Math.round(total / 60)} min`);
      }
      if (process.env.DUMP && many) process.env.DUMP = '/tmp/dump-' + t.id;
      if (process.env.DUMP) { fs.writeFileSync(process.env.DUMP + '.emis', Buffer.from(emis.buffer)); fs.writeFileSync(process.env.DUMP + '.E', Buffer.from(E.buffer)); fs.writeFileSync(process.env.DUMP + '.json', JSON.stringify({ NL, Tg, AFM, cls, duration, HOP: SP.HOP })); fs.writeFileSync(process.env.DUMP + '.quran.json', JSON.stringify(quran)); }
      const only = t.only && t.only.length ? t.only : null;
      const r = SP.analyzeAuto(emis, NL, Tg, AFM, cls, quran, E, (only ? only[0] : t.surahNumber) || 0, SP.HOP * 1000, only ? new Set(only) : null);
      if (!r) throw new Error('no_match');
      const s = r.surah, a0 = r.ayahs[0][0], a1 = r.ayahs[r.ayahs.length - 1][0];
      const tags = [`سورة ${SURAHS[s - 1]}`, `الجزء ${juzOf(s, a0)}`];
      if (juzOf(s, a1) !== juzOf(s, a0)) tags.push(`الجزء ${juzOf(s, a1)}`);
      if (a0 === 1 && a1 === quran[s - 1].length) tags.push('سورة كاملة');
      if (r.prayer) tags.push('في الصلاة');
      r.others.forEach(o => tags.push(`سورة ${SURAHS[o - 1]}`));
      (r.extra || []).forEach(x => { const j0 = juzOf(x.surah, x.ayahs[0][0]), j1 = juzOf(x.surah, x.ayahs[x.ayahs.length - 1][0]); [j0, j1].forEach(j => { if (!tags.includes(`الجزء ${j}`)) tags.push(`الجزء ${j}`); }); });
      const setTitle = t.autoTitle ? (a0 === 1 && a1 === quran[s - 1].length ? `سورة ${SURAHS[s - 1]}` : `تلاوة من سورة ${SURAHS[s - 1]}`) : '';
      const form = new URLSearchParams({ id: t.id, surah: String(s), setTitle, ayahs: JSON.stringify(r.ayahs), words: JSON.stringify(r.words), src: 'ai', classify: '1', surahName: SURAHS[s - 1],
        tags: JSON.stringify(tags), durationSec: String(Math.round(duration / 1000)), extra: JSON.stringify((r.extra || []).map(x => ({ surah: x.surah, ayahs: x.ayahs, words: x.words }))), fatiha: JSON.stringify(r.fatiha || []) });
      if (TEST && !SAVE) { console.log(JSON.stringify({ surah: s, ayahs: r.ayahs, fatiha: (r.fatiha || []).map(x => x.ayahs), extra: (r.extra || []).map(x => ({ surah: x.surah, ayahs: x.ayahs })) })); }
      else { await rec('rdsave', form); await makeFast(t); }
      const parts = [`${SURAHS[s - 1]} ${a0}–${a1}`, ...(r.extra || []).map(x => `${SURAHS[x.surah - 1]} ${x.ayahs[0][0]}–${x.ayahs[x.ayahs.length - 1][0]}`)];
      log(`  saved: ${parts.join(' · ')}${r.fatiha && r.fatiha.length ? ` · الفاتحة ×${r.fatiha.length}` : ''} (${Math.round((Date.now() - t0) / 1000)} s)`);
    } catch (e) {
      log('  failed:', String(e && e.message || e).slice(0, 300));
      if (!TEST || SAVE) try { await rec('rdsave', new URLSearchParams({ id: t.id, failed: '1' })); } catch { }
    }
  }
}
// 16 Dec: from 14:42 to 17:30 one runner never reached the site (Connect Timeout, 57 rounds) while four recitations waited:
// a round that cannot reach the site ends with 3, and after three of those in a row the watcher hands over to a fresh runner
const NET = /UND_ERR_CONNECT|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ECONNREFUSED|ECONNRESET|EAI_AGAIN|fetch failed/;
main().catch(e => { console.error(e); process.exit(NET.test(String(e && (e.cause?.code || '') + ' ' + (e.message || e))) ? 3 : 1); });
