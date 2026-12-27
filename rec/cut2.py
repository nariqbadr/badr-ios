"""27 Dec: the cut's edges by fixed rules, and the prayer cut and joined in ONE pass (the user: «التقطيعات مش مظبوطة ١٠٠٪ …
يقطع صوت المكبر قبل ما يكمل الله أكبر … الصوت يكون سابق الصورة»).

The edges. Each way that finds a rak'ah (rec.py: the silence before «سمع الله لمن حمده», the words' pause, 1 s after the
last word …) gives a rough edge; every edge then goes through the same two rules here, whichever way found it:
  · the end: the ruku' takbir heard in full — the imam's «الله أكبر», the muballigh's after it, and its echo in the Haram
    dying away — then 0.3 s. Never inside a sound.
  · the start: before the takbir's first sound (and its rise), 0.4 s of the silence before it. Never inside a sound.
The join. Every rak'ah used to be encoded to a file of its own and the files glued with «-c copy»: each file's sound is a
little longer than its picture (AAC frames), and gluing adds those differences — the sound ran ahead of the picture by the
last rak'ahs. Now every rak'ah is read from the recording with its sound and picture together and joined by the concat
filter, which starts each rak'ah's picture and sound at the same instant (a shorter sound is padded with silence), in one
encode. A soft fade at each edge (0.2 s in, 0.5 s out over the echo) — no click.

voiced: one bool per 10 ms (the rak'ah finder's own); env: the sound's RMS per 10 ms."""
import json, os, subprocess
import numpy as np

FADE_IN, FADE_OUT = 0.2, 0.5


def floor_of(env):
    """the quiet of the recording: its quietest tenth (the ruku' and sujud silences)"""
    return float(np.percentile(env, 10))


def tail_level(env, t, floor):
    """what counts as sound for an echo dying away, near t: above twice the quiet of the 40 s around t (the Haram's own
    murmur differs from minute to minute), never under twice the whole recording's"""
    i0, i1 = max(0, int((t - 20) * 100)), min(len(env), int((t + 20) * 100))
    loc = float(np.percentile(env[i0:i1], 10)) if i1 - i0 > 200 else floor
    return max(loc, floor) * 2.0


def settle_end(env, voiced, e, cap, floor):
    """the ruku' takbir in full from a rough end e: the sound on (its pauses under 1.5 s: the imam's takbir, then the
    muballigh's), up to 8 s past e; then its echo (above the tail level) up to 2.5 s; then 0.3 s. Not past cap (the next
    sound that is not the takbir: «سمع الله لمن حمده», the next rak'ah) less 0.3 s."""
    n = len(voiced); cap = min(cap, n / 100 - 0.05)
    i = max(0, int((e - 1.0) * 100)); stop = min(n - 1, int(min(cap, e + 8.0) * 100)); last = None
    while i < stop:
        if voiced[i]: last = i
        elif last is not None and i - last > 150: break
        i += 1
    if last is None: last = int(e * 100)
    lv = tail_level(env, last / 100, floor)
    j = last; jmax = min(n - 1, last + 250, int(cap * 100))
    while j < jmax and (env[j] > lv or env[min(n - 1, j + 1):min(n, j + 15)].max(initial=0) > lv): j += 1
    return round(max(e, min(cap - 0.3, j / 100 + 0.3)), 2)


def settle_start(env, voiced, s, lo, floor):
    """before the takbir from a rough start s: back over its sound (up to 3 s) to its first sound, then over its rise
    (above the tail level, up to 0.6 s), then 0.4 s — never before lo (the end of the sound before it) + 0.1 s"""
    n = len(voiced)
    i = min(n - 1, int(s * 100))
    if not voiced[i]:
        k = i
        while k < min(n - 1, i + 150) and not voiced[k]: k += 1       # the takbir just after a start put in the silence
        if voiced[k]: i = k
    k = i; kmin = max(0, i - 300)
    while k > kmin and voiced[k - 1]: k -= 1
    lv = tail_level(env, k / 100, floor)
    j = k; jmin = max(0, k - 60)
    while j > jmin and env[j - 1] > lv: j -= 1
    return round(max(lo + 0.1, j / 100 - 0.4, 0.0), 2)


def edges_at(env, voiced, t):
    """an edge's own look: (sound in the 0.3 s before t, sound in the 0.3 s after) relative to the tail level, and how much
    of the sound before t goes on after it (s) — a cut inside a sound shows here"""
    floor = floor_of(env); lv = tail_level(env, t, floor); i = int(t * 100)
    before = float(env[max(0, i - 30):i].mean()) / lv if i > 0 else 0.0
    after = float(env[i:i + 30].mean()) / lv if i < len(env) else 0.0
    on = 0
    while i + on < len(env) and on < 1000 and (env[i + on] > lv or env[i + on:i + on + 15].max(initial=0) > lv): on += 1
    return round(before, 2), round(after, 2), round(on / 100, 2)


def settle_all(env, voiced, rakahs, words_after=None):
    """every rak'ah's edges by the two rules. rakahs: [{start, end}] on env's clock (changed in place: start0/end0 keep
    the rough ones). The end never reaches the next rak'ah's start; the start never goes back into the rak'ah before."""
    floor = floor_of(env); n = len(env) / 100
    for r in rakahs: r.setdefault('start0', r['start']); r.setdefault('end0', r['end'])
    for k, r in enumerate(rakahs):
        cap = rakahs[k + 1]['start0'] if k + 1 < len(rakahs) else n
        # the rising from the ruku' («سمع الله لمن حمده») after the takbir's silence: the end stays before it
        if words_after:
            sm = words_after(r['end0'])
            if sm is not None and sm > r['end0'] + 1.0: cap = min(cap, sm)
        r['end'] = settle_end(env, voiced, r['end0'], cap, floor)
        prev_end = rakahs[k - 1]['end'] if k > 0 else 0.0
        r['start'] = settle_start(env, voiced, r['start0'], prev_end, floor)
    return rakahs


def render(src, rakahs, out, chapters=None, vf=None, crf='23', abr='160k', off=0.0):
    """the rak'ahs [start, end] (src's clock + off) read with their sound and picture together and joined in one encode"""
    args = ['ffmpeg', '-loglevel', 'error', '-y']
    for r in rakahs:
        a = max(0.0, r['start'] - off); ln = r['end'] - off - a
        args += ['-ss', f'{a:.3f}', '-t', f'{ln:.3f}', '-i', src]
    if chapters: args += ['-i', chapters]
    fc = []
    for k, r in enumerate(rakahs):
        ln = r['end'] - off - max(0.0, r['start'] - off)
        v = f'[{k}:v]' + (f'{vf},' if vf else '') + 'setpts=PTS-STARTPTS'
        # aresample: a gap in the broadcast's sound (a lost TS packet) filled with silence, so the sound keeps the picture's clock
        a = f'[{k}:a]aresample=async=1000:first_pts=0,asetpts=PTS-STARTPTS,afade=t=in:d={FADE_IN},afade=t=out:st={max(0.0, ln - FADE_OUT):.3f}:d={FADE_OUT}'
        fc += [f'{v}[v{k}]', f'{a}[a{k}]']
    fc.append(''.join(f'[v{k}][a{k}]' for k in range(len(rakahs))) + f'concat=n={len(rakahs)}:v=1:a=1[v][a]')
    args += ['-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]']
    if chapters: args += ['-map_metadata', str(len(rakahs)), '-map_chapters', str(len(rakahs))]
    args += ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-maxrate', '6M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', abr, '-movflags', '+faststart', out]
    subprocess.run(args, check=True)


def probe_av(path):
    """(video duration, audio duration, audio start − video start) of a file, s"""
    o = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,start_time,duration', '-of', 'json', path], capture_output=True, text=True).stdout)
    v = next((s for s in o['streams'] if s['codec_type'] == 'video'), {}); a = next((s for s in o['streams'] if s['codec_type'] == 'audio'), {})
    f = lambda d, k: float(d.get(k) or 0)
    return f(v, 'duration'), f(a, 'duration'), round(f(a, 'start_time') - f(v, 'start_time'), 3)
