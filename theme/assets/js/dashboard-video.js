/* Video recitations in the dashboard: the file is prepared in the browser (copies at 720p and 480p, a sound-only
   copy and a cover frame) and sent in pieces, so the host's upload limit and missing server tools don't matter. */
(() => {
  'use strict';
  const B = window.BZDash;
  const { D, $, esc, icon, toast, size, dur, mediaUrl, errMsg } = B;
  const C = window.BZD || {};
  const SELF = (document.currentScript && document.currentScript.src) || location.href;
  const MB_URL = new URL('../vendor/mediabunny.min.js?v=1.61.3', SELF).href;
  let mbP = null;
  const mb = () => mbP || (mbP = import(MB_URL));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const LADDER = [1080, 720, 480];
  const RATE = { 1080: 5e6, 720: 2.6e6, 480: 1.2e6 };
  const label = h => `${h}p`;
  // H.264 + AAC play on every phone and browser; the two overrides exist only for testing in browsers without them
  const VC = window.BZ_TEST_VCODEC || 'avc', AC = window.BZ_TEST_ACODEC || 'aac';

  /* ---------------------------------------------------------------- upload in pieces */
  function sendChunk(blob, fields, onProgress) {
    return new Promise((resolve, reject) => {
      const url = new URL(C.ajax, location.href); url.searchParams.set('action', 'bz'); url.searchParams.set('do', 'upload_chunk');
      const fd = new FormData(); Object.entries(fields).forEach(([k, v]) => fd.append(k, v)); fd.append('chunk', blob, 'chunk');
      const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('X-BZ-CSRF', D.csrf); x.withCredentials = true;
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded); };
      x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch {} if (x.status >= 200 && x.status < 300 && j && j.ok) resolve(j); else { const e = new Error((j && j.error) || (x.status === 413 ? 'file_too_large' : 'upload_failed')); e.code = e.message; e.data = j; e.status = x.status; reject(e); } };
      x.onerror = () => { const e = new Error('network'); e.code = 'network'; reject(e); };
      x.send(fd);
    });
  }
  async function uploadBig(blob, name, kind, onProgress, job) {
    const max = Number(D.env.maxUpload) || 2 * 1024 * 1024;
    const CH = Math.max(256 * 1024, Math.min(8 * 1024 * 1024, max - 128 * 1024));
    const n = Math.max(1, Math.ceil(blob.size / CH));
    const uid = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    for (let i = 0; i < n;) {
      if (job && job.stop) throw Object.assign(new Error('canceled'), { code: 'canceled' });
      const part = blob.slice(i * CH, Math.min(blob.size, (i + 1) * CH));
      let tries = 0;
      for (;;) {
        try {
          const j = await sendChunk(part, { uid, i, n, kind, name }, l => onProgress && onProgress((i * CH + l) / blob.size));
          if (j.done) { onProgress && onProgress(1); return j; }
          i = Number(j.next) || i + 1; break;
        } catch (e) {
          if (e.code === 'chunk_order' && e.data && Number.isFinite(Number(e.data.next))) { i = Number(e.data.next); break; }
          if (['type_not_allowed', 'file_too_large', 'unauthorized', 'csrf', 'forbidden', 'view_only'].includes(e.code) || ++tries >= 5) throw e;
          await sleep(1500 * tries);
        }
      }
    }
    throw Object.assign(new Error('upload_failed'), { code: 'upload_failed' });
  }

  /* ---------------------------------------------------------------- reading and converting */
  async function analyze(file) {
    const M = await mb();
    const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) });
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw Object.assign(new Error('no_video'), { code: 'no_video' });
    const at = await input.getPrimaryAudioTrack();
    const w = vt.displayWidth, h = vt.displayHeight;
    const duration = await input.computeDuration();
    let fmt = ''; try { fmt = (await input.getFormat()).name || ''; } catch {}
    return { input, vt, at, w, h, short: Math.min(w, h), portrait: h > w, duration, codec: vt.codec, audioCodec: at ? at.codec : null, mp4: /mp4|quicktime|mov/i.test(fmt) || /\.(mp4|m4v|mov)$/i.test(file.name) };
  }
  async function convert(file, opts, onP, job) {
    const M = await mb();
    const input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) });
    const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
    const conv = await M.Conversion.init({ input, output, video: opts.video, audio: opts.audio });
    if (!conv.isValid) throw Object.assign(new Error('cannot_convert'), { code: 'cannot_convert' });
    job.conv = conv;
    conv.onProgress = p => onP && onP(p);
    await conv.execute();
    job.conv = null;
    return new Blob([output.target.buffer], { type: opts.audioOnly ? 'audio/mp4' : 'video/mp4' });
  }
  async function posterOf(info) {
    const M = await mb();
    const sink = new M.CanvasSink(info.vt, info.portrait ? { height: 1280 } : { width: 1280 });
    const t = Math.min(Math.max(info.duration * 0.15, 1), Math.max(0, info.duration - 0.5));
    const r = await sink.getCanvas(t);
    if (!r) return null;
    const cv = r.canvas;
    if (cv.convertToBlob) return cv.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
    return new Promise(res => cv.toBlob(res, 'image/jpeg', 0.86));
  }

  /* ---------------------------------------------------------------- the panel inside the recitation form */
  B.videoPanel = function videoPanel(t) {
    let value = t.video && t.video.q && t.video.q.length ? { video: t.video, audio: t.audio || '', durationSec: t.durationSec || 0 } : null;
    let job = null;
    const html = `<div class="field full vid-field" id="tvWrap">
      <span class="lbl">ملف الفيديو <span class="req">*</span></span>
      <div id="tvBox"></div>
      <span class="help">ارفع الفيديو بأعلى جودة عندك (MP4 أو MOV). تُجهَّز منه نسخ 720p و480p ونسخة صوت فقط على هذا الجهاز ثم تُرفع تلقائيًا — اترك الصفحة مفتوحة حتى ينتهي.</span>
    </div>`;
    const qList = v => v.video.q.map(x => `<span class="vq"><b>${label(x.h)}</b>${x.size ? size(x.size) : ''}</span>`).join('') + (v.video.audioSize || v.audio ? `<span class="vq"><b>صوت فقط</b>${v.video.audioSize ? size(v.video.audioSize) : ''}</span>` : '');
    function drawDone() {
      const v = value, poster = mediaUrl(v.video.poster || '');
      $('#tvBox').innerHTML = `<div class="vid-done">
        <div class="vid-thumb">${poster ? `<img src="${esc(poster)}" alt="">` : icon('film')}<span>${esc(dur(v.durationSec))}</span></div>
        <div class="vid-meta"><b>${v.video.w && v.video.h ? `${v.video.w}×${v.video.h}` : 'فيديو'}</b><div class="vqs">${qList(v)}</div>
        <div class="vid-acts"><a class="btn sm" href="${esc(mediaUrl(v.video.q[0].url))}" target="_blank" rel="noopener">${icon('eye')}معاينة</a><label class="btn sm">${icon('upload')}استبدال الفيديو<input type="file" accept="video/*,.mp4,.mov,.m4v" hidden></label></div></div></div>`;
      $('#tvBox input[type=file]').onchange = e => e.target.files[0] && start(e.target.files[0]);
    }
    function drawPick() {
      $('#tvBox').innerHTML = `<label class="drop" id="tvDrop">${icon('upload')}<span>اسحب ملف الفيديو هنا أو اضغط للاختيار (MP4 / MOV)</span><input type="file" accept="video/*,.mp4,.mov,.m4v"></label>`;
      const drop = $('#tvDrop');
      drop.querySelector('input').onchange = e => e.target.files[0] && start(e.target.files[0]);
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) start(f); });
    }
    function draw() { if (value) drawDone(); else drawPick(); }
    const guard = e => { e.preventDefault(); e.returnValue = ''; };

    async function start(file) {
      if (job) return;
      if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v)$/i.test(file.name)) { toast('اختر ملف فيديو (MP4 أو MOV)', 'bad'); return; }
      job = { stop: false, conv: null };
      addEventListener('beforeunload', guard);
      const steps = [];
      const render = () => {
        const box = $('#tvBox');
        if (!box) { cancel(); return; } // the form was closed: stop the work
        box.innerHTML = `<div class="vid-work"><div class="vid-head"><b>${esc(file.name)}</b><span class="muted">${size(file.size)}</span><button type="button" class="btn sm danger" id="tvCancel">إيقاف</button></div>
          ${steps.map(s => `<div class="vstep ${s.state}"><span class="vs-l">${s.title}</span><span class="vs-s">${s.note || ''}</span><div class="progress"><i style="width:${Math.round((s.p || 0) * 100)}%"></i></div></div>`).join('')}</div>`;
        $('#tvCancel').onclick = cancel;
      };
      const step = (title) => { const s = { title, state: 'wait', p: 0, note: '' }; steps.push(s); return s; };
      let raf = 0; const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (job) render(); }); };
      const set = (s, o) => { Object.assign(s, o); redraw(); };
      async function cancel() { if (!job) return; job.stop = true; try { job.conv && await job.conv.cancel(); } catch {} }
      try {
        const sRead = step('قراءة الفيديو'); render(); set(sRead, { state: 'run', p: .3 });
        let info;
        try { info = await analyze(file); } catch (e) { throw Object.assign(new Error('read'), { code: 'video_read' }); }
        const M = await mb();
        set(sRead, { state: 'ok', p: 1, note: `${info.w}×${info.h} · ${dur(Math.round(info.duration))}` });
        const short = info.short, topH = short >= 1000 ? 1080 : short >= 700 ? 720 : 480;
        const sideOpt = h => info.portrait ? { width: h } : { height: h };
        // a smaller copy never gets more data than the file itself has: a YouTube-like 1080p is often only ~1.5 Mbps,
        // so the fixed rates would make 720p BIGGER than 1080p with no better picture. Each copy follows the source's rate.
        const srcBps = info.duration > 0 ? Math.max(0, file.size * 8 / info.duration - (info.at ? 130e3 : 0)) : 0;
        const FLOOR = { 1080: 1.2e6, 720: 0.6e6, 480: 0.35e6 };
        const rateFor = h => srcBps ? Math.round(Math.min(RATE[h], Math.max(Math.min(FLOOR[h], srcBps), srcBps * Math.pow(Math.min(1, h / short), 1.5)))) : RATE[h];
        const canAvc = await M.canEncodeVideo(VC, info.portrait ? { width: 720, height: 1280 } : { width: 1280, height: 720 }).catch(() => false);
        const canAac = info.at ? await M.canEncodeAudio(AC).catch(() => false) : false;
        // the top copy: the file itself when it already plays everywhere (H.264 in MP4, up to 1080p), otherwise a new one
        const keepOriginal = info.mp4 && info.codec === 'avc' && short <= 1100 && (!info.audioCodec || info.audioCodec === 'aac') && VC === 'avc';
        if (!keepOriginal && !canAvc) throw Object.assign(new Error('enc'), { code: 'no_encoder' });
        const targets = [{ h: topH, original: keepOriginal }];
        if (canAvc) for (const h of LADDER) if (h < topH) targets.push({ h });
        const items = targets.map(x => ({ ...x, s1: x.original ? null : step(`تجهيز نسخة ${label(x.h)}`), s2: step(`رفع نسخة ${label(x.h)}`) }));
        const audioItem = info.at && (canAac || info.audioCodec === AC) ? { s1: step('تجهيز نسخة الصوت فقط'), s2: step('رفع نسخة الصوت') } : null;
        const posterStep = step('صورة الغلاف');
        render();
        // conversions run one after another; each finished copy is uploaded while the next one is being prepared
        const uploads = [];
        let chain = Promise.resolve();
        const queue = (blob, name, kind, s) => { const p = chain.then(() => { if (job.stop) throw Object.assign(new Error('canceled'), { code: 'canceled' }); set(s, { state: 'run' }); return uploadBig(blob, name, kind, x => set(s, { p: x }), job); }).then(j => { set(s, { state: 'ok', p: 1, note: size(blob.size) }); return j; }); chain = p.catch(() => {}); uploads.push(p); return p; };
        const base = file.name.replace(/\.[a-z0-9]+$/i, '');
        const done = [];
        for (const it of items) {
          if (job.stop) break;
          let blob = file;
          if (!it.original) {
            set(it.s1, { state: 'run' });
            const ar = info.at ? (info.audioCodec === AC ? { codec: AC } : canAac ? { codec: AC, bitrate: 128e3 } : { discard: true }) : undefined;
            blob = await convert(file, { video: { ...sideOpt(it.h), codec: VC, bitrate: rateFor(it.h), keyFrameInterval: 2, forceTranscode: true }, audio: ar }, p => set(it.s1, { p }), job);
            set(it.s1, { state: 'ok', p: 1, note: size(blob.size) });
          }
          done.push(queue(blob, `${base}-${it.h}p.mp4`, 'video', it.s2).then(j => ({ h: it.h, url: j.url, size: j.size || blob.size })));
        }
        let audioP = null;
        if (audioItem && !job.stop) {
          set(audioItem.s1, { state: 'run' });
          const ab = await convert(file, { video: { discard: true }, audio: info.audioCodec === AC ? { codec: AC } : { codec: AC, bitrate: 128e3 }, audioOnly: true }, p => set(audioItem.s1, { p }), job);
          set(audioItem.s1, { state: 'ok', p: 1, note: size(ab.size) });
          audioP = queue(ab, `${base}-audio.m4a`, 'audio', audioItem.s2).then(j => ({ url: j.url, size: j.size || ab.size }));
        }
        let posterP = null;
        if (!job.stop) {
          set(posterStep, { state: 'run', p: .4 });
          const pb = await posterOf(info).catch(() => null);
          if (pb) posterP = queue(pb, `${base}-cover.jpg`, 'image', posterStep).then(j => j.url);
          else set(posterStep, { state: 'ok', p: 1, note: 'تُستخدم صورة التلاوة' });
        }
        if (job.stop) throw Object.assign(new Error('canceled'), { code: 'canceled' });
        const q = await Promise.all(done);
        const au = audioP ? await audioP : null;
        const poster = posterP ? await posterP.catch(() => '') : '';
        if (job.stop) throw Object.assign(new Error('canceled'), { code: 'canceled' });
        q.sort((a, b) => b.h - a.h);
        value = {
          video: { q, poster, w: info.w, h: info.h, audioSize: au ? au.size : 0 },
          // «صوت فقط» and the audio player use the sound copy; without one, the smallest copy plays as sound
          audio: au ? au.url : q[q.length - 1].url,
          durationSec: Math.round(info.duration),
        };
        toast('جُهّز الفيديو ورُفعت كل النسخ');
        api.onReady && api.onReady(value);
      } catch (e) {
        const msg = { canceled: 'أُوقفت المعالجة.', video_read: 'تعذّرت قراءة هذا الفيديو. جرّب ملف MP4.', no_encoder: 'هذا المتصفح لا يستطيع تجهيز الفيديو. استخدم Chrome أو Edge على الكمبيوتر، أو ارفع ملف MP4.', cannot_convert: 'تعذّر تحويل هذا الفيديو. جرّب ملف MP4 بترميز H.264.', no_video: 'الملف لا يحتوي على فيديو.' }[e.code];
        toast(msg || errMsg(e), 'bad', 6000);
      } finally {
        removeEventListener('beforeunload', guard);
        job = null; if ($('#tvBox')) draw();
      }
    }
    const api = {
      html,
      bind() { draw(); },
      get value() { return value; },
      get busy() { return !!job; },
      cancel() { if (job) { job.stop = true; try { job.conv && job.conv.cancel(); } catch {} } },
      onReady: null,
    };
    return api;
  };
})();
