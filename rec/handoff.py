"""15 Dec: a call to the site handed to a fresh runner (the workflow site-call) when this one cannot reach the site —
Makkah Maghrib on the 14th and the 15th: the site unreachable from the runner for 15 minutes while YouTube and the stream
answered, so «بندر بليلة يتقدم» was never sent and the prayer never published. Once per call; quiet on failure."""
import json, os, urllib.request

_done = set()

def handoff(do, body, tag=''):
    if (do, tag) in _done: return False
    tok = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN'); repo = os.environ.get('GITHUB_REPOSITORY', 'nariqbadr/badr-ios')
    if not tok: return False
    try:
        data = json.dumps({'ref': 'main', 'inputs': {'do': do, 'body': json.dumps(body, ensure_ascii=False), 'tag': tag}}).encode()
        req = urllib.request.Request(f'https://api.github.com/repos/{repo}/actions/workflows/site-call.yml/dispatches', data,
                                     {'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'}, method='POST')
        with urllib.request.urlopen(req, timeout=30) as r: ok = r.status in (200, 204)
        if ok: _done.add((do, tag))
        return ok
    except Exception: return False
