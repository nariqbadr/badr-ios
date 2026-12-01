# every page of the site in a real browser (phone and desktop): errors in the page, failed requests, a picture of each;
# the main things a visitor does; and (on the test WordPress) every page of the dashboard
import json, os, re, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip('/') + '/'        # https://bawazirquran.com/  or  http://127.0.0.1:8080/wp/
TAG = sys.argv[2]                           # live / local
OUT = f'out/site-{TAG}'; os.makedirs(OUT, exist_ok=True)
HOST = urlparse(BASE).netloc
ROUTES = ['', 'recitations', 'live', 'mushaf', 'listen', 'read', 'adhkar', 'fiqh', 'library', 'maker', 'timeline', 'about', 'community', 'mosques']
DASH = ['overview', 'recitations', 'reciters', 'timing', 'reciternames', 'fiqh', 'notices', 'timeline', 'media', 'maker', 'calendar', 'push', 'live',
        'settings', 'about', 'cmmembers', 'cmposts', 'cmsettings', 'analytics', 'visitors', 'reports', 'appstats', 'appcontrol', 'staff', 'account',
        'backups', 'health', 'trash', 'qfull', 'mosquesx']
IGNORE = re.compile(r'googletagmanager|google-analytics|onesignal|doubleclick|facebook|youtube\.com/(api|s/player)|ytimg|favicon|Permissions policy|'
                    r'net::ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|third-party cookie|was preloaded using link preload')
report = {}

def watch(pg, bucket):
    pg.on('console', lambda m: m.type in ('error',) and not IGNORE.search(m.text) and bucket.append('console: ' + m.text[:300]))
    pg.on('pageerror', lambda e: bucket.append('PAGEERROR: ' + str(e)[:400]))
    pg.on('requestfailed', lambda r: urlparse(r.url).netloc == HOST and not IGNORE.search(r.url + ' ' + (r.failure or '')) and bucket.append(f'FAILED {r.method} {r.url[:160]} {r.failure}'))
    pg.on('response', lambda r: urlparse(r.url).netloc == HOST and r.status >= 400 and not IGNORE.search(r.url) and bucket.append(f'HTTP {r.status} {r.url[:160]}'))

def visit(pg, url, name, bucket, wait=2.5):
    try:
        r = pg.goto(url, wait_until='domcontentloaded', timeout=45000)
        try: pg.wait_for_load_state('networkidle', timeout=15000)
        except Exception: pass
        time.sleep(wait)
        st = r.status if r else None
        if st and st >= 400: bucket.append(f'PAGE HTTP {st}')
    except Exception as e:
        bucket.append('GOTO: ' + str(e)[:200])
    try: pg.screenshot(path=f'{OUT}/{name}.png')
    except Exception as e: bucket.append('SHOT: ' + str(e)[:120])

def links(pg, part):
    try: return pg.eval_on_selector_all(f'a[href*="/{part}/"]', 'es => [...new Set(es.map(e => e.href))]')[:2]
    except Exception: return []

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    for dev, opts in (('phone', dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)),
                      ('desktop', dict(viewport={'width': 1366, 'height': 900}))):
        ctx = b.new_context(locale='ar', **opts)
        extra = []
        for rt in ROUTES:
            bucket = []; pg = ctx.new_page(); watch(pg, bucket)    # a page of its own: no listeners left over
            visit(pg, BASE + rt, f'{dev}-{rt or "home"}', bucket)
            report[f'{dev} /{rt}'] = {'url': pg.url, 'errors': bucket}
            pg.close()
        # pages reached from the lists: a reciter, a collection, a watch page, a clip, a surah to read
        pg2 = ctx.new_page(); b2 = []; watch(pg2, b2); visit(pg2, BASE + 'recitations', f'{dev}-recitations2', b2)
        for part in ('reciter', 'collection', 'watch', 'clip'):
            for u in links(pg2, part)[:1]: extra.append((part, u))
        pg3 = ctx.new_page(); b3 = []; watch(pg3, b3); visit(pg3, BASE + 'mushaf', f'{dev}-mushaf2', b3)
        for u in links(pg3, 'read')[:1]: extra.append(('read-surah', u))
        for part, u in extra:
            bucket = []; q = ctx.new_page(); watch(q, bucket); visit(q, u, f'{dev}-{part}', bucket, 4)
            if part == 'watch':
                try: report[f'{dev} watch video'] = q.evaluate("() => { const v = document.querySelector('video'); return v ? {src: (v.currentSrc||'').slice(0,80), ready: v.readyState, err: v.error && v.error.code} : 'no video' }")
                except Exception as e: report[f'{dev} watch video'] = str(e)[:100]
            report[f'{dev} {part}'] = {'url': u, 'errors': bucket}
            q.close()
        # things a visitor does on the home page: play the first recitation, the menu, search
        bucket = []; h = ctx.new_page(); watch(h, bucket); visit(h, BASE, f'{dev}-home-again', bucket)
        steps = []
        try:
            btn = h.locator('[data-play], .play, button[aria-label*="تشغيل"]').first
            btn.click(timeout=8000); time.sleep(6)
            steps.append('play: ' + json.dumps(h.evaluate("() => [...document.querySelectorAll('audio,video')].map(a => ({t: Math.round(a.currentTime*10)/10, paused: a.paused, err: a.error && a.error.code, src: (a.currentSrc||'').slice(0,70)}))")))
            h.screenshot(path=f'{OUT}/{dev}-playing.png')
        except Exception as e: steps.append('play FAILED: ' + str(e)[:200])
        try:
            h.locator('[data-open="drawer"], #menuBtn, .menu-btn, button[aria-label*="القائمة"]').first.click(timeout=5000); time.sleep(1.2)
            h.screenshot(path=f'{OUT}/{dev}-drawer.png'); steps.append('drawer ok'); h.keyboard.press('Escape'); time.sleep(0.5)
        except Exception as e: steps.append('drawer FAILED: ' + str(e)[:160])
        try:
            h.locator('[data-open="search"], #searchBtn, button[aria-label*="بحث"]').first.click(timeout=5000); time.sleep(1)
            h.keyboard.type('الفاتحة'); time.sleep(2.5); h.screenshot(path=f'{OUT}/{dev}-search.png'); steps.append('search ok')
        except Exception as e: steps.append('search FAILED: ' + str(e)[:160])
        report[f'{dev} home actions'] = {'steps': steps, 'errors': bucket}
        ctx.close()
    # the dashboard (only on the test WordPress, signed in as its admin)
    if TAG == 'local':
        ctx = b.new_context(locale='ar', viewport={'width': 1366, 'height': 900}); pg = ctx.new_page()
        pg.goto(BASE + 'wp-login.php'); pg.fill('#user_login', 'a'); pg.fill('#user_pass', 'a'); pg.click('#wp-submit'); time.sleep(2)
        for name in DASH:
            bucket = []; q = ctx.new_page(); watch(q, bucket)
            visit(q, BASE + 'dashboard/#/' + name, f'dash-{name}', bucket, 3)
            try: txt = q.inner_text('#content')[:160].replace('\n', ' | ')
            except Exception as e: txt = 'NO CONTENT: ' + str(e)[:80]
            bad = q.locator('#content .notice.bad').count()
            report[f'dash {name}'] = {'errors': bucket, 'content': txt, 'errorNotice': bad}
            q.close()
        ctx.close()
    b.close()

json.dump(report, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
for k, v in report.items():
    errs = v.get('errors', []) if isinstance(v, dict) else []
    extra = (' | ' + ' ; '.join(v.get('steps', []))) if isinstance(v, dict) and v.get('steps') else ''
    if isinstance(v, dict) and 'content' in v: extra += f" | {v['content'][:90]} | notice={v['errorNotice']}"
    print(f"{'OK ' if not errs else 'ERR'} {k}: {len(errs)}{extra}")
    for e in errs[:6]: print('     ', e)
    if not isinstance(v, dict): print('     ', v)
