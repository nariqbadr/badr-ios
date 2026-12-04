"""A look at a stretch of a kept prayer video (haram-redo with «probe»): the sound's level every 0.25 s and Whisper's words,
on the recording's own clock — to see where a takbir really is. OUT/probe.json"""
import json, os, subprocess, sys
import numpy as np
OUT = os.environ.get('OUT', 'out')
rep = json.load(open(f'{OUT}/report.json'))
off = max(0.0, (rep.get('iqama_at_s') or 0) - 30)
src = f'{OUT}/prayer-720-from-iqama.mp4'
res = []
for span in os.environ['PROBE'].split(','):
    a, b = (float(x) for x in span.split('-'))
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', f'{a - off:.2f}', '-to', f'{b - off:.2f}', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    pcm = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    n = len(pcm) // 4000
    lvl = [round(float(np.sqrt((pcm[i * 4000:(i + 1) * 4000] ** 2).mean())), 4) for i in range(n)]
    from faster_whisper import WhisperModel
    m = WhisperModel('small', device='cpu', compute_type='int8')
    segs, _ = m.transcribe(pcm, language='ar', word_timestamps=True, vad_filter=False, beam_size=3)
    words = [{'s': round(a + w.start, 2), 'e': round(a + w.end, 2), 'w': w.word.strip()} for s in segs for w in (s.words or [])]
    res.append({'from': a, 'to': b, 'level_every_0.25s': lvl, 'words': words})
json.dump(res, open(f'{OUT}/probe.json', 'w'), ensure_ascii=False, indent=0)
print(json.dumps(res, ensure_ascii=False)[:3000])
