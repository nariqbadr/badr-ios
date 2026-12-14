"""Who led the prayer, by his voice (5 Dec: «لو إمام احتياطي صلى يعرف صح»).
A voiceprint is the mean of ECAPA speaker embeddings (speechbrain, 192 numbers) over 6-second windows of the imam reciting.
  · references: voices/<imam_id>.json on branch rec-log — from his recitations on mp3quran.net (rec/voices_build.py) and from
    every prayer of ours where his voice was confirmed (<key>/voice.json, «sure»: true)
  · a new prayer: its voiceprint against every imam's; the schedule's imam unless another's voice is clearly closer
Nothing here may stop a prayer from being published: every failure falls back to the schedule."""
import json, os, glob, math

SR = 16000
_clf = None

def model():
    global _clf
    if _clf is None:
        from speechbrain.inference.speaker import EncoderClassifier
        _clf = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
    return _clf

def unit(v):
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]

def cos(a, b): return sum(x * y for x, y in zip(unit(a), unit(b)))

def embed(pcm, spans, win=6.0, most=30):
    """pcm: float32 mono 16 kHz (numpy); spans: [(start_s, end_s)] of recitation. The mean of the loud windows' embeddings."""
    import numpy as np, torch
    wins = []
    for s, e in spans:
        t = s + 1.0
        while t + win <= e - 0.5 and len(wins) < most * 3:
            x = pcm[int(t * SR):int((t + win) * SR)]
            if len(x) == int(win * SR) and float(np.sqrt((x ** 2).mean())) > 0.01: wins.append(x)
            t += win
    if not wins: return None
    if len(wins) > most:  # spread over the whole prayer
        step = len(wins) / most; wins = [wins[int(i * step)] for i in range(most)]
    with torch.no_grad():
        e = model().encode_batch(torch.tensor(np.stack(wins))).squeeze(1).numpy()
    e = e / (np.linalg.norm(e, axis=1, keepdims=True) + 1e-9)
    return unit(e.mean(axis=0).tolist())

def references(root):
    """{imam_id: [(voiceprint, domain)]}: domain «h» = recorded in the Two Mosques (our prayers, prayer recordings sent),
    «s» = a studio recitation (mp3quran); from root/voices/*.json and root/*/voice.json (sure ones)"""
    refs = {}
    for f in glob.glob(os.path.join(root, 'voices', '*.json')):
        try:
            j = json.load(open(f))
            for v in j.get('prints', []): refs.setdefault(j['id'], []).append((v['v'], v.get('d', 's')))
        except Exception: pass
    # 14 Dec: the live listener's pieces of a prayer whose imam was confirmed (key/live.json) — short, as the next ones are
    for f in glob.glob(os.path.join(root, '*', 'live.json')):
        try:
            j = json.load(open(f))
            for v in (j.get('prints') or [])[:6]:
                if j.get('imam') and v: refs.setdefault(j['imam'], []).append((v, 'h'))
        except Exception: pass
    for f in glob.glob(os.path.join(root, '*', 'voice.json')):
        try:
            j = json.load(open(f))
            if j.get('sure') and j.get('imam') and j.get('v'): refs.setdefault(j['imam'], []).append((j['v'], 'h'))
        except Exception: pass
    return refs

def centroid(vs):
    s = [0.0] * len(vs[0])
    for v in vs:
        for i, x in enumerate(unit(v)): s[i] += x
    return unit(s)

# Scores (5 Dec: «عاوز دقة يجيب الإمام بالظبط»): each print is moved by the mean of its own kind — the Two Mosques' recordings
# by theirs (the hall, the microphones, the prayer's recitation), the studio ones by theirs — so only the man is left; an
# imam's score is the mean of his 3 closest prints. On our 10 prayers (3–5 Dec, leave-one-out): the right imam scored
# 0.39–0.74 and first every time; with the right imam taken out, the closest other man reached 0.43 at most.
CONFIRM = float(os.environ.get('VOICE_CONFIRM', '0.33'))   # the schedule's imam, heard
OVERRIDE = float(os.environ.get('VOICE_OVERRIDE', '0.50'))  # another imam, named only above this…
MARGIN = float(os.environ.get('VOICE_MARGIN', '0.15'))      # …and this far ahead of everyone else
NOSCHED = float(os.environ.get('VOICE_NOSCHED', '0.36'))     # no one in the schedule: the closest voice, above this…
NOSCHED_MARGIN = float(os.environ.get('VOICE_NOSCHED_MARGIN', '0.10'))  # …and this far ahead

def _mean(vs): return [sum(c) / len(vs) for c in zip(*vs)]

def scores(v, refs):
    hs = [unit(p) for vs in refs.values() for p, d in vs if d == 'h'] + [unit(v)]
    ss = [unit(p) for vs in refs.values() for p, d in vs if d != 'h']
    if not ss and len(hs) < 2: return {}
    mh = _mean(hs); ms = _mean(ss) if ss else mh
    vc = [a - b for a, b in zip(unit(v), mh)]; out = {}
    for k, vs in refs.items():
        sims = sorted((cos(vc, [a - b for a, b in zip(unit(p), mh if d == 'h' else ms)]) for p, d in vs), reverse=True)
        if sims: out[k] = round(sum(sims[:3]) / len(sims[:3]), 3)
    return out

def decide(v, scheduled, refs, backup=''):
    """→ (imam_id, how, sims): how = voice (another imam's voice, clearly — or the timetable's backup, heard), schedule-voice
    (the schedule's imam, heard), schedule (no voiceprints to tell), unknown (not the schedule's imam's voice, nor clearly
    anyone's — kept, to be checked)"""
    sims = scores(v, refs)
    if not sims: return scheduled, 'schedule', sims
    best = max(sims, key=sims.get); bs = sims[best]
    second = max([s for k, s in sims.items() if k != best], default=-1.0)
    ss = sims.get(scheduled)
    if best == scheduled and bs >= CONFIRM: return scheduled, 'schedule-voice', sims
    if best != scheduled and bs >= OVERRIDE and bs - second >= MARGIN: return best, 'voice', sims
    if ss is not None and ss >= CONFIRM and bs - ss < MARGIN: return scheduled, 'schedule-voice', sims
    # 13 Dec (the owner: «ياخد بعين الاعتبار الاحتياطي كمان»): the timetable's backup leads in the imam's place — heard as
    # surely as the imam would be (Fajr in Madinah: Khalid al-Muhanna, the backup, 0.374 with only his studio prints, behind
    # a stranger's 0.51 by 0.136 — the timetable's barhaji was told, late). Otherwise the voices decide as before.
    sb = sims.get(backup) if backup and backup != scheduled else None
    if sb is not None and sb >= CONFIRM and bs - sb < MARGIN: return backup, 'voice', sims
    # 7 Dec: no imam in the schedule (Maghrib in Madinah, 6 Dec: Ali al-Hudhaifi, 0.398 and 0.12 ahead — no name was
    # written): the closest voice is taken when it is clearly the closest
    if not scheduled and bs >= NOSCHED and bs - second >= NOSCHED_MARGIN: return best, 'voice', sims
    if ss is None and bs < OVERRIDE: return scheduled, 'schedule', sims
    return scheduled, 'unknown', sims
