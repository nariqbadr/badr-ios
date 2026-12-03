# «صلوات الحرمين» cover: photographs of the two Holy Mosques (OpenAI images). Places only: no people's faces (the imams'
# real photographs are laid over it afterwards). The key comes from the repo secret; never printed.
import os, json, base64, urllib.request, sys
KEY = os.environ.get('OPENAI_API_KEY', '')
if not KEY: print('NO KEY'); sys.exit(1)
BASE = ("Ultra-realistic professional architectural photograph, wide 3:2 frame, shot on a full-frame camera at blue hour, warm lights, "
        "natural colours, fine detail, no text, no watermark, no logos, no frame, no close-up people, no faces. ")
P = {
 'both': "A seamless panoramic composition of the two Holy Mosques of Islam side by side: on the RIGHT half, Masjid al-Haram in Makkah with the black Kaaba draped in its kiswa with the golden band, the white marble courtyard (mataf) with tiny distant worshippers in white circling it, the illuminated arcades and minarets behind; on the LEFT half, Al-Masjid an-Nabawi in Madinah with the famous Green Dome and its tall white-and-cream minarets and the large white courtyard umbrellas, lit by warm lamps. The two scenes blend softly in the centre under one deep blue evening sky. The bottom third is darker and calm, for a title to be laid over it.",
 'both2': "Elegant split panorama of the two Holy Mosques at dusk: the right side shows the Kaaba in Masjid al-Haram seen from a high gallery, glowing white marble, golden lights, distant crowds as soft texture only; the left side shows the Green Dome and minarets of Al-Masjid an-Nabawi in Madinah under a soft twilight sky with a few stars. Cinematic, serene, symmetric, rich emerald and gold tones; the bottom third fades to a dark green-black gradient for text.",
}
os.makedirs('out', exist_ok=True)
# the image models this key can use (gpt-image-1 is gone): the newest gpt-image first, else dall-e-3
ms = [m['id'] for m in json.load(urllib.request.urlopen(urllib.request.Request('https://api.openai.com/v1/models', headers={'Authorization': 'Bearer ' + KEY}), timeout=60))['data']]
img = sorted([m for m in ms if 'image' in m and 'gpt' in m], reverse=True) + [m for m in ms if m.startswith('dall-e-3')]
print('image models:', img)
MODEL = img[0] if img else 'dall-e-3'
for k, p in P.items():
    body = json.dumps({'model': MODEL, 'prompt': BASE + p, 'size': '1536x1024' if 'gpt' in MODEL else '1792x1024', 'quality': 'high' if 'gpt' in MODEL else 'hd', 'n': 1, **({} if 'gpt' in MODEL else {'response_format': 'b64_json'})}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/images/generations', data=body, headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=300))
        open(f'out/{k}.png', 'wb').write(base64.b64decode(r['data'][0]['b64_json'])); print('ok', k, MODEL)
    except urllib.error.HTTPError as e:
        print('ERR', k, e.code, e.read().decode()[:400])
    except Exception as e:
        print('ERR', k, str(e)[:300])
