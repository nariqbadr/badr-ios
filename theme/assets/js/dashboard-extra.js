/* Bawazir Library — dashboard v2: ayah timings, publishing calendar, «عن الشيخ», maker fonts, weekly report, auto push */
(() => {
'use strict';
const B = window.BZDash;
const { num, D, PAGES, api, save, openModal, closeModal, confirmBox, toast, busy, can, esc, icon, $, $$, clone, uid, SURAHS, fmtDate, mediaUrl, tracks, reciters, itemStatus, uploadFile, errMsg, topActions } = B;
const MSG = { c_bad_handle: 'اسم المستخدم من 3 إلى 20 حرفًا إنجليزيًا صغيرًا أو أرقام أو _ فقط.', c_handle_taken: 'اسم المستخدم مستخدم بالفعل (في المجتمع أو في الطاقم).', username_taken: 'اسم المستخدم مستخدم بالفعل.', c_bad_email: 'البريد غير صحيح.', no_surah: 'حدّد السورة في بيانات التلاوة أولًا.', no_match: 'لم يُتعرّف على تلاوة قرآن واضحة في هذا الملف (قد يكون درسًا أو دعاءً أو الصوت غير واضح).', busy: 'هذه السورة يتم تجهيزها الآن — انتظر دقيقة وحاول مرة أخرى.', ai_low: 'النموذج لم يتعرّف على التلاوة بثقة كافية في هذه السورة — أُبقي التقطيع الدقيق العادي؛ راجعها يدويًا.', quran_text: 'تعذّر تحميل نص السورة للمطابقة — حاول مرة أخرى.', audio_unavailable: 'تعذّر تنزيل ملف السورة من السيرفر — تأكد من الرابط.', audio_unreadable: 'المتصفح لم يستطع قراءة ملف الصوت — جرّب رفعه بصيغة MP3.', mail_failed: 'تعذّر إرسال البريد — فعّل إضافة SMTP على ووردبريس (مثل WP Mail SMTP).', not_found: 'لم تُجهَّز هذه السورة بعد.' };
const msg = e => MSG[e && e.code] || errMsg(e);
const pad = n => String(n).padStart(2, '0');
const mmss = ms => { const s = Math.max(0, ms) / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
const parseMmss = v => { const m = String(v).trim().match(/^(\d+):(\d+(?:\.\d+)?)$/); if (m) return Math.round((Number(m[1]) * 60 + Number(m[2])) * 1000); const n = Number(v); return Number.isFinite(n) ? Math.round(n * 1000) : NaN; };
/** Re-render the current page after the edit modal it opened closes. */
const afterModal = fn => { const iv = setInterval(() => { if ($('#modal').hidden) { clearInterval(iv); fn(); } }, 300); };

/* ================================================================== ayah timings */
const DIRECT = { ok: null };
async function fetchPiece(r, s, t, from, to) {
  if (DIRECT.ok !== false) {
    try { const res = await fetch(t.url, { headers: { Range: `bytes=${from}-${to}` } }); if (res.status === 206) { DIRECT.ok = true; return await res.arrayBuffer(); } DIRECT.ok = false; } catch { DIRECT.ok = false; }
  }
  const u = new URL(window.BZD.ajax, location.href); Object.entries({ action: 'bz', do: 'surah_bytes', id: r.id, s, from, to }).forEach(([k, v]) => u.searchParams.set(k, v));
  const res = await fetch(u, { credentials: 'same-origin', headers: { 'X-BZ-CSRF': D.csrf } });
  if (!res.ok) throw Object.assign(new Error('audio_unavailable'), { code: 'audio_unavailable' });
  return await res.arrayBuffer();
}
let decCtx = null;
const decode = buf => { decCtx = decCtx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 2, 16000); return new Promise((res, rej) => decCtx.decodeAudioData(buf, res, rej)); };
/* ---------- AI: a Quran-recitation speech model (wav2vec2 CTC, ~240 MB, downloaded once and cached by the browser)
   listens to the recitation and finds where each ayah's (and word's) first letter is spoken. Runs on this device. */
const AI = { id: 'mostafanewir70/quran-recitation-ctc-onnx', ready: null, model: null, proc: null, cls: null, map: null, NL: 0, device: '' };
function aiLoad(onStatus) {
  if (AI.ready) return AI.ready;
  AI.ready = (async () => {
    onStatus('تحميل محرك الذكاء الاصطناعي…');
    const T = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.2.0/dist/transformers.min.js');
    T.env.allowLocalModels = false;
    const vocab = await (await fetch(`https://huggingface.co/${AI.id}/resolve/main/vocab.json`)).json();
    const SP = window.BZSplit, letters = [...new Set(Object.keys(vocab).filter(SP.isLetter).map(SP.canon))];
    AI.cls = {}; letters.forEach((c, i) => { AI.cls[c] = i + 1; }); AI.NL = letters.length + 1;
    const V = Math.max(...Object.values(vocab)) + 1; AI.map = new Int32Array(V).fill(0);
    Object.entries(vocab).forEach(([c, id]) => { AI.map[id] = (SP.isLetter(c) && AI.cls[SP.canon(c)]) || 0; });
    AI.proc = await T.AutoProcessor.from_pretrained(AI.id);
    const progress_callback = p => { if (p.status === 'progress' && /onnx/.test(p.file || '')) onStatus(`تحميل نموذج التعرّف على التلاوة ${Math.round(p.progress || 0)}% — مرة واحدة فقط`); };
    let gpu = false; try { gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { }
    for (const device of gpu ? ['webgpu', 'wasm'] : ['wasm']) {
      try { AI.model = await T.AutoModelForCTC.from_pretrained(AI.id, { dtype: 'q4', device, progress_callback }); AI.device = device; break; }
      catch (e) { console.warn('AI model on', device, e); }
    }
    if (!AI.model) throw new Error('ai_unavailable');
  })();
  AI.ready.catch(() => { AI.ready = null; });
  return AI.ready;
}
/** Run the model on 16 kHz mono audio; returns per-20ms class log-probs (Float32Array frames×NL). */
async function aiFrames(audio) {
  const inputs = await AI.proc(audio);
  const out = await AI.model(inputs);
  const lg = out.logits, [, F, V] = lg.dims, d = lg.data, NL = AI.NL, res = new Float32Array(F * NL);
  const tmp = new Float64Array(NL);
  for (let f = 0; f < F; f++) {
    let m = -Infinity; for (let v = 0; v < V; v++) m = Math.max(m, d[f * V + v]);
    let z = 0; tmp.fill(0); for (let v = 0; v < V; v++) { const e = Math.exp(d[f * V + v] - m); z += e; tmp[AI.map[v]] += e; }
    for (let c = 0; c < NL; c++) res[f * NL + c] = Math.log(tmp[c] / z + 1e-12);
  }
  return { F, res };
}
/**
 * Listen to a recording in the browser: it is fetched in ~1-minute frame-aligned pieces (seek table from the server)
 * and decoded. Always returns the loudness envelope; with ai, also the speech model's per-letter evidence (20 ms frames).
 * t: { seek, every, frameMs, size, duration }, getPiece(from, to) → ArrayBuffer.
 */
async function listen(t, getPiece, onProgress, ai, getWhole) {
  // Files that are not plain MP3 (m4a/aac, mp4, wav, ogg, or an MP3 the browser cannot cut into pieces):
  // fetch the whole file once and let the browser decode it, then walk it in the same 60 s steps.
  let whole = null;
  if (getWhole) {
    let ok = false;
    try { if (t.seek && t.seek.length > 4 && t.duration > 0) { await decode(await getPiece(t.seek[0], t.seek[Math.min(t.seek.length - 1, 40)] - 1)); ok = true; } } catch { }
    if (!ok) {
      whole = await getWhole();
      const d = whole.getChannelData(0).length / 16;
      t = { ...t, frameMs: 20, every: 10, duration: Math.round(d), size: 0, seek: Array.from({ length: Math.ceil(d / 200) }, (_, i) => i) };
    }
  }
  const pieceOf = whole ? (a0, b) => { const sr = whole.sampleRate, i0 = Math.round(a0 * .2 * sr), i1 = Math.min(whole.length, Math.round(b * .2 * sr)); const chs = []; for (let c = 0; c < whole.numberOfChannels; c++) chs.push(whole.getChannelData(c).subarray(i0, i1)); return { numberOfChannels: chs.length, sampleRate: sr, length: i1 - i0, getChannelData: c => chs[c] }; } : null;
  const per = t.frameMs * t.every, hop = window.BZSplit.HOP * 1000, total = Math.ceil(t.duration / hop) + 5;
  const E = new Float32Array(total).fill(-90);
  const step = Math.max(4, Math.round(60000 / per)), seek = t.seek;
  const AFM = 20, Tg = Math.ceil(t.duration / AFM) + 2, NL = AI.NL;
  const emis = ai ? new Float32Array(Tg * NL).fill(-30) : null;
  if (emis) for (let g = 0; g < Tg; g++) emis[g * NL] = 0;            // default: blank
  let buf = new Float32Array(0), bufT0 = 0, cursor = 0;              // seconds
  const WIN = 30, CTX = 1;
  const runWindow = async (w0, w1, keep0, keep1) => {
    const i0 = Math.max(0, Math.round((w0 - bufT0) * 16000)), i1 = Math.min(buf.length, Math.round((w1 - bufT0) * 16000));
    if (i1 - i0 < 1600) return;
    const { F, res } = await aiFrames(buf.slice(i0, i1));
    const start = bufT0 + i0 / 16000;
    for (let f = 0; f < F; f++) {
      const tt = start + (f + .5) * .02; if (tt < keep0 || tt >= keep1) continue;
      const g = Math.floor(tt * 1000 / AFM); if (g >= Tg) continue;
      for (let c = 0; c < NL; c++) emis[g * NL + c] = res[f * NL + c];   // native 20 ms frames: letters are one-frame spikes
    }
  };
  for (let a = 0; a < seek.length; a += step) {
    const b = Math.min(seek.length, a + step), a0 = Math.max(0, a - 2);          // 2 entries of overlap: the decoder needs a few frames to settle
    const ab = pieceOf ? pieceOf(a0, b) : await decode(await getPiece(seek[a0], b < seek.length ? seek[b] - 1 : t.size - 1));
    const ch = []; for (let c = 0; c < ab.numberOfChannels; c++) ch.push(ab.getChannelData(c));
    const sr = ab.sampleRate, n = Math.round(sr * hop / 1000), skip = Math.round((a - a0) * per / 1000 * sr);
    const base = Math.round(a * per / hop);
    for (let k = 0; ; k++) {
      const i0 = skip + k * n; if (i0 + n > ab.length) break;
      let sum = 0; for (let i = i0; i < i0 + n; i++) { let v = 0; for (const d of ch) v += d[i]; v /= ch.length; sum += v * v; }
      if (base + k < total) E[base + k] = 10 * Math.log10(sum / n + 1e-12);
    }
    if (emis) {
      const mono = new Float32Array(ab.length - skip);
      for (let i = 0; i < mono.length; i++) { let v = 0; for (const d of ch) v += d[i + skip]; mono[i] = v / ch.length; }
      if (!buf.length) bufT0 = a * per / 1000;
      const keepFrom = Math.max(0, Math.round((cursor - CTX - bufT0) * 16000));          // drop audio no longer needed
      const nb = new Float32Array(buf.length - keepFrom + mono.length); nb.set(buf.subarray(keepFrom)); nb.set(mono, buf.length - keepFrom);
      bufT0 += keepFrom / 16000; buf = nb;
      const bufEnd = bufT0 + buf.length / 16000;
      while (bufEnd - cursor >= WIN + CTX) {
        onProgress(Math.min(.99, cursor * 1000 / t.duration), 'ai');
        await runWindow(cursor - CTX, cursor + WIN + CTX, cursor, cursor + WIN); cursor += WIN;
      }
    }
    onProgress(b / seek.length * (emis ? .5 : 1));
  }
  if (emis) await runWindow(cursor - CTX, bufT0 + buf.length / 16000, cursor, Infinity);
  return { env: E.subarray(0, Math.ceil(t.duration / hop)), emis, Tg, NL, AFM, duration: t.duration };
}
const simpleText = async s => { try { return (await api('quran_edition', { query: { kind: 'surah', n: s, edition: 'quran-simple' } })).data.ayahs.map(a => a.text); } catch { return null; } };
/** Whole-surah reciter (Badr…): split one surah into ayahs (pauses; with ai: the speech model) and save. */
async function analyzeSurah(r, s, onProgress = () => {}, opts = {}) {
  const status = typeof opts.onStatus === 'function' ? opts.onStatus : () => {};
  if (opts.ai) await aiLoad(status);
  const t = (await api('timing_get', { query: { id: r.id, s, seek: 1 } })).timing;
  const { env, emis, Tg, NL, AFM } = await listen(t, (from, to) => fetchPiece(r, s, t, from, to), onProgress, opts.ai);
  let texts = [];
  try { texts = (await api('quran_surah', { query: { surah: s } })).data.ayahs.map(a => a.text); } catch { }
  const simple = emis ? await simpleText(s) : null;
  if (texts.length !== (t.ayahs || []).length) {
    if (emis) throw Object.assign(new Error('quran_text'), { code: 'quran_text' });
    texts = (t.ayahs || []).map(() => 'ـــــــــــــــــــ');
  }
  let ayahs = window.BZSplit.split(env, texts, s), src = 'auto', weak = [], repeats = [], words = null;
  if (emis) {
    const res = window.BZSplit.aiSplit(emis, NL, Tg, AFM, AI.cls, simple && simple.length === texts.length ? simple : texts, s, ayahs, env);
    if (res.weak.length > Math.max(2, texts.length * .5)) { await api('timing_save', { form: { id: r.id, s, src: 'auto', ayahs: JSON.stringify(ayahs.map(([x, y]) => [Math.min(x, t.duration - 200), Math.min(Math.max(y, x + 300), t.duration)])) } }); throw Object.assign(new Error('ai_low'), { code: 'ai_low' }); }
    ayahs = res.ayahs; weak = res.weak; src = 'ai'; repeats = res.repeats || []; words = res.words;
  }
  ayahs = ayahs.map(([x, y]) => [Math.min(x, t.duration - 200), Math.min(Math.max(y, x + 300), t.duration)]);
  await api('timing_save', { form: { id: r.id, s, src, weak: JSON.stringify(weak), repeats: JSON.stringify(repeats), words: words ? JSON.stringify(words) : '', ayahs: JSON.stringify(ayahs) } });
  return { ayahs, weak, repeats };
}
/**
 * Uploaded recitation (e.g. the Sheikh's own): the model finds which ayahs it contains, then times every ayah
 * and word — used by read-along, memorisation, ayah of the day and social clips.
 */
const JUZ = [[1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1]];
const juzOf = (s, a) => { let j = 1; JUZ.forEach(([x, y], i) => { if (s > x || (s === x && a >= y)) j = i + 1; }); return j; };
let QALL = null;
/** The whole Qur'an (imla'i) — from the site's cache, or surah by surah as a fallback. */
async function quranAll(onStatus) {
  if (QALL) return QALL;
  onStatus('تحميل نص المصحف كاملًا للتعرّف على السورة…');
  try { const r = await api('quran_all'); if (r.surahs && r.surahs.length === 114) return (QALL = r.surahs); } catch { }
  const out = new Array(114); let next = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < 114) { const i = next++; out[i] = await simpleText(i + 1); done++; onStatus(`تحميل نص المصحف… ${done}/114`); } }));
  if (out.some(x => !x)) throw Object.assign(new Error('quran_text'), { code: 'quran_text' });
  return (QALL = out);
}
async function analyzeTrack(track, onProgress = () => {}, onStatus = () => {}, only = null) {
  await aiLoad(onStatus);
  const quran = await quranAll(onStatus);
  onStatus('قراءة ملف التلاوة…');
  const t = (await api('track_scan', { query: { id: track.id } })).scan;
  let direct = null;
  const getPiece = async (from, to) => {
    if (direct !== false) { try { const res = await fetch(t.url, { headers: { Range: `bytes=${from}-${to}` } }); if (res.status === 206) { direct = true; return await res.arrayBuffer(); } direct = false; } catch { direct = false; } }
    const u = new URL(window.BZD.ajax, location.href); Object.entries({ action: 'bz', do: 'track_bytes', id: track.id, from, to }).forEach(([k, v]) => u.searchParams.set(k, v));
    const res = await fetch(u, { credentials: 'same-origin', headers: { 'X-BZ-CSRF': D.csrf } });
    if (!res.ok) throw Object.assign(new Error('audio_unavailable'), { code: 'audio_unavailable' });
    return await res.arrayBuffer();
  };
  let rawBytes = null;
  const getWhole = async () => {
    onStatus('الملف ليس MP3 عاديًا — تنزيله كاملًا وفكّه…');
    let ab = null;
    try { const res = await fetch(t.url); if (res.ok) ab = await res.arrayBuffer(); } catch { }
    if (!ab) {
      const total = t.size || 0; if (!total) throw Object.assign(new Error('audio_unavailable'), { code: 'audio_unavailable' });
      const out = new Uint8Array(total), CH = 8 << 20;
      for (let o = 0; o < total; o += CH) { out.set(new Uint8Array(await getPiece(o, Math.min(total, o + CH) - 1)), o); onStatus(`تنزيل الملف… ${Math.round(Math.min(total, o + CH) / total * 100)}٪`); }
      ab = out.buffer;
    }
    rawBytes = ab.slice(0);
    try { return await decode(ab); } catch { throw Object.assign(new Error('audio_unreadable'), { code: 'audio_unreadable' }); }
  };
  let heard;
  try { heard = await listen(t, getPiece, onProgress, true, getWhole); }
  catch (e) { if (e && e.code) throw e; heard = await listen({ ...t, seek: [] }, getPiece, onProgress, true, getWhole); } // a piece failed to decode midway
  const { env, emis, Tg, NL, AFM, duration } = heard;
  t.duration = duration;
  onStatus('التعرّف على السورة والآيات…');
  const r = window.BZSplit.analyzeAuto(emis, NL, Tg, AFM, AI.cls, quran, env, (only && only.length ? only[0] : Number(track.surahNumber)) || 0, window.BZSplit.HOP * 1000, only && only.length ? new Set(only) : null);
  if (!r) throw Object.assign(new Error('no_match'), { code: 'no_match' });
  const s = r.surah, a0 = r.ayahs[0][0], a1 = r.ayahs[r.ayahs.length - 1][0];
  const tags = [`سورة ${SURAHS[s - 1]}`, `الجزء ${juzOf(s, a0)}`];
  if (juzOf(s, a1) !== juzOf(s, a0)) tags.push(`الجزء ${juzOf(s, a1)}`);
  if (a0 === 1 && a1 === quran[s - 1].length) tags.push('سورة كاملة');
  if (r.prayer) tags.push('في الصلاة');
  r.others.forEach(o => tags.push(`سورة ${SURAHS[o - 1]}`));
  (r.extra || []).forEach(x => { const j0 = juzOf(x.surah, x.ayahs[0][0]), j1 = juzOf(x.surah, x.ayahs[x.ayahs.length - 1][0]); [j0, j1].forEach(j => { if (!tags.includes(`الجزء ${j}`)) tags.push(`الجزء ${j}`); }); });
  const durationSec = Math.round((t.duration || 0) / 1000);
  // uploaded with «تسمية كل تلاوة باسم سورتها»: its title follows what was heard
  const setTitle = track._autoTitle ? (a0 === 1 && a1 === quran[s - 1].length ? `سورة ${SURAHS[s - 1]}` : `تلاوة من سورة ${SURAHS[s - 1]}`) : '';
  const sv = await api('track_timing_save', { form: { id: track.id, surah: s, setTitle, ayahs: JSON.stringify(r.ayahs), words: JSON.stringify(r.words), src: 'ai', classify: 1, surahName: SURAHS[s - 1], tags: JSON.stringify(tags), durationSec, extra: JSON.stringify((r.extra || []).map(x => ({ surah: x.surah, ayahs: x.ayahs, words: x.words }))), fatiha: JSON.stringify(r.fatiha || []) } });
  if (sv && sv.revs && sv.revs.recitations) D.revs.recitations = sv.revs.recitations;
  // m4a and other non-MP3 files: make a light MP3 copy so the site can cut any ayah from it instantly.
  if (rawBytes) { try { await makeFast(track, rawBytes, onStatus); } catch (e) { console.warn('fast copy', e); } }
  // a VBR MP3 (most long recordings): an exact constant-bitrate copy for playback, so the mushaf's follow mode and «سور هذه
  // التلاوة» stay on the right ayah when it is started in the middle
  else if (t.mp3 && t.vbr) { try { await makeFast(track, null, onStatus, true); } catch (e) { console.warn('exact copy', e); } }
  r.changed = Number(track.surahNumber) !== s ? Number(track.surahNumber) || -1 : 0;
  // keep the dashboard's copy in step, so a later save does not undo the classification
  const own = (track.tags || []).filter(x => !(track.autoTags || []).includes(x));
  Object.assign(track, { surahNumber: s, surah: SURAHS[s - 1], tags: [...new Set([...own, ...tags])], autoTags: tags, durationSec: track.durationSec || durationSec }, setTitle ? { title: setTitle } : {});
  if (setTitle) delete track._autoTitle;
  const live = (D.content.recitations || []).find(x => x.id === track.id); if (live && live !== track) { Object.assign(live, { surahNumber: s, surah: SURAHS[s - 1], tags: track.tags, autoTags: tags, durationSec: track.durationSec }, setTitle ? { title: setTitle } : {}); if (setTitle) delete live._autoTitle; }
  return r;
}
/* ---------- fast MP3 copy (32 kHz mono 96 kbps, encoded here with LAME in a background worker) */
const lameUrl = () => new URL(String((B.D && B.D.env && B.D.env.theme) || '').replace(/\/?$/, '/') + 'assets/vendor/lame.min.js', location.href).href; // shipped with the theme (no CDN)
async function encodeMp3(pcm16, sr, onPct, kbps = 96) {
  const code = `importScripts('${lameUrl()}');onmessage=e=>{const{pcm,sr}=e.data,enc=new lamejs.Mp3Encoder(1,sr,e.data.kbps||96),out=[],B=1152*40;for(let i=0;i<pcm.length;i+=B){const b=enc.encodeBuffer(pcm.subarray(i,i+B));if(b.length)out.push(b);if(i%(B*25)===0)postMessage({p:i/pcm.length});}out.push(enc.flush());postMessage({done:new Blob(out,{type:'audio/mpeg'})});};`;
  const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  try {
    return await new Promise((res, rej) => { w.onmessage = e => { if (e.data.done) res(e.data.done); else onPct(e.data.p); }; w.onerror = e => rej(new Error(e.message || 'encoder')); w.postMessage({ pcm: pcm16, sr, kbps }, [pcm16.buffer]); });
  } finally { w.terminate(); }
}
/** play = the exact playback copy of a VBR MP3 (128 kbps; the site and the app play it so any start point is exact). */
async function makeFast(track, bytes, onStatus = () => {}, play = false) {
  if (!bytes) {
    onStatus('تنزيل ملف التلاوة…');
    const t = (await api('track_scan', { query: { id: track.id } })).scan;
    try { const r = await fetch(t.url); if (r.ok) bytes = await r.arrayBuffer(); } catch { }
    if (!bytes) {
      const total = t.size, out = new Uint8Array(total), CH = 8 << 20;
      for (let o = 0; o < total; o += CH) {
        const u = new URL(window.BZD.ajax, location.href); Object.entries({ action: 'bz', do: 'track_bytes', id: track.id, from: o, to: Math.min(total, o + CH) - 1 }).forEach(([k, v]) => u.searchParams.set(k, v));
        const r = await fetch(u, { credentials: 'same-origin', headers: { 'X-BZ-CSRF': D.csrf } }); if (!r.ok) throw Object.assign(new Error('audio_unavailable'), { code: 'audio_unavailable' });
        out.set(new Uint8Array(await r.arrayBuffer()), o);
      }
      bytes = out.buffer;
    }
  }
  onStatus('تجهيز نسخة سريعة للتشغيل…');
  const SR = 32000, ctx = new OfflineAudioContext(1, 2, SR);
  const ab = await new Promise((res, rej) => ctx.decodeAudioData(bytes, res, rej));
  const n = ab.length, pcm = new Int16Array(n), chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
  for (let i = 0; i < n; i++) { let v = 0; for (const d of chs) v += d[i]; v /= chs.length; pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767))); }
  const blob = await encodeMp3(pcm, SR, p => onStatus(`${play ? 'تجهيز نسخة التشغيل الدقيقة' : 'تجهيز نسخة سريعة للتشغيل'}… ${Math.round(p * 100)}٪`), play ? 128 : 96);
  onStatus(play ? 'رفع نسخة التشغيل الدقيقة…' : 'رفع النسخة السريعة…');
  const fd = new FormData(); fd.append('file', blob, track.id + '.mp3');
  await api('track_fast_save', { method: 'POST', query: { id: track.id, play: play ? 1 : 0 }, form: fd });
}
B.analyzeTrack = analyzeTrack; B.progressPanel = (...a) => progressPanel(...a);
/** A recording the host refuses (WebM / Opus named «.mp3», as downloads often are) made a real MP3 here, before its upload:
 *  mono 44.1 kHz 128 kbps (a voice recitation, as clear as the original). */
B.toMp3 = async (file, onPct = () => {}) => {
  const SR = 44100, ctx = new OfflineAudioContext(1, 2, SR);
  onPct(0, 'decode');
  const buf = await file.arrayBuffer();
  const ab = await new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej));
  const n = ab.length, pcm = new Int16Array(n), chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
  for (let i = 0; i < n; i++) { let v = 0; for (const d of chs) v += d[i]; v /= chs.length; pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767))); }
  const blob = await encodeMp3(pcm, SR, p => onPct(p, 'encode'), 128);
  return new File([blob], file.name.replace(/\.[a-z0-9]{2,5}$/i, '') + '.mp3', { type: 'audio/mpeg' });
};

/**
 * «أذان الصلوات من أذان الفجر»: a fajr adhan becomes the adhan of the other four prayers by cutting out its two
 * «الصلاة خير من النوم». The phrases are found by the pauses between them (the last four are «الصلاة خير من النوم» ×2,
 * «الله أكبر الله أكبر», «لا إله إلا الله»); the cut is shown on the waveform, can be moved and heard, and the result is
 * encoded here (MP3, mono 44.1 kHz 128 kbps) and returned for upload. Nothing changes until «إنشاء ورفع».
 */
B.fajrCut = async (box, src, onDone) => {
  const SR = 44100;
  box.innerHTML = `<div class="fc-wait">تحميل أذان الفجر وتحليله…</div>`;
  let ab;
  try {
    const r = await fetch(src); if (!r.ok) throw new Error('fetch');
    const bytes = await r.arrayBuffer();
    ab = await new Promise((res, rej) => new OfflineAudioContext(1, 2, SR).decodeAudioData(bytes, res, rej));
  } catch (e) { box.innerHTML = `<div class="fc-err">تعذّر تحميل الملف أو قراءته.</div>`; return; }
  const n = ab.length, mono = new Float32Array(n), chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
  for (let i = 0; i < n; i++) { let v = 0; for (const d of chs) v += d[i]; mono[i] = v / chs.length; }
  const dur = n / SR;
  // loudness every 20 ms
  const W = Math.round(SR * 0.02), env = []; for (let i = 0; i < n; i += W) { let q = 0; const e = Math.min(n, i + W); for (let j = i; j < e; j++) q += mono[j] * mono[j]; env.push(Math.sqrt(q / Math.max(1, e - i))); }
  const sorted = [...env].sort((a, b) => a - b), pct = q => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  const floor = pct(0.15), top = pct(0.95), thr = floor + (top - floor) * 0.12;
  // phrases: loud runs, pauses of ≥ 0.35 s between them
  const segs = []; let st = -1, quiet = 0;
  env.forEach((v, k) => {
    if (v > thr) { if (st < 0) st = k; quiet = 0; }
    else if (st >= 0) { quiet++; if (quiet * 0.02 >= 0.35) { const end = k - quiet + 1; if ((end - st) * 0.02 >= 0.4) segs.push([st * 0.02, end * 0.02]); st = -1; quiet = 0; } }
  });
  if (st >= 0) segs.push([st * 0.02, env.length * 0.02]);
  // a breath or a click between two phrases is not a phrase: shorter than a third of the usual phrase, it is left out
  { const L = segs.map(([a, b]) => b - a).sort((x, y) => x - y), med = L[Math.floor(L.length / 2)] || 0;
    for (let k = segs.length - 1; k >= 0; k--) if (segs[k][1] - segs[k][0] < Math.max(0.4, med * 0.3)) segs.splice(k, 1); }
  const bounds = [0, ...segs.slice(1).map((sg, k) => (segs[k][1] + sg[0]) / 2), dur];   // the middle of every pause
  let from, to;
  if (segs.length >= 5) { const m = segs.length; from = (segs[m - 5][1] + segs[m - 4][0]) / 2; to = (segs[m - 3][1] + segs[m - 2][0]) / 2; }
  else { from = dur * 0.6; to = dur * 0.8; }
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  box.innerHTML = `<div class="fc">
    <p class="fc-help">${segs.length >= 5 ? 'حُدّد تلقائيًا موضع «الصلاة خير من النوم» (مرتين) بالأحمر. استمع للتأكد، وحرّك البداية أو النهاية إن احتجت.' : 'لم تُعرف المقاطع بوضوح — حدّد بنفسك موضع «الصلاة خير من النوم» (مرتين) بالأحمر.'}</p>
    <canvas class="fc-wave" height="90"></canvas>
    <div class="fc-row"><label>بداية الحذف <b data-v="from"></b></label><button type="button" class="btn sm" data-n="from:-1">‹ مقطع</button><button type="button" class="btn sm" data-n="from:-0.1">−٠٫١</button><button type="button" class="btn sm" data-n="from:0.1">+٠٫١</button><button type="button" class="btn sm" data-n="from:1">مقطع ›</button></div>
    <div class="fc-row"><label>نهاية الحذف <b data-v="to"></b></label><button type="button" class="btn sm" data-n="to:-1">‹ مقطع</button><button type="button" class="btn sm" data-n="to:-0.1">−٠٫١</button><button type="button" class="btn sm" data-n="to:0.1">+٠٫١</button><button type="button" class="btn sm" data-n="to:1">مقطع ›</button></div>
    <div class="fc-row"><button type="button" class="btn sm" data-p="cut">اسمع الجزء المحذوف</button><button type="button" class="btn sm" data-p="join">اسمع موضع الوصل</button><button type="button" class="btn sm" data-p="all">اسمع الأذان الناتج كاملًا</button><button type="button" class="btn sm" data-p="stop">إيقاف</button></div>
    <div class="fc-row end"><button type="button" class="btn" data-x="cancel">إلغاء</button><button type="button" class="btn primary" data-x="make">إنشاء ورفع</button></div>
    <div class="fc-status"></div></div>`;
  const cv = box.querySelector('.fc-wave'), st2 = box.querySelector('.fc-status');
  const draw = () => {
    const w = cv.width = cv.clientWidth * (devicePixelRatio || 1), h = cv.height = 90 * (devicePixelRatio || 1), g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(box), ink = css.getPropertyValue('--gold').trim() || '#c9a24a';
    g.fillStyle = 'rgba(220,60,60,.18)'; g.fillRect(from / dur * w, 0, (to - from) / dur * w, h);
    segs.forEach(([a, b]) => { g.fillStyle = 'rgba(128,128,128,.10)'; g.fillRect(a / dur * w, h - 6, (b - a) / dur * w, 6); });
    g.fillStyle = ink; const mx = top || 1;
    for (let x = 0; x < w; x++) { const k = Math.floor(x / w * env.length), v = Math.min(1, env[k] / mx); const bh = Math.max(1, v * (h - 10)); g.fillRect(x, (h - 6 - bh) / 2, 1, bh); }
    g.fillStyle = '#d33'; [from, to].forEach(t => g.fillRect(t / dur * w - 1, 0, 2, h));
    box.querySelector('[data-v="from"]').textContent = fmt(from); box.querySelector('[data-v="to"]').textContent = fmt(to);
  };
  draw(); window.addEventListener('resize', draw, { passive: true });
  cv.onclick = e => { const r = cv.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * dur; if (Math.abs(t - from) < Math.abs(t - to)) from = Math.min(t, to - 0.2); else to = Math.max(t, from + 0.2); draw(); };
  box.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
    const [k, d] = b.dataset.n.split(':'), step = Number(d), cur = k === 'from' ? from : to;
    let v = Math.abs(step) === 1 ? (step > 0 ? bounds.find(x => x > cur + 0.05) : [...bounds].reverse().find(x => x < cur - 0.05)) : cur + step;
    if (v == null) return; v = Math.max(0, Math.min(dur, v));
    if (k === 'from') from = Math.min(v, to - 0.2); else to = Math.max(v, from + 0.2); draw();
  });
  let ac = null, nodes = [];
  const stop = () => { nodes.forEach(x => { try { x.stop(); } catch { } }); nodes = []; };
  const play = parts => {
    stop(); ac = ac || new AudioContext(); const buf = ac.createBuffer(1, n, SR); buf.copyToChannel(mono, 0);
    let when = ac.currentTime + 0.05;
    parts.forEach(([a, b]) => { const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.start(when, a, Math.max(0, b - a)); nodes.push(s); when += b - a; });
  };
  box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const k = b.dataset.p;
    if (k === 'stop') stop();
    else if (k === 'cut') play([[from, to]]);
    else if (k === 'join') play([[Math.max(0, from - 5), from], [to, Math.min(dur, to + 5)]]);
    else play([[0, from], [to, dur]]);
  });
  box.querySelector('[data-x="cancel"]').onclick = () => { stop(); box.innerHTML = ''; onDone(null); };
  box.querySelector('[data-x="make"]').onclick = async () => {
    stop();
    const a = Math.round(from * SR), b = Math.round(to * SR), X = Math.round(SR * 0.04), len = a + (n - b);
    const out = new Int16Array(len);
    for (let i = 0; i < a; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(mono[i] * 32767)));
    for (let i = b; i < n; i++) out[a + i - b] = Math.max(-32768, Math.min(32767, Math.round(mono[i] * 32767)));
    for (let i = 0; i < X && a - X + i >= 0 && b + i < n; i++) {   // a short crossfade where the two parts meet
      const f = i / X, v = mono[a - X + i] * (1 - f) + mono[b - X + i] * f;
      if (a - X + i >= 0 && b - X + i >= 0) out[a - X + i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    box.querySelectorAll('button').forEach(x => x.disabled = true);
    try {
      const blob = await encodeMp3(out, SR, p => { st2.textContent = `تجهيز الأذان… ${Math.round(p * 100)}٪`; }, 128);
      const name = decodeURIComponent(String(src).split('/').pop().split('?')[0]).replace(/\.[a-z0-9]{2,5}$/i, '') + '-adhan.mp3';
      const j = await B.uploadFile(new File([blob], name, { type: 'audio/mpeg' }), 'audio', p => { st2.textContent = `رفع الأذان… ${Math.round(p * 100)}٪`; });
      box.innerHTML = ''; onDone(j.url);
    } catch (e) { st2.textContent = 'تعذّر الإنشاء أو الرفع — حاول مرة أخرى.'; box.querySelectorAll('button').forEach(x => x.disabled = false); }
  };
};

/** «سورة الجن ١–٢٨، ثم سورة المزمل ١–٢٠» */
const partsText = r => [{ surah: r.surah, ayahs: r.ayahs }, ...(r.extra || [])].map(x => `سورة ${SURAHS[x.surah - 1]}، الآيات ${x.ayahs[0][0]}–${x.ayahs[x.ayahs.length - 1][0]}`).join('، ثم ');
/** The surahs the admin says a recording has: «الجن، المزمل» / «72-73» / «الجزء 29» (empty = find them by ear). */
const normAr = x => String(x || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^سوره\s*/, '').trim();
const toEn = x => String(x).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function parseSurahs(txt) {
  const out = [], add = n => { if (n >= 1 && n <= 114 && !out.includes(n)) out.push(n); };
  // «3 - 87 - 97 - 112» / «آل عمران - الأعلى - القدر» / «3 87 97» / «الجن والمزمل»: a list (two items joined by a dash stay a range)
  const parts = [];
  for (let p of toEn(txt).replace(/\s+و(?=ال)/g, '،').split(/[،,؛;\n|/]+/)) {
    p = p.trim(); if (!p) continue;
    const bits = p.split(/\s*[-–—]\s*/).map(x => x.trim()).filter(Boolean);
    if (bits.length > 2) parts.push(...bits);
    else if (/^\d+(\s+\d+)+$/.test(p)) parts.push(...p.split(/\s+/));
    else parts.push(p);
  }
  for (let part of parts) {
    part = part.trim(); if (!part) continue;
    let m = part.match(/^(?:الجزء|جزء|ج)\s*(\d+)(?:\s*[-–إلى]+\s*(\d+))?$/);
    if (m) { const a = +m[1], b = +(m[2] || m[1]); for (let j = Math.min(a, b); j <= Math.max(a, b); j++) { if (j < 1 || j > 30) return null; const [s0, a0] = JUZ[j - 1], next = JUZ[j]; const s1 = next ? (next[1] === 1 ? next[0] - 1 : next[0]) : 114; for (let k = s0; k <= s1; k++) add(k); } continue; }
    m = part.match(/^(\d+)\s*(?:[-–]|إلى|الى)\s*(\d+)$/);
    if (m) { for (let k = Math.min(+m[1], +m[2]); k <= Math.max(+m[1], +m[2]); k++) add(k); continue; }
    if (/^\d+$/.test(part)) { if (+part < 1 || +part > 114) return null; add(+part); continue; }
    const byName = t => { const n = normAr(t); return SURAHS.findIndex(x => { const y = normAr(x); return y === n || y.replace(/^ال/, '') === n.replace(/^ال/, ''); }) + 1; };
    // «من الجن إلى المرسلات» / «الجن - المرسلات»
    m = part.replace(/^من\s+/, '').match(/^(.+?)\s*(?:\s[-–]\s|[-–]|\sإلى\s|\sالى\s)\s*(.+)$/);
    if (m && byName(m[1]) && byName(m[2])) { const a = byName(m[1]), b = byName(m[2]); for (let k = Math.min(a, b); k <= Math.max(a, b); k++) add(k); continue; }
    const i = byName(part);
    if (!i) return null; add(i);
  }
  return out;
}

/* ---------- read-along for uploaded recitations: status, queue, automatic analysis of new uploads */
const RD = { ix: null, busy: false, queue: [] };
const AUTO_KEY = 'bzAutoAnalyze';
const autoOn = () => { try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch { return true; } };
B.loadReadable = async (force = false) => {
  if (RD.ix && !force) return RD.ix;
  try { const u = new URL(window.BZD.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'data'); const j = await (await fetch(u, { cache: 'no-store' })).json(); RD.ix = j.readable || { sr: {}, tracks: {} }; } catch { RD.ix = RD.ix || { sr: {}, tracks: {} }; }
  return RD.ix;
};
const isReady = t => !!(RD.ix && RD.ix.tracks && RD.ix.tracks[t.id]);
const analyzable = t => !t.deletedAt && t.audio; // video recitations too (their sound copy): the clip maker shows each ayah as it is recited
B.readBtn = t => analyzable(t) ? `<button class="icon-btn ${isReady(t) ? 'ok' : ''}" data-a="read" title="${isReady(t) ? 'جاهزة لوضع القراءة والحفظ' : 'لم تُجهّز لوضع القراءة بعد'}">${icon('book')}</button>` : '';
B.readNotice = ts => {
  if (!RD.ix) return '';
  const todo = ts.filter(t => analyzable(t) && !isReady(t) && itemStatus(t)[0] !== 'trash');
  const slow = ts.filter(t => isReady(t) && RD.ix.tracks[t.id][3] === 1 && itemStatus(t)[0] !== 'trash');
  const gaps = gapTracks(ts);
  return `<div class="notice read-note" style="margin-bottom:14px"><div><b>وضع القراءة والحفظ:</b> ${todo.length ? `${todo.length} تلاوة لم تُحلَّل بعد. التحليل يتعرّف تلقائيًا على السورة والآيات من الصوت (حتى لو السورة مش متحددة أو التسجيل من صلاة)، ويملأ السورة والتصنيف، ويجعلها تظهر في «اقرأ واستمع» و«آية اليوم» والمقاطع.` : 'كل التلاوات جاهزة ✓'}${gaps.length ? `<br>${gaps.length} تلاوة فيها سورة لم يلتقطها التحليل (${gaps.map(t => `«${esc(t.title)}»: ${RD.ix.gaps[t.id].map(n => SURAHS[n - 1]).join('، ')}`).join(' — ')}) — إعادة تحليلها تبحث عنها.` : ''}</div>
    <div class="inline" style="gap:8px;flex-wrap:wrap">${todo.length ? `<button class="btn sm primary" id="rdAll">${icon('star')}تحليل ${todo.length} تلاوة</button>` : ''}${gaps.length ? `<button class="btn sm primary" id="rdGaps">${icon('star')}إعادة تحليل ${gaps.length} تلاوة</button>` : ''}${slow.length ? `<button class="btn sm" id="rdFast" title="ملفات m4a ونحوها: تُجهَّز لها نسخة MP3 خفيفة فتعمل الآيات فورًا">تسريع تشغيل ${slow.length} تلاوة</button>` : ''}<label class="switch"><input type="checkbox" id="rdAuto" ${autoOn() ? 'checked' : ''}><i></i>تحليل كل تلاوة جديدة تلقائيًا</label></div></div>`;
};
/** analysed recordings of several surahs with one missing between two that were heard (see bz_read_index) */
const gapTracks = ts => (RD.ix && RD.ix.gaps) ? ts.filter(t => RD.ix.gaps[t.id] && analyzable(t) && itemStatus(t)[0] !== 'trash') : [];
document.addEventListener('click', e => { if (e.target.closest('#rdGaps')) runTrackQueue(gapTracks(tracks())); });
document.addEventListener('click', e => {
  if (e.target.closest('#rdAll')) { const todo = tracks().filter(t => analyzable(t) && !isReady(t) && itemStatus(t)[0] !== 'trash'); runTrackQueue(todo); }
});
document.addEventListener('click', async e => {
  if (!e.target.closest('#rdFast') || RD.busy) return;
  const list = tracks().filter(t => isReady(t) && RD.ix.tracks[t.id][3] === 1 && itemStatus(t)[0] !== 'trash');
  RD.busy = true; let ok = 0, fail = 0, stop = false;
  const panel = progressPanel('تسريع تشغيل التلاوات', () => { stop = true; });
  for (const [i, t] of list.entries()) {
    if (stop) break;
    panel.sub(`«${t.title}» (${i + 1} من ${list.length})`);
    try { await makeFast(t, null, m => panel.stage(m)); ok++; } catch (err) { fail++; console.warn(err); toast(`${t.title}: ${msg(err)}`, 'bad', 6000); }
  }
  RD.busy = false; await B.loadReadable(true);
  panel.close(`جُهّزت ${ok} تلاوة${fail ? ` — تعذّر ${fail}` : ''}`, fail && !ok);
  if (D.route === 'recitations') B.route();
});
document.addEventListener('change', e => { if (e.target.id === 'rdAuto') { try { localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0'); } catch { } } });
async function runTrackQueue(list) {
  list.forEach(t => { if (!RD.queue.some(x => x.id === t.id)) RD.queue.push(t); });
  if (RD.busy) return; RD.busy = true;
  let ok = 0, fail = 0, fixed = 0, stop = false;
  const panel = progressPanel('تحليل التلاوات لوضع القراءة', () => { stop = true; });
  while (RD.queue.length && !stop) {
    const t = RD.queue.shift(), lbl = `«${t.title}» (${ok + fail + 1} من ${ok + fail + 1 + RD.queue.length})`;
    panel.sub(lbl);
    try { const r = await analyzeTrack(t, (p, k) => panel.stage(stageText(p, k), p), m => panel.stage(m), t._only || null); delete t._only; ok++; if (r.changed) fixed++; panel.sub(`${lbl} — ${partsText(r)}${r.changed > 0 ? ` (كانت مسجّلة ${SURAHS[r.changed - 1]} — صُحّحت)` : r.changed < 0 ? ' (حُدّدت السورة تلقائيًا)' : ''} ✓`); }
    catch (e) { fail++; console.warn(e); if (e.message === 'ai_unavailable') { panel.close('تعذّر تشغيل النموذج على هذا المتصفح — استخدم Google Chrome على كمبيوتر.', true); RD.busy = false; RD.queue = []; return; } toast(`${t.title}: ${msg(e)}`, 'bad', 6000); }
  }
  RD.busy = false; RD.queue = [];
  await B.loadReadable(true);
  panel.close(`حُلّلت ${ok} تلاوة${fixed ? ` — صُنّفت/صُحّحت سورة ${fixed} منها تلقائيًا` : ''}${fail ? ` — تعذّر ${fail}` : ''}`, fail && !ok);
  if (D.route === 'recitations') B.route();
}
B.onTrackSaved = (t, isNew) => { if (analyzable(t) && (isNew || !isReady(t)) && autoOn() && itemStatus(t)[0] !== 'trash') runTrackQueue([t]); };
B.onTracksAdded = list => { const todo = list.filter(t => analyzable(t) && autoOn()); if (todo.length) runTrackQueue(todo); };
B.readMenu = async t => {
  await B.loadReadable(true);
  const home = (D.env.home || '').replace(/\/$/, ''), ready = isReady(t);
  let tm = null; if (ready) { try { const u = new URL(window.BZD.ajax, location.href); u.searchParams.set('action', 'bz'); u.searchParams.set('do', 'track_times'); u.searchParams.set('id', t.id); tm = await (await fetch(u, { cache: 'no-store' })).json(); } catch { } }
  const ay = tm && tm.ok ? tm.ayahs : [];
  // every surah of the recording can be cut into a clip (a whole juz…), not only the first
  const clParts = tm && tm.ok ? [{ surah: tm.surah, ayahs: tm.ayahs }, ...(tm.extra || []).filter(x => x.surah && x.ayahs && x.ayahs.length)] : [];
  openModal({ title: `وضع القراءة — ${t.title}`, body: ready && ay.length ? `<p class="muted small">التلاوة من ${partsText({ surah: tm.surah, ayahs: ay, extra: (tm.extra || []).filter(x => x.ayahs && x.ayahs.length) })}.</p>
      <div class="quick" style="margin:12px 0"><a class="btn" href="${esc(home)}/read/track/${encodeURIComponent(t.id)}" target="_blank" rel="noopener">${icon('external')}فتح في «اقرأ واستمع»</a>${(RD.ix.play || {})[t.id] ? `<span class="badge ok" style="align-self:center">${icon('check')}نسخة تشغيل دقيقة جاهزة</span>` : `<button class="btn" type="button" id="rdExact" title="للتلاوات الطويلة: يجعل المتابعة في المصحف والانتقال بين السور دقيقًا عند البدء من منتصف التلاوة">${icon('wave')}تجهيز نسخة تشغيل دقيقة</button>`}</div>
      <h3 style="font-size:15px;margin:16px 0 8px">مقطع للسوشيال (تيك توك / ريلز / ستوري)</h3>
      <form class="form">${clParts.length > 1 ? `<div class="field full"><label>السورة</label><select id="clS">${clParts.map((p, i) => `<option value="${i}">سورة ${SURAHS[p.surah - 1]}</option>`).join('')}</select></div>` : ''}<div class="field"><label>من آية</label><select id="clF"></select></div>
      <div class="field"><label>إلى آية</label><select id="clT"></select></div></form>
      <p class="help small">يفتح صانع التصاميم بهذه الآيات وبصوت هذه التلاوة مع تتبّع الكلمات — اختر التصميم ثم «إنشاء فيديو».</p>` : `<p>${analyzable(t) ? 'هذه التلاوة لم تُحلَّل بعد. التحليل يتعرف تلقائيًا على السورة والآيات من الصوت ويصنّفها (يعمل على جهازك، ويُفضّل Chrome على كمبيوتر).' : 'أضف ملف الصوت أولًا.'}</p>`,
    foot: `${analyzable(t) ? `<div class="form" style="flex:1 1 100%;margin:0 0 6px"><div class="field full"><label for="rdOnly">السور التي في التلاوة <span class="muted small">(اختياري — اتركه فارغًا ليتعرّف عليها تلقائيًا)</span></label><input id="rdOnly" type="text" placeholder="مثل: الجن، المزمل — أو 3 - 87 - 97 — أو الجزء 29"></div></div>` : ''}${analyzable(t) ? `<button class="btn" id="rdGo">${icon('star')}${ready ? 'إعادة التحليل' : 'تحليل الآن'}</button>` : ''}<span class="grow"></span>${ready && ay.length ? `<button class="btn primary" id="clGo">${icon('external')}فتح صانع التصاميم</button>` : ''}<button class="btn" data-close>إغلاق</button>` });
  $('#rdGo') && ($('#rdGo').onclick = () => {
    const v = $('#rdOnly').value.trim(), only = v ? parseSurahs(v) : null;
    if (v && (!only || !only.length)) { toast('لم أتعرّف على السور — اكتب أسماءها أو أرقامها أو رقم الجزء', 'bad'); return; }
    if (only) t._only = only;
    closeModal(); runTrackQueue([t]);
  });
  $('#rdExact') && ($('#rdExact').onclick = async () => {
    const b = $('#rdExact'); b.disabled = true; const say = m => { b.textContent = m; };
    try {
      say('فحص ملف التلاوة…');
      const sc = (await api('track_scan', { query: { id: t.id } })).scan;
      if (!sc.mp3 || !sc.vbr) { say('هذه التلاوة دقيقة أصلًا — لا تحتاج نسخة'); toast('ملف هذه التلاوة يبدأ من أي مكان بدقة، لا حاجة لنسخة أخرى', 'ok'); return; }
      await makeFast(t, null, say, true);
      await B.loadReadable(true);
      say('تمت ✓'); toast('جُهّزت نسخة التشغيل الدقيقة — المتابعة في المصحف صارت مضبوطة من أي مكان', 'ok');
    } catch (e) { b.disabled = false; say('تجهيز نسخة تشغيل دقيقة'); toast(MSG[e.code] || 'تعذّر تجهيز النسخة — حاول مرة أخرى من Chrome على كمبيوتر', 'bad'); }
  });
  const clPart = () => clParts[Number(($('#clS') || {}).value || 0)] || clParts[0];
  const clFill = () => { const p = clPart(); if (!p || !$('#clF')) return; const o = p.ayahs.map(a => `<option value="${a[0]}">${a[0]}</option>`).join(''); $('#clF').innerHTML = o; $('#clT').innerHTML = o; $('#clT').selectedIndex = Math.min(p.ayahs.length - 1, 1); };
  clFill(); $('#clS') && ($('#clS').onchange = clFill);
  $('#clGo') && ($('#clGo').onclick = () => { let f = Number($('#clF').value), to = Number($('#clT').value); if (to < f) [f, to] = [to, f]; const p = clPart(), cid = p && p.surah !== tm.surah ? `${t.id}__s${p.surah}` : t.id; window.open(`${home}/maker?clip=${encodeURIComponent(cid)}&from=${f}&to=${to}`, '_blank', 'noopener'); });
};
const GOOD = ['auto', 'ai', 'mp3quran', 'manual'];
/** A clear, always-visible progress card for long jobs (model download, listening to surahs). */
function progressPanel(title, onStop) {
  document.querySelector('.ai-panel')?.remove();
  const el = document.createElement('div'); el.className = 'ai-panel'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="ai-top"><b>${esc(title)}</b>${onStop ? '<button class="btn sm" data-stop>إيقاف</button>' : ''}</div><div class="ai-stage">جارٍ البدء…</div><div class="ai-bar"><i></i></div><div class="ai-sub muted small"></div>`;
  document.body.appendChild(el);
  const warn = e => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', warn);
  if (onStop) el.querySelector('[data-stop]').onclick = () => { onStop(); el.querySelector('.ai-sub').textContent = 'سيتوقف بعد السورة الحالية…'; };
  const api = {
    stage(t, frac) { el.querySelector('.ai-stage').textContent = t; if (frac != null) el.querySelector('.ai-bar i').style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; },
    sub(t) { el.querySelector('.ai-sub').textContent = t; },
    close(msgText, bad) { window.removeEventListener('beforeunload', warn); if (msgText) { el.classList.toggle('bad', !!bad); api.stage(msgText, bad ? null : 1); el.querySelector('[data-stop]')?.remove(); const x = document.createElement('button'); x.className = 'btn sm'; x.textContent = 'إغلاق'; x.onclick = () => el.remove(); el.querySelector('.ai-top').appendChild(x); if (!bad) setTimeout(() => el.remove(), 8000); } else el.remove(); },
  };
  return api;
}
/** Readable stage text for analyzeSurah progress. */
const stageText = (p, k) => k === 'ai' ? `الاستماع للتلاوة والتعرّف على الآيات… ${Math.round(p * 100)}%` : `تنزيل الصوت وتحليله… ${Math.round(p * 100)}%`;
const TS = { rec: 'badr', stop: false, running: false };
PAGES.timing = async el => {
  const j = await api('timing_status');
  const recs = j.reciters, counts = j.counts;
  if (!recs.find(r => r.id === TS.rec)) TS.rec = recs[0].id;
  const r = recs.find(x => x.id === TS.rec), done = r.surahs || {};
  // a recording of some surahs only: the others are not counted or prepared
  const has = s => !(r.only && r.only.length) || r.only.includes(s), total = r.only && r.only.length ? r.only.length : 114;
  const nDone = Object.entries(done).filter(([s, d]) => has(Number(s)) && GOOD.includes(d.src)).length;
  topActions(`<button class="btn" id="tAdd">${icon('plus')}<span>قارئ آخر من mp3quran</span></button>`);
  el.innerHTML = `<div class="notice" style="margin-bottom:14px">قرّاء المصاحف الكاملة (ملف لكل سورة) يظهرون هنا تلقائيًا، وكل قارئ تضيفه في «المصاحف الكاملة» من mp3quran أو روابط ملفات يُضاف هنا وحده. يقطّع الموقع كل سورة إلى آيات ليعمل القارئ في «آية اليوم» و«صانع التصاميم»، وليتابع المصحف التلاوة آيةً آية — وعند اختيار أكثر من آية يُقتطع المقطع كاملًا متصلًا كما في التلاوة الأصلية. التجهيز يحدث تلقائيًا عند أول طلب لأي سورة، ويمكنك تجهيز الكل مسبقًا ومراجعة أي سورة وتعديل توقيت آياتها.</div>
    <div class="subtabs">${recs.map(x => `<button data-r="${esc(x.id)}" class="${x.id === TS.rec ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>
    <div class="card"><div class="card-head"><div><h2>${esc(r.name)}</h2><span class="hint" dir="ltr">${esc(r.base)}</span></div><span class="badge ${nDone >= total ? 'ok' : 'warn'}">${nDone} / ${total} سورة جاهزة</span>
      <div class="tools">${!r.builtin && !r.qf ? `<button class="icon-btn danger" id="tDel" title="حذف القارئ">${icon('trash')}</button>` : ''}</div></div>
      <div class="inline" style="gap:10px;flex-wrap:wrap;margin-bottom:14px"><button class="btn primary" id="tAll" ${nDone >= total ? 'disabled' : ''}>${icon('refresh')}${TS.running ? 'جارٍ التجهيز…' : 'تجهيز كل السور المتبقية'}</button><button class="btn" id="tAI" ${TS.running ? 'disabled' : ''}>${icon('star')}تدقيق كل السور بالذكاء الاصطناعي</button><button class="btn" id="tStop" ${TS.running ? '' : 'hidden'}>إيقاف</button><span class="muted small" id="tProg"></span></div>
      <div class="notice small" style="margin-bottom:12px"><b>التدقيق بالذكاء الاصطناعي</b> يستمع للتلاوة بنموذج مدرّب على تلاوة القرآن ويحدد أين تبدأ كل آية فعلًا من كلماتها — وليس من الوقفات فقط — فيصحح الأماكن التي تتشابه فيها الوقفات. يعمل على جهازك أنت: يُفضّل كمبيوتر بمتصفح Chrome، وأول مرة يُنزَّل النموذج (حوالي 240 ميجابايت) ثم يُحفظ في المتصفح. السورة المتوسطة تأخذ دقائق، والقرآن كاملًا ساعات — يمكنك الإيقاف والمتابعة لاحقًا من حيث توقفت. اترك الصفحة مفتوحة أثناء العمل.</div>
      <div class="sr-grid" id="tGrid">${SURAHS.map((n, i) => { const d = done[i + 1]; if (!has(i + 1)) return `<span class="sr-cell na" title="غير موجودة في هذا المصحف"><b>${i + 1}</b>${n}</span>`; return `<button class="sr-cell ${d ? 'done ' + d.src : ''}" data-s="${i + 1}" title="${d ? ({ manual: 'معدّلة يدويًا', mp3quran: 'توقيت رسمي من mp3quran', auto: 'تقطيع دقيق', ai: 'مدققة بالذكاء الاصطناعي' })[d.src] || 'تقطيع مبدئي — يحتاج تجهيز دقيق' : 'لم تُجهّز بعد'}"><b>${i + 1}</b><span>${n}</span><small>${counts[i]} آية</small></button>`; }).join('')}</div>
      <div class="sr-legend small muted"><span><i class="done ai"></i>مدققة بالذكاء الاصطناعي</span><span><i class="done auto"></i>تقطيع دقيق</span><span><i class="done fast"></i>مبدئي (يحتاج تجهيز)</span><span><i class="done mp3quran"></i>توقيت رسمي</span><span><i class="done manual"></i>معدّلة يدويًا</span><span><i></i>لم تُجهّز</span></div></div>`;
  $('.subtabs').onclick = e => { const b = e.target.closest('[data-r]'); if (b && !TS.running) { TS.rec = b.dataset.r; B.route(); } };
  $('#tGrid').onclick = e => { const b = e.target.closest('[data-s]'); if (b && !TS.running) timingEditor(r, Number(b.dataset.s), counts[b.dataset.s - 1]); };
  $('#tAdd').onclick = () => addSurahReciter();
  $('#tDel') && ($('#tDel').onclick = async () => { if (await confirmBox(`حذف «${esc(r.name)}» من قائمة القرّاء؟`, { ok: 'حذف', danger: true }) && await save('site', s => { s.surahReciters = (s.surahReciters || []).filter(x => x.id !== r.id); }, 'حذف قارئ سور كاملة: ' + r.name, 'حُذف')) { TS.rec = 'badr'; B.route(); } });
  $('#tStop').onclick = () => { TS.stop = true; $('#tProg').textContent = 'سيتوقف بعد السورة الحالية…'; };
  const runAll = async ai => {
    TS.running = true; TS.stop = false; $('#tAll').disabled = true; $('#tAI').disabled = true; $('#tStop').hidden = false;
    const todo = SURAHS.map((_, i) => i + 1).filter(has).filter(s => ai ? !done[s] || !['ai', 'manual', 'mp3quran'].includes(done[s].src) : !done[s] || !GOOD.includes(done[s].src));
    let ok = 0, fail = 0, aiFail = false, lastErr = '';
    const panel = progressPanel(ai ? 'تدقيق السور بالذكاء الاصطناعي' : 'تجهيز السور', () => { TS.stop = true; });
    for (const s of todo) {
      if (TS.stop || D.route !== 'timing') break;
      const lbl = `سورة ${SURAHS[s - 1]} (${ok + fail + 1} من ${todo.length})`;
      $('#tProg').textContent = `${lbl}… تنزيل الملف`; panel.sub(lbl); panel.stage('تجهيز ملف السورة…', (ok + fail) / todo.length);
      const cell = $(`.sr-cell[data-s="${s}"]`); cell && cell.classList.add('busy');
      try {
        await analyzeSurah(r, s, (p, k) => { $('#tProg').textContent = `${lbl} — ${stageText(p, k)}`; panel.stage(stageText(p, k), (ok + fail + p) / todo.length); }, { ai, onStatus: m => { $('#tProg').textContent = m; panel.stage(m); } });
        ok++; done[s] = { src: ai ? 'ai' : 'auto' }; cell && (cell.className = 'sr-cell done ' + (ai ? 'ai' : 'auto'));
      } catch (e) {
        fail++; console.warn(e); lastErr = e.message === 'ai_unavailable' ? '' : msg(e);
        if (e.message === 'ai_unavailable') { aiFail = true; break; }
        if (e.code === 'audio_unavailable' && fail >= 3 && !ok) { toast(msg(e), 'bad', 6000); break; }
      }
      cell && cell.classList.remove('busy');
    }
    TS.running = false;
    panel.close(aiFail ? 'تعذّر تشغيل نموذج الذكاء الاصطناعي على هذا المتصفح — استخدم Google Chrome على كمبيوتر.' : `${ai ? 'دُققت' : 'جُهّزت'} ${ok} سورة${fail ? ` — تعذّر ${fail}${lastErr ? ` (${lastErr})` : ''}` : ''}`, aiFail || (fail && !ok));
    if (aiFail) toast('تعذّر تشغيل نموذج الذكاء الاصطناعي على هذا الجهاز/المتصفح — جرّب Google Chrome على كمبيوتر.', 'bad', 8000);
    else toast(`${ai ? 'دُققت' : 'جُهّزت'} ${ok} سورة${fail ? ` — تعذّر ${fail}` : ''}`, fail ? 'bad' : 'ok', 5000);
    if (D.route === 'timing') B.route();
  };
  $('#tAll').onclick = () => runAll(false);
  $('#tAI').onclick = async () => { if (await confirmBox('سيُنزَّل نموذج التعرّف على التلاوة (حوالي 240 ميجابايت، مرة واحدة) ثم تُدقَّق السور واحدة واحدة على جهازك. السور التي عدّلتها يدويًا لن تتغير. متابعة؟', { ok: 'ابدأ التدقيق' })) runAll(true); };
};
function addSurahReciter() {
  openModal({ title: 'إضافة قارئ (سور كاملة)', body: `<form class="form"><div class="field full"><label>اسم القارئ</label><input type="text" id="arN" maxlength="60" placeholder="مثال: عبدالله الموسى"></div>
    <div class="field full"><label>رابط مجلد السور</label><input type="url" id="arU" dir="ltr" placeholder="https://server6.mp3quran.net/reciter/"><span class="help">من صفحة القارئ على mp3quran.net: افتح أي سورة وانسخ رابط ملف MP3 ثم احذف اسم الملف (مثل 001.mp3) من آخره.</span></div></form>`,
    foot: '<button class="btn" data-close>إلغاء</button><button class="btn primary" id="arS">إضافة</button>' });
  $('#arS').onclick = () => busy($('#arS'), async () => {
    const name = $('#arN').value.trim(); let base = $('#arU').value.trim().replace(/\d{3}\.mp3$/i, '');
    if (!name || !/^https:\/\//i.test(base)) { toast('اكتب الاسم ورابطًا يبدأ بـ https://', 'bad'); return; }
    if (!base.endsWith('/')) base += '/';
    const id = 'r' + Date.now().toString(36);
    if (await save('site', s => { s.surahReciters = [...(s.surahReciters || []), { id, name, base }]; }, 'إضافة قارئ سور كاملة: ' + name, 'أُضيف القارئ')) { closeModal(); TS.rec = id; B.route(); }
  });
}
async function timingEditor(r, s, count) {
  openModal({ title: `${r.name} — سورة ${SURAHS[s - 1]}`, size: 'lg', body: '<div class="empty"><span class="spin"></span><p class="muted small">جارٍ تجهيز السورة… السور الطويلة قد تأخذ دقيقة في أول مرة.</p></div>' });
  let t, text = [];
  try { t = (await api('timing_get', { query: { id: r.id, s } })).timing; }
  catch (e) { $('#modalBody').innerHTML = `<div class="notice bad">${esc(msg(e))}</div>`; return; }
  try { const q = await api('quran_surah', { query: { surah: s } }); text = q.data.ayahs.map(a => a.text); } catch { }
  const ay = clone(t.ayahs);
  if (!GOOD.includes(t.src)) {
    $('#modalBody').innerHTML = '<div class="empty"><span class="spin"></span><p class="muted small" id="tmP">جارٍ التقطيع الدقيق… 0%</p></div>';
    try { await analyzeSurah(r, s, p => { const x = $('#tmP'); if (x) x.textContent = `جارٍ التقطيع الدقيق… ${Math.round(p * 100)}%`; }); return timingEditor(r, s, count); }
    catch (e) { console.warn(e); toast('تعذّر التقطيع الدقيق — يُعرض التقطيع المبدئي', 'bad'); }
  }
  const srcLbl = { auto: 'تقطيع دقيق تلقائي', ai: 'مدقق بالذكاء الاصطناعي', mp3quran: 'توقيت رسمي من mp3quran', manual: 'معدّل يدويًا', fast: 'تقطيع مبدئي' }[t.src] || t.src;
  const weak = new Set(t.weak || []);
  $('#modalBody').innerHTML = `<div class="tm-head"><audio id="tmA" controls preload="metadata" src="${esc(t.url)}"></audio>
      <div class="inline small muted" style="gap:12px;flex-wrap:wrap"><span class="badge">${srcLbl}</span><span>المدة ${mmss(t.duration)}</span><label class="switch"><input type="checkbox" id="tmFollow" checked><i></i>إبراز الآية الحالية</label></div>
      ${(t.repeats || []).length ? `<div class="notice small">الشيخ كرّر أو رجع يقرأ بعد الآيات: ${t.repeats.join('، ')} — كل آية مقطوعة على أول قراءة كاملة لها، والتكرار مش داخل في القص.</div>` : ''}
      ${weak.size ? `<div class="notice warn small">راجع الآيات المعلَّمة باللون البرتقالي (${[...weak].join('، ')}): لم يكن النموذج متأكدًا منها.</div>` : ''}
      <div class="notice small">للتصحيح السريع: شغّل السورة، وعند بداية أي آية اضغط <b>«تبدأ هنا»</b> في صفّها (أو زر <b>«الآية التالية تبدأ الآن»</b> أثناء الاستماع). زر ▶ يسمعك الآية وحدها كما ستظهر في الموقع.</div>
      <button class="btn" id="tmTap">${icon('next')}الآية التالية تبدأ الآن</button></div>
    <div class="tm-list" id="tmL">${ay.map((a, i) => `<div class="tm-row ${weak.has(i + 1) ? 'weak' : ''}" data-i="${i}"><b>${i + 1}</b><span class="tm-txt">${esc((text[i] || '').split(/\s+/).slice(0, 9).join(' '))}${(text[i] || '').split(/\s+/).length > 9 ? '…' : ''}</span>
      <button type="button" class="icon-btn" data-a="play" title="سماع الآية">${icon('play')}</button>
      <label>من<input type="text" data-f="0" value="${mmss(a[0])}" dir="ltr"></label><button type="button" class="btn sm" data-a="here0" title="بداية الآية = الوقت الحالي في المشغل">تبدأ هنا</button>
      <label>إلى<input type="text" data-f="1" value="${mmss(a[1])}" dir="ltr"></label><button type="button" class="btn sm" data-a="here1" title="نهاية الآية = الوقت الحالي">تنتهي هنا</button></div>`).join('')}</div>`;
  $('#modalFoot').innerHTML = `<button class="btn" id="tmAI" title="يستمع للتلاوة ويحدد بداية كل آية من كلماتها">${icon('star')}تدقيق بالذكاء الاصطناعي</button><button class="btn" id="tmRe" title="يحذف التعديلات ويعيد التقطيع">${icon('refresh')}إعادة التقطيع التلقائي</button><span class="grow"></span><button class="btn" data-close>إغلاق</button><button class="btn primary" id="tmSave">حفظ التوقيت</button>`;
  const au = $('#tmA'), L = $('#tmL');
  let stopAt = 0, cur = -1;
  const rowVal = (i, k) => { const v = parseMmss($(`.tm-row[data-i="${i}"] [data-f="${k}"]`, L).value); return Number.isFinite(v) ? v : ay[i][k]; };
  const setVal = (i, k, ms) => { ms = Math.max(0, Math.round(ms)); ay[i][k] = ms; const inp = $(`.tm-row[data-i="${i}"] [data-f="${k}"]`, L); if (inp) { inp.value = mmss(ms); inp.classList.add('changed'); } };
  L.addEventListener('change', e => { const inp = e.target.closest('[data-f]'); if (!inp) return; const i = Number(inp.closest('.tm-row').dataset.i), v = parseMmss(inp.value); if (Number.isFinite(v)) { ay[i][Number(inp.dataset.f)] = v; inp.classList.add('changed'); } else inp.value = mmss(ay[i][inp.dataset.f]); });
  L.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = Number(b.closest('.tm-row').dataset.i), now = au.currentTime * 1000;
    if (b.dataset.a === 'play') { au.currentTime = rowVal(i, 0) / 1000; stopAt = rowVal(i, 1) / 1000; au.play(); }
    else if (b.dataset.a === 'here0') { setVal(i, 0, now - 120); if (i > 0 && ay[i - 1][1] > now + 400) setVal(i - 1, 1, now + 250); }
    else if (b.dataset.a === 'here1') setVal(i, 1, now);
  });
  $('#tmTap').onclick = () => {
    const now = au.currentTime * 1000; let i = ay.findIndex(a => a[0] > now - 150); if (i < 0) return;
    if (cur >= 0 && cur + 1 < ay.length) i = cur + 1;
    setVal(i, 0, now - 120); if (i > 0) setVal(i - 1, 1, now + 250);
    $(`.tm-row[data-i="${i}"]`, L).scrollIntoView({ block: 'nearest' });
  };
  au.ontimeupdate = () => {
    const ms = au.currentTime * 1000;
    if (stopAt && au.currentTime >= stopAt) { au.pause(); stopAt = 0; }
    if (!$('#tmFollow').checked) return;
    const i = ay.reduce((k, a, j) => (ms >= a[0] ? j : k), -1);
    if (i !== cur) { cur = i; $$('.tm-row', L).forEach(x => x.classList.toggle('on', Number(x.dataset.i) === i)); const row = $(`.tm-row[data-i="${i}"]`, L); row && !au.paused && row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };
  au.onplay = () => { if (!stopAt) { /* free listening */ } };
  $('#tmSave').onclick = () => busy($('#tmSave'), async () => {
    for (let i = 0; i < ay.length; i++) if (!(ay[i][1] > ay[i][0])) { toast(`نهاية الآية ${i + 1} يجب أن تكون بعد بدايتها`, 'bad'); return; }
    try { const j = await api('timing_save', { form: { id: r.id, s, ayahs: JSON.stringify(ay) } }); toast(j.changed.length ? `حُفظ توقيت ${j.changed.length} آية` : 'لا تغييرات'); $$('.changed', L).forEach(x => x.classList.remove('changed')); }
    catch (e) { toast(msg(e), 'bad'); }
  });
  $('#tmRe').onclick = async () => {
    if (!(await confirmBox('إعادة تقطيع السورة تلقائيًا؟ ستُلغى أي تعديلات يدوية عليها.', { ok: 'إعادة التقطيع', danger: true }))) return;
    try { $('#modalBody').innerHTML = '<div class="empty"><span class="spin"></span><p class="muted small" id="tmP"></p></div>'; await analyzeSurah(r, s, p => { const x = $('#tmP'); if (x) x.textContent = `جارٍ التقطيع… ${Math.round(p * 100)}%`; }); toast('أُعيد التقطيع'); timingEditor(r, s, count); }
    catch (e) { toast(msg(e), 'bad'); closeModal(); }
  };
  $('#tmAI').onclick = async () => {
    au.pause();
    // Close the editor first (a confirmation dialog would replace it anyway), then show a progress card.
    closeModal();
    if (t.src === 'manual' && !(await confirmBox('ستُستبدل تعديلاتك اليدوية على هذه السورة بنتيجة التدقيق. متابعة؟', { ok: 'تدقيق' }))) return;
    const panel = progressPanel(`تدقيق سورة ${SURAHS[s - 1]} بالذكاء الاصطناعي`);
    try {
      const res = await analyzeSurah(r, s, (p, k) => panel.stage(stageText(p, k), p), { ai: true, onStatus: m => panel.stage(m) });
      panel.close(res.weak.length ? `تم التدقيق — راجع ${res.weak.length} آية معلَّمة بالبرتقالي` : 'تم التدقيق ✓');
      timingEditor(r, s, count);
    } catch (e) {
      console.warn(e);
      panel.close(e.message === 'ai_unavailable' ? 'تعذّر تشغيل النموذج على هذا المتصفح — استخدم Google Chrome على كمبيوتر.' : `تعذّر التدقيق: ${msg(e)}`, true);
    }
  };
  afterModal(() => { au.pause(); if (D.route === 'timing') B.route(); });
}

/* ================================================================== publishing calendar */
const CAL = { y: new Date().getFullYear(), m: new Date().getMonth() };
const KINDS = { track: ['تلاوة', 'recitations'], notice: ['تنبيه', 'notices'], fiqh: ['درس', 'fiqh'], event: ['مناسبة', 'notices'] };
function calItems() {
  const out = [], live = x => !x.deletedAt;
  const when = x => x.publishAt || x.createdAt || '';
  tracks().filter(live).forEach(x => out.push({ kind: 'track', x, at: when(x), title: x.title }));
  (D.content.notices || []).filter(live).forEach(x => out.push({ kind: 'notice', x, at: when(x), title: x.title }));
  (D.content.fiqh || []).filter(live).forEach(x => out.push({ kind: 'fiqh', x, at: when(x), title: x.title }));
  (D.content.events || []).filter(live).forEach(x => out.push({ kind: 'event', x, at: x.date ? x.date + 'T12:00:00' : '', title: x.title }));
  return out.filter(i => i.at && !isNaN(new Date(i.at)));
}
PAGES.calendar = el => {
  const first = new Date(CAL.y, CAL.m, 1), startDow = (first.getDay() + 1) % 7; // week starts Saturday
  const days = new Date(CAL.y, CAL.m + 1, 0).getDate(), today = new Date();
  const monthName = first.toLocaleDateString('ar', { month: 'long', year: 'numeric' });
  let hijri = ''; try { hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { month: 'long', year: 'numeric' }).format(new Date(CAL.y, CAL.m, 15)); } catch { }
  const byDay = {};
  calItems().forEach(i => { const d = new Date(i.at); if (d.getFullYear() === CAL.y && d.getMonth() === CAL.m) (byDay[d.getDate()] = byDay[d.getDate()] || []).push(i); });
  const now = Date.now(), sched = calItems().filter(i => new Date(i.at) > now && i.kind !== 'event').sort((a, b) => a.at.localeCompare(b.at));
  topActions(`<button class="btn" id="cPrev" aria-label="الشهر السابق">${icon('chev-r')}</button><button class="btn" id="cToday">اليوم</button><button class="btn" id="cNext" aria-label="الشهر التالي">${icon('chev-l')}</button>`);
  const cell = d => {
    const items = (byDay[d] || []).sort((a, b) => a.at.localeCompare(b.at));
    const isT = d === today.getDate() && CAL.m === today.getMonth() && CAL.y === today.getFullYear();
    return `<div class="cal-day ${isT ? 'today' : ''}" data-d="${d}"><div class="cal-num"><b>${d}</b><button class="icon-btn sm" data-add="${d}" title="إضافة في هذا اليوم" aria-label="إضافة">${icon('plus')}</button></div>
      ${items.slice(0, 4).map(i => { const fut = new Date(i.at) > now && i.kind !== 'event'; const st = i.kind === 'event' ? '' : itemStatus(i.x)[0]; return `<button class="cal-it k-${i.kind} ${fut ? 'future' : ''} ${st === 'draft' || st === 'pending' ? 'draft' : ''}" data-k="${i.kind}" data-id="${esc(i.x.id)}" title="${esc(KINDS[i.kind][0] + ': ' + i.title)}">${i.kind !== 'event' ? `<small>${new Date(i.at).toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' })}</small>` : ''}${esc(i.title)}</button>`; }).join('')}
      ${items.length > 4 ? `<button class="cal-more" data-more="${d}">+${items.length - 4} أخرى</button>` : ''}</div>`;
  };
  el.innerHTML = `<div class="cal-wrap"><div class="card"><div class="card-head"><div><h2>${monthName}</h2>${hijri ? `<span class="hint">${hijri}</span>` : ''}</div>
      <div class="cal-legend small">${Object.entries(KINDS).map(([k, [l]]) => `<span><i class="k-${k}"></i>${l}</span>`).join('')}<span><i class="future"></i>مجدول</span></div></div>
      <div class="cal-grid">${['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'].map(x => `<div class="cal-dow">${x}</div>`).join('')}${'<div class="cal-day empty"></div>'.repeat(startDow)}${Array.from({ length: days }, (_, i) => cell(i + 1)).join('')}</div></div>
    <div class="card"><div class="card-head"><h2>القادم المجدول</h2><span class="badge">${sched.length}</span></div>${sched.length ? `<div class="cal-up">${sched.slice(0, 12).map(i => `<button data-k="${i.kind}" data-id="${esc(i.x.id)}"><i class="k-${i.kind}"></i><span><b>${esc(i.title)}</b><small>${KINDS[i.kind][0]} — ${fmtDate(i.at, true)}</small></span></button>`).join('')}</div>` : '<p class="muted small">لا يوجد محتوى مجدول. اضغط + على أي يوم لجدولة تلاوة أو تنبيه أو درس؛ يُنشر تلقائيًا في موعده، ويُرسَل إشعار الجوال للتلاوات إن كان مفعّلًا.</p>'}</div></div>`;
  $('#cPrev').onclick = () => { CAL.m--; if (CAL.m < 0) { CAL.m = 11; CAL.y--; } B.route(); };
  $('#cNext').onclick = () => { CAL.m++; if (CAL.m > 11) { CAL.m = 0; CAL.y++; } B.route(); };
  $('#cToday').onclick = () => { CAL.y = today.getFullYear(); CAL.m = today.getMonth(); B.route(); };
  const openItem = (k, id) => {
    const pools = { track: D.content.recitations, notice: D.content.notices, fiqh: D.content.fiqh, event: D.content.events };
    const x = (pools[k] || []).find(y => String(y.id) === String(id)); if (!x) return;
    if (!can(KINDS[k][1])) { toast('ليس لديك صلاحية تعديل هذا النوع', 'bad'); return; }
    ({ track: B.trackForm, notice: B.noticeForm, fiqh: B.fiqhForm, event: B.eventForm })[k](x);
    afterModal(() => { if (D.route === 'calendar') B.route(); });
  };
  el.onclick = e => {
    const it = e.target.closest('[data-k][data-id]'); if (it) return openItem(it.dataset.k, it.dataset.id);
    const more = e.target.closest('[data-more]'); if (more) { const d = Number(more.dataset.more); openModal({ title: `${d} ${monthName}`, size: 'sm', body: `<div class="cal-up">${(byDay[d] || []).map(i => `<button data-k="${i.kind}" data-id="${esc(i.x.id)}"><i class="k-${i.kind}"></i><span><b>${esc(i.title)}</b><small>${KINDS[i.kind][0]}</small></span></button>`).join('')}</div>` }); $('#modalBody').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) { closeModal(); openItem(b.dataset.k, b.dataset.id); } }; return; }
    const add = e.target.closest('[data-add]'); if (add) addOnDay(Number(add.dataset.add));
  };
};
function addOnDay(d) {
  const at = new Date(CAL.y, CAL.m, d, 20, 0), iso = at.toISOString(), date = `${CAL.y}-${pad(CAL.m + 1)}-${pad(d)}`;
  const opts = [['track', 'تلاوة مجدولة', 'mic', 'recitations'], ['notice', 'تنبيه مجدول', 'bell', 'notices'], ['fiqh', 'درس فقه مجدول', 'scroll', 'fiqh'], ['event', 'مناسبة في الخط الزمني', 'clock', 'notices']].filter(o => can(o[3]));
  openModal({ title: `إضافة يوم ${at.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' })}`, size: 'sm', body: `<p class="muted small" style="margin-bottom:10px">يُضبط موعد النشر على الساعة 8 مساءً، ويمكنك تغييره داخل النموذج.</p><div class="cal-add">${opts.map(([k, l, ic]) => `<button class="btn" data-k="${k}">${icon(ic)}${l}</button>`).join('')}</div>` });
  $('#modalBody').onclick = e => {
    const b = e.target.closest('[data-k]'); if (!b) return; closeModal();
    const k = b.dataset.k;
    if (k === 'track') { if (!reciters().length) { toast('أضف قارئًا أولًا', 'bad'); return; } B.trackForm({ id: uid('track'), reciterId: D.ui.lastReciter || reciters()[0].id, title: '', surah: '', surahNumber: 0, audio: '', image: '', description: '', tags: [], status: can('publish') ? 'published' : 'draft', publishAt: iso, expireAt: '', featured: false, downloadable: true, order: 0, durationSec: 0, location: '' }, true); }
    else if (k === 'notice') B.noticeForm({ id: uid('notice'), title: '', body: '', link: '', status: 'published', active: true, publishAt: iso, expireAt: '', createdAt: new Date().toISOString() });
    else if (k === 'fiqh') B.fiqhForm({ id: uid('fiqh'), title: '', video: '', teacher: (D.content.fiqh || [])[0]?.teacher || '', status: 'published', active: true, order: 0, publishAt: iso });
    else B.eventForm({ id: uid('event'), title: '', body: '', date, image: '', link: '', status: 'published', active: true });
    afterModal(() => { if (D.route === 'calendar') B.route(); });
  };
}

/* ================================================================== «عن الشيخ» */
PAGES.about = el => {
  const ab = clone(D.content.site.about || {}); ab.milestones = ab.milestones || []; ab.gallery = ab.gallery || [];
  const home = (D.env.home || '').replace(/\/$/, '');
  topActions(`<a class="btn" href="${esc(home)}/about" target="_blank" rel="noopener">${icon('external')}<span>عرض الصفحة</span></a>`);
  const msRow = (m = {}) => `<div class="ms-row"><input type="text" class="ms-y" value="${esc(m.year || '')}" placeholder="1440هـ" maxlength="20"><input type="text" class="ms-t" value="${esc(m.text || '')}" placeholder="مثال: إمامة التراويح في جامع…" maxlength="160"><button type="button" class="icon-btn danger" data-rm title="حذف">${icon('trash')}</button></div>`;
  const galHtml = () => ab.gallery.map((g, i) => `<div class="gal-it"><img src="${esc(mediaUrl(g))}" alt=""><button type="button" class="icon-btn danger" data-g="${i}" title="حذف">${icon('close')}</button></div>`).join('');
  el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>المحتوى</h2></div><form class="form" id="abF" onsubmit="return false">
      <div class="field"><label>عنوان الصفحة</label><input type="text" id="abT" value="${esc(ab.title || 'عن الشيخ')}" maxlength="60"></div>
      <div class="field"><label>الاسم كما يظهر</label><input type="text" id="abN" value="${esc(ab.name || '')}" maxlength="90"></div>
      <div class="field full"><label>تعريف مختصر (تحت الاسم)</label><textarea id="abI" rows="2" maxlength="300">${esc(ab.intro || '')}</textarea></div>
      <div class="field full"><label>السيرة</label><textarea id="abB" rows="10" placeholder="اكتب السيرة… اترك سطرًا فارغًا بين كل فقرة.">${esc(ab.bio || '')}</textarea><span class="help">اتركها فارغة لاستخدام نبذة القارئ المميز من صفحة القرّاء.</span></div>
      <div class="field full"><label>صورة الشيخ</label><div class="inline"><input type="text" id="abImgU" value="${esc(ab.image || '')}" dir="auto" placeholder="فارغ = صورة القارئ المميز"><label class="btn" style="position:relative">${icon('upload')}رفع<input type="file" accept="image/*" id="abImgF" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div></div>
    </form></div>
    <div class="grid" style="align-content:start"><div class="card"><div class="card-head"><h2>محطات</h2><span class="hint">تظهر بجانب السيرة</span></div><div id="abMs">${ab.milestones.map(msRow).join('')}</div><button type="button" class="btn sm" id="abMsAdd" style="margin-top:8px">${icon('plus')}إضافة محطة</button></div>
      <div class="card"><div class="card-head"><h2>معرض الصور</h2><label class="btn sm" style="position:relative">${icon('upload')}رفع صور<input type="file" accept="image/*" multiple id="abGF" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div><div class="progress" id="abGP" hidden><i></i></div><div class="gal" id="abGal">${galHtml()}</div>${ab.gallery.length ? '' : '<p class="muted small" id="abGEmpty">لا توجد صور بعد.</p>'}</div></div></div>
    <div class="form-actions sticky-save"><button class="btn primary" id="abSave">حفظ الصفحة</button></div>`;
  $('#abMsAdd').onclick = () => { $('#abMs').insertAdjacentHTML('beforeend', msRow()); $('#abMs .ms-row:last-child .ms-y').focus(); };
  $('#abMs').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) b.closest('.ms-row').remove(); };
  $('#abImgF').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const j = await uploadFile(f, 'image'); $('#abImgU').value = j.url; toast('رُفعت الصورة — اضغط حفظ'); } catch (er) { toast(errMsg(er), 'bad'); } };
  $('#abGal').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { ab.gallery.splice(Number(b.dataset.g), 1); $('#abGal').innerHTML = galHtml(); } };
  $('#abGF').onchange = async e => {
    const files = [...e.target.files]; const prog = $('#abGP'); prog.hidden = false; let n = 0;
    for (const f of files) { try { const j = await uploadFile(f, 'image', p => { prog.firstElementChild.style.width = Math.round(100 * (n + p) / files.length) + '%'; }); ab.gallery.push(j.url); } catch (er) { toast(`${f.name}: ${errMsg(er)}`, 'bad'); } n++; }
    prog.hidden = true; e.target.value = ''; $('#abGal').innerHTML = galHtml(); $('#abGEmpty')?.remove(); toast('رُفعت الصور — اضغط حفظ');
  };
  $('#abSave').onclick = () => busy($('#abSave'), () => save('site', s => {
    s.about = { ...(s.about || {}), title: $('#abT').value.trim(), name: $('#abN').value.trim(), intro: $('#abI').value.trim(), bio: $('#abB').value.trim(), image: $('#abImgU').value.trim(),
      milestones: $$('#abMs .ms-row').map(r => ({ year: $('.ms-y', r).value.trim(), text: $('.ms-t', r).value.trim() })).filter(m => m.year || m.text), gallery: ab.gallery };
    s.sections = { ...(s.sections || {}), about: s.sections?.about !== false };
  }, 'تعديل صفحة «عن الشيخ»'));
};

/* ================================================================== maker: templates, default reciter, fonts */
const TPL = [['', 'حسب ألوان الزائر (كحلي ← ليل كحلي…)'], ['emerald', 'زمردي ذهبي'], ['night', 'ليل كحلي'], ['parchment', 'رقّ قديم'], ['black', 'أسود بسيط'], ['dawn', 'فجر'], ['kaaba', 'الكعبة المشرفة'], ['nabawi', 'المسجد النبوي'], ['ramadan', 'رمضان'], ['eid', 'عيد مبارك'], ['sky', 'سماء وغيوم (متحرك)'], ['sea', 'بحر عند الغروب (متحرك)'], ['stars', 'ليل ونجوم (متحرك)'], ['gray', 'رمادي هادئ'], ['mist', 'رمادي فاتح'], ['babyblue', 'سماء زرقاء'], ['nightblue', 'ليل أزرق'], ['olive', 'ورق زيتوني'], ['geo', 'زخرفة هندسية'], ['video', 'فيديو متحرك'], ['photo', 'صورة خلفية']];
PAGES.maker = el => {
  const mk = clone(D.content.site.maker || {}); mk.fonts = mk.fonts || []; mk.videos = mk.videos || [];
  const vidsHtml = () => mk.videos.length ? `<div class="gal">${mk.videos.map((v, i) => `<div class="gal-it vid"><video src="${esc(mediaUrl(v.url))}#t=1" muted playsinline preload="metadata"></video><input type="text" data-vn="${i}" value="${esc(v.name || '')}" maxlength="40" placeholder="الاسم"><select data-vc="${i}">${[['haram', 'الحرم المكي'], ['nabawi', 'المسجد النبوي'], ['nature', 'مناظر طبيعية'], ['other', 'أخرى']].map(([k, l]) => `<option value="${k}"${(v.cat || 'nature') === k ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="icon-btn danger" data-vd="${i}" title="حذف">${icon('close')}</button></div>`).join('')}</div>` : '<p class="muted small">لا توجد فيديوهات بعد.</p>';
  const fontsHtml = () => mk.fonts.length ? mk.fonts.map((f, i) => `<div class="font-row"><span class="font-prev" style="font-family:'${esc(f.family)}'">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span><input type="text" data-fn="${i}" value="${esc(f.name)}" maxlength="40"><select data-fu="${i}" title="يُستخدم في">${[['ayah', 'للآيات'], ['info', 'للأسماء'], ['both', 'للآيات والأسماء']].map(([v, l]) => `<option value="${v}"${(f.use || 'ayah') === v ? ' selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="icon-btn danger" data-fd="${i}" title="حذف">${icon('trash')}</button></div>`).join('') : '<p class="muted small">لا توجد خطوط مرفوعة. الخطوط المتاحة دائمًا: أميري قرآن، شهرزاد، نسخ.</p>';
  const loadFonts = () => mk.fonts.forEach(f => { if (![...document.fonts].some(x => x.family === f.family)) { const ff = new FontFace(f.family, `url("${mediaUrl(f.url)}")`); ff.load().then(x => document.fonts.add(x)).catch(() => {}); } });
  el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>الإعدادات الافتراضية</h2></div><form class="form" onsubmit="return false">
      <div class="field"><label>التصميم الافتراضي</label><select id="mkT">${TPL.map(([v, l]) => `<option value="${v}"${(mk.defaultTemplate || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>القارئ الافتراضي</label><select id="mkR"><option value="">— أول قارئ في القائمة —</option>${[...B.surahRecOpts(), ...B.MAKER_R].map(([v, l]) => `<option value="${esc(v)}"${mk.defaultReciter === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value="__none"${mk.defaultReciter === '__none' ? ' selected' : ''}>بدون صوت</option></select></div>
      <div class="field full"><label>النص أسفل التصاميم</label><input type="text" id="mkW" value="${esc(mk.watermark || '')}" placeholder="اتركه فارغًا لاستخدام اسم الموقع"></div></form></div>
    <div class="card"><div class="card-head"><h2>خطوط إضافية (التصاميم والمقاطع)</h2><label class="btn sm" style="position:relative">${icon('upload')}رفع خط<input type="file" accept=".ttf,.otf,.woff,.woff2" id="mkFF" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>
      <div id="mkFonts">${fontsHtml()}</div>
      <p class="help" style="margin-top:10px">ارفع ملف خط (TTF / OTF / WOFF2) فيظهر للزوار في اختيارات الخط داخل «صمّم آية» و«اصنع مقطعًا» (في الموقع والتطبيق). اختر لكل خط: للآيات، أو للأسماء (اسم الشيخ والسورة على المقطع)، أو للاثنين. الخط يُحمَّل فقط عند اختياره. لخط الثلث: ارفع خطًا ثلثيًا مرخّصًا للاستخدام على الويب — الخطوط العربية المجانية الجيدة بأسلوب الثلث قليلة، فتأكد من رخصة الخط قبل رفعه.</p></div></div>
    <div class="card section-gap"><div class="card-head"><h2>مكتبة خلفيات الفيديو</h2><label class="btn sm" style="position:relative">${icon('upload')}رفع فيديو<input type="file" accept="video/mp4,video/webm,video/quicktime" id="mkVF" multiple style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div>
      <div class="progress" id="mkVP" hidden><i></i></div><div id="mkVids">${vidsHtml()}</div>
      <p class="help" style="margin-top:10px">تظهر للزوار في قالب «فيديو متحرك» داخل صانع التصاميم (مناظر طبيعية، الحرم، السحاب…). ارفع فيديو MP4 عمودي بجودة 1080×1920 ومدة 10–30 ثانية (يتكرر تلقائيًا)، وبحجم أقل من حد الرفع على الاستضافة (${B.size ? B.size(D.env.maxUpload) : ''}). استخدم فيديوهات مسموح استخدامها مجانًا مثل Pexels أو Pixabay، أو تصويرك الخاص.</p></div>
    <div class="form-actions sticky-save"><button class="btn primary" id="mkSave">حفظ</button></div>`;
  loadFonts();
  $('#mkVids').addEventListener('input', e => { const i = e.target.dataset.vn; if (i != null) mk.videos[i].name = e.target.value; });
  $('#mkVids').addEventListener('change', e => { const i = e.target.dataset.vc; if (i != null) mk.videos[i].cat = e.target.value; });
  $('#mkVids').onclick = e => { const b = e.target.closest('[data-vd]'); if (b) { mk.videos.splice(Number(b.dataset.vd), 1); $('#mkVids').innerHTML = vidsHtml(); } };
  $('#mkVF').onchange = async e => {
    const files = [...e.target.files]; const prog = $('#mkVP'); prog.hidden = false; let n = 0;
    for (const f of files) { try { const j = await uploadFile(f, 'video', p => { prog.firstElementChild.style.width = Math.round(100 * (n + p) / files.length) + '%'; }); mk.videos.push({ cat: 'nature', name: f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 40), url: j.url }); } catch (er) { toast(`${f.name}: ${errMsg(er)}`, 'bad', 6000); } n++; }
    prog.hidden = true; e.target.value = ''; $('#mkVids').innerHTML = vidsHtml(); toast('رُفعت الفيديوهات — اضغط حفظ');
  };
  $('#mkFonts').addEventListener('input', e => { const i = e.target.dataset.fn; if (i != null) mk.fonts[i].name = e.target.value; });
  $('#mkFonts').addEventListener('change', e => { const i = e.target.dataset.fu; if (i != null) mk.fonts[i].use = e.target.value; });
  $('#mkFonts').onclick = e => { const b = e.target.closest('[data-fd]'); if (b) { mk.fonts.splice(Number(b.dataset.fd), 1); $('#mkFonts').innerHTML = fontsHtml(); } };
  $('#mkFF').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = await uploadFile(f, 'font'); const name = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 40); mk.fonts.push({ name, family: 'bzf-' + Date.now().toString(36), url: j.url, use: 'both' }); $('#mkFonts').innerHTML = fontsHtml(); loadFonts(); toast('رُفع الخط — اضغط حفظ'); }
    catch (er) { toast(errMsg(er), 'bad'); }
    e.target.value = '';
  };
  $('#mkSave').onclick = () => busy($('#mkSave'), () => save('site', s => { s.maker = { ...(s.maker || {}), defaultTemplate: $('#mkT').value, defaultReciter: $('#mkR').value, watermark: $('#mkW').value.trim(), fonts: mk.fonts.filter(f => f.url), videos: mk.videos.filter(v => v.url) }; }, 'تعديل إعدادات صانع التصاميم'));
};

/* ================================================================== named visitors */
PAGES.visitors = async el => {
  const j = await api('named_visitors');
  let q = '';
  const dt = iso => { if (!iso) return '—'; const d = new Date(iso); return `${d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' })} — ${d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}`; };
  const devAr = { mobile: 'جوال', tablet: 'تابلت', desktop: 'كمبيوتر' };
  const platAr = { web: 'الموقع', android: 'تطبيق أندرويد', ios: 'تطبيق آيفون' };
  const platOf = v => v.platform ? platAr[v.platform] || v.platform : (v.browser === 'تطبيق بدر التلاوات' ? 'تطبيق' : 'الموقع');
  const devOf = v => v.platform && v.platform !== 'web' ? [v.model, (v.os || '') + (v.osVer ? ' ' + v.osVer : ''), v.appVer ? 'إصدار ' + v.appVer : ''].filter(Boolean).join(' · ') : [devAr[v.device] || v.device, v.os, v.browser].filter(Boolean).join(' · ');
  topActions(`<button class="btn" id="vCsv" ${j.items.length ? '' : 'disabled'}>${icon('download')}<span>تصدير Excel (CSV)</span></button>${j.items.length ? `<button class="btn danger" id="vClr">${icon('trash')}<span>مسح السجل</span></button>` : ''}`);
  const draw = () => {
    const items = j.items.filter(v => (!plat || (v.platform || 'web') === plat) && (!q || [v.name, v.ip, v.country, v.city, v.model, platOf(v), ...(v.names || []), ...(v.ips || [])].join(' ').toLowerCase().includes(q)));
    $('#vBody').innerHTML = items.length ? items.map(v => `<tr data-id="${esc(v.id)}"><td><b>${esc(v.name)}</b>${(v.names || []).length ? `<small class="muted d-block">سابقًا: ${esc(v.names.join('، '))}</small>` : ''}</td>
      <td dir="ltr" class="mono">${esc(v.ip || '—')}${(v.ips || []).length > 1 ? `<small class="muted d-block">${esc(v.ips.slice(1).join(' · '))}</small>` : ''}</td>
      <td>${dt(v.namedAt || v.firstAt)}</td><td>${dt(v.lastAt)}</td><td>${Number(v.visits || 0)}</td>
      <td><b>${esc(platOf(v))}</b><small class="muted d-block">${esc(devOf(v))}</small></td>
      <td>${esc([v.city, v.country].filter(Boolean).join('، ') || '—')}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-more>التفاصيل</button> <button class="icon-btn danger" data-del title="حذف">${icon('trash')}</button></td></tr>`).join('') : `<tr><td colspan="8" class="empty">${j.items.length ? 'لا نتائج للبحث.' : 'لم يكتب أي زائر اسمه بعد. عندما يضغط زائر «عرّفنا باسمك» في الصفحة الرئيسية ويكتب اسمه، يظهر هنا مع عنوان IP ووقت الكتابة.'}</td></tr>`;
    $('#vCount').textContent = `${items.length} زائر`;
  };
  el.innerHTML = `${j.ipMode !== 'full' ? `<div class="notice warn" style="margin-bottom:14px">${j.ipMode === 'off' ? 'حفظ IP الزوار متوقف حاليًا' : 'عناوين IP تُحفظ مخفية جزئيًا حاليًا (آخر جزء منها صفر)'}. لحفظ العنوان كاملًا: <a href="#/settings/privacy">الإعدادات ← الخصوصية والإحصائيات ← حفظ IP الزوار: كامل</a> (يُطبّق على الزيارات الجديدة).</div>` : ''}
    <div class="card"><div class="toolbar"><input type="search" id="vQ" placeholder="ابحث بالاسم أو IP أو الدولة أو الجهاز…" style="max-width:320px"><select id="vP" style="max-width:200px"><option value="">كل المنصات</option><option value="web">الموقع</option><option value="android">تطبيق أندرويد</option><option value="ios">تطبيق آيفون</option></select><span class="muted small" id="vCount" style="margin-inline-start:auto"></span></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>IP</th><th>كتب اسمه</th><th>آخر زيارة</th><th>الزيارات</th><th>المنصة والجهاز</th><th>المكان</th><th></th></tr></thead><tbody id="vBody"></tbody></table></div></div>`;
  let plat = '';
  draw();
  $('#vQ').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
  $('#vP').onchange = e => { plat = e.target.value; draw(); };
  $('#vBody').onclick = async e => {
    const more = e.target.closest('[data-more]');
    if (more) { const v = j.items.find(x => x.id === more.closest('tr').dataset.id); if (v) visitorDetails(v); return; }
    const b = e.target.closest('[data-del]'); if (!b) return; const id = b.closest('tr').dataset.id;
    if (!(await confirmBox('حذف هذا الزائر من السجل؟', { ok: 'حذف', danger: true }))) return;
    try { await api('named_visitors', { form: { id } }); j.items = j.items.filter(v => v.id !== id); draw(); toast('حُذف'); } catch (er) { toast(errMsg(er), 'bad'); }
  };
  $('#vClr') && ($('#vClr').onclick = async () => { if (await confirmBox('مسح سجل الزوار بالاسم بالكامل؟', { ok: 'مسح', danger: true })) { try { await api('named_visitors', { form: { id: '*' } }); B.route(); } catch (er) { toast(errMsg(er), 'bad'); } } });
  $('#vCsv').onclick = () => {
    const rows = [['الاسم', 'IP', 'عناوين IP سابقة', 'كتب اسمه', 'آخر زيارة', 'الزيارات', 'المنصة', 'الجهاز', 'المدينة', 'الدولة', 'آخر صفحة', 'أسماء سابقة']].concat(j.items.map(v => [v.name, v.ip || '', (v.ips || []).slice(1).join(' / '), dt(v.namedAt || v.firstAt), dt(v.lastAt), v.visits || 0, platOf(v), devOf(v), v.city || '', v.country || '', v.page || '', (v.names || []).join(' / ')]));
    B.download(`visitors-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };

  function visitorDetails(v) {
    const h = v.hist || [];
    openModal({ size: 'lg', title: `${v.name} — التفاصيل`, body: `<div class="grid g2" style="gap:10px;margin-bottom:14px">
        ${[['المنصة', platOf(v)], ['الجهاز', devOf(v) || '—'], ['آخر IP', v.ip || '—'], ['آخر زيارة', dt(v.lastAt)], ['كتب اسمه', dt(v.namedAt || v.firstAt)], ['أول زيارة', dt(v.firstAt)], ['الزيارات', String(v.visits || 0)], ['المكان', [v.city, v.country].filter(Boolean).join('، ') || '—'], ['آخر صفحة', v.page || '—'], ['أسماء سابقة', (v.names || []).join('، ') || '—']].map(([k, x]) => `<div class="kpi" style="padding:10px 12px"><span>${k}</span><b style="font-size:15px;${/IP/.test(k) ? 'direction:ltr;unicode-bidi:isolate' : ''}">${esc(x)}</b></div>`).join('')}</div>
      <h3 style="margin:6px 0 8px;font-size:16px">سجل الزيارات ${h.length ? `<small class="muted">(آخر ${h.length})</small>` : ''}</h3>
      ${h.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>من</th><th>إلى</th><th>IP</th><th>المنصة والجهاز</th><th>المكان</th><th>المرات</th></tr></thead><tbody>${h.map(x => `<tr><td class="small">${dt(x.at)}</td><td class="small">${dt(x.last)}</td><td dir="ltr" class="mono">${esc(x.ip || '—')}</td><td>${esc(platOf(x))}<small class="muted d-block">${esc(devOf(x))}</small></td><td>${esc([x.city, x.country].filter(Boolean).join('، ') || '—')}</td><td>${Number(x.n || 1)}</td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted">السجل التفصيلي يبدأ من الزيارات الجديدة بعد هذا التحديث. عناوين IP السابقة: <span dir="ltr">${esc((v.ips || []).join(' · ') || '—')}</span></p>`}`,
      foot: '<button class="btn" data-close>إغلاق</button>' });
  }
};

/* ================================================================== deeper listening stats */
const baseAnalytics = PAGES.analytics;
PAGES.analytics = async el => {
  await baseAnalytics(el);
  const st = await B.getStats(); if (!st) return;
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const wh = st.weekHours || {}; let max = 1; for (const d in wh) for (const h in wh[d]) max = Math.max(max, wh[d][h]);
  const hourLbl = h => new Date(2000, 0, 1, h).toLocaleTimeString('ar-EG', { hour: 'numeric' });
  const heat = `<div class="heat"><div></div>${Array.from({ length: 24 }, (_, h) => `<span class="hh">${h % 3 === 0 ? hourLbl(h) : ''}</span>`).join('')}${DAYS.map((dn, d) => `<b>${dn}</b>${Array.from({ length: 24 }, (_, h) => { const v = (wh[d] || {})[h] || 0; return `<i style="--a:${(v / max).toFixed(3)}" title="${dn} ${hourLbl(h)}: ${v} زيارة"></i>`; }).join('')}`).join('')}</div>`;
  const prog = st.trackProgress || {}, plays = st.plays || {};
  const rows = Object.entries(prog).map(([id, p]) => { const t = tracks().find(x => x.id === id); const n = Math.max(plays[id] || 0, p['25'] || 0, 1); return t ? { t, n, p25: (p['25'] || 0) / n, p50: (p['50'] || 0) / n, p75: (p['75'] || 0) / n, p100: (p['100'] || 0) / n } : null; }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 15);
  const pct = x => `<div class="pbar"><i style="width:${Math.round(Math.min(1, x) * 100)}%"></i><span>${Math.round(Math.min(1, x) * 100)}%</span></div>`;
  const ayahs = (st.topAyahs || []).map(x => { const [sn, an] = x.key.split(':').map(Number); return `<li><span>سورة ${SURAHS[sn - 1]} — الآية ${an}</span><b>${x.count}</b></li>`; }).join('');
  const surahs = (st.topSurahs || []).map(x => `<li><span>سورة ${SURAHS[Number(x.key) - 1]}</span><b>${x.count}</b></li>`).join('');
  el.insertAdjacentHTML('beforeend', `<div class="grid split section-gap">
    <div class="card"><div class="card-head"><h2>أوقات الزيارة خلال الأسبوع</h2><span class="hint">كلما كان المربع أغمق زادت الزيارات</span></div>${heat}</div>
    <div class="card"><div class="card-head"><h2>إلى أين يكمل المستمعون التلاوة</h2></div>${rows.length ? `<div class="table-wrap"><table><thead><tr><th>التلاوة</th><th>بدأ</th><th>ربع</th><th>نصف</th><th>أكمل</th></tr></thead><tbody>${rows.map(r => `<tr><td class="t-title"><b>${esc(r.t.title)}</b></td><td class="num">${r.n}</td><td>${pct(r.p25)}</td><td>${pct(r.p50)}</td><td>${pct(r.p100)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">ستظهر هنا بعد أن يستمع الزوار للتلاوات (يُسجَّل عند 25٪ و50٪ و75٪ والنهاية).</p>'}</div>
    <div class="card"><div class="card-head"><h2>أكثر الآيات استماعًا</h2><span class="hint">آية اليوم واقرأ واستمع</span></div>${ayahs ? `<ol class="toplist">${ayahs}</ol>` : '<p class="muted small">لا توجد بيانات بعد.</p>'}</div>
    <div class="card"><div class="card-head"><h2>أكثر السور استماعًا</h2></div>${surahs ? `<ol class="toplist">${surahs}</ol>` : '<p class="muted small">لا توجد بيانات بعد.</p>'}</div>
  </div>`);
};

/* ================================================================== weekly report */
PAGES.reports = async el => {
  const c = await api('report_settings');
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>التقرير الأسبوعي على البريد</h2>${c.enabled ? '<span class="badge ok">مفعّل</span>' : '<span class="badge">متوقف</span>'}</div><form class="form" onsubmit="return false">
      <div class="field full"><label class="switch"><input type="checkbox" id="rE" ${c.enabled ? 'checked' : ''}><i></i>إرسال تقرير كل أسبوع<small>الزيارات والاستماع وأكثر التلاوات تشغيلًا ومقارنة بالأسبوع السابق.</small></label></div>
      <div class="field full"><label>يُرسل إلى</label><input type="text" id="rM" dir="ltr" value="${esc(c.emails)}" placeholder="name@example.com, other@example.com"><span class="help">أكثر من بريد؟ افصل بينها بفاصلة.</span></div>
      <div class="field"><label>اليوم</label><select id="rD">${days.map((d, i) => `<option value="${i}"${c.day === i ? ' selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="field"><label>الساعة</label><select id="rH">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${c.hour === h ? ' selected' : ''}>${new Date(2000, 0, 1, h).toLocaleTimeString('ar', { hour: 'numeric' })}</option>`).join('')}</select></div></form>
      <div class="form-actions"><button class="btn" id="rT">${icon('send')}إرسال تقرير تجريبي الآن</button><button class="btn primary" id="rS">حفظ</button></div>
      ${c.last ? `<p class="small muted" style="margin-top:10px">آخر تقرير أُرسل: ${fmtDate(c.last, true)}</p>` : ''}</div>
    <div class="card"><div class="card-head"><h2>ملاحظة مهمة</h2></div><p class="muted small">يعتمد الإرسال على بريد ووردبريس. إن لم يصلك التقرير التجريبي (أو وصل إلى «الرسائل غير المرغوب فيها») ثبّت إضافة <b>WP Mail SMTP</b> واربطها ببريد الاستضافة من Hostinger ← Emails، ثم جرّب مرة أخرى.</p></div></div>`;
  $('#rS').onclick = () => busy($('#rS'), async () => { try { await api('report_settings', { form: { enabled: $('#rE').checked ? '1' : '', emails: $('#rM').value, day: $('#rD').value, hour: $('#rH').value } }); toast('حُفظت إعدادات التقرير'); B.route(); } catch (e) { toast(msg(e), 'bad'); } });
  $('#rT').onclick = () => busy($('#rT'), async () => { try { await api('report_send', { form: { to: $('#rM').value } }); toast('أُرسل التقرير — راجع بريدك'); } catch (e) { toast(msg(e), 'bad', 7000); } });
};

/* ================================================================== «المصاحف الكاملة»: the reciters on «استمع كاملًا» */
const QSRC = [
  ['mp3quran', 'mp3quran', 'ملفات MP3 جاهزة لكل سورة', 'رابط مجلد السور', 'https://server8.mp3quran.net/…/', 'افتح أي سورة للقارئ على mp3quran.net وانسخ رابط ملف الـ MP3 (أو احذف اسم الملف مثل 001.mp3 من آخره).'],
  ['url', 'روابط ملفات', 'أي موقع فيه ملف صوت لكل سورة بأرقام متتالية', 'رابط ملف أول سورة', 'https://…/001.mp3', 'يكمل الموقع باقي السور بنفس النمط: 001 ثم 002 حتى 114 (أو 1 ثم 2 … إن كان الرقم بلا أصفار).'],
  ['yt', 'قائمة تشغيل يوتيوب', 'فيديو لكل سورة (أو لكل جزء) بترتيب المصحف', 'رابط قائمة التشغيل', 'https://www.youtube.com/playlist?list=…', 'يجب أن تكون القائمة مرتبة بترتيب المصحف: الفيديو الأول = الفاتحة (أو الجزء الأول). تعمل والصفحة مفتوحة فقط، ولا تُحمَّل.'],
  ['files', 'رفع من جهازك', 'ترفع ملفات السور بنفسك (تحتاج مساحة على الاستضافة)', 'ملفات السور', '', 'سمِّ كل ملف برقم سورته (001.mp3 أو 1.mp3 …) ليرتّبها الموقع تلقائيًا. يمكنك الرفع على دفعات.'],
];
const qfIsB = r => r && r.id === 'badr';
const qfSrcName = r => (qfIsB(r) ? 'MP3' : r.src === 'yt' ? `يوتيوب ${r.ytView === 'video' ? 'مرئي' : 'صوتي'}` : r.src === 'files' ? 'ملفات مرفوعة' : 'MP3');
const qfCount = r => (r.src === 'yt' ? (r.ytKind === 'juz' ? '٣٠ جزءًا' : '١١٤ سورة') : r.src === 'files' ? `${Object.keys(r.files || {}).length} / 114 سورة` : '١١٤ سورة');
/** Sheikh Badr is stored as a row like the others (src «builtin») so he can be moved, renamed, hidden or featured. */
const qfNorm = l => { l = Array.isArray(l) ? l : []; if (!l.some(qfIsB)) l.unshift({ id: 'badr', src: 'builtin' }); return l; };
const qfBadrImg = () => { const r = (D.content.reciters || []).find(x => x.id === 'badr') || (D.content.reciters || []).find(x => /بدر/.test(x.name || '') && /التركي/.test(x.name || '')); return (r && r.image) || ''; };
const qfRowName = r => r.name || (qfIsB(r) ? 'الشيخ بدر التركي' : '');
PAGES.qfull = el => {
  const list = qfNorm(clone(D.content.site.quranFulls || [])), home = (D.env.home || '').replace(/\/$/, '');
  topActions(`<a class="btn" href="${esc(home)}/listen" target="_blank" rel="noopener">${icon('external')}<span>عرض الصفحة</span></a><button class="btn primary" id="qfAdd">${icon('plus')}<span>إضافة مصحف كامل</span></button>`);
  const row = (r, i) => { const img = r.image || (qfIsB(r) ? qfBadrImg() : ''), nm = qfRowName(r);
    return `<div class="qf-adm${r.featured ? ' fav' : ''}" data-i="${i}">${img ? `<img src="${esc(mediaUrl(img))}" alt="">` : `<span class="qf-adm-ini">${esc((nm || '?').replace(/^(الشيخ|القارئ)\s+/, '').charAt(0))}</span>`}
    <div class="qf-adm-t"><b>${esc(nm)}</b><small>${qfSrcName(r)} · ${qfCount(r)}${r.featured ? ' · <span class="badge ok">مميّز</span>' : ''}${r.hidden ? ' · <span class="badge warn">مخفي</span>' : ''}</small></div>
    <div class="tools"><button class="icon-btn${r.featured ? ' on' : ''}" data-fav="${i}" title="${r.featured ? 'إلغاء التمييز' : 'تمييز: يظهر أولًا بإطار ذهبي'}" aria-pressed="${r.featured ? 'true' : 'false'}">${icon('star')}</button><button class="icon-btn" data-up="${i}" title="تحريك لأعلى" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="icon-btn" data-ed="${i}" title="تعديل">${icon('edit')}</button><button class="icon-btn danger" data-del="${i}" title="${qfIsB(r) ? 'إخفاء' : 'حذف'}">${icon('trash')}</button></div></div>`; };
  el.innerHTML = `<div class="notice" style="margin-bottom:14px">القرّاء الذين يظهرون في صفحة «استمع كاملًا»، بنفس الترتيب هنا. ما دام قارئ واحد فقط ظاهرًا تفتح الصفحة على سوره مباشرة، ومع أكثر من قارئ تتحول إلى قائمة «اختر القارئ». النجمة تميّز القارئ: يظهر أولًا بإطار ذهبي.</div>
    <div class="card"><div class="qf-adm-list">${list.map(row).join('')}</div>
    ${list.length > 1 ? '' : '<p class="muted small" style="margin-top:12px">لم تُضف مصاحف أخرى بعد — اضغط «إضافة مصحف كامل».</p>'}</div>`;
  $('#qfAdd').onclick = () => qfEditor(null);
  const put = (fn, log, ok) => save('site', s => { s.quranFulls = qfNorm(s.quranFulls); fn(s.quranFulls); }, log, ok);
  el.onclick = async e => {
    const ed = e.target.closest('[data-ed]'), del = e.target.closest('[data-del]'), up = e.target.closest('[data-up]'), fav = e.target.closest('[data-fav]');
    if (ed) qfEditor(list[Number(ed.dataset.ed)]);
    else if (fav) { const r = list[Number(fav.dataset.fav)]; if (await put(l => { const x = l.find(y => y.id === r.id); if (x) { if (x.featured) delete x.featured; else x.featured = true; } }, (r.featured ? 'إلغاء تمييز: ' : 'تمييز: ') + qfRowName(r), r.featured ? 'أُلغي التمييز' : 'مُيّز القارئ')) B.route(); }
    else if (del) {
      const r = list[Number(del.dataset.del)];
      if (qfIsB(r)) { if (await confirmBox(`إخفاء «${esc(qfRowName(r))}» من صفحة «استمع كاملًا»؟ تلاواته تبقى في الموقع، ويمكنك إظهاره من «تعديل».`, { ok: 'إخفاء' }) && await put(l => { const x = l.find(qfIsB); x.hidden = true; }, 'إخفاء مصحف كامل: ' + qfRowName(r), 'أُخفي')) B.route(); }
      else if (await confirmBox(`حذف مصحف «${esc(r.name)}» من صفحة «استمع كاملًا»؟`, { ok: 'حذف', danger: true }) && await put(l => { const i = l.findIndex(x => x.id === r.id); if (i >= 0) l.splice(i, 1); }, 'حذف مصحف كامل: ' + r.name, 'حُذف')) B.route();
    }
    else if (up) { const i = Number(up.dataset.up); if (i > 0 && await put(l => { const a = l.findIndex(x => x.id === list[i - 1].id), b = l.findIndex(x => x.id === list[i].id); if (a >= 0 && b >= 0) [l[a], l[b]] = [l[b], l[a]]; }, 'ترتيب المصاحف الكاملة', 'تم الترتيب')) B.route(); }
  };
};
function qfEditor(cur) {
  const r = clone(cur || { id: 'q' + Date.now().toString(36), name: '', src: 'mp3', image: '' }), isB = qfIsB(r);
  r.files = r.files || {}; if (isB && !r.name) r.name = 'الشيخ بدر التركي';
  if (cur && r.src === 'yt' && !r.ytView) r.ytView = 'video'; // saved before the choice existed: it showed the full video
  let pick = r.src === 'yt' ? 2 : r.src === 'files' ? 3 : r.mp3quran === false ? 1 : 0;
  const srcVal = () => (r.src === 'yt' && r.yt ? `https://www.youtube.com/playlist?list=${r.yt}` : r.src === 'mp3' && r.pat ? (pick === 0 ? r.pat.replace('{s}.mp3', '') : r.pat.replace('{s}', '1'.padStart(r.pad || 3, '0'))) : '');
  openModal({ title: cur ? `تعديل «${qfRowName(cur)}»` : 'إضافة مصحف كامل', size: 'lg', body: `<form class="form" onsubmit="return false">
    ${isB ? '' : `<div class="field full"><label>القارئ</label><select id="qeR"><option value="">قارئ جديد (أكتب اسمه بالأسفل)</option>${(D.content.reciters || []).map(x => `<option value="${esc(x.id)}"${r.reciterId === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select><span class="help">إن كان الشيخ من قرّاء الموقع اختره، فيُوضع اسمه وصورته تلقائيًا.</span></div>`}
    <div class="field full"><label>اسم القارئ</label><input type="text" id="qeN" maxlength="70" placeholder="مثال: الشيخ فلان" value="${esc(r.name)}"></div>
    ${isB ? '<div class="field full"><span class="help">تلاوات الشيخ بدر تأتي من مكتبة الموقع، فلا تحتاج مصدرًا.</span></div>' : `<div class="field full"><label>مصدر التلاوات</label><div class="qf-srcs" id="qeSrc">${QSRC.map((x, i) => `<button type="button" class="qf-src${i === pick ? ' on' : ''}" data-p="${i}"><b>${x[1]}</b><small>${x[2]}</small></button>`).join('')}</div></div>
    <div class="field full" id="qeBox"></div>`}
    <div class="field full"><label>صورة القارئ</label><div class="inline"><input type="text" id="qeImg" value="${esc(r.image || '')}" dir="auto" placeholder="${isB ? 'فارغ = صورته في صفحة القرّاء' : 'فارغ = أول حرف من اسمه'}"><label class="btn" style="position:relative">${icon('upload')}رفع<input type="file" accept="image/*" id="qeImgF" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label></div><span class="help">مربعة، تظهر على كارت القارئ.</span></div>
    <div class="field full"><label class="switch"><input type="checkbox" id="qeFav" ${r.featured ? 'checked' : ''}><i></i>تمييز هذا القارئ<small>يظهر أولًا في القائمة بإطار ذهبي.</small></label></div>
    <div class="field full"><label class="switch"><input type="checkbox" id="qeHide" ${r.hidden ? 'checked' : ''}><i></i>إخفاؤه مؤقتًا من الموقع</label></div></form>`,
    foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="qeS">${cur ? 'حفظ' : 'إضافة القارئ'}</button>` });
  const box = () => {
    const x = QSRC[pick];
    if (pick === 3) {
      const n = Object.keys(r.files).length;
      $('#qeBox').innerHTML = `<label>${x[3]}</label><label class="btn" style="position:relative;justify-self:start">${icon('upload')}اختر ملفات MP3<input type="file" accept="audio/*" multiple id="qeF" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
        <div class="progress" id="qeP" hidden><i></i></div><span class="help" id="qeFn">${n ? `مرفوع: ${n} من 114 سورة${n < 114 ? ` — الناقص: ${Array.from({ length: 114 }, (_, i) => i + 1).filter(k => !r.files[k]).slice(0, 12).join('، ')}${114 - n > 12 ? '…' : ''}` : ''}` : 'لم تُرفع ملفات بعد.'}</span><span class="help">${x[5]}</span>`;
      $('#qeF').onchange = async e => {
        const files = [...e.target.files], prog = $('#qeP'); prog.hidden = false; let k = 0, ok = 0, skip = [];
        for (const f of files) {
          const m = /(\d{1,3})/.exec(f.name), s = m ? Number(m[1]) : 0;
          if (!(s >= 1 && s <= 114)) { skip.push(f.name); k++; continue; }
          $('#qeFn').textContent = `جارٍ رفع ${f.name} (${k + 1} من ${files.length})…`;
          try { const j = await uploadFile(f, 'audio', p => { prog.firstElementChild.style.width = Math.round(100 * (k + p) / files.length) + '%'; }); r.files[s] = j.url; ok++; } catch (er) { toast(`${f.name}: ${errMsg(er)}`, 'bad', 5000); }
          k++;
        }
        prog.hidden = true; e.target.value = ''; box();
        toast(`رُفع ${ok} ملف${skip.length ? ` — تُرك ${skip.length} لأن اسمه بلا رقم سورة` : ''} — اضغط حفظ`, skip.length ? 'bad' : 'ok', 5000);
      };
    } else {
      $('#qeBox').innerHTML = `${pick === 0 ? `<label>ابحث عن القارئ في mp3quran</label><div class="inline"><input type="search" id="qeQ" placeholder="اكتب جزءًا من اسمه، مثل: ياسر" autocomplete="off"><button type="button" class="btn" id="qeQb">${icon('search')}بحث</button></div><div class="qf-mq" id="qeQr"></div>` : ''}
        <label${pick === 0 ? ' style="margin-top:10px"' : ''}>${pick === 0 ? 'أو الصق رابط القارئ من mp3quran (صفحته أو ملف أي سورة)' : x[3]}</label><input type="url" id="qeU" dir="ltr" placeholder="${esc(pick === 0 ? 'https://www.mp3quran.net/ar/…' : x[4])}" value="${esc(srcVal())}">
        ${pick === 2 ? `<div class="inline" style="margin-top:8px"><span class="help" style="margin:0">كل فيديو في القائمة =</span><select id="qeK" style="max-width:160px"><option value="surah"${r.ytKind !== 'juz' ? ' selected' : ''}>سورة (١١٤ فيديو)</option><option value="juz"${r.ytKind === 'juz' ? ' selected' : ''}>جزء (٣٠ فيديو)</option></select></div>
        <div class="field" style="margin-top:12px"><label>طريقة العرض في الموقع</label><div class="qf-srcs" id="qeV"><button type="button" class="qf-src${r.ytView !== 'video' ? ' on' : ''}" data-v="audio"><b>صوتي</b><small>تلاوة بالصوت: مشغّل صغير بجانب اسم السورة</small></button><button type="button" class="qf-src${r.ytView === 'video' ? ' on' : ''}" data-v="video"><b>مرئي</b><small>يظهر الفيديو كاملًا بعرض الصفحة</small></button></div></div>` : ''}
        <span class="help">${x[5]}</span>`;
      if (pick === 0) {
        const find = async () => {
          const q = $('#qeQ').value.trim(); if (!q) return;
          $('#qeQr').innerHTML = '<p class="muted small">جارٍ البحث…</p>';
          try {
            const j = await api('quran_src', { query: { q } });
            $('#qeQr').innerHTML = (j.list || []).length ? j.list.map((rc, i) => rc.m.map((m, k) => `<button type="button" class="qf-mq-i" data-i="${i}" data-k="${k}"><b>${esc(rc.name)}</b><small>${esc(m.name)} · ${m.total >= 114 ? 'المصحف كاملًا' : `${m.total} سورة`}</small></button>`).join('')).join('') : '<p class="muted small">لا يوجد قارئ بهذا الاسم على mp3quran.</p>';
            $('#qeQr').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const rc = j.list[b.dataset.i], m = rc.m[b.dataset.k];
              $('#qeU').value = m.server; r.only = m.only && m.only.length ? m.only : undefined;
              if (!$('#qeN').value.trim()) $('#qeN').value = /^(الشيخ|القارئ)/.test(rc.name) ? rc.name : 'الشيخ ' + rc.name;
              $$('#qeQr .qf-mq-i').forEach(x => x.classList.toggle('on', x === b)); toast('اختير المصحف — اضغط حفظ'); };
          } catch (er) { $('#qeQr').innerHTML = `<p class="muted small">${er.code === 'mp3q_down' ? 'تعذّر الاتصال بموقع mp3quran الآن — الصق الرابط بدلًا من ذلك.' : esc(errMsg(er))}</p>`; }
        };
        $('#qeU').oninput = () => { r.only = undefined; };
        $('#qeQb').onclick = find; $('#qeQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); find(); } };
      }
      if (pick === 2) $('#qeV').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; r.ytView = b.dataset.v; $$('#qeV .qf-src').forEach(x => x.classList.toggle('on', x === b)); };
    }
  };
  if (!isB) box();
  if (!isB) $('#qeR').onchange = () => { const x = (D.content.reciters || []).find(y => y.id === $('#qeR').value); r.reciterId = x ? x.id : undefined; if (!x) return;
    $('#qeN').value = /^(الشيخ|القارئ|الإمام)/.test(x.name) ? x.name : 'الشيخ ' + x.name; if (x.image) $('#qeImg').value = x.image; };
  if (!isB) $('#qeSrc').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; pick = Number(b.dataset.p); $$('#qeSrc .qf-src').forEach(x => x.classList.toggle('on', x === b)); box(); };
  $('#qeImgF').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const j = await uploadFile(f, 'image'); $('#qeImg').value = j.url; toast('رُفعت الصورة — اضغط حفظ'); } catch (er) { toast(errMsg(er), 'bad'); } };
  $('#qeS').onclick = () => busy($('#qeS'), async () => {
    const name = $('#qeN').value.trim(); if (!name) { toast('اكتب اسم القارئ', 'bad'); return; }
    const out = { id: r.id, name, image: $('#qeImg').value.trim(), hidden: $('#qeHide').checked || undefined, featured: $('#qeFav').checked || undefined, reciterId: r.reciterId || undefined };
    if (isB) out.src = 'builtin';
    else if (pick === 3) { if (!Object.keys(r.files).length) { toast('ارفع ملفات السور أولًا', 'bad'); return; } out.src = 'files'; out.files = r.files; }
    else {
      const u = ($('#qeU').value || '').trim();
      if (pick === 2) {
        let list = ''; try { list = new URL(u).searchParams.get('list') || ''; } catch { list = /^[A-Za-z0-9_-]{10,}$/.test(u) ? u : ''; }
        if (!list) { toast('الصق رابط قائمة التشغيل كاملًا (فيه list=…)', 'bad'); return; }
        out.src = 'yt'; out.yt = list; out.ytKind = $('#qeK').value; out.ytView = r.ytView === 'video' ? 'video' : 'audio';
      } else {
        if (!/^https:\/\//i.test(u)) { toast('الرابط يجب أن يبدأ بـ https://', 'bad'); return; }
        // a reciter's page on mp3quran.net (not the audio folder): find his folder there
        if (/\/\/(www\.)?mp3quran\.net\//i.test(u)) {
          try { const j = await api('quran_src', { query: { q: u } }); out.pat = j.one.server + '{s}.mp3'; out.pad = 3; out.src = 'mp3'; if (j.one.only && j.one.only.length) out.only = j.one.only; }
          catch (er) { toast(er.code === 'mp3q_down' ? 'تعذّر الاتصال بموقع mp3quran الآن، حاول بعد قليل' : 'لم نجد هذا القارئ على mp3quran — ابحث عنه باسمه بالأعلى', 'bad', 5000); return; }
        } else {
        const m = /(\d{1,3})(\.(mp3|m4a|ogg|opus|aac|wav))(\?.*)?$/i.exec(u);
        if (m) { if (Number(m[1]) !== 1 && pick === 1) { toast('ضع رابط ملف السورة الأولى (الفاتحة)', 'bad'); return; } out.pat = u.slice(0, m.index) + '{s}' + u.slice(m.index + m[1].length); out.pad = m[1].length > 1 ? m[1].length : 1; }
        else if (pick === 0) { out.pat = u.replace(/\/?$/, '/') + '{s}.mp3'; out.pad = 3; }
        else { toast('الرابط يجب أن ينتهي باسم ملف فيه رقم السورة، مثل 001.mp3', 'bad'); return; }
        out.src = 'mp3'; if (pick === 1) out.mp3quran = false;
        if (pick === 0 && r.only) out.only = r.only;
        }
      }
    }
    Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
    if (await save('site', s => { const l = qfNorm(s.quranFulls); const i = l.findIndex(x => x.id === out.id); if (i >= 0) l[i] = out; else l.push(out); s.quranFulls = l; }, (cur ? 'تعديل' : 'إضافة') + ' مصحف كامل: ' + name, cur ? 'حُفظ' : 'أُضيف القارئ')) { closeModal(); B.route(); }
  });
}

/* ================================================================== auto push on publish */
const basePush = PAGES.push;
PAGES.push = async el => {
  await basePush(el);
  const p = D.content.site.push || {};
  el.insertAdjacentHTML('afterbegin', `<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>إشعار تلقائي عند نشر تلاوة</h2></div><form class="form" onsubmit="return false">
    <div class="field" style="align-content:end"><label class="switch"><input type="checkbox" id="apE" ${p.autoNew !== false ? 'checked' : ''}><i></i>أرسل إشعارًا تلقائيًا لكل تلاوة جديدة<small>يشمل التلاوات المجدولة: يُرسل الإشعار وقت ظهورها. إذا نُشرت عدة تلاوات معًا يُرسل إشعار واحد يجمعها.</small></label></div>
    <div class="field"><label>عنوان الإشعار التلقائي</label><input type="text" id="apT" value="${esc(p.title || 'تلاوة جديدة')}" maxlength="60"></div></form>
    <div class="form-actions"><button class="btn primary" id="apS">حفظ</button></div></div>`);
  $('#apS').onclick = () => busy($('#apS'), () => save('site', s => { s.push = { ...(s.push || {}), autoNew: $('#apE').checked, title: $('#apT').value.trim() || 'تلاوة جديدة' }; }, 'إعدادات الإشعار التلقائي'));
};
/* ================================================================== reciter names («آية اليوم» + صانع التصاميم) */
(() => {
  const BASE = [['yasser', 'الشيخ ياسر الدوسري', 1, 1], ['maher', 'الشيخ ماهر المعيقلي', 1, 1], ['ali', 'الشيخ علي جابر', 1, 1], ['qatami', 'الشيخ ناصر القطامي', 1, 1], ['shuraym', 'الشيخ سعود الشريم', 0, 1], ['sudais', 'الشيخ عبدالرحمن السديس', 0, 1], ['alafasy', 'الشيخ مشاري العفاسي', 1, 1], ['ayyoub', 'الشيخ محمد أيوب', 1, 1], ['minshawi', 'الشيخ محمد صديق المنشاوي', 1, 1], ['husary', 'الشيخ محمود خليل الحصري', 1, 1], ['basit', 'الشيخ عبدالباسط عبدالصمد', 0, 1]];
  const rows = () => [...BASE, ...B.surahRecOpts().map(([v, l]) => [v, v === 'sr:badr' ? 'الشيخ بدر التركي' : l, 1, 1, 'ملف السورة كاملة، مقطّع آية آية'])];
  /** A photo for a built-in reciter: the one chosen here, else a site reciter with the same first and last name. */
  const nn = n => String(n || '').replace(/^\s*(الشيخ|الإمام|القارئ)\s+/, '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
  const sameAs = name => { const w = nn(name).split(/\s+/); return w.length < 2 ? null : reciters().find(r => { const y = nn(r.name).split(/\s+/); return y[0] === w[0] && y[y.length - 1] === w[w.length - 1]; }) || null; };
  B.drawAyahRecs = box => {
    if (!box) return;
    const cfg = D.content.site.reciterNames || {};
    box.innerHTML = `<div class="card-head" style="margin-bottom:10px"><h2>قرّاء «آية اليوم» وصانع التصاميم والمصحف</h2></div>
      <p class="muted small" style="margin-bottom:12px">هؤلاء يظهرون في اختيار القارئ في «آية اليوم» و«صانع التصاميم» و«المصحف» (صوتهم من مصادر خارجية، وليس لهم صفحة في الموقع). اضغط على أي قارئ لتضع صورته أو تغيّر اسمه أو تخفيه. من له صورة يظهر أولًا.</p>
      <div class="rc-grid">${rows().map(([id, def]) => { const c = cfg[id] || {}, m = c.image ? null : sameAs(c.name || def), img = c.image || (m && m.image) || '', hidden = c.hideAyah && c.hideMaker;
        return `<article class="rc${hidden ? ' off' : ''}" data-ar="${esc(id)}"><div class="rc-img" style="${img ? `background-image:url('${esc(mediaUrl(img))}')` : 'display:grid;place-items:center'}">${img ? '' : `<span style="font-size:40px;font-weight:700;opacity:.55">${esc(nn(c.name || def)[0] || '؟')}</span>`}${!c.image && m ? '<span class="badge">من صفحة القارئ</span>' : ''}${!img ? '<span class="badge bad">بدون صورة</span>' : ''}${hidden ? '<span class="badge">مخفي</span>' : ''}</div>
          <div class="rc-body"><b>${esc(c.name || def)}</b><small class="muted">${[c.hideAyah ? '' : 'آية اليوم', c.hideMaker ? '' : 'صانع التصاميم'].filter(Boolean).join(' · ') || 'مخفي'}</small></div>
          <div class="rc-foot"><span class="grow"></span><button class="icon-btn" data-a="edit" title="تعديل">${icon('edit')}</button></div></article>`; }).join('')}</div>`;
    box.onclick = e => { const card = e.target.closest('[data-ar]'); if (card) ayahRecForm(card.dataset.ar, () => B.drawAyahRecs(box)); };
  };
  function ayahRecForm(id, done) {
    const row = rows().find(r => r[0] === id); if (!row) return;
    const [, def, inAyah, inMaker] = row, c = (D.content.site.reciterNames || {})[id] || {}, m = sameAs(c.name || def);
    openModal({
      title: c.name || def,
      body: `<form class="form" onsubmit="return false"><div class="field full"><label>الاسم الظاهر</label><input type="text" id="arN" value="${esc(c.name || '')}" placeholder="${esc(def)}" maxlength="70"></div>
        ${B.pickerHtml('arImg', 'image', c.image || '', { label: 'الصورة', help: m && m.image && !c.image ? `بدون صورة هنا تُستخدم صورة «${esc(m.name)}» من تبويب القرّاء.` : 'صورة مربعة يظهر فيها وجه الشيخ بوضوح.' })}
        ${inAyah ? `<div class="field"><label class="switch"><input type="checkbox" id="arA" ${c.hideAyah ? '' : 'checked'}><i></i>يظهر في «آية اليوم» والمصحف</label></div>` : ''}
        ${inMaker ? `<div class="field"><label class="switch"><input type="checkbox" id="arM" ${c.hideMaker ? '' : 'checked'}><i></i>يظهر في «صانع التصاميم»</label></div>` : ''}</form>`,
      foot: `<button class="btn" data-close>إلغاء</button><button class="btn primary" id="arSave">حفظ</button>`,
    });
    B.bindPicker('arImg');
    $('#arSave').onclick = () => busy($('#arSave'), async () => {
      const o = {}, name = $('#arN').value.trim(), img = $('#arImg').value.trim();
      if (name) o.name = name; if (img) o.image = img;
      if ($('#arA') && !$('#arA').checked) o.hideAyah = true; if ($('#arM') && !$('#arM').checked) o.hideMaker = true;
      if (await save('site', s => { const all = { ...(s.reciterNames || {}) }; if (Object.keys(o).length) all[id] = o; else delete all[id]; s.reciterNames = all; }, 'تعديل قارئ الآيات: ' + (name || def))) { closeModal(); done && done(); }
    });
  }
  PAGES.reciternames = async el => {
    const cur = clone(D.content.site.reciterNames || {});
    const ix = await B.loadReadable(), used = new Set(Object.keys((ix && ix.tracks) || {}).map(id => (tracks().find(t => t.id === id) || {}).reciterId).filter(Boolean));
    const own = reciters().filter(r => !r.deletedAt && used.has(r.id));
    el.innerHTML = `<div class="notice" style="margin-bottom:16px"><div>الأسماء كما تظهر للزوار في قائمة القارئ في «آية اليوم» وفي «صانع التصاميم» (وفي سطر «بصوت …» على الفيديو). أي اسم بدون «الشيخ» يُضاف له تلقائيًا. صور هؤلاء القرّاء تُضاف من تبويب «القرّاء» (أسفل الصفحة).</div></div>
      <div class="card"><div class="table-wrap"><table class="table rn-table"><thead><tr><th>الاسم الظاهر</th><th>آية اليوم</th><th>صانع التصاميم</th></tr></thead><tbody>
      ${own.length ? `<tr><td colspan="3"><b>${own.map(r => esc(r.name)).join('، ')}</b><small class="muted" style="display:block;margin-top:3px">من قرّاء الموقع — يظهر في الآيات التي حُلّلت تلاواته فقط، ويُعدَّل اسمه من تبويب «القرّاء».</small></td></tr>` : ''}
      ${rows().map(([id, def, inAyah, inMaker, note]) => { const c = cur[id] || {}; return `<tr data-id="${esc(id)}"><td><input type="text" class="rn-name" value="${esc(c.name || '')}" placeholder="${esc(def)}" maxlength="70">${note ? `<small class="muted" style="display:block;margin-top:4px">${esc(note)}</small>` : ''}</td>
        <td>${inAyah ? `<label class="switch"><input type="checkbox" class="rn-ayah" ${c.hideAyah ? '' : 'checked'}><i></i></label>` : '<span class="muted small">—</span>'}</td>
        <td>${inMaker ? `<label class="switch"><input type="checkbox" class="rn-maker" ${c.hideMaker ? '' : 'checked'}><i></i></label>` : '<span class="muted small">—</span>'}</td></tr>`; }).join('')}
      </tbody></table></div><div class="form-actions"><button class="btn" id="rnReset">تراجع</button><button class="btn primary" id="rnSave">حفظ التغييرات</button></div></div>`;
    $('#rnReset').onclick = () => PAGES.reciternames(el);
    $('#rnSave').onclick = () => busy($('#rnSave'), () => save('site', s => {
      const out = {};
      $$('tr[data-id]', el).forEach(tr => {
        const id = tr.dataset.id, name = $('.rn-name', tr).value.trim(), a = $('.rn-ayah', tr), m = $('.rn-maker', tr);
        const o = {}, prev = (s.reciterNames || {})[id] || {}; if (name) o.name = name; if (prev.image) o.image = prev.image; if (a && !a.checked) o.hideAyah = true; if (m && !m.checked) o.hideMaker = true;
        if (Object.keys(o).length) out[id] = o;
      });
      s.reciterNames = out;
    }, 'تعديل أسماء القرّاء'));
  };
})();

/* ================================================================== «المجتمع» — members, posts, settings & e-mail */
(() => {
  const home = () => (D.env.home || '').replace(/\/$/, '');
  const cmUrl = p => `${home()}/community/${p}`;
  const BDG = [['owner', 'مالك الموقع', 'تاج ذهبي'], ['admin', 'إدارة الموقع', 'درع أحمر'], ['mod', 'مشرف', 'درع أخضر'], ['official', 'حساب رسمي', 'علامة ذهبية'], ['verified', 'موثّق', 'علامة زرقاء'], ['reciter', 'قارئ', 'ميكروفون'], ['teacher', 'معلّم ومحفّظ', 'مصحف'], ['supporter', 'داعم للموقع', 'قلب'], ['founder', 'عضو مؤسس', 'نجمة']];
  const bOf = m => (m.badges && m.badges.length) ? m.badges : [];
  const vBadge = m => bOf(m).map(k => `<span class="badge ${['owner', 'official', 'founder'].includes(k) ? 'gold' : k === 'admin' ? 'bad' : k === 'mod' || k === 'reciter' ? 'ok' : 'info'}">${esc((BDG.find(x => x[0] === k) || [k, k])[1])}</span>`).join(' ');
  const when = ts => ts ? fmtDate(new Date(ts * 1000).toISOString()) : '—';
  const st = { q: '', filter: 'all' };
  const PLAT = { web: 'الموقع', android: 'تطبيق أندرويد', ios: 'تطبيق آيفون' };
  const fullWhen = ts => ts ? new Date(ts * 1000).toLocaleString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

  PAGES.cmmembers = async el => {
    topActions(`${can('community') ? `<button class="btn primary" id="cmNew">${icon('plus')}<span>حساب جديد</span></button>` : ''}<a class="btn" href="${esc(cmUrl(''))}" target="_blank" rel="noopener">${icon('external')}<span>فتح المجتمع</span></a>`);
    el.innerHTML = '<div class="empty"><span class="spin"></span></div>';
    let j; try { j = await api('cm_members', { query: { q: st.q, filter: st.filter } }); } catch (e) { el.innerHTML = `<div class="notice bad">${esc(msg(e))}</div>`; return; }
    el.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="grid g4">
        <div class="kpi"><span>الأعضاء</span><b>${num(j.total)}</b></div><div class="kpi"><span>المنشورات</span><b>${num(j.posts)}</b></div>
        <div class="kpi"><span>بلاغات تنتظر</span><b>${num(j.reports)}</b>${j.reports ? `<small><a href="#/cmposts">راجعها</a></small>` : ''}</div>
        <div class="kpi"><span>منشورات تنتظر موافقتك</span><b>${num(j.held || 0)}</b>${j.held ? `<small><a href="#/cmposts">راجعها</a></small>` : ''}</div></div></div>
      ${can('community') ? '' : '<div class="notice" style="margin-bottom:14px">صلاحيتك: «تقييد أعضاء المجتمع» فقط — افتح «إدارة» عند العضو لتقييده مؤقتًا أو إلغاء تقييده.</div>'}
      <div class="toolbar" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px"><div class="search" style="flex:1;min-width:220px"><input type="search" id="cmQ" value="${esc(st.q)}" placeholder="ابحث بالاسم أو @اسم المستخدم أو البريد"></div>
        <select id="cmF">${[['all', 'الكل'], ['verified', 'أصحاب العلامات'], ['staff', 'لهم دخول لوحة التحكم'], ['suspended', 'الموقوفون']].map(([k, l]) => `<option value="${k}"${st.filter === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>العضو</th><th>العلامات</th><th>المتابِعون</th><th>المنشورات</th><th>انضم</th><th>آخر ظهور والجهاز</th><th></th></tr></thead><tbody>
      ${j.members.map(m => `<tr data-id="${m.id}"><td class="t-title"><b>${esc(m.name)}${m.staffId ? ' <span class="badge">لوحة التحكم</span>' : ''}${m.status === 'suspended' ? ' <span class="badge bad">موقوف</span>' : ''}${m.limitedUntil ? ` <span class="badge warn" title="${esc(m.limitNote || '')}">مقيّد حتى ${esc(limitDate(m.limitedUntil))}</span>` : ''}</b><small dir="ltr">@${esc(m.handle)}${m.email ? ' · ' + esc(m.email) : ''}</small></td>
        <td style="max-width:260px">${vBadge(m) || '<span class="muted small">—</span>'}</td><td>${num(m.followers)}</td><td>${num(m.posts)}</td><td class="small">${when(m.created)}</td><td class="small">${fullWhen(m.lastSeen)}${m.lastPlatform ? `<small class="muted d-block">${esc(PLAT[m.lastPlatform] || m.lastPlatform)}${m.lastDevice ? ' · ' + esc(m.lastDevice) : ''}</small>` : ''}${m.lastIp ? `<small class="muted d-block mono" dir="ltr">${esc(m.lastIp)}</small>` : ''}</td>
        <td><button class="btn sm" data-edit="${m.id}">${icon('edit')}إدارة</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:30px">لا أعضاء بعد.</td></tr>'}
      </tbody></table></div></div>`;
    const reload = () => PAGES.cmmembers(el);
    let t; $('#cmQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value.trim(); reload(); }, 350); };
    $('#cmF').onchange = e => { st.filter = e.target.value; reload(); };
    $('#cmNew') && ($('#cmNew').onclick = () => memberForm(null, reload));
    el.onclick = e => { const b = e.target.closest('[data-edit]'); if (b) memberForm(j.members.find(m => String(m.id) === b.dataset.edit), reload); };
  };

  const limitDate = ts => new Date(ts * 1000).toLocaleString('ar-EG', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  function memberForm(m, reload) {
    const full = can('community');
    const isNew = !m; m = m || { handle: '', name: '', email: '', verified: 0, badges: [], status: 'active', staffId: '' };
    const staff = !isNew && m.staffId ? (D.staff || []).find(u => u.id === m.staffId) : null;
    openModal({
      title: isNew ? 'حساب جديد في المجتمع' : `إدارة \u2066@${m.handle}\u2069`,
      body: `<form class="form" autocomplete="off" onsubmit="return false">${full ? `
        <div class="field"><label>الاسم</label><input id="cmN" type="text" value="${esc(m.name)}" maxlength="50"></div>
        <div class="field"><label>اسم المستخدم</label><input id="cmH" type="text" value="${esc(m.handle)}" dir="ltr" maxlength="20" placeholder="username"><span class="help">فريد في الموقع كله (المجتمع ولوحة التحكم).</span></div>
        <div class="field"><label>البريد (اختياري)</label><input id="cmE" value="${esc(m.email || '')}" dir="ltr" type="email"></div>
        <div class="field full"><label>العلامات <span class="muted small">(اختر واحدة أو أكثر)</span></label><div class="checks bdg-checks" id="cmB">${BDG.map(([k, l, d]) => `<label><input type="checkbox" value="${k}" ${bOf(m).includes(k) ? 'checked' : ''}><span>${esc(l)}<small>${esc(d)}</small></span></label>`).join('')}</div></div>
        <div class="field full"><label>${isNew ? 'كلمة المرور' : 'كلمة مرور جديدة (لاستعادة الحساب — اتركها فارغة للإبقاء)'}</label><div class="inline"><input id="cmP" type="text" dir="ltr" placeholder="8 أحرف على الأقل" autocomplete="new-password"><button type="button" class="btn" id="cmGen">توليد</button></div></div>
        ` : ''}${isNew ? '' : `${full ? `<div class="field full"><label class="switch"><input type="checkbox" id="cmS" ${m.status === 'active' ? 'checked' : ''}><i></i>الحساب مفعّل (أوقفه لمنعه من الدخول والنشر وإخفاء منشوراته)</label></div>` : ''}
        ${!can('restrict') ? '' : m.staffId ? '<div class="field full muted small">حسابات لوحة التحكم لا تُقيَّد من هنا.</div>' : `<div class="field full" style="${full ? 'border-top:1px solid var(--line-soft);padding-top:14px' : ''}"><label>تقييد مؤقت</label>
          <p class="help" style="margin:0 0 8px">${m.limitedUntil ? `<b>مقيّد حتى ${esc(limitDate(m.limitedUntil))}</b>${m.limitNote ? ` — ${esc(m.limitNote)}` : ''}. ` : ''}المقيَّد يتصفح ويقرأ فقط: لا ينشر ولا يرد ولا يعيد النشر ولا يعجب ولا يتابع حتى تنتهي المدة، ويُرفع التقييد تلقائيًا.</p>
          <div class="inline" style="gap:8px;flex-wrap:wrap"><select id="cmLimH"><option value="">— بدون تغيير —</option>${[[1, 'ساعة'], [6, '٦ ساعات'], [24, 'يوم'], [72, '٣ أيام'], [168, 'أسبوع'], [720, 'شهر'], ['d', 'عدد أيام…']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}${m.limitedUntil ? '<option value="0">إلغاء التقييد</option>' : ''}</select>
          <input id="cmLimD" type="number" min="1" max="365" placeholder="عدد الأيام" style="width:120px" hidden><input id="cmLimN" type="text" maxlength="180" placeholder="السبب (يظهر له — اختياري)" style="flex:1;min-width:180px" value="${esc(m.limitNote || '')}"></div></div>`}
        ${full ? `<div class="field full" style="border-top:1px solid var(--line-soft);padding-top:14px"><label>الدخول على لوحة التحكم</label>
          <p class="help" style="margin:0 0 8px">${m.staffId ? `له دخول بنفس اسم المستخدم وكلمة المرور${staff ? ` — الدور: <b>${esc(D.roles[staff.role] || staff.role)}</b>` : ''}. عدّل صلاحياته من «الطاقم والصلاحيات».` : 'امنحه دخول لوحة التحكم بنفس اسم المستخدم وكلمة المرور، واختر صلاحياته.'}</p>
          ${can('staff') ? `<div class="inline" style="gap:8px;flex-wrap:wrap"><select id="cmRole">${Object.entries(D.roles).filter(([k]) => k !== 'owner').map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select><button type="button" class="btn" id="cmLink">${m.staffId ? 'تحديث الدور' : 'منح الدخول'}</button>${m.staffId ? `<button type="button" class="btn danger" id="cmUnlink">إلغاء الدخول</button>` : ''}</div>` : '<span class="muted small">يحتاج صلاحية «إدارة الطاقم».</span>'}
        </div>` : ''}
        ${full ? `<div class="field full" style="border-top:1px solid var(--line-soft);padding-top:14px"><label>الأجهزة وعناوين IP</label>
          <p class="help" style="margin:0 0 8px">آخر ظهور: <b>${esc(fullWhen(m.lastSeen))}</b>${m.lastIp ? ` — IP: <b dir="ltr">${esc(m.lastIp)}</b>` : ''}</p><div id="cmSeen"><span class="spin"></span></div></div>` : ''}
        <div class="field full"><a class="btn sm" href="${esc(cmUrl('u/' + m.handle))}" target="_blank" rel="noopener">${icon('external')}فتح ملفه في المجتمع</a></div>`}
      </form>`,
      foot: `${isNew || !full ? '' : `<button class="btn danger" id="cmDel">${icon('trash')}حذف الحساب</button>`}<span class="grow"></span><button class="btn" data-close>إلغاء</button><button class="btn primary" id="cmSave">${isNew ? 'إنشاء' : 'حفظ'}</button>`,
    });
    if (!isNew && full && $('#cmSeen')) api('cm_member_seen', { query: { id: m.id } }).then(r => {
      $('#cmSeen').innerHTML = r.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>المنصة والجهاز</th><th>IP</th><th>أول مرة</th><th>آخر مرة</th></tr></thead><tbody>${r.items.map(x => `<tr><td><b>${esc(PLAT[x.platform] || x.platform || '—')}</b><small class="muted d-block" title="${esc(x.ua)}">${esc(x.device || '')}</small></td><td dir="ltr" class="mono">${esc(x.ip || '—')}</td><td class="small">${esc(fullWhen(x.first))}</td><td class="small">${esc(fullWhen(x.last))}</td></tr>`).join('')}</tbody></table></div>` : '<span class="muted small">لا يوجد سجل بعد — يبدأ التسجيل من أول دخول له بعد هذا التحديث.</span>';
    }).catch(e => { $('#cmSeen') && ($('#cmSeen').innerHTML = `<span class="muted small">${esc(msg(e))}</span>`); });
    $('#cmLimH') && ($('#cmLimH').onchange = e => { $('#cmLimD').hidden = e.target.value !== 'd'; });
    $('#cmGen') && ($('#cmGen').onclick = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = crypto.getRandomValues(new Uint32Array(10)); $('#cmP').value = [...a].map(x => c[x % c.length]).join(''); });
    $('#cmSave').onclick = () => busy($('#cmSave'), async () => {
      const f = full ? { name: $('#cmN').value.trim(), handle: $('#cmH').value.trim().toLowerCase(), email: $('#cmE').value.trim(), badges: JSON.stringify($$('#cmB input:checked').map(i => i.value)), password: $('#cmP').value } : {};
      if (!isNew) {
        f.id = m.id; if (full) f.status = $('#cmS').checked ? 'active' : 'suspended';
        const lv = $('#cmLimH') ? $('#cmLimH').value : '';
        if (lv !== '') { const h = lv === 'd' ? Number($('#cmLimD').value || 0) * 24 : Number(lv); if (lv === 'd' && !(h > 0)) { toast('اكتب عدد أيام التقييد', 'bad'); return; } f.limitHours = h; f.limitNote = $('#cmLimN').value.trim(); }
      }
      try { await api('cm_member_save', { form: f }); closeModal(); toast(isNew ? `أُنشئ الحساب @${f.handle}` : (f.password ? 'حُفظ — كلمة المرور الجديدة جاهزة، أرسلها له' : 'حُفظ')); reload(); } catch (e) { toast(msg(e), 'bad', 6000); }
    });
    $('#cmDel') && ($('#cmDel').onclick = async () => {
      if (!await confirmBox(`حذف حساب @${esc(m.handle)}؟ تُخفى كل منشوراته، ويبقى اسم المستخدم محجوزًا.`, { ok: 'حذف', danger: true })) return;
      try { await api('cm_member_save', { form: { id: m.id, status: 'deleted' } }); toast('حُذف الحساب'); reload(); } catch (e) { toast(msg(e), 'bad'); }
    });
    $('#cmLink') && ($('#cmLink').onclick = () => busy($('#cmLink'), async () => {
      try { const role = $('#cmRole').value; await api('cm_staff_link', { form: { id: m.id, role, perms: JSON.stringify(D.rolePerms[role] || []) } }); closeModal(); toast(`@${m.handle} يقدر يدخل لوحة التحكم الآن بنفس بياناته`); await B.reloadStaff?.(); reload(); } catch (e) { toast(msg(e), 'bad', 6000); }
    }));
    $('#cmUnlink') && ($('#cmUnlink').onclick = async () => { try { await api('cm_staff_link', { form: { id: m.id, remove: 1 } }); closeModal(); toast('أُلغي دخوله على لوحة التحكم'); reload(); } catch (e) { toast(msg(e), 'bad'); } });
  }

  const pst = { filter: '', q: '' };
  PAGES.cmposts = async el => {
    el.innerHTML = '<div class="empty"><span class="spin"></span></div>';
    // opened first on the posts waiting for approval, when there are any
    let j; try { j = await api('cm_posts', { query: { ...pst, filter: pst.filter || 'held' } }); if (!pst.filter) { pst.filter = 'held'; if (!j.posts.length) { pst.filter = 'recent'; j = await api('cm_posts', { query: pst }); } } } catch (e) { el.innerHTML = `<div class="notice bad">${esc(msg(e))}</div>`; return; }
    el.innerHTML = `<div class="toolbar" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px"><div class="subtabs" style="margin:0;border:0">${[['held', `تنتظر الموافقة${j.held ? ` (${num(j.held)})` : ''}`], ['recent', 'الأحدث'], ['reported', 'البلاغات']].map(([k, l]) => `<button data-pf="${k}" class="${pst.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div>${pst.filter === 'recent' ? `<div class="search" style="flex:1;min-width:220px"><input type="search" id="cmPQ" value="${esc(pst.q)}" placeholder="ابحث في نص المنشورات"></div>` : ''}</div>
      <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>المنشور</th><th>الكاتب</th><th>التفاعل</th><th>التاريخ</th><th></th></tr></thead><tbody>
      ${j.posts.map(p => `<tr data-id="${p.id}"><td style="max-width:460px"><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(p.text || '') || '<span class="muted">(بدون نص)</span>'}</div>${p.media.length ? `<div class="small muted">${p.media[0].type === 'video' ? 'فيديو' : `${p.media.length} صورة`}</div>` : ''}${p.embed ? `<div class="small muted">${p.embed.startsWith('ayah') ? 'آية مرفقة' : 'تلاوة مرفقة'}</div>` : ''}${p.reports ? `<div class="small" style="color:var(--bad)">${p.reports} بلاغ${p.reason ? ' — ' + esc(p.reason) : ''}</div>` : ''}${p.deleted ? '<span class="badge bad">محذوف</span>' : ''}</td>
        <td>${p.author ? `<b>${esc(p.author.name)}</b><br><small dir="ltr">@${esc(p.author.handle)}</small>` : '—'}</td><td class="small">♥ ${p.likes} · ↻ ${p.reposts} · ↩ ${p.replies}</td><td class="small">${when(p.created)}</td>
        <td><div class="inline" style="gap:6px"><a class="icon-btn" href="${esc(cmUrl('p/' + p.id))}" target="_blank" rel="noopener" title="فتح">${icon('external')}</a>${p.deleted || p.replyTo || D.user.role !== 'owner' || D.viewAs ? '' : `<button class="btn sm${j.feedPin === p.id ? ' primary' : ''}" data-fpin="${p.id}" title="${j.feedPin === p.id ? 'مثبّت في أول المجتمع للكل — اضغط لإلغاء التثبيت' : 'تثبيته في أول «لك» للكل'}">${icon('pin')}${j.feedPin === p.id ? 'مثبّت في الأول' : 'تثبيت في الأول'}</button>`}${p.deleted ? '' : `<button class="icon-btn danger" data-del="${p.id}" title="حذف">${icon('trash')}</button>`}${pst.filter === 'reported' ? `<button class="btn sm" data-ok="${p.id}">تجاهل البلاغ</button>` : ''}${p.held ? `<button class="btn sm primary" data-allow="${p.id}">${icon('check')}سماح</button><button class="btn sm danger" data-refuse="${p.id}">رفض</button>` : ''}</div></td></tr>`).join('') || `<tr><td colspan="5" class="muted" style="text-align:center;padding:30px">${pst.filter === 'reported' ? 'لا بلاغات تنتظر ✓' : pst.filter === 'held' ? 'لا منشورات تنتظر الموافقة ✓' : 'لا منشورات.'}</td></tr>`}
      </tbody></table></div></div>`;
    $$('[data-pf]', el).forEach(b => b.onclick = () => { pst.filter = b.dataset.pf; PAGES.cmposts(el); });
    let t; $('#cmPQ') && ($('#cmPQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { pst.q = e.target.value.trim(); PAGES.cmposts(el); }, 350); });
    el.onclick = async e => {
      const fp = e.target.closest('[data-fpin]');
      if (fp) {
        const id = Number(fp.dataset.fpin), on = j.feedPin !== id; fp.disabled = true;
        try { await api('cm_post_action', { form: { id, act: on ? 'feedpin' : 'feedunpin' } }); toast(on ? 'ثُبّت في أول المجتمع للكل' : 'أُلغي التثبيت'); PAGES.cmposts(el); } catch (er) { toast(msg(er), 'bad'); fp.disabled = false; }
        return;
      }
      const d = e.target.closest('[data-del]'), k = e.target.closest('[data-ok]');
      if (d && await confirmBox('حذف هذا المنشور من المجتمع؟', { ok: 'حذف', danger: true })) { try { await api('cm_post_action', { form: { id: d.dataset.del, act: 'delete' } }); toast('حُذف المنشور'); PAGES.cmposts(el); } catch (er) { toast(msg(er), 'bad'); } }
      if (k) { try { await api('cm_post_action', { form: { id: k.dataset.ok, act: 'dismiss' } }); toast('أُغلق البلاغ'); PAGES.cmposts(el); } catch (er) { toast(msg(er), 'bad'); } }
      const al = e.target.closest('[data-allow]'), rf = e.target.closest('[data-refuse]');
      if (al || rf) { try { await api('cm_post_action', { form: { id: (al || rf).dataset[al ? 'allow' : 'refuse'], act: al ? 'allow' : 'refuse' } }); toast(al ? 'ظهر المنشور في المجتمع' : 'رُفض المنشور'); PAGES.cmposts(el); } catch (er) { toast(msg(er), 'bad'); } }
    };
  };

  PAGES.cmsettings = async el => {
    const c = Object.assign({ enabled: true, allowSignup: true, allowImages: true, allowVideo: true, videoMaxMb: 500, postsPerHour: 30 }, D.content.site.community || {});
    let mail = {}; try { mail = await api('mail_settings'); } catch { }
    el.innerHTML = `<div class="grid split"><div class="card"><div class="card-head"><h2>المجتمع</h2></div><form class="form" onsubmit="return false">
        <div class="field full"><label class="switch"><input type="checkbox" id="csE" ${c.enabled ? 'checked' : ''}><i></i>المجتمع مفعّل</label></div>
        <div class="field full"><label class="switch"><input type="checkbox" id="csS" ${c.allowSignup ? 'checked' : ''}><i></i>السماح بإنشاء حسابات جديدة من الموقع</label><span class="help">لو أوقفته، تقدر تعمل الحسابات بنفسك من «الأعضاء».</span></div>
        <div class="field full"><label class="switch"><input type="checkbox" id="csI" ${c.allowImages ? 'checked' : ''}><i></i>السماح بالصور في المنشورات</label></div>
        <div class="field full"><label class="switch"><input type="checkbox" id="csV" ${c.allowVideo ? 'checked' : ''}><i></i>السماح بالفيديو القصير (حتى دقيقتين و20 ثانية)</label></div>
        <div class="field"><label>أقصى حجم للفيديو (ميجا)</label><input type="number" id="csVM" min="5" max="2048" value="${c.videoMaxMb}"></div>
        <div class="field"><label>أقصى عدد منشورات للعضو في الساعة</label><input type="number" id="csPH" min="1" max="500" value="${c.postsPerHour}"></div>
        <div class="field full"><label>ترتيب الحسابات المقترحة</label><select id="csSug"><option value="x" ${c.suggest !== 'classic' ? 'selected' : ''}>الترتيب الجديد (على غرار منصة X)</option><option value="classic" ${c.suggest === 'classic' ? 'selected' : ''}>الترتيب السابق</option></select><span class="help">الترتيب الجديد: تظهر الاقتراحات للجميع، ويتقدّمها من يتابع العضو ولم يتابعه بعدُ، ثم من يتابعهم من يتابعهم العضو، ثم الحسابات الموثّقة والأكثر نشاطًا، مع تنويع يومي. الترتيب السابق: يظهر حساب الإدارة وحده حتى يتابعه العضو، ثم الحسابات الموثّقة وعدد محدود من الأعضاء النشطين. يسري التغيير فور الحفظ على الموقع والتطبيقات.</span></div>
        <div class="field full" style="border-top:1px solid var(--line-soft);padding-top:12px"><label class="switch"><input type="checkbox" id="csF" ${c.filter !== false ? 'checked' : ''}><i></i>إخفاء الشتائم والألفاظ البذيئة</label><span class="help">تظهر الكلمة المسيئة «***» وباقي الكلام كما هو. كلمات عادية مثل «كلب» و«حمار» لا تُخفى إلا لو قيلت لشخص («يا كلب») — لأنها في القرآن والحديث.</span></div>
        <div class="field full"><label>كلمات أخرى تُخفى</label><textarea id="csBW" rows="3" placeholder="كلمة في كل سطر">${esc(c.badWords || '')}</textarea><span class="help">الكلمة كاملة فقط، لا جزءًا من كلمة أخرى.</span></div>
        <div class="field full"><label class="switch"><input type="checkbox" id="csNav" ${(D.content.site.sections || {}).community !== false ? 'checked' : ''}><i></i>إظهار «المجتمع» في قائمة الموقع</label></div>
      </form><div class="form-actions"><button class="btn primary" id="csSave">حفظ</button></div></div>
      <div class="card"><div class="card-head"><h2>إرسال البريد (Gmail)</h2></div><form class="form" onsubmit="return false" autocomplete="off">
        <p class="help full" style="margin:0">يُستخدم لإرسال رموز «نسيت كلمة المرور» والتقرير الأسبوعي وأي بريد من الموقع. Gmail يحتاج «كلمة مرور التطبيقات»: من حساب Google ← الأمان ← التحقق بخطوتين (فعّله) ← <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">كلمات مرور التطبيقات</a> ← أنشئ واحدة باسم «الموقع» وانسخ الـ16 حرفًا هنا.</p>
        <div class="field"><label>بريد Gmail المرسِل</label><input id="mU" dir="ltr" type="email" value="${esc(mail.user || 'ab68badr@gmail.com')}"></div>
        <div class="field"><label>اسم المرسِل</label><input id="mN" type="text" value="${esc(mail.name || '')}" placeholder="${esc(D.content.site.title || '')}"></div>
        <div class="field full"><label>كلمة مرور التطبيقات ${mail.hasPass ? '<span class="badge ok">محفوظة</span>' : ''}</label><input id="mP" dir="ltr" type="password" autocomplete="new-password" placeholder="${mail.hasPass ? 'محفوظة — اكتب جديدة للتغيير' : 'xxxx xxxx xxxx xxxx'}"></div>
        <div class="field"><label>الخادم</label><input id="mH" type="text" dir="ltr" value="${esc(mail.host || 'smtp.gmail.com')}"></div>
        <div class="field"><label>المنفذ</label><input id="mPo" type="number" value="${mail.port || 587}"></div>
        <div class="field full" style="border-top:1px solid var(--line-soft);padding-top:12px"><label>تجربة الإرسال إلى</label><div class="inline"><input id="mT" dir="ltr" type="email" value="${esc(mail.user || 'ab68badr@gmail.com')}"><button type="button" class="btn" id="mTest">${icon('send')}إرسال تجربة</button></div></div>
      </form><div class="form-actions"><button class="btn primary" id="mSave">حفظ إعدادات البريد</button></div></div></div>`;
    $('#csSave').onclick = () => busy($('#csSave'), () => save('site', s => {
      s.community = { enabled: $('#csE').checked, allowSignup: $('#csS').checked, allowImages: $('#csI').checked, allowVideo: $('#csV').checked, videoMaxMb: Number($('#csVM').value) || 500, videoV2: 1, postsPerHour: Number($('#csPH').value) || 30, suggest: $('#csSug').value, filter: $('#csF').checked, badWords: $('#csBW').value.trim() };
      s.sections = { ...(s.sections || {}), community: $('#csNav').checked };
    }, 'إعدادات المجتمع'));
    $('#mSave').onclick = () => busy($('#mSave'), async () => {
      try { const r = await api('mail_settings', { form: { user: $('#mU').value.trim(), name: $('#mN').value.trim(), pass: $('#mP').value || '__keep__', host: $('#mH').value.trim(), port: $('#mPo').value } }); toast(r.hasPass ? 'حُفظت إعدادات البريد' : 'حُفظ — باقي كلمة مرور التطبيقات', r.hasPass ? 'ok' : 'bad'); PAGES.cmsettings(el); } catch (e) { toast(msg(e), 'bad'); }
    });
    $('#mTest').onclick = () => busy($('#mTest'), async () => {
      try { await api('mail_test', { form: { to: $('#mT').value.trim() } }); toast('أُرسلت رسالة التجربة — راجع البريد (والـ Spam)', 'ok', 6000); }
      catch (e) { toast(`تعذّر الإرسال${e.data && e.data.detail ? ': ' + e.data.detail : ' — راجع كلمة مرور التطبيقات'}`, 'bad', 9000); }
    });
  };
})();
})();
