"""The recorder's memory on the branch haram-rec-state (state.json): prayers claimed, published, uploads per day,
YouTube playlists. Every change is fetched, applied and pushed again (retrying when two jobs push at once)."""
import json, os, subprocess, tempfile, time
REPO = os.environ.get('GITHUB_REPOSITORY', '')
TOKEN = os.environ.get('GITHUB_TOKEN', '') if os.environ.get('GITHUB_ACTIONS') == 'true' and REPO else ''  # only in the workflow
URL = f'https://x-access-token:{TOKEN}@github.com/{REPO}.git'
DIR = os.path.join(tempfile.gettempdir(), 'rec-state')
EMPTY = {'claimed': {}, 'published': {}, 'yt_uploads': {}, 'playlists': {}}

def _git(*a, check=True): return subprocess.run(['git', '-C', DIR, *a], check=check, capture_output=True, text=True)
def _fetch():
    if not os.path.isdir(os.path.join(DIR, '.git')):
        os.makedirs(DIR, exist_ok=True); _git('init', '-q'); _git('config', 'user.email', 'rec@users.noreply.github.com'); _git('config', 'user.name', 'haram-rec')
    r = _git('fetch', '-q', URL, 'haram-rec-state', check=False)
    if r.returncode == 0: _git('checkout', '-q', '-B', 'haram-rec-state', 'FETCH_HEAD')
    else: _git('checkout', '-q', '--orphan', 'haram-rec-state', check=False)
def load():
    if not TOKEN: return json.loads(json.dumps(EMPTY))
    _fetch(); p = os.path.join(DIR, 'state.json')
    s = json.load(open(p)) if os.path.exists(p) else {}
    for k, v in EMPTY.items(): s.setdefault(k, json.loads(json.dumps(v)))
    return s
def update(fn, msg):
    """apply fn(state) and push; returns the state after"""
    for i in range(6):
        s = load(); fn(s)
        if not TOKEN: return s
        # keep the file small: forget claims older than 10 days
        for k in list(s['claimed']):
            if k[3:13] < time.strftime('%Y-%m-%d', time.gmtime(time.time() - 10 * 86400)): s['claimed'].pop(k, None)
        json.dump(s, open(os.path.join(DIR, 'state.json'), 'w'), ensure_ascii=False, indent=1)
        _git('add', 'state.json'); _git('commit', '-qm', msg, check=False)
        if _git('push', '-q', URL, 'HEAD:haram-rec-state', check=False).returncode == 0: return s
        time.sleep(3 + 2 * i)
    raise RuntimeError('state push failed')
