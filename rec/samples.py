"""27 Dec: short clips to judge the cut by eye and ear — each rak'ah's first 8 s and last 10 s, the old way (its rough edges,
each rak'ah cut from the .ts and glued) and the new (cut2's edges, one pass). OUT/report.json (rec.py since 27 Dec: start0
/end0 kept), OUT/all.ts, OUT/prayer.mp4 → OUT/before.mp4, OUT/after.mp4"""
import json, os, subprocess
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
rk = rep['rakahs']
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *a], check=True)
ENC = ['-vf', 'scale=-2:480', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-c:a', 'aac', '-b:a', '128k']
# the old way: each rak'ah from the .ts at its rough edges, glued (as rec.py did before 27 Dec)
open(f'{OUT}/sb.txt', 'w').write(''.join(f"file 'sb{k}.mp4'\n" for k in range(len(rk))))
for k, r in enumerate(rk):
    ff('-ss', f"{max(0, r.get('start_by_words', r.get('start0', r['start']))):.2f}", '-to', f"{r.get('end0', r['end']):.2f}", '-i', f'{OUT}/all.ts', *ENC, f'{OUT}/sb{k}.mp4')
ff('-f', 'concat', '-safe', '0', '-i', f'{OUT}/sb.txt', '-c', 'copy', f'{OUT}/before_full.mp4')
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cut2
def clips(src, lens, out):
    """each rak'ah's first 8 s and last 10 s of src (its rak'ahs one after another, of these lengths), in one pass"""
    t0 = 0.0; parts = []
    for ln in lens:
        parts += [{'start': t0, 'end': t0 + min(8, ln)}, {'start': t0 + max(0, ln - 10), 'end': t0 + ln}]
        t0 += ln
    cut2.render(src, parts, out, vf='scale=-2:480', crf='26', abr='128k')
probe = lambda p: float(json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', p], capture_output=True, text=True).stdout)['format']['duration'])
clips(f'{OUT}/before_full.mp4', [probe(f'{OUT}/sb{k}.mp4') for k in range(len(rk))], f'{OUT}/before.mp4')
clips(f'{OUT}/prayer.mp4', [r['end'] - r['start'] for r in rk], f'{OUT}/after.mp4')
print('samples:', os.path.getsize(f'{OUT}/before.mp4'), os.path.getsize(f'{OUT}/after.mp4'))
