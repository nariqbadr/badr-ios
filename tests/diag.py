# the live home page, request by request: what it asks for, what comes back, what never answers; every console line
import time, json
from playwright.sync_api import sync_playwright
U = 'https://bawazirquran.com/'
with sync_playwright() as p:
    for label, ua in (('headless', None), ('chrome-ua', 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')):
        b = p.chromium.launch()
        ctx = b.new_context(locale='ar', viewport={'width': 390, 'height': 844}, **({'user_agent': ua} if ua else {}))
        pg = ctx.new_page(); reqs = {}; logs = []
        pg.on('request', lambda r: reqs.__setitem__(id(r), [r.method, r.url[:150], r.resource_type, 'pending', time.time()]))
        pg.on('response', lambda r: reqs.get(id(r.request)) and reqs[id(r.request)].__setitem__(3, r.status))
        pg.on('requestfailed', lambda r: reqs.get(id(r)) and reqs[id(r)].__setitem__(3, 'FAILED ' + str(r.failure)))
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text[:250]}'))
        pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)[:300]))
        t0 = time.time(); r = pg.goto(U, wait_until='domcontentloaded', timeout=60000)
        print(f'===== {label}: {r.status if r else None} ua={pg.evaluate("navigator.userAgent")[:90]}')
        time.sleep(25)
        print('prayer:', pg.evaluate("() => (document.querySelector('[class*=prayer], #prayerBar') || {}).innerText || ''")[:120].replace('\n', ' | '))
        print('S ready:', pg.evaluate("() => typeof S !== 'undefined' ? !!(S && S.data) : 'no S'"))
        print('scripts:', pg.evaluate("() => [...document.scripts].map(s => (s.src||'inline').slice(-60))"))
        for v in reqs.values():
            if v[2] in ('script', 'xhr', 'fetch', 'document') or v[3] == 'pending' or (isinstance(v[3], str)) or (isinstance(v[3], int) and v[3] >= 400):
                print('  ', v[3], v[2], v[0], v[1])
        print('console:'); [print('  ', l) for l in logs[:40]]
        pg.screenshot(path=f'out/diag-{label}.png'); b.close()
