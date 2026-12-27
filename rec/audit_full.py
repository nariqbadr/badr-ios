"""27 Dec: after a kept prayer is analysed again with the current rules (rec.py analyze on its kept video, nothing published):
its new edges and its prayer.mp4's sound against its picture, against the kept recording.
   OUT/report.json (new), OUT/prayer.mp4, OUT/part00.ts (the kept video) → printed"""
import json, os, re, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut2
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
src = f'{OUT}/part00.ts'
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
n = len(pcm) // 160; env = np.sqrt((pcm[:n * 160].reshape(n, 160) ** 2).mean(axis=1) + 1e-12)
voiced = env > max(np.percentile(env, 10) * 5, 0.006)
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

rk = [{'start': r['start'], 'end': r['end']} for r in rep.get('rakahs') or []]
src_ts = src; src = f'{OUT}/prayer-720-from-iqama.mp4'   # the pictures from the kept mp4 (the same clock: the .ts is its copy)
out = {'key': os.environ.get('KEY', ''), 'video': rep.get('video'), 'rakahs': []}
for r, x in zip(rep.get('rakahs') or [], rk):
    _, _, on = cut2.edges_at(env, voiced, x['end']); vb, va, _ = cut2.edges_at(env, voiced, x['start'])
    out['rakahs'].append({k: r.get(k) for k in ('rakah', 'start0', 'start', 'end0', 'end', 'surah', 'from', 'to', 'head', 'tail')} | {'end_sound_goes_on_s': on, 'start_voice_before': vb})
out['sync'] = measure(f'{OUT}/prayer.mp4', rk) if os.path.exists(f'{OUT}/prayer.mp4') else None
out['av'] = cut2.probe_av(f'{OUT}/prayer.mp4') if os.path.exists(f'{OUT}/prayer.mp4') else None
# the sound's place, widely (±3 s): where the cut's sound sits in the recording
oraw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{OUT}/prayer.mp4', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
opcm = np.frombuffer(oraw, np.int16).astype(np.float32) / 32768; t0 = 0.0; wide = []
for x in rk:
    for at in (8.0, max(8.0, x['end'] - x['start'] - 10)):
        seg = opcm[int((t0 + at) * 16000):int((t0 + at + 2) * 16000)]; ref = pcm[int((x['start'] + at - 3) * 16000):int((x['start'] + at + 5) * 16000)]
        if len(seg) > 8000 and len(ref) > len(seg):
            c = np.correlate(ref, seg, 'valid'); wide.append(round((int(np.argmax(c)) - 3 * 16000) / 16, 1))
    t0 += x['end'] - x['start']
out['sound_place_ms'] = wide
pr = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=start_time:stream=codec_type,start_time', '-of', 'json', src_ts], capture_output=True, text=True).stdout)
out['src_starts'] = [(x['codec_type'], x.get('start_time')) for x in pr['streams']] + [('format', pr['format'].get('start_time'))]
print('FULL', json.dumps(out, ensure_ascii=False))
