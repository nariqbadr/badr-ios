"""27 Dec: a kept prayer looked at again, nothing published — its cut's edges and its sound against its picture, the way it
was cut (each rak'ah a file, glued with «-c copy») and the way of cut2.py (fixed edge rules, one pass).
   OUT/report.json, OUT/words.json (rec-log), OUT/prayer-720-from-iqama.mp4 (the run's artifact) → OUT/audit.json
   (and OUT/old.mp4, OUT/new.mp4 with SAMPLES=1)"""
import copy, json, os, re, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut2
OUT = os.environ.get('OUT', 'out')
KEY = os.environ.get('KEY', '')
rep = json.load(open(f'{OUT}/report.json'))
src = f'{OUT}/prayer-720-from-iqama.mp4'
off = max(0.0, (rep.get('iqama_at_s') or 0) - 30)
res = {'key': KEY, 'rakahs': len(rep.get('rakahs') or [])}

raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
n = len(pcm) // 160; env = np.sqrt((pcm[:n * 160].reshape(n, 160) ** 2).mean(axis=1) + 1e-12)
voiced = env > max(np.percentile(env, 10) * 5, 0.006)

# the kept video itself: its sound's start against its picture's, and gaps in its sound (a lost piece of the broadcast)
vd, ad, a_minus_v = cut2.probe_av(src)
res['source'] = {'video_s': round(vd, 2), 'audio_s': round(ad, 2), 'audio_start_minus_video': a_minus_v}
pk = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=pts_time,duration_time', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()
gaps = []; prev = None
for line in pk:
    try: t, d = (float(x) for x in line.split(',')[:2])
    except Exception: continue
    if prev is not None and t - prev > 0.1: gaps.append([round(prev, 2), round(t - prev, 2)])
    prev = t + d
res['source']['audio_gaps'] = gaps[:20]

# the words, for «سمع الله لمن حمده» after each rak'ah (video clock)
AR = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]')
def norm(x):
    x = AR.sub('', x)
    for p_, q_ in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي'), ('ء', '')): x = x.replace(p_, q_)
    return re.sub(r'[^ء-ي ]', ' ', x).split()
words = json.load(open(f'{OUT}/words.json')) if os.path.exists(f'{OUT}/words.json') else []
words = words.get('words', words) if isinstance(words, dict) else words
vw = sorted(({'s': w['s'] - off, 'e': w['e'] - off, 'w': w['w']} for w in words), key=lambda w: w['s'])
SAMI = re.compile(r'^(سمع|سميع|سمعا)$')
def sami_after(t):
    for w in vw:
        if w['s'] <= t: continue
        if w['s'] > t + 40: return None
        if SAMI.match((norm(w['w']) or [''])[0]): return w['s']
    return None


FPS = None
def frames(path, t, dur, w=64, h=36):
    """grey 64×36 frames of path from t for dur s, with each frame's own time from the file's start (not the seek's: the
    first frame after a seek is up to a frame later — 27 Dec, the picture read 40 ms early everywhere)"""
    fs = float(json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=start_time', '-of', 'json', path], capture_output=True, text=True).stdout).get('format', {}).get('start_time') or 0)
    p_ = subprocess.run(['ffmpeg', '-loglevel', 'info', '-copyts', '-ss', f'{max(0, t):.3f}', '-t', f'{dur:.3f}', '-i', path, '-an', '-vf', f'scale={w}:{h},format=gray,showinfo',
                         '-f', 'rawvideo', '-'], capture_output=True)
    fr = np.frombuffer(p_.stdout, np.uint8).reshape(-1, h, w).astype(np.float32)
    ts = [float(m) - fs for m in re.findall(rb'pts_time:([0-9.]+)', p_.stderr)]
    return fr[:len(ts)], np.array(ts[:len(fr)])
def measure(path, rs):
    """at each rak'ah of a cut video: how late its sound is against the recording's, and its picture (ms; + = later than the
    recording) — and the sound against the picture (+ = the sound after the picture, − = the sound ahead of it)"""
    global FPS
    if FPS is None:
        r_ = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.strip()
        a_, b_ = (r_.split('/') + ['1'])[:2]; FPS = float(a_) / float(b_ or 1)
    oraw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    opcm = np.frombuffer(oraw, np.int16).astype(np.float32) / 32768
    t0 = 0.0; out = []
    for r in rs:
        ln = r['end'] - r['start']; m = {}
        # two instants with sound (in silence the match means nothing): the loudest 2 s in each half of the rak'ah
        def loud(a, b):
            best, bt = -1.0, None
            for x in np.arange(a, max(a + 0.01, b), 0.5):
                e_ = float(env[int((r['start'] + x) * 100):int((r['start'] + x + 2) * 100)].std() if int((r['start'] + x + 2) * 100) <= len(env) else -1)
                if e_ > best: best, bt = e_, float(x)
            return bt
        ats = [x for x in (loud(2.0, ln / 2 - 2), loud(ln / 2, ln - 3)) if x is not None]
        for at in ats:
            seg = opcm[int((t0 + at) * 16000):int((t0 + at + 2) * 16000)]
            ref = pcm[int((r['start'] + at - 0.4) * 16000):int((r['start'] + at + 2.4) * 16000)]
            al = None
            if len(seg) > 8000 and len(ref) > len(seg):
                c = np.correlate(ref, seg, 'valid'); pk_ = int(np.argmax(c))
                # a sure match only: its peak well above the rest (a held vowel or the murmur match anywhere)
                rest = np.abs(np.delete(c, range(max(0, pk_ - 80), min(len(c), pk_ + 80))))
                if len(rest) and c[pk_] > 3 * float(np.percentile(rest, 99)): al = round((pk_ - int(0.4 * 16000)) / 16, 1)
            one, ot = frames(path, t0 + at, 1.5 / FPS)
            many, mt = frames(src, r['start'] + at - 0.4, 0.8)
            vl = None
            if len(one) and len(many):
                d = ((many - one[0]) ** 2).mean(axis=(1, 2)); i = int(np.argmin(d))
                # a sure match only: the picture moves (a still shot matches every frame)
                far = np.delete(d, range(max(0, i - 1), min(len(d), i + 2)))
                # vl: how much later in the recording the shown frame is than it should be (+ = the picture ahead)
                if len(far) and float(d[i]) < 0.5 * float(np.median(far)): vl = round((float(mt[i]) - (r['start'] + float(ot[0]) - t0)) * 1000)
            # a lag the other way: a part LATER in the recording = the cut's sound/picture is AHEAD; flip the sign so + = late
            m['start' if at == ats[0] else 'end'] = {'sound_ms': None if al is None else -al, 'picture_ms': None if vl is None else -vl,
                                                   'sound_minus_picture_ms': None if al is None or vl is None else round(-al + vl)}
        out.append(m); t0 += ln
    return out

old = [{'start': max(0.0, r['start'] - off), 'end': r['end'] - off} for r in rep.get('rakahs') or []]
new = cut2.settle_all(env, voiced, copy.deepcopy(old), sami_after)
def look(rs):
    out = []
    for r in rs:
        sb, sa, _ = cut2.edges_at(env, voiced, r['start'])
        eb, ea, on = cut2.edges_at(env, voiced, r['end'])
        out.append({'start': round(r['start'], 2), 'end': round(r['end'], 2), 'start_voice_before': sb, 'start_voice_after': sa, 'end_voice_after': ea, 'end_sound_goes_on_s': on})
    return out
res['old'] = look(old); res['new'] = look(new)

# the old way's join: each rak'ah a file, glued — its sound against its picture at each rak'ah's start in the joined video
if old:
    drift = 0.0; per = []
    for k, r in enumerate(old):
        f = f'{OUT}/o{k}.mp4'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f"{r['start']:.2f}", '-to', f"{r['end']:.2f}", '-i', src, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30',
                        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f], check=True)
        v, a, s0 = cut2.probe_av(f)
        per.append({'rakah': k + 1, 'drift_at_start_ms': round(drift * 1000), 'audio_minus_video_ms': round((a - v) * 1000), 'start_offset_ms': round(s0 * 1000)})
        drift += a - v
    open(f'{OUT}/oj.txt', 'w').write(''.join(f"file 'o{k}.mp4'\n" for k in range(len(old))))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/oj.txt', '-c', 'copy', '-movflags', '+faststart', f'{OUT}/old.mp4'], check=True)
    v, a, s0 = cut2.probe_av(f'{OUT}/old.mp4')
    res['old_join'] = {'per_rakah': per, 'video_s': round(v, 2), 'audio_s': round(a, 2), 'audio_minus_video_ms': round((a - v) * 1000)}
    used = cut2.render(src, new, f'{OUT}/new.mp4', crf='30')
    for r, (a_, b_) in zip(new, used): r['start'], r['end'] = a_, b_
    v, a, s0 = cut2.probe_av(f'{OUT}/new.mp4')
    res['new_join'] = {'video_s': round(v, 2), 'audio_s': round(a, 2), 'audio_minus_video_ms': round((a - v) * 1000), 'start_offset_ms': round(s0 * 1000)}
    res['old_join']['at_each_rakah'] = measure(f'{OUT}/old.mp4', old)
    res['new_join']['at_each_rakah'] = measure(f'{OUT}/new.mp4', new)
json.dump(res, open(f'{OUT}/audit.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False))
