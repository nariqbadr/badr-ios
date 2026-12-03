"""Shared by rec.py and redo.py: where a rak'ah's cut ends."""

def echo_end(voiced, t, cap, gap=2.0):
    """The ruku' takbir said in full: the imam's «الله أكبر» and the muballigh's after it (3 Dec: «لحد ما المبلغ يقول الله
    أكبر»). From t (the imam's takbir), the sound goes on while its pauses are shorter than `gap` seconds, up to `cap`;
    the cut ends 0.4 s after the last of it. voiced: one bool per 10 ms."""
    i, stop, last = int(t * 100), min(len(voiced) - 1, int(cap * 100)), None
    while i < stop:
        if voiced[i]: last = i
        elif last is not None and i - last > gap * 100: break
        i += 1
    return t if last is None else min(cap, max(t, last / 100 + 0.4))

def takbir_end_before(voiced, sami, min_gap=2.0, back=40.0):
    """The ruku' takbir ends where the silence before «سمع الله لمن حمده» begins (3 Dec Isha, checked by ear-level probes:
    in Madinah the takbir comes 3–4 s after the last ayah, in Makkah right after it, the muballigh's with it). From the
    first sound of «سمع» (sami, s), back over its own sound, then over the silence (≥ min_gap s): the last sound before it
    + 0.4 s. None when there is no such silence."""
    i = int(sami * 100); lo = max(0, int((sami - back) * 100))
    k = i
    while k > lo and k > i - 300 and voiced[k]: k -= 1          # «سمع…» itself, up to 3 s
    j = k
    while j > lo and not voiced[j]: j -= 1
    if (k - j) / 100 < min_gap or j <= lo: return None
    return j / 100 + 0.4

def sami_after(words, t0, t1, norm, sami_w):
    """The first «سمع الله لمن حمده» after t0 (before t1) by the words: the word after a ≥ 6 s pause, followed by its words
    (not a takbir, not the next Fatiha). Its start, or None."""
    for a, b in zip(words, words[1:]):
        if a['e'] < t0: continue
        if a['e'] >= t1: break
        if b['s'] - a['e'] < 6.0: continue
        after = [norm(w['w'])[0] if norm(w['w']) else '' for w in words if b['s'] <= w['s'] <= b['s'] + 25][:5]
        if after and after[0] not in ('أكبر', 'اكبر') and 'لله' not in after[:3] and any(sami_w.search(x) for x in after): return b['s']
        if b['s'] - a['e'] >= 20: break
    return None
