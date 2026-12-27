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
    """the ruku' takbir in full from a rough end e: from e on, the sound (above the tail level: the takbir, the muballigh's
    after it, their echo dying away) while its pauses are under 1.2 s; the end 0.3 s after its last. e already in a
    silence (nothing within 1.2 s) stays; a sound that does not stop within 10 s is not the takbir (the people's murmur,
    «سمع الله لمن حمده») — e stays. Never past cap (the next sound that is not the takbir) less 0.3 s.
    (27 Dec, the first try: following «voiced» with 1.5-s pauses from 1 s before e went on 8 s into the Madinah murmur)"""
    n = len(env); cap = min(cap, n / 100 - 0.05)
    lv = tail_level(env, e, floor)
    i = int(e * 100); stop = min(n - 1, int(min(cap, e + 10.0) * 100)); last = None; j = i   # (6 s cut the muballigh's long takbir in Madinah)
    while j < stop:
        if env[j] > lv: last = j
        elif j - (last if last is not None else i) > 120: break
        j += 1
    if last is None: return round(e, 2)
    if j >= stop and stop - last <= 120 and stop < int(cap * 100) - 1: return round(e, 2)
    return round(max(e, min(cap - 0.3, last / 100 + 0.3)), 2)


def settle_start(env, voiced, s, lo, floor):
    """before the takbir from a rough start s: back from s to the nearest silence (the smoothed sound under the tail level,
    up to 2 s back: the pause between «استووا» and «الله أكبر», the sujud before a rising), 0.3 s into it; with no silence
    there, the quietest 50 ms in the 0.8 s before s — never before lo (the end before) + 0.1 s"""
    n = len(env); i = min(n - 1, int(s * 100))
    a = max(0, i - 200, int((lo + 0.1) * 100))
    if a >= i: return round(max(lo + 0.1, s, 0.0), 2)
    sm = np.convolve(env[a:i + 1], np.ones(5) / 5, mode='same')
    lv = tail_level(env, s, floor)
    q = [k for k in range(len(sm) - 1, -1, -1) if sm[k] <= lv]
    if q:
        k = q[0]; j = k
        while j > 0 and j > k - 30 and sm[j - 1] <= lv: j -= 1
        return round(max(lo + 0.1, (a + j) / 100, 0.0), 2)
    b0 = max(0, len(sm) - 81)
    k = b0 + int(np.argmin(sm[b0:]))
    return round(max(lo + 0.1, (a + k) / 100, 0.0), 2)


def edges_at(env, voiced, t):
    """an edge's own look: the voice (the strong threshold) in the 0.15 s before t and after it, and how much of the
    sound before t goes on after it (s, the tail level) — a cut inside a sound shows here"""
    floor = floor_of(env); lv = tail_level(env, t, floor); i = int(t * 100)
    vb = bool(voiced[max(0, i - 15):i].any()) if i > 0 else False
    va = bool(voiced[i:i + 15].any())
    on = 0
    while i + on < len(env) and on < 1000 and (env[i + on] > lv or env[i + on:i + on + 15].max(initial=0) > lv): on += 1
    return vb, va, round(on / 100, 2)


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
            if sm is not None and sm > r['end0'] + 1.0:
                # at the first sound of «سمع…» (a word's time may be off by a second): back from it over its sound
                j = int(sm * 100); lv = tail_level(env, sm, floor); jmin = max(int(r['end0'] * 100), j - 150)
                while j > jmin and (env[j - 1] > lv or env[max(0, j - 80):j].max(initial=0) > lv): j -= 1
                cap = min(cap, max(j / 100, r['end0'] + 0.5))
        r['end'] = settle_end(env, voiced, r['end0'], cap, floor)
        prev_end = rakahs[k - 1]['end'] if k > 0 else 0.0
        r['start'] = settle_start(env, voiced, r['start0'], prev_end, floor)
    return rakahs


def grid(src):
    """the picture's frames in src: (first frame's time from the file's start, frames per second)"""
    o = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=start_time:stream=codec_type,start_time,avg_frame_rate', '-of', 'json', src], capture_output=True, text=True).stdout)
    v = next(x for x in o['streams'] if x['codec_type'] == 'video')
    nu, de = (v.get('avg_frame_rate') or '25/1').split('/'); fps = float(nu) / float(de or 1)
    return float(v.get('start_time') or 0) - float(o.get('format', {}).get('start_time') or 0), fps


def frame_segments(src, rakahs, off=0.0):
    """each rak'ah [start, end] (src's clock + off) on the picture's own frames: (its first frame's time in src, how many
    frames, its length to the next frame) (27 Dec: a grid from the frame rate missed the broadcast's own frame times by a
    frame — the picture 30 ms ahead in the 44 kept prayers)"""
    v0, fps = grid(src)
    fs = float(json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=start_time', '-of', 'json', src], capture_output=True, text=True).stdout).get('format', {}).get('start_time') or 0)
    segs = []
    for r in rakahs:
        a = max(0.0, r['start'] - off); b = r['end'] - off
        o = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-read_intervals', f'{max(0, a - 2):.3f}%{b + 2:.3f}', '-show_entries', 'packet=pts_time',
                            '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()
        pts = sorted(float(x.strip(',')) - fs for x in o if x.strip(',') not in ('', 'N/A'))
        inside = [t for t in pts if a - 1e-4 <= t < b]
        if len(inside) < 2:
            n0 = int(np.ceil((a - v0) * fps - 1e-6)); n1 = int(np.floor((b - v0) * fps + 1e-6)); segs.append((v0 + n0 / fps, n1 - n0, (n1 - n0) / fps)); continue
        after = [t for t in pts if t >= b]
        segs.append((inside[0], len(inside), (after[0] if after else inside[-1] + 1 / fps) - inside[0]))
    return segs


def render(src, rakahs, out, chapters=None, vf=None, crf='23', abr='160k', off=0.0, segs=None):
    """the rak'ahs read with their sound and picture together and joined in one encode: each on whole frames — from a
    frame, so many frames, and its sound made exactly that long — so the concat filter starts every rak'ah's picture and
    sound at the same instant. Returns each rak'ah's [start, end] as cut (src's clock + off)."""
    segs = segs or frame_segments(src, rakahs, off)
    args = ['ffmpeg', '-loglevel', 'error', '-y']
    for a, nf, ln in segs: args += ['-ss', f'{max(0.0, a - 0.001):.4f}', '-t', f'{ln + 0.5:.4f}', '-i', src]
    if chapters: args += ['-i', chapters]
    fc = []
    for k, (a, nf, ln) in enumerate(segs):
        v = f'[{k}:v]trim=end_frame={nf},setpts=PTS-STARTPTS' + (f',{vf}' if vf else '')
        # (no aresample=async: on the broadcast's own sound clock it stretched the sound — 27 Dec, 50–70 ms late)
        au = (f'[{k}:a]asetpts=PTS-STARTPTS,apad,atrim=end={ln:.6f},'
              f'afade=t=in:d={FADE_IN},afade=t=out:st={max(0.0, ln - FADE_OUT):.4f}:d={FADE_OUT}')
        fc += [f'{v}[v{k}]', f'{au}[a{k}]']
    fc.append(''.join(f'[v{k}][a{k}]' for k in range(len(segs))) + f'concat=n={len(segs)}:v=1:a=1[v][a]')
    args += ['-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]']
    if chapters: args += ['-map_metadata', str(len(segs)), '-map_chapters', str(len(segs))]
    args += ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-maxrate', '6M', '-bufsize', '12M', '-c:a', 'aac', '-b:a', abr, '-movflags', '+faststart', out]
    subprocess.run(args, check=True)
    return [(a + off, a + off + ln) for a, nf, ln in segs]


def chapters_file(path, rakahs, names):
    """the chapters («الركعة الأولى: سورة …») on the cut lengths; each rak'ah's at_in_video set"""
    ordn = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة']
    meta = ';FFMETADATA1\n'; t0 = 0.0
    for r, name in zip(rakahs, names):
        ln = r['end'] - r['start']
        meta += f"[CHAPTER]\nTIMEBASE=1/1000\nSTART={int(t0 * 1000)}\nEND={int((t0 + ln) * 1000)}\ntitle=الركعة {ordn[min(3, r['rakah'] - 1)]}{(': ' + name) if name else ''}\n"
        r['at_in_video'] = round(t0, 2); t0 += ln
    open(path, 'w').write(meta)
    return t0


def checked(out, tol=0.08):
    """the joined video's sound as long as its picture (within tol s) — else None"""
    v, a, s0 = probe_av(out)
    return (v, a) if v > 0 and abs(a - v) <= tol and abs(s0) <= tol else None


def probe_av(path):
    """(video duration, audio duration, audio start − video start) of a file, s"""
    o = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,start_time,duration', '-of', 'json', path], capture_output=True, text=True).stdout)
    v = next((s for s in o['streams'] if s['codec_type'] == 'video'), {}); a = next((s for s in o['streams'] if s['codec_type'] == 'audio'), {})
    f = lambda d, k: float(d.get(k) or 0)
    return f(v, 'duration'), f(a, 'duration'), round(f(a, 'start_time') - f(v, 'start_time'), 3)


def ihram(words, fat, lo, env=None, voiced=None):
    """the takbirat al-ihram before the first Fatiha (fat), on env's clock: the last «الله أكبر» group before it (each
    within 4.5 s of the next: the imam's, then the muballigh's) — its first one, the imam's. The iqama's own takbirs are
    20 s and more before it, «استووا» comes before it. When the words have only the muballigh's (the imam's not heard as
    words), a sound of 0.5–3 s just before it, after the last other word and a pause, is the imam's. words: [(start, end,
    the word plain)]. None when no takbir is heard. (27 Dec, the user: «كل صلاة تبدأ بتكبيرة الشيخ لان اوقات مش بتظهر» —
    on 146 prayers, 95 rak'ah-1 cuts began after the first takbir heard before the Fatiha, many at the muballigh's.)"""
    if fat is None: return None
    tk = [words[i][0] for i in range(len(words) - 1) if words[i][2] in ('الله', 'لله') and words[i + 1][2].startswith('اكبر') and max(lo, fat - 60) <= words[i][0] <= fat - 1]
    if not tk: return None
    g = tk[-1]
    for t in reversed(tk[:-1]):
        if g - t <= 4.5: g = t
        else: break
    if env is not None and voiced is not None:
        others = [w[1] for w in words if w[1] <= g - 0.2 and not (w[2] in ('الله', 'لله') or w[2].startswith('اكبر'))]
        lb = max(lo, others[-1] + 0.3 if others else g - 4.5, g - 4.5)
        i0, i1 = int(lb * 100), int((g - 0.4) * 100)
        # the sound runs in [lb, g − 0.4]: the last one of 0.5–3 s with a pause of 0.3 s after it
        runs = []; k = i0
        while k < i1:
            if voiced[k]:
                j = k
                while j < i1 + 40 and voiced[j]: j += 1
                runs.append((k, j)); k = j
            else: k += 1
        for a, b in reversed(runs):
            if 50 <= b - a <= 300 and not voiced[b:b + 30].any(): g = a / 100; break
    # the takbir is 5–30 s before the Fatiha (the opening du'a said silently between): on 146 prayers 11–25 s; further off,
    # the takbir heard is another one (the iqama's) — none
    return round(g, 2) if 5 <= fat - g <= 30 else None


def start_at_ihram(rakahs, words, fat, lo, env=None, voiced=None):
    """rak'ah 1 begins at the imam's takbirat al-ihram when it is found (before it: «استووا», the people; then settle_start
    puts the cut in the silence just before it)"""
    if not rakahs or rakahs[0].get('rakah') != 1: return None
    g = ihram(words, fat, lo, env, voiced)
    s0 = rakahs[0]['start']
    if g is not None and g > s0 + 0.3 and voiced is not None:
        # forward only over no sound that could be the imam's takbir itself (a sound of 0.5 s or more in the 4.5 s before
        # it): the start stays (27 Dec, the trial: Madinah Maghrib 25 Dec — the takbir heard 1.7 s after the start, and
        # a sound between)
        i0, i1 = int(max(s0, g - 4.5) * 100), int((g - 0.2) * 100); run = best = 0
        for k in range(i0, max(i0, i1)):
            run = run + 1 if voiced[k] else 0; best = max(best, run)
        if best >= 50: return g
    if g is not None and abs(s0 - g) > 0.3:
        rakahs[0]['start_by_words'] = rakahs[0]['start']; rakahs[0]['start'] = g; rakahs[0]['start_by'] = 'the takbirat al-ihram'
    return g
