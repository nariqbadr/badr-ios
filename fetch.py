# Free-licence sky photos from Wikimedia Commons (public domain / CC0 only: no attribution needed), 1600px thumbnails
import json, urllib.request, urllib.parse, os, re
SKIP = {'night_clear', 'night_clouds'}
Q = {
 'night_clear': ['night sky stars crescent moon', 'starry night sky milky way desert', 'crescent moon starry sky'],
 'night_clouds': ['moon behind clouds night sky', 'moonlit clouds night', 'night sky clouds moon'],
 'dawn': ['dawn sky blue hour', 'twilight sky before sunrise', 'fajr dawn horizon'],
 'sunrise': ['sunrise sky clouds', 'sunrise golden sky'],
 'day_clear': ['clear blue sky', 'blue sky white clouds'],
 'day_cloudy': ['cloudy sky cumulus', 'overcast clouds sky'],
 'sunset': ['sunset sky clouds orange', 'sunset sky dramatic clouds', 'desert sunset sky'],
 'dusk': ['dusk sky after sunset', 'evening twilight sky purple'],
 'rain': ['rain clouds dark sky', 'storm clouds sky', 'rainy sky'],
}
OK = re.compile(r'^(CC0|Public domain|PD|No restrictions)', re.I)
UA = {'User-Agent': 'BadrTilawatSkyFetch/1.0 (github actions; contact via repo)'}
import time
def rq(u):
    for k in range(6):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(20 * (k + 1)); continue
            raise
    raise Exception('429 forever')
def get(u): time.sleep(3); return json.loads(rq(u))
os.makedirs('out', exist_ok=True); meta = []
for cat, qs in Q.items():
    if cat in SKIP: continue
    n = 0; seen = set()
    for q in qs:
        u = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'generator': 'search', 'gsrsearch': 'filetype:bitmap ' + q, 'gsrnamespace': 6, 'gsrlimit': 40, 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 1600})
        try: pages = get(u).get('query', {}).get('pages', {})
        except Exception as e: print('ERR', q, e); continue
        for p in sorted(pages.values(), key=lambda p: p.get('index', 0)):
            ii = (p.get('imageinfo') or [{}])[0]; md = ii.get('extmetadata', {})
            lic = md.get('LicenseShortName', {}).get('value', '')
            if not OK.match(lic) or p['title'] in seen: continue
            if ii.get('width', 0) < 1800 or ii.get('width', 0) < ii.get('height', 1): continue
            seen.add(p['title']); n += 1
            fn = f'out/{cat}_{n:02d}.jpg'
            try:
                urllib.request.urlretrieve(ii['thumburl'], fn) if False else (time.sleep(2.5), open(fn, 'wb').write(rq(ii['thumburl'])))
                meta.append({'file': fn, 'title': p['title'], 'license': lic, 'page': ii.get('descriptionurl'), 'artist': re.sub('<[^>]+>', '', md.get('Artist', {}).get('value', ''))[:120]})
            except Exception as e: print('ERR dl', e)
            if n >= 8: break
        if n >= 8: break
    print(cat, n)
json.dump(meta, open('out/meta.json', 'w'), ensure_ascii=False, indent=1)
