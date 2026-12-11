import json, subprocess, sys, urllib.request, numpy as np, time
TID = 'track-mxiv0lxgg6gr'
def data():
    return json.load(urllib.request.urlopen(f'https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=data&nocache={time.time()}', timeout=60))
d = data(); d = d.get('data', d)
t = next(x for x in d['recitations'] if x['id'] == TID)
url = t['audio'] if t['audio'].startswith('http') else 'https://bawazirquran.com/' + t['audio']
subprocess.run(['curl', '-fsSL', '-m', '180', '-o', 'track.audio', url], check=True)
def pcm(f, ss=0, dur=None):
    c = ['ffmpeg', '-v', 'error', '-ss', str(ss), '-i', f] + (['-t', str(dur)] if dur else []) + ['-ac', '1', '-ar', '8000', '-f', 'f32le', '-']
    return np.frombuffer(subprocess.check_output(c), np.float32)
a = pcm('track.audio'); b = pcm('hashr.mp3', 2, 10)
n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
c = np.fft.irfft(np.fft.rfft(a, n) * np.conj(np.fft.rfft(b, n)), n)[:len(a) - len(b)]
k = int(np.argmax(c)); off = k / 8000 - 2
sc = c[k] / (np.linalg.norm(b) * np.linalg.norm(a[k:k + len(b)]) + 1e-9)
print(f'{off:.3f} {sc:.3f}')
