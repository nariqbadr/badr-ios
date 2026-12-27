#!/usr/bin/env python3
"""
Records one prayer of the Two Holy Mosques from the official broadcast and cuts each loud rak'ah's recitation:
from the takbir that starts it (takbirat al-ihram, or the takbir rising from sujood) up to the takbir of ruku'.

  rec.py record  --mosque mk --prayer fajr [--minutes 65] [--now]   wait for the adhan, record the whole prayer
  rec.py analyze --mosque mk --prayer fajr                            find the takbirs, the rak'ahs, the ayahs; cut
"""
import argparse, json, os, re, shutil, subprocess, sys, time, datetime as dt, urllib.request, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import net4  # noqa: E402 (IPv4 first)
from cut import echo_end, takbir_end_before

# the official platform «الأولى» (1080p): its player API gives a signed address; the old 480p feed stays as the fallback
ALOULA = {'mk': 7, 'md': 6}
STREAMS = {'mk': 'https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_roku/index.m3u8',
           'md': 'https://cdn-globecast.akamaized.net/live/eds/saudi_sunnah/hls_roku/index.m3u8'}
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36'

def best_variant(master, ua=None):
    """the highest variant of an HLS master playlist (a master given to ffmpeg with «-map 0:v:0» records its FIRST variant:
    11 Dec, Maghrib in Makkah on the fallback came out at 240p, grey and blurred)"""
    txt = urllib.request.urlopen(urllib.request.Request(master, headers={'User-Agent': ua or UA}), timeout=20).read().decode()
    best, bw = None, -1
    lines = txt.splitlines()
    for i, l in enumerate(lines):
        if l.startswith('#EXT-X-STREAM-INF') and i + 1 < len(lines):
            m = re.search(r'BANDWIDTH=(\d+)', l); b = int(m.group(1)) if m else 0; u = lines[i + 1].strip()
            if u and b > bw: bw, best = b, u
    if not best: return master        # a media playlist already
    # the signed query has slashes of its own: the base is taken from the path only
    return best if best.startswith('http') else master.split('?', 1)[0].rsplit('/', 1)[0] + '/' + best

def stream_url(mosque, tries=4):
    """the 1080p variant of the official stream (signed, fetched fresh), or the fallback's best variant. 11 Dec: one «connection
    reset» on the first ask sent the whole Maghrib in Makkah to the fallback — the official stream is asked a few times first"""
    for k in range(tries):
        try:
            req = urllib.request.Request(f'https://aloula.faulio.com/api/v1.1/channels/{ALOULA[mosque]}/player',
                                         headers={'User-Agent': UA, 'Accept': 'application/json', 'Referer': 'https://aloula.sba.sa/', 'Origin': 'https://aloula.sba.sa'})
            master = json.loads(urllib.request.urlopen(req, timeout=20).read())['streams']['hls']
            u = best_variant(master)
            if u: return u, 'aloula'
        except Exception as e:
            log('aloula failed:', e)
        if k + 1 < tries: time.sleep(3 * (k + 1))
    return fallback_url(mosque), 'globecast'

def fallback_url(mosque):
    try: return best_variant(STREAMS[mosque])
    except Exception as e: log('fallback variants not read:', e); return STREAMS[mosque]
# minutes after the adhan from which the source is kept (the iqama a few minutes later)
IQAMA_NEAR = {'fajr': 18, 'dhuhr': 14, 'jumuah': 2, 'asr': 14, 'maghrib': 6, 'isha': 14}
PLACE = {'mk': (21.4225, 39.8262), 'md': (24.4672, 39.6111)}
AST = dt.timezone(dt.timedelta(hours=3))
OUT = os.environ.get('OUT', 'out')
os.makedirs(OUT, exist_ok=True)

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)
def get(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 haram-recorder'})
    with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()

def prayer_time(mosque, prayer, day=None):
    day = day or dt.datetime.now(AST).date()
    lat, lon = PLACE[mosque]
    j = json.loads(get(f'https://api.aladhan.com/v1/timings/{day.strftime("%d-%m-%Y")}?latitude={lat}&longitude={lon}&method=4'))
    hm = j['data']['timings'][{'fajr': 'Fajr', 'dhuhr': 'Dhuhr', 'jumuah': 'Dhuhr', 'asr': 'Asr', 'maghrib': 'Maghrib', 'isha': 'Isha'}[prayer]][:5]
    h, m = map(int, hm.split(':'))
    return dt.datetime.combine(day, dt.time(h, m), AST)

def pts_edge(fn, last=False):
    """the first (or last) audio time stamp of a recorded part, in seconds (None if not read)"""
    try:
        args = ['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0']
        if not last: args += ['-read_intervals', '%+#20']
        out = [l.strip().rstrip(',') for l in subprocess.run(args + [fn], capture_output=True, text=True, timeout=120).stdout.splitlines() if l.strip()]
        v = [float(x) for x in out if re.match(r'^-?[0-9.]+$', x)]
        return (v[-1] if last else v[0]) if v else None
    except Exception: return None

def hls_window(url):
    """the media playlist's segments: how many, and how many seconds they keep behind the live edge (logged: 14 Dec)"""
    try:
        txt = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=15).read().decode()
        d = [float(x) for x in re.findall(r'#EXTINF:([0-9.]+)', txt)]
        return len(d), round(sum(d), 1)
    except Exception: return 0, 0.0

def back_index(url, need=300):
    """«-live_start_index» to start about «need» seconds behind the live edge (never hours back, if the playlist is a
    long DVR window), or the oldest segment kept if the playlist is shorter"""
    n, secs = hls_window(url)
    if not n: return 0, n, secs
    per = secs / n
    return -min(n, max(1, int(need / per) + 1)), n, secs

def list_line(p):
    """a part's line in an ffmpeg concat list: a part recorded again from behind (14 Dec) starts where the one before it ended"""
    return f"file '{os.path.basename(p['file'])}'\n" + (f"inpoint {p['skip']:.3f}\n" if p.get('skip') else '')   # skip: a time stamp

def record(a):
    adhan = prayer_time(a.mosque, a.prayer)
    start = dt.datetime.now(AST) if a.now else adhan - dt.timedelta(minutes=3)
    end = start + dt.timedelta(minutes=a.minutes)
    log('adhan', adhan.isoformat(), 'record', start.isoformat(), '→', end.isoformat())
    wait = (start - dt.datetime.now(AST)).total_seconds()
    if wait > 0: log(f'waiting {wait/60:.1f} min'); time.sleep(wait)
    parts = []; fails = 0
    # 14 Dec: Fajr in Madinah — the official stream stalled twice and dropped at 05:58; the part after it began at the live
    # edge, where the prayer had already ended (its last minutes were lost, the guard held it back). After a part that ended
    # early the next one starts from the oldest segment the playlist still keeps, and what it repeats is skipped («inpoint»).
    back = False; prev_last = None; prev_src = ''
    # 9 Dec: the parts written down as each begins (rec/early.py looks at the recording while it goes on); and a stop asked
    # for by it (out/stop: the loud rak'ahs found whole and cut right) ends the recording early
    def save(ps):
        json.dump({'mosque': a.mosque, 'prayer': a.prayer, 'adhan': adhan.isoformat(), 'parts': ps}, open(f'{OUT}/rec.json.tmp', 'w')); os.replace(f'{OUT}/rec.json.tmp', f'{OUT}/rec.json')
    stopped = False
    while dt.datetime.now(AST) < end - dt.timedelta(seconds=5) and not stopped:
        left = int((end - dt.datetime.now(AST)).total_seconds())
        fn = f'{OUT}/part{len(parts):02d}.ts'
        t0 = time.time()
        # two quick failures of the official stream in a row: the 480p fallback for this part
        url, src = stream_url(a.mosque) if fails < 2 else (fallback_url(a.mosque), 'globecast')
        log('source', src)
        # 11 Dec: on the fallback before the prayer, the part is short (3 min) and the official stream asked again — once the
        # iqama is near the source stays as it is (a prayer cut across two sources would change its picture halfway)
        dur = left
        if src == 'globecast' and dt.datetime.now(AST) < adhan + dt.timedelta(minutes=IQAMA_NEAR.get(a.prayer, 15)): dur = min(left, 180)
        save(parts + [{'file': fn, 'wall': t0, 'src': src, 'open': True}])
        fill = back and src == prev_src and prev_last is not None
        bi = 0
        if fill:
            bi, ns, secs = back_index(url)
            log(f'the part before ended early: this one from {bi} segments back (the playlist keeps {ns}, {secs} s)')
            fill = bi < 0
        cur = {'file': fn, 'wall': t0, 'src': src}
        pr = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-user_agent', UA, '-rw_timeout', '15000000'] + (['-live_start_index', str(bi)] if fill else []) + ['-i', url, '-map', '0:v:0', '-map', '0:a:0?', '-t', str(dur), '-c', 'copy', fn], stdin=subprocess.DEVNULL)
        while pr.poll() is None:
            if fill and 'skip' not in cur and time.time() - t0 > 20 and os.path.exists(fn):
                f0 = pts_edge(fn)
                if f0 is not None:
                    d = prev_last - f0
                    # the concat list's «inpoint» is a time stamp of the file itself: the last one of the part before
                    cur['skip'] = round(prev_last, 3) if 0 < d < 1800 else 0
                    log('the part repeats', round(max(d, 0), 1), 's of the one before (skipped); the gap left:', round(-d, 1) if d < 0 else 0, 's')
                    save(parts + [{**cur, 'open': True}])
            if os.path.exists(f'{OUT}/stop'):
                log('stop asked (rec/early.py: the prayer\'s loud part is in) — the recording ends now'); stopped = True
                pr.terminate()
                try: pr.wait(20)
                except subprocess.TimeoutExpired: pr.kill(); pr.wait()
                break
            time.sleep(2)
        if os.path.exists(fn) and os.path.getsize(fn) > 100000:
            parts.append({k: v for k, v in cur.items() if v or k != 'skip'}); fails = 0
            prev_last = pts_edge(fn, last=True); prev_src = src
        else:
            fails += 1
            if not stopped: time.sleep(3)
        back = not stopped and (time.time() - t0) < dur - 20
        log('part', fn, 'ended after', int(time.time() - t0), 's')
        save(parts)
    save(parts); open(f'{OUT}/rec.done', 'w').write('stopped' if stopped else 'full')

# ------------------------------------------------------------------ analysis
AR_DIAC = re.compile('[ؐ-ًؚ-ٰٟۖ-ۭـ]')
# a word of «سمع الله لمن حمده» / «ربنا ولك الحمد» as Whisper writes it (سميع، حميده، ربلك …)
SAMI_W = re.compile(r'^(سمع|سميع|سمعا|لمن|ربلك|ولك|لك)$|حم[يى]?د[هة]$')  # 7 Dec: not «الحمد» (a Fatiha's first word glued to the silence before it was taken for the rising from ruku')

def norm(s):
    s = AR_DIAC.sub('', s)
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي'), ('ء', '')): s = s.replace(a, b)
    return re.sub(r'[^ء-ي ]', ' ', s).split()

def is_takbir(text):
    w = ''.join(norm(text))
    return 'اللهاكبر' in w or ('اكبر' in w and len(w) <= 14)

def rms_env(pcm, sr=16000, hop=160):
    import numpy as np
    n = len(pcm) // hop
    x = pcm[:n * hop].reshape(n, hop)
    return np.sqrt((x ** 2).mean(axis=1) + 1e-12)   # one value per 10 ms

def analyze(a):
    import numpy as np
    from faster_whisper import WhisperModel
    from rapidfuzz import fuzz
    meta = json.load(open(f'{OUT}/rec.json'))
    # one audio track for the whole recording (parts joined)
    with open(f'{OUT}/list.txt', 'w') as f:
        for p in meta['parts']: f.write(list_line(p))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/list.txt', '-c', 'copy', f'{OUT}/all.ts'], check=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/all.ts', '-ac', '1', '-ar', '16000', '-f', 's16le', f'{OUT}/a.raw'], check=True)
    pcm = np.frombuffer(open(f'{OUT}/a.raw', 'rb').read(), dtype=np.int16).astype(np.float32) / 32768
    dur = len(pcm) / 16000
    log(f'audio {dur/60:.1f} min')
    model = WhisperModel(os.environ.get('WHISPER', 'small'), device='cpu', compute_type='int8', cpu_threads=os.cpu_count())
    # the second hearing (BZ_PASS2, below): no voice filter (it can drop a quiet Fatiha — 7 Dec Isha, Madinah) and a wider beam
    if os.environ.get('BZ_PASS2') == '1':
        log('second hearing: no voice filter, beam 5')
        segs, _ = model.transcribe(pcm, language='ar', word_timestamps=True, vad_filter=False, beam_size=5, condition_on_previous_text=False)
    else: segs, _ = model.transcribe(pcm, language='ar', word_timestamps=True, vad_filter=True, vad_parameters={'min_silence_duration_ms': 700}, beam_size=2, condition_on_previous_text=False)
    words = []; segl = []
    for s in segs:
        segl.append({'s': round(s.start, 2), 'e': round(s.end, 2), 't': s.text.strip()})
        for w in (s.words or []): words.append({'s': w.start, 'e': w.end, 'w': w.word.strip()})
    json.dump(segl, open(f'{OUT}/transcript.json', 'w'), ensure_ascii=False, indent=0)
    json.dump([{'s': round(w['s'], 2), 'e': round(w['e'], 2), 'w': w['w']} for w in words], open(f'{OUT}/words.json', 'w'), ensure_ascii=False)
    # the whole sound kept (an artifact of the run), so a cut can be checked and the analysis run again
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/all.ts', '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', f'{OUT}/audio.m4a'])
    log(f'{len(segl)} segments')
    env = rms_env(pcm)
    thr = max(np.percentile(env, 30) * 3, 0.004)
    voiced = env > thr

    def onset_near(t, back=1.5, fwd=0.6):
        """the first 10 ms frame of speech at or just before t (the true start of the word)"""
        i0, i1 = max(0, int((t - back) * 100)), min(len(env) - 1, int((t + fwd) * 100))
        idx = None
        for i in range(i1, i0 - 1, -1):
            if voiced[i]: idx = i
            elif idx is not None and not voiced[i] and not voiced[max(0, i - 15):i].any(): break
        return (idx if idx is not None else int(t * 100)) / 100

    # 0) the iqama: «قد قامت الصلاة» — nothing before it is the prayer (the du'a before it ends «… يا رب العالمين», which was
    # taken for a Fatiha on 3 Dec Fajr)
    iq = next((s['s'] for s in segl if 'قامت' in norm(s['t']) and fuzz.partial_ratio('قد قامت الصلاه', ' '.join(norm(s['t']))) >= 85), None)
    after = (iq or 0) + 5
    nw = [(w['s'], (norm(w['w']) or [''])[0]) for w in words]
    # 1) the Fatiha of each loud rak'ah: the words «الحمد لله … العالمين» (the word's own time: a segment's start can be
    # far before it when whisper joins a silence to it), never «ربنا لك الحمد» / «ولك الحمد»; Fajr, Maghrib and Isha
    # have two loud rak'ahs
    LOUD = {'fajr': 2, 'maghrib': 2, 'isha': 2}.get(a.prayer, 2)
    # 7 Dec: the frame from rec/struct_.py — the Fatiha heard closely («الحبد لله» is «الحمد لله»), and only between the
    # iqama and the salam (the Quran played after the salam was taken for a rak'ah). The same code checks every kept recording
    # (rec/selftest.py) and guards the publishing (publish.py)
    import struct_ as S
    if iq is None:
        _, c0 = S.fatihas(words, segl, None, None, LOUD, dur)
        sal = S.salam(segl, (c0[0][0] if c0 else 0) + 60)
    else: sal = S.salam(segl, iq + 60)
    fat, _ = S.fatihas(words, segl, iq, sal, LOUD, dur)
    log('salam at', sal, '— fatiha (frame) at', fat)
    end_all = sal if sal is not None else dur
    # 5 Dec Fajr in Makkah: whisper heard the second Fatiha's «الحمد لله» as «سمع الله لمن حمده رب العالمين…» (one segment
    # with the sujud before it) and the rak'ah was lost. A Fatiha still missing is found by «مالك يوم الدين» (or «إياك
    # نعبد»), a minute or more after the last one; it starts at the speech that leads into it (its first ayat, ~12 s before)
    if len(fat) < LOUD:
        for i, (t, w) in enumerate(nw):
            if len(fat) >= LOUD: break
            if t < after or t >= end_all or (fat and t - fat[-1] <= 120): continue
            nxt = ' '.join(x[1] for x in nw[i:i + 4])
            if not (fuzz.partial_ratio('مالك يوم الدين', nxt) >= 85 or fuzz.partial_ratio('اياك نعبد واياك نستعين', nxt) >= 85): continue
            lead = [x for x in nw[max(0, i - 8):i] if t - x[0] <= 14 and x[1] not in ('سمع', 'الله', 'لمن', 'حمده', 'لمنحمده')]
            st = lead[0][0] if lead else t - 12
            st = min(st, t - (24 if 'اياك' in nxt[:6] else 18))
            fat.append(round(st, 2)); log('fatiha found by its later ayat at', round(st, 2))
        fat.sort()
    # still short of the loud rak'ahs: a part where the missing Fatiha can be is heard again, more carefully (a wider beam, the
    # Fatiha given as the expected words) and searched the same three ways.
    # 22 Dec: the part BEFORE the first Fatiha found too (7 Dec Isha, Madinah: whisper wrote nothing of rak'ah 1's Fatiha — 40 s
    # between the takbir at 928 s and the surah at 968 s — and only the part after the 2nd one was heard again); and the words
    # heard again around a Fatiha found so are kept (words.json), so the guard sees the Fatiha the cut was made from
    def hear_again(w0, w1):
        log(f"only {len(fat)} of {LOUD} Fatihas — {w0:.0f}–{w1:.0f} s heard again")
        segs2, _ = model.transcribe(pcm[int(w0 * 16000):int(w1 * 16000)], language='ar', word_timestamps=True, vad_filter=False, beam_size=5,
                                    condition_on_previous_text=False, initial_prompt='الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين إياك نعبد وإياك نستعين')
        raw2 = [{'s': w.start + w0, 'e': w.end + w0, 'w': w.word.strip()} for sg in segs2 for w in (sg.words or [])]
        nw2 = [(x['s'], (norm(x['w']) or [''])[0]) for x in raw2]
        found = []
        for i, (t, w) in enumerate(nw2):
            if len(fat) + len(found) >= LOUD: break
            if any(abs(t - f) <= 120 for f in fat + found): continue
            nxt = ' '.join(x[1] for x in nw2[i:i + 5])
            if w == 'الحمد' and (i == 0 or nw2[i - 1][1] not in ('لك', 'ولك')) and fuzz.partial_ratio('الحمد لله رب العالمين', nxt) >= 75: st = t
            elif fuzz.partial_ratio('مالك يوم الدين', ' '.join(x[1] for x in nw2[i:i + 3])) >= 85: st = t - 18
            elif fuzz.partial_ratio('اياك نعبد واياك نستعين', ' '.join(x[1] for x in nw2[i:i + 4])) >= 85: st = t - 24
            else: continue
            found.append(round(st, 2)); log('fatiha found on the second hearing at', round(st, 2))
        for st in found:
            keep = [x for x in raw2 if st - 1 <= x['s'] <= st + 60]
            if keep: words[:] = sorted([x for x in words if not (st - 1 <= x['s'] <= st + 60)] + keep, key=lambda x: x['s'])
        if found:
            fat.extend(found); fat.sort()
            json.dump([{'s': round(w['s'], 2), 'e': round(w['e'], 2), 'w': w['w']} for w in words], open(f'{OUT}/words.json', 'w'), ensure_ascii=False)
    if len(fat) < LOUD and iq is not None and fat and fat[0] - iq > 150:
        try: hear_again(iq + 5, fat[0] - 60)
        except Exception as e: log('the part before the 1st Fatiha not heard again:', str(e)[:120])
    if len(fat) < LOUD and end_all - ((fat[-1] + 90) if fat else after) > 90:
        hear_again((fat[-1] + 90) if fat else after, end_all)
    # Whisper may place the Fatiha's first word a minute early (3 Dec Isha in Makkah: «الحمد» at 623 s, «لله» at 684 s — the
    # sujud between them): when the next word is > 8 s after it, the Fatiha starts just before that next word
    for k, f in enumerate(fat):
        i = next((n for n, w in enumerate(words) if w['s'] >= f - 0.5), None)
        if i is not None and i + 1 < len(words) and words[i + 1]['s'] - words[i]['e'] > 8: fat[k] = round(words[i + 1]['s'] - 1.0, 2)
    log('fatiha at', fat)

    def gap_before(t, min_len=3.0, max_back=45.0):
        """going back from t: the first silence of at least min_len s (blips under 0.15 s inside it let pass); where it starts"""
        i = int(t * 100); lo = max(0, int((t - max_back) * 100))
        while i > lo:
            while i > lo and voiced[i]: i -= 1
            j = i
            while j > lo:
                if not voiced[j]: j -= 1; continue
                k = j
                while k > lo and voiced[k]: k -= 1
                if j - k < 15: j = k; continue
                break
            if (i - j) / 100 >= min_len: return (j + 1) / 100
            i = j
        return None
    # takbir candidates: segments that are only «الله أكبر», plus short voiced bursts (≤3 s) followed by ≥4 s silence
    tak = [s for s in segl if is_takbir(s['t'])]
    rakahs = []
    for k, f0 in enumerate(fat):
        nxt = fat[k + 1] if k + 1 < len(fat) else end_all
        # start: the takbir just before this Fatiha (≤ 60 s before: the opening du'a is silent)
        # (not the takbirs ending the iqama itself)
        before = [t for t in tak if f0 - 60 <= t['s'] < f0 and (iq is None or t['s'] > iq + 18)] if k == 0 else []
        start = onset_near(before[-1]['s']) if before else None
        how_s = 'whisper' if before else 'energy'
        if start is None and k > 0:
            # rising for this rak'ah: back from the Fatiha over its first words, a short pause, then the takbir burst,
            # which starts after ≥2 s of silence (the prostration)
            i = int(f0 * 100)
            while i > 0 and voiced[i]: i -= 1
            j = i
            while j > i - 400 and not voiced[j]: j -= 1
            t1 = j
            while t1 > j - 1200 and (voiced[t1] or voiced[max(0, t1 - 200):t1].any()): t1 -= 1
            start = (t1 + 1) / 100
            while not voiced[int(start * 100)] and start < j / 100: start += 0.01
        if start is None:
            # the last short burst after a silence before the Fatiha
            i = int(f0 * 100) - 1
            while i > 0 and voiced[i]: i -= 1
            j = i
            while j > max(0, i - 6000) and not voiced[j]: j -= 1
            k2 = j
            while k2 > 0 and voiced[k2]: k2 -= 1
            start = onset_near((k2 + 1) / 100 + 0.3, back=1.5, fwd=0.3)
        # end: as he bows — the end of the ruku' takbir. The ruku' is the first long silence (≥6.5 s: the imam bows and
        # the Haram is silent) after the Fatiha and the surah; the sound just before it is the takbir, so the rak'ah ends
        # where that silence starts. (2 Dec Maghrib: «سمع الله لمن حمده» came out garbled and the old fallback cut 35 s
        # late in the 1st rak'ah, and ran to the end of the recording in the 2nd.)
        end = None; how_e = 'sami'
        # the rising from the ruku': «سمع الله لمن حمده» (its first word's time); the rak'ah ends where the silence of the
        # ruku' before it starts (the takbir of the ruku' just said). The silence after «آمين» (the imam waits for the people)
        # is not the ruku' (3 Dec Fajr was cut there, 40 s in)
        sami = next((t for k2, (t, w) in enumerate(nw) if f0 + 20 < t < nxt and w in ('سمع', 'سميع', 'سمعا') and ' '.join(x[1] for x in nw[k2 + 1:k2 + 3]).startswith('الله')), None)
        if sami is not None:
            g = gap_before(sami, 3.0, 45.0)
            if g is not None and g > f0 + 20: end = g + 0.25
        how_e = 'sami' if end is not None else 'silence'
        i = int((f0 + 60) * 100); stop = min(len(voiced) - 1, int((sami if sami else nxt) * 100))
        if end is not None: i = stop
        while i < stop:
            if not voiced[i]:
                j = i
                while j < stop and not voiced[j]: j += 1
                if j - i >= 650 and voiced[max(0, i - 120):i].any():
                    end = i / 100 + 0.25; break
                i = j
            i += 1
        if end is None and sami is None:
            sseg = next((x for x in segl if f0 + 20 < x['e'] and x['s'] < nxt and fuzz.partial_ratio('سمع الله لمن حمده', ' '.join(norm(x['t']))) >= 70), None)
            if sseg:
                i = int(sseg['s'] * 100)
                while i > 0 and voiced[i]: i -= 1
                j = i
                while j > i - 3000 and not voiced[j]: j -= 1
                if i - j >= 150: end = (j + 1) / 100 + 0.25; how_e = 'sami'
        # the ruku' by the words first (3 Dec Isha: in Madinah the people's sound filled the ruku' silence and the 2nd rak'ah
        # was lost; in Makkah Whisper heard the ruku' takbir as «الله سمع» and the 2nd rak'ah was cut 20 s early): the first
        # pause of ≥ 6 s between the words, 50 s or more after the Fatiha began (past the pause for «آمين»), that is followed
        # by «سمع الله لمن حمده» / «ربنا ولك الحمد» (not by a takbir, not by the next Fatiha); the rak'ah ends 1 s after the
        # word before it (the ruku' takbir). Whisper's own gaps inside the recitation are followed by ayat, so they are passed.
        wend = None; pause = None
        for a, b in zip(words, words[1:]):
            if a['e'] < f0 + 50: continue
            if a['e'] >= nxt: break
            if b['s'] - a['e'] < 6.0: continue
            after = [norm(w['w'])[0] if norm(w['w']) else '' for w in words if b['s'] <= w['s'] <= b['s'] + 25][:5]
            if after and after[0] not in ('أكبر', 'اكبر') and 'لله' not in after[:3] and any(SAMI_W.search(x) for x in after):
                te = takbir_end_before(voiced, b['s'])
                wend = te if te is not None and te > a['e'] else max(min(b['s'] - 0.5, a['e'] + 1.0), echo_end(voiced, a['e'], min(b['s'] - 0.5, a['e'] + 9.0))); break
            # a pause of ≥ 20 s with no «سمع الله لمن حمده» after it: the sujud — the recitation is over, the other ways decide
            if b['s'] - a['e'] >= 20:
                # only a pause the prayer's words end (a takbir, the next Fatiha, the rising) — not a stretch Whisper lost
                if after and (after[:2] == ['الله', 'اكبر'] or after[0] in ('اكبر', 'الحمد') or any(SAMI_W.search(x) for x in after[:3])): pause = (a, b)
                break
        # 20 Dec Madinah Isha: the words' way found the rising of the 3rd rak'ah (1243 s; the 2nd's «سمع الله لمن حمده» at
        # 1136 came right after the ruku' takbir, with no 6-s pause before it) — never far past this rak'ah's own rising
        # (45 s: the kept prayers' own ends are up to 19 s past it)
        if wend is not None and sami is not None and wend > sami + 45: wend = None
        if wend is not None: end = wend; how_e = 'words'
        # 20 Dec Madinah Isha: the people's sound filled the ruku' and sujud (no 6.5-s silence), and the end fell at the
        # silence before the next Fatiha, 54 s after the last ayah. A rak'ah never ends past the long pause in the words that
        # follows its recitation: it ends with the sound right after the last word (the ruku' takbir)
        # (only when no rising was heard in this rak'ah and the next Fatiha follows the pause within 40 s: then the pause
        # can only be the ruku' and sujud — a stretch of recitation Whisper lost is followed by the ruku' and the rising)
        if pause is not None and sami is None and nxt - pause[1]['s'] < 40 and (end is None or end > pause[1]['s'] - 1):
            a, b = pause; end = max(a['e'] + 1.0, echo_end(voiced, a['e'], min(b['s'] - 0.5, a['e'] + 9.0))); how_e = 'pause'
        # a rising from the ruku' heard, but no silence found before it: the end is the word before it (the ruku' takbir)
        if end is None and sami is not None:
            pw = [w for w in words if f0 + 20 < w['e'] < sami - 0.2]
            if pw: end = min(sami - 0.3, pw[-1]['e'] + 1.0); how_e = 'sami'
        if end is None: continue
        start = max(0, start - 0.25)   # a breath before the takbir
        rakahs.append({'rakah': k + 1, 'start': round(start, 2), 'end': round(end, 2), 'start_by': how_s, 'end_by': how_e, 'len': round(end - start, 1)})
    # 3) the ayahs of each rak'ah: best match in the Quran text, word windows
    quran = json.loads(get('https://api.alquran.cloud/v1/quran/quran-simple-clean', 60))['data']['surahs']
    ayat = [(s['number'], a['numberInSurah'], ' '.join(norm(a['text']))) for s in quran for a in s['ayahs']]
    # runs of 2–5 short ayahs of one surah, joined (5 Dec Maghrib, Madinah: Whisper wrote an-Nas 2–6 as ONE line, which
    # matched no single ayah — the rak'ah was left without its surah and the prayer was not published)
    runs = []
    for i in range(len(ayat)):
        for n in range(2, 6):
            grp = ayat[i:i + n]
            if len(grp) < n or grp[-1][0] != grp[0][0]: break
            j = ' '.join(x[2] for x in grp)
            if len(j) > 260: break
            runs.append((grp[0][0], grp[0][1], grp[-1][1], j))
    fat_all = ' '.join(x[2] for x in ayat if x[0] == 1)
    for r in rakahs:
        txt = [s for s in segl if r['start'] - 0.5 <= s['s'] < r['end']]
        found = []
        for s in txt:
            w = ' '.join(norm(s['t']))
            if len(w) < 8 or is_takbir(s['t']): continue
            # a line of the Fatiha (5 Dec Maghrib, Makkah: «الرحمن الرحيم مالك يوم الدين» matched al-Ma'idah 1, and the
            # rak'ah of al-Humazah was published as al-Ma'idah): not the surah after it
            if fuzz.partial_ratio(w, fat_all) >= 90 and len(w) <= len(fat_all): continue
            best = max(ayat, key=lambda x: fuzz.partial_ratio(w, x[2]) if len(x[2]) >= len(w) * .6 else fuzz.ratio(w, x[2]))
            sc = fuzz.partial_ratio(w, best[2])
            if sc >= 70: found.append((best[0], best[1], sc, s['s'])); continue
            # a line with several short ayahs: the best run of ayahs (every ayah of it counts as found)
            if len(w) >= 25:
                rb = max(runs, key=lambda x: fuzz.ratio(w, x[3]) if len(x[3]) < len(w) * 1.6 else 0)
                rs = fuzz.ratio(w, rb[3])
                if rs >= 70: found.extend((rb[0], k, rs, s['s']) for k in range(rb[1], rb[2] + 1))
        found = [f for f in found if f[0] != 1]   # the Fatiha itself
        if found:
            from collections import Counter
            su = Counter(f[0] for f in found).most_common(1)[0][0]
            ay = sorted(f[1] for f in found if f[0] == su)
            # a stray match far from the rest (3 Dec Isha: «وَٱللَّهُ لَا يُحِبُّ ٱلظَّٰلِمِينَ» of 3:140 matched 3:57): the
            # biggest run of ayahs with gaps under 6 is the recitation
            runs_ = [[ay[0]]]
            for x in ay[1:]:
                if x - runs_[-1][-1] < 6: runs_[-1].append(x)
                else: runs_.append([x])
            ay = max(runs_, key=len)
            found = [f for f in found if f[0] != su or ay[0] <= f[1] <= ay[-1]]
            # the surah's first ayahs are often short («وَالَّيۡلِ إِذَا يَغۡشَىٰ») and match another surah better (91:4), or
            # are under the length kept: once the surah is known, the speech before its first match is matched again
            # against this surah's earlier ayahs only (4 Dec Maghrib, Makkah: al-Layl 1-2 were read, the cut said 3-21)
            t1 = min(f[3] for f in found if f[0] == su and f[1] == ay[0])
            early = [x for x in ayat if x[0] == su and x[1] < ay[0]]
            fatx = [x[2] for x in ayat if x[0] == 1]
            ws = [(s['s'], ' '.join(norm(s['t']))) for s in txt if s['s'] <= t1 and not is_takbir(s['t'])]
            ws = [(t, w) for t, w in ws if len(w) >= 4]
            fat_end = max([t for t, w in ws if max(fuzz.partial_ratio(w, f) for f in fatx) >= 75] or [r['start'] - 1])
            got = set()
            for t, w in ws:
                if t <= fat_end: continue
                got |= {x[1] for x in early[-6:] if fuzz.partial_ratio(x[2], w) >= 80}
            while ay[0] - 1 in got: ay.insert(0, ay[0] - 1)   # only a run that reaches the first match (at most 6 back)
            # Whisper often drops a surah's short opening ayah outright (3 Dec Maghrib: «قُلۡ يَٰٓأَيُّهَا ٱلۡكَٰفِرُونَ» and «قُلۡ هُوَ ٱللَّهُ
            # أَحَدٌ» had no words at all; 4 Dec: «وَٱلَّيۡلِ إِذَا يَغۡشَىٰ» heard as «والليل يغشى»). An imam does not begin a surah
            # at its 2nd or 3rd ayah, nor a short surah (≤ 30 ayahs) at its 4th or 5th: a first match there is the surah from its start
            n_su = sum(1 for x in ayat if x[0] == su)
            if 2 <= ay[0] <= (5 if n_su <= 30 else 3) and not any(q.get('surah') == su for q in rakahs if q is not r): ay = list(range(1, ay[0])) + ay
            r.update({'surah': su, 'from': ay[0], 'to': ay[-1], 'matched': len(found)})
    rep = {'mosque': meta['mosque'], 'prayer': meta['prayer'], 'adhan': meta['adhan'], 'record_start': dt.datetime.fromtimestamp(meta['parts'][0]['wall'], AST).isoformat() if meta['parts'] else '',
           'iqama_at_s': iq, 'rakahs': rakahs, 'fatiha_at': fat, 'audio_min': round(dur / 60, 1), 'expected': LOUD}
    if iq is not None and meta['parts']:
        t_iq = dt.datetime.fromtimestamp(meta['parts'][0]['wall'] + iq, AST)
        rep['iqama_clock'] = t_iq.strftime('%H:%M:%S'); rep['iqama_after_adhan_min'] = round((t_iq - dt.datetime.fromisoformat(meta['adhan'])).total_seconds() / 60, 1)
    json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
    log(json.dumps(rep, ensure_ascii=False))
    # 4) the edges by fixed rules (27 Dec, cut2.py — «التقطيعات مش مظبوطة … يقطع صوت المكبر قبل ما يكمل»): whichever way above
    # found a rak'ah, its end goes on over the ruku' takbir, the muballigh's and their echo, to the silence (never inside a
    # sound; never into «سمع الله لمن حمده»), and its start is in the silence before the takbir. Then on the picture's own
    # frames. (On the 44 kept prayers of 20–27 Dec: the old edges cut inside a sound at 60 of 88 rak'ah ends.)
    import cut2
    def sami_rec(t):
        for tt, w in nw:
            if tt <= t: continue
            if tt > t + 40: return None
            if w in ('سمع', 'سميع', 'سمعا'): return tt
        return None
    # cut from an mp4 of the recording (the same packets, -c copy): a cut read from the .ts itself starts on wrong pictures —
    # the decoder begins between keyframes (27 Dec, a test: the first half second of each rak'ah off by up to 0.5 s, then the
    # picture 37–50 ms behind its sound, «الصوت سابق الصورة»); from the mp4 the pictures are the right ones, frame for frame
    src_ts = f'{OUT}/all.ts'
    try:
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src_ts, '-map', '0:v:0', '-map', '0:a:0', '-c', 'copy', '-movflags', '+faststart', f'{OUT}/all.mp4'], check=True, timeout=600)
        if os.path.getsize(f'{OUT}/all.mp4') > 0.9 * os.path.getsize(src_ts): src_ts = f'{OUT}/all.mp4'
        else: log('the mp4 of the recording came out short — cut from the .ts')
    except Exception as e: log('no mp4 of the recording:', str(e)[:120])
    # the sound (a.raw) begins at the sound stream's start; the cuts count from the file's
    try:
        pr = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=start_time:stream=codec_type,start_time', '-of', 'json', src_ts], capture_output=True, text=True).stdout)
        aoff = float(next(x for x in pr['streams'] if x['codec_type'] == 'audio').get('start_time') or 0) - float(pr['format'].get('start_time') or 0)
    except Exception: aoff = 0.0
    segs = None
    if rakahs:
        # rak'ah 1 from the imam's takbirat al-ihram (27 Dec: «كل صلاة تبدأ بتكبيرة الشيخ»)
        g = None
        try:
            W = [(w['s'], w['e'], (norm(w['w']) or [''])[0]) for w in words]
            g = cut2.ihram(W, fat[0] if fat else None, iq or 0, env, voiced) if rakahs[0].get('rakah') == 1 else None
            log('the takbirat al-ihram heard at', g)
        except Exception as e: log('the takbirat al-ihram not looked for:', str(e)[:120])
        cut2.settle_all(env, voiced, rakahs, sami_rec)
        # rak'ah 1's start: of the start found and the takbir heard (each in the silence before it), the earliest whose
        # first 4 s are heard as «الله أكبر» — the imam's takbir first; not «استووا», not the muballigh's alone. The words'
        # times are off by up to a second or two, so the sound itself is asked. None «الله أكبر»: the start found stays.
        if rakahs[0].get('rakah') == 1:
            try:
                def head_takbir(t):
                    seg = pcm[int(max(0, t) * 16000):int((max(0, t) + 4) * 16000)]
                    t2, _ = model.transcribe(seg, language='ar', beam_size=2)
                    ws = norm(' '.join(x.text for x in t2))
                    return len(ws) >= 2 and ws[0] in ('الله', 'لله', 'اللهم', 'اللاه') and ws[1].startswith('اكبر'), ' '.join(ws[:4])
                r0 = rakahs[0]; lo0 = 0.0
                cands = sorted({round(r0['start'], 2)} | ({cut2.settle_start(env, voiced, g, lo0, cut2.floor_of(env))} if g is not None else set()))
                pick = None
                for c in cands:
                    ok_, heard = head_takbir(c); log(f"rak'ah 1 from {c:.2f}: «{heard}»", '— the takbir' if ok_ else '')
                    if ok_: pick = c; break
                if True:
                    # the muballigh's heard first, or the start inside the imam's takbir (heard «أكبر …»)? a sound of 0.5–3 s in the 4.5 s before, heard as «الله أكبر» too: the imam's
                    base = pick if pick is not None else r0['start']
                    i0, i1 = int(max(0, base - 4.5) * 100), int((base + 0.2) * 100); runs = []; k = i0
                    while k < i1:
                        if voiced[k]:
                            j = k
                            while j < len(voiced) and voiced[j]: j += 1
                            runs.append((k, j)); k = j
                        else: k += 1
                    for a_, b_ in reversed(runs):
                        if 50 <= b_ - a_ <= 300 and a_ / 100 < base - 0.6:
                            c = cut2.settle_start(env, voiced, a_ / 100, lo0, cut2.floor_of(env))
                            ok_, heard = head_takbir(c); log(f"rak'ah 1 from {c:.2f}: «{heard}»", '— the takbir before' if ok_ else '')
                            if ok_: pick = c
                            break
                if pick is not None and abs(pick - r0['start']) > 0.05:
                    r0['start_found'] = r0['start']; r0['start'] = pick; r0['start_by'] = 'the takbirat al-ihram (heard)'
            except Exception as e: log('rak\'ah 1 not checked for the takbir:', str(e)[:120])
        try:
            segs = cut2.frame_segments(src_ts, rakahs, off=-aoff)
            for r, (a_, nf, ln) in zip(rakahs, segs): r['start'], r['end'] = round(a_ - aoff, 3), round(a_ - aoff + ln, 3)
        except Exception as e: log('frames not read:', str(e)[:120]); segs = None
        for r in rakahs:
            r['len'] = round(r['end'] - r['start'], 1)
            _, _, on = cut2.edges_at(env, voiced, r['end'])
            if on > 0.3: log(f"rak'ah {r['rakah']}: its end still has {on:.1f} s of sound after it (the people's murmur, or «سمع» close after)")
    # pictures of the sound around each cut, for checking
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    for r in rakahs:
        fig, ax = plt.subplots(2, 1, figsize=(10, 4))
        for axi, (t, lab) in zip(ax, ((r['start'], 'start'), (r['end'], 'end'))):
            i0, i1 = int((t - 4) * 100), int((t + 4) * 100)
            xs = [x / 100 - t for x in range(max(0, i0), min(len(env), i1))]
            axi.plot(xs, env[max(0, i0):min(len(env), i1)]); axi.axvline(0, color='r'); axi.set_title(f"rak'ah {r['rakah']} {lab} @ {t:.2f}s")
            for s in segl:
                if t - 4 <= s['s'] <= t + 4: axi.text(s['s'] - t, axi.get_ylim()[1] * .8, s['t'][:30], fontsize=7)
        fig.tight_layout(); fig.savefig(f'{OUT}/cut{r["rakah"]}.png', dpi=90); plt.close(fig)
        # what is heard in the first and last 4 s of the cut
        for lab, ss in (('head', r['start']), ('tail', r['end'] - 4)):
            seg = pcm[int(max(0, ss) * 16000):int((max(0, ss) + 4) * 16000)]
            t2, _ = model.transcribe(seg, language='ar', beam_size=2)
            r[lab] = ' '.join(x.text.strip() for x in t2)
    # 5) the prayer as ONE video: the loud rak'ahs' recitations one after another (no ruku' or sujud between them), with a
    # chapter at each rak'ah («الركعة الأولى: سورة …»). Cut and joined in one pass (27 Dec, cut2.py: each rak'ah encoded to
    # a file of its own and the files glued with «-c copy» let the sound and the picture drift apart at each join — on the
    # 44 kept prayers up to 73 ms, the sound ahead of the picture; in one pass: within a frame)
    if rakahs:
        SUR = json.loads(get('https://api.alquran.cloud/v1/meta', 60))['data']['surahs']['references']
        names = [SUR[r['surah'] - 1]['name'] if r.get('surah') else '' for r in rakahs]
        t0 = cut2.chapters_file(f'{OUT}/chapters.txt', rakahs, names)
        ok = None
        try:
            cut2.render(src_ts, rakahs, f'{OUT}/prayer.mp4', chapters=f'{OUT}/chapters.txt', off=-aoff, segs=segs)
            ok = cut2.checked(f'{OUT}/prayer.mp4')
            log('cut in one pass:', 'the sound and the picture in step' if ok else 'the sound and the picture NOT in step', cut2.probe_av(f'{OUT}/prayer.mp4'))
        except Exception as e: log('the one-pass cut failed:', str(e)[:200])
        if not ok:
            # the old way, so the prayer is still published: each rak'ah a file, glued
            with open(f'{OUT}/join.txt', 'w') as f:
                for r in rakahs:
                    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', str(max(0, r['start'] + aoff)), '-to', str(r['end'] + aoff), '-i', src_ts,
                                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{OUT}/rakah{r["rakah"]}.mp4'], check=True)
                    f.write(f"file 'rakah{r['rakah']}.mp4'\n")
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/join.txt', '-i', f'{OUT}/chapters.txt',
                            '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy', '-movflags', '+faststart', f'{OUT}/prayer.mp4'], check=True)
            log("cut the old way (each rak'ah a file)")
        rep['video'] = {'file': 'prayer.mp4', 'len': round(t0, 1), 'one_pass': bool(ok)}
    json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
    log(json.dumps(rep, ensure_ascii=False))
    # the imam's voiceprint over his rak'ahs (rec/voice.py), for publish.py to tell who led; a failure here changes nothing
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import voice
        v = voice.embed(pcm, [(r['start'], r['end']) for r in rakahs if r.get('end', 0) > r.get('start', 0)])
        if v: json.dump({'v': [round(x, 5) for x in v]}, open(f'{OUT}/voice_v.json', 'w')); log('voiceprint made')
    except Exception as e: log('no voiceprint:', str(e)[:160])

def analyze_checked(a):
    """22 Dec (the owner: «عاوزها تنزل جاهزة متقطعة»): the analysis; when its cut is one the guard would hold back, the
    recording is analysed once more from a second, closer hearing (rec.py with BZ_PASS2=1). That cut is kept only if it
    passes the guard; otherwise the first one stays, exactly as before"""
    t0 = time.time() - 1
    analyze(a)
    # (the look while recording, rec/early.py, on a part of the prayer: never)
    if os.environ.get('BZ_PASS2') == '1' or os.environ.get('BZ_NO_PASS2') == '1': return
    try:
        import struct_ as S
        def held():
            return S.guard(json.load(open(f'{OUT}/report.json')), json.load(open(f'{OUT}/transcript.json')), json.load(open(f'{OUT}/words.json')))
        bad = held()
        if not bad: return
        log('the guard would hold this cut —', ' | '.join(bad), '— the recording is heard again, closer')
        skip = {'a.raw', 'all.ts', 'list.txt', 'audio.m4a'}
        made = [f for f in os.listdir(OUT) if os.path.isfile(f'{OUT}/{f}') and f not in skip and os.path.getmtime(f'{OUT}/{f}') >= t0]
        back = f'{OUT}/pass1'; os.makedirs(back, exist_ok=True)
        for f in made: shutil.copy2(f'{OUT}/{f}', f'{back}/{f}')
        r = subprocess.run([sys.executable, os.path.abspath(__file__), 'analyze', '--mosque', a.mosque, '--prayer', a.prayer], env={**os.environ, 'BZ_PASS2': '1'}, timeout=2700)
        bad2 = held() if r.returncode == 0 else ['the second analysis failed']
        if not bad2:
            log('the second hearing passed the guard — its cut is kept'); return
        log('the second hearing would be held too (', ' | '.join(bad2), ') — the first cut stays')
        for f in made: shutil.copy2(f'{back}/{f}', f'{OUT}/{f}')
    except Exception as e: log('the second hearing skipped:', str(e)[:160])

def voiceprint(a):
    """(9 Dec) the imam's voiceprint over the rak'ahs of a cut made already (rec/early.py cut it while the voice tools were
    not there yet)"""
    import numpy as np, voice
    if os.path.exists(f'{OUT}/voice_v.json'): return
    rep = json.load(open(f'{OUT}/report.json'))
    pcm = np.frombuffer(open(f'{OUT}/a.raw', 'rb').read(), dtype=np.int16).astype(np.float32) / 32768
    try:
        v = voice.embed(pcm, [(r['start'], r['end']) for r in rep.get('rakahs', []) if r.get('end', 0) > r.get('start', 0)])
        if v: json.dump({'v': [round(x, 5) for x in v]}, open(f'{OUT}/voice_v.json', 'w')); log('voiceprint made')
    except Exception as e: log('no voiceprint:', str(e)[:160])

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('cmd'); p.add_argument('--mosque', default='mk'); p.add_argument('--prayer', default='fajr')
    p.add_argument('--minutes', type=int, default=65); p.add_argument('--now', action='store_true')
    a = p.parse_args()
    {'record': record, 'analyze': analyze_checked, 'voiceprint': voiceprint}[a.cmd](a)
