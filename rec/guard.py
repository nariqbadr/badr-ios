#!/usr/bin/env python3
"""16 Dec: the watch over the publishing, run by the clock (rec/clock.py) between prayers.

Every prayer claimed in the last 12 hours whose recording has ended is looked at once more:
  - published on the site (the state's «published» with the site's id): nothing to do;
  - handed to site-call (a runner that could not reach the site): done when one of its site-call runs succeeded; a failed one
    is run again (19 Dec), and if that fails too the redo sends it itself (publish.py counts only what the site answered for);
  - not published, and its report says the cut passed the guard («guard: ok»): the publishing itself failed (the site or
    the network) — haram-redo is started for it, with its YouTube video if it has one (never uploaded twice; the site takes
    a prayer once, so nothing is published twice and nobody is told twice; the site alerts only within 90 min of the iqama);
  - not published because the guard held it (a cut that does not look like the prayer), or no report at all: left alone,
    for a person to look at. The guard is never turned off here.
A prayer is started again at most twice by one clock; a redo still running is waited for."""
import base64, json, os, time, urllib.request, datetime as dt

REPO = os.environ.get('GITHUB_REPOSITORY', 'nariqbadr/badr-ios'); TOKEN = os.environ.get('GH_TOKEN', '')
AST = dt.timezone(dt.timedelta(hours=3))
_tries = {}

def log(*a): print(dt.datetime.now(AST).strftime('%H:%M:%S'), '[guard]', *a, flush=True)

def api(path, data=None, method=None):
    req = urllib.request.Request(f'https://api.github.com/repos/{REPO}/{path}', data=json.dumps(data).encode() if data is not None else None, method=method,
                                 headers={'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        b = r.read(); return json.loads(b) if b else {}

def raw(path, ref):
    try: return json.loads(base64.b64decode(api(f'contents/{path}?ref={ref}')['content']))
    except Exception: return None

def runs(wf, n=40):
    return api(f'actions/workflows/{wf}/runs?per_page={n}').get('workflow_runs', [])

def rec_job(key, recs):
    """the haram-rec run and job that recorded key (mk-2026-12-16-isha): its job is «rec (mk, isha, 2026-12-16, …)»"""
    m, y, mo, d, p = key.split('-'); want = f'rec ({m}, {p}, {y}-{mo}-{d},'
    for r in recs:
        for j in api(f'actions/runs/{r["id"]}/jobs').get('jobs', []):
            if j['name'].startswith(want): return r, j
    return None, None

def check(now=None, dry=False):
    """one look; what it would do / did, as a list of lines"""
    now = now or dt.datetime.now(AST); out = []
    st = raw('state.json', 'haram-rec-state') or {}
    claimed, published, yt = st.get('claimed', {}), st.get('published', {}), st.get('yt_ids', {})
    keys = [k for k, at in claimed.items() if now - dt.timedelta(hours=12) <= dt.datetime.fromisoformat(at) <= now - dt.timedelta(minutes=40)]
    if not keys: return out
    recs = runs('haram-rec.yml', 30); redos = runs('haram-redo.yml', 20); calls = None
    if any(r['status'] != 'completed' for r in redos): out.append('a redo is running — the next look'); return out
    for key in sorted(keys):
        pub = published.get(key)
        if pub and pub.get('site'): continue
        if pub:   # handed to a fresh runner
            calls = calls if calls is not None else runs('site-call.yml', 40)
            mine = [c for c in calls if c.get('display_title', '').endswith(' ' + key) and 'publish' in c.get('display_title', '')]
            if any(c['status'] != 'completed' for c in mine) or any(c['conclusion'] == 'success' for c in mine): continue
            # 19 Dec (Madinah Maghrib): its site-call failed (that runner had no network) — the same call again, from a fresh
            # runner (a re-run keeps its body); twice at most, then the redo below sends it itself
            failed = [c for c in mine if c['conclusion'] == 'failure']
            if failed and _tries.get('call ' + key, 0) < 2:
                out.append(f'{key}: its site-call failed — run again ({failed[0]["id"]})')
                if not dry:
                    _tries['call ' + key] = _tries.get('call ' + key, 0) + 1
                    try: api(f'actions/runs/{failed[0]["id"]}/rerun', {}, 'POST')
                    except Exception as e: out.append(f'{key}: the re-run could not be started: {e}')
                continue
        r, j = rec_job(key, recs)
        if not j: out.append(f'{key}: its recording not found — left'); continue
        if j['status'] != 'completed': continue
        rep = raw(f'{key}/report.json', 'rec-log')
        if not rep: out.append(f'{key}: no report — left for a person'); continue
        if rep.get('guard') != 'ok': out.append(f'{key}: held by the guard ({str(rep.get("guard"))[:120]}) — left for a person'); continue
        if _tries.get(key, 0) >= 2: out.append(f'{key}: started again twice already — left'); continue
        inputs = {'run_id': str(r['id']), 'mosque': key[:2], 'prayer': key.split('-')[-1], 'date': key[3:13], 'yt_id': yt.get(key, '')}
        out.append(f'{key}: cut right, not on the site — published again {inputs}')
        if not dry:
            _tries[key] = _tries.get(key, 0) + 1
            try: api('actions/workflows/haram-redo.yml/dispatches', {'ref': 'main', 'inputs': inputs}, 'POST')
            except Exception as e: out.append(f'{key}: the redo could not be started: {e}')
        break   # one redo at a time (they share the state)
    return out

def look():
    try:
        for line in check(): log(line)
    except Exception as e: log('the look failed:', str(e)[:200])

if __name__ == '__main__':
    import sys
    when = dt.datetime.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else None
    for line in check(when, dry=True): print(line)
