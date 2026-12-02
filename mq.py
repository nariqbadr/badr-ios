# which reciters have official ayah timings on mp3quran, and do they fit the surah files (al-A'la, al-Mulk)?
import json, urllib.request, subprocess
def get(u): return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60))
reads = get('https://www.mp3quran.net/api/v3/ayat_timing/reads')
print('reads with timing:', len(reads))
for r in reads: print(r['id'], '|', r['name'], '|', r.get('rewaya'), '|', r['folder_url'], '|', r['soar_count'])
want = ['ياسر', 'المعيقلي', 'العفاسي', 'الحصري', 'المنشاوي', 'عبدالباسط', 'عبد الباسط', 'السديس', 'الشريم', 'القطامي', 'جابر', 'أيوب', 'بدر']
for r in reads:
    if not any(w in r['name'] for w in want): continue
    for s in (87, 67):
        try:
            t = get(f'https://www.mp3quran.net/api/v3/ayat_timing?surah={s}&read={r["id"]}')
            u = r['folder_url'] + f'{s:03d}.mp3'
            d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', u], capture_output=True, text=True, timeout=120).stdout.strip()
            ays = [x for x in t if int(x['ayah']) >= 1]
            print(f'  {r["name"]} s{s}: ayat {len(ays)} last_end {ays[-1]["end_time"] if ays else None} file {d}s  a1 {ays[0]["start_time"] if ays else None}')
        except Exception as e: print('  ', r['name'], s, 'ERR', e)
