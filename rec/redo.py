"""Cut a prayer again from the kept 720p video (an artifact of its run: from 30 s before the iqama) with its report.json (branch
rec-log), so it can be published when the first try was held back. The same cuts and chapters as rec.py's step 5.
   OUT/report.json, OUT/prayer-720-from-iqama.mp4 → OUT/prayer.mp4"""
import json, os, subprocess
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
off = max(0.0, (rep.get('iqama_at_s') or 0) - 30)
src = f'{OUT}/prayer-720-from-iqama.mp4'
rk = rep.get('rakahs') or []
# 27 Dec: the edges by cut2's fixed rules (the ruku' takbir in full — the imam's, the muballigh's, their echo — to the
# silence, never into «سمع الله لمن حمده»; the start in the silence before the takbir), and the prayer cut and joined in
# one pass (each rak'ah's picture and sound starting together: no drift at the joins)
import sys, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut2
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
n = len(pcm) // 160; env = np.sqrt((pcm[:n * 160].reshape(n, 160) ** 2).mean(axis=1) + 1e-12)
voiced = env > max(np.percentile(env, 10) * 5, 0.006)
AR_DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]')
def norm(x):
    x = AR_DIAC.sub('', x)
    for p_, q_ in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي'), ('ء', '')): x = x.replace(p_, q_)
    return re.sub(r'[^ء-ي ]', ' ', x).split()
words = json.load(open(f'{OUT}/words.json')) if os.path.exists(f'{OUT}/words.json') else []
vw = sorted(({'s': w['s'] - off, 'e': w.get('e', w['s']) - off, 'w': w['w']} for w in words), key=lambda w: w['s'])
def sami_after(t):
    for w in vw:
        if w['s'] <= t: continue
        if w['s'] > t + 40: return None
        if (norm(w['w']) or [''])[0] in ('سمع', 'سميع', 'سمعا'): return w['s']
    return None
# the kept video's clock: the report's times less off
cl = [{'rakah': r['rakah'], 'start': max(0.0, r['start'] - off), 'end': r['end'] - off} for r in rk]
if not all(r.get('settled') or 'start0' in r for r in rk):   # (a report from rec.py since 27 Dec is settled already)
    fat0 = (rep.get('fatiha_at') or [None])[0]
    g = cut2.start_at_ihram(cl, [(w['s'], w['e'], (norm(w['w']) or [''])[0]) for w in vw], None if fat0 is None else fat0 - off,
                            max(0.0, (rep.get('iqama_at_s') or 0) - off), env, voiced)
    print('the takbirat al-ihram at', None if g is None else round(g + off, 2))
    cut2.settle_all(env, voiced, cl, sami_after)
segs = cut2.frame_segments(src, cl)
for r, c, (a_, nf, ln) in zip(rk, cl, segs):
    r['start0'], r['end0'] = r.get('start0', r['start']), r.get('end0', r['end'])
    r['start'], r['end'], r['settled'] = round(a_ + off, 3), round(a_ + ln + off, 3), True
    print(f"rak'ah {r['rakah']}: {r['start0']:.2f}–{r['end0']:.2f} → {r['start']:.2f}–{r['end']:.2f}")
SUR = json.loads(subprocess.run(['curl', '-fsSL', 'https://api.alquran.cloud/v1/meta'], capture_output=True, check=True).stdout)['data']['surahs']['references']
names = [SUR[r['surah'] - 1]['name'] if r.get('surah') else '' for r in rk]
t0 = cut2.chapters_file(f'{OUT}/chapters.txt', rk, names)
cut2.render(src, rk, f'{OUT}/prayer.mp4', chapters=f'{OUT}/chapters.txt', off=off, segs=segs)
print('sound and picture:', cut2.probe_av(f'{OUT}/prayer.mp4'), 'in step' if cut2.checked(f'{OUT}/prayer.mp4') else 'NOT in step')
rep['video'] = {'file': 'prayer.mp4', 'len': round(t0, 1), 'from': '720p kept video'}
json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
print('cut again:', json.dumps(rep['video'], ensure_ascii=False), [(r['rakah'], r.get('surah'), r.get('at_in_video')) for r in rk])
