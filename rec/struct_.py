"""The prayer's frame, from the words alone (no sound needed — so every recording kept in rec-log can be checked again):
the iqama, the salam that ends the prayer, the Fatiha of each loud rak'ah; and the guard that a cut must pass before it
is published.

7 Dec Fajr, Makkah: Whisper wrote the 1st rak'ah's «الحمد» as «الحبد», so its Fatiha was not found; the 2nd rak'ah was
taken for the 1st and the Quran played AFTER the salam (al-'Ankabut, from the broadcast) for the 2nd — and it was published.
Now: a Fatiha is a phrase heard closely (not one exact word); nothing after the salam is the prayer; the 1st Fatiha must
come within minutes of the iqama; and the guard holds back anything that does not look like the prayer, rak'ah by rak'ah."""
import re

AR_DIAC = re.compile('[ؐ-ًؚ-ٰٟۖ-ۭ]')

def norm(s):
    s = AR_DIAC.sub('', s)
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي'), ('ء', '')): s = s.replace(a, b)
    return re.sub(r'[^ء-ي ]', ' ', s).split()

FATIHA_LINES = ['الحمد لله رب العالمين', 'الرحمن الرحيم', 'مالك يوم الدين', 'اياك نعبد واياك نستعين', 'اهدنا الصراط المستقيم',
                'صراط الذين انعمت عليهم', 'غير المغضوب عليهم ولا الضالين']
SAMI = re.compile(r'^(سمع|سميع|سمعا|لمن)$|حم[يى]?د[هة]$')
SAMI_CORE = re.compile(r'^(سمع|سميع|سمعا)$|حم[يى]?د[هة]$')


def has_sami(xs):
    """«سمع الله لمن حمده» among these words: «لمن» alone is not it (7 Dec, Madinah Maghrib: «إن ذلك لمن عزم الأمور»
    at the end of rak'ah 1 held a right cut) — only beside «سمع» or «حمده»."""
    for i, x in enumerate(xs):
        if SAMI_CORE.search(x): return True
        if x == 'لمن' and any(SAMI_CORE.search(y) for y in xs[max(0, i - 2):i + 3] if y != x): return True
    return False

def _fz():
    from rapidfuzz import fuzz
    return fuzz

def iqama(segl):
    fuzz = _fz()
    return next((s['s'] for s in segl if 'قامت' in norm(s['t']) and fuzz.partial_ratio('قد قامت الصلاه', ' '.join(norm(s['t']))) >= 85), None)

def salam(segl, after):
    """the first «السلام عليكم ورحمة الله» after the prayer began (the prayer ends there)"""
    fuzz = _fz()
    for s in segl:
        if s['s'] <= after: continue
        ws = norm(s['t'])
        # its own words, closely (a lone «الله» matched the whole phrase before)
        if len(' '.join(ws)) <= 45 and any(fuzz.ratio(x, 'عليكم') >= 80 for x in ws) and any(fuzz.ratio(x, 'السلام') >= 75 or fuzz.ratio(x, 'سلام') >= 80 for x in ws):
            # 9 Dec Fajr, Makkah: «سَلَٰمٌ عَلَيۡكُم بِمَا صَبَرۡتُمۡ» (ar-Ra'd 24) in the 1st rak'ah was taken for the salam — the
            # 2nd rak'ah was then «after the prayer» and nothing was published. The salam goes on «ورحمة الله», never «بما»
            near = ws + [x for t in segl if s['s'] < t['s'] <= s['e'] + 3 for x in norm(t['t'])][:4]
            if any(x in ('بما', 'بماء') for x in ws): continue
            if not any(fuzz.ratio(x, 'ورحمه') >= 70 or fuzz.ratio(x, 'رحمه') >= 75 or fuzz.ratio(x, 'ورحمت') >= 70 for x in near) and fuzz.ratio(ws[0], 'السلام') < 80: continue
            # 16 Dec Isha, Makkah: whisper gave the salam one segment over the two silent rak'ahs before it (1293–1626 s): taken
            # at its start, the salam fell inside the 2nd loud rak'ah, which was dropped, and nothing was published. A salam
            # takes 3 s: in a longer segment it is heard at its end (the silence before it — so in 16 of the 77 kept prayers)
            if s.get('e', s['s']) - s['s'] > 20: return round(s['e'] - 3, 2)
            return s['s']
    return None

def fatihas(words, segl, iq, sal, loud, dur):
    """the start of each loud rak'ah's Fatiha (its first word's time), between the iqama and the salam"""
    fuzz = _fz()
    lo = (iq or 0) + 5; hi = sal if sal is not None else dur
    nw = [(w['s'], (norm(w['w']) or [''])[0]) for w in words]
    cand = []
    # a) the words «الحمد لله رب العالمين», «الحمد» heard closely (الحبد, الحمدو …); never «ربنا ولك الحمد»
    for i, (t, w) in enumerate(nw):
        if not (lo <= t < hi) or fuzz.ratio(w, 'الحمد') < 70 or SAMI.match(w): continue
        if i > 0 and nw[i - 1][1] in ('لك', 'ولك', 'ربنا'): continue
        nxt = ' '.join(x[1] for x in nw[i + 1:i + 6])
        if fuzz.partial_ratio('لله رب العالمين', nxt) >= 75 and fuzz.ratio(nxt.split(' ')[0] if nxt else '', 'لله') >= 60: cand.append((t, 'words'))
    # b) a line that is the Fatiha's first ayah, closely
    for s in segl:
        if not (lo <= s['s'] < hi): continue
        w = ' '.join(norm(s['t']))
        # the whole ayah in the line (a lone «الحمد» is «ربنا ولك الحمد» cut short — 4 Dec Maghrib)
        ww = w.split(' ')
        # 15 Dec Isha, Madinah: «اوك بوضى حمد ربانا لك الحمد» (the rising from the ruku') was taken for the 2nd Fatiha — its
        # rak'ah began 15 s before the 1st ended and nothing was published. The line must say «العالمين», and no «ربنا/لك» before «الحمد»
        if any(x in ('ربنا', 'ربانا', 'ولك', 'لك') for x in ww) or not any(fuzz.ratio(x, 'العالمين') >= 75 for x in ww): continue
        if w and len(ww) >= 3 and fuzz.partial_ratio('لله رب العالمين', w) >= 75 and fuzz.partial_ratio('الحمد لله رب العالمين', w) >= 82:
            # the word's own time inside the line, when the line was joined to a silence before it
            t = next((x[0] for x in nw if s['s'] - 0.5 <= x[0] <= s['e'] and fuzz.ratio(x[1], 'الحمد') >= 70), s['s'])
            cand.append((t, 'line'))
    # c) its later ayat («مالك يوم الدين», «إياك نعبد»): the Fatiha began ~18 / ~24 s before
    for s in segl:
        if not (lo <= s['s'] < hi): continue
        w = ' '.join(norm(s['t']))
        if not w: continue
        # (15 Dec: «اوك يوم الدياك نعبد…» began at the sujud's takbir, 1 min before «يوم» — by the words' own times)
        def at(*keys):
            return next((x[0] for x in nw if s['s'] - 0.5 <= x[0] <= s['e'] + 0.5 and any(fuzz.ratio(x[1], k) >= 80 for k in keys)), None)
        t3, t4 = at('مالك', 'يوم'), at('اياك', 'نعبد')
        # 19 Dec, Madinah Fajr: al-Infitar's «وما أدراك ما يوم الدين» (1410 s) was taken for the 2nd Fatiha's «مالك يوم الدين»
        # — the real one (1487 s) fell out and nothing was published: the line must have «مالك» itself
        has_malik = any(fuzz.ratio(x, 'مالك') >= 80 for x in w.split(' '))
        if has_malik and fuzz.partial_ratio('مالك يوم الدين', w) >= 88 and len(w) < 40: cand.append((t3 - 16 if t3 is not None else s['s'] - 18, 'later'))
        elif fuzz.partial_ratio('اياك نعبد واياك نستعين', w) >= 85 and len(w) < 50: cand.append((t4 - 24 if t4 is not None else s['s'] - 24, 'later'))
        elif len(w) >= 12 and fuzz.partial_ratio('مالك يوم الدين اياك نعبد واياك نستعين', w) >= 80 and (t3 or t4) is not None:
            cand.append((t3 - 16 if t3 is not None else t4 - 24, 'later'))
    # one Fatiha per cluster (a Fatiha lasts under a minute; the next is ≥ 1½ min later): the earliest sure time in it
    cand.sort()
    out = []
    for t, how in cand:
        if out and t - out[-1][0] < 75:
            if how != 'later' and out[-1][1] == 'later': out[-1] = (t, how)
            continue
        out.append((t, how))
    # Whisper may put «الحمد» long before the rest (a silence glued to it: 7 Dec, «الحمد» at 1643 s, «لله» at 1705): when the
    # next word is > 8 s after it, the Fatiha starts just before that next word
    ws = sorted(words, key=lambda w: w['s'])
    def settle(t):
        i = next((n for n, w in enumerate(ws) if w['s'] >= t - 0.5), None)
        if i is not None and i + 1 < len(ws) and abs(ws[i]['s'] - t) < 1.0 and ws[i + 1]['s'] - ws[i]['e'] > 8: return ws[i + 1]['s'] - 1.0
        return t
    # 21 Dec, Makkah Maghrib: Yunus 10 ends «وآخر دعواهم أن الحمد لله رب العالمين» (922 s) — taken for the 2nd Fatiha, the
    # real one (1002 s) fell out and nothing was published. With more Fatihas than loud rak'ahs, keep those its next ayat
    # follow (الرحمن الرحيم، مالك يوم الدين، إياك نعبد…) — an ayah that only ends with those words is followed by something else
    if len(out) > loud:
        good = [o for o in out if fatiha_words_in(words, o[0], o[0] + 45) >= 3]
        # 27 Dec Fajr, both mosques: «قال أسلمت لرب العالمين» (al-Baqarah 131, Makkah: 3 of the 7 ayat's words in the 45 s
        # after it) and «الحمد لله رب العالمين» (Ghafir 65, Madinah: 4) passed the 3 — the real 2nd Fatiha (all 7) fell out and
        # neither Fajr was published. Still more than the loud rak'ahs: the ones that hold most of the Fatiha (the earlier on a tie)
        if len(good) > loud:
            sc = {o: fatiha_words_in(words, o[0], o[0] + 45) for o in good}
            keep = sorted(good, key=lambda o: (-sc[o], o[0]))[:loud]
            good = [o for o in good if o in keep]
        if len(good) >= loud:
            # an estimated start (from «مالك يوم الدين»): at the Fatiha's first words heard, when they are just after it
            def snap(t, how):
                if how != 'later': return (t, how)
                for i, (tt, w) in enumerate(nw):
                    if t - 2 <= tt <= t + 20 and (fuzz.ratio(w, 'الحمد') >= 70 or (fuzz.ratio(w, 'لله') >= 70 and i + 1 < len(nw) and fuzz.ratio(nw[i + 1][1], 'رب') >= 70)):
                        return (tt - (1.0 if fuzz.ratio(w, 'لله') >= 70 else 0.0), 'later')
                return (t, how)
            out = [snap(t, how) for t, how in good]
    ts = [round(max(lo, settle(t)), 2) for t, _ in out]
    # the iqama not heard: the loud rak'ahs are the last ones before the salam (the du'a and the lesson before the prayer
    # say «الحمد لله رب العالمين» too — 6 Dec)
    if iq is None and sal is not None: return ts[-loud:], out
    return ts[:loud], out

def fatiha_lines_in(segl, a, b):
    """how many of the Fatiha's seven ayat are heard between a and b"""
    fuzz = _fz()
    text = [' '.join(norm(s['t'])) for s in segl if a - 1 <= s['s'] < b]
    return sum(1 for f in FATIHA_LINES if any(w and fuzz.partial_ratio(f, w) >= 80 for w in text))

FATIHA_KEYS = [('العالمين',), ('الرحمن', 'الرحيم'), ('مالك', 'يوم', 'الدين'), ('نعبد', 'نستعين'), ('اهدنا', 'المستقيم'), ('انعمت', 'عمت'), ('المغضوب', 'الضالين')]

def fatiha_words_in(words, a, b):
    """how many of the Fatiha's ayat have a word of their own heard between a and b (15 Dec: the lines «اوك يوم الدياك نعبد
    وإيا استعيين» / «اهدن الصراط المستقيم» / «صراط الذين أن عمت عليهم…» held five of its ayat; the lines' count said 2)"""
    fuzz = _fz()
    ws = [x for w in words if a - 1 <= w['s'] < b for x in norm(w['w'])]
    return sum(1 for keys in FATIHA_KEYS if any(fuzz.ratio(x, k) >= 80 for x in ws for k in keys))

def settled(words):
    """[(time, word)] with a word glued to a silence after it (the next word > 8 s later) put just before the next one —
    Whisper's «سمع» at 912 s for «سمع الله لمن حمده» said at 923 s (6 Dec)"""
    ws = sorted(words, key=lambda w: w['s']); out = []
    for i, w in enumerate(ws):
        t = w['s']
        # 22 Dec (Madinah Isha, 21 Dec): «سمع» at 1020 s, «الله لمن حمده» at 1028 s — 6.9 s of ruku' silence, under the 8 s;
        # the right cut was held. «سمع» is moved after 4 s (no ruku' is shorter); every other word keeps the 8 s
        gap = 4 if (norm(w['w']) or [''])[0] == 'سمع' else 8
        if i + 1 < len(ws) and ws[i + 1]['s'] - w['e'] > gap: t = ws[i + 1]['s'] - 1.0
        out.append((t, (norm(w['w']) or [''])[0]))
    return out

def guard(rep, segl, words):
    """[] when the cut is the prayer; otherwise what is wrong (it is then held back, not published)"""
    bad = []
    rk = rep.get('rakahs') or []; exp = rep.get('expected') or 2
    iq = rep.get('iqama_at_s'); dur = (rep.get('audio_min') or 0) * 60
    sal = salam(segl, (iq if iq is not None else (rk[0]['start'] if rk else 0)) + 60)
    sw = settled(words)
    if iq is None and sal is None: bad.append('neither the iqama nor the salam heard')
    if iq is None and sal is not None and rk and sal - rk[0]['start'] > 1500: bad.append("the 1st rak'ah starts more than 25 min before the salam")
    if len(rk) != exp: bad.append(f'{len(rk)} rak\'ahs found, {exp} expected')
    if rk and iq is not None and not (iq < rk[0]['start'] <= iq + 240): bad.append(f"the 1st rak'ah starts {rk[0]['start'] - iq:.0f} s after the iqama (expected within 4 min)")
    for k, r in enumerate(rk):
        n = r.get('rakah', k + 1)
        if sal is not None and r['end'] > sal + 1: bad.append(f"rak'ah {n} runs past the salam")
        if not (45 <= r['end'] - r['start'] <= 1200): bad.append(f"rak'ah {n} is {r['end'] - r['start']:.0f} s long")
        fl = max(fatiha_lines_in(segl, r['start'], min(r['end'], r['start'] + 150)), fatiha_words_in(words, r['start'], min(r['end'], r['start'] + 150)) if words else 0)
        if fl < 3: bad.append(f"rak'ah {n}: only {fl} of the Fatiha's ayat heard at its start")
        # by the words' own times (19 Dec, Madinah Fajr: rak'ah 1's «حمده» at 265.7 s, then 70 s of ruku'/sujud — «settled» put it
        # just before rak'ah 2's Fatiha at 337 s, and the right cut was held)
        head = [(norm(w['w']) or [''])[0] for w in words if r['start'] - 0.2 <= w['s'] <= r['start'] + 12]
        if has_sami(head): bad.append(f"rak'ah {n} begins with «سمع الله لمن حمده» (the rising from ruku', not a rak'ah's start)")
        tail = [x for t, x in sw if r['end'] - 15 <= t <= r['end'] - 1.0]
        if has_sami(tail): bad.append(f"rak'ah {n} ends with «سمع الله لمن حمده» (the cut runs past the ruku')")
        if not r.get('surah'): bad.append(f"rak'ah {n}: no surah found")
        if k + 1 < len(rk):
            g = rk[k + 1]['start'] - r['end']
            if not (25 <= g <= 360): bad.append(f"{g:.0f} s between rak'ah {n} and the next (the ruku' and two sujud take ½–4 min)")
    return bad
