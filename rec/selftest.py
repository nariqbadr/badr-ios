"""Every recording kept (branch rec-log, dir LOG): the frame found again from its words, and the guard on its report."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import struct_ as S
LOG = sys.argv[1] if len(sys.argv) > 1 else 'rec-log'
for d in sorted(os.listdir(LOG)):
    p = os.path.join(LOG, d)
    if not os.path.exists(f'{p}/words.json') or not os.path.exists(f'{p}/report.json'): continue
    segl = json.load(open(f'{p}/transcript.json')); words = json.load(open(f'{p}/words.json')); rep = json.load(open(f'{p}/report.json'))
    iq = S.iqama(segl); dur = (rep.get('audio_min') or 0) * 60
    sal = S.salam(segl, (iq or 0) + 120)
    fat, cand = S.fatihas(words, segl, iq, sal, rep.get('expected') or 2, dur)
    print(f"{d}: iqama {iq} salam {sal} fatiha {fat} (was {rep.get('fatiha_at')}) | guard: {S.guard(rep, segl, words) or 'ok'}")
