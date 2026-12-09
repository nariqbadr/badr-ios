#!/usr/bin/env python3
"""(9 Dec, test only) the looks of rec/early.py replayed on a kept video at the lengths given, each one's cut printed —
to see why two looks in a row did not give the same cut.  early_replay.py <video> <offset_s> <full report> <min,min,...>"""
import json, os, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import early
src, off, full, mins = sys.argv[1], float(sys.argv[2]), json.load(open(sys.argv[3])), [float(x) for x in sys.argv[4].split(',')]
mosque, prayer = os.environ['MOSQUE'], os.environ['PRAYER']
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-c', 'copy', '-f', 'mpegts', '/tmp/full.ts'], check=True)
print('full:', [(round(r['start'], 1), round(r['end'], 1), r.get('end_by'), r.get('surah'), r.get('from'), r.get('to')) for r in full['rakahs']], flush=True)
for m in mins:
    T = m * 60 - off
    d = f'/tmp/er/{int(T)}'; shutil.rmtree('/tmp/er', ignore_errors=True); os.makedirs(d)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/full.ts', '-t', str(T), '-c', 'copy', '-f', 'mpegts', f'{d}/part00.ts'], check=True)
    json.dump({'mosque': mosque, 'prayer': prayer, 'adhan': full['adhan'], 'parts': [{'file': f'{d}/part00.ts', 'wall': time.time() - T, 'src': 'test'}]}, open(f'{d}/rec.json', 'w'))
    t0 = time.time()
    r = subprocess.run([sys.executable, f'{HERE}/rec.py', 'analyze', '--mosque', mosque, '--prayer', prayer], env={**os.environ, 'OUT': d}, capture_output=True, text=True)
    why = ['analysis failed'] if r.returncode else early.accept(d)
    rep = json.load(open(f'{d}/report.json')) if os.path.exists(f'{d}/report.json') else {}
    print(f'{m:5.1f} min ({time.time() - t0:.0f} s):', 'WHOLE' if not why else ' | '.join(why),
          [(round(x['start'] + off, 1), round(x['end'] + off, 1), x.get('start_by'), x.get('end_by'), x.get('surah'), x.get('from'), x.get('to')) for x in rep.get('rakahs', [])], flush=True)
