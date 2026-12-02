# Realistic sky backgrounds for the prayer card (OpenAI images). The key comes from the repo secret; never printed.
import os, json, base64, urllib.request, sys, time
KEY = os.environ.get('OPENAI_API_KEY', '')
if not KEY: print('NO KEY'); sys.exit(1)
BASE = ("Ultra-realistic wide-angle photograph of the skyline of Masjid al-Haram in Makkah seen from a distance: the minarets of the Grand Mosque "
        "with their lit galleries and crescent finials, and the Makkah Royal Clock Tower (Abraj Al-Bait) exactly in the centre with its clock face. "
        "The buildings occupy only the bottom third of the frame; the upper two thirds are open sky with nothing in it. "
        "Shot on a full-frame camera, natural colours, true-to-life lighting matching the sky, fine detail, no people, no text, no watermark, no frame, "
        "nothing on the right or left that is taller than the minarets. ")
NOMOON = "There is no moon in the sky. "
P = {
 'scene_rain_day':   NOMOON + "Rainy afternoon: heavy dark grey rain clouds covering the sky, visible streaks of falling rain across the whole frame, wet air and mist softening the buildings, cold diffuse light; the minarets' lights on, the clock face glowing, wet reflective surfaces.",
 'scene_rain_night': NOMOON + "Rainy night: thick low clouds lit orange-grey by the city lights, visible streaks of rain falling in front of the lights, mist around the tower; the minarets and the clock tower lit in warm white and green, glowing halos in the rain.",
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
