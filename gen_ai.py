# Realistic sky backgrounds for the prayer card (OpenAI images). The key comes from the repo secret; never printed.
import os, json, base64, urllib.request, sys, time
KEY = os.environ.get('OPENAI_API_KEY', '')
if not KEY: print('NO KEY'); sys.exit(1)
BASE = ("Ultra-realistic wide landscape photograph of the sky only, shot on a full-frame camera, natural colours, fine detail, "
        "no buildings, no people, no text, no watermark, no frame. The bottom fifth is a very dark, almost black, flat distant horizon "
        "(a city silhouette will be laid over it). Keep the upper-right and centre calm enough for white text over it. ")
NOMOON = "There is no moon and no sun in the frame. "
P = {
 'night_clear':  NOMOON + "Clear night sky over the Arabian desert, thousands of stars, the faint Milky Way crossing diagonally, deep navy fading to black, a very faint glow at the horizon.",
 'night_clouds': NOMOON + "Night sky with soft scattered clouds faintly lit by moonlight from outside the frame, stars visible between the clouds, deep blue-black, calm.",
 'night_overcast': NOMOON + "Night sky almost fully covered by thick dark clouds, a few stars in small gaps, very dark blue-grey, moody.",
 'dawn':         NOMOON + "Pre-dawn blue hour before Fajr: deep indigo sky above turning to a thin band of pale blue and faint rose at the horizon, the last few stars still visible high up.",
 'sunrise':      "Sunrise: the sun just touching the horizon at the right, warm gold and peach light, soft clouds lit from below, blue sky above.",
 'day_clear':    NOMOON + "Bright clear midday sky, deep blue at the top fading to pale blue near the horizon, a few thin wispy cirrus clouds.",
 'day_cloudy':   NOMOON + "Daytime sky with large white and grey cumulus clouds, patches of blue sky between them, soft daylight.",
 'afternoon':    "Late afternoon (Asr) sky: warm golden light, the sun low in the upper right with a soft glow, light scattered clouds, blue turning golden towards the horizon.",
 'sunset':       "Sunset (Maghrib): the sun setting on the horizon at the right, sky glowing orange, crimson and violet, dramatic clouds lit from below in orange and pink.",
 'dusk':         NOMOON + "Dusk after sunset (Isha twilight): deep violet and indigo sky, a fading orange-red band on the horizon, first bright stars appearing.",
 'rain':         NOMOON + "Rainy overcast sky: heavy dark grey rain clouds, visible streaks of falling rain, diffuse cold light, wet atmosphere.",
 'moon_full':    "A sharp, highly detailed astronomical photograph of the full moon, centred, perfectly round, on pure black background, nothing else. Not wide landscape; ignore the horizon instruction.",
}
os.makedirs('out', exist_ok=True)
# which image models this key has
try:
    ms = [m['id'] for m in json.load(urllib.request.urlopen(urllib.request.Request('https://api.openai.com/v1/models', headers={'Authorization': 'Bearer ' + KEY}), timeout=60))['data']]
    img = sorted(m for m in ms if 'image' in m or 'dall' in m); print('image models:', img)
except Exception as e: img = []; print('models ERR', str(e)[:200])
pref = [m for m in ['gpt-image-2', 'gpt-image-1.5', 'gpt-image-1', 'gpt-image-1-mini', 'dall-e-3'] if m in img] or [m for m in img if m.startswith('gpt-image')] or ['dall-e-3']
MODEL = pref[0]; print('using', MODEL)
only = os.environ.get('ONLY', '')
for k, p in P.items():
    if only and k not in only.split(','): continue
    body = json.dumps({**({'model': MODEL, 'prompt': BASE + p, 'size': '1792x1024', 'quality': 'hd', 'response_format': 'b64_json'} if MODEL == 'dall-e-3' else {'model': MODEL, 'prompt': BASE + p, 'size': '1536x1024', 'quality': 'high', 'n': 1})}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/images/generations', data=body, headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=300))
        open(f'out/{k}.png', 'wb').write(base64.b64decode(r['data'][0]['b64_json'])); print('ok', k)
    except urllib.error.HTTPError as e:
        print('ERR', k, e.code, e.read().decode()[:400])
    except Exception as e:
        print('ERR', k, str(e)[:300])
