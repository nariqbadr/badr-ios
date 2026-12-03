"""Cut a prayer again from the kept 720p video (an artifact of its run: from 30 s before the iqama) with its report.json (branch
rec-log), so it can be published when the first try was held back. The same cuts and chapters as rec.py's step 5.
   OUT/report.json, OUT/prayer-720-from-iqama.mp4 → OUT/prayer.mp4"""
import json, os, subprocess
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
off = max(0.0, (rep.get('iqama_at_s') or 0) - 30)
src = f'{OUT}/prayer-720-from-iqama.mp4'
rk = rep.get('rakahs') or []
SUR = json.loads(subprocess.run(['curl', '-fsSL', 'https://api.alquran.cloud/v1/meta'], capture_output=True, check=True).stdout)['data']['surahs']['references']
ordn = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة']
meta = ';FFMETADATA1\n'; t0 = 0.0
with open(f'{OUT}/join.txt', 'w') as f:
    for r in rk:
        a, b = max(0.0, r['start'] - off), r['end'] - off
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{a:.2f}', '-to', f'{b:.2f}', '-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
                        '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f'{OUT}/rakah{r["rakah"]}.mp4'], check=True)
        f.write(f"file 'rakah{r['rakah']}.mp4'\n")
        ln = b - a; name = SUR[r['surah'] - 1]['name'] if r.get('surah') else ''
        meta += f"[CHAPTER]\nTIMEBASE=1/1000\nSTART={int(t0 * 1000)}\nEND={int((t0 + ln) * 1000)}\ntitle=الركعة {ordn[min(3, r['rakah'] - 1)]}{(': ' + name) if name else ''}\n"
        r['at_in_video'] = round(t0, 2); t0 += ln
open(f'{OUT}/chapters.txt', 'w').write(meta)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/join.txt', '-i', f'{OUT}/chapters.txt',
                '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy', '-movflags', '+faststart', f'{OUT}/prayer.mp4'], check=True)
rep['video'] = {'file': 'prayer.mp4', 'len': round(t0, 1), 'from': '720p kept video'}
json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
print('cut again:', json.dumps(rep['video'], ensure_ascii=False), [(r['rakah'], r.get('surah'), r.get('at_in_video')) for r in rk])
