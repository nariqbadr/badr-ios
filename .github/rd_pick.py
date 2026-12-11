# [rd] shots: picks recordings from the site's readable index — a part from ayah 1 (the basmala on top), a surah of long
# ayahs and one of short ayahs — and prints "name track second" for each moment to film
import json, sys, urllib.request
A = "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do="
def get(q):
    with urllib.request.urlopen(urllib.request.Request(A + q, headers={"User-Agent": "rd-shots"}), timeout=40) as r:
        return json.load(r)
d = get("data")
if "readable" not in d and isinstance(d.get("data"), dict): d = d["data"]
tr = {k: v for k, v in (d.get("readable", {}).get("tracks", {}) or {}).items() if "__" not in k and isinstance(v, list) and len(v) >= 3}
def times(t):
    j = get("track_times&id=" + t)
    a = [x for x in j.get("ayahs", []) if len(x) >= 3]
    if not a: return None
    ms = max(x[2] for x in a) > 5000
    return [(int(x[0]), x[1] / (1000 if ms else 1), x[2] / (1000 if ms else 1)) for x in a]
def pick(name, cond, where):
    for k, v in sorted(tr.items(), key=lambda kv: -(kv[1][2] - kv[1][1])):
        if not cond(v): continue
        try: a = times(k)
        except Exception as e: print(name, k, e, file=sys.stderr); continue
        if not a: continue
        for nm, f in where:
            i = f(len(a)); print(f"{name}-{nm} {k} {int(a[i][1] + 1.5)}")
        return
    print(name, "none", file=sys.stderr)
pick("bsm", lambda v: v[1] == 1 and v[0] not in (1, 9), [("top", lambda n: 0)])
pick("long", lambda v: 2 <= v[0] <= 7, [("mid", lambda n: n // 2), ("end", lambda n: n - 1)])
pick("short", lambda v: v[0] >= 75 and v[2] - v[1] >= 8, [("mid", lambda n: n // 2), ("end", lambda n: n - 1)])
