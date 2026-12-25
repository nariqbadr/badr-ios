#!/usr/bin/env python3
"""«يتقدم الآن» (5 Dec): who leads the prayer, told to his followers as it starts — beside the recording, never in its way.

It runs in the background of the record step. A few minutes before the iqama it listens to the broadcast's sound (its own
light, audio-only connection) in 15-second pieces, and makes each piece's voiceprint (rec/voice.py). The muezzin's voice
is no imam's; the imam's own — his «استووا», the takbir, the Fatiha — is: once two pieces in a row give the same imam
surely (the timetable's, confirmed; or another's, clearly), the site is told (do=imamnow) and his followers get
«بدر الحرم — الشيخ بدر بن محمد التركي يتقدم الآن لإمامة صلاة الفجر في المسجد الحرام».
Dhuhr and Asr are silent: when no voice was sure by a little after the iqama, the timetable's imam is told (how: schedule).
Every failure here is quiet: the recording, the cut and the publishing go on as before. Secrets never printed."""
import glob, json, os, socket, subprocess, sys, time, urllib.request, urllib.error, datetime as dt

# 14 Dec, Maghrib in Makkah: Sheikh Bandar Baleela was known by his voice at the first takbir (0.52, then 0.69), and the
# site could not be told — «Network is unreachable» ten times in 15 minutes (the address tried first had no route on the
# runner). The site's addresses: IPv4 first.
_gai = socket.getaddrinfo
def _gai4(host, *a, **k):
    r = _gai(host, *a, **k)
    return [x for x in r if x[0] == socket.AF_INET] + [x for x in r if x[0] != socket.AF_INET]
socket.getaddrinfo = _gai4
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

AST = dt.timezone(dt.timedelta(hours=3))
MOSQUE, PRAYER = os.environ.get('MOSQUE', 'mk'), os.environ.get('PRAYER', 'fajr')
DATE = os.environ.get('PDATE') or dt.datetime.now(AST).date().isoformat()
SITE = os.environ.get('SITE_URL', 'https://bawazirquran.com').rstrip('/')
IQAMA = {'fajr': 25, 'dhuhr': 20, 'jumuah': 25, 'asr': 20, 'maghrib': 10, 'isha': 20}
SILENT = PRAYER in ('dhuhr', 'asr')
DIR = '/tmp/live'
# 14 Dec (the owner: «أول ما الإمام يكبّر يجيبه على طول»): shorter pieces, each judged on the last WIN seconds heard
# tried on the 21 loud prayers kept (14 Dec): 5 s pieces judged on the last 10 s told the right imam 2–45 s after the first
# takbir (≈20 s; 15 s pieces: ≈35 s); 3 s pieces on 6 s were never sure
PIECE = int(os.environ.get('LIVE_PIECE', '5')); WIN = float(os.environ.get('LIVE_WIN', '10'))
REFS_DIR = '/tmp/rlog-live'

def log(*a): print(time.strftime('%H:%M:%S'), '[live]', *a, flush=True)

# 25 Dec, Makkah Isha: «بدر التركي يتقدم» known at the iqama, and the site unreachable from the runner (and from site-call's
# fresh runner) for 13 minutes — nobody told. Cloudflare's network reached it: a call that cannot reach the site goes again
# at once through the relay (badr-media, /_relay/ — the same call and key, the site's answer back).
RELAY = os.environ.get('BZ_RELAY', 'https://badr-media.nariqbadr.workers.dev/_relay').rstrip('/')

def http_json(url, body=None, headers=None, timeout=40):
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    def go(u):
        req = urllib.request.Request(u, data=data, headers={'Content-Type': 'application/json', **(headers or {})}, method='POST' if data else 'GET')
        with urllib.request.urlopen(req, timeout=timeout) as r: return json.loads(r.read() or b'{}')
    try: return go(url)
    except urllib.error.HTTPError: raise   # the site answered
    except Exception as e:
        if not (RELAY and url.startswith(SITE + '/')): raise
        log('the site out of reach (' + str(e)[:80] + ') — through the relay')
        return go(RELAY + url[len(SITE):])

def site_data():
    for k in range(4):
        try: return http_json(f'{SITE}/wp-admin/admin-ajax.php?action=bz&do=data', timeout=60)
        except Exception as e: log('site data failed:', str(e)[:120]); time.sleep(10 * (k + 1))
    return {}

def scheduled(d, friday):
    """the timetable's imam for this prayer (a day's change first; Friday's dhuhr is the jumuah's)"""
    try:
        im = d['site']['live']['imams']
        for o in im.get('overrides') or []:
            if o.get('mosque') == MOSQUE and o.get('date') == DATE and o.get('prayer') == PRAYER and o.get('imam'): return o['imam']
        w = im.get(MOSQUE) or {}
        if w.get('from', '') <= DATE <= w.get('to', ''):
            sl = w.get('slots') or {}
            if friday and PRAYER == 'dhuhr' and (sl.get('jumuah') or {}).get('imam'): return sl['jumuah']['imam']
            return (sl.get(PRAYER) or {}).get('imam', '')
    except Exception: pass
    return ''

def backup_of(d, friday):
    """the timetable's backup imam for this prayer (13 Dec): he leads when the imam is away"""
    try:
        im = d['site']['live']['imams']
        for o in im.get('overrides') or []:
            if o.get('mosque') == MOSQUE and o.get('date') == DATE and o.get('prayer') == PRAYER and o.get('imam'): return o.get('backup') or ''
        w = im.get(MOSQUE) or {}
        if w.get('from', '') <= DATE <= w.get('to', ''):
            sl = w.get('slots') or {}
            if friday and PRAYER == 'dhuhr' and (sl.get('jumuah') or {}).get('imam'): return sl['jumuah'].get('backup') or ''
            return (sl.get(PRAYER) or {}).get('backup', '') or ''
    except Exception: pass
    return ''

def iqama_min(d):
    try:
        v = int(((d['site']['live'].get('timing') or {}).get(MOSQUE) or {}).get('iqama', {}).get(PRAYER) or 0)
        if v > 0: return v
    except Exception: pass
    return IQAMA.get(PRAYER, 20)

TEST = os.environ.get('LIVE_FILE', '')
clock_now = []   # a past prayer's recording (from 3 min before its adhan): replayed, nobody told

def tell(ik, how):
    if TEST: log('WOULD TELL:', ik, how, 'at', clock_now[0].strftime('%H:%M:%S') if clock_now else ''); return True
    key = os.environ.get('BZ_REC_KEY', '').strip()
    if not key: log('BZ_REC_KEY missing — nobody told'); return False
    body = {'mosque': MOSQUE, 'prayer': PRAYER, 'date': DATE, 'imam_key': ik, 'imam_by': how}
    for k in range(4):
        try:
            r = http_json(f'{SITE}/wp-admin/admin-ajax.php?action=bz_rec&do=imamnow', body, {'X-BZ-Key': key}, timeout=8 if k == 0 else 20)
            log('told:', ik, how, '→', json.dumps(r, ensure_ascii=False)[:160]); return True
        except Exception as e:
            log('tell failed:', str(e)[:160])
            # 15 Dec: after the first failure the same call goes from a fresh runner too (site-call) — the site tells once
            if k == 0:
                from handoff import handoff
                if handoff('imamnow', body, f'{MOSQUE}-{DATE}-{PRAYER}'): log('handed to site-call (a fresh runner)')
            time.sleep(3 * (k + 1))
    return 'handed' if ('imamnow', f'{MOSQUE}-{DATE}-{PRAYER}') in __import__('handoff')._done else False

def tools():
    """the voice model and the imams' voiceprints, fetched while the adhan is called (a few minutes)"""
    try:
        subprocess.run('pip install -q torch torchaudio --index-url https://download.pytorch.org/whl/cpu && pip install -q speechbrain', shell=True, check=True, timeout=600)
        os.makedirs(REFS_DIR, exist_ok=True)
        repo = os.environ.get('GITHUB_REPOSITORY', 'nariqbadr/badr-ios')
        subprocess.run(f'cd {REFS_DIR} && git init -q && git remote add o https://github.com/{repo}.git 2>/dev/null; '
                       f'git -c protocol.version=2 fetch -q --depth 1 --filter=blob:none o rec-log && git sparse-checkout set --no-cone "voices/*.json" "*/voice.json" "*/live.json" "*/report.json" && git checkout -q FETCH_HEAD',
                       shell=True, check=True, timeout=300)
        import voice
        refs = voice.references(REFS_DIR)
        voice.model()
        log('voice tools ready —', len(refs), 'imams')
        return voice, refs
    except Exception as e:
        log('no voice tools:', str(e)[:200]); return None, {}

def learned_iqama(adhan):
    """14 Dec: when this mosque's prayer really began on the days before (the first takbir in rec-log's reports, the last 21
    days, never today's) — the timetable's iqama minutes are longer than the mosque's (Isha in Madinah: 20 in the timetable,
    the takbir 10½–13 minutes after the adhan), so the gate opened 4–6 minutes after the imam began."""
    offs = []
    for f in glob.glob(f'{REFS_DIR}/{MOSQUE}-*-{PRAYER}/report.json'):
        try:
            day = dt.date.fromisoformat(os.path.basename(os.path.dirname(f))[3:13])
            if not (0 < (adhan.date() - day).days <= 21): continue
            r = json.load(open(f)); rk = r.get('rakahs') or []
            if not rk or not r.get('record_start') or not r.get('adhan'): continue
            t = dt.datetime.fromisoformat(r['record_start']) + dt.timedelta(seconds=rk[0]['start'])
            m = (t - dt.datetime.fromisoformat(r['adhan'])).total_seconds() / 60
            if 3 < m < 40: offs.append(m)
        except Exception: pass
    return (min(offs), len(offs)) if len(offs) >= 3 else (None, len(offs))

def main():
    import rec
    d = site_data()
    now = dt.datetime.now(AST)
    adhan = rec.prayer_time(MOSQUE, PRAYER, dt.date.fromisoformat(DATE))
    friday = adhan.weekday() == 4
    ik0 = os.environ.get('SCHED') if os.environ.get('SCHED') is not None else scheduled(d, friday)
    bk0 = os.environ.get('BACKUP') if os.environ.get('BACKUP') is not None else backup_of(d, friday)
    iq = iqama_min(d)
    # Friday's dhuhr: the khatib comes up a few minutes after the adhan; his khutbah is his voice
    # the iqama comes earlier than the timetable's minutes at times (5 Dec Fajr in Makkah: 17½ minutes after the adhan, not 25):
    # listening from 5 minutes after the adhan — the adhan, the muezzin and the quiet before the iqama are nobody's voice
    begin = adhan + dt.timedelta(minutes=(3 if friday and PRAYER == 'dhuhr' else 5))
    fallback = adhan + dt.timedelta(minutes=(45 if friday and PRAYER == 'dhuhr' else iq + (2 if SILENT else 8)))
    stop = fallback + dt.timedelta(minutes=2)
    log('adhan', adhan.strftime('%H:%M'), '· listening from', begin.strftime('%H:%M'), '· the timetable says', ik0 or '—', '· backup', bk0 or '—')
    if now > stop and not TEST: log('too late for this prayer'); return
    voice, refs = tools()
    os.makedirs(DIR, exist_ok=True)
    for f in glob.glob(f'{DIR}/*'): os.remove(f)
    if TEST:
        # the file starts 3 minutes before the adhan: its pieces from «begin», as the broadcast would have given them
        off = (begin - adhan).total_seconds() + 180
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', str(off), '-i', TEST, '-t', str((stop - begin).total_seconds()), '-vn', '-ac', '1', '-ar', '16000',
                        '-f', 'segment', '-segment_time', str(PIECE), f'{DIR}/s%05d.wav'], check=True)
        open(f'{DIR}/s99999.wav', 'w').close()
        clock = [begin]; clock_now.append(begin)
    else:
        wait = (begin - dt.datetime.now(AST)).total_seconds()
        if wait > 0: time.sleep(wait)
    ff = None
    seen, last, told = set(), None, False
    buf = []
    # 14 Dec (the owner: «لو الصوت أقرب لإمام الجدول ومفيش حد أقرب منه يبعت على طول»): Maghrib in Makkah, Sheikh Bandar
    # Baleela — the timetable's — led and nobody was told. After the iqama a voice that is the timetable's imam's (or his
    # backup's) first, clearly ahead of everyone else, three pieces in a row, is taken for his, though below CONFIRM.
    LEAN = float(os.environ.get('VOICE_LEAN', '0.20')); LEAN_MARGIN = float(os.environ.get('VOICE_LEAN_MARGIN', '0.06'))
    lean_from = adhan + dt.timedelta(minutes=max(iq - 1, 3)); leaning = [None, 0]
    # nobody is told before the iqama is near (14 Dec: on 7 of the 21 prayers the broadcast's recitations while waiting — a
    # recording of an imam — were taken 5–13 minutes before the prayer); the silent prayers as before
    tell_from = begin if SILENT else adhan + dt.timedelta(minutes=max(iq - 3, 6))
    # …or a minute and a half before the earliest takbir of the days before, when that comes sooner
    first, n = learned_iqama(adhan)
    if first is not None and not SILENT:
        tell_from = min(tell_from, max(begin, adhan + dt.timedelta(minutes=first - 1.5)))
        lean_from = min(lean_from, tell_from)
        log(f'the days before: the takbir {first:.1f} min after the adhan at the earliest ({n} prayers) — told from', tell_from.strftime('%H:%M:%S'))
    # (14 Dec, on trial: LIVE_IQAMA_WORDS=1) the iqama heard in the words — «قد قامت الصلاة», «استووا» — opens the way at
    # once: the timetable's iqama minutes are longer than the mosque's at times (the imam told 4–6 min late on the replay)
    words = None
    if os.environ.get('LIVE_IQAMA_WORDS') == '1' and not SILENT:
        try:
            subprocess.run('pip install -q faster-whisper', shell=True, check=True, timeout=300)
            from faster_whisper import WhisperModel
            words = WhisperModel(os.environ.get('LIVE_WHISPER', 'base'), device='cpu', compute_type='int8', cpu_threads=2)
            log('the iqama listened for in the words')
        except Exception as e: log('no words model:', str(e)[:120])
    import re as _re
    IQ_WORDS = _re.compile(r'قامت|قامة الصلا|قد قا|قد قو|استو|سوو|اعتدلو|سدوا')
    heard_iq = False
    prints = []   # every voiced piece's print with its time: the prayer's imam learns from them afterwards (rec/publish.py)
    import numpy as np
    t_now = (lambda: clock[0]) if TEST else (lambda: dt.datetime.now(AST))
    while t_now() < stop and not told:
        # the sound only, in 15-second pieces (a connection of its own: the recording's is never touched)
        if not TEST and (ff is None or ff.poll() is not None):
            url, src = rec.stream_url(MOSQUE)
            ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-user_agent', rec.UA, '-rw_timeout', '15000000', '-i', url, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000',
                                   '-f', 'segment', '-segment_time', str(PIECE), f'{DIR}/s%05d.wav'])
            log('listening (', src, ')')
        segs = sorted(glob.glob(f'{DIR}/s*.wav'))
        for s in segs[:-1]:     # the last one is still being written
            if s in seen: continue
            seen.add(s)
            if TEST: clock[0] = begin + dt.timedelta(seconds=PIECE * (len(seen))); clock_now[:] = [clock[0]]
            if not voice or not refs: continue
            try:
                import soundfile as sf
                pcm, sr = sf.read(s, dtype='float32')
            except Exception:
                try:
                    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', s, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True).stdout
                    pcm = np.frombuffer(raw, dtype=np.float32)
                except Exception: continue
            # the last WIN seconds (this piece and those just before it)
            buf.append(pcm); keep = max(1, int(round(WIN / PIECE)))
            del buf[:-keep]
            pcm = np.concatenate(buf)
            if len(pcm) < 16000 * min(8, WIN - 1) or float(np.sqrt((pcm ** 2).mean())) < 0.01: last = None; continue
            v = voice.embed(pcm, [(0, len(pcm) / 16000)], win=min(5.0, len(pcm) / 16000))
            if not v: last = None; continue
            ik, how, sims = voice.decide(v, ik0, refs, bk0)
            top = sorted(sims.items(), key=lambda x: -x[1])[:2]
            if words is not None and not heard_iq and t_now() < tell_from and t_now() >= adhan + dt.timedelta(minutes=3):
                try:
                    # the last WIN seconds: «قد قامت الصلاة» often falls across two pieces
                    seg, _ = words.transcribe(pcm.astype('float32'), language='ar', beam_size=1, vad_filter=False, condition_on_previous_text=False)
                    tx = ' '.join(x.text for x in seg)
                    if TEST: log('   words', t_now().strftime('%H:%M:%S'), tx.strip()[:90])
                    if IQ_WORDS.search(_re.sub('[\u064B-\u0652\u0670\u0640]', '', tx)):
                        heard_iq = True; tell_from = t_now(); lean_from = t_now()
                        log('the iqama heard:', tx.strip()[:60])
                except Exception as e: log('words failed:', str(e)[:80])
            try:
                at = (begin + dt.timedelta(seconds=PIECE * (len(seen) - 1))) if TEST else dt.datetime.fromtimestamp(os.path.getmtime(s) - PIECE, AST)
                prints.append({'at': at.isoformat(), 'v': [round(x, 5) for x in v]})
                json.dump({'mosque': MOSQUE, 'prayer': PRAYER, 'date': DATE, 'prints': prints}, open(os.path.join(rec.OUT, 'live_prints.json'), 'w'))
            except Exception as e: log('print not kept:', str(e)[:80])
            log(t_now().strftime('%H:%M:%S') if TEST else '', os.path.basename(s), '→', ik, how, [(k, round(x, 3)) for k, x in top])
            sure = how in ('voice', 'schedule-voice') and ik
            if sure and last == (ik, how) and t_now() >= tell_from:
                told = tell(ik, how); break
            last = (ik, how) if sure else None
            # the lean (14 Dec): the timetable's imam (or his backup) first and clearly ahead, after the iqama, 3 pieces running
            b1 = top[0] if top else ('', 0); b2 = top[1][1] if len(top) > 1 else 0
            if t_now() >= lean_from and b1[0] and b1[0] in (ik0, bk0) and b1[1] >= LEAN and b1[1] - b2 >= LEAN_MARGIN:
                leaning = [b1[0], leaning[1] + 1] if leaning[0] == b1[0] else [b1[0], 1]
                if leaning[1] >= 3:
                    log('the lean: closest to', b1[0], 'three pieces running, nobody nearer')
                    told = tell(b1[0], 'schedule-voice' if b1[0] == ik0 else 'voice'); break
            else: leaning = [None, 0]
        if TEST and len(seen) >= len(segs) - 1: clock[0] = stop
        if not told and t_now() >= fallback and ik0:
            log('no voice sure by', fallback.strftime('%H:%M'), '— the timetable\'s imam')
            told = tell(ik0, 'schedule')
        if not TEST: time.sleep(3)
    if ff and ff.poll() is None: ff.terminate()
    log('done')

if __name__ == '__main__':
    try: main()
    except Exception as e: log('stopped:', str(e)[:200])
