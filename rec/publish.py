#!/usr/bin/env python3
"""After a prayer is recorded and cut (out/report.json, out/prayer.mp4): publish it.
  1. guard: the iqama was heard and the rak'ahs' surahs recognised (each in ≥ 2 pieces, ≥ 4 in all) — else stop
  2. copies: 480p, the audio (m4a), a poster frame
  3. storage: archive.org when IA_ACCESS_KEY/IA_SECRET_KEY exist (1080p + 480p + audio + poster, one item per prayer);
     YouTube when YT_CLIENT_ID/YT_CLIENT_SECRET/YT_REFRESH_TOKEN exist (YouTube's video wins; the archive item stays as a
     copy and gives the audio). Neither → nothing is published (the results stay on the branch).
  4. the site: POST to SITE/wp-admin/admin-ajax.php?action=bz_rec&do=publish with X-BZ-Key (secret BZ_REC_KEY); when
     the audio has no address elsewhere it is sent to the site in pieces first.
Secrets never printed."""
import json, os, subprocess, sys, time, urllib.request, urllib.parse, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
import net4  # noqa: E402 (IPv4 first)
import state

OUT = os.environ.get('OUT', 'out')
SITE = os.environ.get('SITE_URL', 'https://bawazirquran.com').rstrip('/')
MOSQUE, PRAYER = os.environ['MOSQUE'], os.environ['PRAYER']
DATE = os.environ.get('PDATE') or dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date().isoformat()
KEY = f'{MOSQUE}-{DATE}-{PRAYER}'
PNAME = {'fajr': 'الفجر', 'maghrib': 'المغرب', 'isha': 'العشاء', 'dhuhr': 'الظهر', 'asr': 'العصر', 'jumuah': 'الجمعة'}
MNAME = {'mk': 'المسجد الحرام', 'md': 'المسجد النبوي'}
ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة']
YT_DAY_MAX = 6

# Arabic-Indic digits: in an Arabic line the range reads from its first ayah on the right («(٣–٢١)», not «21–3»)
ar = lambda n: str(n).translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)
def http(url, data=None, headers=None, method=None, timeout=120):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r: return r.status, r.read(), r.headers
def sh(*a): subprocess.run(a, check=True)

def surah_names():
    try: return [s['name'].replace('سُورَةُ ', '').replace('سورة ', '') for s in json.loads(http('https://api.alquran.cloud/v1/meta')[1])['data']['surahs']['references']]
    except Exception: return []

_UP = None
def site_up():
    """16 Dec: can this runner reach the site at all? Each call to it used to wait up to 2 min per address before failing (the
    sound 16 min, each publish attempt 4 min — Makkah Isha's 40 min of waiting): a connection tried for 10 s to each of its
    IPv4 addresses, twice; when none answers the site is out of reach from here, and every step goes the other way at once
    (sound and cover to R2, the publishing handed to a fresh runner)"""
    global _UP
    if _UP is not None: return _UP
    import socket
    host = urllib.parse.urlparse(SITE).hostname
    for k in range(2):
        try: ips = sorted({a[4][0] for a in socket.getaddrinfo(host, 443, socket.AF_INET, socket.SOCK_STREAM)})
        except OSError: ips = []
        for ip in ips:
            try: socket.create_connection((ip, 443), timeout=10).close(); _UP = True; return True
            except OSError: pass
        if k == 0: time.sleep(5)
    _UP = False; log('the site is out of reach from this runner')
    return False

BACKUP = ''
def imam_key():
    """the week's imam for this prayer from the site (a day's change first)"""
    if not site_up(): return ''
    try:
        d = json.loads(http(f'{SITE}/wp-admin/admin-ajax.php?action=bz&do=data', timeout=60)[1]); im = d['site']['live']['imams']
        PEOPLE[:] = im.get('people') or []
        # 24 Dec: the imams' names kept on the state branch as well — 23 Dec Isha, Madinah: the site did not answer, the voice
        # named al-Qasim and the video went up with no name; next time the kept names are used (imam_label)
        try:
            kept = [{k: p.get(k, '') for k in ('id', 'name', 'title', 'full')} for p in PEOPLE if p.get('id') and p.get('name')]
            if kept and state.load().get('imams') != kept: state.update(lambda s: s.__setitem__('imams', kept), 'imams names')
        except Exception as e: log('imams names not kept:', str(e)[:120])
        for o in im.get('overrides') or []:
            if o.get('mosque') == MOSQUE and o.get('date') == DATE and o.get('prayer') == PRAYER and o.get('imam'): return o['imam']
        w = im.get(MOSQUE) or {}
        if w.get('from', '') <= DATE <= w.get('to', ''):
            sl = (w.get('slots') or {}).get(PRAYER) or {}
            global BACKUP; BACKUP = sl.get('backup', '') or ''   # 13 Dec: the backup, heard, is named too (rec/voice.py)
            return sl.get('imam', '')
    except Exception as e: log('imam lookup failed:', str(e)[:120])
    return ''

PEOPLE = []   # the site's imams (id, name «د. الوليد الشمسان», title «فضيلة الشيخ الدكتور», full name)
def imam_label(ik, people=None):
    """22 Dec (the owner: the sheikhs' names on the YouTube videos): the imam as the title shows him («الشيخ د. …») and
    the description's line («بإمامة فضيلة الشيخ الدكتور …»); nothing when he is not known — never a guessed name"""
    if people is None and ik and not PEOPLE:   # the site did not answer for the schedule: its imams' list asked once more
        try: PEOPLE[:] = json.loads(http(f'{SITE}/wp-admin/admin-ajax.php?action=bz&do=data', timeout=60)[1])['site']['live']['imams'].get('people') or []
        except Exception as e: log('imams list not read:', str(e)[:120])
        if not PEOPLE:
            try: PEOPLE[:] = state.load().get('imams') or []; log('imams names from the state branch:', len(PEOPLE))
            except Exception as e: log('no imams names kept:', str(e)[:120])
    for p in (PEOPLE if people is None else people):
        if ik and p.get('id') == ik and (p.get('name') or '').strip():
            full = (p.get('full') or p['name']).strip(); ttl = (p.get('title') or 'فضيلة الشيخ').strip()
            return 'الشيخ ' + p['name'].strip(), f'بإمامة {ttl} {full}'
    return '', ''

def yt_title(main, sheikh, when):
    """«صلاة … من سورة … | الشيخ … | اليوم والتاريخ», at most YouTube's 100 characters: the weekday goes first, then the
    word «الشيخ», then the date (it stays in the description); the name stays as long as it fits"""
    day_less = when.split(' ', 1)[1] if ' ' in when else when
    bare = sheikh[len('الشيخ '):] if sheikh.startswith('الشيخ ') else sheikh
    for parts in ((main, sheikh, when), (main, sheikh, day_less), (main, bare, day_less), (main, sheikh), (main, bare), (main, when), (main,)):
        t = ' | '.join(x for x in parts if x)
        if len(t) <= 100: return t
    return main[:100]

def hijri():
    try:
        d = dt.date.fromisoformat(DATE); h = json.loads(http(f'https://api.aladhan.com/v1/gToH/{d.strftime("%d-%m-%Y")}')[1])['data']['hijri']
        return f"{h['day']} {h['month']['ar']} {h['year']}"
    except Exception: return ''

def main():
    rep = json.load(open(f'{OUT}/report.json'))
    # a rak'ah counts with its surah heard in 2 pieces or more, and 4 or more in all: Maghrib's short surahs (الكافرون، الإخلاص)
    # are only 2–3 pieces each (3 Dec: both Maghribs were cut right and held back by «6 in one rak'ah»)
    rk = [r for r in rep.get('rakahs', []) if r.get('surah') and (r.get('matched') or 0) >= 2]
    if sum(r.get('matched') or 0 for r in rk) < 4: rk = []
    # 5 Dec Fajr in Makkah went out with one rak'ah of two: fewer rak'ahs than the prayer's loud ones is held back (cut again
    # by hand with haram-redo, which may publish what it has)
    if rep.get('expected') and len(rk) < rep['expected'] and os.environ.get('REPUBLISH') != '1':
        log(f"not published: {len(rk)} of {rep['expected']} rak'ahs found"); return 0
    # 6 Dec: the iqama not heard (Fajr in Madinah: the stream dropped then; Maghrib in Makkah: the broadcast showed a
    # supplication and came back for the iqama's last words only) held back two prayers cut right. Every loud rak'ah found,
    # each with its surah and its Fatiha, is the prayer itself: it goes out without the iqama.
    whole = bool(rep.get('expected')) and len(rk) >= rep['expected'] and len(rep.get('fatiha_at') or []) >= rep['expected']
    if whole and not rep.get('iqama_at_s'): log('iqama not heard — every rak\'ah found with its surah and Fatiha: published')
    if (not rep.get('iqama_at_s') and not whole) or not rk or not os.path.exists(f'{OUT}/prayer.mp4'):
        log('not published: iqama', bool(rep.get('iqama_at_s')), 'rakahs with a surah', len(rk)); return 0
    # 7 Dec: the guard (rec/struct_.py) — rak'ah by rak'ah, the cut must look like the prayer: the 1st rak'ah within 4 min
    # of the iqama, each beginning with its Fatiha (not with «سمع الله لمن حمده»), none past the salam, the ruku' and sujud
    # between them. Anything else is held back and written in the log (haram-redo can publish it once it is cut right;
    # GUARD=off only for a cut checked by ear)
    try:
        import struct_ as S
        segl = json.load(open(f'{OUT}/transcript.json')) if os.path.exists(f'{OUT}/transcript.json') else None
        words = json.load(open(f'{OUT}/words.json')) if os.path.exists(f'{OUT}/words.json') else []
        bad = S.guard(rep, segl, words) if segl is not None else ['no transcript to check the cut with']
    except Exception as e: bad = [f'the guard failed: {str(e)[:120]}']
    rep['guard'] = bad or 'ok'; json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
    if bad and os.environ.get('GUARD') != 'off':
        log('not published — the guard:', ' | '.join(bad)); return 0
    st = state.load()
    # haram-redo with «again» updates a prayer published already (its video added on archive.org, say)
    # 19 Dec (Madinah Maghrib: handed to site-call, whose runner had no network for 12 minutes; marked published at the hand-off,
    # so every later try said «already published» and it never reached the site): only a prayer the site answered for (its id)
    # counts as published; one only handed over is sent again (the site takes a prayer once: nobody is told twice)
    pub = st['published'].get(KEY)
    if pub and pub.get('site') and os.environ.get('REPUBLISH') != '1': log('already published', KEY); return 0
    if pub: log('handed to site-call before, the site never answered for it — sent again', KEY)
    names = surah_names(); sn = []
    for r in rk:
        n = names[r['surah'] - 1] if len(names) >= r['surah'] else ''
        if n and n not in sn: sn.append(n)
    ik = imam_key(); hj = hijri()
    # who led, by his voice (rec/voice.py): the schedule's imam unless another known imam's voice is clearly closer;
    # a voice none of them has keeps the schedule's name and is marked to be checked
    how = 'schedule'
    # (6 Dec) the imam named by hand when republishing (haram-redo's «imam»): the voice is not asked
    if os.environ.get('IMAM'): ik = os.environ['IMAM'].strip(); how = 'manual'; log(f'imam: set by hand -> {ik}')
    try:
        if how != 'manual' and os.path.exists(f'{OUT}/voice_v.json'):
            import voice
            v = json.load(open(f'{OUT}/voice_v.json'))['v']
            refs = voice.references(os.environ.get('RECLOG', '/tmp/rlog'))
            ik2, how, sims = voice.decide(v, ik, refs, BACKUP)
            top = sorted(sims.items(), key=lambda x: -x[1])[:3]
            log(f'imam: schedule {ik or "-"} -> {ik2 or "-"} ({how}); closest voices {top}')
            json.dump({'imam': ik2, 'scheduled': ik, 'how': how, 'sims': dict(top), 'v': v, 'sure': how in ('voice', 'schedule-voice') or (how == 'schedule' and bool(ik) and max(sims.values(), default=0) < 0.15)},
                      open(f'{OUT}/voice.json', 'w'), ensure_ascii=False)
            # until the check on our own prayers has passed (VOICE_APPLY=1, a repository variable), the voice only says what it
            # would do: the schedule's name stays
            if how == 'voice' and os.environ.get('VOICE_APPLY') != '1': log(f'imam: the voice says {ik2} — not applied yet'); how = 'schedule'
            else: ik = ik2
    except Exception as e: log('voice check skipped:', str(e)[:160])
    # 7 Dec: a redo has no voiceprint of its own — the recording's decision (branch rec-log) stays (today's Fajr in Makkah,
    # al-Dosari by his voice, came out of its redo without his name)
    if how != 'manual' and not os.path.exists(f'{OUT}/voice_v.json') and os.path.exists(f'{OUT}/voice_prev.json'):
        try:
            pv = json.load(open(f'{OUT}/voice_prev.json'))
            if pv.get('imam') and (pv.get('sure') or pv.get('how') in ('voice', 'schedule-voice', 'by hand')):
                ik = pv['imam']; how = pv.get('how') or 'voice'; log(f'imam: from the recording\'s voice check -> {ik} ({how})')
        except Exception as e: log('the recording\'s voice check not read:', str(e)[:120])
    # 14 Dec (the owner: «تعلّم مستمر»): the live listener's short pieces heard inside the rak'ahs are kept as the imam's
    # voice too (key/live.json) — the next prayers' first minutes are matched against pieces like them, not only whole prayers
    try:
        if ik and how in ('voice', 'schedule-voice', 'manual') and os.path.exists(f'{OUT}/live_prints.json') and rep.get('record_start'):
            import datetime as _dt
            t0 = _dt.datetime.fromisoformat(rep['record_start']).timestamp()
            wins = [(t0 + r['start'], t0 + r['end']) for r in rep.get('rakahs', [])]
            ps = [p['v'] for p in json.load(open(f'{OUT}/live_prints.json')).get('prints', [])
                  if any(a <= _dt.datetime.fromisoformat(p['at']).timestamp() + 7.5 <= b for a, b in wins)]
            if ps:
                ps = [ps[round(i * (len(ps) - 1) / 5)] for i in range(6)] if len(ps) > 6 else ps
                json.dump({'imam': ik, 'how': how, 'prints': ps}, open(f'{OUT}/live.json', 'w'))
                log(f'live pieces kept as {ik}\'s voice: {len(ps)}')
    except Exception as e: log('live pieces not kept:', str(e)[:120])
    dur = round(sum(r['end'] - max(0, r['start']) for r in rep['rakahs'])) if rep.get('rakahs') else 0
    # copies
    # 9 Dec: the 480p copy and the 720p one (R2 / the site) from one reading of the video, side by side — faster than two
    if os.environ.get('CLOUDFLARE_API_TOKEN', '').strip() or os.environ.get('SITE_VIDEO', '1') == '1':
        try:
            sh('ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/prayer.mp4', '-filter_complex', '[0:v]split=2[a][b];[a]scale=-2:480[v4];[b]scale=-2:min(720\\,ih)[v7]',
               '-map', '[v4]', '-map', '0:a?', '-c:v', 'libx264', '-crf', '27', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', f'{OUT}/prayer-480.mp4',
               '-map', '[v7]', '-map', '0:a?', '-c:v', 'libx264', '-crf', '24', '-maxrate', '3M', '-bufsize', '6M', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f'{OUT}/prayer-site.mp4')
        except Exception as e:
            log('the two copies in one go failed — one by one:', str(e)[:150])
            for f in ('prayer-480.mp4', 'prayer-site.mp4'):
                try: os.remove(f'{OUT}/{f}')
                except OSError: pass
    if not os.path.exists(f'{OUT}/prayer-480.mp4'):
        sh('ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/prayer.mp4', '-vf', 'scale=-2:480', '-c:v', 'libx264', '-crf', '27', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', f'{OUT}/prayer-480.mp4')
    sh('ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/prayer.mp4', '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', f'{OUT}/prayer.m4a')
    sh('ffmpeg', '-loglevel', 'error', '-y', '-ss', '20', '-i', f'{OUT}/prayer.mp4', '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', f'{OUT}/poster.jpg')
    # the day and the Hijri date, as on the site: «صلاة المغرب من المسجد الحرام من سورتي الكافرون والإخلاص | الخميس 23 جمادى الآخرة 1448 هـ»
    day = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'][dt.date.fromisoformat(DATE).weekday()]
    hjc = ''.join(ch for ch in hj if not ('\u064b' <= ch <= '\u0652')).strip()
    when = f"{day} {hjc} هـ" if hjc else f"{day} {DATE}"
    sur = '' if not sn else (f"من سورة {sn[0]}" if len(sn) == 1 else ('من سورتي ' if len(sn) == 2 else 'من سور ') + ' و'.join(sn))
    sheikh, led = imam_label(ik)
    title = yt_title(f"صلاة {PNAME[PRAYER]} من {MNAME[MOSQUE]} {sur}".strip(), sheikh, when)
    chap = []; t0 = 0.0
    for r in rep['rakahs']:
        s = names[r['surah'] - 1] if r.get('surah') and len(names) >= r['surah'] else ''
        mm, ss = divmod(int(t0), 60)
        chap.append(f"{mm}:{ss:02d} الركعة {ORD[min(3, r['rakah'] - 1)]}" + (f": سورة {s} ({ar(r['from'])}–{ar(r['to'])})" if s else ''))
        t0 += r['end'] - max(0, r['start'])
    desc = f"صلاة {PNAME[PRAYER]} من {MNAME[MOSQUE]} — {hj} الموافق {DATE}\n" + (f"{led}\n" if led else '') + "\n" + '\n'.join(chap) + "\n\nمن تطبيق «بدر التلاوات» — bawazirquran.com"
    media = {'video_size': os.path.getsize(f'{OUT}/prayer.mp4')}
    # archive.org — 15 Dec: off (it held every upload as spam for days and cost ~3 min a prayer; the video is on R2 and
    # YouTube). IA_ON=1 brings it back
    if os.environ.get('IA_ON') == '1' and os.environ.get('IA_ACCESS_KEY') and os.environ.get('IA_SECRET_KEY'):
        try:
            from internetarchive import upload
            ident = f'badr-haram-{MOSQUE}-{PRAYER}-{DATE.replace("-", "")}'
            files = {'prayer.mp4': f'{OUT}/prayer.mp4', 'prayer-480.mp4': f'{OUT}/prayer-480.mp4', 'prayer.m4a': f'{OUT}/prayer.m4a', 'poster.jpg': f'{OUT}/poster.jpg'}
            meta = {'mediatype': 'movies', 'collection': 'opensource_movies', 'title': title, 'description': desc.replace('\n', '<br>'), 'language': 'ara',
                    'subject': ['Quran', 'Salah', 'Makkah' if MOSQUE == 'mk' else 'Madinah', 'القرآن الكريم', 'صلوات الحرمين'], 'date': DATE, 'creator': MNAME[MOSQUE]}
            rs = upload(ident, files=files, metadata=meta, access_key=os.environ['IA_ACCESS_KEY'].strip(), secret_key=os.environ['IA_SECRET_KEY'].strip(), retries=8, retries_sleep=20, verbose=False)
            if all(r.status_code == 200 for r in rs):
                base = f'https://archive.org/download/{ident}/'
                media.update(video_url=base + 'prayer.mp4', video_480_url=base + 'prayer-480.mp4', audio_url=base + 'prayer.m4a', poster_url=base + 'poster.jpg')
                log('archive.org ok', ident)
            else: log('archive.org: some files failed', [r.status_code for r in rs])
        except Exception as e: log('archive.org failed:', str(e)[:200])
    else: log('archive.org: off')
    # YouTube
    if all(os.environ.get(k) for k in ('YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN')):
        # uploaded already (a try that stopped after YouTube, or haram-redo given its id): the same video, not a second one
        # haram-redo with «yt_replace»: a cut that was wrong — the new video is uploaded and the old one deleted
        old_yt = os.environ.get('YT_REPLACE', '').strip()
        had = '' if old_yt else (os.environ.get('YT_ID', '').strip() or (st.get('yt_ids') or {}).get(KEY, ''))
        if had:
            media['youtube_id'] = had; log('YouTube: uploaded before —', had)
            # republished (the imam named by hand, say): its title and description brought up to date
            if os.environ.get('REPUBLISH') == '1':
                try:
                    body = {'id': had, 'snippet': {'title': title[:100], 'description': desc[:4900], 'categoryId': '27', 'defaultLanguage': 'ar', 'defaultAudioLanguage': 'ar',
                                                    'tags': ['القرآن الكريم', 'صلوات الحرمين', MNAME[MOSQUE], 'صلاة ' + PNAME[PRAYER]]}}
                    http('https://www.googleapis.com/youtube/v3/videos?part=snippet', json.dumps(body).encode(), {'Authorization': 'Bearer ' + yt_token(), 'Content-Type': 'application/json; charset=UTF-8'}, 'PUT')
                    log('YouTube: title updated —', title[:100])
                except Exception as e: log('YouTube: title not updated:', str(e)[:160])
        elif st['yt_uploads'].get(DATE, 0) >= YT_DAY_MAX: log('YouTube: the day quota is used —', YT_DAY_MAX)
        else:
            try:
                yid = youtube(title, desc, st); media['youtube_id'] = yid
                def keep(s): s['yt_uploads'][DATE] = s['yt_uploads'].get(DATE, 0) + 1; s.setdefault('yt_ids', {})[KEY] = yid
                state.update(keep, f'yt upload {KEY}')
                if old_yt and old_yt != yid:
                    try: yt_delete(old_yt); log('YouTube: the old cut deleted —', old_yt)
                    except Exception as e: log('YouTube delete failed:', str(e)[:200])
            except Exception as e: log('YouTube failed:', str(e)[:300])
    else: log('YouTube: no YT_* secrets — skipped')
    # 7 Dec (Makkah Isha): archive.org refused and YouTube's day quota was used — the video is kept on the site itself
    # (below), so the prayer is published all the same; YouTube can be added later (haram-redo «again»)
    if not (media.get('video_url') or media.get('youtube_id')) and os.environ.get('PUBLISH_AUDIO_ONLY') != '1' and os.environ.get('SITE_VIDEO', '1') != '1':
        log('nothing stored (no archive.org / YouTube) — not published on the site'); return 0
    if not (media.get('video_url') or media.get('youtube_id')): log('no archive.org / YouTube: the video kept on the site only')
    # the site
    body = {'mosque': MOSQUE, 'prayer': PRAYER, 'date': DATE, 'hijri': hj, 'imam_key': ik, 'imam_by': how, 'duration': dur,
            'rakahs': [{'n': r['rakah'], 'surah': r.get('surah') or 0, 'from': r.get('from') or 0, 'to': r.get('to') or 0, 'at': r.get('at_in_video', 0)} for r in rep['rakahs']], **media}
    rk_key = os.environ.get('BZ_REC_KEY', '').strip()   # the secret was saved with a newline (3 Dec: «Invalid header value»)
    if not rk_key: log('BZ_REC_KEY missing — the site is not told'); return 0
    H = {'X-BZ-Key': rk_key}
    def send(path, up):
        data = open(path, 'rb').read()
        for i in range(0, len(data), 1500000):
            for k in range(4):
                try:
                    http(f'{SITE}/wp-admin/admin-ajax.php?action=bz_rec&do=chunk', data[i:i + 1500000], {**H, 'Content-Type': 'application/octet-stream', 'X-Upload-Id': up, 'X-Part': str(i // 1500000)}, 'POST'); break
                except Exception:
                    if k == 3: raise
                    time.sleep(5 * (k + 1))
        return up
    stamp = str(int(time.time()))
    # 16 Dec (Madinah Fajr: the site out of reach from this runner, the sound could not be sent and nothing was published):
    # when the sound cannot reach the site it goes to R2, and the site is told its address — a call a fresh runner can make
    def to_r2(path, ext, ctype):
        if not os.environ.get('CLOUDFLARE_API_TOKEN', '').strip(): return ''
        try: u = r2_put(path, f'{MOSQUE}/{DATE}-{PRAYER}-{stamp}.{ext}', ctype); log(ext, 'on R2 (the site out of reach):', u); return u
        except Exception as e: log(ext, 'to R2 failed:', str(e)[:200]); return ''
    if not body.get('audio_url'):
        try:
            if not site_up(): raise OSError('the site out of reach')
            body['upload_id'] = send(f'{OUT}/prayer.m4a', KEY.replace('_', '-') + '-' + stamp)
        except Exception as e:
            log('sound to the site failed:', str(e)[:150])
            u = to_r2(f'{OUT}/prayer.m4a', 'm4a', 'audio/mp4')
            if not u: raise
            body['audio_url'] = u
    # the cover kept on the site too (YouTube's own frame has black bands on the apps' cards)
    if not body.get('poster_url') and os.path.exists(f'{OUT}/poster.jpg'):
        if body.get('upload_id'):
            try: body['poster_upload_id'] = send(f'{OUT}/poster.jpg', 'p-' + KEY.replace('_', '-') + '-' + stamp)
            except Exception as e: log('poster to the site failed:', str(e)[:150])
        else:
            u = to_r2(f'{OUT}/poster.jpg', 'jpg', 'image/jpeg')
            if u: body['poster_url'] = u
    # 8 Dec: the video on Cloudflare R2 (served by badr-media.nariqbadr.workers.dev), 720p and 480p — the site's hosting
    # keeps the sound and the cover; if R2 fails the video goes to the site as before
    if not body.get('video_url') and os.environ.get('CLOUDFLARE_API_TOKEN', '').strip():
        try:
            if not os.path.exists(f'{OUT}/prayer-site.mp4'):
                sh('ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/prayer.mp4', '-vf', 'scale=-2:min(720\\,ih)', '-c:v', 'libx264', '-crf', '24', '-maxrate', '3M', '-bufsize', '6M', '-preset', 'veryfast',
                   '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f'{OUT}/prayer-site.mp4')
            h = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height', '-of', 'csv=p=0', f'{OUT}/prayer-site.mp4'], capture_output=True, text=True).stdout.strip() or 720)
            name = f'{MOSQUE}/{DATE}-{PRAYER}-{stamp}'
            # the two uploads side by side (9 Dec)
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(2) as ex:
                f720, f480 = ex.submit(r2_put, f'{OUT}/prayer-site.mp4', name + '.mp4'), ex.submit(r2_put, f'{OUT}/prayer-480.mp4', name + '-480.mp4')
                u720, u480 = f720.result(), f480.result()
            body.update(video_url=u720, video_480_url=u480, video_h=h, video_size=os.path.getsize(f'{OUT}/prayer-site.mp4'))
            media.update(video_url=u720)
            log('video on R2:', h, 'p,', body['video_size'] // 1048576, 'MB —', u720)
        except Exception as e:
            for k in ('video_url', 'video_480_url', 'video_h'): body.pop(k, None)
            log('R2 failed (the video goes to the site):', str(e)[:300])
    # archive.org did not take the video (a new account is held as spam for a while): kept on the site, 720p and 480p, so the
    # prayer is a video recitation («مرئي») in the apps all the same
    if not body.get('video_url') and os.environ.get('SITE_VIDEO', '1') == '1':
        try:
            sh('ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/prayer.mp4', '-vf', 'scale=-2:min(720\\,ih)', '-c:v', 'libx264', '-crf', '24', '-maxrate', '3M', '-bufsize', '6M', '-preset', 'veryfast',
               '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f'{OUT}/prayer-site.mp4')
            h = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height', '-of', 'csv=p=0', f'{OUT}/prayer-site.mp4'], capture_output=True, text=True).stdout.strip() or 720)
            body['video_upload_id'] = send(f'{OUT}/prayer-site.mp4', 'v-' + KEY.replace('_', '-') + '-' + stamp)
            body['video480_upload_id'] = send(f'{OUT}/prayer-480.mp4', 'v-' + KEY.replace('_', '-') + '-480-' + stamp)
            body['video_h'] = h; body['video_size'] = os.path.getsize(f'{OUT}/prayer-site.mp4')
            log('video kept on the site:', h, 'p,', body['video_size'] // 1048576, 'MB')
        except Exception as e:
            body.pop('video_upload_id', None); body.pop('video480_upload_id', None); log('video to the site failed:', str(e)[:200])
    res = None
    if not site_up():
        from handoff import handoff
        if handoff('publish', body, KEY): log('handed to site-call (a fresh runner)'); res = {'handed': True}
    for i in range(0 if res else 4):
        try:
            s, b, _ = http(f'{SITE}/wp-admin/admin-ajax.php?action=bz_rec&do=publish', json.dumps(body).encode(), {**H, 'Content-Type': 'application/json'}, 'POST')
            res = json.loads(b); log('site:', s, res.get('id'), res.get('created')); break
        except Exception as e:
            log('site attempt failed:', str(e)[:150])
            # 15 Dec (Makkah Maghrib, published on YouTube and never on the site): after the 2nd failure the same call goes
            # from a fresh runner (site-call) — the site takes a prayer once
            if i == 1:
                from handoff import handoff
                if handoff('publish', body, KEY): log('handed to site-call (a fresh runner)'); res = {'handed': True}; break
            time.sleep(15 * (i + 1))
    if not res: return 1
    json.dump({'key': KEY, 'site': res, **{k: v for k, v in media.items() if k != 'video_size'}}, open(f'{OUT}/publish.json', 'w'), ensure_ascii=False, indent=1)
    state.update(lambda s: s['published'].__setitem__(KEY, {'at': dt.datetime.now(dt.timezone.utc).isoformat(), 'site': res.get('id'), 'yt': media.get('youtube_id', ''), 'ia': media.get('video_url', ''), **({'handed': True} if res.get('handed') else {})}), f"{'handed' if res.get('handed') else 'published'} {KEY}")
    return 0

R2_BASE = os.environ.get('R2_PUBLIC', 'https://badr-media.nariqbadr.workers.dev').rstrip('/')
def r2_put(path, key, ctype='video/mp4'):
    """Puts a file in the badr-videos bucket (wrangler, with CLOUDFLARE_API_TOKEN) and checks it is served whole; its URL."""
    for k in range(3):
        try:
            sh('npx', '--yes', 'wrangler@4', 'r2', 'object', 'put', 'badr-videos/' + key, '--file', path, '--content-type', ctype,
               '--cache-control', 'public, max-age=31536000, immutable', '--remote')
            break
        except Exception:
            if k == 2: raise
            time.sleep(10 * (k + 1))
    url = R2_BASE + '/' + key
    # a User-Agent of our own: Cloudflare answers Python's default one with 403 (8 Dec, the first try)
    st, _, hd = http(url, headers={'User-Agent': 'badr-rec/1.0 (+https://bawazirquran.com)'}, method='HEAD', timeout=60)
    if st != 200 or int(hd.get('Content-Length') or 0) != os.path.getsize(path): raise RuntimeError(f'R2 check: {st} {hd.get("Content-Length")}')
    return url

def yt_token():
    return json.loads(http('https://oauth2.googleapis.com/token', urllib.parse.urlencode({'client_id': os.environ['YT_CLIENT_ID'], 'client_secret': os.environ['YT_CLIENT_SECRET'],
        'refresh_token': os.environ['YT_REFRESH_TOKEN'], 'grant_type': 'refresh_token'}).encode(), {'Content-Type': 'application/x-www-form-urlencoded'}, 'POST')[1])['access_token']

def yt_delete(vid):
    http(f'https://www.googleapis.com/youtube/v3/videos?id={urllib.parse.quote(vid)}', None, {'Authorization': 'Bearer ' + yt_token()}, 'DELETE')

def youtube(title, desc, st):
    tok = json.loads(http('https://oauth2.googleapis.com/token', urllib.parse.urlencode({'client_id': os.environ['YT_CLIENT_ID'], 'client_secret': os.environ['YT_CLIENT_SECRET'],
        'refresh_token': os.environ['YT_REFRESH_TOKEN'], 'grant_type': 'refresh_token'}).encode(), {'Content-Type': 'application/x-www-form-urlencoded'}, 'POST')[1])['access_token']
    A = {'Authorization': 'Bearer ' + tok}
    meta = {'snippet': {'title': title[:100], 'description': desc[:4900], 'categoryId': '27', 'defaultLanguage': 'ar', 'defaultAudioLanguage': 'ar',
                        'tags': ['القرآن الكريم', 'صلوات الحرمين', MNAME[MOSQUE], 'صلاة ' + PNAME[PRAYER]]},
            'status': {'privacyStatus': 'public', 'selfDeclaredMadeForKids': False, 'embeddable': True}}
    s, _, h = http('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', json.dumps(meta).encode(),
                   {**A, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(os.path.getsize(f'{OUT}/prayer.mp4'))}, 'POST')
    loc = h['Location']
    s, b, _ = http(loc, open(f'{OUT}/prayer.mp4', 'rb').read(), {**A, 'Content-Type': 'video/mp4'}, 'PUT', timeout=1800)
    v = json.loads(b); yid = v['id']; log('YouTube ok', yid, 'privacy', v.get('status', {}).get('privacyStatus'))
    # the mosque's playlist (made once, remembered in the state)
    try:
        pl = st['playlists'].get(MOSQUE)
        if not pl:
            pj = {'snippet': {'title': f'صلوات {MNAME[MOSQUE]}', 'description': f'الصلوات الجهرية من {MNAME[MOSQUE]} — بدر التلاوات', 'defaultLanguage': 'ar'}, 'status': {'privacyStatus': 'public'}}
            pl = json.loads(http('https://www.googleapis.com/youtube/v3/playlists?part=snippet,status', json.dumps(pj).encode(), {**A, 'Content-Type': 'application/json'}, 'POST')[1])['id']
            state.update(lambda s: s['playlists'].__setitem__(MOSQUE, pl), f'playlist {MOSQUE}')
        http('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', json.dumps({'snippet': {'playlistId': pl, 'position': 0, 'resourceId': {'kind': 'youtube#video', 'videoId': yid}}}).encode(), {**A, 'Content-Type': 'application/json'}, 'POST')
    except Exception as e: log('playlist failed:', str(e)[:150])
    return yid

if __name__ == '__main__': sys.exit(main())
