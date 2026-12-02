# Realistic sky backgrounds for the prayer card (OpenAI images). The key comes from the repo secret; never printed.
import os, json, base64, urllib.request, sys, time
KEY = os.environ.get('OPENAI_API_KEY', '')
if not KEY: print('NO KEY'); sys.exit(1)
BASE = ("Ultra-realistic wide landscape photograph of the sky only, shot on a full-frame camera, natural colours, fine detail, "
        "no buildings, no people, no text, no watermark, no frame. The bottom fifth is a very dark, almost black, flat distant horizon. "
        "Keep the upper-right and centre calm enough for white text over it. ")
NOMOON = "There is no moon and no sun in the frame. "
P = {
 'rain_night': NOMOON + "Rainy night: low heavy clouds faintly lit grey-orange by distant city light, visible streaks of falling rain, dark and moody.",
 'dust':       NOMOON + "Dusty hazy day in the Arabian desert: the sky veiled by fine sand haze, pale beige-orange, the sun's light diffused, low visibility at the horizon.",
 'fog':        NOMOON + "Foggy early morning: soft pale grey-blue mist veiling the sky, very low contrast, calm.",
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
