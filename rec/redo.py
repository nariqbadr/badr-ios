"""Cut a prayer again from the kept 720p video (an artifact of its run: from 30 s before the iqama) with its report.json (branch
rec-log), so it can be published when the first try was held back. The same cuts and chapters as rec.py's step 5.
   OUT/report.json, OUT/prayer-720-from-iqama.mp4 → OUT/prayer.mp4"""
import json, os, subprocess
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
off = max(0.0, (rep.get('iqama_at_s') or 0) - 30)
src = f'{OUT}/prayer-720-from-iqama.mp4'
rk = rep.get('rakahs') or []
# the ruku' takbir said in full — the imam's and the muballigh's after it (3 Dec): each end goes on over that sound, to
# the silence of the ruku' (7 Dec: a 6 s cap cut the muballigh's long takbir in the middle; up to 10 s now — the ruku'
# itself is silent for more than 2 s, so «سمع الله لمن حمده» after it is never reached)
try:
    import sys, numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from cut import echo_end
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    n = len(pcm) // 160; env = np.sqrt((pcm[:n * 160].reshape(n, 160) ** 2).mean(axis=1) + 1e-12)
    # the kept video starts at the iqama — little silence in it, so the floor is taken from its quietest tenth (3 Dec: the
    # whole-recording rule put Makkah's threshold above its takbirs)
    voiced = env > max(np.percentile(env, 10) * 5, 0.006)
    print('voiced threshold', round(float(max(np.percentile(env, 10) * 5, 0.006)), 4))
    # the words of the recording (branch rec-log), to find «سمع الله لمن حمده» after each rak'ah
    import re
    from cut import takbir_end_before, sami_after
    AR_DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]')
    def norm(x):
        x = AR_DIAC.sub('', x)
        for p_, q_ in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي'), ('ء', '')): x = x.replace(p_, q_)
        return re.sub(r'[^ء-ي ]', ' ', x).split()
    SAMI_W = re.compile(r'^(سمع|سميع|سمعا|لمن|ربلك|ولك|لك)$|حم[يى]?د[هة]$')  # 7 Dec: not «الحمد» (a Fatiha's first word glued to the silence before it was taken for the rising from ruku')
    words = json.load(open(f'{OUT}/words.json')) if os.path.exists(f'{OUT}/words.json') else []
    # the recording's clock → the kept video's (voiced is on the video's clock)
    vw = [{'s': w['s'] - off, 'e': w['e'] - off, 'w': w['w']} for w in words]
    for k, r in enumerate(rk):
        # 7 Dec: extended once only (each redo went on from the last end: 6 Dec Maghrib in Madinah reached «سمع»)
        if r.get('extended'): continue
        b = r['end'] - off; nx = (rk[k + 1]['start'] - off) if k + 1 < len(rk) else b + 60
        sm = sami_after(vw, b - 25, min(nx, b + 40), norm, SAMI_W) if vw else None
        te = takbir_end_before(voiced, sm) if sm is not None else None
        if te is not None and b - 20 < te < nx: e2 = te; how = 'to the silence before «سمع الله لمن حمده»'
        else: e2 = max(b, echo_end(voiced, max(0, b - 1.0), min(b + 10.0, nx))); how = "over the muballigh's takbir"
        if abs(e2 - b) > 0.2: print(f"rak'ah {r['rakah']}: {b + off:.2f} → {e2 + off:.2f} ({how})"); r['end'] = round(e2 + off, 2)
        r['extended'] = True
except Exception as e: print('the takbir not extended:', str(e)[:150])
SUR = json.loads(subprocess.run(['curl', '-fsSL', 'https://api.alquran.cloud/v1/meta'], capture_output=True, check=True).stdout)['data']['surahs']['references']
ordn = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة']
meta = ';FFMETADATA1\n'; t0 = 0.0
with open(f'{OUT}/join.txt', 'w') as f:
    for r in rk:
        a, b = max(0.0, r['start'] - off), r['end'] - off
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{a:.2f}', '-to', f'{b:.2f}', '-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
                        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{OUT}/rakah{r["rakah"]}.mp4'], check=True)
        f.write(f"file 'rakah{r['rakah']}.mp4'\n")
        # a check by ear-level: the cut's first and last 8 s (every 0.5 s)
        try:
            for lab, ss_ in (('head', 0.0), ('tail', max(0.0, b - a - 8))):
                rw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', f'{ss_:.2f}', '-t', '8', '-i', f'{OUT}/rakah{r["rakah"]}.mp4', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
                x = np.frombuffer(rw, np.int16).astype(np.float32) / 32768
                print(f"rak'ah {r['rakah']} {lab}:", ' '.join(f"{float(np.sqrt((x[i:i + 8000] ** 2).mean())):.3f}" for i in range(0, len(x) - 7999, 8000)))
        except Exception: pass
        ln = b - a; name = SUR[r['surah'] - 1]['name'] if r.get('surah') else ''
        meta += f"[CHAPTER]\nTIMEBASE=1/1000\nSTART={int(t0 * 1000)}\nEND={int((t0 + ln) * 1000)}\ntitle=الركعة {ordn[min(3, r['rakah'] - 1)]}{(': ' + name) if name else ''}\n"
        r['at_in_video'] = round(t0, 2); t0 += ln
open(f'{OUT}/chapters.txt', 'w').write(meta)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/join.txt', '-i', f'{OUT}/chapters.txt',
                '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy', '-movflags', '+faststart', f'{OUT}/prayer.mp4'], check=True)
rep['video'] = {'file': 'prayer.mp4', 'len': round(t0, 1), 'from': '720p kept video'}
json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
print('cut again:', json.dumps(rep['video'], ensure_ascii=False), [(r['rakah'], r.get('surah'), r.get('at_in_video')) for r in rk])
