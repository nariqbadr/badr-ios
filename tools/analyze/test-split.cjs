/* Bawazir Library — split a whole-surah recitation into ayahs.
 * Input: loudness envelope (dB every HOP seconds) of the decoded recording + letter count of each ayah.
 * 1) Candidates = "valleys": stretches at least 6 dB quieter than the surrounding speech (works with mosque reverb,
 *    where pauses never reach real silence).
 * 2) Dynamic programming picks one valley per ayah boundary: each ayah should last about (letters × reciting rate),
 *    and long/deep valleys are preferred. The rate is re-estimated and the alignment re-run.
 */
(function (root) {
'use strict';
const HOP = 0.02;

function smooth(a, w) { const n = a.length, o = new Float32Array(n); let s = 0; const h = w >> 1; for (let i = 0; i < n + h; i++) { if (i < n) s += a[i]; if (i - w >= 0) s -= a[i - w]; const c = i - h; if (c >= 0 && c < n) o[c] = s / Math.min(w, i + 1, n - (i - w + 1)); } return o; }
function pct(arr, p) { const s = Float32Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; }
/** 75th percentile in a ±1 s window, computed on a 100 ms grid for speed. */
function localRef(L) {
  const g = 5, m = Math.ceil(L.length / g), coarse = new Float32Array(m);
  for (let i = 0; i < m; i++) { let s = 0, c = 0; for (let j = i * g; j < Math.min(L.length, i * g + g); j++) { s += L[j]; c++; } coarse[i] = s / c; }
  const W = 10, ref = new Float32Array(m), buf = [];
  for (let i = 0; i < m; i++) { buf.length = 0; for (let j = Math.max(0, i - W); j <= Math.min(m - 1, i + W); j++) buf.push(coarse[j]); buf.sort((a, b) => a - b); ref[i] = buf[Math.floor(.75 * (buf.length - 1))]; }
  const out = new Float32Array(L.length); for (let i = 0; i < L.length; i++) out[i] = ref[Math.min(m - 1, Math.floor(i / g))];
  return out;
}
function candidates(E) {
  const L = smooth(E, 3), R = localRef(L), floor = pct(L, .03), speech = pct(L, .6);
  const thr = floor + .35 * (speech - floor);
  let a = 0; while (a < L.length && L[a] <= thr) a++;
  let b = L.length - 1; while (b > 0 && L[b] <= thr) b--; b++;
  const C = []; let i = a;
  while (i < b) {
    if (R[i] - L[i] <= 6) { i++; continue; }
    let j = i, depth = 0; while (j < b && R[j] - L[j] > 6) { depth = Math.max(depth, R[j] - L[j]); j++; }
    if ((j - i) * HOP >= .08) C.push({ s: i * HOP, e: j * HOP, depth, dur: (j - i) * HOP });
    i = j;
  }
  return { t0: a * HOP, t1: b * HOP, C };
}
const strength = c => Math.min(c.dur, 1.2) / 1.2 * .6 + Math.min(c.depth, 25) / 25 * .4;

/** @returns [[startSec, endSec], ...] for each ayah */
function align(surah, t0, t1, C, w, beta = 2, alpha = 1) {
  const N = w.length, K = C.length, basW = (surah === 1 || surah === 9) ? 0 : 19;
  const cs = [t0, ...C.map(c => c.s)], ce = [t0, ...C.map(c => c.e)], st = [0, ...C.map(strength)];
  const sumW = w.reduce((a, b) => a + b, 0);
  let rate = (t1 - t0) / (sumW + basW), best = null;
  const INF = 1e18;
  for (let it = 0; it < 3; it++) {
    let f = new Float64Array(K + 1); const back = [];
    for (let j = 0; j <= K; j++) {
      const pre = cs[j] - t0; let c;
      if (j === 0) c = basW ? 1.5 : 0;
      else {
        const exp = Math.max(1.5, (basW || 8) * rate);
        c = Math.min(Math.abs(Math.log(Math.max(.05, pre) / exp)), Math.abs(Math.log(Math.max(.05, pre) / (2.2 * exp)))) ** 2 * .8 + (basW ? 0 : .8);
        if (pre > 4 * exp + 3) c += 50;
      }
      f[j] = c - (j ? beta * st[j] : 0);
    }
    for (let k = 1; k < N; k++) {
      const g = new Float64Array(K + 1).fill(INF), fr = new Int32Array(K + 1).fill(-1), exp = w[k - 1] * rate;
      for (let j = 1; j <= K; j++) {
        let bc = INF, bi = -1;
        for (let i = Math.max(0, j - 120); i < j; i++) {
          if (f[i] >= INF) continue;
          const d = cs[j] - ce[i]; if (d < .5) continue;
          const c = f[i] + alpha * Math.log(d / exp) ** 2;
          if (c < bc) { bc = c; bi = i; }
        }
        if (bi >= 0) { g[j] = bc - beta * st[j]; fr[j] = bi; }
      }
      f = g; back.push(fr);
    }
    const exp = w[N - 1] * rate; let bc = INF, bj = -1;
    for (let j = 0; j <= K; j++) { if (f[j] >= INF) continue; const d = t1 - ce[j]; if (d < .4) continue; const c = f[j] + alpha * Math.log(d / exp) ** 2; if (c < bc) { bc = c; bj = j; } }
    if (bj < 0) break;
    const idx = [bj]; for (let k = N - 2; k >= 0; k--) { bj = back[k][bj]; idx.unshift(bj); }
    best = idx;
    let spoken = 0; for (let k = 0; k < N; k++) spoken += (k + 1 < N ? cs[idx[k + 1]] : t1) - ce[idx[k]];
    rate = spoken / sumW;
  }
  if (!best) { const out = []; let acc = t0; w.forEach(x => { const d = (t1 - t0) * x / sumW; out.push([acc, acc + d]); acc += d; }); return out; }
  return best.map((b, k) => [ce[b], k + 1 < N ? cs[best[k + 1]] : t1]);
}
/** Letters per ayah (diacritics removed; the basmala is not counted in ayah 1 except al-Fatiha). */
function letterWeights(texts, surah) {
  return texts.map((t, i) => {
    t = String(t || '').replace(/^﻿/, '');
    if (i === 0 && surah !== 1 && surah !== 9 && /^بِسْمِ/.test(t)) t = t.split(/\s+/).slice(4).join(' ');
    return Math.max(4, t.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ\s]/g, '').length);
  });
}
/** Ayah times in ms with a little lead-in/out for clean cuts. */
function split(E, texts, surah) {
  const { t0, t1, C } = candidates(E);
  const A = align(surah, t0, t1, C, letterWeights(texts, surah));
  return A.map(([a, b], k) => [Math.max(0, Math.round(a * 1000 - 280)), Math.round(b * 1000 + (k + 1 < A.length ? 250 : 700))]);
}
/* ------------------------------------------------------------------ AI forced alignment (CTC) */
/**
 * Letters of the model vocabulary: Arabic base letters + alef wasla. Every other token (pad, harakat,
 * word separator, small waw/ya, dagger alef, tatweel…) is folded into "blank", so only letters must line up.
 */
const isLetter = ch => /[ء-غف-يٱ]/.test(ch);
/** Letters that sound alike or differ only in spelling convention share one class (alef forms, ya/alef maqsura…). */
const CANON = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه' };
const canon = ch => CANON[ch] || ch;
function lettersOf(text) { return [...String(text || '')].filter(isLetter); }
/**
 * Banded CTC Viterbi with free start/end and optional "filler" states.
 * A filler (lab = -1) sits between words/ayahs and can absorb audio that is not the next text:
 * a reciter repeating an ayah for emphasis, or going back a few words to re-join the meaning.
 * Then each ayah is matched to its FIRST complete reading and the next ayah starts after the repetition.
 * states: Int32Array of labels (0 blank, >0 letter class, -1 filler); cost: per-state filler cost (per frame).
 * Returns first & last frame of every state on the best path (-1 when unused).
 */
function ctcAlign(emis, NL, T, lab, expFrame, band, cost) {
  const S = lab.length, NEG = -1e30;
  const lo = new Int32Array(T), hi = new Int32Array(T);
  let a = 0, b = 0;
  for (let t = 0; t < T; t++) {
    while (a < S - 1 && expFrame[a] < t - band) a++;
    if (b < a) b = a;
    while (b < S - 1 && expFrame[b + 1] <= t + band) b++;
    lo[t] = a; hi[t] = b;
  }
  const off = new Float64Array(T + 1); for (let t = 0; t < T; t++) off[t + 1] = off[t] + (hi[t] - lo[t] + 1);
  const bp = new Uint8Array(off[T]);           // predecessor offset (0..3), 7 = fresh start
  // Allowed predecessor offsets per state (standard CTC + paths around fillers).
  const preds = []; for (let s = 0; s < S; s++) {
    const p = [0]; const L = lab[s];
    if (s >= 1) p.push(1);
    if (L > 0) { // letter: may skip the blank before it, or a blank+filler
      if (s >= 2 && lab[s - 1] === 0 && lab[s - 2] !== L) p.push(2);
      if (s >= 2 && lab[s - 1] === -1) { p.push(2); if (s >= 3 && lab[s - 3] !== L) p.push(3); }
    }
    if (L === -1 && s >= 2) p.push(2);          // filler right after a letter
    preds.push(p);
  }
  let prev = new Float64Array(S).fill(NEG), cur = new Float64Array(S).fill(NEG);
  let bestEnd = NEG, endT = -1, endS = -1;
  const lastLetter = (() => { for (let s = S - 1; s >= 0; s--) if (lab[s] > 0) return s; return S - 1; })();
  for (let t = 0; t < T; t++) {
    const base = t * NL, o = off[t];
    for (let s = lo[t]; s <= hi[t]; s++) {
      const L = lab[s], e = L === -1 ? -(cost[s] + (T - t) * 2e-6) : emis[base + L];   // tiny time bias: if an ayah is read twice, match the first reading
      let best = NEG, k = 0;
      for (const d of preds[s]) { const v = prev[s - d]; if (v > best) { best = v; k = d; } }
      if (s <= 1 && best < 0) { best = 0; k = 7; }                 // free start: audio before the text costs nothing
      cur[s] = best + e; bp[o + s - lo[t]] = k;
    }
    for (const s of [lastLetter, lastLetter + 1]) if (s < S && s >= lo[t] && s <= hi[t] && cur[s] > bestEnd) { bestEnd = cur[s]; endT = t; endS = s; } // free end
    if (t > 0) prev.fill(NEG, lo[t - 1], hi[t - 1] + 1);
    const tmp = prev; prev = cur; cur = tmp;
  }
  const first = new Int32Array(S).fill(-1), last = new Int32Array(S).fill(-1), score = new Float32Array(S), cnt = new Int32Array(S);
  let t = endT, s = endS;
  while (t >= 0 && s >= 0) {
    first[s] = t; if (last[s] < 0) last[s] = t;
    if (lab[s] > 0) { score[s] += emis[t * NL + lab[s]]; cnt[s]++; }
    const k = bp[off[t] + s - lo[t]];
    if (k === 7) break;
    s -= k; t--;
  }
  for (let i = 0; i < S; i++) if (cnt[i]) score[i] /= cnt[i];
  return { first, last, score };
}
/**
 * Rough-but-reliable anchors from what the model itself heard: greedy-decode the letters, then align that
 * letter stream with the Quran text (banded Needleman–Wunsch). Every text letter gets an approximate frame,
 * typically within a second — far better than pause-based guesses on long ayahs.
 */
function anchorsFromGreedy(emis, NL, T, lab) {
  const heard = [], hf = [];
  let prev = 0;
  for (let t = 0; t < T; t++) {
    let bi = 0, bv = -Infinity; for (let c = 0; c < NL; c++) { const v = emis[t * NL + c]; if (v > bv) { bv = v; bi = c; } }
    if (bi !== prev && bi !== 0) { heard.push(bi); hf.push(t); }
    prev = bi;
  }
  const ref = [], refIdx = []; for (let s = 0; s < lab.length; s++) if (lab[s] > 0) { ref.push(lab[s]); refIdx.push(s); }
  const N = ref.length, M = heard.length, out = new Float64Array(lab.length).fill(-1);
  if (!M || !N) return null;
  const B = Math.max(600, Math.min(2500, Math.round(Math.max(N, M) * .12)));
  const W = 2 * B + 1, NEG = -1e9;
  const tb = new Uint8Array((N + 1) * W);          // 0 diag, 1 up (skip ref), 2 left (skip heard)
  let prevRow = new Float64Array(W).fill(NEG), cur = new Float64Array(W).fill(NEG);
  const centre = i => Math.round(i * M / N);
  // row 0
  for (let d = 0; d < W; d++) { const j = centre(0) - B + d; if (j >= 0 && j <= M) { prevRow[d] = -j * .5; tb[d] = 2; } }
  for (let i = 1; i <= N; i++) {
    cur.fill(NEG); const c0 = centre(i), p0 = centre(i - 1);
    for (let d = 0; d < W; d++) {
      const j = c0 - B + d; if (j < 0 || j > M) continue;
      let best = NEG, k = 0;
      const pd = j - 1 - (p0 - B); if (j >= 1 && pd >= 0 && pd < W && prevRow[pd] > NEG) { const v = prevRow[pd] + (ref[i - 1] === heard[j - 1] ? 2 : -1); if (v > best) { best = v; k = 0; } }
      const pu = j - (p0 - B); if (pu >= 0 && pu < W && prevRow[pu] > NEG) { const v = prevRow[pu] - 1; if (v > best) { best = v; k = 1; } }
      if (d >= 1 && cur[d - 1] > NEG) { const v = cur[d - 1] - .5; if (v > best) { best = v; k = 2; } }
      cur[d] = best; tb[i * W + d] = k;
    }
    const tmp = prevRow; prevRow = cur; cur = tmp;
  }
  // traceback from (N, M)
  let i = N, j = M;
  while (i > 0) {
    const d = j - (centre(i) - B); if (d < 0 || d >= W) { i--; continue; }
    const k = tb[i * W + d];
    if (k === 0) { if (ref[i - 1] === heard[j - 1]) out[refIdx[i - 1]] = hf[j - 1]; i--; j--; }
    else if (k === 1) i--;
    else { if (j === 0) i--; else j--; }
  }
  // interpolate unmatched letters, then give every state the frame of its neighbourhood
  let last = -1;
  for (let s = 0; s < lab.length; s++) { if (out[s] >= 0) { if (last >= 0 && s - last > 1) { const a = out[last], b = out[s]; for (let q = last + 1; q < s; q++) out[q] = a + (b - a) * (q - last) / (s - last); } last = s; } }
  let firstK = out.findIndex(v => v >= 0); if (firstK < 0) return null;
  for (let s = 0; s < firstK; s++) out[s] = out[firstK];
  for (let s = last + 1; s < lab.length; s++) out[s] = out[last];
  return Int32Array.from(out, v => Math.round(v));
}

/**
 * Exact ayah times from the model output.
 * texts: ayah texts; rough: [[startMs,endMs]] from split(); E: loudness envelope for clean cut points.
 * Returns { ayahs: [[startMs,endMs]], weak: [ayah numbers whose recognition was uncertain], repeats: [ayahs followed by a repetition] }.
 */
function aiSplit(emis, NL, T, frameMs, letterClass, texts, surah, rough, E, opts = {}) {
  const segs = []; // [ayahIndex (-1 = basmala), words[]]
  const firstAyah = opts.firstAyah || 1, withBasmala = opts.basmala != null ? opts.basmala : (firstAyah === 1 && surah !== 1 && surah !== 9);
  if (withBasmala) segs.push([-1, 'بسم الله الرحمن الرحيم'.split(' ')]);
  texts.forEach((t, i) => {
    let w = String(t || '').replace(/^\uFEFF/, '').split(/\s+/).filter(Boolean);
    if (i === 0 && firstAyah === 1 && surah !== 1 && surah !== 9 && /^بِسْمِ/.test(w[0] || '')) w = w.slice(4);
    segs.push([i, w]);
  });
  const lab = [0], expF = [0], cost = [0], segFirst = [], segLast = [], segWords = [];
  const AYAH_FILL = (globalThis.BZ_FILL || [1.1, 1.6])[0], WORD_FILL = (globalThis.BZ_FILL || [1.1, 1.6])[1];      // per-frame cost of treating audio as repetition
  segs.forEach(([i, words], n) => {
    const r0 = i < 0 ? Math.max(0, rough[0][0] - 4000) : rough[i][0], r1 = i < 0 ? rough[0][0] : rough[i][1];
    const letters = []; words.forEach((w, wi) => lettersOf(w).forEach((ch, k, arr) => { const c = letterClass[canon(ch)]; if (c) letters.push([c, wi, k === arr.length - 1]); }));
    segFirst.push(-1); segLast.push(-1);
    const wl = []; // per word: [state of its first letter, letters before it]
    letters.forEach(([c, wi, wordEnd], k) => {
      const newWord = k === 0 || letters[k - 1][1] !== wi;
      const ef = Math.round((r0 + (r1 - r0) * (k + .5) / letters.length) / frameMs);
      if (lab.length && lab[lab.length - 1] > 0 && lab[lab.length - 1] === c) { lab.push(0); expF.push(ef); cost.push(0); } // CTC needs a blank between equal letters
      lab.push(c); expF.push(ef); cost.push(0);
      if (newWord) wl.push([lab.length - 1, k]);
      if (segFirst[n] < 0) segFirst[n] = lab.length - 1;
      segLast[n] = lab.length - 1;
      lab.push(0); expF.push(ef); cost.push(0);
      const ayahEnd = k === letters.length - 1;
      if (ayahEnd && n + 1 < segs.length) { lab.push(-1); expF.push(ef); cost.push(AYAH_FILL); }
      else if (wordEnd && !ayahEnd) { lab.push(-1); expF.push(ef); cost.push(WORD_FILL); }
    });
    segWords.push([wl, letters.length]);
  });
  // expected frames must not decrease
  for (let k = 1; k < expF.length; k++) if (expF[k] < expF[k - 1]) expF[k] = expF[k - 1];
  // Anchor the text to the audio using what the model heard (robust even when pauses mislead).
  const heardAnchors = anchorsFromGreedy(emis, NL, T, lab);
  const expFrames = heardAnchors || Int32Array.from(expF);
  for (let k = 1; k < expFrames.length; k++) if (expFrames[k] < expFrames[k - 1]) expFrames[k] = expFrames[k - 1];
  const band = Math.round((heardAnchors ? 10000 : 30000) / frameMs);
  const { first, last, score } = ctcAlign(emis, NL, T, Int32Array.from(lab), expFrames, band, Float32Array.from(cost));
  const { C } = candidates(E);
  // If the audio absorbed just before an ayah is itself a full reading of that ayah (read twice for emphasis),
  // use that first reading.
  const firstOverride = {};
  segs.forEach(([i], n) => {
    if (i < 0) return;
    const f = segFirst[n] - 1; if (f < 0 || lab[f] !== -1 || first[f] < 0) return;
    const f0 = first[f], f1 = last[f]; if ((f1 - f0 + 1) * frameMs < 1500) return;
    const ls = []; for (let k = segFirst[n]; k <= segLast[n]; k++) if (lab[k] > 0) ls.push(0, lab[k]); ls.push(0);
    const Tn = f1 - f0 + 1, sub = emis.subarray(f0 * NL, (f1 + 1) * NL);
    const r = ctcAlign(sub, NL, Tn, Int32Array.from(ls), new Int32Array(ls.length), Tn + 1, new Float32Array(ls.length));
    let sc = 0, nl = 0, okAll = true; for (let k = 1; k < ls.length; k += 2) { if (r.first[k] < 0) okAll = false; sc += r.score[k]; nl++; }
    if (okAll && sc / nl > -2.0) firstOverride[n] = [f0 + r.first[1], f0 + r.last[ls.length - 2]];
  });
  const out = [], weak = [], repeats = [];
  segs.forEach(([i], n) => {
    if (i < 0) return;
    const a0 = segFirst[n], a1 = segLast[n];
    const ov = firstOverride[n];
    let ms = (ov ? ov[0] : first[a0]) * frameMs;
    let v = null; for (const c of C) { const e = c.e * 1000; if (e <= ms + 160 && e >= ms - 1500 && (!v || e > v.e * 1000)) v = c; }
    // Never start late: the model marks a letter a little after it is actually heard (and soft onsets like
    // hamza/alef are quiet), so begin inside the pause before it — clipping the first word is worse than
    // a moment of silence.
    let st = v ? Math.min(v.e * 1000 - 300, ms - 350, Math.max(v.s * 1000, (v.s * 1000 + v.e * 1000) / 2)) : ms - 450;
    // …but not inside the previous ayah's last word (when the reciter joins two ayahs without a pause).
    const pl = n > 0 ? segLast[n - 1] : -1, prevEnd = pl >= 0 && last[pl] >= 0 ? (last[pl] + 1) * frameMs + 150 : 0;
    if (st < prevEnd) st = Math.min(prevEnd, ms - 120) < prevEnd - 400 ? (prevEnd + ms) / 2 : Math.max(prevEnd, Math.min(ms - 120, (prevEnd + ms) / 2));
    // End: just after this ayah's own last letter (a repetition that follows is not included).
    const endMs = ((ov ? ov[1] : last[a1]) + 1) * frameMs;
    let w = null; for (const c of C) { const s0 = c.s * 1000; if (s0 >= endMs - 300 && s0 <= endMs + 2500 && (!w || s0 < w.s * 1000)) w = c; }
    let en = w ? Math.min(w.s * 1000 + 450, w.e * 1000) : endMs + 700;
    let sc = 0, nl = 0; for (let k = a0; k <= a1; k++) if (lab[k] > 0) { sc += score[k]; nl++; } sc /= Math.max(1, nl);
    if (!(sc > -2.2) || first[a0] < 0) weak.push(i + 1);
    const f = a1 + 2 < lab.length && lab[a1 + 2] === -1 ? a1 + 2 : -1;
    if (f >= 0 && first[f] >= 0 && (last[f] - first[f] + 1) * frameMs > 1500) repeats.push(i + 1);
    out.push([Math.max(0, Math.round(st)), Math.round(Math.max(en, st + 400))]);
  });
  const durMs = T * frameMs;
  // Keep each ayah clear of the next one's first letter, and never before the previous ayah's last letter.
  for (let k = 0; k < out.length; k++) {
    if (k + 1 < out.length) out[k][1] = Math.min(out[k][1], Math.max(out[k][0] + 400, out[k + 1][0] + 300));
    out[k][1] = Math.min(out[k][1], durMs);
  }
  // Word timing for the "word by word" animation: [fraction of the ayah's letters before the word ×1000, ms].
  const words = [];
  segs.forEach(([i], n) => {
    if (i < 0) return;
    const [wl, nl] = segWords[n];
    words.push(wl.filter(([st]) => first[st] >= 0).map(([st, k]) => [Math.round(k / Math.max(1, nl) * 1000), first[st] * frameMs]));
  });
  return { ayahs: out, weak, repeats, words };
}

/**
 * Which ayahs does a recording contain? (an uploaded recitation may be any part of a surah)
 * Local alignment (Smith–Waterman) of the first and last ~120 heard letters against the whole surah text.
 * Returns [firstAyah, lastAyah] (1-based) or null when the recording does not match the surah.
 */
function findRange(emis, NL, T, letterClass, texts, surah) {
  const heard = []; let prev = 0;
  for (let t = 0; t < T; t++) { let bi = 0, bv = -Infinity; for (let c = 0; c < NL; c++) { const v = emis[t * NL + c]; if (v > bv) { bv = v; bi = c; } } if (bi !== prev && bi !== 0) heard.push(bi); prev = bi; }
  if (heard.length < 8) return null;
  const ref = [], refAyah = [];
  texts.forEach((tx, i) => { let w = String(tx || '').split(/\s+/).filter(Boolean); if (i === 0 && surah !== 1 && surah !== 9 && /^بِسْمِ/.test(w[0] || '')) w = w.slice(4); lettersOf(w.join(' ')).forEach(ch => { const c = letterClass[canon(ch)]; if (c) { ref.push(c); refAyah.push(i); } }); });
  const sw = q => {
    const N = ref.length, M = q.length; let pv = new Float32Array(M + 1), cu = new Float32Array(M + 1), pS = new Int32Array(M + 1), cS = new Int32Array(M + 1);
    let best = 0, bestStart = 0, bestEnd = 0;
    for (let i = 1; i <= N; i++) {
      cu[0] = 0; cS[0] = i;
      for (let j = 1; j <= M; j++) {
        let v = 0, st = i;
        const d = pv[j - 1] + (ref[i - 1] === q[j - 1] ? 2 : -1); if (d > v) { v = d; st = pS[j - 1]; }
        const up = pv[j] - 1; if (up > v) { v = up; st = pS[j]; }
        const lf = cu[j - 1] - 1; if (lf > v) { v = lf; st = cS[j - 1]; }
        cu[j] = v; cS[j] = st;
        if (v > best) { best = v; bestStart = st; bestEnd = i - 1; }
      }
      let x = pv; pv = cu; cu = x; x = pS; pS = cS; cS = x;
    }
    return { best, start: bestStart, end: bestEnd };
  };
  const W = Math.min(120, heard.length);
  const head = sw(heard.slice(0, W)), tail = sw(heard.slice(-W));
  if (head.best < W * .6 || tail.best < W * .6) return null;
  const a = refAyah[Math.min(ref.length - 1, head.start)], b = refAyah[Math.min(ref.length - 1, tail.end)];
  return b >= a ? [a + 1, b + 1] : null;
}

/**
 * Full analysis of an uploaded recitation: find its ayah range, align it, and drop a partial ayah at either
 * edge (a clip that starts or ends mid-ayah). Returns { surah, ayahs: [[n, startMs, endMs]], words } or null.
 */
function analyzeRecording(emis, NL, T, frameMs, letterClass, allTexts, surah, E) {
  const rg = findRange(emis, NL, T, letterClass, allTexts, surah); if (!rg) return null;
  let [a, b] = rg;
  for (let pass = 0; pass < 3; pass++) {
    const sub = allTexts.slice(a - 1, b);
    const r = aiSplit(emis, NL, T, frameMs, letterClass, sub, surah, split(E, sub, surah), E, { firstAyah: a, basmala: a === 1 && surah !== 1 && surah !== 9 });
    const weak = new Set(r.weak);
    let na = a, nb = b;
    if (weak.has(a) || weak.has(1)) { /* weak numbers are 1-based within sub */ }
    if (weak.has(1) && b > a) na = a + 1;
    if (weak.has(b - a + 1) && nb > na) nb = b - 1;
    if (na === a && nb === b) {
      return { surah, ayahs: r.ayahs.map(([s0, e0], i) => [a + i, s0, e0]), words: r.words, weak: r.weak.map(k => a + k - 1) };
    }
    a = na; b = nb;
  }
  return null;
}

/**
 * Recognise a recording without being told what it is: which surah(s) and which parts are recited, and when.
 * Handles prayer recordings (al-Fatiha before the surah, two rak'ahs, takbirat, silence) and wrong/missing labels.
 * The heard letters are matched against the whole Qur'an with 5-letter seeds, voted per window by diagonal,
 * then consecutive windows that move forward through the text are chained into segments.
 * quran: 114 arrays of imla'i ayah texts. Returns [{ surah, from, to, f0, f1, letters }] in time order.
 */
function identify(emis, NL, T, letterClass, quran) {
  const heard = [], hf = []; let prev = 0;
  for (let t = 0; t < T; t++) { let bi = 0, bv = -Infinity; for (let c = 0; c < NL; c++) { const v = emis[t * NL + c]; if (v > bv) { bv = v; bi = c; } } if (bi !== prev && bi !== 0) { heard.push(bi); hf.push(t); } prev = bi; }
  if (heard.length < 30) return [];
  // Reference: every letter of the Qur'an with its surah/ayah.
  const R = [], RS = [], RA = [];
  quran.forEach((texts, si) => (texts || []).forEach((tx, i) => {
    let w = String(tx || '').split(/\s+/).filter(Boolean);
    if (i === 0 && si !== 0 && si !== 8 && /^\ufeff?(بِسْمِ|بسم)/.test(w[0] || '')) w = w.slice(4);
    lettersOf(w.join(' ')).forEach(ch => { const c = letterClass[canon(ch)]; if (c) { R.push(c); RS.push(si + 1); RA.push(i + 1); } });
  }));
  const K = 5, B = 61, N = R.length;
  const key = (a, i) => { let h = 0; for (let k = 0; k < K; k++) h = h * B + a[i + k]; return h; };
  const rk = new Float64Array(Math.max(0, N - K + 1)); for (let i = 0; i + K <= N; i++) rk[i] = key(R, i);
  const ord = Int32Array.from({ length: rk.length }, (_, i) => i).sort((x, y) => rk[x] - rk[y] || x - y);
  const lookup = h => { let lo = 0, hi = ord.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rk[ord[m]] < h) lo = m + 1; else hi = m; } const out = []; while (lo < ord.length && rk[ord[lo]] === h && out.length < 400) out.push(ord[lo++]); return out; };
  const hits = []; // per heard position: ref positions sharing its 5-gram
  for (let j = 0; j + K <= heard.length; j++) { const l = lookup(key(heard, j)); hits.push(l.length > 250 ? [] : l); }
  // Window vote.
  const W = 48, STEP = 16, BIN = 24, win = [];
  for (let j0 = 0; j0 < hits.length; j0 += STEP) {
    const j1 = Math.min(hits.length, j0 + W), votes = new Map();
    for (let j = j0; j < j1; j++) for (const p of hits[j]) { const b = Math.floor((p - j) / BIN); for (const bb of [b, b + 1]) { let v = votes.get(bb); if (!v) votes.set(bb, v = new Set()); v.add(j); } }
    let best = null, bs = 0; for (const [b, v] of votes) if (v.size > bs) { bs = v.size; best = b; }
    if (bs < Math.max(5, (j1 - j0) * .14)) { win.push(null); continue; }
    const ps = []; for (let j = j0; j < j1; j++) for (const p of hits[j]) { const b = Math.floor((p - j) / BIN); if (b === best || b + 1 === best) { ps.push(p - j + Math.round((j0 + j1) / 2)); break; } }
    ps.sort((a, b) => a - b);
    win.push({ j0, j1, p: ps[ps.length >> 1], score: bs });
  }
  // Chain windows that advance through the text (allowing a reciter to step back and repeat a little).
  const segs = []; let cur = null, gap = 0;
  win.forEach(w => {
    if (!w) { if (cur && ++gap > 3) { segs.push(cur); cur = null; } return; }
    if (cur) {
      const dj = w.j0 - cur.lastJ, dp = w.p - cur.lastP;
      if (dp > -STEP * 6 && dp < dj * 2.2 + BIN * 3 && RS[Math.min(N - 1, Math.max(0, w.p))] === cur.surah) { cur.lastJ = w.j0; cur.lastP = w.p; cur.pMax = Math.max(cur.pMax, w.p); cur.pMin = Math.min(cur.pMin, w.p); cur.jEnd = w.j1; cur.n++; gap = 0; return; }
      segs.push(cur);
    }
    const sp = Math.min(N - 1, Math.max(0, w.p));
    cur = { surah: RS[sp], j0: w.j0, jEnd: w.j1, lastJ: w.j0, lastP: w.p, pMin: w.p, pMax: w.p, n: 1 }; gap = 0;
  });
  if (cur) segs.push(cur);
  const half = Math.round(W / 2);
  return segs.filter(s => s.n >= 2 || s.jEnd - s.j0 >= 40).map(s => {
    const a = Math.max(0, s.pMin - half), b = Math.min(N - 1, s.pMax + half);
    let from = RA[a], to = RA[b];
    if (RS[a] !== s.surah) from = 1;
    if (RS[b] !== s.surah) to = (quran[s.surah - 1] || []).length;
    return { surah: s.surah, from, to, f0: hf[s.j0], f1: hf[Math.min(hf.length - 1, s.jEnd + K)], letters: s.jEnd - s.j0 };
  });
}

/** Letters of an ayah (canonical), for comparing two ayahs. */
const ayahKey = (quran, s, n) => { let t = String(((quran[s - 1] || [])[n - 1]) || ''); if (n === 1 && s !== 1 && s !== 9) t = t.replace(/^\ufeff?(بِسْمِ|بسم)\S*\s+\S+\s+\S+\s+\S+\s*/, ''); return lettersOf(t).map(canon).join(''); };
function editRatio(a, b) {
  if (!a || !b) return 0; const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) { cur[0] = i; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); [prev, cur] = [cur, prev]; }
  return 1 - prev[n] / Math.max(m, n);
}
/** Is ayah n of surah s (almost) the same words as some ayah of surah t? */
function twinIn(quran, s, n, t) {
  const a = ayahKey(quran, s, n); if (a.length < 12) return false;
  return (quran[t - 1] || []).some((_, i) => { const b = ayahKey(quran, t, i + 1); return Math.abs(a.length - b.length) <= a.length * .2 && editRatio(a, b) >= .85; });
}

/**
 * Fully automatic analysis of an uploaded recitation: recognise the surah, time every part of it that is
 * recited (several parts when the recording has more than one rak'ah) and skip al-Fatiha in prayer recordings.
 * hint: the surah typed by the admin (used only to break a tie). Returns { surah, ayahs, words, parts, others, prayer } or null.
 */
function analyzeAuto(emis, NL, T, frameMs, letterClass, quran, E, hint = 0, eHopMs = 20, only = null) {
  let segs = identify(emis, NL, T, letterClass, quran);
  // the admin chose which surahs the recording has: anything else heard is ignored (al-Fatiha stays, to spot prayers)
  if (only && only.size) segs = segs.filter(s => only.has(s.surah) || s.surah === 1);
  if (!segs.length) return null;
  const prayer = segs.some(s => s.surah === 1) && segs.some(s => s.surah !== 1) && !(only && only.has(1));
  const tally = new Map(); segs.forEach(s => { if (prayer && s.surah === 1) return; tally.set(s.surah, (tally.get(s.surah) || 0) + s.letters + (s.surah === hint ? 20 : 0)); });
  if (!tally.size) return null;
  /** Time every part of surah sn that is recited. */
  const timeOf = sn => {
    const texts = quran[sn - 1];
    const parts = [];
    // Join parts that follow each other closely (a pause or a repeated phrase split one reading in two).
    segs.filter(s => s.surah === sn).forEach(s => { const p = parts[parts.length - 1]; if (p && s.f0 - p.f1 < 6000 / frameMs && s.from >= p.from && s.from <= p.to + 2) { p.f1 = s.f1; p.to = Math.max(p.to, s.to); } else parts.push({ ...s }); });
    const ayahs = [], words = [], weak = [];
    for (const p of parts) {
      const pad = Math.round(2500 / frameMs), f0 = Math.max(0, p.f0 - pad), f1 = Math.min(T, p.f1 + pad);
      const sub = emis.subarray(f0 * NL, f1 * NL), ratio = frameMs / eHopMs;
      const Es = E ? E.subarray(Math.floor(f0 * ratio), Math.ceil(f1 * ratio)) : E;
      const r = analyzeRecording(sub, NL, f1 - f0, frameMs, letterClass, texts, sn, Es);
      if (!r) continue;
      const off = f0 * frameMs, last = ayahs.length ? ayahs[ayahs.length - 1][0] : 0;
      r.ayahs.forEach(([n, a, b], i) => { if (n <= last) return; ayahs.push([n, a + off, b + off]); words.push((r.words[i] || []).map(([fr, ms]) => [fr, ms + off])); });
      (r.weak || []).forEach(n => { if (n > last) weak.push(n); });
    }
    return { surah: sn, ayahs, words, weak, parts: parts.length };
  };
  // the surah heard most; when it cannot be timed, the next one (a recording of single ayahs from several surahs)
  let surah = 0, main = null;
  for (const [sn] of [...tally].sort((x, y) => y[1] - x[1])) { const t = timeOf(sn); if (t.ayahs.length) { surah = sn; main = t; break; } }
  if (!main) return null;
  // the other surahs of the same recording (a prayer that goes on from al-Jinn to al-Muzzammil, a whole juz…), in time order
  const others = [...new Set(segs.filter(s => s.surah !== surah && !(prayer && s.surah === 1)).map(s => s.surah))];
  let extra = others.map(timeOf).filter(x => x.ayahs.length);   // even a single ayah (آيات السكينة: al-Baqarah 248 alone)
  // …but not a «mutashabih»: one or two ayahs that are (nearly) word for word an ayah of a surah already in the recording
  // (al-A'raf 45 is Hud 19 without «هم») — that is the same surah heard again, not a new one
  const held = [main, ...extra.filter(x => x.ayahs.length >= 3)];
  extra = extra.filter(x => !(x.ayahs.length <= 2 && x.ayahs.every(([n]) => held.some(h => h.surah !== x.surah && twinIn(quran, x.surah, n, h.surah)))));
  // a surah the quick scan missed between two it heard (a whole juz: al-Mulk, [al-Qalam], al-Haqqah…): the time between
  // them is long and the surahs between them in the mushaf are not there — each one is looked for in that time on its own
  try {
    const span = x => [Math.min(...x.ayahs.map(y => y[1])), Math.max(...x.ayahs.map(y => y[2]))];
    for (let round = 0; round < 3; round++) {
      const all = [main, ...extra].filter(x => x.ayahs.length >= 3).map(x => { const [a, b] = span(x); return { s: x.surah, a, b }; }).sort((x, y) => x.a - y.a);
      let added = false;
      for (let i = 0; i + 1 < all.length; i++) {
        const A = all[i], B = all[i + 1];
        if (B.a - A.b < 45000 || B.s - A.s < 2 || B.s - A.s > 6) continue;
        let from = A.b;
        for (let sn = A.s + 1; sn < B.s; sn++) {
          if (all.some(x => x.s === sn) || !quran[sn - 1] || (only && only.size && !only.has(sn))) continue;
          const f0 = Math.max(0, Math.floor((from - 300) / frameMs)), f1 = Math.min(T, Math.ceil((B.a + 300) / frameMs));
          if (f1 - f0 < 20000 / frameMs) break;
          const sub = emis.subarray(f0 * NL, f1 * NL), ratio = frameMs / eHopMs;
          const Es = E ? E.subarray(Math.floor(f0 * ratio), Math.ceil(f1 * ratio)) : E;
          let r = null; try { r = analyzeRecording(sub, NL, f1 - f0, frameMs, letterClass, quran[sn - 1], sn, Es); } catch { r = null; }
          if (!r || !r.ayahs || r.ayahs.length < Math.min(3, quran[sn - 1].length)) continue;
          const off = f0 * frameMs;
          const x = { surah: sn, ayahs: r.ayahs.map(([n, a, b]) => [n, a + off, b + off]), words: r.ayahs.map((_, k) => (r.words[k] || []).map(([fr, ms]) => [fr, ms + off])), weak: r.weak || [], parts: 1 };
          extra.push(x); if (!others.includes(sn)) others.push(sn); added = true;
          from = span(x)[1];
        }
      }
      if (!added) break;
    }
    extra.sort((x, y) => x.ayahs[0][1] - y.ayahs[0][1]);
  } catch (e) { /* the gap search is a bonus: what was found stays */ }
  // al-Fatiha in a prayer recording: timed too (one entry per rak'ah), kept apart from the surahs so it never names or
  // classifies the recording — the clip maker shows it like any other ayah
  const fatiha = [];
  if (prayer && quran[0]) {
    const fp = [];
    segs.filter(s => s.surah === 1).sort((x, y) => x.f0 - y.f0).forEach(s => { const p = fp[fp.length - 1]; if (p && s.f0 - p.f1 < 6000 / frameMs && s.from >= p.from) { p.f1 = Math.max(p.f1, s.f1); p.to = Math.max(p.to, s.to); } else fp.push({ ...s }); });
    for (const p of fp.slice(0, 6)) {
      const pad = Math.round(1500 / frameMs), f0 = Math.max(0, p.f0 - pad), f1 = Math.min(T, p.f1 + pad);
      const sub = emis.subarray(f0 * NL, f1 * NL), ratio = frameMs / eHopMs;
      const Es = E ? E.subarray(Math.floor(f0 * ratio), Math.ceil(f1 * ratio)) : E;
      let r = null; try { r = analyzeRecording(sub, NL, f1 - f0, frameMs, letterClass, quran[0], 1, Es); } catch { r = null; }
      if (!r || !r.ayahs || r.ayahs.length < 2) continue;
      const off = f0 * frameMs;
      fatiha.push({ ayahs: r.ayahs.map(([n, a, b]) => [n, a + off, b + off]), words: r.ayahs.map((_, i) => (r.words[i] || []).map(([fr, ms]) => [fr, ms + off])) });
    }
  }
  // 7 Dec (2.24.53, the prayer of Sheikh Abdullah al-Musa): checked on the recording itself —
  // 1) al-Fatiha's last ayah ends where the reciter stops (its «آمين» kept, the silence after it not): it ran on over the
  //    surah's first ayah, and the following stayed on al-Fatiha while the surah was recited
  if (fatiha.length && E && E.length) {
    const loud = pct(E, 0.7), quiet = loud - 10, need = Math.round(1200 / eHopMs);
    fatiha.forEach(x => {
      const n = x.ayahs.length - 1, w = x.words[n] || [], end0 = x.ayahs[n][2];
      const pen = w.length >= 2 ? w[w.length - 2][1] : x.ayahs[n][1];
      let run = 0, end = end0;
      for (let i = Math.max(0, Math.floor((pen + 800) / eHopMs)); i < E.length && i * eHopMs < end0; i++) {
        if (E[i] < quiet) { if (++run >= need) { end = Math.round((i - run + 1) * eHopMs); break; } } else run = 0;
      }
      if (end < end0 && end > pen + 500) {
        x.ayahs[n][2] = end;
        if (w.length >= 2 && w[w.length - 1][1] >= end - 200) w[w.length - 1][1] = Math.round(pen + (end - pen) * 0.35);
      }
    });
  }
  // 2) no surah ayah inside al-Fatiha (an ayah heard over «وَلَا الضَّالِّينَ» or its «آمين»), and none of another surah
  //    over the main surah's own time (a second reading of the same sound)
  //    (inside = before the last word of «وَلَا الضَّالِّينَ» was heard: the end of al-Fatiha's last ayah can run on over
  //    the surah's first ayah when no silence was found after it, and that first ayah is kept)
  const inFat = t => fatiha.some(x => { const n = x.ayahs.length - 1, w = x.words[n] || [], lw = w.length ? w[w.length - 1][1] : x.ayahs[n][2] - 400;
    return t > x.ayahs[0][1] - 500 && t < Math.min(lw + 500, x.ayahs[n][2] - 400); });
  const keepIdx = (ay, ok) => ay.map((a, i) => ok(a) ? i : -1).filter(i => i >= 0);
  if (fatiha.length) {
    const k = keepIdx(main.ayahs, a => !inFat(a[1]));
    if (k.length && k.length < main.ayahs.length) { main.ayahs = k.map(i => main.ayahs[i]); main.words = k.map(i => main.words[i]); }
  }
  const overMain = (a0, a1) => main.ayahs.some(([, b0, b1]) => Math.min(a1, b1) - Math.max(a0, b0) > 0.5 * (a1 - a0));
  for (let j = extra.length - 1; j >= 0; j--) {
    const x = extra[j], k = keepIdx(x.ayahs, a => !inFat(a[1]) && !overMain(a[1], a[2]));
    if (!k.length) { extra.splice(j, 1); continue; }
    if (k.length < x.ayahs.length) { x.ayahs = k.map(i => x.ayahs[i]); if (x.words) x.words = k.map(i => x.words[i]); }
  }
  // 3) al-Fatiha never runs into the next recited ayah
  const starts = [...main.ayahs.map(a => a[1]), ...extra.flatMap(x => x.ayahs.map(a => a[1]))];
  //    and a surah's ayah ends where al-Fatiha after it begins (the next rak'ah)
  const fStarts = fatiha.map(x => x.ayahs[0][1]);
  [main.ayahs, ...extra.map(x => x.ayahs)].forEach(ay => ay.forEach(a => { fStarts.forEach(f => { if (a[1] < f && a[2] > f) a[2] = f; }); }));
  fatiha.forEach(x => { const n = x.ayahs.length - 1, nx = starts.filter(t => t > x.ayahs[n][1]); if (nx.length) x.ayahs[n][2] = Math.min(x.ayahs[n][2], Math.min(...nx)); });
  return { surah, ayahs: main.ayahs, words: main.words, weak: main.weak, parts: main.parts, others, extra, prayer, fatiha };
}

const api = { twinIn, editRatio, canon, findRange, analyzeRecording, identify, analyzeAuto, HOP, candidates, align, letterWeights, split, ctcAlign, aiSplit, lettersOf, isLetter };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BZSplit = api;
})(typeof window !== 'undefined' ? window : globalThis);
