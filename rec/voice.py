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
    """{imam_id: [voiceprints]} from root/voices/*.json and root/*/voice.json (sure ones)."""
    refs = {}
    for f in glob.glob(os.path.join(root, 'voices', '*.json')):
        try:
            j = json.load(open(f))
            for v in j.get('prints', []): refs.setdefault(j['id'], []).append(v['v'])
        except Exception: pass
    for f in glob.glob(os.path.join(root, '*', 'voice.json')):
        try:
            j = json.load(open(f))
            if j.get('sure') and j.get('imam') and j.get('v'): refs.setdefault(j['imam'], []).append(j['v'])
        except Exception: pass
    return refs

def centroid(vs):
    s = [0.0] * len(vs[0])
    for v in vs:
        for i, x in enumerate(unit(v)): s[i] += x
    return unit(s)

# cosine of ECAPA voiceprints: one man reciting ≈ 0.55–0.85, two men ≈ 0.0–0.35 (recitation is more alike than speech: kept strict)
SAME, MARGIN = 0.50, 0.10

def decide(v, scheduled, refs):
    """→ (imam_id, how, sims): how = voice (another imam's voice), schedule-voice (the schedule's imam, heard), schedule (no
    voiceprints to tell), unknown (a voice none of the known imams has — the schedule's name kept, to be checked)"""
    sims = {k: round(cos(v, centroid(vs)), 3) for k, vs in refs.items() if vs}
    if not sims: return scheduled, 'schedule', sims
    best = max(sims, key=sims.get); bs = sims[best]
    second = max([s for k, s in sims.items() if k != best], default=-1.0)
    ss = sims.get(scheduled)
    if ss is not None and ss >= SAME and bs - ss < MARGIN: return scheduled, 'schedule-voice', sims
    if bs >= SAME and bs - second >= MARGIN and best != scheduled: return best, 'voice', sims
    if bs >= SAME and best == scheduled: return scheduled, 'schedule-voice', sims
    if scheduled in sims and (ss is None or ss < SAME): return scheduled, 'unknown', sims
    return scheduled, 'schedule', sims
