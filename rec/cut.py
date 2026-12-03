"""Shared by rec.py and redo.py: where a rak'ah's cut ends."""

def echo_end(voiced, t, cap, gap=2.0):
    """The ruku' takbir said in full: the imam's «الله أكبر» and the muballigh's after it (3 Dec: «لحد ما المبلغ يقول الله
    أكبر»). From t (the imam's takbir), the sound goes on while its pauses are shorter than `gap` seconds, up to `cap`;
    the cut ends 0.4 s after the last of it. voiced: one bool per 10 ms."""
    i, stop, last = int(t * 100), min(len(voiced) - 1, int(cap * 100)), None
    while i < stop:
        if voiced[i]: last = i
        elif last is not None and i - last > gap * 100: break
        i += 1
    return t if last is None else min(cap, max(t, last / 100 + 0.4))
