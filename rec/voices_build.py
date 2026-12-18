"""Voiceprints of the Two Mosques' imams (rec/voice.py), into voices/<imam_id>.json of branch rec-log (LOG dir):
  1. every imam of the dashboard's list (site.live.imams.people) looked up on mp3quran.net by name; a few minutes of his
     recitations (several surahs, the first 90 s of each) → one print per surah
  2. MODE=check: only the table of who was found where (nothing downloaded)
  3. the prayers recorded so far (their sound kept as artifacts «rec-<key>», 14 days): each prayer's print, and who of the
     imams it is closest to, against the schedule's name → voices/report.txt; a prayer is kept as its imam's print (key/voice.json,
     «sure») only when his voice confirms it"""
import json, os, re, sys, subprocess, urllib.request, urllib.error, zipfile, io, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_URL', 'https://bawazirquran.com').rstrip('/')
LOG = os.environ.get('LOG', '/tmp/rlog'); MODE = os.environ.get('MODE', 'build')
REPO = os.environ.get('GITHUB_REPOSITORY', ''); TOKEN = os.environ.get('GITHUB_TOKEN', '')

def get(url, t=60, hdr=None):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'badr-voices', **(hdr or {})}), timeout=t).read()

AR = re.compile('[ؐ-ًؚ-ٰٟۖ-ۭ]')
def norm(s):
    s = AR.sub('', s or '')
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي')): s = s.replace(a, b)
    s = re.sub(r'\b(الشيخ|الدكتور|د|ا\.د|فضيله|القارئ)\b\.?', ' ', s)
    return [w for w in re.sub(r'[^ء-ي ]', ' ', s).split() if w not in ('بن', 'ابن', 'عبد', 'ال')]

def same(person, rec_name):
    """the reciter is this imam: his first name and family name both in the reciter's name"""
    p = norm(person); r = norm(rec_name)
    if len(p) < 2 or not r: return False
    fam = p[-1]; first = p[0]
    return first in r and (fam in r or fam.replace('ال', '', 1) in [x.replace('ال', '', 1) for x in r])

def main():
    d = json.loads(get(f'{SITE}/wp-admin/admin-ajax.php?action=bz&do=data', 90))
    people = [x for x in (d['site']['live']['imams'].get('people') or []) if isinstance(x, dict) and x.get('id')]
    recs = json.loads(get('https://www.mp3quran.net/api/v3/reciters?language=ar', 90))['reciters']
    os.makedirs(f'{LOG}/voices', exist_ok=True)
    table = []
    for p in people:
        nm = p.get('full') or p.get('name') or ''
        hits = [r for r in recs if same(nm, r['name'])]
        table.append((p['id'], nm, p.get('mosque', ''), [(r['id'], r['name'], sum(int(m.get('surah_total') or 0) for m in r['moshaf'])) for r in hits]))
    for pid, nm, mq, hits in table:
        print(f"{pid:28} {nm:40} {mq:4} " + ('; '.join(f"{h[1]} (#{h[0]}, {h[2]} سورة)" for h in hits) if hits else '— not on mp3quran'), flush=True)
    if MODE == 'check': return
    import voice, numpy as np
    for pid, nm, mq, hits in table:
        prints = []
        for rid, rnm, _ in hits[:2]:
            r = next(x for x in recs if x['id'] == rid)
            for m in r['moshaf'][:1]:
                have = [int(x) for x in str(m.get('surah_list', '')).split(',') if x.strip().isdigit()]
                pick = [s for s in (67, 36, 55, 56, 18, 19, 1, 112, 2, 12, 50, 75) if s in have][:8]
                for s in pick:
                    url = f"{m['server']}{s:03d}.mp3"
                    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-t', '95', '-i', url, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, timeout=180).stdout
                    if len(raw) < 16000 * 2 * 30: print('  short', url, flush=True); continue
                    pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
                    v = voice.embed(pcm, [(3.0, len(pcm) / 16000)], most=12)
                    if v: prints.append({'src': f'mp3quran:{rid}:{s}', 'v': [round(x, 5) for x in v]})
        if prints:
            json.dump({'id': pid, 'name': nm, 'prints': prints}, open(f'{LOG}/voices/{pid}.json', 'w'), ensure_ascii=False)
            print(f'{pid}: {len(prints)} prints', flush=True)
    # recordings the site's owner sent (voices/src/<imam_id>.m4a on branch rec-log): one print a minute
    for f in sorted(glob.glob(f'{LOG}/voices/src/*.m4a')):
        pid = os.path.splitext(os.path.basename(f))[0]
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
        pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768; n = len(pcm) / 16000; prints = []
        for a in range(0, max(1, int(n) - 30), 45):
            v = voice.embed(pcm, [(a, min(n, a + 60))], most=8)
            if v: prints.append({'src': f'file:{pid}@{a}', 'v': [round(x, 5) for x in v]})
        fp = f'{LOG}/voices/{pid}.json'
        j = json.load(open(fp)) if os.path.exists(fp) else {'id': pid, 'name': next((t[1] for t in table if t[0] == pid), pid), 'prints': []}
        j['prints'] = [x for x in j['prints'] if not x['src'].startswith('file:')] + prints
        json.dump(j, open(fp, 'w'), ensure_ascii=False); print(f'{pid}: {len(prints)} prints from the file sent', flush=True)
    # imams with no recitations on mp3quran: their own recordings on YouTube (YT_REFS «id=url,id=url», given by the site's owner)
    for pair in [x for x in os.environ.get('YT_REFS', '').split(',') if '=' in x]:
        pid, url = pair.split('=', 1); pid = pid.strip(); url = url.strip()
        try:
            subprocess.run(['yt-dlp', '-q', '--no-playlist', '-f', 'bestaudio', '--download-sections', '*20-260', '-o', '/tmp/yt.%(ext)s', url], check=True, timeout=600)
            f = next(iter(glob.glob('/tmp/yt.*')))
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
            for g in glob.glob('/tmp/yt.*'): os.remove(g)
            pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
            if len(pcm) < 16000 * 40: print(f'{pid}: youtube too short', flush=True); continue
            n = len(pcm) / 16000; prints = []
            for a in range(0, int(n) - 40, 60):   # one print a minute
                v = voice.embed(pcm, [(a, min(n, a + 60))], most=8)
                if v: prints.append({'src': f'youtube:{url}@{a}', 'v': [round(x, 5) for x in v]})
            fp = f'{LOG}/voices/{pid}.json'
            j = json.load(open(fp)) if os.path.exists(fp) else {'id': pid, 'name': next((t[1] for t in table if t[0] == pid), pid), 'prints': []}
            j['prints'] = [x for x in j['prints'] if not x['src'].startswith('youtube:' + url)] + prints
            json.dump(j, open(fp, 'w'), ensure_ascii=False); print(f'{pid}: {len(prints)} prints from youtube', flush=True)
        except Exception as e: print(f'{pid}: youtube failed {str(e)[:160]}', flush=True)
    # how alike the imams are to each other (a check of the threshold)
    refs = voice.references(LOG)
    ks = sorted(refs); cents = {k: voice.centroid([p for p, _ in refs[k]]) for k in ks}   # (each print with its kind since 5 Dec)
    worst = sorted(((voice.cos(cents[a], cents[b]), a, b) for i, a in enumerate(ks) for b in ks[i + 1:]), reverse=True)[:8]
    print('closest pairs of different imams:', [(round(s, 3), a, b) for s, a, b in worst], flush=True)
    # the prayers recorded so far
    out = []
    try: fixes = json.load(open(f'{LOG}/voices/fix.json'))
    except Exception: fixes = {}
    for f in sorted(glob.glob(f'{LOG}/*/report.json')):
        key = os.path.basename(os.path.dirname(f))
        try:
            rep = json.load(open(f)); spans = [(r['start'], r['end']) for r in rep.get('rakahs', []) if r.get('end', 0) > r.get('start', 0)]
            if not spans or not REPO: continue
            arts = json.loads(get(f'https://api.github.com/repos/{REPO}/actions/artifacts?name=rec-{key}&per_page=5', 60, {'Authorization': f'Bearer {TOKEN}'}))['artifacts']
            arts = [a for a in arts if not a.get('expired')]
            if not arts: out.append(f'{key}: its sound is no longer kept'); continue
            # the zip's address answers with a redirect to storage that refuses our token (HTTP 401): follow it without it
            class NoRedir(urllib.request.HTTPRedirectHandler):
                def redirect_request(self, *a, **k): return None
            try:
                urllib.request.build_opener(NoRedir).open(urllib.request.Request(arts[0]['archive_download_url'], headers={'Authorization': f'Bearer {TOKEN}', 'User-Agent': 'badr-voices'}), timeout=60)
                raise RuntimeError('no redirect')
            except urllib.error.HTTPError as he:
                loc = he.headers.get('Location')
                if not loc: raise
            z = zipfile.ZipFile(io.BytesIO(get(loc, 300)))
            open('/tmp/a.m4a', 'wb').write(z.read('audio.m4a'))
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', '/tmp/a.m4a', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
            pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
            v = voice.embed(pcm, spans)
            sched = schedule_imam(d, key)
            ik, how, sims = voice.decide(v, sched, {k: vs for k, vs in refs.items()})
            if not sched: ik2 = max(sims, key=sims.get) if sims else ''; how = how + f' (closest {ik2})'
            top = sorted(sims.items(), key=lambda x: -x[1])[:3]
            # 18 Dec: who led it as the owner said (voices/fix.json — Makkah's Friday prayer, 18 Dec: Saleh bin Humaid, the
            # schedule's Baleela, whose voice was not known then): kept as that imam's print, whatever the voices say
            if key in fixes: ik, how = fixes[key], 'owner'
            out.append(f"{key}: schedule {sched or '-'} | voice → {ik or '-'} ({how}) | {top}")
            json.dump({'imam': ik, 'scheduled': sched, 'how': how, 'sims': dict(top), 'v': v, 'sure': how in ('voice', 'schedule-voice', 'owner')}, open(f'{LOG}/{key}/voice.json', 'w'), ensure_ascii=False)
        except Exception as e: out.append(f'{key}: {str(e)[:120]}')
    open(f'{LOG}/voices/report.txt', 'w').write('\n'.join(out) + '\n')
    print('\n'.join(out), flush=True)

def schedule_imam(d, key):
    mq, date, pr = key.split('-')[0], '-'.join(key.split('-')[1:4]), key.split('-')[4]
    im = d['site']['live']['imams']
    for o in im.get('overrides') or []:
        if o.get('mosque') == mq and o.get('date') == date and o.get('prayer') == pr and o.get('imam'): return o['imam']
    w = im.get(mq) or {}
    if w.get('from', '') <= date <= w.get('to', ''): return ((w.get('slots') or {}).get(pr) or {}).get('imam', '')
    return ''

if __name__ == '__main__': main()
