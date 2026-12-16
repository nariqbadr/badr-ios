#!/usr/bin/env python3
"""9 Dec: rec/early.py checked on recordings kept already (the 720p video from 30 s before the iqama, an artifact). The
recording is cut short at growing lengths, as early.py would see it while recording: the first length it takes must come
after the imam's ruku' (never earlier), and its cut must be the cut of the whole recording (rec-log's report).

  early_test.py <video.mp4> <offset_s> <full report.json>"""
import json, os, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import early

src, off, full = sys.argv[1], float(sys.argv[2]), json.load(open(sys.argv[3]))
mosque, prayer = os.environ['MOSQUE'], os.environ['PRAYER']
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-c', 'copy', '-f', 'mpegts', '/tmp/full.ts'], check=True)
end_full = full['rakahs'][-1]['end'] - off           # the loud part's end, in this video's time
total = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', '/tmp/full.ts'], capture_output=True, text=True).stdout)
print(f'video {total:.0f} s; the whole recording\'s last cut ends at {end_full:.0f} s', flush=True)
T = max(120.0, end_full - 140); took = None; fails = []; prev = None
while T <= min(total + 1, end_full + 720):   # 16 Dec: up to 12 min after the loud part's end (never taken by then: as before)
    d = f'/tmp/et/{int(T)}'; shutil.rmtree('/tmp/et', ignore_errors=True); os.makedirs(d)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/full.ts', '-t', str(T), '-c', 'copy', '-f', 'mpegts', f'{d}/part00.ts'], check=True)
    json.dump({'mosque': mosque, 'prayer': prayer, 'adhan': full['adhan'], 'parts': [{'file': f'{d}/part00.ts', 'wall': time.time() - T, 'src': 'test'}]}, open(f'{d}/rec.json', 'w'))
    t0 = time.time()
    r = subprocess.run([sys.executable, f'{HERE}/rec.py', 'analyze', '--mosque', mosque, '--prayer', prayer], env={**os.environ, 'OUT': d}, capture_output=True, text=True)
    why = ['analysis failed'] if r.returncode else early.accept(d)
    rep = json.load(open(f'{d}/report.json')) if os.path.exists(f'{d}/report.json') else {}
    cut = [(x['start'], x['end'], x.get('surah'), x.get('from'), x.get('to')) for x in rep.get('rakahs', [])]
    if not why and not (prev and len(prev) == len(cut) and all(abs(a[0] - b[0]) <= 3 and abs(a[1] - b[1]) <= 3 and a[2:] == b[2:] for a, b in zip(prev, cut))): why = ['whole once — looked again']
    prev = cut
    print(f'{T:6.0f} s ({T - end_full:+5.0f} after the end) {time.time() - t0:4.0f} s:', 'TAKEN' if not why else ' | '.join(why),
          [(round(x['start'] + off, 1), round(x['end'] + off, 1), x.get('surah'), x.get('from'), x.get('to')) for x in rep.get('rakahs', [])], flush=True)
    if not why:
        took = T
        if T < end_full + 1: fails.append('taken before the loud part ended')
        for a, b in zip(rep['rakahs'], full['rakahs']):
            if abs(a['end'] + off - b['end']) > 8 or abs(a['start'] + off - b['start']) > 25: fails.append(f"rak'ah {b['rakah']} cut differently: {a['start'] + off:.1f}–{a['end'] + off:.1f} vs {b['start']:.1f}–{b['end']:.1f}")
            if a.get('surah') != b.get('surah'): fails.append(f"rak'ah {b['rakah']} ayat differ: {a.get('surah')}:{a.get('from')}-{a.get('to')} vs {b.get('surah')}:{b.get('from')}-{b.get('to')}")
        break
    T += 60
print('RESULT', 'taken at %.0f s, %.0f s after the end' % (took, took - end_full) if took else 'never taken (the recording would run its full time, as before)', '| PROBLEMS: ' + '; '.join(fails) if fails else '| ok')
sys.exit(1 if fails else 0)
