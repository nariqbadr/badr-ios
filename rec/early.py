#!/usr/bin/env python3
"""9 Dec: the prayer cut while it is still being recorded, and the recording ended as soon as the cut is whole.

The recording used to run its full time (Fajr 50 min, Maghrib 40, Isha 50 from 3 min before the adhan) although the
loud rak'ahs end long before (on 3–8 Dec at most 34 min in for Fajr, 25 for Maghrib, 24 for Isha): the prayer came out
half an hour after the imam had finished. Now, beside the recording (the record step, in the background):

  from a few minutes before the loud part usually ends, a copy of what is recorded so far is analysed (rec.py analyze,
  the same analysis as always); the cut is taken only when it is surely whole —
    • every loud rak'ah found, each with its surah and its Fatiha, and the guard (rec/struct_.py) finds nothing wrong;
    • the last rak'ah ends at the ruku' takbir and «سمع الله لمن حمده» is heard after it (the imam has bowed: nothing of
      the recitation can come after the cut);
    • the recording goes on at least 20 s past that cut;
  then the copy's analysis is kept (out/early/) and the recording is told to stop (out/stop). Otherwise it looks again
  with more of the recording, until the recording ends by itself — then everything goes on exactly as before (the analyze
  step on the whole recording). Any failure here is quiet: it never touches the recording.
"""
import glob, json, os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import net4  # noqa: E402 (IPv4 first)
OUT = os.environ.get('OUT', 'out')
MOSQUE, PRAYER = os.environ.get('MOSQUE', 'mk'), os.environ.get('PRAYER', 'fajr')
# minutes after the recording starts before the first look (a little before the earliest end seen on 3–8 Dec)
FIRST = {'fajr': 27, 'maghrib': 16, 'isha': 18, 'jumuah': 32}

def log(*a): print(time.strftime('%H:%M:%S'), '[early]', *a, flush=True)

def rose(xs):
    """16 Dec (Madinah Maghrib, 15 Dec: «سمع الله لمن حمده» heard as «سبيع الله الحميد», so the recording ran its whole 40 min):
    the imam has risen from the ruku' when «ربنا (و)لك الحمد» is heard (said only then, and in no ayah), or «سمع/سميع/سبيع الله».
    Looked for after the last cut only; tried on the 77 prayers before it: never inside a recitation."""
    from rapidfuzz import fuzz
    for i in range(len(xs) - 1):
        if xs[i] in ('ربنا', 'وربنا') and i + 2 < len(xs) and xs[i + 1] in ('لك', 'ولك') and fuzz.ratio(xs[i + 2], 'الحمد') >= 70: return True
        if xs[i] in ('سمع', 'سميع', 'سبيع') and xs[i + 1] == 'الله': return True
    return False

def accept(d):
    """[] when the cut in d is whole and right; otherwise why not"""
    import struct_ as S
    rep = json.load(open(f'{d}/report.json'))
    segl = json.load(open(f'{d}/transcript.json')); words = json.load(open(f'{d}/words.json'))
    why = []
    exp = rep.get('expected') or 2; rk = rep.get('rakahs') or []
    dur = os.path.getsize(f'{d}/a.raw') / 32000
    good = [r for r in rk if r.get('surah') and (r.get('matched') or 0) >= 2]
    if len(rk) != exp or len(good) < exp: why.append(f'{len(good)}/{len(rk)} of {exp} rak\'ahs with a surah')
    if sum(r.get('matched') or 0 for r in good) < 4: why.append('too few ayat matched')
    if len(rep.get('fatiha_at') or []) < exp: why.append('Fatihas missing')
    if not os.path.exists(f'{d}/prayer.mp4'): why.append('no video')
    why += S.guard(rep, segl, words)
    # (9 Dec, Madinah Isha replayed: the first «سمع الله لمن حمده» unheard, the cut ran on through the ruku' and sujud to the
    # next one) no takbir inside a rak'ah's recitation: one there is a ruku' or a sujud
    from rec import is_takbir
    for r in rk:
        inner = [x for x in segl if r['start'] + 15 <= x['s'] <= r['end'] - 45 and is_takbir(x['t'])]   # (the ruku' takbir and its echo end a rak'ah: up to 30 s before its end on 3–8 Dec)
        if inner: why.append(f"a takbir inside rak'ah {r.get('rakah')} at {inner[0]['s']:.0f} s")
    if rk and not why:
        last = rk[-1]
        sw = S.settled(words)
        after = [x for t, x in sw if last['end'] <= t <= last['end'] + 120]
        heard = S.has_sami(after) or rose(after)
        if not heard: why.append('«سمع الله لمن حمده» not heard yet after the last cut')
        # 16 Dec: «the last rak'ah ends by silence» kept 10 of the 30 recordings of 9–16 Dec running their whole time. A cut by
        # silence is taken when the rising from the ruku' is heard after it with no recitation between (only «الله أكبر»): the
        # imam has bowed, so the loud part is over. Whether the recording stops early or not, the final cut is made the same
        # way on the whole recording, and the guard checks it before anything is published
        if last.get('end_by') not in ('sami', 'words'):
            k = next((i for i in range(len(after)) if S.has_sami(after[i:i + 4]) or rose(after[i:i + 4])), None)
            between = [x for x in after[:k] if x not in ('الله', 'اكبر', 'أكبر')] if k is not None else None
            if between is None or len(between) > 2: why.append(f"the last rak'ah ends by {last.get('end_by')}")
        if dur - last['end'] < 20: why.append(f'only {dur - last["end"]:.0f} s recorded after the cut')
    return why

def main():
    t_start = time.time()
    while not os.path.exists(f'{OUT}/rec.json'):
        if os.path.exists(f'{OUT}/rec.done') or time.time() - t_start > 3 * 3600: return
        time.sleep(10)
    first = FIRST.get(PRAYER, 20) * 60
    n = 0; prev = None; iq_abs = None
    while not os.path.exists(f'{OUT}/rec.done'):
        try: meta = json.load(open(f'{OUT}/rec.json'))
        except Exception: time.sleep(5); continue
        if not meta.get('parts'): time.sleep(10); continue
        if time.time() - meta['parts'][0]['wall'] < first: time.sleep(10); continue
        n += 1; d = f'/tmp/early/try{n}'
        shutil.rmtree('/tmp/early', ignore_errors=True); os.makedirs(d)
        parts = []
        for p in meta['parts']:
            b = os.path.basename(p['file'])
            if not os.path.exists(f'{OUT}/{b}'): continue
            shutil.copyfile(f'{OUT}/{b}', f'{d}/{b}')
            parts.append({k: v for k, v in p.items() if k != 'open'})
        # (9 Dec, Fajr: a look at the whole recording took 6–9 min) once the iqama is known, the looks hear from a minute and a
        # half before it only — 2–3 min each
        trim = max(0.0, iq_abs - 90) if iq_abs is not None else 0.0
        if trim > 0:
            open(f'{d}/list.in', 'w').write(''.join(f"file '{p_['file'].split('/')[-1]}'\n" + (f"inpoint {p_['skip']:.3f}\n" if p_.get('skip') else '') for p_ in parts))
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{d}/list.in', '-ss', str(trim), '-c', 'copy', '-f', 'mpegts', f'{d}/cut.ts'], check=True)
            for p_ in parts: os.remove(f"{d}/{p_['file'].split('/')[-1]}")
            os.replace(f'{d}/cut.ts', f'{d}/part00.ts')
            parts = [{'file': f'{OUT}/part00.ts', 'wall': parts[0]['wall'] + trim, 'src': parts[0].get('src', '')}]
        json.dump({**meta, 'parts': parts}, open(f'{d}/rec.json', 'w'))
        log(f'look {n}: {(time.time() - meta["parts"][0]["wall"]) / 60:.1f} min recorded')
        t0 = time.time()
        r = subprocess.run(['nice', '-n', '5', sys.executable, f'{HERE}/rec.py', 'analyze', '--mosque', MOSQUE, '--prayer', PRAYER],
                           env={**os.environ, 'OUT': d, 'BZ_NO_PASS2': '1'}, capture_output=True, text=True, timeout=1800)
        if r.returncode != 0: log('analysis failed:', (r.stderr or '')[-300:]); prev = None; time.sleep(30); continue
        try: why = accept(d)
        except Exception as e: why = [f'check failed: {str(e)[:150]}']
        rep = json.load(open(f'{d}/report.json'))
        if rep.get('iqama_at_s') is not None and iq_abs is None: iq_abs = rep['iqama_at_s'] + trim
        cut = [(x['start'] + trim, x['end'] + trim, x.get('surah'), x.get('from'), x.get('to')) for x in rep.get('rakahs', [])]
        log(f'look {n} took {time.time() - t0:.0f} s{" (from " + str(int(trim)) + " s)" if trim else ""}:', 'the cut is whole' if not why else ' | '.join(why))
        if not why and not (prev and len(prev) == len(cut) and all(abs(a[0] - b[0]) <= 3 and abs(a[1] - b[1]) <= 3 and a[2:] == b[2:] for a, b in zip(prev, cut))):
            why = ['looked once more to be sure (the same cut twice in a row)']
        prev = cut
        if why: continue
        log('the same cut twice — the recording stops')
        if os.path.exists(f'{OUT}/rec.done'): log('the recording ended meanwhile — the usual analysis goes on'); return
        shutil.rmtree(f'{OUT}/early', ignore_errors=True)
        shutil.copytree(d, f'{OUT}/early', ignore=shutil.ignore_patterns('part*.ts'))
        open(f'{OUT}/stop', 'w').write(str(time.time()))
        return

if __name__ == '__main__':
    try: main()
    except Exception as e: log('stopped:', str(e)[:200])
