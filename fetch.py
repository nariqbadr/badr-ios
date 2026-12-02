# Free Unsplash photos (Unsplash License: free for commercial use, no attribution required; Unsplash+ excluded)
import json, urllib.request, urllib.parse, os, time
Q = {
 'night_clear': ['starry night sky', 'crescent moon night sky stars', 'milky way night sky'],
 'night_clouds': ['crescent moon clouds night', 'moon clouds night sky'],
 'dawn': ['dawn sky blue hour', 'twilight sky before sunrise'],
 'sunrise': ['sunrise sky clouds'],
 'day_clear': ['clear blue sky', 'blue sky few clouds'],
 'day_cloudy': ['cloudy sky', 'cumulus clouds blue sky'],
 'sunset': ['sunset sky clouds', 'orange sunset sky'],
 'dusk': ['dusk sky purple', 'twilight sky after sunset'],
 'rain': ['rain clouds sky', 'overcast stormy sky'],
}
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept': 'application/json'}
def rq(u, js=True):
    for k in range(5):
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
            return json.loads(r) if js else r
        except Exception as e:
            print('retry', u[:80], e); time.sleep(5 * (k + 1))
    return None
os.makedirs('out', exist_ok=True); meta = []
for cat, qs in Q.items():
    n = 0; seen = set()
    for q in qs:
        d = rq('https://unsplash.com/napi/search/photos?' + urllib.parse.urlencode({'query': q, 'per_page': 30, 'orientation': 'landscape'}))
        if not d: continue
        for p in d.get('results', []):
            if p.get('premium') or p.get('plus') or p['id'] in seen: continue
            seen.add(p['id']); n += 1
            raw = p['urls']['raw']; u = raw + ('&' if '?' in raw else '?') + 'w=1600&q=80&fm=jpg&fit=max'
            b = rq(u, js=False)
            if not b: continue
            fn = f'out/{cat}_{n:02d}.jpg'; open(fn, 'wb').write(b)
            meta.append({'file': fn, 'id': p['id'], 'alt': p.get('alt_description'), 'by': p['user']['name'], 'page': p['links']['html'], 'w': p['width'], 'h': p['height']})
            time.sleep(0.4)
            if n >= 12: break
        if n >= 12: break
    print(cat, n)
json.dump(meta, open('out/meta.json', 'w'), ensure_ascii=False, indent=1)
